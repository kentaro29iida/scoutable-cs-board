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
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(safeRows_(rows));
  sh.setFrozenRows(1);
}

/**
 * 「=」「+」「-」「@」で始まる文字は数式として読まれるので、先頭に ' を付けて文字のまま書く。
 * メールの件名など、外から来た文字をシートに書くときの用心。
 */
function safeRows_(rows) {
  return rows.map(function (r) {
    return r.map(function (v) { return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v; });
  });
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
