/**
 * データの読み書きを1か所にまとめる（§12.2）。
 * 既存シート（受注・請求・経営管理）は openById で開いて読むだけ。書き込みは CSボード自身のシートだけ。
 */

function board_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * CSボードの持ち主（cs-board@）のアカウントで動いているかを確かめる。違えば止める。
 * メールやチャットを読む処理は、動かした人のアカウントの Gmail・Chat を読むため、ほかの人が押すとその人のメールを取り込んでしまう。
 * （見積もりのメールの過去分だけは、グループ宛てのメールに絞ったうえで、ほかの人のアカウントからも読める）
 * 持ち主やアカウントが取れないとき（共有ドライブなど）は確かめない。
 */
function requireBoardOwner(what) {
  var me = '', owner = '';
  try { me = String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { /* 取れなければ確かめない */ }
  try { owner = String(board_().getOwner().getEmail() || '').toLowerCase(); } catch (e) { /* 取れなければ確かめない */ }
  if (me && owner && me !== owner) {
    throw new Error(what + 'は、CSボードの持ち主（' + owner + '）のアカウントで行ってください。' +
      'いまのアカウント（' + me + '）で行うと、その人のメールやチャットを読んでしまいます');
  }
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
  var digest = tabDigest(header, rows);
  if (sameAsLastWrite(sh, sheetName, digest, rows.length)) return;
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(safeRows_(rows));
  sh.setFrozenRows(1);
  rememberWrite(sheetName, digest);
  touchBoard_(sheetName);
  // 受注・請求・Zoho・契約・ヨミを書き直したら、覚えておいた会社名の辞書を捨てる（次に使うときに作り直す）
  try { CacheService.getScriptCache().remove(COMPANY_NAMES_KEY_); } catch (e) { /* 捨てられなくても6時間で切れる */ }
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
  // 定期実行のときは、失敗だけを残す（5分おきの記録で処理ログが埋まらないように）
  if (QUIET_LOG_ && level !== '失敗') return;
  var sh = board_().getSheetByName(SHEETS.LOG);
  if (!sh) return;
  sh.appendRow([Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd HH:mm'), job, level, count, message]);
}

/** true のあいだは、処理ログに失敗だけを書く（定期実行で使う）。 */
var QUIET_LOG_ = false;

/**
 * 同時に動かないようにロックして実行する。
 * メールの取り込み（kind = 'mail'）は書き込むタブが別なので、シートの読み取りとは別のロックにする。
 * そうしないと、5分おきのメール取り込みと1時間おきの読み直しが互いを待って止まる。
 */
function withLock_(fn, kind) {
  var lock = kind === 'mail' ? LockService.getDocumentLock() : LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) throw new Error('ほかの処理が動いているため中止しました');
  try { return fn(); } finally { lock.releaseLock(); }
}

// ---- 軽く読むための道具（画面から使う） ----

var BOARD_VERSION_KEY_ = 'BOARD_VERSION';
var TAB_VERSION_PREFIX_ = 'BV|';
var TAB_HASH_PREFIX_ = 'TH|';

/**
 * CSボードのデータを書き換えたことを残す（更新の印）。画面は印が変わっていなければ読み直さない。
 * データを書く関数（replaceTextTab_・appendDataRows_・replaceDataTab_ など）から、書いたタブの名前つきで呼ぶ。
 * 全体の印と、タブごとの印を変える。画面のデータは、使うタブの印が変わった部分だけを読み直す。
 * タブの名前がないときは、すべての部分を読み直させる（'*' の印を変える）。
 * @param {string=} sheetName
 */
function touchBoard_(sheetName) {
  forgetRunRows(sheetName);
  try {
    // 同じミリ秒に2回書いても印が同じにならないよう、乱数を足す（同じ印だと、古い画面のデータを使い回してしまう）
    var t = Date.now() + '-' + Math.random().toString(36).slice(2, 8), p = {};
    p[BOARD_VERSION_KEY_] = t;
    p[TAB_VERSION_PREFIX_ + (sheetName || '*')] = t;
    PropertiesService.getScriptProperties().setProperties(p);
  } catch (e) { /* 印が残せなくても書き込みは続ける */ }
}

/**
 * いくつかのタブの印をつないだもの（画面のデータの部分ごとの覚え先に使う）。'*' の印も必ず含める。
 * @param {Object<string,string>} props スクリプトのプロパティ（getProperties() の結果。1回だけ読んで使い回す）
 * @param {string[]} sheetNames
 */
function tabsVersion(props, sheetNames) {
  return ['*'].concat(sheetNames).map(function (n) { return props[TAB_VERSION_PREFIX_ + n] || '0'; }).join('.');
}

/**
 * データのタブに書く中身の指紋（前回と同じ中身なら書かずに済ませるため）。作れなければ ''。
 */
function tabDigest(header, rows) {
  try {
    return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,
      JSON.stringify([header, rows]), Utilities.Charset.UTF_8));
  } catch (e) {
    return '';
  }
}

/**
 * 前回書いた中身と同じか（指紋が同じで、タブの行の数も同じ）。同じなら書き直さなくてよい。
 * 行の数がタブと違えば（人が消したなど）書き直す。
 */
function sameAsLastWrite(sh, sheetName, digest, rowCount) {
  if (!digest) return false;
  try {
    return PropertiesService.getScriptProperties().getProperty(TAB_HASH_PREFIX_ + sheetName) === digest &&
      sh.getLastRow() - 1 === rowCount;
  } catch (e) {
    return false;
  }
}

/** 書き終えたあとに、中身の指紋を残す（書くのに失敗したら残さない）。 */
function rememberWrite(sheetName, digest) {
  if (!digest) return;
  try { PropertiesService.getScriptProperties().setProperty(TAB_HASH_PREFIX_ + sheetName, digest); } catch (e) { /* 残せなくても次は書き直すだけ */ }
}

/**
 * CSボードのタブの末尾に1行だけ足す（画面の操作の記録用）。ロックを待たずに書ける（appendRow は1回で書き切る）。
 * 文字はすべて文字のまま書く（日時や数字のような ID が、日付や数に変わらないよう先頭に ' を付ける。表示には出ない）。
 * タブがなければ見出しつきで作る。
 */
function appendOneRow(sheetName, header, row) {
  var ss = board_();
  var sh = ss.getSheetByName(sheetName);
  if (!sh) {
    sh = ss.insertSheet(sheetName);
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  sh.appendRow(row.map(function (v) { return typeof v === 'string' && v !== '' ? "'" + v : v; }));
  touchBoard_(sheetName);
}

/**
 * タブのうち、指定した列が value と同じ行だけを、見えている文字のまま読む（タブ全体は読まない）。
 * @param {string} sheetName
 * @param {number} width 読む列の数
 * @param {number} colIndex 探す列（0 始まり）
 * @param {string} value
 * @return {Array<{rowNo:number, values:Array<string>}>} 上から順
 */
function rowsWhere_(sheetName, width, colIndex, value) {
  if (value === '' || value == null) return [];
  var sh = board_().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  var cells = sh.getRange(2, colIndex + 1, sh.getLastRow() - 1, 1).createTextFinder(String(value))
    .matchEntireCell(true).matchCase(true).findAll();
  if (!cells.length) return [];
  var nums = cells.map(function (c) { return c.getRow(); }).sort(function (a, b) { return a - b; });
  // 近くの行どうしはまとめて1回で読む（長いスレッドのメールが日をまたいで離れていても、読む回数を少なくする）
  var out = [];
  rowBlocks_(nums, 60).forEach(function (b) {
    var block = displayBlock_(sh, b.first, b.last - b.first + 1, width);
    b.rows.forEach(function (n) { out.push({ rowNo: n, values: block[n - b.first] }); });
  });
  return out;
}

/**
 * 行の番号（小さい順）を、間が maxGap 行より狭いものどうしのまとまりに分ける（まとめて読むため）。
 * @return {Array<{first:number, last:number, rows:number[]}>}
 */
function rowBlocks_(nums, maxGap) {
  var blocks = [];
  nums.forEach(function (n) {
    var b = blocks[blocks.length - 1];
    if (b && n - b.last <= maxGap) { b.last = n; b.rows.push(n); }
    else blocks.push({ first: n, last: n, rows: [n] });
  });
  return blocks;
}

/** タブの下から n 行だけを、見えている文字のまま読む（新しい記録が下に足されるタブ用）。 */
function tailRows_(sheetName, width, n) {
  var sh = board_().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  var count = Math.min(n, sh.getLastRow() - 1);
  return displayBlock_(sh, sh.getLastRow() - count + 1, count, width).filter(function (r) { return r[0]; });
}

/**
 * タブの一部（1列目から width 列）を、見えている文字のまま読む。
 * タブの列が width より少ないとき（使っていない列を消して軽くしたあとで、見出しに列を足したとき）は、ない列を '' として返す。
 */
function displayBlock_(sh, firstRow, rowCount, width) {
  try {
    return sh.getRange(firstRow, 1, rowCount, width).getDisplayValues();
  } catch (e) {
    var has = Math.min(width, sh.getMaxColumns());
    if (has >= width) throw e;
    return sh.getRange(firstRow, 1, rowCount, has).getDisplayValues().map(function (r) { return padRow(r, width); });
  }
}

/** 行を width 列になるまで '' で埋める。 */
function padRow(row, width) {
  var out = row.slice();
  while (out.length < width) out.push('');
  return out;
}

/**
 * タブの行と列が足りなければ足す（使っていない行・列を消して軽くしたタブに、下へ書き足すときのため）。
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sh
 * @param {number} rows 要る行の数（見出しを含む）
 * @param {number} cols 要る列の数
 */
function ensureGrid_(sh, rows, cols) {
  var maxRows = sh.getMaxRows(), maxCols = sh.getMaxColumns();
  if (rows > maxRows) sh.insertRowsAfter(maxRows, rows - maxRows);
  if (cols > maxCols) sh.insertColumnsAfter(maxCols, cols - maxCols);
}

/**
 * 何度も使うもの（設定・メンバー・画面のデータ・会社名の辞書など）を、しばらく覚えておく。
 * Google の一時保存は1件100KBまでなので、大きいものは90KBずつに分けて覚える。読めないとき・壊れているときは作り直す。
 */
var CACHE_CHUNK_ = 90000;

function cacheGetJson_(key) {
  var cache = CacheService.getScriptCache();
  try {
    var head = cache.get(key);
    if (!head) return null;
    if (head.indexOf('#chunks:') !== 0) return JSON.parse(head);
    var n = Number(head.slice(8));
    var keys = [];
    for (var i = 0; i < n; i++) keys.push(key + '#' + i);
    var got = cache.getAll(keys), parts = [];
    for (var j = 0; j < n; j++) { if (got[keys[j]] == null) return null; parts.push(got[keys[j]]); }
    return JSON.parse(parts.join(''));
  } catch (e) {
    return null;
  }
}

function cachePutJson_(key, value, seconds) {
  try {
    var s = JSON.stringify(value);
    var cache = CacheService.getScriptCache();
    if (s.length <= CACHE_CHUNK_) { cache.put(key, s, seconds); return; }
    var pieces = {}, n = 0;
    for (var i = 0; i < s.length; i += CACHE_CHUNK_) pieces[key + '#' + (n++)] = s.slice(i, i + CACHE_CHUNK_);
    if (n > 20) return; // 1.8MB を超えるものは覚えない
    cache.putAll(pieces, seconds);
    cache.put(key, '#chunks:' + n, seconds);
  } catch (e) { /* 覚えられなくても動く */ }
}

function webCache_(key, seconds, fn) {
  var hit = cacheGetJson_(key);
  if (hit != null) return hit;
  var value = fn();
  cachePutJson_(key, value, seconds);
  return value;
}
