/**
 * スプレッドシートを開いたときにメニューを出す。手で動かす入口。
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('CSボード')
    .addItem('受注シートを読み取る', 'menuImportOrders')
    .addToUi();
}

function menuImportOrders() {
  var msg = importOrders();
  SpreadsheetApp.getUi().alert(msg);
}
