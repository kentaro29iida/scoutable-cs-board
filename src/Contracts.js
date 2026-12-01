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
  '次の開始の種別 (next_kind)', '媒体 (media)', 'Zohoとのずれ (zoho_note)'
];

/** 契約中の画面の列（§20.5）。稼働中のうち「対応中」と「終了予定」はメールの取り込み（手順5〜）で分ける。 */
var CONTRACT_STAGE = {
  PREPARING: '開始準備',
  ACTIVE: '稼働中',
  EXPIRING: '満了まで{n}日以内',
  CHECK: '契約の状態を確認'
};

var CONTRACT_BUCKET = {
  SOON: '満了まで{n}日以内', // {n} は設定_全般の「満了が近いとみなす日数」
  LATER: '31日以上先',
  EXPIRED_RENEW: '満了日を過ぎている（自動更新あり）',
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
 * 会社ごとにまとめる（純粋関数）。
 * @param {Array<Array>} orders データ_受注の行（見出しなし）
 * @param {Array<Array>} billing データ_請求の行
 * @param {Array<Array>} zoho データ_Zoho取引先の行
 * @param {string} today 'yyyy-mm-dd'
 * @param {number} soonDays 満了が近いとみなす日数
 * @param {function(*):string} toYmd 日付のセルを 'yyyy-mm-dd' にする関数
 * @param {number} gapDays 出どころどうしの満了日がこの日数より離れていたら「古いまま」として挙げる
 */
function buildContracts(orders, billing, zoho, today, soonDays, toYmd, gapDays) {
  var O = function (k) { return headerIndex(ORDER_HEADER, k); };
  var B = function (k) { return headerIndex(BILLING_HEADER, k); };
  var Z = function (k) { return headerIndex(ZOHO_ACCOUNT_HEADER, k); };
  var by = {}, pendingMarks = {};
  var hasZoho = zoho.length > 0; // Zoho の CSV がまだ読めていなければ、Zoho がらみの確認は出さない
  var get = function (key, name) {
    if (!by[key]) {
      by[key] = { key: key, name: name, agency: '', orderEnd: '', lastOrder: '', orderRenew: null, nextStart: '', nextStartKind: '', media: '',
                  billingEnd: '', billingStart: '', billingIds: [], billingActive: false, billingMarks: [],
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
    var renew = c.orderRenew === true ? 'あり' : (c.orderRenew === false ? 'なし' : c.zohoRenew);
    var days = end ? daysBetween(today, end) : '';
    var bucket;
    if (!end) bucket = CONTRACT_BUCKET.UNKNOWN;
    else if (days < 0) bucket = renew === 'あり' ? CONTRACT_BUCKET.EXPIRED_RENEW : CONTRACT_BUCKET.EXPIRED;
    else if (days <= soonDays) bucket = CONTRACT_BUCKET.SOON.replace('{n}', soonDays);
    else bucket = CONTRACT_BUCKET.LATER;

    var flags = [];
    if (bucket === CONTRACT_BUCKET.EXPIRED) flags.push('満了日を過ぎているのに契約中（自動更新の記載なし）');
    if (bucket === CONTRACT_BUCKET.UNKNOWN) flags.push('満了日がどこからも読めない');
    // gapDays 日より古い出どころを挙げる（いちばん遅い日に合わせて直すかを人が決める）
    var behind = [];
    if (c.orderEnd && daysBetween(c.orderEnd, end) > gapDays) behind.push('受注 ' + c.orderEnd);
    if (c.billingEnd && daysBetween(c.billingEnd, end) > gapDays) behind.push('請求 ' + c.billingEnd);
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
      stage = CONTRACT_STAGE.CHECK; stageWhy = 'Zoho だけで契約中（受注シート・請求シートにない）';
    } else if (c.nextStart) {
      stage = CONTRACT_STAGE.PREPARING; stageWhy = c.nextStartKind + 'の開始 ' + c.nextStart + '（受注シート）';
    } else if (bucket === CONTRACT_BUCKET.SOON.replace('{n}', soonDays)) {
      stage = CONTRACT_STAGE.EXPIRING.replace('{n}', soonDays); stageWhy = '満了 ' + end;
    } else if (bucket === CONTRACT_BUCKET.EXPIRED || bucket === CONTRACT_BUCKET.UNKNOWN) {
      stage = CONTRACT_STAGE.CHECK; stageWhy = bucket;
    } else {
      stage = CONTRACT_STAGE.ACTIVE; stageWhy = end ? '満了 ' + end : '';
    }

    out.push([
      key, c.name, c.agency, bucket, end, days, renew, c.orderEnd, c.lastOrder,
      c.billingEnd, c.billingIds.join('、'), c.zohoStatus, c.zohoEnd, c.accountNo.join('、'),
      sources.join('・'), flags.join('、'), stage, c.nextStart, stageWhy,
      c.nextStart ? c.nextStartKind : '', c.media, zoho.join('、')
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
    var out = buildContracts(read(SHEETS.ORDERS), read(SHEETS.BILLING), zoho, today, soon, toYmd, gapDays);
    replaceDataTab_(SHEETS.CONTRACTS, CONTRACT_HEADER, out);

    var count = {};
    out.forEach(function (r) { count[r[3]] = (count[r[3]] || 0) + 1; });
    var parts = Object.keys(CONTRACT_BUCKET).map(function (k) {
      var b = CONTRACT_BUCKET[k].replace('{n}', soon); return b + ' ' + (count[b] || 0);
    });
    var flagged = out.filter(function (r) { return r[15]; }).length;
    var stages = {};
    out.forEach(function (r) { stages[r[16]] = (stages[r[16]] || 0) + 1; });
    var msg = '契約中 ' + out.length + '社（' + parts.join('、') + '。確認が要る ' + flagged + '社）' +
      (zoho.length ? '' : '。Zoho の CSV がまだないので、受注と請求だけでまとめた') +
      '。段階：' + Object.keys(stages).map(function (k) { return k + ' ' + stages[k]; }).join('、');
    log_('契約のまとめ', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}
