/**
 * スプレッドシートを開いたときにメニューを出す。手で動かす入口。
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('CSボード')
    .addItem('受注シートを読み取る', 'menuImportOrders')
    .addItem('請求シートを読み取る', 'menuImportBilling')
    .addItem('Zoho取引先のCSVを読み取る', 'menuImportZohoAccounts')
    .addItem('契約をまとめる（満了日）', 'menuBuildContracts')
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

/** 受注 → 請求 → Zoho → 契約のまとめ、を順に動かす。途中で失敗しても残りは続ける。 */
function runAll() {
  return [
    runStep_('受注シートの読み取り', importOrders),
    runStep_('請求シートの読み取り', importBilling),
    runStep_('Zoho取引先の読み取り', importZohoAccounts),
    runStep_('契約のまとめ', buildContractsTab)
  ].map(function (r) { return r.message; });
}

function menuRunAll() {
  SpreadsheetApp.getUi().alert(runAll().join('\n'));
}
