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
  YOMI: 'データ_ヨミ',
  EXCLUDE: '設定_除外',
  MAILS: 'データ_メール',
  THREADS: 'データ_スレッド',
  ROUTE_RULES: '設定_振り分け',
  ROUTES: 'データ_振り分け',
  TODOS: 'データ_やること',
  AUTO_LOG: 'データ_自動の記録',
  MANUAL_STATES: '入力_状態',
  ROUTE_FIXES: '入力_振り分けの修正',
  DOMAIN_COMPANIES: '入力_ドメインの会社',
  REVIEW_DONE: '入力_要確認の対応',
  HAND_TODOS: '入力_手で追加',
  DECISIONS: 'データ_決定報告',
  DECISION_MATCH: 'データ_決定報告の照合',
  HEADINGS: '設定_見出し',
  FIELD_ALIASES: '設定_項目名の別名',
  CHAT_SPACES: '設定_チャット',
  CHAT_MSGS: 'データ_チャット',
  ORDERS_CHECK: 'データ_受注シートへの反映',
  MEDIA: '設定_媒体',
  QUOTE_MAILS: 'データ_見積メール',
  QUOTES: 'データ_見積',
  CONTACTS: 'データ_接点'
};

/** 設定_全般を {項目: 値} で返す。 */
function getGeneralSettings() {
  var rows = readTable_(SHEETS.GENERAL);
  var out = {};
  rows.forEach(function (r) {
    var key = String(r[0] || '').trim();
    if (key) out[key] = r[1];
  });
  BOARD_TZ_ = String(out['タイムゾーン'] || '').trim() || BOARD_TZ_;
  return out;
}

/** 最後に読んだ設定のタイムゾーン（処理ログの時刻などに使う）。設定を読む前はスクリプトのタイムゾーン。 */
var BOARD_TZ_ = '';

/** 設定のタイムゾーン。空ならスクリプトのタイムゾーン。 */
function boardTimeZone_(settings) {
  var tz = settings ? String(settings['タイムゾーン'] || '').trim() : BOARD_TZ_;
  return tz || BOARD_TZ_ || Session.getScriptTimeZone();
}

/**
 * 日付の設定値を 'yyyy-MM-dd' で返す。シートで日付型になっていても、文字で書かれていても読む。読めなければ止める。
 */
function requireDateSetting_(settings, key, tz) {
  var v = settings[key];
  if (v === '' || v == null) throw new Error('設定_全般の「' + key + '」が空です');
  var d = normalizeDateCell(v, tz);
  if (!d) throw new Error('設定_全般の「' + key + '」を日付として読めません（' + v + '）。2026-11-01 のように書いてください');
  return d;
}

/** 設定_全般の「、」区切りの値を配列にする。空なら止める。 */
function requireList_(settings, key) {
  var list = requireSetting_(settings, key).split(/[、,]/).map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  if (!list.length) throw new Error('設定_全般の「' + key + '」が空です');
  return list;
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

/**
 * 言葉が媒体名かを答える関数を返す（設定_媒体の「書き方」と「画面に出す名前」。大文字・小文字、空白の違いは気にしない）。
 * 会社名欄の「株式会社Ｘ OfferBox」のように、英字の社名のうしろに書かれた媒体名を社名に含めないために使う。
 */
function getMediaCheck() {
  return mediaCheckOf(hasTab_(SHEETS.MEDIA) ? readTable_(SHEETS.MEDIA) : []);
}

/** 設定_媒体の行 [書き方, 画面に出す名前] から、媒体名かを答える関数を作る（純粋関数）。 */
function mediaCheckOf(rows) {
  var keys = {};
  (rows || []).forEach(function (r) {
    [r[0], r[1]].forEach(function (v) { var k = mediaKey(v); if (k) keys[k] = true; });
  });
  return function (word) { return !!keys[mediaKey(word)]; };
}
