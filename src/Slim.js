/**
 * タブを軽く保つ（CSボードのスプレッドシートが、古い記録と、使っていない行・列で大きくならないように）。
 *
 * - 処理ログ：新しいほうから「処理ログに残す行数」（設定_全般）だけ残し、古い行を消す。
 * - データ_自動の記録：「自動の記録を残す日数」（設定_全般）より前の行を消す。消した変更は「元に戻す」ができなくなる。
 * - 「データ_」で始まるタブと処理ログ：下と右の、使っていない行と列を消す。書いてある中身は消さない。
 *   行や列が足りなくなれば、書くときに自動で増える（ensureGrid_）。
 * - 「設定_」「入力_」のタブ（人が直す・人の操作を残すタブ）には触らない。
 * - 設定が空のものは、消さずにそのまま残す。
 * 1日1回、シートの読み直しのときに動く（slimBoardDaily）。メニューの「タブを軽くする」からも動かせる。
 */

var SLIM_DAY_KEY_ = 'SLIM_DAY';
/** 残しておく空きの行・列（毎回消して毎回増やすことにならないよう、空きがこの2倍を超えたタブだけを詰める）。 */
var SLIM_SPARE_ROWS_ = 30;
var SLIM_SPARE_COLS_ = 2;

/**
 * 下に足していく記録のうち、古いほうから消す行の数（新しいほうから keep 行を残す）。
 * @param {number} total いまの行の数（見出しを除く）
 * @param {number} keep 残す行の数。0 や空なら消さない
 */
function oldRowsToDrop(total, keep) {
  var k = Number(keep) || 0;
  if (k <= 0 || total <= k) return 0;
  return total - k;
}

/**
 * 日時の古い順に並んだ記録のうち、先頭から続けて cutoff より前の行の数。
 * 日時が読めない行や、cutoff 以降の行に当たったら、そこで止める（順が乱れていても、新しい行は消さない）。
 * @param {string[]} dates 'yyyy-MM-dd' で始まる日時（上から順）
 * @param {string} cutoff 'yyyy-MM-dd'。この日より前を数える
 */
function leadingOlderThan(dates, cutoff) {
  var n = 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(cutoff || ''))) return 0;
  for (var i = 0; i < dates.length; i++) {
    var d = String(dates[i] || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d >= cutoff) break;
    n++;
  }
  return n;
}

/**
 * タブの下と右で、消してよい行と列の数。空きが spare の2倍を超えたときだけ、spare を残して消す。
 * @param {{maxRows:number, maxCols:number, lastRow:number, lastCol:number}} g タブの大きさと、中身のある最後の行・列
 * @return {{rows:number, cols:number}}
 */
function gridTrim(g, spareRows, spareCols) {
  var usedRows = Math.max(g.lastRow, 1), usedCols = Math.max(g.lastCol, 1);
  var freeRows = g.maxRows - usedRows, freeCols = g.maxCols - usedCols;
  return {
    rows: freeRows > spareRows * 2 ? freeRows - spareRows : 0,
    cols: freeCols > spareCols * 2 ? freeCols - spareCols : 0
  };
}

/** 1日1回だけ軽くする（シートの読み直しから呼ぶ。その日にもう済んでいれば ''）。 */
function slimBoardDaily() {
  var today = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd');
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(SLIM_DAY_KEY_) === today) return '';
  var msg = slimBoard();
  props.setProperty(SLIM_DAY_KEY_, today);
  return msg;
}

/** タブを軽くする（メニュー・定期実行から）。 */
function slimBoard() {
  var settings = getGeneralSettings();
  var tz = boardTimeZone_(settings);
  var keepLog = Number(settings['処理ログに残す行数'] || 0);
  var keepAutoDays = Number(settings['自動の記録を残す日数'] || 0);
  // 書き直し（シートのロック）とメールの取り込み（メールのロック）の両方を止めてから動かす。行を消す途中で書き足されないように
  return withLock_(function () {
    return withLock_(function () {
      var ss = board_();
      var parts = [];

      // 処理ログ：古い行を消す
      var logSheet = ss.getSheetByName(SHEETS.LOG);
      var logDrop = logSheet ? oldRowsToDrop(Math.max(logSheet.getLastRow() - 1, 0), keepLog) : 0;
      if (logDrop) logSheet.deleteRows(2, logDrop);
      parts.push(keepLog ? '処理ログ ' + logDrop + '行' : '処理ログはそのまま（設定_全般の「処理ログに残す行数」が空）');

      // データ_自動の記録：古い日の行を消す
      var autoSheet = ss.getSheetByName(SHEETS.AUTO_LOG);
      var autoDrop = 0;
      if (keepAutoDays && autoSheet && autoSheet.getLastRow() > 1) {
        var cutoff = Utilities.formatDate(new Date(Date.now() - keepAutoDays * 86400000), tz, 'yyyy-MM-dd');
        var at = headerIndex(AUTO_LOG_HEADER, 'at');
        var dates = autoSheet.getRange(2, at + 1, autoSheet.getLastRow() - 1, 1).getDisplayValues().map(function (r) { return r[0]; });
        autoDrop = leadingOlderThan(dates, cutoff);
        // 見出しのほかに1行は残す（固定した見出しだけのタブにはできないため）
        autoDrop = Math.min(autoDrop, dates.length - 1);
        if (autoDrop > 0) { autoSheet.deleteRows(2, autoDrop); touchBoard_(SHEETS.AUTO_LOG); }
      }
      parts.push(keepAutoDays ? '自動の記録 ' + Math.max(autoDrop, 0) + '行（' + keepAutoDays + '日より前）'
        : '自動の記録はそのまま（設定_全般の「自動の記録を残す日数」が空）');

      // 使っていない行と列を消す（データ_ のタブと処理ログだけ）
      var rows = 0, cols = 0, tabs = 0;
      ss.getSheets().forEach(function (sh) {
        var name = sh.getName();
        if (name.indexOf('データ_') !== 0 && name !== SHEETS.LOG) return;
        var g = { maxRows: sh.getMaxRows(), maxCols: sh.getMaxColumns(), lastRow: sh.getLastRow(), lastCol: sh.getLastColumn() };
        var t = gridTrim(g, SLIM_SPARE_ROWS_, SLIM_SPARE_COLS_);
        if (t.rows) sh.deleteRows(g.maxRows - t.rows + 1, t.rows);
        if (t.cols) sh.deleteColumns(g.maxCols - t.cols + 1, t.cols);
        if (t.rows || t.cols) { rows += t.rows; cols += t.cols; tabs++; }
      });
      parts.push('使っていない行 ' + rows + '・列 ' + cols + '（' + tabs + 'タブ）');

      var msg = 'タブを軽くした。消したもの：' + parts.join('、');
      if (logDrop || autoDrop > 0 || tabs) log_('タブを軽くする', 'OK', logDrop + Math.max(autoDrop, 0), msg);
      return msg;
    }, 'mail');
  });
}
