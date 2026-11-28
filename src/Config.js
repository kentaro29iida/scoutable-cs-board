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
  THREADS: 'データ_スレッド'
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
