/**
 * 古いメールを保管用のタブへ移す（データ_メールが1日約200件ずつ増え、振り分け・やることの更新が全件を読むため）。
 *
 * - 移すもの：最後のメールから「メールを保管に移す日数」（設定_全般）たち、やることが完了（または、やることにしない行き先）のスレッド。
 *   未着手・対応中・先方待ち・追いかけなど、まだ片づいていないスレッドは移さない。
 * - 移す先：データ_メール・データ_スレッド・データ_振り分けの行を、それぞれの「_保管」のタブへ。やることの行は除くだけ
 *   （人が決めた状態は入力_状態に残る）。
 * - 解約の停止日：移す前に、データ_解約の停止日に書き残す（契約のまとめは、こちらも見る）。
 * - 保管したスレッドに新しいメールが来たら、取り込みのときに元のタブへ戻す（restoreArchivedThreads）。
 * - 書くのは CSボード自身のタブだけ。Gmail の原本はそのまま。
 */

var ARCHIVE_SHEETS = {
  MAILS: 'データ_メール_保管',
  THREADS: 'データ_スレッド_保管',
  ROUTES: 'データ_振り分け_保管',
  CANCELS: 'データ_解約の停止日'
};
var CANCEL_SAVED_HEADER = ['会社の照合キー (key)', '会社 (company)', '申請の日 (day)', '停止日 (stop)', 'スレッドID (thread_id)'];
var ARCHIVE_DAY_KEY_ = 'ARCHIVE_DAY';

/**
 * 保管に移すスレッドを選ぶ。
 * @param {Array<{threadId:string, lastDate:string}>} threads データ_スレッドの行
 * @param {Object<string,string>} todoStates スレッドID → やることの状態（やることにしていないスレッドはない）
 * @param {string} cutoff 'yyyy-MM-dd'。最後のメールがこの日より前のものが候補
 * @return {Object<string,boolean>} 移すスレッドID
 */
function pickArchiveThreads(threads, todoStates, cutoff) {
  var out = {};
  threads.forEach(function (t) {
    if (!t.threadId || !t.lastDate || String(t.lastDate).slice(0, 10) >= cutoff) return;
    var st = todoStates[t.threadId];
    if (st && st !== TODO_STATE.DONE) return; // まだ片づいていない
    out[t.threadId] = true;
  });
  return out;
}

/**
 * 書き残した解約の停止日と、いまのメールから読んだ停止日を合わせる（会社ごとに、申請の日が新しいほう）。
 * @param {Object<string,Object>} saved 照合キー → {stop, day, company, threadId}
 * @param {Object<string,Object>} current cancelStops の結果
 */
function mergeCancelStops(saved, current) {
  var out = {};
  [saved || {}, current || {}].forEach(function (src) {
    Object.keys(src).forEach(function (k) {
      if (!out[k] || String(src[k].day) >= String(out[k].day)) out[k] = src[k];
    });
  });
  return out;
}

/** データ_解約の停止日を、照合キー → {stop, day, company, threadId} で読む。 */
function savedCancelStops_() {
  var out = {};
  if (!hasTab_(ARCHIVE_SHEETS.CANCELS)) return out;
  displayRows_(ARCHIVE_SHEETS.CANCELS, CANCEL_SAVED_HEADER.length).forEach(function (r) {
    out[r[0]] = { company: r[1], day: r[2], stop: r[3], threadId: r[4] };
  });
  return out;
}

/**
 * 契約のまとめに使う解約の停止日（保管に移す前に書き残した分と、いまのメールから読んだ分）。
 * @param {string[]} cancelWords 設定_振り分けの「解約申請の件名」
 */
function allCancelStops(cancelWords) {
  var current = {};
  if (hasTab_(SHEETS.ROUTES) && hasTab_(SHEETS.MAILS)) {
    var mail = threadsAndCsMails();
    current = cancelStops(mail.threads, mail.csMails, cancelWords);
  }
  return mergeCancelStops(savedCancelStops_(), current);
}

/** 1日1回だけ動かす（シートの読み直しの定期実行から呼ぶ）。今日もう動いていれば何もしない。 */
function archiveOldMailDaily() {
  var settings = getGeneralSettings();
  var tz = boardTimeZone_(settings);
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(ARCHIVE_DAY_KEY_) === today) return '';
  var msg = archiveOldMail();
  props.setProperty(ARCHIVE_DAY_KEY_, today);
  return msg;
}

/** 古いメールを保管用のタブへ移す（メニュー・定期実行から）。 */
function archiveOldMail() {
  var settings = getGeneralSettings();
  var days = Number(settings['メールを保管に移す日数'] || 0);
  if (!days) return '古いメールの保管：設定_全般の「メールを保管に移す日数」が空なので、移していません';
  var tz = boardTimeZone_(settings);
  var cutoff = Utilities.formatDate(new Date(Date.now() - days * 86400000), tz, 'yyyy-MM-dd');
  // 振り分け・やることの作り直し（シートのロック）と、メールの取り込み（メールのロック）の両方を止めてから動かす。
  // 途中で読まれると、半分だけのタブを読まれてしまうため
  return withLock_(function () {
    return withLock_(function () { return archiveOldMailLocked_(cutoff, days); }, 'mail');
  });
}

function archiveOldMailLocked_(cutoff, days) {
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var threadRows = displayRows_(SHEETS.THREADS, THREAD_HEADER.length);
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var todoRows = displayRows_(SHEETS.TODOS, TODO_HEADER.length);
  var states = {};
  todoRows.forEach(function (r) { states[r[T('thread_id')]] = r[T('state')]; });
  var old = pickArchiveThreads(threadRows.map(function (r) {
    return { threadId: r[TH('thread_id')], lastDate: normalizeDateTime(r[TH('last_date')]) };
  }), states, cutoff);
  var n = Object.keys(old).length;
  if (!n) return '古いメールの保管：' + days + '日より前に終わったスレッドはありません';

  // 1. 解約の停止日を書き残す（移したあとは、いまのメールから読めなくなるため）
  var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
  var mail = threadsAndCsMails();
  var stops = mergeCancelStops(savedCancelStops_(), cancelStops(mail.threads, mail.csMails, rules['解約申請の件名'] || []));
  replaceTextTab_(ARCHIVE_SHEETS.CANCELS, CANCEL_SAVED_HEADER, Object.keys(stops).sort().map(function (k) {
    var s = stops[k]; return [k, s.company || '', s.day || '', s.stop || '', s.threadId || ''];
  }));

  // 2. 保管のタブに先に書く（途中で止まっても、元のタブから消えるだけにならないように）
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var mailRows = displayRows_(SHEETS.MAILS, MAIL_HEADER.length);
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var routeRows = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length);
  var isOld = function (col) { return function (r) { return !!old[r[col]]; }; };
  var notOld = function (col) { return function (r) { return !old[r[col]]; }; };
  var movedMails = mailRows.filter(isOld(M('thread_id')));
  archiveRows_(ARCHIVE_SHEETS.MAILS, MAIL_HEADER, movedMails, M('message_id'), false);
  archiveRows_(ARCHIVE_SHEETS.THREADS, THREAD_HEADER, threadRows.filter(isOld(TH('thread_id'))), TH('thread_id'), true);
  archiveRows_(ARCHIVE_SHEETS.ROUTES, ROUTE_HEADER, routeRows.filter(isOld(R('thread_id'))), R('thread_id'), true);

  // 3. 元のタブから除く（やることは除くだけ。人が決めた状態は入力_状態に残る）
  replaceTextTab_(SHEETS.MAILS, MAIL_HEADER, mailRows.filter(notOld(M('thread_id'))));
  replaceTextTab_(SHEETS.THREADS, THREAD_HEADER, threadRows.filter(notOld(TH('thread_id'))));
  replaceTextTab_(SHEETS.ROUTES, ROUTE_HEADER, routeRows.filter(notOld(R('thread_id'))));
  replaceTextTab_(SHEETS.TODOS, TODO_HEADER, todoRows.filter(notOld(T('thread_id'))));

  var msg = '古いメールの保管：' + days + '日より前に終わったスレッド ' + n + '件（メール ' + movedMails.length + '件）を保管のタブへ移した。' +
    '残り メール ' + (mailRows.length - movedMails.length) + '件・スレッド ' + (threadRows.length - n) + '件';
  log_('古いメールの保管', 'OK', n, msg);
  return msg;
}

/**
 * 保管のタブに行を足す。同じキーの行がすでにあれば、upsert なら書き換え、そうでなければ足さない。
 * （保管から戻したスレッドを、もう一度保管するときに重ならないように）
 */
function archiveRows_(sheetName, header, rows, keyCol, upsert) {
  if (!rows.length) return;
  var sh = board_().getSheetByName(sheetName);
  var at = {};
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, keyCol + 1, sh.getLastRow() - 1, 1).getDisplayValues().forEach(function (r, i) { if (r[0]) at[r[0]] = i + 2; });
  }
  var add = [];
  rows.forEach(function (r) {
    var rowNo = at[r[keyCol]];
    if (!rowNo) { add.push(r); return; }
    if (upsert) sh.getRange(rowNo, 1, 1, header.length).setNumberFormat('@').setValues(safeRows_([r]));
  });
  appendDataRows_(sheetName, header, add);
}

/**
 * 新しく取り込んだメールのうち、保管したスレッドのものがあれば、そのスレッドを元のタブへ戻す
 * （メールをデータ_メールへ写し、スレッドの行を返す。スレッドの続きを、最初からのやり取りとして振り分けるため）。
 * 保管のタブの行は残す（次にまた保管するとき、重ならないように書き換える）。
 * @param {string[]} threadIds 新しいメールのスレッドで、データ_スレッドにないもの
 * @return {Array<Array<string>>} 戻すスレッドの行（データ_スレッドの形）
 */
function restoreArchivedThreads(threadIds) {
  if (!threadIds.length || !hasTab_(ARCHIVE_SHEETS.THREADS)) return [];
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var sh = board_().getSheetByName(ARCHIVE_SHEETS.THREADS);
  if (sh.getLastRow() < 2) return [];
  var want = {};
  threadIds.forEach(function (id) { want[id] = true; });
  var ids = sh.getRange(2, TH('thread_id') + 1, sh.getLastRow() - 1, 1).getDisplayValues();
  var found = [];
  ids.forEach(function (r, i) { if (want[r[0]]) found.push(i + 2); });
  if (!found.length) return [];
  var threads = found.map(function (rowNo) { return sh.getRange(rowNo, 1, 1, THREAD_HEADER.length).getDisplayValues()[0]; });
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  threads.forEach(function (t) {
    var mails = rowsWhere_(ARCHIVE_SHEETS.MAILS, MAIL_HEADER.length, M('thread_id'), t[TH('thread_id')])
      .map(function (h) { return h.values; });
    appendDataRows_(SHEETS.MAILS, MAIL_HEADER, mails);
  });
  return threads;
}
