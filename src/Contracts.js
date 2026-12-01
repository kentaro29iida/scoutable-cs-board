/**
 * 手順3：受注・請求・Zoho 取引先を会社ごとに突き合わせ、今の満了日を出す（§19.2・§19.6）。
 * 書き出し先は CSボードの「データ_契約」。どれか1つで契約中とわかる会社だけを並べる。
 * 新規か継続かの判定（§18.4）はルールの承認（R11）を待って足す。
 */

var CONTRACT_HEADER = [
  '照合キー (company_key)', '会社 (company)', '代理店 (agency)', '区分 (bucket)', '満了日 (end)',
  '残り日数 (days_left)', '自動更新 (auto_renew)', '受注の満了日 (order_end)', '最後の受注日 (last_order)',
  '請求の満了日 (billing_end)', '請求ID (billing_ids)', 'Zohoの状態 (zoho_status)', 'Zohoの満了日 (zoho_end)',
  '取引先番号 (account_no)', 'どこで契約中か (sources)', '確認が要る (flags)',
  '段階 (stage)', '次の開始日 (next_start)', '段階の根拠 (stage_reason)',
  '次の開始の種別 (next_kind)', '媒体 (media)', 'Zohoとのずれ (zoho_note)',
  '契約の型 (contract_type)', '次の更新日 (next_renewal)', '解約の申し出期限 (notice_by)',
  '今申し出たときの終了日 (earliest_end)', '解約の停止日 (cancel_stop)'
];

/**
 * 契約の型。受注シートの「自動更新」（L列）を正とする（受注シートにない会社だけ Zoho を参考にする）。
 *   期間契約：契約のときに期間を決めたもの。満了日で終わる（続けるなら延長の受注）
 *   自動更新：満了日のあとも1か月ごとに続く。解約は1か月前（設定_全般）までに申し出
 */
var CONTRACT_TYPE = {
  FIXED: '期間契約',
  AUTO: '自動更新',
  UNKNOWN: '不明'
};

/** 契約中の画面の列（§20.5）。稼働中のうち「対応中」と「終了予定」はメールの取り込み（手順5〜）で分ける。 */
var CONTRACT_STAGE = {
  PREPARING: '開始準備',
  ACTIVE: '稼働中',
  EXPIRING: '満了まで{n}日以内',
  // 満了日を過ぎている（自動更新なし）・読めない・Zoho だけ。注意にはせず、まとめて見直せるように別の列に置く
  CHECK: '過去クライアント'
};

var CONTRACT_BUCKET = {
  SOON: '満了まで{n}日以内', // {n} は設定_全般の「満了が近いとみなす日数」
  LATER: '31日以上先',
  AUTO: '自動更新で続く',
  EXPIRED: '満了日を過ぎている',
  UNKNOWN: '満了日が読めない'
};

/** 見出し（'日本語 (key)'）の key で位置を引く。 */
function headerIndex(header, key) {
  for (var i = 0; i < header.length; i++) {
    if (header[i].indexOf('(' + key + ')') >= 0) return i;
  }
  throw new Error('見出しに ' + key + ' がありません');
}

function maxStr_(a, b) { return (b && b > a) ? b : a; }

/**
 * 請求シートの会社名欄から、自動更新か期間契約かを読む（受注シートにない昔からのお客様のため）。
 * 「自動更新あり／無し」→ そのとおり。「期間固定」→ 期間契約。「月跨ぎ自動更新(1ヶ月毎)」など「自動更新」だけ → 自動更新。
 * @return {?boolean} 自動更新=true、期間契約=false、書いていない=null
 */
function billingRenewOf(text) {
  var t = cleanText(text);
  var r = autoRenewOf(t);
  if (r !== null) return r;
  if (/期間固定/.test(t)) return false;
  if (/自動更新/.test(t)) return true;
  return null;
}

/** 'yyyy-mm-dd' の n か月後（マイナスなら前）の同じ日。その月にない日は月末にする。 */
function shiftMonths_(ymd, n) {
  var p = ymd.split('-').map(Number);
  var t = new Date(Date.UTC(p[0], p[1] - 1 + n, 1));
  var last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return formatYmd(t.getUTCFullYear(), t.getUTCMonth() + 1, Math.min(p[2], last));
}

/**
 * 1か月ごとの自動更新の日付（純粋関数）。
 * 満了日のあと、満了日の翌日から1か月ずつの期間で続く。各期間の終わりの noticeMonths か月前までに申し出れば、その期間の終わりで止まる。
 * @param {string} end 受注シート・請求シートの満了日（最初の期間の終わり）
 * @param {string} today
 * @param {number} noticeMonths 解約の申し出は何か月前までか
 * @return {{next:string, noticeBy:string, earliestEnd:string}}
 *   next：今の期間の終わり（その翌日に更新）、noticeBy：next で止めるための申し出期限、earliestEnd：今日申し出たときの終了日
 */
function autoRenewDates(end, today, noticeMonths) {
  var start0 = addDays_(end, 1);
  var periodEnd = function (k) { return k ? addDays_(shiftMonths_(start0, k), -1) : end; };
  var deadline = function (e) { return shiftMonths_(e, -noticeMonths); };
  var k = 0;
  while (periodEnd(k) < today && k < 1200) k++;
  var j = k;
  while (deadline(periodEnd(j)) < today && j < k + 24) j++;
  return { next: periodEnd(k), noticeBy: deadline(periodEnd(k)), earliestEnd: periodEnd(j) };
}

/**
 * 会社ごとにまとめる（純粋関数）。
 * @param {Array<Array>} orders データ_受注の行（見出しなし）
 * @param {Array<Array>} billing データ_請求の行
 * @param {Array<Array>} zoho データ_Zoho取引先の行
 * @param {string} today 'yyyy-mm-dd'
 * @param {number} soonDays 満了が近いとみなす日数
 * @param {function(*):string} toYmd 日付のセルを 'yyyy-mm-dd' にする関数
 * @param {number} gapDays 出どころどうしの満了日がこの日数より離れていたら「古いまま」として挙げる
 * @param {Object=} opts {noticeMonths: 自動更新の解約の申し出は何か月前までか（既定 1）,
 *   cancels: 会社の照合キー → {stop: 停止日, day: 申請の日}（休止・解約申請のあと CS が返信した停止日。cancelStops の結果）}
 */
function buildContracts(orders, billing, zoho, today, soonDays, toYmd, gapDays, opts) {
  opts = opts || {};
  var noticeMonths = Number(opts.noticeMonths || 1);
  var O = function (k) { return headerIndex(ORDER_HEADER, k); };
  var B = function (k) { return headerIndex(BILLING_HEADER, k); };
  var Z = function (k) { return headerIndex(ZOHO_ACCOUNT_HEADER, k); };
  var by = {}, pendingMarks = {};
  var hasZoho = zoho.length > 0; // Zoho の CSV がまだ読めていなければ、Zoho がらみの確認は出さない
  var get = function (key, name) {
    if (!by[key]) {
      by[key] = { key: key, name: name, agency: '', orderEnd: '', lastOrder: '', orderRenew: null, nextStart: '', nextStartKind: '', media: '',
                  billingEnd: '', billingStart: '', billingIds: [], billingActive: false, billingMarks: [], billingRenew: null,
                  zohoStatus: '', zohoEnd: '', zohoRenew: '', accountNo: [] };
    }
    return by[key];
  };

  orders.forEach(function (r) {
    var key = String(r[O('company_key')] || '');
    if (!key || r[O('kind')] === 'トライアル') return;
    var c = get(key, r[O('company')]);
    var date = toYmd(r[O('order_date')]);
    if (date >= c.lastOrder) {
      c.lastOrder = date;
      c.agency = r[O('agency')] || c.agency;
      c.media = r[O('media')] || c.media;
      var ar = String(r[O('auto_renew')]).toUpperCase();
      c.orderRenew = ar === 'TRUE' ? true : (ar === 'FALSE' ? false : c.orderRenew);
    }
    c.orderEnd = maxStr_(c.orderEnd, toYmd(r[O('end')]));
    var st = toYmd(r[O('start')]);
    if (st && st >= today && (!c.nextStart || st < c.nextStart)) { c.nextStart = st; c.nextStartKind = r[O('kind')]; }
  });

  billing.forEach(function (r) {
    var key = String(r[B('company_key')] || '');
    if (!key) return;
    if (r[B('active_mark')] !== '✔') {
      if (by[key]) by[key].billingMarks.push(r[B('active_mark')] || '空');
      else (pendingMarks[key] = pendingMarks[key] || []).push(r[B('active_mark')] || '空');
      return;
    }
    var c = get(key, r[B('company')]);
    c.billingActive = true;
    var st = toYmd(r[B('start')]);
    if (st && (!c.billingStart || st < c.billingStart)) c.billingStart = st;
    c.billingIds.push(r[B('billing_id')]);
    c.billingEnd = maxStr_(c.billingEnd, toYmd(r[B('end')]));
    // 契約中の行のどれかが自動更新なら自動更新（解約の申し出がないと止まらないため）
    var br = billingRenewOf(r[B('raw')]);
    if (br === true || (br === false && c.billingRenew === null)) c.billingRenew = br;
    if (!c.agency) c.agency = r[B('agency')];
  });

  zoho.forEach(function (r) {
    var key = String(r[Z('company_key')] || '');
    if (!key) return;
    var c = get(key, r[Z('company')]);
    var st = r[Z('rpa_status')];
    // 同じ会社が複数あるときは「稼働中」を優先する
    if (st === '稼働中' || !c.zohoStatus) c.zohoStatus = st;
    if (st === '稼働中') {
      c.zohoEnd = maxStr_(c.zohoEnd, toYmd(r[Z('end')]));
      if (r[Z('auto_renew')]) c.zohoRenew = r[Z('auto_renew')];
    }
    c.accountNo.push(r[Z('account_no')]);
    if (!c.media && r[Z('media')]) c.media = r[Z('media')];
    if (!c.agency) c.agency = r[Z('agency')];
  });

  var out = [];
  Object.keys(by).forEach(function (key) {
    var c = by[key];
    var sources = [];
    if (c.orderEnd && c.orderEnd >= today) sources.push('受注');
    if (c.billingActive) sources.push('請求');
    if (c.zohoStatus === '稼働中') sources.push('Zoho');
    if (!sources.length) return;

    // 受注シートと請求シートを正とする。Zoho は入力が週1回ほどで遅れるので、両方に満了日がないときだけ使う
    var end = maxStr_(c.orderEnd, c.billingEnd) || c.zohoEnd;
    // 受注シート → 請求シートの会社名欄 → Zoho の順
    var renewOf = function (b) { return b === true ? 'あり' : (b === false ? 'なし' : ''); };
    var renew = renewOf(c.orderRenew) || renewOf(c.billingRenew) || c.zohoRenew;
    var type = renew === 'あり' ? CONTRACT_TYPE.AUTO : (renew === 'なし' ? CONTRACT_TYPE.FIXED : CONTRACT_TYPE.UNKNOWN);
    // 満了日がどこにもなく、請求シートで契約中なら「期間の定めのない自動更新」（解約の申し出があるまで毎月続く）
    var noTerm = !end && c.billingActive && type !== CONTRACT_TYPE.FIXED;
    if (noTerm) { type = CONTRACT_TYPE.AUTO; renew = renew || 'あり'; }

    // 自動更新：解約の申し出（停止日）がなければ、満了日のあとも1か月ごとに続く。
    // ただし満了日を過ぎて請求シートにも契約中の印がなければ、終わったとみなす（昔の解約はメールに残っていないため）
    var cancel = (opts.cancels || {})[key];
    if (cancel && c.lastOrder && cancel.day < c.lastOrder) cancel = null; // 申請のあとに新しい受注がある
    var next = { next: '', noticeBy: '', earliestEnd: '' }, cancelStop = '', autoGoing = false;
    if (type === CONTRACT_TYPE.AUTO) {
      if (cancel) { cancelStop = cancel.stop; end = cancel.stop; }
      else if (noTerm) autoGoing = true;
      else if (end && (end >= today || c.billingActive)) { next = autoRenewDates(end, today, noticeMonths); autoGoing = true; }
    }

    var days = autoGoing ? (next.next ? daysBetween(today, next.next) : '') : (end ? daysBetween(today, end) : '');
    var bucket;
    if (autoGoing) bucket = CONTRACT_BUCKET.AUTO;
    else if (!end) bucket = CONTRACT_BUCKET.UNKNOWN;
    else if (days < 0) bucket = CONTRACT_BUCKET.EXPIRED;
    else if (days <= soonDays) bucket = CONTRACT_BUCKET.SOON.replace('{n}', soonDays);
    else bucket = CONTRACT_BUCKET.LATER;

    var flags = [];
    // gapDays 日より古い出どころを挙げる（いちばん遅い日に合わせて直すかを人が決める）。
    // 自動更新は1か月ごとに続くので、受注シートの満了日が請求シートより前のままでよい
    var behind = [];
    if (type !== CONTRACT_TYPE.AUTO) {
      if (c.orderEnd && daysBetween(c.orderEnd, end) > gapDays) behind.push('受注 ' + c.orderEnd);
      if (c.billingEnd && daysBetween(c.billingEnd, end) > gapDays) behind.push('請求 ' + c.billingEnd);
    }
    if (behind.length) flags.push('満了日が古いまま：' + behind.join('・'));
    // Zoho とのずれは、注意にはしない（Zoho を正としない）。参考として別の列に残す
    var zoho = [];
    if (c.zohoEnd && (c.orderEnd || c.billingEnd) && Math.abs(daysBetween(c.zohoEnd, end)) > gapDays) zoho.push('Zoho の満了日 ' + c.zohoEnd);
    // 始まる前の契約は Zoho で「稼働待ち」が正しいので、始まっているものだけ挙げる
    if (c.zohoStatus && c.zohoStatus !== '稼働中' && c.billingActive && c.billingStart && c.billingStart <= today) {
      zoho.push('請求は契約中なのに Zoho は' + c.zohoStatus);
    }
    var marks = c.billingMarks.concat(pendingMarks[key] || []);
    if (c.zohoStatus === '稼働中' && !c.billingActive) {
      zoho.push(marks.length ? 'Zoho は稼働中なのに請求シートに契約中の印がない' : 'Zoho は稼働中なのに請求シートにない');
    }
    if (hasZoho && !c.zohoStatus) zoho.push('Zoho に取引先がない');
    var zohoOnly = sources.length === 1 && sources[0] === 'Zoho';

    var stage, stageWhy;
    if (zohoOnly) {
      // Zoho だけで契約中（受注シート・請求シートにない）は、契約中かどうかを確かめる
      stage = CONTRACT_STAGE.CHECK; stageWhy = 'Zoho にだけある（受注シート・請求シートにない）';
    } else if (c.nextStart) {
      stage = CONTRACT_STAGE.PREPARING; stageWhy = c.nextStartKind + 'の開始 ' + c.nextStart + '（受注シート）';
    } else if (bucket === CONTRACT_BUCKET.SOON.replace('{n}', soonDays)) {
      stage = CONTRACT_STAGE.EXPIRING.replace('{n}', soonDays);
      stageWhy = cancelStop ? '自動更新を解約。停止日 ' + end : '満了 ' + end + (type === CONTRACT_TYPE.FIXED ? '（期間契約。続けるなら延長の受注）' : '');
    } else if (bucket === CONTRACT_BUCKET.EXPIRED || bucket === CONTRACT_BUCKET.UNKNOWN) {
      stage = CONTRACT_STAGE.CHECK;
      stageWhy = bucket === CONTRACT_BUCKET.UNKNOWN ? '満了日が受注シートにも請求シートにもない'
        : cancelStop ? '自動更新を解約。停止日 ' + end + ' を過ぎている'
        : type === CONTRACT_TYPE.AUTO ? '自動更新だが、満了 ' + end + ' を過ぎて請求シートに契約中の印がない'
        : '満了 ' + end + ' を過ぎている（' + (type === CONTRACT_TYPE.FIXED ? '期間契約' : '自動更新の記載なし') + '）';
    } else {
      stage = CONTRACT_STAGE.ACTIVE;
      stageWhy = autoGoing && noTerm ? '期間の定めのない自動更新（満了日の記載がなく、請求シートで契約中）。解約の申し出があるまで毎月続く'
        : autoGoing ? '自動更新（1か月ごと）。次の更新 ' + next.next + '（解約の申し出期限 ' + next.noticeBy + '）'
        : cancelStop ? '自動更新を解約。停止日 ' + end : end ? '満了 ' + end : '';
    }

    out.push([
      key, c.name, c.agency, bucket, end, days, renew, c.orderEnd, c.lastOrder,
      c.billingEnd, c.billingIds.join('、'), c.zohoStatus, c.zohoEnd, c.accountNo.join('、'),
      sources.join('・'), flags.join('、'), stage, c.nextStart, stageWhy,
      c.nextStart ? c.nextStartKind : '', c.media, zoho.join('、'),
      type, next.next, next.noticeBy, next.earliestEnd, cancelStop
    ]);
  });
  out.sort(function (a, b) { return String(a[4] || '9999').localeCompare(String(b[4] || '9999')); });
  return out;
}

function buildContractsTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var soon = Number(settings['満了が近いとみなす日数'] || 30);
    var gapDays = Number(requireSetting_(settings, '満了日のずれを挙げる日数'));
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var toYmd = function (v) { return normalizeDateCell(v, tz); };

    var read = function (name) { return hasTab_(name) ? readTable_(name) : []; };
    var zoho = read(SHEETS.ZOHO_ACCOUNTS);
    // 自動更新の会社の解約（休止・解約申請のあと CS が返信した停止日）
    var cancels = {};
    if (hasTab_(SHEETS.ROUTES) && hasTab_(SHEETS.MAILS)) {
      var mail = threadsAndCsMails();
      cancels = cancelStops(mail.threads, mail.csMails, routeRulesFrom(readTable_(SHEETS.ROUTE_RULES))['解約申請の件名'] || []);
    }
    var out = buildContracts(read(SHEETS.ORDERS), read(SHEETS.BILLING), zoho, today, soon, toYmd, gapDays, {
      noticeMonths: Number(settings['自動更新の解約の申し出（か月前）'] || 1), cancels: cancels
    });
    replaceDataTab_(SHEETS.CONTRACTS, CONTRACT_HEADER, out);

    var count = {};
    out.forEach(function (r) { count[r[3]] = (count[r[3]] || 0) + 1; });
    var parts = Object.keys(CONTRACT_BUCKET).map(function (k) {
      var b = CONTRACT_BUCKET[k].replace('{n}', soon); return b + ' ' + (count[b] || 0);
    });
    var flagged = out.filter(function (r) { return r[15]; }).length;
    var stages = {};
    out.forEach(function (r) { stages[r[16]] = (stages[r[16]] || 0) + 1; });
    var types = {};
    out.forEach(function (r) { var t = r[headerIndex(CONTRACT_HEADER, 'contract_type')]; types[t] = (types[t] || 0) + 1; });
    var msg = '契約中 ' + out.length + '社（' + parts.join('、') + '。確認が要る ' + flagged + '社）' +
      '。契約の型：' + Object.keys(types).map(function (k) { return k + ' ' + types[k]; }).join('、') +
      (zoho.length ? '' : '。Zoho の CSV がまだないので、受注と請求だけでまとめた') +
      '。段階：' + Object.keys(stages).map(function (k) { return k + ' ' + stages[k]; }).join('、');
    log_('契約のまとめ', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}
