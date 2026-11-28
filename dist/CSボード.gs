// 自動生成：npm run bundle（直接編集しない）
// ===== Main.js =====
/**
 * スプレッドシートのメニューと、手で動かす入口。
 * Apps Script のエディタで「実行」するときは、関数の選択欄で runAll を選ぶ（いちばん上にある）。
 * menu〜 の関数はスプレッドシートのメニューから動かす（エディタからはアラートが出せず失敗する）。
 */

/** 受注 → 請求 → Zoho（取引先・商談）→ 契約のまとめ → ヨミ、を順に動かす。途中で失敗しても残りは続ける。 */
function runAll() {
  return [
    runStep_('受注シートの読み取り', importOrders),
    runStep_('請求シートの読み取り', importBilling),
    runStep_('Zoho取引先の読み取り', importZohoAccounts),
    runStep_('Zoho商談の読み取り', importZohoDeals),
    runStep_('契約のまとめ', buildContractsTab),
    runStep_('ヨミの判定', buildYomiTab)
  ].map(function (r) { console.log(r.message); return r.message; });
}

/** スプレッドシートを開いたときにメニューを出す。 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('CSボード')
    .addItem('受注シートを読み取る', 'menuImportOrders')
    .addItem('請求シートを読み取る', 'menuImportBilling')
    .addItem('Zoho取引先のCSVを読み取る', 'menuImportZohoAccounts')
    .addItem('Zoho商談のCSVを読み取る', 'menuImportZohoDeals')
    .addItem('契約をまとめる（満了日・段階）', 'menuBuildContracts')
    .addItem('ヨミを判定する', 'menuBuildYomi')
    .addSeparator()
    .addItem('ぜんぶ読み直す', 'menuRunAll')
    .addToUi();
}

function menuImportOrders() {
  SpreadsheetApp.getUi().alert(runStep_('受注シートの読み取り', importOrders).message);
}

function menuImportBilling() {
  SpreadsheetApp.getUi().alert(runStep_('請求シートの読み取り', importBilling).message);
}

function menuImportZohoAccounts() {
  SpreadsheetApp.getUi().alert(runStep_('Zoho取引先の読み取り', importZohoAccounts).message);
}

function menuBuildContracts() {
  SpreadsheetApp.getUi().alert(runStep_('契約のまとめ', buildContractsTab).message);
}

/**
 * 1つの処理を動かし、失敗したらエラーを処理ログに残す（画面のアラートだけだと後から追えないため）。
 * @return {{ok:boolean, message:string}}
 */
function runStep_(job, fn) {
  try {
    return { ok: true, message: fn() };
  } catch (e) {
    var where = String(e && e.stack || '').split('\n').slice(0, 3).join(' / ');
    var msg = job + 'で失敗：' + (e && e.message || e) + (where ? '（' + where + '）' : '');
    try { log_(job, '失敗', 0, msg); } catch (ignore) { /* 処理ログに書けなくてもアラートは出す */ }
    return { ok: false, message: msg };
  }
}

function menuRunAll() {
  SpreadsheetApp.getUi().alert(runAll().join('\n'));
}

function menuImportZohoDeals() {
  SpreadsheetApp.getUi().alert(runStep_('Zoho商談の読み取り', importZohoDeals).message);
}

function menuBuildYomi() {
  SpreadsheetApp.getUi().alert(runStep_('ヨミの判定', buildYomiTab).message);
}

// ===== Billing.js =====
/**
 * 手順3：請求シート（顧客管理）を読み、CSボードの「データ_請求」に書き出す。読み取りのみ。
 * 1行が1契約（ID は B-00001 の形）。会社名欄の1行目が会社名、続く行に媒体と期間が書かれる。
 */

var BILLING_HEADER = [
  '行 (row)', '請求ID (billing_id)', '契約中の印 (active_mark)', '会社 (company)', '照合キー (company_key)',
  '運用会社 (operator)', '代理店番号 (agency_id)', '代理店 (agency)', '代理店の記入 (agency_raw)',
  '始まり (start)', '満了日 (end)', '満了日の出どころ (end_source)', '契約満了日の欄 (end_cell)',
  '本文から読んだ満了日 (end_text)', '正規利用締結日 (signed)', '会社名欄 (raw)', '確認が要る (flags)'
];

/** 請求シートの見出しから使う列を探す。見つからない列があれば止める。 */
function billingColumns_(header) {
  var cols = {
    id: findColumn(header, /^ID$/),
    active: findColumn(header, /^契約中/),
    agency: findColumn(header, /^代理店/),
    name: findColumn(header, /^会社名/),
    end: findColumn(header, /^契約満了日/),
    signed: findColumn(header, /締結日/)
  };
  Object.keys(cols).forEach(function (k) {
    if (cols[k] < 0) throw new Error('請求シートの見出しに「' + k + '」の列が見つかりません');
  });
  return cols;
}

/**
 * 請求シートの1行を読み替える（純粋関数）。
 * @return {?Array} BILLING_HEADER の並び。ID のない行は null。
 */
function billingRecord(r, rowNo, cols, find, tz) {
  var id = cleanText(r[cols.id]);
  if (!/^B-\d+/.test(id)) return null;
  var raw = String(r[cols.name] || '');
  var firstLine = raw.split(/\r?\n/)[0];
  var p = parseCompanyCell(firstLine, find);
  var agencyRaw = cleanText(r[cols.agency]);
  var agency = find(agencyRaw) || (p.agencyHint && find(p.agencyHint)) || null;

  var periods = findPeriods(raw);
  var endText = latestEnd(periods);
  var endCell = normalizeDateCell(r[cols.end], tz);
  // 欄と本文の遅い方を採る（本文に後から足した期間があることが多い。違いは確認に出す）
  var end = endText > endCell ? endText : endCell;
  var source = !end ? '' : (end === endCell ? '契約満了日の欄' : '会社名欄の期間');

  var flags = [];
  var mark = cleanText(r[cols.active]);
  if (!p.company) flags.push('会社名が読めない');
  if (!agency) flags.push(agencyRaw ? '代理店が特定できない（記入：' + agencyRaw + '）' : '代理店の記入がない');
  if (mark === '✔' && !end) flags.push('契約中なのに満了日が読めない');
  if (endCell && endText && Math.abs(daysBetween(endCell, endText)) > 7) {
    flags.push('満了日が欄と本文で違う（欄 ' + endCell + '・本文 ' + endText + '）');
  }

  return [
    rowNo, id, mark, p.company, nameKey(p.company), p.operator,
    agency ? agency.id : '', agency ? agency.name : '', agencyRaw,
    earliestStart(periods), end, source, endCell, endText,
    normalizeDateCell(r[cols.signed], tz), cleanText(raw), flags.join('、')
  ];
}

function importBilling() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var id = requireSetting_(settings, '請求シートID');
    var tab = String(settings['請求シートのタブ名'] || '請求シート').trim();
    var tz = String(settings['タイムゾーン'] || 'Asia/Tokyo').trim();

    var src = SpreadsheetApp.openById(id).getSheetByName(tab);
    if (!src) throw new Error('請求シートにタブ「' + tab + '」がありません');
    var values = src.getRange(1, 1, src.getLastRow(), src.getLastColumn()).getValues();
    var cols = billingColumns_(values[0]);

    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var out = [];
    for (var i = 1; i < values.length; i++) {
      var rec = billingRecord(values[i], i + 1, cols, find, tz);
      if (rec) out.push(rec);
    }

    replaceDataTab_(SHEETS.BILLING, BILLING_HEADER, out);
    var active = out.filter(function (r) { return r[2] === '✔'; }).length;
    var flagged = out.filter(function (r) { return r[16]; }).length;
    var msg = '請求 ' + out.length + '件を読み取り（契約中の印 ' + active + '件、確認が要る ' + flagged + '件）';
    log_('請求シートの読み取り', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}

// ===== Config.js =====
/**
 * 設定タブの読み取り。設定はコードに書かず、CSボードのスプレッドシートの「設定_」タブに置く（§11）。
 */

var SHEETS = {
  GENERAL: '設定_全般',
  MEMBERS: '設定_メンバー',
  AGENCIES: '設定_代理店',
  LOG: '処理ログ',
  ORDERS: 'データ_受注',
  BILLING: 'データ_請求',
  ZOHO_ACCOUNTS: 'データ_Zoho取引先',
  CONTRACTS: 'データ_契約',
  ZOHO_DEALS: 'データ_Zoho商談',
  YOMI: 'データ_ヨミ'
};

/** 設定_全般を {項目: 値} で返す。 */
function getGeneralSettings() {
  var rows = readTable_(SHEETS.GENERAL);
  var out = {};
  rows.forEach(function (r) {
    var key = String(r[0] || '').trim();
    if (key) out[key] = r[1];
  });
  return out;
}

/** 必須の設定値。空なら止める。 */
function requireSetting_(settings, key) {
  var v = settings[key];
  if (v === '' || v == null) throw new Error('設定_全般の「' + key + '」が空です');
  return String(v).trim();
}

/** 設定_代理店から代理店の索引を作る。 */
function getAgencyIndex() {
  return buildAgencyIndex(readTable_(SHEETS.AGENCIES));
}

// ===== Contracts.js =====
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
  '段階 (stage)', '次の開始日 (next_start)', '段階の根拠 (stage_reason)'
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
function colOf_(header, key) {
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
 */
function buildContracts(orders, billing, zoho, today, soonDays, toYmd) {
  var O = function (k) { return colOf_(ORDER_HEADER, k); };
  var B = function (k) { return colOf_(BILLING_HEADER, k); };
  var Z = function (k) { return colOf_(ZOHO_ACCOUNT_HEADER, k); };
  var by = {}, pendingMarks = {};
  var hasZoho = zoho.length > 0; // Zoho の CSV がまだ読めていなければ、Zoho がらみの確認は出さない
  var get = function (key, name) {
    if (!by[key]) {
      by[key] = { key: key, name: name, agency: '', orderEnd: '', lastOrder: '', orderRenew: null, nextStart: '', nextStartKind: '',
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

    var end = maxStr_(maxStr_(c.orderEnd, c.billingEnd), c.zohoEnd);
    var renew = c.zohoRenew || (c.orderRenew === true ? 'あり' : (c.orderRenew === false ? 'なし' : ''));
    var days = end ? daysBetween(today, end) : '';
    var bucket;
    if (!end) bucket = CONTRACT_BUCKET.UNKNOWN;
    else if (days < 0) bucket = renew === 'あり' ? CONTRACT_BUCKET.EXPIRED_RENEW : CONTRACT_BUCKET.EXPIRED;
    else if (days <= soonDays) bucket = CONTRACT_BUCKET.SOON.replace('{n}', soonDays);
    else bucket = CONTRACT_BUCKET.LATER;

    var flags = [];
    if (bucket === CONTRACT_BUCKET.EXPIRED) flags.push('満了日を過ぎているのに契約中（自動更新の記載なし）');
    if (bucket === CONTRACT_BUCKET.UNKNOWN) flags.push('満了日がどこからも読めない');
    // 7日以上ずれている出どころを挙げる（いちばん遅い日に合わせて直すかを人が決める）
    var behind = [];
    if (c.orderEnd && daysBetween(c.orderEnd, end) > 7) behind.push('受注 ' + c.orderEnd);
    if (c.billingEnd && daysBetween(c.billingEnd, end) > 7) behind.push('請求 ' + c.billingEnd);
    if (c.zohoEnd && daysBetween(c.zohoEnd, end) > 7) behind.push('Zoho ' + c.zohoEnd);
    if (behind.length) flags.push('満了日が古いまま：' + behind.join('・'));
    // 始まる前の契約は Zoho で「稼働待ち」が正しいので、始まっているものだけ挙げる
    if (c.zohoStatus && c.zohoStatus !== '稼働中' && c.billingActive && c.billingStart && c.billingStart <= today) {
      flags.push('請求は契約中なのに Zoho は' + c.zohoStatus);
    }
    var marks = c.billingMarks.concat(pendingMarks[key] || []);
    if (c.zohoStatus === '稼働中' && !c.billingActive) {
      flags.push(marks.length ? 'Zoho は稼働中なのに請求シートに契約中の印がない' : 'Zoho は稼働中なのに請求シートにない');
    }
    if (hasZoho && !c.zohoStatus) flags.push('Zoho に取引先がない');

    var stage, stageWhy;
    if (c.nextStart) {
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
      sources.join('・'), flags.join('、'), stage, c.nextStart, stageWhy
    ]);
  });
  out.sort(function (a, b) { return String(a[4] || '9999').localeCompare(String(b[4] || '9999')); });
  return out;
}

function buildContractsTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = String(settings['タイムゾーン'] || 'Asia/Tokyo').trim();
    var soon = Number(settings['満了が近いとみなす日数'] || 30);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var toYmd = function (v) { return normalizeDateCell(v, tz); };

    var read = function (name) { return hasTab_(name) ? readTable_(name) : []; };
    var zoho = read(SHEETS.ZOHO_ACCOUNTS);
    var out = buildContracts(read(SHEETS.ORDERS), read(SHEETS.BILLING), zoho, today, soon, toYmd);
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

// ===== Normalize.js =====
/**
 * 会社名・代理店名の照合用の正規化（純粋関数。GAS と Node のテストの両方で動く）。
 * 要件定義 §9.1。
 */

/** NFKC で直らない異体字・記号の置き換え表。必要に応じて足す。 */
var VARIANT_CHARS = {
  '⻄': '西', // ⻄ CJK部首補助（NFKC で直らない）
  '⺟': '母', // ⺟
  '‧': '・', // ‧ ハイフネーションポイント
  '・': '・',
  '･': '・'
};

/** 法人格。照合キーと表示用の短い社名の両方で外す。 */
var LEGAL_FORMS = [
  '株式会社', '有限会社', '合同会社', '合資会社', '合名会社',
  '一般社団法人', '一般財団法人', '公益社団法人', '公益財団法人',
  '社会福祉法人', '社会医療法人財団', '社会医療法人', '医療法人社団', '医療法人財団', '医療法人',
  '学校法人', '弁理士法人', '税理士法人', '生活協同組合連合会', '生活協同組合',
  '(株)', '(有)', '(合)'
];

function replaceVariants_(s) {
  return String(s == null ? '' : s).replace(/[⻄⺟‧・･]/g, function (c) {
    return VARIANT_CHARS[c] || c;
  });
}

/** NFKC と異体字の置き換えをしてから前後の空白を落とす。表示にも使える形。 */
function cleanText(s) {
  return replaceVariants_(String(s == null ? '' : s).normalize('NFKC')).replace(/\s+/g, ' ').trim();
}

/** 法人格を外す。表示用（空白は残す）。 */
function stripLegalForms(s) {
  var t = cleanText(s);
  LEGAL_FORMS.forEach(function (f) {
    t = t.split(f).join(' ');
  });
  return t.replace(/\s+/g, ' ').trim();
}

/** 照合キー：法人格・空白・中黒・記号を外して英字を小文字にする。 */
function nameKey(s) {
  return stripLegalForms(s)
    .replace(/[\s・.,、。'"「」『』]/g, '')
    .toLowerCase();
}

/**
 * 見出し行から列の位置を探す（0 始まり。なければ -1）。
 * 既存シートの列は動くことがあるので、位置ではなく見出しの言葉で探す。
 */
function findColumn(header, pattern) {
  for (var i = 0; i < header.length; i++) {
    if (pattern.test(cleanText(header[i]))) return i;
  }
  return -1;
}

// ===== OrderParse.js =====
/**
 * 受注シート（orders）の1行を CSボードの形に読み替える（純粋関数）。
 * 要件定義 §9.2（会社名欄の型）、§18.5（9/1〜9/7 の古い形式）。
 */

var ORDER_MARKS_RE = /^[\u{1F338}\u{1F992}\u{1F35A}\s]+/u; // 🌸 🦒 🍚
var LEGAL_FORM_RE = /(株式会社|有限会社|合同会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|社会福祉法人|医療法人社団|医療法人財団|医療法人|学校法人|弁理士法人|税理士法人|\(株\))/;

/**
 * 会社名欄を分解する。
 * @param {string} raw 受注シート I 列の値
 * @param {function(string):?Object} findAgency 名前から代理店を引く関数（なければ null）
 * @return {{company:string, operator:string, agencyHint:string, subAgency:string,
 *           forAgent:boolean, added:boolean, selfUse:boolean, resale:boolean, notes:string[]}}
 */
function parseCompanyCell(raw, findAgency) {
  findAgency = findAgency || function () { return null; };
  var out = { company: '', operator: '', agencyHint: '', subAgency: '',
              forAgent: false, added: false, selfUse: false, resale: false, successFee: false, notes: [] };
  // (株)(有) はかっことして扱わないよう、先に法人格の言葉に戻す
  var s = cleanText(raw).replace(/\(株\)/g, '株式会社').replace(/\(有\)/g, '有限会社');

  if (/\[for ?AG\]|\(for ?AGENT\)|forエージェント/i.test(s)) out.forAgent = true;
  if (/^\[追加\]/.test(s)) out.added = true;
  if (/^\[成果報酬\]/.test(s)) out.successFee = true;
  s = s.replace(/\[for ?AG\]|\(for ?AGENT\)|^\[追加\]|^\[成果報酬\]/gi, '').replace(ORDER_MARKS_RE, '').trim();

  // かっこの中身を取り出して意味ごとに振り分ける
  var groups = [];
  var take = function (_, inner) { groups.push(inner.trim()); return ' '; };
  // 「（無（直販））」のような二重のかっこは内側から順に外す
  for (var guard = 0; guard < 5 && /\([^()]*\)/.test(s); guard++) s = s.replace(/\(([^()]*)\)/g, take);
  // 閉じかっこが欠けた末尾の「(…」も拾う
  s = s.replace(/\(([^()]*)$/, take);

  groups.forEach(function (g) {
    if (/内部利用/.test(g)) {
      var m = g.match(/内部利用\s*[:：]\s*(.+)$/);
      var before = g.split(/内部利用/)[0].replace(/[\/:：\s]+$/, '').trim();
      if (before) {
        var mm = before.match(/^(.+?)\s*[:：]\s*(.+)$/);
        if (mm) { out.agencyHint = mm[1].trim(); out.subAgency = mm[2].trim(); }
        else out.agencyHint = before;
      }
      if (m) {
        // 「運用会社（内部利用：利用企業）」：かっこの外が運用会社
        out.company = m[1].trim();
        out.operator = 'pending';
      } else {
        // 「利用企業（代理店/内部利用）」：かっこの外が利用企業、運用は代理店
        out.operator = before;
      }
    } else if (/^エンド\s*[:：]/.test(g)) {
      // 「運用会社 内部利用（エンド：利用企業）」
      out.company = g.replace(/^エンド\s*[:：]\s*/, '').trim();
      out.operator = 'pending';
    } else if (/^(経由|代理店)\s*[:：]/.test(g)) {
      out.agencyHint = g.replace(/^(経由|代理店)\s*[:：]\s*/, '').trim();
    } else if (/再販/.test(g)) {
      out.resale = true;
      out.agencyHint = g.split(/[\/:：]/)[0].trim();
    } else if (g === '自社採用') {
      out.selfUse = true;
    } else if (/[:：]/.test(g)) {
      var p = g.split(/[:：]/);
      out.agencyHint = p[0].trim();
      out.subAgency = p.slice(1).join(':').trim();
    } else if (findAgency(g)) {
      out.agencyHint = g;
    } else if (g) {
      out.notes.push(g);
    }
  });

  // かっこの外の「Ｘ 内部利用：Ｙ」（古い形式）
  var outside = s.match(/^(.*?)\s*内部利用\s*(?:エンド)?\s*[:：]\s*(.+)$/);
  if (outside) {
    out.operator = firstCompanyToken_(outside[1]);
    out.company = firstCompanyToken_(outside[2]);
    return finish_(out);
  }

  var base = firstCompanyToken_(s);
  if (out.operator === 'pending') {
    out.operator = base;
    if (!out.company) out.company = base;
  } else {
    out.company = base;
  }
  return finish_(out);
}

/** 先頭の会社名だけを取り出す（後ろに続く媒体名やメモを落とす）。 */
function firstCompanyToken_(s) {
  var t = cleanText(s).replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1')
    .split(/[\/／※]/)[0].trim();
  if (!t) return '';
  var m = t.match(LEGAL_FORM_RE);
  if (m) {
    var idx = t.indexOf(m[0]);
    if (idx === 0) {
      // 「株式会社ＸＹＺ 媒体…」：法人格のあとの最初の空白まで
      var rest = t.slice(m[0].length).trim();
      return (m[0] + rest.split(' ')[0]).trim();
    }
    // 「ＸＹＺ株式会社 媒体…」：法人格まで
    return t.slice(0, idx + m[0].length).trim();
  }
  return t.split(' ')[0];
}

function finish_(out) {
  if (out.operator === 'pending') out.operator = '';
  out.company = cleanText(out.company)
    .replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1')
    .split(/[\/／※]/)[0].replace(/\s*内部利用$/, '').trim();
  if (!nameKey(out.company)) out.company = ''; // 「株式会社」だけ、などは読めないものとして扱う
  out.operator = cleanText(out.operator);
  return out;
}

/** 受注の種類（D:延長, E:トライアル）。 */
function orderKind(extension, trial) {
  if (asBool_(trial)) return 'トライアル';
  if (asBool_(extension)) return '延長';
  return '本契約';
}

function asBool_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

/**
 * 代理店の索引を作る。rows は設定_代理店の [管理番号, 代理店名, 別名, ドメイン, ...]。
 * 戻り値は名前（正規化キー）→ {id, name} の対応。
 */
function buildAgencyIndex(rows) {
  var idx = {};
  rows.forEach(function (r) {
    var id = String(r[0] || '').trim(), name = String(r[1] || '').trim();
    if (!id || !name) return;
    var entry = { id: id, name: name };
    [name].concat(String(r[2] || '').split(/[、,]/)).forEach(function (a) {
      var k = nameKey(a);
      if (k && !idx[k]) idx[k] = entry;
    });
  });
  return idx;
}

/** 代理店名の記入から代理店を引く。直販は {id:'DIRECT'}。見つからなければ null。 */
function lookupAgency(index, text) {
  var t = cleanText(text);
  if (!t) return null;
  if (/直販|^無/.test(t)) return { id: 'DIRECT', name: '直販' };
  return index[nameKey(t)] || null;
}

// ===== Orders.js =====
/**
 * 手順2：受注シートを読み、CSボードの「データ_受注」に書き出す。
 * 受注シートの列（§1.3）：B 日付, C 請求記入済, D 延長, E トライアル, F CS対応済, G for AGENT,
 * H 🌸🦒, I 会社名, J 代理店, K 媒体, L 自動更新, M 単月売上, N 利用期間, O 長期割, P グロス,
 * Q オンボ希望, R 稼働開始日, S 利用期間, T 稼働終了予定日, X トライアルに必要な情報
 */

var ORDER_HEADER = [
  '行 (row)', '日付 (order_date)', '種類 (kind)', '会社 (company)', '照合キー (company_key)',
  '運用会社 (operator)', '代理店番号 (agency_id)', '代理店 (agency)', '代理店の記入 (agency_raw)',
  '媒体 (media)', '自動更新 (auto_renew)', '単月売上 (monthly)', '利用期間 (months)', '長期割 (discount)',
  'グロス (gross)', '稼働開始日 (start)', '稼働終了予定日 (end)', 'CS対応済 (cs_done)',
  'トライアルの情報 (trial_info)', '会社名の記入 (raw_name)', '確認が要る (flags)', 'メモ (notes)'
];

function importOrders() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var id = requireSetting_(settings, '受注シートID');
    var tab = requireSetting_(settings, '受注シートのタブ名');
    var startRow = Number(settings['受注シートの読み取り開始行'] || 6);

    var src = SpreadsheetApp.openById(id).getSheetByName(tab);
    if (!src) throw new Error('受注シートにタブ「' + tab + '」がありません');
    var last = src.getLastRow();
    var values = src.getRange(startRow, 1, Math.max(last - startRow + 1, 0), 24).getValues();

    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var out = [], skippedAgent = 0, skippedBlank = 0;

    values.forEach(function (r, i) {
      var rowNo = startRow + i;
      var date = r[1], raw = r[8];
      if (!date && !raw) return;
      // 会社名欄が空の行（末尾の 2099/12/31 の見本行など）は追うものがないので飛ばす
      if (!cleanText(raw)) { skippedBlank++; return; }
      var p = parseCompanyCell(raw, find);
      if (p.forAgent || String(r[6]).toUpperCase() === 'TRUE') { skippedAgent++; return; }

      var agencyRaw = cleanText(r[9]);
      var agency = find(agencyRaw) || (p.agencyHint && find(p.agencyHint)) || null;
      // 確認が要るもの（人が見て直す）と、ただのメモを分ける
      var flags = [], notes = [];
      if (!p.company) flags.push('会社名が読めない');
      if (!agency) flags.push(agencyRaw ? '代理店が特定できない（記入：' + agencyRaw + '）' : '代理店の記入がない');
      if (p.added) notes.push('追加');
      if (p.resale) notes.push('再販');
      if (p.selfUse) notes.push('自社採用');
      if (p.subAgency) notes.push('2次代理店：' + p.subAgency);

      out.push([
        rowNo, date, orderKind(r[3], r[4]), p.company, nameKey(p.company),
        p.operator, agency ? agency.id : '', agency ? agency.name : '', agencyRaw,
        r[10], r[11], r[12], r[13], r[14], r[15], r[17], r[19], r[5],
        r[23], cleanText(raw), flags.join('、'), notes.join('、')
      ]);
    });

    replaceDataTab_(SHEETS.ORDERS, ORDER_HEADER, out);
    var unknown = out.filter(function (r) { return r[20]; }).length;
    var msg = '受注 ' + out.length + '件を読み取り（for AGENT ' + skippedAgent + '件と会社名が空の行 ' +
      skippedBlank + '件は除外、確認が要る ' + unknown + '件）';
    log_('受注シートの読み取り', unknown ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}

// ===== PeriodParse.js =====
/**
 * 契約期間の読み取り（純粋関数）。
 * 請求シートの会社名欄・Zoho 取引先の「契約内容」に自由に書かれた期間を拾う。要件定義 §19.2。
 *
 * 拾える書き方の例：
 *   2026/12/1～2027/5/31、26/10/8~27/10/2、26/9/29~12/27（終わりの年の省略）、
 *   2026/11/13〜2026/12/12、26/4/16~27/1/15、2026/09/04～2026/10/3
 */

var RANGE_SEP_ = '\\s*[～〜~\\-−–]\\s*';
var DATE_PART_ = '(\\d{2,4}/\\d{1,2}/\\d{1,2}|\\d{1,2}/\\d{1,2})';
// 始まり ～ (終わりの日付 | Nヶ月 | なし)
var PERIOD_RE_ = new RegExp('(?<!\\d)(?<!\\d/)' + DATE_PART_ + RANGE_SEP_ +
  '(?:' + DATE_PART_ + '|(\\d{1,2})\\s*[ヶかカケヵ]月|)', 'g');

/** 'yyyy-mm-dd' にそろえる。 */
function formatYmd(y, m, d) {
  return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
}

/**
 * 1つの日付を読む。年がなければ refYear を使う（refYear もなければ読めない）。
 * 2桁の年は 2000 年代とみなす。
 * @return {?{y:number,m:number,d:number,noYear:boolean}}
 */
function readDate_(s, refYear) {
  var p = String(s).split('/').map(Number);
  var y, m, d, noYear = false;
  if (p.length === 3) { y = p[0]; m = p[1]; d = p[2]; if (y < 100) y += 2000; }
  else if (p.length === 2) { y = refYear || 0; m = p[0]; d = p[1]; noYear = true; }
  else return null;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  if (y && !(y >= 2000 && y < 2100)) return null;
  return { y: y, m: m, d: d, noYear: noYear };
}

/** 始まりの日から N か月の最終日（2026/3/9 から3か月 → 2026/6/8）。 */
function addMonthsEnd_(a, n) {
  var dt = new Date(Date.UTC(a.y, a.m - 1 + n, a.d - 1));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * 文中の期間をすべて拾う。
 * @param {string} text
 * @param {number=} refYear 年が1つも書かれていないときに使う年（Zoho の請求開始月など）
 * @return {Array<{start:string,end:string}>} 'yyyy-mm-dd'。終わりが書かれていなければ end は ''。
 */
function findPeriods(text, refYear) {
  // ①②… は NFKC で数字になり日付とくっつくので、先に空白にする
  var t = cleanText(String(text == null ? '' : text).replace(/[\u2460-\u2473\u3251-\u325F]/g, ' '));
  var out = [], m;
  PERIOD_RE_.lastIndex = 0;
  while ((m = PERIOD_RE_.exec(t)) !== null) {
    var a = readDate_(m[1], null);
    var b = m[2] ? readDate_(m[2], null) : null;
    if (!a) continue;
    // 年の補い：片方にだけ年があればそちらから、どちらにもなければ refYear から
    if (a.noYear) {
      if (b && !b.noYear) {
        a.y = (a.m > b.m) ? b.y - 1 : b.y;
        // 「5/12~27/7/11 14ヶ月」のように後ろに月数があれば、それに合う年を選ぶ
        var dur = t.slice(PERIOD_RE_.lastIndex).match(/^\s*(\d{1,2})\s*[ヶかカケヵ]月/);
        if (dur) {
          var n = Number(dur[1]), best = a.y, bestGap = 99;
          [b.y, b.y - 1, b.y - 2].forEach(function (y) {
            var gap = Math.abs((b.y - y) * 12 + (b.m - a.m) - n);
            if (gap < bestGap) { bestGap = gap; best = y; }
          });
          a.y = best;
        }
      }
      else if (refYear) a.y = refYear;
      else continue;
    }
    var start = formatYmd(a.y, a.m, a.d), end = '';
    if (b) {
      if (b.noYear) b.y = (b.m < a.m || (b.m === a.m && b.d < a.d)) ? a.y + 1 : a.y;
      end = formatYmd(b.y, b.m, b.d);
      if (end < start) continue;
    } else if (m[3]) {
      end = addMonthsEnd_(a, Number(m[3]));
    } else if (!/[～〜~]\s*$/.test(m[0])) {
      continue; // 「1/2-3」のような区切りではないハイフン
    }
    out.push({ start: start, end: end });
  }
  return out;
}

/** いちばん遅い終わりの日。なければ ''。 */
function latestEnd(periods) {
  return periods.reduce(function (acc, p) { return p.end > acc ? p.end : acc; }, '');
}

/** いちばん早い始まりの日。なければ ''。 */
function earliestStart(periods) {
  return periods.reduce(function (acc, p) { return !acc || p.start < acc ? p.start : acc; }, '');
}

/**
 * 自動更新の記載。最後に書かれたものを採る（延長のたびに書き足されるため）。
 * @return {?boolean} あり=true、なし=false、記載なし=null
 */
function autoRenewOf(text) {
  var t = cleanText(text), last = null, m;
  var re = /自動更新\s*(あり|有り|有|なし|無し|無)/g;
  while ((m = re.exec(t)) !== null) last = /^(あり|有り|有)$/.test(m[1]);
  return last;
}

/**
 * 単独の日付セルを 'yyyy-mm-dd' にする（請求シートの「契約満了日」など）。
 * Date でも文字列（2027/3/31、27/3/31、2027-03-31）でも受ける。読めなければ ''。
 */
function normalizeDateCell(v, tz) {
  if (v === '' || v == null) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    if (typeof Utilities !== 'undefined') return Utilities.formatDate(v, tz || 'Asia/Tokyo', 'yyyy-MM-dd');
    return formatYmd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  }
  var s = cleanText(v).replace(/-/g, '/');
  var d = readDate_(s.split(/\s/)[0], null);
  return d ? formatYmd(d.y, d.m, d.d) : '';
}

/** 'yyyy-mm-dd' 同士の日数の差（b - a）。 */
function daysBetween(a, b) {
  var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}

// ===== Repo.js =====
/**
 * データの読み書きを1か所にまとめる（§12.2）。
 * 既存シート（受注・請求・経営管理）は openById で開いて読むだけ。書き込みは CSボード自身のシートだけ。
 */

function board_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/** CSボードのタブを、見出し行を除いて2次元配列で返す。 */
function readTable_(sheetName) {
  var sh = board_().getSheetByName(sheetName);
  if (!sh) throw new Error('タブ「' + sheetName + '」がありません');
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues()
    .filter(function (r) { return String(r[0]).trim() !== ''; });
}

/** CSボードにそのタブがあるか。 */
function hasTab_(sheetName) {
  return !!board_().getSheetByName(sheetName);
}

/** 既存シートを読み取り専用で読む（書き込み用の関数は用意しない）。 */
function readExternalRange_(spreadsheetId, a1) {
  return SpreadsheetApp.openById(spreadsheetId).getRange(a1).getValues();
}

/** データ用のタブを丸ごと書き直す（スクリプトだけが書くタブ）。 */
function replaceDataTab_(sheetName, header, rows) {
  var ss = board_();
  var sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
  sh.setFrozenRows(1);
}

/** 処理ログに1行足す。 */
function log_(job, level, count, message) {
  var sh = board_().getSheetByName(SHEETS.LOG);
  if (!sh) return;
  sh.appendRow([Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), job, level, count, message]);
}

/** 同時に動かないようにロックして実行する。 */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) throw new Error('ほかの処理が動いているため中止しました');
  try { return fn(); } finally { lock.releaseLock(); }
}

// ===== ScheduleParse.js =====
/**
 * トライアルの日程の読み取り（純粋関数）。要件定義 §19.4・§20.4。
 * Zoho 商談の「次のステップ」・商談名、受注シートの「トライアルの情報」から、日付だけを抜き出す。
 * 本文そのものは CSボードに残さない（§19.4：次のステップは原則取り込まない）。
 *
 * 拾う書き方の例：
 *   TR11/6～11/12、11/26～12/2、トライアル・09月17日（木）～10月16日（金）、Tr7/6-7/12
 *   オンボ11/5、10/14トライアルオンボ、1/7オンボ、※1/7：オンボーディング予定
 *   8/16トライアル終了、前回連絡11/27、1/8~利用開始、開始希望日：2026/11/05、12/4（金）～
 */

var SCHED_DATE_ = '((?:\\d{2,4}/)?\\d{1,2}/\\d{1,2})';

/** 年のない日付は、基準日にいちばん近い年にする（90日より先は選びにくくする）。年つきはそのまま。 */
function resolveNear_(s, refYmd) {
  var p = s.split('/').map(Number);
  if (p.length === 3) {
    var y = p[0] < 100 ? p[0] + 2000 : p[0];
    return validYmd_(y, p[1], p[2]);
  }
  var ry = Number(refYmd.slice(0, 4)), best = '', bestGap = Infinity;
  [ry - 1, ry, ry + 1].forEach(function (y) {
    var c = validYmd_(y, p[0], p[1]);
    if (!c) return;
    // 商談のメモは過去の出来事が多いので、90日より先の候補は選びにくくする
    var diff = daysBetween(refYmd, c);
    var gap = diff > 90 ? diff * 3 : Math.abs(diff);
    if (gap < bestGap) { bestGap = gap; best = c; }
  });
  return best;
}

function validYmd_(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y < 2100)) return '';
  return formatYmd(y, m, d);
}

/** 終わりの日を始まりより後になるように合わせる（年をまたぐ 12/28～1/3 など）。 */
function after_(endS, startYmd) {
  var p = endS.split('/').map(Number);
  if (p.length === 3) return resolveNear_(endS, startYmd);
  var y = Number(startYmd.slice(0, 4));
  var e = validYmd_(y, p[0], p[1]);
  if (e && e < startYmd) e = validYmd_(y + 1, p[0], p[1]);
  return e;
}

/** 比べやすい形にそろえる（全角・丸数字・「9月17日」・曜日のかっこ）。 */
function normalizeScheduleText_(text) {
  return cleanText(String(text == null ? '' : text).replace(/[①-⑳㉑-㉟]/g, ' '))
    .replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1/$2')
    .replace(/\(\s*[月火水木金土日](?:曜日?)?\s*\)/g, '');
}

function lastMatch_(t, re) {
  var m, last = null;
  re.lastIndex = 0;
  while ((m = re.exec(t)) !== null) last = m;
  return last;
}

/**
 * 日程を抜き出す。
 * @param {string} text 次のステップ・商談名・トライアルの情報など
 * @param {string} refYmd 年を補うときの基準日（商談の更新日や受注日）
 * @return {{trialStart:string, trialEnd:string, onbo:string, lastContact:string}}
 */
function extractSchedule(text, refYmd) {
  var t = normalizeScheduleText_(text);
  var out = { trialStart: '', trialEnd: '', onbo: '', lastContact: '' };
  if (!t || !refYmd) return out;
  var m;

  // 前回連絡（先に取り出して、ほかの日付と取り違えないよう消す）
  m = lastMatch_(t, new RegExp('前回連絡\\s*[:：]?\\s*' + SCHED_DATE_, 'g'));
  if (m) out.lastContact = resolveNear_(m[1], refYmd);
  t = t.replace(new RegExp('前回連絡\\s*[:：]?\\s*' + SCHED_DATE_, 'g'), ' ');

  // オンボ
  m = lastMatch_(t, new RegExp('(?:' + SCHED_DATE_ + '\\s*[:：]?\\s*(?:トライアル)?\\s*オンボ|オンボ(?:ーディング)?(?:予定|日)?\\s*[:：]?\\s*' + SCHED_DATE_ + ')', 'g'));
  if (m) out.onbo = resolveNear_(m[1] || m[2], refYmd);
  t = t.replace(new RegExp(SCHED_DATE_ + '\\s*[:：]?\\s*(?:トライアル)?\\s*オンボ(?:ーディング)?(?:予定)?|オンボ(?:ーディング)?(?:予定|日)?\\s*[:：]?\\s*' + SCHED_DATE_, 'g'), ' ');

  // 期間（最後に書かれたものを今のトライアルとみなす）
  m = lastMatch_(t, new RegExp('(?<![\\d/])' + SCHED_DATE_ + '\\s*(?:[～〜~\\-−–]|から)\\s*' + SCHED_DATE_ + '(?![\\d/])', 'g'));
  if (m) {
    var s = resolveNear_(m[1], refYmd);
    var e = s ? after_(m[2], s) : '';
    if (s && e && daysBetween(s, e) <= 62) { out.trialStart = s; out.trialEnd = e; }
  }

  // 「8/16トライアル終了」
  if (!out.trialEnd) {
    m = lastMatch_(t, new RegExp(SCHED_DATE_ + '\\s*(?:に)?\\s*(?:トライアル|TR)\\s*終了', 'gi'));
    if (m) out.trialEnd = resolveNear_(m[1], refYmd);
  }

  // 始まりだけ（「1/8~利用開始」「開始希望日：2026/11/05」「TR12/2から」「12/4～」）
  if (!out.trialStart) {
    m = t.match(new RegExp('(?:開始希望日|利用開始希望日|開始日|開始希望)\\s*[:：]?\\s*' + SCHED_DATE_)) ||
        t.match(new RegExp(SCHED_DATE_ + '\\s*[～〜~]?\\s*(?:から)?\\s*(?:の)?\\s*(?:利用)?開始')) ||
        t.match(new RegExp('(?:TR|トライアル)\\s*' + SCHED_DATE_ + '\\s*(?:から|[～〜~])', 'i')) ||
        t.match(new RegExp('(?<![\\d/])' + SCHED_DATE_ + '\\s*[～〜~](?!\\s*\\d)'));
    if (m) out.trialStart = resolveNear_(m[1], refYmd);
  }
  return out;
}

// ===== Yomi.js =====
/**
 * 手順4：ヨミ（トライアルのお客様）の段階を判定し、CSボードの「データ_ヨミ」に書き出す（§20.4）。
 * 材料は受注シート（トライアルの受注・本契約の受注・トライアルの情報）と Zoho 商談（ステージ・日程）。
 * メールと決定報告Chat からの補正は手順5以降で足す。判定の根拠は全件に残す。
 */

var YOMI_STAGE = {
  APPLIED: '申込受付',
  ONBO_PLAN: 'オンボ調整中',
  ONBO_DONE: 'オンボ実施中',
  TRIAL: '稼働中（トライアル）',
  DECIDING: '本契約判断中'
};

var YOMI_HEADER = [
  '照合キー (company_key)', '会社 (company)', '代理店 (agency)', '媒体 (media)', '段階 (stage)',
  '止まっている (stuck)', '受注日 (order_date)', 'トライアル開始 (trial_start)', 'トライアル終了 (trial_end)',
  'オンボ日 (onbo)', '前回連絡 (last_contact)', '最後の動き (last_event)', 'Zohoのステージ (zoho_stage)',
  'Zohoの更新日 (zoho_updated)', '判定の根拠 (reason)', '受注シートの行 (order_row)'
];

/** 失注・正式受注などで、ヨミから外れる Zoho のステージ。 */
var ZOHO_LOST_STAGES = ['失注', '競合選択による失注'];

/** トライアルの最中・判断中とみなす Zoho のステージ（受注シートにない商談を拾うとき）。 */
var ZOHO_TRIAL_STAGES = ['トライアル受注', '口頭受注'];

/**
 * ヨミの段階を判定する（純粋関数）。
 * @param {Array<Array>} orders データ_受注の行
 * @param {Array<Array>} deals データ_Zoho商談の行
 * @param {string} today 'yyyy-mm-dd'
 * @param {{trialDays:number, stuckDays:number, zohoOnlyDays:number}} opt
 * @param {function(*):string} toYmd
 * @return {{rows:Array<Array>, moved:number, lost:number}}
 */
function buildYomi(orders, deals, today, opt, toYmd) {
  var O = function (k) { return colOf_(ORDER_HEADER, k); };
  var D = function (k) { return colOf_(ZOHO_DEAL_HEADER, k); };

  // 会社ごとの最新のトライアル受注と、本契約・延長の受注日
  var trials = {}, paid = {};
  orders.forEach(function (r) {
    var key = String(r[O('company_key')] || '');
    if (!key) return;
    var date = toYmd(r[O('order_date')]);
    if (r[O('kind')] === 'トライアル') {
      if (!trials[key] || date >= trials[key].date) trials[key] = { date: date, row: r };
    } else {
      (paid[key] = paid[key] || []).push(date);
    }
  });

  // 会社ごとに、いちばん新しく更新された商談
  var dealBy = {};
  deals.forEach(function (r) {
    var key = String(r[D('company_key')] || '');
    if (!key) return;
    var up = toYmd(r[D('updated')]);
    if (!dealBy[key] || up > dealBy[key].updated) dealBy[key] = { updated: up, row: r };
  });

  // 受注シートにトライアルがないのに、Zoho ではトライアル中の商談（9月より前の受注など）も拾う
  Object.keys(dealBy).forEach(function (key) {
    if (trials[key]) return;
    var d = dealBy[key];
    var name = String(d.row[D('deal_name')]);
    if (ZOHO_TRIAL_STAGES.indexOf(String(d.row[D('stage')])) < 0) return;
    if (/for\s*(エージェント|AG)/i.test(name)) return;
    // 日付のない商談は判断できないので拾わない。トライアルの日付が直近 zohoOnlyDays 日以内のものだけ
    var since = toYmd(d.row[D('trial_start')]);
    var last = toYmd(d.row[D('trial_end')]) || since;
    if (!last || daysBetween(last, today) > opt.zohoOnlyDays) return;
    trials[key] = { date: since || last, row: null, zohoOnly: true, deal: d.row };
  });

  var rows = [], moved = 0, lost = 0;
  Object.keys(trials).forEach(function (key) {
    var t = trials[key], r = t.row || [];
    // 本契約・延長の受注がトライアルより後にあれば、契約中へ移っている
    if ((paid[key] || []).some(function (d) { return d >= t.date; })) { moved++; return; }

    var deal = t.zohoOnly ? t.deal : (dealBy[key] && dealBy[key].updated >= t.date ? dealBy[key].row : null);
    var stage = deal ? String(deal[D('stage')]) : '';
    if (ZOHO_LOST_STAGES.indexOf(stage) >= 0) { lost++; return; }

    // 日程：Zoho の商談を優先し、なければ受注シートのトライアルの情報から
    var fromOrder = t.zohoOnly ? extractSchedule('', t.date) : extractSchedule(r[O('trial_info')], t.date);
    var pick = function (k, orderValue) { return (deal && toYmd(deal[D(k)])) || orderValue || ''; };
    var trialStart = pick('trial_start', toYmd(r[O('start')]) || fromOrder.trialStart);
    var trialEnd = pick('trial_end', toYmd(r[O('end')]) || fromOrder.trialEnd);
    var onbo = pick('onbo', fromOrder.onbo);
    var lastContact = deal ? toYmd(deal[D('last_contact')]) : '';
    if (!trialStart && trialEnd) {
      trialStart = addDays_(trialEnd, -(opt.trialDays - 1)); // 「12/2トライアル終了」だけのときは日数から逆算
    }
    if (trialStart && !trialEnd) {
      trialEnd = addDays_(trialStart, opt.trialDays - 1); // 終わりの記載がなければトライアルの日数から
    }

    var st, why = [];
    if (stage === '口頭受注' || stage === '正式受注') {
      st = YOMI_STAGE.DECIDING;
      why.push('Zoho が' + stage + (stage === '正式受注' ? '（受注シートに本契約がまだない）' : ''));
    } else if (trialEnd && trialEnd < today) {
      st = YOMI_STAGE.DECIDING; why.push('トライアル終了 ' + trialEnd + ' を過ぎた');
    } else if (trialStart && trialStart <= today) {
      st = YOMI_STAGE.TRIAL; why.push('トライアル ' + trialStart + '〜' + (trialEnd || ''));
    } else if (onbo) {
      // オンボの日が決まったら「実施中」（モックの分け方）。開始日の前まで
      st = YOMI_STAGE.ONBO_DONE; why.push('オンボ ' + onbo + (onbo <= today ? ' 実施済み' : ' 予定') + '、開始前');
    } else if (trialStart) {
      st = YOMI_STAGE.ONBO_PLAN; why.push('開始予定 ' + trialStart + '、オンボの日は未定');
    } else {
      st = YOMI_STAGE.APPLIED; why.push('日程の記載なし');
    }
    why.push(t.zohoOnly ? '出どころ：Zoho 商談のみ（受注シートにトライアルの行がない）' :
      deal ? '出どころ：受注シート＋Zoho 商談' + (stage ? '（' + stage + '）' : '') : '出どころ：受注シート');

    // 最後の動き：受注日・オンボ・開始・終了・前回連絡のうち、今日までで一番新しいもの
    var lastEvent = [t.date, onbo, trialStart, trialEnd, lastContact].reduce(function (acc, d) {
      return d && d <= today && d > acc ? d : acc;
    }, '');
    // 止まっている：最後の動きから stuckDays 日を超え、この先の予定（オンボ・開始・終了）もない
    var hasPlan = [onbo, trialStart, trialEnd].some(function (d) { return d && d > today; });
    var stuck = !!lastEvent && daysBetween(lastEvent, today) > opt.stuckDays && !hasPlan;

    rows.push([
      key, t.zohoOnly ? deal[D('company')] : r[O('company')], t.zohoOnly ? '' : r[O('agency')],
      t.zohoOnly ? '' : r[O('media')], st, stuck ? '止まっている' : '',
      t.zohoOnly ? '' : t.date, trialStart, trialEnd, onbo, lastContact, lastEvent, stage,
      deal ? toYmd(deal[D('updated')]) : '', why.join('。'), t.zohoOnly ? '' : r[O('row')]
    ]);
  });

  var order = [YOMI_STAGE.APPLIED, YOMI_STAGE.ONBO_PLAN, YOMI_STAGE.ONBO_DONE, YOMI_STAGE.TRIAL, YOMI_STAGE.DECIDING];
  rows.sort(function (a, b) {
    return order.indexOf(a[4]) - order.indexOf(b[4]) || String(a[6]).localeCompare(String(b[6]));
  });
  return { rows: rows, moved: moved, lost: lost };
}

/** 'yyyy-mm-dd' に日数を足す。 */
function addDays_(ymd, n) {
  var p = ymd.split('-').map(Number);
  var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function buildYomiTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = String(settings['タイムゾーン'] || 'Asia/Tokyo').trim();
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var opt = {
      trialDays: Number(settings['トライアルの日数'] || 7),
      stuckDays: Number(settings['ヨミで止まっているとみなす日数'] || 7),
      zohoOnlyDays: Number(settings['Zohoだけのトライアルを拾う日数'] || 90)
    };
    var read = function (name) { return hasTab_(name) ? readTable_(name) : []; };
    var res = buildYomi(read(SHEETS.ORDERS), read(SHEETS.ZOHO_DEALS), today, opt,
      function (v) { return normalizeDateCell(v, tz); });
    replaceDataTab_(SHEETS.YOMI, YOMI_HEADER, res.rows);

    var count = {};
    res.rows.forEach(function (r) { count[r[4]] = (count[r[4]] || 0) + 1; });
    var stuck = res.rows.filter(function (r) { return r[5]; }).length;
    var parts = Object.keys(YOMI_STAGE).map(function (k) { return YOMI_STAGE[k] + ' ' + (count[YOMI_STAGE[k]] || 0); });
    var msg = 'ヨミ ' + res.rows.length + '社（' + parts.join('、') + '。止まっている ' + stuck + '社）。' +
      '本契約に移った ' + res.moved + '社・Zoho で失注 ' + res.lost + '社は外した';
    log_('ヨミの判定', 'OK', res.rows.length, msg);
    return msg;
  });
}

// ===== Zoho.js =====
/**
 * 手順3：Zoho の取引先 CSV を読み、CSボードの「データ_Zoho取引先」に書き出す。
 * CSV は設定_全般の「Zoho取込フォルダID」のフォルダに置いてもらう（§19.5）。Zoho には書き込まない。
 * 取り込む列は §19.4 のとおり。氏名・電話などはそもそも取引先の CSV に含めない。
 */

var ZOHO_ACCOUNT_HEADER = [
  '取引先番号 (account_no)', 'データID (record_id)', '会社 (company)', '照合キー (company_key)',
  'RPAステータス (rpa_status)', '代理店番号 (agency_id)', '代理店 (agency)', '経由の記入 (via_raw)',
  '利用媒体 (media)', '請求開始月 (billing_start)', '始まり (start)', '満了日 (end)',
  '自動更新 (auto_renew)', '期間の数 (period_count)', '契約内容 (contract_text)', '確認が要る (flags)'
];

/** 見出しで列を探す。取引先の CSV かどうかの判定にも使う。 */
function zohoAccountColumns_(header) {
  var cols = {
    recordId: findColumn(header, /^データID$/),
    no: findColumn(header, /^取引先番号$/),
    name: findColumn(header, /^取引先名$/),
    status: findColumn(header, /^RPAステータス$/),
    via: findColumn(header, /^経由$/),
    contract: findColumn(header, /^契約内容$/),
    media: findColumn(header, /^利用媒体$/),
    billingStart: findColumn(header, /^請求開始月$/)
  };
  var ok = cols.no >= 0 && cols.name >= 0 && cols.contract >= 0 && cols.status >= 0;
  return ok ? cols : null;
}

/** Zoho 取引先の1行を読み替える（純粋関数）。 */
function zohoAccountRecord(r, cols, find) {
  var get = function (k) { return cols[k] >= 0 ? r[cols[k]] : ''; };
  var p = parseCompanyCell(get('name'), find);
  var viaRaw = cleanText(get('via'));
  var agency = find(viaRaw) || (p.agencyHint && find(p.agencyHint)) || null;
  var billingStart = normalizeDateCell(get('billingStart'));
  var refYear = billingStart ? Number(billingStart.slice(0, 4)) : null;
  var text = String(get('contract') || '');
  var periods = findPeriods(text, refYear);
  var end = latestEnd(periods);
  var renew = autoRenewOf(text);
  var status = cleanText(get('status'));

  var flags = [];
  if (!p.company) flags.push('会社名が読めない');
  if (viaRaw && !agency) flags.push('代理店が特定できない（記入：' + viaRaw + '）');
  if (status === '稼働中' && !periods.length) flags.push('契約内容から期間が読めない');
  else if (status === '稼働中' && !end) flags.push('契約内容に終わりの日がない');

  return [
    cleanText(get('no')), cleanText(get('recordId')), p.company, nameKey(p.company), status,
    agency ? agency.id : (viaRaw ? '' : 'DIRECT'), agency ? agency.name : (viaRaw ? '' : '直販'), viaRaw,
    cleanText(get('media')), billingStart, earliestStart(periods), end,
    renew === null ? '' : (renew ? 'あり' : 'なし'), periods.length, cleanText(text), flags.join('、')
  ];
}

/**
 * フォルダの中で、見出しが colsFn に合ういちばん新しい CSV を探す（取引先・商談の見分けは見出しで行う）。
 * @return {?{file:File, rows:Array<Array<string>>, cols:Object, updated:Date}}
 */
function latestZohoCsv_(folderId, colsFn) {
  var files = DriveApp.getFolderById(folderId).getFiles();
  var best = null;
  while (files.hasNext()) {
    var f = files.next();
    if (!/\.csv$/i.test(f.getName()) && f.getMimeType() !== 'text/csv') continue;
    if (best && f.getLastUpdated() <= best.updated) continue;
    var rows = Utilities.parseCsv(f.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
    var cols = rows.length ? colsFn(rows[0]) : null;
    if (cols) best = { file: f, rows: rows, cols: cols, updated: f.getLastUpdated() };
  }
  return best;
}

function importZohoAccounts() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var folderId = requireSetting_(settings, 'Zoho取込フォルダID');
    var found = latestZohoCsv_(folderId, zohoAccountColumns_);
    if (!found) {
      var none = 'Zoho取込フォルダに取引先の CSV がありません（見出しに「取引先番号」「契約内容」がある CSV を置いてください）';
      log_('Zoho取引先の読み取り', '確認', 0, none);
      return none;
    }
    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var out = found.rows.slice(1).filter(function (r) { return r.join('').trim(); })
      .map(function (r) { return zohoAccountRecord(r, found.cols, find); });

    replaceDataTab_(SHEETS.ZOHO_ACCOUNTS, ZOHO_ACCOUNT_HEADER, out);
    var flagged = out.filter(function (r) { return r[15]; }).length;
    var msg = 'Zoho取引先 ' + out.length + '件を読み取り（' + found.file.getName() + '、確認が要る ' + flagged + '件）';
    log_('Zoho取引先の読み取り', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}

// ---- 商談（手順4で使う） ----

var ZOHO_DEAL_HEADER = [
  'データID (record_id)', '会社 (company)', '照合キー (company_key)', 'ステージ (stage)',
  '完了予定日 (close_date)', '更新日 (updated)', '担当 (owner)', 'トライアル開始 (trial_start)',
  'トライアル終了 (trial_end)', 'オンボ日 (onbo)', '前回連絡 (last_contact)', '商談名 (deal_name)'
];

function zohoDealColumns_(header) {
  var cols = {
    recordId: findColumn(header, /^データID$/),
    name: findColumn(header, /^商談名$/),
    account: findColumn(header, /^取引先名$/),
    stage: findColumn(header, /^ステージ$/),
    close: findColumn(header, /^完了予定日$/),
    owner: findColumn(header, /^商談の担当者$/),
    updated: findColumn(header, /^更新日時$/),
    next: findColumn(header, /^次のステップ$/)
  };
  return (cols.stage >= 0 && cols.account >= 0 && cols.updated >= 0) ? cols : null;
}

/**
 * Zoho 商談の1行を読み替える（純粋関数）。
 * 「次のステップ」は日付だけを抜き出し、本文は返さない（§19.4）。
 */
function zohoDealRecord(r, cols) {
  var get = function (k) { return cols[k] >= 0 ? r[cols[k]] : ''; };
  var company = parseCompanyCell(get('account')).company;
  var updated = normalizeDateCell(String(get('updated')).split(/[ T]/)[0]);
  var ref = updated || normalizeDateCell(get('close'));
  // 次のステップを優先し、なければ商談名の「Tr9/19-9/25」から
  var a = extractSchedule(get('next'), ref);
  var b = extractSchedule(get('name'), ref);
  return [
    cleanText(get('recordId')), company, nameKey(company), cleanText(get('stage')),
    normalizeDateCell(get('close')), updated, cleanText(get('owner')),
    a.trialStart || b.trialStart, a.trialEnd || b.trialEnd, a.onbo || b.onbo, a.lastContact,
    cleanText(get('name'))
  ];
}

function importZohoDeals() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var folderId = requireSetting_(settings, 'Zoho取込フォルダID');
    var found = latestZohoCsv_(folderId, zohoDealColumns_);
    if (!found) {
      var none = 'Zoho取込フォルダに商談の CSV がありません（見出しに「ステージ」「取引先名」「更新日時」がある CSV を置いてください）';
      log_('Zoho商談の読み取り', '確認', 0, none);
      return none;
    }
    var out = found.rows.slice(1).filter(function (r) { return r.join('').trim(); })
      .map(function (r) { return zohoDealRecord(r, found.cols); });
    replaceDataTab_(SHEETS.ZOHO_DEALS, ZOHO_DEAL_HEADER, out);
    var msg = 'Zoho商談 ' + out.length + '件を読み取り（' + found.file.getName() + '）';
    log_('Zoho商談の読み取り', 'OK', out.length, msg);
    return msg;
  });
}
