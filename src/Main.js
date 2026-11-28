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
  var msg = importOrders();
  SpreadsheetApp.getUi().alert(msg);
}

function menuImportBilling() {
  SpreadsheetApp.getUi().alert(importBilling());
}

function menuImportZohoAccounts() {
  SpreadsheetApp.getUi().alert(importZohoAccounts());
}

function menuBuildContracts() {
  SpreadsheetApp.getUi().alert(buildContractsTab());
}

/** 受注 → 請求 → Zoho → 契約のまとめ、を順に動かす。 */
function runAll() {
  return [importOrders(), importBilling(), importZohoAccounts(), buildContractsTab()];
}

function menuRunAll() {
  SpreadsheetApp.getUi().alert(runAll().join('\n'));
}
