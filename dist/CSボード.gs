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
    runStep_('ヨミの判定', buildYomiTab),
    runStep_('見積もりのメールの読み取り', importQuoteMails),
    runStep_('見積・検討中のまとめ', buildQuoteTab),
    runStep_('振り分け', buildRouteTab),
    runStep_('やることの更新', buildTodoTab),
    runStep_('決定報告の読み取り', importDecisionChat),
    runStep_('決定報告の照合', buildDecisionMatchTab),
    runStep_('受注シートへの反映', buildOrdersCheckTab),
    runStep_('チャットの読み取り', importChatRequests),
    runStep_('やることの更新（チャットの依頼を含む）', buildTodoTab),
    runStep_('接点の件数', buildContactsTab)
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
    .addItem('見積もりのメールを読み取る（ヨミの見積・検討中）', 'menuBuildQuotes')
    .addSeparator()
    .addItem('メールを取り込む', 'menuImportMail')
    .addItem('メールを最初から取り込み直す', 'menuReimportMail')
    .addItem('メールを振り分ける', 'menuBuildRoutes')
    .addItem('振り分けの確認シートを作る（CS 用）', 'menuCreateRouteCheck')
    .addItem('振り分けの確認を集計する', 'menuSummarizeRouteCheck')
    .addItem('やることの状態を更新する', 'menuBuildTodos')
    .addItem('古いメールを保管のタブへ移す', 'menuArchiveOldMail')
    .addItem('タブを軽くする（古い記録と、使っていない行・列を消す）', 'menuSlimBoard')
    .addItem('自動の変更を元に戻す（番号を入力）', 'menuUndoAutoChange')
    .addItem('決定報告を読み取って照合する', 'menuImportDecisionChat')
    .addItem('チャットの依頼を読み取る', 'menuImportChatRequests')
    .addItem('接点の件数を数え直す', 'menuBuildContacts')
    .addSeparator()
    .addItem('自動実行を設定する（設定_全般の間隔で）', 'menuInstallSchedules')
    .addItem('自動実行を止める', 'menuRemoveSchedules')
    .addItem('自動実行の状態を見る', 'menuScheduleStatus')
    .addSeparator()
    .addItem('ぜんぶ読み直す', 'menuRunAll')
    .addToUi();
}

function menuBuildContacts() {
  SpreadsheetApp.getUi().alert(runStep_('接点の件数', buildContactsTab).message);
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
    // ほかの処理（定期実行や別の人の操作）が動いていただけなら、失敗ではなく見送り。処理ログにも書かない
    if (/ほかの処理が動いている/.test(String(e && e.message))) {
      return { ok: false, skipped: true, message: job + 'は見送り（ほかの処理が動いていたため。少し待ってからもう一度）' };
    }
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

function menuBuildQuotes() {
  var a = runStep_('見積もりのメールの読み取り', importQuoteMails);
  var b = runStep_('見積・検討中のまとめ', buildQuoteTab);
  SpreadsheetApp.getUi().alert(a.message + '\n' + b.message);
}

function menuImportMail() {
  SpreadsheetApp.getUi().alert(runStep_('メールの取り込み', importMail).message);
}

function menuReimportMail() {
  var ui = SpreadsheetApp.getUi();
  var ok = ui.alert('データ_メールとデータ_スレッドを作り直します。よろしいですか？', ui.ButtonSet.OK_CANCEL);
  if (ok !== ui.Button.OK) return;
  var a = runStep_('メールの取り込み直し', reimportMail);
  // 取り込み直したら、振り分けとやることも作り直す（会社名の手がかりなど、新しい列を使うため）
  var msgs = [a.message];
  if (a.ok) msgs.push(runStep_('振り分け', buildRouteTab).message, runStep_('やることの更新', buildTodoTab).message);
  ui.alert(msgs.join('\n'));
}

function menuInstallSchedules() {
  SpreadsheetApp.getUi().alert(runStep_('定期実行の設定', installSchedules).message);
}

function menuRemoveSchedules() {
  SpreadsheetApp.getUi().alert(runStep_('定期実行の停止', removeSchedules).message);
}

function menuScheduleStatus() {
  SpreadsheetApp.getUi().alert(runStep_('定期実行の状態', scheduleStatus).message);
}

function menuBuildRoutes() {
  SpreadsheetApp.getUi().alert(runStep_('振り分け', buildRouteTab).message);
}

function menuCreateRouteCheck() {
  SpreadsheetApp.getUi().alert(runStep_('振り分けの確認', function () { return createRouteCheckSheet(); }).message);
}

function menuSummarizeRouteCheck() {
  SpreadsheetApp.getUi().alert(runStep_('振り分けの確認', summarizeRouteCheck).message);
}

function menuArchiveOldMail() {
  SpreadsheetApp.getUi().alert(runStep_('古いメールの保管', archiveOldMail).message);
}

function menuSlimBoard() {
  SpreadsheetApp.getUi().alert(runStep_('タブを軽くする', slimBoard).message);
}

function menuBuildTodos() {
  SpreadsheetApp.getUi().alert(runStep_('やることの更新', buildTodoTab).message);
}

/** データ_自動の記録の番号を聞いて、その変更を元に戻し、やることを更新し直す。 */
function menuUndoAutoChange() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('自動の変更を元に戻す', 'データ_自動の記録の「番号」を入れてください', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var no = res.getResponseText().trim();
  var r1 = runStep_('自動の変更を元に戻す', function () { return undoAutoChange(no); });
  var r2 = r1.ok ? runStep_('やることの更新', buildTodoTab) : null;
  ui.alert(r1.message + (r2 ? '\n' + r2.message : ''));
}

function menuImportChatRequests() {
  var a = runStep_('チャットの読み取り', importChatRequests);
  var b = a.ok ? runStep_('やることの更新', buildTodoTab) : null;
  SpreadsheetApp.getUi().alert(a.message + (b ? '\n' + b.message : ''));
}

function menuImportDecisionChat() {
  var a = runStep_('決定報告の読み取り', importDecisionChat);
  var b = a.ok ? runStep_('決定報告の照合', buildDecisionMatchTab) : null;
  var c = runStep_('受注シートへの反映', buildOrdersCheckTab);
  SpreadsheetApp.getUi().alert(a.message + (b ? '\n' + b.message : '') + '\n' + c.message);
}

// ===== Archive.js =====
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
  var threads = found.map(function (rowNo) { return displayBlock_(sh, rowNo, 1, THREAD_HEADER.length)[0]; });
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  threads.forEach(function (t) {
    var mails = rowsWhere_(ARCHIVE_SHEETS.MAILS, MAIL_HEADER.length, M('thread_id'), t[TH('thread_id')])
      .map(function (h) { return h.values; });
    appendDataRows_(SHEETS.MAILS, MAIL_HEADER, mails);
  });
  return threads;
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
 * @param {function(string):boolean=} isMedia 言葉が媒体名かを答える関数（会社名のうしろの媒体名を社名に含めない）
 * @return {?Array} BILLING_HEADER の並び。ID のない行は null。
 */
function billingRecord(r, rowNo, cols, find, tz, gapDays, isMedia) {
  var id = cleanText(r[cols.id]);
  if (!/^B-\d+/.test(id)) return null;
  var raw = String(r[cols.name] || '');
  var firstLine = raw.split(/\r?\n/)[0];
  var p = parseCompanyCell(firstLine, find, isMedia);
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
  if (endCell && endText && Math.abs(daysBetween(endCell, endText)) > gapDays) {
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
    var tz = boardTimeZone_(settings);
    var gapDays = Number(requireSetting_(settings, '満了日のずれを挙げる日数'));

    var src = SpreadsheetApp.openById(id).getSheetByName(tab);
    if (!src) throw new Error('請求シートにタブ「' + tab + '」がありません');
    // 見出しで使う列を探し、そこまでの列だけを読む（右側の月ごとの請求額は読まない）
    var cols = billingColumns_(src.getRange(1, 1, 1, src.getLastColumn()).getValues()[0]);
    var width = Math.max.apply(null, Object.keys(cols).map(function (k) { return cols[k]; })) + 1;
    var values = src.getRange(1, 1, src.getLastRow(), width).getValues();

    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var isMedia = getMediaCheck();
    var out = [];
    for (var i = 1; i < values.length; i++) {
      var rec = billingRecord(values[i], i + 1, cols, find, tz, gapDays, isMedia);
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

// ===== Board.js =====
/**
 * 手順9：対応一覧（今日のやること）に出す形を作る（純粋関数）。要件定義 §20.2・§7.2。
 *
 *   緊急度 S：設定_振り分けの「緊急度S」の言葉（エラー・送れない・解約 など）が先方のメールにある
 *   緊急度 A：先方（お客様・代理店）からの依頼の既定
 *   緊急度 B：社内からの連絡、追いかけ
 *   緊急度 C：完了の候補（完了にしてよいかの確認だけ）
 *   期限：依頼は受けた日（即日回答）、追いかけは追いかけの日、完了の候補は返信の日。手で足したものは、足すときに決めた日
 * 先方待ち・社内待ちは一覧に入れず、上の帯にまとめる。
 */

var BOARD_SHOWN_STATES_ = ['未着手', '対応中', '追いかけ', '完了の候補'];
var BOARD_WAITING_STATES_ = ['先方待ち', '社内待ち'];
var URGENCY_ORDER_ = { S: 0, A: 1, B: 2, C: 3 };

/** 'yyyy-MM-dd HH:mm' → 'M/D HH:mm'（時刻がなければ 'M/D'）。 */
function mdTime_(s) {
  var m = /^\d{4}-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || ''));
  return m ? Number(m[1]) + '/' + Number(m[2]) + (m[3] ? ' ' + m[3] : '') : '';
}

/**
 * やること1件に、緊急度・期限と、「何をするまで残るか」（todo）・「なぜ要るか」（need）をつける。
 * todo は「〇〇するまで」の形（それが済めば一覧から消える）。need は、放っておけない理由。
 * 判定の理由（t.reason。Status.js・ChatRequest.js が書く決まった言い回し）から作る。
 * @param {Object} t データ_やることの1件 {threadId, route, state, owner, company, subject, since, followOn, reason, excerpt}
 * @param {Object<string,string[]>} rules routeRulesFrom の結果（「緊急度S」の言葉を使う）
 */
function decorateTodo(t, rules) {
  var day = String(t.since || '').slice(0, 10);
  var reason = String(t.reason || '');
  var when = mdTime_(t.since);
  var fromInternal = /社内から連絡/.test(reason);
  var fromChat = String(t.threadId || '').indexOf('chat:') === 0;
  var fromHand = String(t.threadId || '').indexOf(HAND_TODO_PREFIX) === 0;
  var hot = firstHit_(t.subject + ' ' + t.excerpt, rules['緊急度S']);
  var about = hot ? '「' + hot + '」の件' : '';
  var cm = /契約に関わる連絡（(?:([^「」]+?)：)?「(.+?)」）/.exec(reason); // [1] 区分の呼び名、[2] 当たった言葉
  var manual = /^(.+?) が「(.+?)」にし/.exec(reason); // 人が画面で決めた状態
  var at = when ? '（' + when + '）' : '';
  var urgency, todo, need, due;
  if (t.state === '追いかけ') {
    urgency = 'B'; due = t.followOn || day;
    if (cm) {
      todo = (cm[1] ? '「' + cm[1] + '」の' : '契約に関わる') + '返事をもらうまで';
      need = '契約に関わる連絡（「' + cm[2] + '」）に、' + (when ? when + ' から' : '') + '返事がありません。もう一度連絡する';
    } else {
      todo = '先方の返事をもらうまで';
      need = (manual ? manual[1] + ' さんが先方待ちにしてから' : when + ' に連絡してから') + '返事がありません（もう一度連絡する）';
    }
  } else if (t.state === '完了の候補') {
    urgency = 'C'; due = day;
    if (fromChat) {
      todo = '依頼が済んだか確かめるまで';
      need = '引き受けたあと、完了の報告がないまま日がたっています。済んでいれば「完了」を押す';
    } else {
      todo = 'フォームの画面で返信済みか確かめるまで';
      need = 'お問い合わせフォームの返信はメールに残らないので、自動では完了にできません。返信済みなら「完了」を押す';
    }
  } else {
    urgency = hot ? 'S' : (fromInternal ? 'B' : 'A');
    // 手で足したものは、足すときに決めた期限。ほかは受けた日
    due = t.due || day;
    var doing = t.state === '対応中';
    if (manual) {
      todo = (about || 'この件') + 'を済ませて「完了」を押すまで';
      need = manual[1] + ' さんが「' + manual[2] + '」にしました' + at + '。済むまで残しています';
    } else if (fromHand) {
      var hm = /^(.+?) が手で追加（(.+?)。/.exec(reason) || [];
      // 「Slack で受けた依頼」「電話で受けた依頼」（英字で終わる経路は、あとに空白を入れる）
      todo = (about || (hm[2] ? hm[2] + (/[A-Za-z0-9]$/.test(hm[2]) ? ' ' : '') + 'で受けた依頼' : '手で足した依頼')) + 'を済ませて「完了」を押すまで';
      need = (hm[1] ? hm[1] + ' さんが' : '') + '手で足しました' + at + '。自動では完了にならないので、済んだら「完了」を押す';
    } else if (fromChat) {
      var requester = (/^(.+?) から(?:の)?依頼/.exec(reason) || [])[1] || '';
      var ask = requester ? requester + ' さんの依頼' : 'チャットの依頼';
      if (doing) {
        todo = ask + 'を済ませて、チャットで報告するまで';
        need = reason.replace(/^.+? からの依頼。/, '').replace(/（だれかが引き受けた）/, '（引き受け済み）')
          .replace(/（\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?）/, function (x) { return '（' + mdTime_(x.slice(1, -1)) + '）'; }) +
          '。完了の報告がまだありません（「対応しました」と返信するか「完了」を押す）';
      } else {
        todo = ask + 'に対応するまで';
        need = 'チャットで頼まれていて、まだだれも反応していません' + at;
      }
    } else if (/^お問い合わせフォームの問い合わせ/.test(reason)) {
      todo = 'お問い合わせフォームの画面で返信するまで';
      need = 'お客様がフォームから問い合わせています' + at;
    } else if (/^フォームから申込・問い合わせ/.test(reason)) {
      todo = '申込・問い合わせのお客様に連絡するまで';
      need = 'フォームから届いていて、まだこちらから連絡していません' + at;
    } else if (fromInternal) {
      todo = (about || '社内からの連絡') + 'に対応するまで';
      need = '社内から連絡が来ています' + at;
    } else if (doing) {
      todo = (about ? about + 'の続き' : '先方の追加の連絡') + 'に返信するまで';
      need = 'こちらの返信のあと、先方からまた連絡が来ています' + at;
    } else {
      todo = (about || '先方のメール') + 'に返信するまで';
      need = '先方が返事を待っています（' + (when ? when + ' に受信、' : '') + 'まだ返信していません）';
    }
  }
  return Object.assign({}, t, { urgency: urgency, todo: todo, need: need, due: due, hot: !!hot });
}

/** 帯（先方待ち・社内待ち）の1件に、なぜ待っているかをつける。 */
function waitingNeed_(t) {
  var reason = String(t.reason || '');
  var cm = /契約に関わる連絡（(?:([^「」]+?)：)?「(.+?)」）/.exec(reason);
  if (t.state === '社内待ち') return '社内の確認・調査が済むまで（済んだら先方へ返信する）';
  if (cm) return '契約に関わる（' + (cm[1] || '「' + cm[2] + '」') + '）ので、返事を待つ';
  // 返事を待つだけの先方待ち（日程調整など）。追いかけにはしない
  var wo = /^(?:「(.+?)」|お願い)の返事待ち（.*追いかけにはしない/.exec(reason);
  if (wo) return (wo[1] ? '「' + wo[1] + '」の' : '') + '返事か予約を待つ（追いかけにはしない。済んでいれば「完了」を押す）';
  var manual = /^(.+?) が「先方待ち」にした/.exec(reason);
  return manual ? manual[1] + ' さんが先方待ちにした' : '';
}

/**
 * 対応一覧のまとまり（期限切れ／今日／明日以降）と、帯（先方待ち・社内待ち）を作る。
 * @param {Array<Object>} todos データ_やることの行
 * @param {string} today 'yyyy-MM-dd'
 * @param {Object} rules
 * @return {{groups:Array<{name:string, items:Array}>, waiting:Array, counts:Object}}
 */
function buildBoardList(todos, today, rules) {
  var shown = todos.filter(function (t) { return BOARD_SHOWN_STATES_.indexOf(t.state) >= 0; })
    .map(function (t) { return decorateTodo(t, rules); });
  var byUrg = function (a, b) {
    return URGENCY_ORDER_[a.urgency] - URGENCY_ORDER_[b.urgency] || String(a.due).localeCompare(String(b.due)) ||
      String(a.since).localeCompare(String(b.since));
  };
  var over = shown.filter(function (t) { return t.due < today; }).sort(byUrg);
  var now = shown.filter(function (t) { return t.due === today; }).sort(byUrg);
  var later = shown.filter(function (t) { return t.due > today; }).sort(byUrg);
  var waiting = todos.filter(function (t) { return BOARD_WAITING_STATES_.indexOf(t.state) >= 0; })
    .map(function (t) { return Object.assign({}, t, { need: waitingNeed_(t) }); })
    .sort(function (a, b) { return String(a.followOn || '9').localeCompare(String(b.followOn || '9')); });
  return {
    groups: [
      { name: '期限切れ', overdue: true, items: over },
      { name: '今日', overdue: false, items: now },
      { name: '明日以降', overdue: false, items: later }
    ],
    waiting: waiting,
    counts: { overdue: over.length, today: now.length, later: later.length, waiting: waiting.length }
  };
}

/**
 * 画面を開いた人が何をできるか（§24.2）。設定_メンバーの立場で決める。
 * @param {string} role CS／セールス／管理者／見るだけ
 * @param {string} route やることの行き先（CS／セールス／要確認）
 */
function canOperate(role, route) {
  if (role === '管理者' || role === 'CS') return true;
  if (role === 'セールス') return route === 'セールス';
  return false;
}

// ---- 要確認（帯）の1件ごとの「すること」と、確認済みにするためのキー ----

/**
 * 要確認の結果から、「何をするまで残るか」を出す（やることの一覧と同じ書き方）。
 * @param {string} kind 'メールの振り分け'・'決定報告と受注シート'・'受注シートへの反映'
 * @param {string} result データ_決定報告の照合の結果、または受注シートへの反映の種類（メールのときは空）
 * @param {string=} detail 中身（解約で、受注シートにない会社かどうかを見分ける）
 */
function reviewTodo(kind, result, detail) {
  if (kind === 'メールの振り分け') return 'CS かセールスか（対応不要か）を決めるまで';
  result = String(result || '');
  if (/^解約が受注シートに反映されていない/.test(result)) {
    return /受注シートにこの会社の行がない/.test(String(detail || '')) ? '請求シートを停止日で止めるまで' : '受注シートの終了日（T列）を停止日に直すまで';
  }
  if (/^申込が受注シートにない/.test(result)) return '受注シートに申込を書くまで（書かない申込なら完了）';
  if (/^チャットの変更が受注シートに反映されていない/.test(result)) return '受注シートの期間を、チャットの連絡のとおりに直すまで';
  if (/^請求の満了日が受注シートより後/.test(result)) return 'どちらの終了日が正しいか確かめて、違う方を直すまで';
  if (/^受注シートにあるのに請求シートにない/.test(result)) return '請求シートに登録するまで';
  if (/^請求の満了日が受注シートより前/.test(result)) return '請求シートの満了日を延ばすまで';
  if (/^記入漏れの候補/.test(result)) return '受注シートに書くまで（受注でなければ完了）';
  if (/^決定報告に報告がない/.test(result)) return '決定報告が要る受注か確かめるまで';
  if (/^食い違い/.test(result)) return 'どちらが正しいか確かめて、違う方を直すまで';
  if (/^1件の報告に受注シートが複数行/.test(result)) return '受注シートの行が重なっていないか確かめるまで';
  return '中身を確かめるまで';
}

/**
 * 要確認の1件が、なぜ要るか（放っておくと何が起きるか）。
 * @param {string} kind
 * @param {string} result
 */
function reviewNeed(kind, result) {
  if (kind === 'メールの振り分け') return '決めないと、だれのやることにも出ない';
  result = String(result || '');
  if (/^解約が受注シートに反映されていない/.test(result)) return '止めないと、停止日のあとも請求が続く';
  if (/^申込が受注シートにない/.test(result)) return '書かないと、請求と満了の管理から漏れる';
  if (/^チャットの変更が受注シートに反映されていない/.test(result)) return '直さないと、変更前の期間のまま請求と満了の管理が進む';
  if (/^請求の満了日が受注シートより後/.test(result)) return '同じ契約なのに終了日が違う。請求が長く続くか、継続の受注の書き漏れ';
  if (/^受注シートにあるのに請求シートにない/.test(result)) return '登録しないと、請求されない';
  if (/^請求の満了日が受注シートより前/.test(result)) return '延ばさないと、継続した分が請求されない';
  if (/^記入漏れの候補/.test(result)) return '決定報告があるのに受注シートにない。書かないと請求されない';
  if (/^決定報告に報告がない/.test(result)) return '受注シートが正なので、契約と請求には響かない（報告の漏れ）';
  if (/^食い違い/.test(result)) return '期間や契約の型が違うと、請求と満了の管理がずれる';
  if (/^1件の報告に受注シートが複数行/.test(result)) return '同じ受注を2行書いていると、二重の請求になる';
  return '';
}

/**
 * 決定報告と受注シートのずれ1件を見分けるキー（確認済みにしたものを、次の照合のあとも隠すため）。
 * 中身（食い違いの項目）が変われば別のキーになり、もう一度出る。
 * @param {{messageId:string, orderRow:string, company:string, result:string, notes:string}} r
 */
function decisionReviewKey(r) {
  return [r.messageId || '', r.orderRow || '', r.company || '', String(r.result || '').replace(/（.*$/, ''), r.notes || ''].join('|');
}

/**
 * 入力_要確認の対応から、キーごとのいちばん新しい対応を選び、確認済みのキーを返す。
 * @param {Array<Array>} rows [日時, 種類, キー, 対応（確認済み／戻す）, だれ, メモ]
 * @return {Object<string,{at:string, by:string}>}
 */
function resolvedReviewKeys(rows) {
  var latest = {};
  rows.forEach(function (r) {
    var at = String(r[0] || ''), key = String(r[2] || '');
    if (key && (!latest[key] || at >= latest[key].at)) latest[key] = { at: at, action: String(r[3] || ''), by: String(r[4] || '') };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { if (latest[k].action === '確認済み') out[k] = { at: latest[k].at, by: latest[k].by }; });
  return out;
}

/**
 * 要確認のもとから、人が「完了」にしたものを除いて並べる。
 * - メールの振り分け：完了にしたあとに新しいメールが来て、まだ要確認なら、また出す
 * - 決定報告・受注シートへの反映：完了にしたキーは出さない（中身が変わればキーが変わって、また出る）
 * - 決定報告の「記入漏れの候補」と同じ会社の「申込が受注シートにない」は、同じこと（受注シートに書く）なので1件にする
 * @param {{mail:Array, decisions:Array, orders:Array}} src
 * @param {Object<string,{at:string}>} resolved 完了にしたキー → いつ
 * @return {{reviews:Array<Object>, hidden:number}}
 */
function pickReviews(src, resolved) {
  var hidden = 0, out = [];
  (src.mail || []).forEach(function (x) {
    var done = resolved[x.key];
    if (done && String(done.at) >= String(x.date)) { hidden++; return; }
    out.push(x);
  });
  var missingCo = {};
  (src.decisions || []).forEach(function (x) {
    if (resolved[x.key]) { hidden++; return; }
    if (/^記入漏れの候補/.test(x.title) && x.company) missingCo[nameKey(x.company)] = true;
    out.push(x);
  });
  (src.orders || []).forEach(function (x) {
    if (resolved[x.key]) { hidden++; return; }
    if (/^申込が受注シートにない/.test(x.title) && missingCo[nameKey(x.company)]) return;
    out.push(x);
  });
  return { reviews: out, hidden: hidden };
}

/**
 * 「最近自動で動いたもの」を、スレッドごとに1件（1案件1カセット）にまとめる。
 * いちばん新しい変更を見出しにし、それまでの状態の移り変わりを chain に入れる。
 * @param {Array<Object>} entries データ_自動の記録の行 {no, at, threadId, company, subject, before, after, reason, undone}
 * @param {number} limit 出すスレッドの数
 * @return {Array<Object>} 新しい順。{no, at, threadId, company, subject, before, after, reason, undone, count, chain}
 */
function groupAutoLog(entries, limit) {
  var byThread = {}, order = [];
  entries.forEach(function (e) {
    var k = e.threadId || ('no:' + e.no);
    if (!byThread[k]) { byThread[k] = []; order.push(k); }
    byThread[k].push(e);
  });
  var cards = order.map(function (k) {
    var list = byThread[k].slice().sort(function (a, b) {
      return String(a.at).localeCompare(String(b.at)) || Number(a.no) - Number(b.no);
    });
    var last = list[list.length - 1];
    var chain = [];
    list.forEach(function (e) {
      [e.before, e.after].forEach(function (s) { if (s && chain[chain.length - 1] !== s) chain.push(s); });
    });
    return Object.assign({}, last, {
      company: list.map(function (e) { return e.company; }).filter(Boolean).pop() || '',
      count: list.length, chain: chain.slice(-5)
    });
  });
  cards.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)) || Number(b.no) - Number(a.no); });
  return cards.slice(0, limit);
}

// ---- 要確認の並び（種別ごと）と、CS の担当の振り方 ----

/** 要確認の種別の並び。 */
var REVIEW_TYPE_ORDER = ['メールの振り分け', '解約が受注シートに反映されていない', '申込が受注シートにない',
  'チャットの変更が受注シートに反映されていない', '請求の満了日が受注シートより後', '受注シートにあるのに請求シートにない',
  '請求の満了日が受注シートより前', '記入漏れの候補', '食い違い', '決定報告に報告がない', '1件の報告に受注シートが複数行'];

/** 要確認1件の種別。 */
function reviewType(x) {
  return x.kind === 'メールの振り分け' ? 'メールの振り分け' : String(x.title || '');
}

/** 要確認を種別ごと（REVIEW_TYPE_ORDER の順）に、種別の中は新しい順に並べる。 */
function sortReviews(list) {
  var rank = function (x) { var i = REVIEW_TYPE_ORDER.indexOf(reviewType(x)); return i < 0 ? REVIEW_TYPE_ORDER.length : i; };
  return list.slice().sort(function (a, b) {
    return rank(a) - rank(b) || String(b.date).localeCompare(String(a.date));
  });
}

/** 文字から決まった数を出す（同じ件はいつも同じ人に振るため）。 */
function stableHash_(s) {
  var h = 0, t = String(s || '');
  for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * 要確認に CS の担当を振る。順に：人が決めた担当 → そのスレッドの担当 → その会社の CS 担当 → 順番に割り振り。
 * どれも、担当できる CS（担当の終了日を過ぎていない人）だけ。
 * @param {Array<Object>} reviews {key, threadId, company, owner}
 * @param {string[]} csNames 担当できる CS の氏名
 * @param {Object<string,string>} companyOwner 会社の照合キー → CS の担当
 * @param {Object<string,string>} manual 要確認のキー → 人が決めた担当
 * @return {Array<Object>} reviewer, reviewerBy をつけたもの
 */
function assignReviewers(reviews, csNames, companyOwner, manual) {
  var ok = function (n) { return n && csNames.indexOf(n) >= 0; };
  var names = csNames.slice().sort();
  return reviews.map(function (x) {
    var key = x.key || x.threadId || '';
    var r = { reviewer: '', reviewerBy: '' };
    var co = companyOwner[nameKey(x.company || '')];
    if (ok(manual[key])) r = { reviewer: manual[key], reviewerBy: '人が決めた' };
    else if (ok(x.owner)) r = { reviewer: x.owner, reviewerBy: 'このスレッドの担当' };
    else if (ok(co)) r = { reviewer: co, reviewerBy: 'この会社の CS 担当' };
    else if (names.length) r = { reviewer: names[stableHash_(key) % names.length], reviewerBy: '順番に割り振り' };
    return Object.assign({}, x, r);
  });
}

/**
 * 入力_要確認の対応から、キーごとのいちばん新しい「担当」の指定。
 * @param {Array<Array>} rows [日時, 種類, キー, 対応, だれ, メモ]（対応が「担当」のときメモが担当の氏名）
 */
function reviewAssignees(rows) {
  var latest = {};
  rows.forEach(function (r) {
    if (String(r[3]) !== '担当') return;
    var at = String(r[0] || ''), key = String(r[2] || '');
    if (key && (!latest[key] || at >= latest[key].at)) latest[key] = { at: at, name: String(r[5] || '') };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { out[k] = latest[k].name; });
  return out;
}

// ---- 手順10：ヨミと契約中の画面（段階ごとの列にカードを並べる） ----

/** 'yyyy-mm-dd' → 'm/d'。 */
function md_(d) {
  var m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(d || ''));
  return m ? Number(m[1]) + '/' + Number(m[2]) : '';
}

/** カードを日付の早い順に並べる（注意のあるカードも順番は変えない）。契約中の列で使う。 */
function sortByDate_(cards) {
  return cards.sort(function (a, b) {
    return String(a.date || '9999').localeCompare(String(b.date || '9999')) || String(a.company).localeCompare(String(b.company));
  });
}

/** カードを「注意あり → 日付の早い順」に並べる。 */
function sortCards_(cards) {
  return cards.sort(function (a, b) {
    return (a.flag ? 0 : 1) - (b.flag ? 0 : 1) || String(a.date || '9999').localeCompare(String(b.date || '9999')) ||
      String(a.company).localeCompare(String(b.company));
  });
}

/**
 * ヨミの列とカード。横に広がりすぎないよう5列にまとめる。まとめた列のカードには段階の印（依頼・見積・申込・オンボ調整・オンボ）を付ける。
 *   見積（依頼・検討中） → 申込・オンボ → トライアル中 → 本契約判断中 → 失注・見送り
 * @param {Array<Object>} rows データ_ヨミの行（見出しの key の名前つき）
 * @param {Array<Object>=} quotes データ_見積の行（見出しの key の名前つき）
 * @param {number=} expireDays 見積で失注とみなす日数（列の説明に出す）
 * @param {number=} keepLostDays 失注を残す日数（列の説明に出す）
 * @return {Array<{name:string, cards:Array}>}
 */
function buildYomiColumns(rows, quotes, expireDays, keepLostDays) {
  var qcol = { name: '見積（依頼・検討中）', cards: [], hidden: 0,
               note: '「依頼」はお客様・代理店から頼まれ、まだ出していない見積もり（「既存」は今のお客様）。「見積」は出して検討中' +
                 '（契約中の会社は除く。' + (expireDays || 90) + '日動きがなければ失注として外す）' };
  var apply = { name: '申込・オンボ', cards: [], hidden: 0, note: '申込受付 → オンボの日程調整 → オンボ済み（トライアル開始前）' };
  var trial = { name: 'トライアル中', cards: [], hidden: 0 };
  var deciding = { name: YOMI_STAGE.DECIDING, cards: [], hidden: 0 };
  var qlost = { name: QUOTE_STATUS.LOST, cards: [], hidden: 0,
                note: '見積もりのあと、Zoho で失注・お断りのメール・反応なし・' + (expireDays || 90) + '日動きなし。' + (keepLostDays || 90) + '日たつと消える' };
  var reqCards = [], sentCards = [];
  (quotes || []).forEach(function (q) {
    if (q.status === QUOTE_STATUS.LOST) {
      qlost.cards.push({
        key: q.company_key, company: q.company || '（会社未特定）' + (q.domain ? q.domain : ''), agency: q.agency || '直販',
        media: '', type: '失注', line: '失注 ' + md_(q.lost_date) + (q.quote_date ? '・見積 ' + md_(q.quote_date) : ''), flag: '',
        reason: q.reason, date: q.lost_date, owner: q.owner, source: q.source, subject: q.subject, threadId: q.thread_id,
        rfc: q.rfc_message_id, zohoStage: q.zoho_stage, lostReason: q.lost_reason, lastDate: q.last_date
      });
      return;
    }
    var requested = q.status === QUOTE_STATUS.REQUESTED;
    var parts = requested ? ['依頼 ' + md_(q.request_date), '提出の目安 ' + md_(q.due)] : ['見積 ' + md_(q.quote_date)];
    if (!requested && q.last_date && q.last_date !== q.quote_date) parts.push('最後の動き ' + md_(q.last_date));
    (requested ? reqCards : sentCards).push({
      key: q.company_key, company: q.company || '（会社未特定）' + (q.domain ? q.domain : ''), agency: q.agency || '直販',
      media: '', type: requested ? '依頼' : '見積', line: parts.join('・'), flag: q.late || '', reason: q.reason,
      date: requested ? q.request_date : q.quote_date, owner: q.owner, source: q.source, subject: q.subject,
      threadId: q.thread_id, rfc: q.rfc_message_id, zohoStage: q.zoho_stage, zohoClose: q.zoho_close, lastDate: q.last_date,
      requestDate: q.request_date, due: q.due, existing: q.existing === '既存'
    });
  });
  // 依頼（まだ出していない）が上：遅れているもの・古い依頼から。その下に見積（新しいものが上）
  reqCards.sort(function (a, b) { return (a.flag ? 0 : 1) - (b.flag ? 0 : 1) || String(a.date).localeCompare(String(b.date)); });
  sentCards.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(a.company).localeCompare(String(b.company)); });
  qcol.cards = reqCards.concat(sentCards);

  var applyOrder = [YOMI_STAGE.APPLIED, YOMI_STAGE.ONBO_PLAN, YOMI_STAGE.ONBO_DONE];
  var badge = {};
  badge[YOMI_STAGE.APPLIED] = '申込'; badge[YOMI_STAGE.ONBO_PLAN] = 'オンボ調整'; badge[YOMI_STAGE.ONBO_DONE] = 'オンボ';
  badge[YOMI_STAGE.TRIAL] = 'トライ'; badge[YOMI_STAGE.DECIDING] = '判断中';
  rows.forEach(function (r) {
    var col = applyOrder.indexOf(r.stage) >= 0 ? apply : r.stage === YOMI_STAGE.TRIAL ? trial : r.stage === YOMI_STAGE.DECIDING ? deciding : null;
    if (!col) return;
    var parts = [];
    if (r.order_date) parts.push('受注 ' + md_(r.order_date));
    if (r.onbo) parts.push('オンボ ' + md_(r.onbo));
    if (r.trial_start || r.trial_end) parts.push('トライアル ' + md_(r.trial_start) + '〜' + md_(r.trial_end));
    if (r.last_contact) parts.push('前回連絡 ' + md_(r.last_contact));
    var flag = r.stuck ? '止まっている（最後の動き ' + (md_(r.last_event) || '不明') + '）' : '';
    col.cards.push({
      key: r.company_key, company: r.company, agency: r.agency || '直販', media: r.media, type: badge[r.stage], stage: r.stage,
      line: parts.join('・') || '日付の記入なし', flag: flag, reason: r.reason,
      date: r.trial_end || r.onbo || r.trial_start || r.order_date || '', orderRow: r.order_row
    });
  });
  sortCards_(apply.cards);
  // 申込・オンボは、段階の順（申込 → オンボ調整 → オンボ）にまとめる
  apply.cards.sort(function (a, b) { return applyOrder.indexOf(a.stage) - applyOrder.indexOf(b.stage); });
  sortCards_(trial.cards);
  sortCards_(deciding.cards);
  qlost.cards.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  return [qcol, apply, trial, deciding, qlost];
}

/**
 * 契約中の列とカード。急ぐものから：満了まで → 新しいお客様の開始準備（本契約）→ 既存のお客様の開始準備（延長）→ 稼働中。
 * どの列も日付の近い順（注意のあるカードも順番は変えず、⚠ で示す）。
 * 過去クライアントは入れない（別の画面。buildPastColumns）。
 * 稼働中は、いまやることが残っている会社だけ（ほかは件数だけ）。
 * @param {Array<Object>} rows データ_契約の行（見出しの key の名前つき）
 * @param {Object<string,boolean>} busyKeys やることが残っている会社の照合キー
 * @param {number} soonDays 満了が近いとみなす日数
 * @return {Array<{name:string, cards:Array, hidden:number, note:string}>}
 */
function buildContractColumns(rows, busyKeys, soonDays) {
  var expiring = CONTRACT_STAGE.EXPIRING.replace('{n}', soonDays);
  // 列の並び：0 満了まで、1 開始準備・本契約、2 開始準備・延長、3 稼働中
  var cols = [
    { name: expiring, cards: [], hidden: 0, note: '期間契約は延長するかの確認。自更は解約で終わるものだけ' },
    { name: '開始準備・本契約', cards: [], hidden: 0, note: '新しいお客様。サーバー・アカウント・オンボの準備' },
    { name: '開始準備・延長', cards: [], hidden: 0, note: '既存のお客様の次の期間' },
    { name: '稼働中', cards: [], hidden: 0, note: 'やることが残っている会社だけ' }
  ];
  rows.forEach(function (r) {
    var i, type, line, date;
    var auto = r.contract_type === CONTRACT_TYPE.AUTO;
    if (r.stage === CONTRACT_STAGE.PREPARING) {
      i = r.next_kind === '延長' ? 2 : 1;
      type = r.next_kind === '延長' ? '延長' : '本契約';
      line = '開始 ' + md_(r.next_start); date = r.next_start;
    } else if (r.stage === expiring) {
      i = 0;
      type = r.cancel_stop ? '解約' : '満了';
      line = (r.cancel_stop ? '解約で終了 ' : '満了 ') + md_(r.end) + '（残り ' + r.days_left + '日）'; date = r.end;
    } else if (r.stage === CONTRACT_STAGE.CHECK) {
      return; // 過去クライアントは別の画面（buildPastColumns）
    } else {
      i = 3; type = '稼働';
      line = r.cancel_stop ? '解約で終了 ' + md_(r.end)
        : auto && r.next_renewal ? '次の更新 ' + md_(r.next_renewal) + '（申し出 ' + md_(r.notice_by) + 'まで）'
        : auto ? '期間の定めなし（毎月更新）'
        : r.end ? '満了 ' + md_(r.end) : '満了日なし';
      date = auto && r.next_renewal ? r.next_renewal : r.end;
      if (!busyKeys[r.company_key]) { cols[3].hidden++; return; }
    }
    cols[i].cards.push(contractCard_(r, type, line, date));
  });
  cols.forEach(function (c) { sortByDate_(c.cards); });
  return cols;
}

/** 契約中・過去クライアントのカード。auto は自動更新の会社（画面で「自更」の印を付ける）。 */
function contractCard_(r, type, line, date) {
  return {
    key: r.company_key, company: r.company, agency: r.agency || '直販', media: r.media, type: type, line: line,
    flag: r.flags || '', reason: r.stage_reason, date: date || '', sources: r.sources, billingIds: r.billing_ids,
    zohoStatus: r.zoho_status, orderEnd: r.order_end, billingEnd: r.billing_end, zohoEnd: r.zoho_end, end: r.end,
    zohoNote: r.zoho_note || '', contractType: r.contract_type || CONTRACT_TYPE.UNKNOWN,
    auto: r.contract_type === CONTRACT_TYPE.AUTO, nextRenewal: r.next_renewal || '', noticeBy: r.notice_by || '',
    earliestEnd: r.earliest_end || '', cancelStop: r.cancel_stop || ''
  };
}

/**
 * 媒体の書き方をそろえる（設定_媒体の対応表）。「offerbox;doda_campus」「OfferBox、dodaキャンパス」→「OfferBox・dodaキャンパス」。
 * 大文字・小文字、空白の違いは気にしない。対応表にない書き方はそのまま出す。
 * @param {string} text
 * @param {Object<string,string>} aliases 書き方の照合の形（mediaKey）→ 画面に出す名前
 */
function normalizeMediaList(text, aliases) {
  var seen = {}, out = [];
  String(text || '').split(/[;、,，・\/]/).forEach(function (m) {
    m = cleanText(m);
    if (!m) return;
    var name = aliases[mediaKey(m)] || m;
    if (!seen[name]) { seen[name] = true; out.push(name); }
  });
  return out.join('・');
}

/** 媒体の書き方の照合の形（NFKC・小文字・空白なし）。 */
function mediaKey(s) {
  return cleanText(s).toLowerCase().replace(/\s+/g, '');
}

/**
 * 過去クライアントの列とカード。過去とみなした理由ごとに3つの列（満了日を過ぎた・読めない・Zoho にだけある）。
 * 満了日を過ぎたものは新しい順（最近終わった会社が上）。
 * @param {Array<Object>} rows データ_契約の行（見出しの key の名前つき）
 */
function buildPastColumns(rows) {
  var cols = [
    { name: '満了日を過ぎている', cards: [], hidden: 0, note: '期間契約の満了・自更の解約など。続いていないか確かめる' },
    { name: '満了日が読めない', cards: [], hidden: 0, note: '受注シートにも請求シートにも満了日がない' },
    { name: 'Zoho にだけある', cards: [], hidden: 0, note: '受注シートにも請求シートにもない' }
  ];
  rows.forEach(function (r) {
    if (r.stage !== CONTRACT_STAGE.CHECK) return;
    var i = /^Zoho/.test(r.stage_reason || '') ? 2 : (r.bucket === CONTRACT_BUCKET.UNKNOWN || !r.end) ? 1 : 0;
    var line = i === 0 ? (r.cancel_stop ? '解約で終了 ' : '満了 ') + md_(r.end) + (r.end ? '（' + r.end.slice(0, 4) + '年）' : '')
      : (r.stage_reason || r.bucket);
    var card = contractCard_(r, '過去', line, r.end || '');
    card.flag = '';
    cols[i].cards.push(card);
  });
  cols[0].cards.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  cols[1].cards.sort(function (a, b) { return String(a.company).localeCompare(String(b.company)); });
  cols[2].cards.sort(function (a, b) { return String(a.company).localeCompare(String(b.company)); });
  return cols;
}

// ===== Chat.js =====
/**
 * 手順8：決定報告ルーム（Google Chat）の投稿を読み、CSボードの「データ_決定報告」に書き出す（§4.5・§18.3）。
 * cs-board@ がルームのメンバーになり、Chat API（拡張サービス）を読み取り専用の権限（chat.messages.readonly）で使う。
 * 投稿・リアクション・既読はしない。
 *
 * 投稿はあとから訂正（取り消し線・編集）されるので、読み取り開始日からの投稿を毎回まとめて読み直す
 * （1か月で数百件なので、1時間おきでも軽い）。読み取りのルール（見出し・項目）はこのあと実物を見て足す。
 */

var CHAT_HEADER = [
  'メッセージID (message_id)', 'スレッドID (thread_id)', '日時 (created)', '更新日時 (updated)', '投稿者 (sender)',
  'スレッドの返信 (is_reply)', '取り消し線 (struck)', '本文 (text)'
];

/**
 * 投稿の全体が取り消し線か（訂正の印）。formattedText では取り消し線が「~ ~」で囲まれる。
 * 空白や改行を除いて、取り消し線の外に文字が残らなければ全体が取り消し線とみなす。
 */
function isStruckThrough(formattedText) {
  var t = String(formattedText || '').trim();
  if (!t || t.indexOf('~') < 0) return false;
  return t.replace(/~[^~]*~/g, '').replace(/\s+/g, '') === '';
}

/** Chat API のメッセージ1件を、データ_決定報告の1行にする。 */
function chatRow_(m, tz) {
  var fmt = function (iso) { return iso ? Utilities.formatDate(new Date(iso), tz, 'yyyy-MM-dd HH:mm') : ''; };
  var sender = m.sender || {};
  return [
    m.name, (m.thread && m.thread.name) || '', fmt(m.createTime), fmt(m.lastUpdateTime),
    sender.displayName || sender.name || '', m.threadReply === true, isStruckThrough(m.formattedText),
    maskSecrets(String(m.text || ''))
  ];
}

var DECISION_CHAT_SIG_KEY_ = 'DECISION_CHAT_SIGNATURE';
var DECISION_UNCHANGED_MSG_ = '決定報告は前回から変わりなし';

function importDecisionChat() {
  requireBoardOwner('決定報告の読み取り');
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var spaceId = requireSetting_(settings, '決定報告ChatのスペースID');
    var space = /^spaces\//.test(spaceId) ? spaceId : 'spaces/' + spaceId;
    var startDay = requireDateSetting_(settings, '決定報告の読み取り開始日', tz);
    var since = Utilities.formatDate(Utilities.parseDate(startDay, tz, 'yyyy-MM-dd'), 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'");

    var rows = [], token = null;
    do {
      var res = Chat.Spaces.Messages.list(space, {
        pageSize: 1000, pageToken: token, orderBy: 'createTime asc', filter: 'createTime > "' + since + '"'
      });
      (res.messages || []).forEach(function (m) { if (!m.deleteTime) rows.push(chatRow_(m, tz)); });
      token = res.nextPageToken;
    } while (token);

    // 前回と中身が同じなら、書き直さない（10分おきに読むので、変わっていない回は軽く終える）
    var sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(rows), Utilities.Charset.UTF_8));
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty(DECISION_CHAT_SIG_KEY_) === sig && hasTab_(SHEETS.DECISIONS)) {
      return DECISION_UNCHANGED_MSG_ + '（' + rows.length + '件）';
    }
    replaceTextTab_(SHEETS.DECISIONS, CHAT_HEADER, rows);
    props.setProperty(DECISION_CHAT_SIG_KEY_, sig);
    var struck = rows.filter(function (r) { return r[6] === true; }).length;
    var replies = rows.filter(function (r) { return r[5] === true; }).length;
    var msg = '決定報告 ' + rows.length + '件を読み取り（' + startDay + '〜。スレッドの返信 ' + replies + '件、取り消し線 ' + struck + '件）';
    log_('決定報告の読み取り', 'OK', rows.length, msg);
    return msg;
  });
}

// ---- 手順11：依頼を読むルーム（設定_チャット）の投稿 ----

var CHAT_MSG_HEADER = [
  'ルーム (room)', 'スペースID (space)', '行き先 (route)', 'メッセージID (message_id)', 'スレッドID (thread_id)',
  '日時 (created)', '投稿者ID (sender_id)', '投稿者 (sender)', '本文 (text)', 'メンション (mentions)', 'リアクション (reactions)'
];
var CHAT_REQ_SIG_KEY_ = 'CHAT_REQUEST_SIGNATURE';
var CHAT_UNCHANGED_MSG_ = 'チャットは前回から変わりなし';

/**
 * 設定_チャット：[スペースID, ルーム名, 行き先（CS／セールス）, 使う（TRUE／FALSE）, メモ, メンションなしの依頼も拾う（TRUE／FALSE）]。
 * 使うものだけ。
 */
function chatSpaces_() {
  if (!hasTab_(SHEETS.CHAT_SPACES)) return [];
  return readTable_(SHEETS.CHAT_SPACES).filter(function (r) {
    return r[3] === true || String(r[3]).toUpperCase() === 'TRUE';
  }).map(function (r) {
    var id = String(r[0]).trim();
    return { space: /^spaces\//.test(id) ? id : 'spaces/' + id, room: String(r[1] || '').trim(), route: String(r[2] || '').trim() || ROUTE.CS,
             noMention: r[5] === true || String(r[5]).toUpperCase() === 'TRUE' };
  });
}

/** Chat API のメッセージ1件を、データ_チャットの1行にする。 */
function chatMsgRow_(m, sp, tz) {
  var sender = m.sender || {};
  var mentions = [];
  (m.annotations || []).forEach(function (a) {
    if (a.type !== 'USER_MENTION' || !a.userMention || !a.userMention.user) return;
    var u = a.userMention.user;
    if (u.name) mentions.push(u.name);
    if (u.displayName) mentions.push(u.displayName);
  });
  var reactions = (m.emojiReactionSummaries || []).map(function (r) {
    // カスタム絵文字は名前（:kanryo: など）で残す。名前が取れなければ ID
    var ce = r.emoji && r.emoji.customEmoji;
    return ((r.emoji && r.emoji.unicode) || (ce && (ce.emojiName || ce.uid)) || '?') + '×' + (r.reactionCount || 1);
  });
  return [
    sp.room, sp.space, sp.route, m.name, (m.thread && m.thread.name) || '',
    m.createTime ? Utilities.formatDate(new Date(m.createTime), tz, 'yyyy-MM-dd HH:mm') : '',
    sender.name || '', sender.displayName || '', maskSecrets(String(m.text || '')).slice(0, 2000),
    mentions.join('、'), reactions.join('、')
  ];
}

/**
 * 設定_チャットのルームの、直近の投稿（設定_全般の「チャットを読む日数」、既定14日）を読み、データ_チャットに書く。
 * 前回と同じ中身なら書き直さない。cs-board@ が入っていないルームは読めない（失敗として知らせる）。
 */
function importChatRequests() {
  requireBoardOwner('チャットの読み取り');
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var spaces = chatSpaces_();
    if (!spaces.length) return 'チャット：設定_チャットに読むルームがありません';
    var days = Number(settings['チャットを読む日数'] || 14);
    // 読み始めは「日数前の日の0時」にそろえる（秒単位でずらすと、古い投稿が1件外れるたびに中身が変わったことになり、
    // 10分おきにタブの書き直しとやることの作り直しが走るため。日が変わったときだけ1回ずれる）
    var startDay = Utilities.formatDate(new Date(Date.now() - days * 86400000), tz, 'yyyy-MM-dd');
    var since = Utilities.formatDate(Utilities.parseDate(startDay, tz, 'yyyy-MM-dd'), 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'");
    var rows = [], errors = [];
    spaces.forEach(function (sp) {
      try {
        var token = null;
        do {
          var res = Chat.Spaces.Messages.list(sp.space, {
            pageSize: 1000, pageToken: token, orderBy: 'createTime asc', filter: 'createTime > "' + since + '"'
          });
          (res.messages || []).forEach(function (m) { if (!m.deleteTime) rows.push(chatMsgRow_(m, sp, tz)); });
          token = res.nextPageToken;
        } while (token);
      } catch (e) {
        errors.push((sp.room || sp.space) + '（' + String(e && e.message || e).slice(0, 120) + '）');
      }
    });
    var sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(rows), Utilities.Charset.UTF_8));
    var props = PropertiesService.getScriptProperties();
    var tail = errors.length ? '。読めなかったルーム：' + errors.join('、') : '';
    var allFailed = errors.length === spaces.length;
    if (props.getProperty(CHAT_REQ_SIG_KEY_) === sig && hasTab_(SHEETS.CHAT_MSGS)) {
      var same = CHAT_UNCHANGED_MSG_ + '（' + rows.length + '件）' + tail;
      recordChatRead_(!allFailed, same, tz);
      return same;
    }
    replaceTextTab_(SHEETS.CHAT_MSGS, CHAT_MSG_HEADER, rows);
    props.setProperty(CHAT_REQ_SIG_KEY_, sig);
    var msg = 'チャット ' + spaces.length + 'ルームの投稿 ' + rows.length + '件を読み取り（直近 ' + days + '日）' + tail;
    log_('チャットの読み取り', errors.length ? '確認' : 'OK', rows.length, msg);
    recordChatRead_(!allFailed, msg, tz);
    return msg;
  });
}

/**
 * チャットを読んだ時刻を残す（画面の「最終読み込み」に出す）。定期実行でもメニューからでも、読み終えたら記録する。
 * どのルームも読めなかったときは、読み終えた時刻を前のままにして失敗として出す。
 */
function recordChatRead_(ok, result, tz) {
  var props = PropertiesService.getScriptProperties();
  var prev = {};
  try { prev = JSON.parse(props.getProperty('STATUS_chat') || '{}'); } catch (e) { /* 前の記録が読めなくても続ける */ }
  var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  props.setProperty('STATUS_chat', JSON.stringify({ at: at, done: ok ? at : (prev.done || ''), ok: ok, result: String(result).slice(0, 400) }));
}

/** データ_チャットの行を、buildChatRequests に渡す形にする。 */
function chatMsgsFromTab_() {
  if (!hasTab_(SHEETS.CHAT_MSGS)) return [];
  var C = function (k) { return headerIndex(CHAT_MSG_HEADER, k); };
  return displayRows_(SHEETS.CHAT_MSGS, CHAT_MSG_HEADER.length).map(function (r) {
    return { room: r[C('room')], space: r[C('space')], route: r[C('route')], messageId: r[C('message_id')],
             threadId: r[C('thread_id')], created: normalizeDateTime(r[C('created')]), senderId: r[C('sender_id')],
             sender: r[C('sender')], text: r[C('text')], mentions: r[C('mentions')], reactions: r[C('reactions')] };
  });
}

// ===== ChatRequest.js =====
/**
 * Google Chat の依頼を、やることにする（純粋関数）。手順11（チャットの依頼）。
 *
 * 読むルームは「設定_チャット」で指定したものだけ。スレッドごとに見て、
 *   依頼：依頼の言葉（設定_振り分けの「チャットの依頼の言葉」）が必ず要る。そのうえで
 *     - CS をメンション（@）か読みで呼んだ投稿（だれからでも）
 *     - メンションのない投稿は、設定_チャットで「メンションなしの依頼も拾う」ルームの、セールス・管理者からの投稿だけ
 *     CS 以外の人だけをメンションした投稿・自分へのメンション・決定報告の投稿・「チャットの依頼を拾い始める日」より前の投稿は依頼にしない
 *     （「よろしくお願いします」「ありがとう」などは「チャットの依頼にしない言葉」）
 *     共有・報告だけの投稿（「チャットの共有の言葉」。「ご共有まで」など）は依頼にしない
 *   完了：最後の依頼のあと、CS が完了の言葉（「チャットの完了の言葉」）で返信した（「承知しました」などの
 *         「チャットの完了にしない言葉」は除いて見る）、
 *         依頼の投稿に完了のリアクション（「チャットの完了のリアクション」）が付いた、
 *         CS の返信にお礼のリアクション（「チャットのお礼のリアクション」）が付いた（頼んだ人が受け取った）、
 *         または対応中のまま、最後の投稿から「チャットの対応中を完了にする営業日数」動きがない（済んでいそうなものは残さない）
 *   対応中：最後の依頼のあと、CS（頼んだ本人は除く）が返信した、または対応中のリアクション（「チャットの対応中のリアクション」、🫡 など）が付いた
 *   未着手：まだだれも反応していない
 * 担当：メンションされた CS → 返信した CS → 担当できる CS に順番に割り振り。
 */

var CHAT_TODO_PREFIX = 'chat:';

/**
 * 本文で、読み（設定_メンバーの「読み」。「、」で複数可）に「さん」「くん」「ちゃん」「様」を付けて呼んでいるか。
 * ひらがなで登録すれば、カタカナで書かれていても当てる（「いそべさん」「イソベさん」）。
 */
function calledByKana_(text, kana) {
  return String(kana || '').split(/[、,\s]+/).some(function (k) {
    k = cleanText(k);
    if (k.length < 2) return false;
    var kata = k.replace(/[\u3041-\u3096]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); });
    return [k, kata].some(function (v) { return new RegExp(v + '(?:さん|くん|ちゃん|様|さま)').test(text); });
  });
}

/** 名前を比べる形（空白をすべて落とす）。 */
function chatNameKey_(s) {
  return cleanText(s).replace(/\s+/g, '');
}

/**
 * 投稿を、スレッドごとの依頼の状態にまとめる。
 * @param {Array<Object>} msgs データ_チャットの行 {space, room, route, messageId, threadId, created, senderId, sender,
 *   text, mentions, reactions}（mentions は「users/…」か名前を「、」でつないだもの、reactions は「✅×2」を「、」でつないだもの）
 * @param {Object} ctx {
 *   members: Array<{name, role, until}>, today: 'yyyy-MM-dd', since: 依頼を拾い始める日 'yyyy-MM-dd'（なければ制限なし）,
 *   noMentionSpaces: メンションなしの依頼も拾うルーム（スペースID → true）,
 *   followDays, holidays: 完了の候補にするまでの営業日数と休業日（chatDoneDays がないときだけ使う）,
 *   chatDoneDays: 対応中のまま動きがなければ完了にする営業日数（なければ、followDays で完了の候補にする前の動き）,
 *   rules: routeRulesFrom の結果（チャットの依頼の言葉・チャットの依頼にしない言葉・チャットの完了の言葉・チャットの完了のリアクション）,
 *   companies: buildCompanyDictionary の結果, agencyIndex: buildAgencyIndex の結果（会社がなければ代理店の名前を会社にする） }
 * @return {Array<Object>} スレッドごと {threadId('chat:…'), route, state, owner, ownerBy, company, subject, since, lastDate,
 *   reason, excerpt, link}
 */
function buildChatRequests(msgs, ctx) {
  var R = ctx.rules || {};
  var requestWords = R['チャットの依頼の言葉'] || [];
  var notRequest = R['チャットの依頼にしない言葉'] || [];
  var doneWords = R['チャットの完了の言葉'] || [];
  var doneReactions = R['チャットの完了のリアクション'] || [];
  var notDone = R['チャットの完了にしない言葉'] || [];
  var thanksReactions = R['チャットのお礼のリアクション'] || [];
  var shareWords = R['チャットの共有の言葉'] || [];
  // 完了の言葉を探す（「承知しました」「理解しました」などは除いてから）
  var doneWordIn = function (text) {
    var t = String(text || '');
    notDone.forEach(function (w) { if (w) t = t.split(w).join(' '); });
    return firstHit_(t, doneWords);
  };

  // メンバー（名前の形 → メンバー）と、投稿者の ID → メンバー（メンションの ID を名前に直すため）
  var byName = {};
  (ctx.members || []).forEach(function (m) { byName[chatNameKey_(m.name)] = m; });
  var byId = {};
  msgs.forEach(function (m) { var mem = byName[chatNameKey_(m.sender)]; if (mem && m.senderId) byId[m.senderId] = mem; });
  var memberOf = function (m) { return byName[chatNameKey_(m.sender)] || byId[m.senderId] || null; };
  var isCs = function (mem) { return mem && mem.role === 'CS'; };
  var available = function (mem) { return mem && (!mem.until || !ctx.today || ctx.today <= mem.until); };
  var csNames = (ctx.members || []).filter(function (m) { return isCs(m) && available(m); }).map(function (m) { return m.name; }).sort();

  var stripPhrases = function (t) {
    var s = String(t || '');
    notRequest.forEach(function (w) { if (w) s = s.split(w).join(' '); });
    return s;
  };
  // メンションされた人（自分は除く）
  var mentionedOthers = function (m) {
    var me = memberOf(m);
    var out = [];
    String(m.mentions || '').split('、').forEach(function (x) {
      x = x.trim();
      var mem = byId[x] || byName[chatNameKey_(x)];
      if (mem && mem !== me && out.indexOf(mem) < 0) out.push(mem);
    });
    var text = chatNameKey_(m.text);
    (ctx.members || []).forEach(function (mem) {
      if (mem === me || out.indexOf(mem) >= 0) return;
      if (text.indexOf('@' + chatNameKey_(mem.name)) >= 0 || calledByKana_(text, mem.kana)) out.push(mem);
    });
    return out;
  };
  var isRequest = function (m) {
    var text = String(m.text || '');
    if (DECISION_HEADING_RE_.test(text)) return false; // 決定報告そのものは依頼ではない
    if (ctx.since && String(m.created).slice(0, 10) < ctx.since) return false;
    if (firstHit_(text, shareWords)) return false; // 共有・報告だけ（「ご共有まで」「ご報告まで」）
    // 依頼の言葉（お願いします・ください・？ など）は必ず要る。メンションや報告だけ（「予約が入りました」）は依頼にしない
    if (!firstHit_(stripPhrases(text), requestWords)) return false;
    var others = mentionedOthers(m);
    var toCs = others.filter(isCs);
    if (others.length && !toCs.length) return false; // CS 以外の人だけへの連絡
    if (toCs.length) return true;                    // CS へのメンション・呼びかけつきの依頼
    // メンションのない依頼は、そのルームで拾う設定（設定_チャット）で、セールス・管理者が送ったものだけ
    var mem = memberOf(m);
    return !!(ctx.noMentionSpaces || {})[m.space] && !!mem && (mem.role === 'セールス' || mem.role === '管理者');
  };
  var reactionIn = function (m, list) {
    var r = String(m.reactions || '');
    return list.filter(function (e) { return e && r.indexOf(e) >= 0; })[0] || '';
  };
  var doingReactions = R['チャットの対応中のリアクション'] || [];

  var threads = {}, order = [];
  msgs.forEach(function (m) {
    var k = m.threadId || m.messageId;
    if (!threads[k]) { threads[k] = []; order.push(k); }
    threads[k].push(m);
  });

  var out = [];
  order.forEach(function (k) {
    var list = threads[k].slice().sort(function (a, b) { return String(a.created).localeCompare(String(b.created)); });
    var last = -1;
    list.forEach(function (m, i) { if (isRequest(m)) last = i; });
    if (last < 0) return;
    var req = list[last], after = list.slice(last + 1);
    // CS の返信（頼んだ本人の続きの投稿は、対応した返信に数えない）
    var requester = memberOf(req);
    var csReplies = after.filter(function (m) { var mem = memberOf(m); return isCs(mem) && mem !== requester; });
    var doneBy = csReplies.filter(function (m) { return doneWordIn(m.text); }).pop();
    var reaction = reactionIn(req, doneReactions);
    // CS の返信に、お礼のリアクションが付いた（頼んだ人が受け取った）
    var thanked = csReplies.filter(function (m) { return reactionIn(m, thanksReactions); }).pop();
    var ack = reactionIn(req, doingReactions);
    var lastPost = list[list.length - 1];

    var state, reason;
    if (doneBy) {
      state = TODO_STATE.DONE;
      reason = memberOf(doneBy).name + ' が「' + doneWordIn(doneBy.text) + '」と返信（' + doneBy.created + '）';
    } else if (reaction) {
      state = TODO_STATE.DONE;
      reason = '依頼に ' + reaction + ' のリアクション';
    } else if (thanked) {
      state = TODO_STATE.DONE;
      reason = memberOf(thanked).name + ' の返信（' + thanked.created + '）に ' + reactionIn(thanked, thanksReactions) + ' のリアクション';
    } else if (csReplies.length || ack) {
      state = TODO_STATE.DOING;
      // 理由の頭に、だれからの依頼かを書く（画面の「〇〇さんの依頼を済ませるまで」に使う）
      reason = (req.sender ? cleanText(req.sender).replace(/\s+/g, '') + ' からの依頼。' : '') + (csReplies.length
        ? memberOf(csReplies[csReplies.length - 1]).name + ' が返信（' + csReplies[csReplies.length - 1].created + '）'
        : '依頼に ' + ack + ' のリアクション（だれかが引き受けた）');
      if (ctx.chatDoneDays && ctx.today) {
        // 対応中のまま、最後の投稿から決まった営業日数動きがなければ、済んだものとして完了にする
        var doneAt = addBusinessDays(String(lastPost.created).slice(0, 10), ctx.chatDoneDays, ctx.holidays || []);
        if (ctx.today >= doneAt) {
          state = TODO_STATE.DONE;
          reason += '。そのあと ' + ctx.chatDoneDays + '営業日動きがないので完了にした';
        }
      } else if (ctx.followDays && ctx.today) {
        // （前の動き）対応中のまま、最後の投稿から追いかけの日数が過ぎたら、完了してよいか確かめる
        var quietUntil = addBusinessDays(String(lastPost.created).slice(0, 10), ctx.followDays, ctx.holidays || []);
        if (ctx.today >= quietUntil) {
          state = TODO_STATE.DONE_CANDIDATE;
          reason += '。そのあと ' + ctx.followDays + '営業日動きがない';
        }
      }
    } else {
      state = TODO_STATE.NEW;
      reason = (req.sender ? cleanText(req.sender).replace(/\s+/g, '') : 'だれか') + ' から依頼（' + req.created + '）';
    }

    var owner = '', ownerBy = '';
    var mentioned = mentionedOthers(req).filter(isCs).filter(available)[0];
    if (mentioned) { owner = mentioned.name; ownerBy = 'チャットでメンションされた人'; }
    if (!owner) {
      var replier = csReplies.map(memberOf).filter(available).pop();
      if (replier) { owner = replier.name; ownerBy = 'チャットで返信した人'; }
    }
    if (!owner && csNames.length) { owner = csNames[stableHash_(k) % csNames.length]; ownerBy = '順番に割り振り'; }

    var allText = list.map(function (m) { return m.text; }).join(' ');
    var company = findCompanyInText(allText, ctx.companies || []);
    // 会社が書いていなければ、代理店の名前（「（代理店名）の山田さん」）
    if (!company) company = agencyInText(allText, ctx.agencyIndex || {});
    var firstLine = cleanText(String(req.text || '').split(/\n/).filter(function (s) { return s.trim(); })[0] || '');
    out.push({
      threadId: CHAT_TODO_PREFIX + k, route: req.route || ROUTE.CS, state: state, owner: owner, ownerBy: ownerBy,
      company: company ? company.name : '', subject: '［' + (req.room || 'チャット') + '］' + firstLine.slice(0, 60),
      since: req.created, lastDate: list[list.length - 1].created, reason: reason,
      excerpt: cleanText(req.text).slice(0, 200), requester: req.sender
    });
  });
  return out;
}

/**
 * チャットの依頼に、人が決めた状態を当て、前回から自動で変わったものを出す（buildTodos のチャット版）。
 * @param {Array<Object>} requests buildChatRequests の結果
 * @param {Object<string,Object>} prev 前回のやること（スレッドID → {state}）
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @return {{todos:Array<Object>, changes:Array<Object>}}
 */
function buildChatTodos(requests, prev, manual) {
  var todos = [], changes = [];
  requests.forEach(function (r) {
    var rule = { state: r.state, owner: r.owner, since: r.since, followOn: '', reason: r.reason };
    var eff = effectiveState(rule, manual[r.threadId], r.lastDate);
    var before = prev[r.threadId] ? prev[r.threadId].state : '';
    todos.push({
      threadId: r.threadId, route: r.route, state: eff.state, owner: r.owner, company: r.company, subject: r.subject,
      since: eff.since, followOn: '', reason: eff.reason, lastDate: r.lastDate, excerpt: r.excerpt, manual: !!eff.manual
    });
    if (!eff.manual && before !== eff.state) {
      changes.push({ threadId: r.threadId, company: r.company, subject: r.subject, before: before, after: eff.state, reason: eff.reason });
    }
  });
  return { todos: todos, changes: changes };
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

// ===== ContactStats.js =====
/**
 * CS ごとの、お客様との接点の件数（週ごと）。
 * データ_メール・データ_振り分け・データ_チャットから数えて、CSボードの「データ_接点」に書く（1時間おき）。
 * 画面（接点）はこのタブを読む。読むだけで、メールやチャットには何も書かない。
 *
 * 数え方（1週間は月曜から日曜）：
 *   送ったメール   CS のメンバーが、お客様・代理店あて（社外の宛先あり）に送ったメール。
 *                  CS のグループアドレスから送ったものは、本文の名乗り（設定_振り分け「CSの署名」）→ スレッドの担当 の順で人を決める
 *   うちお知らせ   そのうち、行き先が「対応不要」のスレッドのもの（一斉のお知らせ・控え）
 *   届いたメール   担当がその人のスレッドに、社外の人から届いたメール
 *   スレッド・会社 送った・届いたメールの、スレッドの数と会社の数（会社がわからないスレッドは相手のドメインで数える）
 *   社内チャット   設定_チャットのルームへの投稿の数（お客様とのやり取りではなく、社内の連携の数）
 */

var CONTACT_HEADER = [
  '週の始まり (week_start)', '人 (person)', '送ったメール (sent)', 'うちお知らせ・控え (sent_notice)',
  '届いたメール (received)', 'スレッド (threads)', '会社 (companies)', '社内チャットの投稿 (chat_posts)'
];
/** CS のグループアドレスから送られ、だれが書いたかわからないメールをまとめる行の名前。 */
var CONTACT_UNKNOWN = '（担当がわからない）';

/** その日を含む週の月曜日（'yyyy-mm-dd'）。 */
function weekStartOf(ymd) {
  return addDays_(ymd, -((weekday_(ymd) + 6) % 7));
}

/** その日か、そのあとの最初の月曜日。 */
function mondayOnOrAfter(ymd) {
  return weekStartOf(addDays_(ymd, 6));
}

/**
 * 週ごと・人ごとの接点の件数を数える（純粋関数）。
 * @param {Array<Object>} mails 除外していないメール {date, threadId, fromEmail, fromKind, externalDomains, excerpt}
 * @param {Object<string,{owner:string, company:string, route:string}>} threads スレッドID → 振り分け
 * @param {Array<Object>} chats チャットの投稿 {created, sender}
 * @param {Object} ctx {members: 全員 [{email, name, role, until}], signatureWords: 「CSの署名」,
 *   from: この週（月曜）から数える, chatFrom: チャットはこの週から数える（なければ from）, today}
 * @return {Array<{week, person, sent, sentNotice, received, threads, companies, chat}>} 週の古い順・メンバーの並び順
 */
function buildContactStats(mails, threads, chats, ctx) {
  var cs = (ctx.members || []).filter(function (m) { return m.role === 'CS'; });
  var byEmail = {}, isCs = {};
  (ctx.members || []).forEach(function (m) { byEmail[String(m.email).toLowerCase()] = m; });
  cs.forEach(function (m) { isCs[m.name] = true; });
  var from = ctx.from, chatFrom = ctx.chatFrom || ctx.from;
  var lastWeek = weekStartOf(ctx.today);
  var cells = {};
  var cell = function (week, person) {
    var k = week + '|' + person;
    return cells[k] || (cells[k] = { week: week, person: person, sent: 0, sentNotice: 0, received: 0, chat: 0, threadSet: {}, companySet: {} });
  };
  var touch = function (c, m, th) {
    c.threadSet[m.threadId] = true;
    var key = nameKey((th && th.company) || '');
    if (!key) key = '@' + String(m.externalDomains || '').split(/[、,\s]+/)[0].toLowerCase();
    if (key !== '@') c.companySet[key] = true;
  };

  (mails || []).forEach(function (m) {
    var day = String(m.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    var week = weekStartOf(day);
    if (week < from || week > lastWeek) return;
    var th = (threads || {})[m.threadId] || null;
    var ours = m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
    if (ours) {
      if (!String(m.externalDomains || '').trim()) return; // 社内だけのメモ・転送は接点にしない
      var mem = byEmail[String(m.fromEmail || '').toLowerCase()];
      var person = '';
      if (mem) {
        if (mem.role !== 'CS') return; // セールス・管理者が自分のアドレスで送ったものは数えない
        person = mem.name;
      } else if (m.fromKind === SENDER_KIND.CS) {
        // CS のグループアドレスから：本文の名乗り → スレッドの担当
        person = csNameFromText(m.excerpt, ctx.signatureWords, cs) || (th && isCs[th.owner] ? th.owner : '') || CONTACT_UNKNOWN;
      } else {
        return;
      }
      var c = cell(week, person);
      c.sent++;
      if (th && th.route === ROUTE.NONE) c.sentNotice++;
      touch(c, m, th);
    } else if (m.fromKind === SENDER_KIND.EXTERNAL) {
      if (!th || th.route === ROUTE.NONE) return;
      var who = isCs[th.owner] ? th.owner : (th.route === ROUTE.CS && !th.owner ? CONTACT_UNKNOWN : '');
      if (!who) return; // セールスのスレッドは数えない
      var r = cell(week, who);
      r.received++;
      touch(r, m, th);
    }
  });

  var csByChatName = {};
  cs.forEach(function (m) { csByChatName[String(m.name).replace(/\s+/g, '')] = m.name; });
  (chats || []).forEach(function (p) {
    var day = String(p.created || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    var week = weekStartOf(day);
    if (week < from || week < chatFrom || week > lastWeek) return;
    var name = csByChatName[String(p.sender || '').replace(/\s+/g, '')];
    if (name) cell(week, name).chat++;
  });

  // 週 × CS のメンバーは、0件でも1行ずつ出す。「担当がわからない」と、担当の終了日を過ぎた人は、件数があった週だけ
  var out = [];
  for (var w = from; w <= lastWeek; w = addDays_(w, 7)) {
    cs.concat([{ name: CONTACT_UNKNOWN }]).forEach(function (m) {
      var person = m.name, c = cells[w + '|' + person];
      if (!c && (person === CONTACT_UNKNOWN || (m.until && m.until < w))) return;
      c = c || { sent: 0, sentNotice: 0, received: 0, chat: 0, threadSet: {}, companySet: {} };
      out.push({ week: w, person: person, sent: c.sent, sentNotice: c.sentNotice, received: c.received,
                 threads: Object.keys(c.threadSet).length, companies: Object.keys(c.companySet).length, chat: c.chat });
    });
  }
  return out;
}

/**
 * 数え直した行と、前回までの行を合わせる（純粋関数）。
 * メールは保管のタブへ、チャットは読む日数の外へ出ていくので、古い週は数え直すと減ってしまう。
 *   - from より前の週は、前回の行をそのまま残す
 *   - chatFrom より前の週のチャットの数は、前回の値を使う（その週の行が前回になければ 0 のまま）
 * @param {Array<Object>} prev 前回の行 {week, person, ..., chat}
 * @param {Array<Object>} fresh buildContactStats の結果
 * @param {string} from メールを数え直した最初の週
 * @param {string} chatFrom チャットを数え直した最初の週
 */
function mergeContactRows(prev, fresh, from, chatFrom) {
  var old = {};
  (prev || []).forEach(function (r) { old[r.week + '|' + r.person] = r; });
  var kept = (prev || []).filter(function (r) { return r.week < from; });
  var merged = (fresh || []).map(function (r) {
    if (r.week >= chatFrom) return r;
    var o = old[r.week + '|' + r.person];
    return Object.assign({}, r, { chat: o ? Number(o.chat) || 0 : r.chat });
  });
  return kept.concat(merged).sort(function (a, b) { return String(a.week).localeCompare(String(b.week)); });
}

/** データ_接点を数え直して書く。 */
function buildContactsTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    // 取り込み開始日のあとの最初の月曜から数える（その前の週は、週の途中からしかメールがない）。
    // メールは「保管に移す日数」より新しい分がタブに残っているので、それより古い週は数え直さない（設定が空なら保管に移していない）
    var mailStart = requireDateSetting_(settings, 'メールの取り込み開始日', tz);
    var from = mondayOnOrAfter(mailStart);
    var keepDays = Number(settings['メールを保管に移す日数'] || 0);
    if (keepDays > 7 && weekStartOf(addDays_(today, -(keepDays - 7))) > from) from = weekStartOf(addDays_(today, -(keepDays - 7)));
    // チャットは「チャットを読む日数」の分だけタブにある（Chat.js の読み始めと同じ数え方）
    var chatDays = Number(settings['チャットを読む日数'] || 14);
    var chatFrom = mondayOnOrAfter(addDays_(today, -chatDays + 1));

    var M = function (k) { return headerIndex(MAIL_HEADER, k); };
    var mails = [];
    displayRows_(SHEETS.MAILS, MAIL_HEADER.length).forEach(function (r) {
      if (r[M('excluded')]) return;
      mails.push({ date: normalizeDateTime(r[M('date')]), threadId: r[M('thread_id')], fromEmail: r[M('from_email')],
                   fromKind: r[M('from_kind')], externalDomains: r[M('external_domains')], excerpt: r[M('excerpt')] });
    });
    var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
    var threads = {};
    displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) {
      threads[r[R('thread_id')]] = { owner: r[R('owner')], company: r[R('company')], route: r[R('route')] };
    });
    var chats = chatMsgsFromTab_().map(function (c) { return { created: c.created, sender: c.sender }; });
    var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
    var fresh = buildContactStats(mails, threads, chats, {
      members: activeMembers_(), signatureWords: rules['CSの署名'] || [], from: from, chatFrom: chatFrom, today: today });

    var rows = mergeContactRows(contactRows_(), fresh, from, chatFrom);
    replaceTextTab_(SHEETS.CONTACTS, CONTACT_HEADER, rows.map(function (r) {
      return [r.week, r.person, String(r.sent), String(r.sentNotice), String(r.received), String(r.threads), String(r.companies), String(r.chat)];
    }));
    var weeks = {};
    rows.forEach(function (r) { weeks[r.week] = true; });
    var msg = '接点の件数 ' + Object.keys(weeks).length + '週分を数えた（' + from + ' の週から数え直し）';
    log_('接点の件数', 'OK', rows.length, msg);
    return msg;
  });
}

/** データ_接点の行（タブがなければ空）。 */
function contactRows_() {
  if (!hasTab_(SHEETS.CONTACTS)) return [];
  var C = function (k) { return headerIndex(CONTACT_HEADER, k); };
  return displayRows_(SHEETS.CONTACTS, CONTACT_HEADER.length).map(function (r) {
    return { week: normalizeDateCell(r[C('week_start')]), person: r[C('person')], sent: Number(r[C('sent')]) || 0,
             sentNotice: Number(r[C('sent_notice')]) || 0, received: Number(r[C('received')]) || 0,
             threads: Number(r[C('threads')]) || 0, companies: Number(r[C('companies')]) || 0, chat: Number(r[C('chat_posts')]) || 0 };
  }).filter(function (r) { return r.week && r.person; });
}

/**
 * 画面に出す形にする（純粋関数）。直近 weeksShown 週を、古い順に並べる。
 * @param {Array<Object>} rows データ_接点の行
 * @param {string[]} order 人の並び順（CS のメンバーの名前。ここにいない人は後ろに足す）
 * @param {number} weeksShown 出す週の数
 * @param {string} today
 * @return {{weeks:Array<{start, end, current}>, people:Array<{name, cells:Object<string,Object>}>}}
 */
function contactView(rows, order, weeksShown, today) {
  var thisWeek = weekStartOf(today), set = {};
  (rows || []).forEach(function (r) { if (r.week <= thisWeek) set[r.week] = true; });
  var weeks = Object.keys(set).sort().slice(-Math.max(1, weeksShown || 8));
  var names = (order || []).slice();
  (rows || []).forEach(function (r) { if (weeks.indexOf(r.week) >= 0 && names.indexOf(r.person) < 0) names.push(r.person); });
  // 「担当がわからない」はいちばん下
  names.sort(function (a, b) { return (a === CONTACT_UNKNOWN ? 1 : 0) - (b === CONTACT_UNKNOWN ? 1 : 0); });
  var people = names.map(function (n) {
    var cells = {};
    (rows || []).forEach(function (r) {
      if (r.person !== n || weeks.indexOf(r.week) < 0) return;
      cells[r.week] = { sent: r.sent, notice: r.sentNotice, received: r.received, threads: r.threads, companies: r.companies, chat: r.chat };
    });
    return { name: n, cells: cells };
  }).filter(function (p) { return Object.keys(p.cells).length; }); // 出す週に行がない人（担当の終了日を過ぎた人など）は出さない
  return {
    weeks: weeks.map(function (w) { return { start: w, end: addDays_(w, 6), current: w === thisWeek }; }),
    people: people
  };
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
  '段階 (stage)', '次の開始日 (next_start)', '段階の根拠 (stage_reason)',
  '次の開始の種別 (next_kind)', '媒体 (media)', 'Zohoとのずれ (zoho_note)',
  '契約の型 (contract_type)', '次の更新日 (next_renewal)', '解約の申し出期限 (notice_by)',
  '今申し出たときの終了日 (earliest_end)', '解約の停止日 (cancel_stop)'
];

/**
 * 契約の型。受注シートの「自動更新」（L列）を正とする（受注シートにない会社だけ Zoho を参考にする）。
 *   期間契約：契約のときに期間を決めたもの。満了日で終わる（続けるなら延長の受注）
 *   自動更新：満了日のあとも1か月ごとに続く。解約は1か月前（設定_全般）までに申し出
 */
var CONTRACT_TYPE = {
  FIXED: '期間契約',
  AUTO: '自動更新',
  UNKNOWN: '不明'
};

/** 契約中の画面の列（§20.5）。稼働中のうち「対応中」と「終了予定」はメールの取り込み（手順5〜）で分ける。 */
var CONTRACT_STAGE = {
  PREPARING: '開始準備',
  ACTIVE: '稼働中',
  EXPIRING: '満了まで{n}日以内',
  // 満了日を過ぎている（自動更新なし）・読めない・Zoho だけ。注意にはせず、まとめて見直せるように別の列に置く
  CHECK: '過去クライアント'
};

var CONTRACT_BUCKET = {
  SOON: '満了まで{n}日以内', // {n} は設定_全般の「満了が近いとみなす日数」
  LATER: '31日以上先',
  AUTO: '自動更新で続く',
  EXPIRED: '満了日を過ぎている',
  UNKNOWN: '満了日が読めない'
};

/** 見出し（'日本語 (key)'）の key で位置を引く。 */
function headerIndex(header, key) {
  for (var i = 0; i < header.length; i++) {
    if (header[i].indexOf('(' + key + ')') >= 0) return i;
  }
  throw new Error('見出しに ' + key + ' がありません');
}

function maxStr_(a, b) { return (b && b > a) ? b : a; }

/**
 * 請求シートの会社名欄から、自動更新か期間契約かを読む（受注シートにない昔からのお客様のため）。
 * 「自動更新あり／無し」→ そのとおり。「期間固定」→ 期間契約。「月跨ぎ自動更新(1ヶ月毎)」など「自動更新」だけ → 自動更新。
 * @return {?boolean} 自動更新=true、期間契約=false、書いていない=null
 */
function billingRenewOf(text) {
  var t = cleanText(text);
  var r = autoRenewOf(t);
  if (r !== null) return r;
  if (/期間固定/.test(t)) return false;
  if (/自動更新/.test(t)) return true;
  return null;
}

/** 'yyyy-mm-dd' の n か月後（マイナスなら前）の同じ日。その月にない日は月末にする。 */
function shiftMonths_(ymd, n) {
  var p = ymd.split('-').map(Number);
  var t = new Date(Date.UTC(p[0], p[1] - 1 + n, 1));
  var last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return formatYmd(t.getUTCFullYear(), t.getUTCMonth() + 1, Math.min(p[2], last));
}

/**
 * 1か月ごとの自動更新の日付（純粋関数）。
 * 満了日のあと、満了日の翌日から1か月ずつの期間で続く。各期間の終わりの noticeMonths か月前までに申し出れば、その期間の終わりで止まる。
 * @param {string} end 受注シート・請求シートの満了日（最初の期間の終わり）
 * @param {string} today
 * @param {number} noticeMonths 解約の申し出は何か月前までか
 * @return {{next:string, noticeBy:string, earliestEnd:string}}
 *   next：今の期間の終わり（その翌日に更新）、noticeBy：next で止めるための申し出期限、earliestEnd：今日申し出たときの終了日
 */
function autoRenewDates(end, today, noticeMonths) {
  var start0 = addDays_(end, 1);
  var periodEnd = function (k) { return k ? addDays_(shiftMonths_(start0, k), -1) : end; };
  var deadline = function (e) { return shiftMonths_(e, -noticeMonths); };
  var k = 0;
  while (periodEnd(k) < today && k < 1200) k++;
  var j = k;
  while (deadline(periodEnd(j)) < today && j < k + 24) j++;
  return { next: periodEnd(k), noticeBy: deadline(periodEnd(k)), earliestEnd: periodEnd(j) };
}

/**
 * 会社ごとにまとめる（純粋関数）。
 * @param {Array<Array>} orders データ_受注の行（見出しなし）
 * @param {Array<Array>} billing データ_請求の行
 * @param {Array<Array>} zoho データ_Zoho取引先の行
 * @param {string} today 'yyyy-mm-dd'
 * @param {number} soonDays 満了が近いとみなす日数
 * @param {function(*):string} toYmd 日付のセルを 'yyyy-mm-dd' にする関数
 * @param {number} gapDays 出どころどうしの満了日がこの日数より離れていたら「古いまま」として挙げる
 * @param {Object=} opts {noticeMonths: 自動更新の解約の申し出は何か月前までか（既定 1）,
 *   cancels: 会社の照合キー → {stop: 停止日, day: 申請の日}（休止・解約申請のあと CS が返信した停止日。cancelStops の結果）}
 */
function buildContracts(orders, billing, zoho, today, soonDays, toYmd, gapDays, opts) {
  opts = opts || {};
  var noticeMonths = Number(opts.noticeMonths || 1);
  var O = function (k) { return headerIndex(ORDER_HEADER, k); };
  var B = function (k) { return headerIndex(BILLING_HEADER, k); };
  var Z = function (k) { return headerIndex(ZOHO_ACCOUNT_HEADER, k); };
  var by = {}, pendingMarks = {};
  var hasZoho = zoho.length > 0; // Zoho の CSV がまだ読めていなければ、Zoho がらみの確認は出さない
  var get = function (key, name) {
    if (!by[key]) {
      by[key] = { key: key, name: name, agency: '', orderEnd: '', lastOrder: '', orderRenew: null, nextStart: '', nextStartKind: '', media: '',
                  billingEnd: '', billingStart: '', billingIds: [], billingActive: false, billingMarks: [], billingRenew: null,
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
      c.media = r[O('media')] || c.media;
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
    // 契約中の行のどれかが自動更新なら自動更新（解約の申し出がないと止まらないため）
    var br = billingRenewOf(r[B('raw')]);
    if (br === true || (br === false && c.billingRenew === null)) c.billingRenew = br;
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
    if (!c.media && r[Z('media')]) c.media = r[Z('media')];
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

    // 受注シートと請求シートを正とする。Zoho は入力が週1回ほどで遅れるので、両方に満了日がないときだけ使う
    var end = maxStr_(c.orderEnd, c.billingEnd) || c.zohoEnd;
    // 受注シート → 請求シートの会社名欄 → Zoho の順
    var renewOf = function (b) { return b === true ? 'あり' : (b === false ? 'なし' : ''); };
    var renew = renewOf(c.orderRenew) || renewOf(c.billingRenew) || c.zohoRenew;
    var type = renew === 'あり' ? CONTRACT_TYPE.AUTO : (renew === 'なし' ? CONTRACT_TYPE.FIXED : CONTRACT_TYPE.UNKNOWN);
    // 満了日がどこにもなく、請求シートで契約中なら「期間の定めのない自動更新」（解約の申し出があるまで毎月続く）
    var noTerm = !end && c.billingActive && type !== CONTRACT_TYPE.FIXED;
    if (noTerm) { type = CONTRACT_TYPE.AUTO; renew = renew || 'あり'; }

    // 自動更新：解約の申し出（停止日）がなければ、満了日のあとも1か月ごとに続く。
    // ただし満了日を過ぎて請求シートにも契約中の印がなければ、終わったとみなす（昔の解約はメールに残っていないため）
    var cancel = (opts.cancels || {})[key];
    if (cancel && c.lastOrder && cancel.day < c.lastOrder) cancel = null; // 申請のあとに新しい受注がある
    var next = { next: '', noticeBy: '', earliestEnd: '' }, cancelStop = '', autoGoing = false;
    if (type === CONTRACT_TYPE.AUTO) {
      if (cancel) { cancelStop = cancel.stop; end = cancel.stop; }
      else if (noTerm) autoGoing = true;
      else if (end && (end >= today || c.billingActive)) { next = autoRenewDates(end, today, noticeMonths); autoGoing = true; }
    }

    var days = autoGoing ? (next.next ? daysBetween(today, next.next) : '') : (end ? daysBetween(today, end) : '');
    var bucket;
    if (autoGoing) bucket = CONTRACT_BUCKET.AUTO;
    else if (!end) bucket = CONTRACT_BUCKET.UNKNOWN;
    else if (days < 0) bucket = CONTRACT_BUCKET.EXPIRED;
    else if (days <= soonDays) bucket = CONTRACT_BUCKET.SOON.replace('{n}', soonDays);
    else bucket = CONTRACT_BUCKET.LATER;

    var flags = [];
    // gapDays 日より古い出どころを挙げる（いちばん遅い日に合わせて直すかを人が決める）。
    // 自動更新は1か月ごとに続くので、受注シートの満了日が請求シートより前のままでよい
    var behind = [];
    if (type !== CONTRACT_TYPE.AUTO) {
      if (c.orderEnd && daysBetween(c.orderEnd, end) > gapDays) behind.push('受注 ' + c.orderEnd);
      if (c.billingEnd && daysBetween(c.billingEnd, end) > gapDays) behind.push('請求 ' + c.billingEnd);
    }
    if (behind.length) flags.push('満了日が古いまま：' + behind.join('・'));
    // Zoho とのずれは、注意にはしない（Zoho を正としない）。参考として別の列に残す
    var zoho = [];
    if (c.zohoEnd && (c.orderEnd || c.billingEnd) && Math.abs(daysBetween(c.zohoEnd, end)) > gapDays) zoho.push('Zoho の満了日 ' + c.zohoEnd);
    // 始まる前の契約は Zoho で「稼働待ち」が正しいので、始まっているものだけ挙げる
    if (c.zohoStatus && c.zohoStatus !== '稼働中' && c.billingActive && c.billingStart && c.billingStart <= today) {
      zoho.push('請求は契約中なのに Zoho は' + c.zohoStatus);
    }
    var marks = c.billingMarks.concat(pendingMarks[key] || []);
    if (c.zohoStatus === '稼働中' && !c.billingActive) {
      zoho.push(marks.length ? 'Zoho は稼働中なのに請求シートに契約中の印がない' : 'Zoho は稼働中なのに請求シートにない');
    }
    if (hasZoho && !c.zohoStatus) zoho.push('Zoho に取引先がない');
    var zohoOnly = sources.length === 1 && sources[0] === 'Zoho';

    var stage, stageWhy;
    if (zohoOnly) {
      // Zoho だけで契約中（受注シート・請求シートにない）は、契約中かどうかを確かめる
      stage = CONTRACT_STAGE.CHECK; stageWhy = 'Zoho にだけある（受注シート・請求シートにない）';
    } else if (c.nextStart) {
      stage = CONTRACT_STAGE.PREPARING; stageWhy = c.nextStartKind + 'の開始 ' + c.nextStart + '（受注シート）';
    } else if (bucket === CONTRACT_BUCKET.SOON.replace('{n}', soonDays)) {
      stage = CONTRACT_STAGE.EXPIRING.replace('{n}', soonDays);
      stageWhy = cancelStop ? '自動更新を解約。停止日 ' + end : '満了 ' + end + (type === CONTRACT_TYPE.FIXED ? '（期間契約。続けるなら延長の受注）' : '');
    } else if (bucket === CONTRACT_BUCKET.EXPIRED || bucket === CONTRACT_BUCKET.UNKNOWN) {
      stage = CONTRACT_STAGE.CHECK;
      stageWhy = bucket === CONTRACT_BUCKET.UNKNOWN ? '満了日が受注シートにも請求シートにもない'
        : cancelStop ? '自動更新を解約。停止日 ' + end + ' を過ぎている'
        : type === CONTRACT_TYPE.AUTO ? '自動更新だが、満了 ' + end + ' を過ぎて請求シートに契約中の印がない'
        : '満了 ' + end + ' を過ぎている（' + (type === CONTRACT_TYPE.FIXED ? '期間契約' : '自動更新の記載なし') + '）';
    } else {
      stage = CONTRACT_STAGE.ACTIVE;
      stageWhy = autoGoing && noTerm ? '期間の定めのない自動更新（満了日の記載がなく、請求シートで契約中）。解約の申し出があるまで毎月続く'
        : autoGoing ? '自動更新（1か月ごと）。次の更新 ' + next.next + '（解約の申し出期限 ' + next.noticeBy + '）'
        : cancelStop ? '自動更新を解約。停止日 ' + end : end ? '満了 ' + end : '';
    }

    out.push([
      key, c.name, c.agency, bucket, end, days, renew, c.orderEnd, c.lastOrder,
      c.billingEnd, c.billingIds.join('、'), c.zohoStatus, c.zohoEnd, c.accountNo.join('、'),
      sources.join('・'), flags.join('、'), stage, c.nextStart, stageWhy,
      c.nextStart ? c.nextStartKind : '', c.media, zoho.join('、'),
      type, next.next, next.noticeBy, next.earliestEnd, cancelStop
    ]);
  });
  out.sort(function (a, b) { return String(a[4] || '9999').localeCompare(String(b[4] || '9999')); });
  return out;
}

function buildContractsTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var soon = Number(settings['満了が近いとみなす日数'] || 30);
    var gapDays = Number(requireSetting_(settings, '満了日のずれを挙げる日数'));
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var toYmd = function (v) { return normalizeDateCell(v, tz); };

    var read = function (name) { return hasTab_(name) ? readTable_(name) : []; };
    var zoho = read(SHEETS.ZOHO_ACCOUNTS);
    // 自動更新の会社の解約（休止・解約申請のあと CS が返信した停止日）
    // （古いメールを保管に移す前に書き残した停止日も合わせる）
    var cancels = allCancelStops(routeRulesFrom(readTable_(SHEETS.ROUTE_RULES))['解約申請の件名'] || []);
    var out = buildContracts(read(SHEETS.ORDERS), read(SHEETS.BILLING), zoho, today, soon, toYmd, gapDays, {
      noticeMonths: Number(settings['自動更新の解約の申し出（か月前）'] || 1), cancels: cancels
    });
    replaceDataTab_(SHEETS.CONTRACTS, CONTRACT_HEADER, out);

    var count = {};
    out.forEach(function (r) { count[r[3]] = (count[r[3]] || 0) + 1; });
    var parts = Object.keys(CONTRACT_BUCKET).map(function (k) {
      var b = CONTRACT_BUCKET[k].replace('{n}', soon); return b + ' ' + (count[b] || 0);
    });
    var flagged = out.filter(function (r) { return r[15]; }).length;
    var stages = {};
    out.forEach(function (r) { stages[r[16]] = (stages[r[16]] || 0) + 1; });
    var types = {};
    out.forEach(function (r) { var t = r[headerIndex(CONTRACT_HEADER, 'contract_type')]; types[t] = (types[t] || 0) + 1; });
    var msg = '契約中 ' + out.length + '社（' + parts.join('、') + '。確認が要る ' + flagged + '社）' +
      '。契約の型：' + Object.keys(types).map(function (k) { return k + ' ' + types[k]; }).join('、') +
      (zoho.length ? '' : '。Zoho の CSV がまだないので、受注と請求だけでまとめた') +
      '。段階：' + Object.keys(stages).map(function (k) { return k + ' ' + stages[k]; }).join('、');
    log_('契約のまとめ', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}

// ===== DecisionParse.js =====
/**
 * 手順8：決定報告の投稿を受注に分解する（純粋関数）。要件定義 §17.3・§18.3。
 *
 *   【スカウタブル(for人事) 正規受注】　※再販
 *   会社名：架空商事株式会社
 *   媒体：OfferBox
 *   月額：21,000円
 *   経由：架空代理店
 *   山川用：2026年11月30日～2027年2月28日　※自動更新無し
 *
 * 見出しで受注の種類を、項目名の別名（設定_項目名の別名）で項目を読む。1つの投稿に見出しが2つあれば2件の受注。
 * 見出しの言葉と種類の対応は設定_見出しから渡す（コードに書かない）。
 */

/** 見出しの行（【…受注…】）。 */
var DECISION_HEADING_RE_ = /【[^】]*受注[^】]*】/;

/**
 * 見出しの言葉から受注の種類を決める。設定_見出しの上から順に当て、最後に当たったものを採る
 * （「正規受注」のあとに「単価UP」、「けいぞく受注」のあとに「ついか受注」のように、詳しいものを下に書く）。
 * @param {string} heading 見出しの行（】の後ろの「※再販」なども含む）
 * @param {Array<{pattern:string, type:string}>} headingRules
 */
function decisionKind(heading, headingRules) {
  var t = cleanText(heading).replace(/\s+/g, '').toLowerCase();
  var hit = '';
  headingRules.forEach(function (r) {
    if (t.indexOf(cleanText(r.pattern).replace(/\s+/g, '').toLowerCase()) >= 0) hit = r.type;
  });
  return hit;
}

/** 「2026年11月3日」を「2026/11/3」にして、期間の読み取り（findPeriods）が読める形にする。 */
function normalizeJapaneseDates_(text) {
  return cleanText(text)
    .replace(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1/$2/$3')
    .replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1/$2')
    .replace(/[(（]\s*[月火水木金土日](?:曜日?)?\s*[)）]/g, '');
}

/**
 * 1行を「項目名：値」に分ける。項目名は別名表で決める。当たらなければ null。
 * @param {Array<{field:string, alias:string}>} aliases 長い別名から順に並べたもの
 */
function decisionField_(line, aliases) {
  var t = cleanText(line).replace(/^[▪■●・\-\s]+/, '');
  for (var i = 0; i < aliases.length; i++) {
    var a = aliases[i].alias;
    if (t.indexOf(a) !== 0) continue;
    var rest = t.slice(a.length);
    var m = rest.match(/^\s*[:：]\s*(.*)$/);
    if (m) return { field: aliases[i].field, alias: a, value: m[1].trim() };
  }
  return null;
}

/** 金額（「21,000円」「1.4万円」）を数にする。読めなければ ''。 */
function amountOf_(s) {
  var t = cleanText(s).replace(/,/g, '');
  var m = t.match(/(\d+(?:\.\d+)?)\s*万/);
  if (m) return Math.round(Number(m[1]) * 10000);
  m = t.match(/(\d{3,})/);
  return m ? Number(m[1]) : '';
}

/**
 * 決定報告の投稿を受注に分ける。
 * @param {string} text 投稿の本文
 * @param {string} postedYmd 投稿日（年のない期間の年を補う）
 * @param {Object} ctx {headingRules:[{pattern,type}], aliases:[{field,alias}]}
 * @return {Array<Object>} {kind, heading, company, operator, agency, media, amount, start, end, autoRenew, onbo, resale, internal}
 */
function parseDecisionPost(text, postedYmd, ctx) {
  var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  var aliases = ctx.aliases.slice().sort(function (a, b) { return b.alias.length - a.alias.length; });
  var blocks = [], cur = null;
  lines.forEach(function (line) {
    if (DECISION_HEADING_RE_.test(line)) {
      cur = { heading: cleanText(line), lines: [] };
      blocks.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    }
  });
  var refYear = Number(String(postedYmd).slice(0, 4));
  return blocks.map(function (b) {
    var o = { kind: decisionKind(b.heading, ctx.headingRules), heading: b.heading, company: '', operator: '', agency: '',
              media: '', amount: '', start: '', end: '', autoRenew: '', onbo: '',
              resale: /再販/.test(b.heading), internal: /内部利用/.test(b.heading) };
    var periodText = [];
    b.lines.forEach(function (line) {
      var f = decisionField_(line, aliases);
      if (!f) {
        // 項目名のない行（「山川用」なしで期間だけ書いた行など）も、期間の手がかりにする
        if (/\d{1,4}[\/年]\d{1,2}/.test(line)) periodText.push(line);
        return;
      }
      var v = f.value;
      if (f.field === '会社') {
        if (!o.company) o.company = v;
      } else if (f.field === '利用企業') {
        // 「エンド：○○」か「利用形態：内部利用（エンド：○○）」のときだけ、○○を利用企業として読む。
        // 「利用形態：エンド利用、…」は内部利用ではない（会社名のまま）
        var end = f.alias === 'エンド' ? [null, v] : v.match(/エンド\s*[:：]\s*([^)）、,]+)/);
        if (end && end[1].trim()) { o.operator = o.operator || o.company; o.company = end[1].trim(); o.internal = true; }
        else if (/内部利用/.test(v)) o.internal = true;
      } else if (f.field === '代理店') {
        if (!o.agency) o.agency = v;
      } else if (f.field === '媒体') {
        o.media = v;
      } else if (f.field === '金額') {
        if (o.amount === '') o.amount = amountOf_(v);
      } else if (f.field === '期間') {
        periodText.push(v);
      } else if (f.field === 'オンボ') {
        o.onbo = v;
      }
      // 「利用期間：11/18～12/17（1ヶ月）、自動更新無し、オンボ無」のように1行に入っていることもある
      if (/オンボ\s*(無|なし|不要)/.test(v) && !o.onbo) o.onbo = 'なし';
    });
    var joined = normalizeJapaneseDates_(periodText.join(' '));
    var ps = findPeriods(joined, refYear);
    if (ps.length) { o.start = earliestStart(ps); o.end = latestEnd(ps); }
    // 「→2ヶ月延長　2027/2/21まで」：「〜まで」の日付が後なら、そこまでの延長として読む（始まりは前の終わりの翌日）
    var until = joined.match(/((?:\d{4}\/)?\d{1,2}\/\d{1,2})\s*まで/);
    if (until && o.end) {
      var u = readDate_(until[1], Number(o.end.slice(0, 4)));
      var uYmd = u ? formatYmd(u.y, u.m, u.d) : '';
      if (u && u.noYear && uYmd < o.end) uYmd = formatYmd(u.y + 1, u.m, u.d);
      if (uYmd > o.end) { o.start = addDays_(o.end, 1); o.end = uYmd; }
    }
    // 年のない日付を投稿の年で補って、投稿よりずっと前になったら翌年のこと（11月の投稿の「1/8〜」）
    if (o.start && daysBetween(o.start, postedYmd) > 90 && !/\d{4}\//.test(joined)) {
      o.start = formatYmd(Number(o.start.slice(0, 4)) + 1, Number(o.start.slice(5, 7)), Number(o.start.slice(8, 10)));
      if (o.end) o.end = formatYmd(Number(o.end.slice(0, 4)) + 1, Number(o.end.slice(5, 7)), Number(o.end.slice(8, 10)));
    }
    var renew = autoRenewOf(b.lines.join(' '));
    o.autoRenew = renew === null ? '' : (renew ? 'あり' : 'なし');
    // 運用者が書かれていて会社名がないときは、運用者を会社とする（内部利用のエンドが別に書かれていれば上で置き換わる）
    o.company = parseCompanyCell(o.company).company || cleanText(o.company);
    o.operator = o.operator ? (parseCompanyCell(o.operator).company || cleanText(o.operator)) : '';
    return o;
  });
}

/**
 * 同じ会社・同じ種類の受注が短い間に2回報告されたら、後のものだけを残す（訂正の再投稿、「前回の決定報告」の貼り直し）。
 * @param {Array<Object>} decisions 投稿の古い順
 * @param {number} days 何日以内の再報告を同じ受注とみなすか
 * @return {Array<Object>} 各受注に superseded（後の投稿で置き換わった）を付けたもの
 */
function markReposts(decisions, days) {
  return decisions.map(function (d, i) {
    var k = nameKey(d.company);
    var later = decisions.slice(i + 1).filter(function (x) {
      // 同じ投稿の中の2件目（1つの投稿で2つの受注）は再報告ではない
      if (x.messageId && x.messageId === d.messageId) return false;
      return x.kind === d.kind && nameKey(x.company) === k && k &&
        daysBetween(String(d.posted).slice(0, 10), String(x.posted).slice(0, 10)) <= days;
    })[0];
    return Object.assign({}, d, { superseded: later ? later.posted : '' });
  });
}

/**
 * あとの投稿（スレッドの返信を含む）で取り消された受注に印をつける。
 * 例：「先ほどトライアル受注上げた株式会社キャパ様ですが、…トライアル無しになりました。Orders削除をお願いいたします」
 * @param {Array<Object>} decisions
 * @param {Array<{posted:string, text:string}>} posts すべての投稿
 * @param {string[]} cancelWords 取り消しの言葉（設定_全般）
 * @param {number} days 投稿から何日以内の取り消しを見るか
 */
function markCancellations(decisions, posts, cancelWords, days) {
  return decisions.map(function (d) {
    var k = nameKey(d.company);
    var day = String(d.posted).slice(0, 10);
    var hit = k && posts.filter(function (p) {
      if (String(p.posted) <= String(d.posted)) return false;
      if (daysBetween(day, String(p.posted).slice(0, 10)) > days) return false;
      if (DECISION_HEADING_RE_.test(p.text)) return false; // 新しい受注報告は取り消しではない
      return nameKey(p.text).indexOf(k) >= 0 && firstHit_(p.text, cancelWords);
    })[0];
    return Object.assign({}, d, { cancelled: hit ? hit.posted : '' });
  });
}

/**
 * 決定報告の受注と受注シートを照合する（§18.2）。受注シートを正とし、ずれは「確認してください」として出す。
 * 日付の差が小さい組から順に結び付ける。
 * @param {Array<Object>} decisions markReposts・markCancellations を通したもの
 * @param {Array<Object>} orders データ_受注の行 {row, date, kind, company, key, start, end, autoRenew(true/false)}
 * @param {{before:number, after:number}} win 投稿日から何日前〜何日後の受注シートの行を同じ受注とみなすか
 * @param {{today:string, applyDays:number, holidays:string[]}=} wait 記入を待つ日数（投稿から applyDays 営業日までは記入漏れにしない）
 * @param {{dateSlack:number, ignore:string[]}=} tol 食い違いにしない違い。dateSlack：開始日・終了日のずれがこの日数までなら見逃す。
 *   ignore：食い違いにしない項目（「新規か継続か」など。契約の期間や請求に響かないもの）。見逃した違いは minor（参考）に残す
 * @return {{rows:Array<Object>, sheetOnly:Array<Object>, extraRows:Array<Object>}} rows の各行に notes（食い違い）と minor（参考）
 */
function matchDecisions(decisions, orders, win, wait, tol) {
  tol = tol || {};
  var slack = Number(tol.dateSlack || 0), ignore = tol.ignore || [];
  var live = decisions.filter(function (d) { return d.kind && d.kind !== '取り込まない' && !d.superseded && !d.cancelled; });
  var keysOf = function (d) { return [nameKey(d.company), nameKey(d.operator)].filter(function (k) { return k; }); };
  var pairs = [];
  live.forEach(function (d, i) {
    var day = String(d.posted).slice(0, 10), keys = keysOf(d);
    orders.forEach(function (o) {
      var diff = daysBetween(day, o.date);
      if (diff < -win.before || diff > win.after) return;
      var exact = keys.indexOf(o.key) >= 0;
      var loose = !exact && keys.some(function (k) {
        return k.length >= 3 && o.key.length >= 3 && (o.key.indexOf(k) >= 0 || k.indexOf(o.key) >= 0);
      });
      // 同じ会社の受注が複数あるときは、期間が合う組を先に結び付ける
      var periodGap = (d.start && o.start && d.start !== o.start ? 0.5 : 0) + (d.end && o.end && d.end !== o.end ? 0.5 : 0);
      if (exact || loose) pairs.push({ i: i, o: o, score: Math.abs(diff) + (exact ? 0 : 100) + periodGap });
    });
  });
  pairs.sort(function (a, b) { return a.score - b.score || a.i - b.i; });
  var byDecision = {}, usedRow = {};
  pairs.forEach(function (p) {
    if (byDecision[p.i] || usedRow[p.o.row]) return;
    byDecision[p.i] = p.o; usedRow[p.o.row] = true;
  });

  var rows = decisions.map(function (d) {
    var r = Object.assign({}, d, { orderRow: '', notes: [], minor: [] });
    var note = function (field, text, small) { (small || ignore.indexOf(field) >= 0 ? r.minor : r.notes).push(field + '：' + text); };
    if (!d.kind || d.kind === '取り込まない') { r.result = '対象外'; return r; }
    if (d.superseded) { r.result = '再報告で置き換わった（' + d.superseded + '）'; return r; }
    if (d.cancelled) { r.result = '取り消し（' + d.cancelled + ' の投稿）'; return r; }
    var o = byDecision[live.indexOf(d)];
    if (!o) {
      // 同じ会社・同じ期間の別の報告（訂正の投稿・「ついか」の報告など）が受注シートの行と合っていれば、同じ受注
      var twin = d.start && d.end && live.filter(function (x, j) {
        return x !== d && byDecision[j] && x.start === d.start && x.end === d.end &&
          keysOf(x).some(function (k) { return keysOf(d).indexOf(k) >= 0; });
      })[0];
      if (twin) {
        r.orderRow = byDecision[live.indexOf(twin)].row;
        r.result = '同じ受注の別の報告と合っている（' + twin.posted + ' の報告）';
        return r;
      }
      var due = wait && wait.today ? addBusinessDays(String(d.posted).slice(0, 10), wait.applyDays || 2, wait.holidays || []) : '';
      if (due && wait.today < due) { r.result = '受注シートへの記入待ち（' + due + ' まで）'; return r; }
      r.result = '記入漏れの候補（決定報告にあり、受注シートにない）';
      return r;
    }
    r.orderRow = o.row;
    var near = function (x, y) { return Math.abs(daysBetween(x, y)) <= slack; };
    if (d.start && o.start && d.start !== o.start) note('開始日', '決定報告 ' + d.start + '／受注シート ' + o.start, near(d.start, o.start));
    if (d.end && o.end && d.end !== o.end) note('終了日', '決定報告 ' + d.end + '／受注シート ' + o.end, near(d.end, o.end));
    var chatNew = d.kind === '本契約', chatCont = d.kind === '延長' || d.kind === '延長の候補';
    if (o.kind !== 'トライアル' && ((chatNew && o.kind === '延長') || (chatCont && o.kind === '本契約'))) {
      note('新規か継続か', '決定報告 ' + d.kind + '／受注シート ' + o.kind);
    }
    // 自動更新か期間契約か（受注シートの「自動更新」を正とする）。決定報告に書いてあるときだけ比べる
    if (d.autoRenew && typeof o.autoRenew === 'boolean' && (d.autoRenew === 'あり') !== o.autoRenew) {
      note('自動更新', '決定報告 ' + d.autoRenew + '／受注シート ' + (o.autoRenew ? 'あり' : 'なし'));
    }
    if ((d.kind === 'トライアル') !== (o.kind === 'トライアル')) note('トライアルか', '決定報告 ' + d.kind + '／受注シート ' + o.kind);
    r.result = r.notes.length ? '食い違い' : '一致';
    return r;
  });

  var days = live.map(function (d) { return String(d.posted).slice(0, 10); }).sort();
  var first = days[0], last = days[days.length - 1];
  var inRange = !days.length ? [] : orders.filter(function (o) { return !usedRow[o.row] && o.date >= first && o.date <= last; });
  // 結び付いた報告と同じ会社の残りの行は「1件の報告に受注シートが複数行」（けいぞく＋ついか、期間の分割など）
  // （同じ会社でも、報告から日が離れた受注は別の受注なので「報告がない」のほう）
  var reportedDays = {};
  live.forEach(function (d, i) {
    if (byDecision[i]) keysOf(d).forEach(function (k) { (reportedDays[k] = reportedDays[k] || []).push(String(d.posted).slice(0, 10)); });
  });
  var isExtra = function (o) {
    return (reportedDays[o.key] || []).some(function (day) {
      var diff = daysBetween(day, o.date);
      return diff >= -win.before && diff <= win.after;
    });
  };
  return {
    rows: rows,
    extraRows: inRange.filter(isExtra),
    sheetOnly: inRange.filter(function (o) { return !isExtra(o); })
  };
}

// ===== DecisionTab.js =====
/**
 * 手順8：決定報告を受注に分け、受注シートと照合して「データ_決定報告の照合」に書き出す（§18.2）。
 * 受注シートを正とし、ずれは「確認してください」として出す。
 */

var DECISION_MATCH_HEADER = [
  '投稿日時 (posted)', '投稿者 (sender)', '種類 (kind)', '会社 (company)', '運用会社 (operator)', '代理店 (agency)',
  '媒体 (media)', '金額 (amount)', '開始 (start)', '終了 (end)', '自動更新 (auto_renew)', 'オンボ (onbo)',
  '結果 (result)', '受注シートの行 (order_row)', '食い違いの中身 (notes)', '見出し (heading)', 'メッセージID (message_id)'
];

function buildDecisionMatchTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var C = function (k) { return headerIndex(CHAT_HEADER, k); };
    var posts = displayRows_(SHEETS.DECISIONS, CHAT_HEADER.length).map(function (r) {
      return { id: r[C('message_id')], posted: normalizeDateTime(r[C('created')]), sender: r[C('sender')],
               reply: String(r[C('is_reply')]).toUpperCase() === 'TRUE', struck: String(r[C('struck')]).toUpperCase() === 'TRUE',
               text: r[C('text')] };
    }).sort(function (a, b) { return a.posted.localeCompare(b.posted); });

    var ctx = {
      headingRules: readTable_(SHEETS.HEADINGS).map(function (r) { return { pattern: String(r[0]), type: String(r[1] || '') }; }),
      aliases: readTable_(SHEETS.FIELD_ALIASES).map(function (r) { return { field: String(r[0]).trim(), alias: cleanText(r[1]) }; })
        .filter(function (a) { return a.field && a.alias; })
    };
    var decisions = [];
    posts.forEach(function (p) {
      if (p.reply || p.struck) return; // スレッドの返信は依頼・訂正の連絡、取り消し線は訂正の印
      parseDecisionPost(p.text, p.posted.slice(0, 10), ctx).forEach(function (d) {
        decisions.push(Object.assign(d, { posted: p.posted, sender: p.sender, messageId: p.id }));
      });
    });
    decisions = markReposts(decisions, Number(settings['決定報告の再報告とみなす日数'] || 1));
    decisions = markCancellations(decisions, posts, requireList_(settings, '決定報告の取り消しの言葉'), 14);

    var O = function (k) { return headerIndex(ORDER_HEADER, k); };
    var toYmd = function (v) { return normalizeDateCell(v, tz); };
    var orders = (hasTab_(SHEETS.ORDERS) ? readTable_(SHEETS.ORDERS) : []).map(function (r) {
      return { row: r[O('row')], date: toYmd(r[O('order_date')]), kind: r[O('kind')], company: r[O('company')],
               key: String(r[O('company_key')]), start: toYmd(r[O('start')]), end: toYmd(r[O('end')]),
               autoRenew: String(r[O('auto_renew')]).toUpperCase() === 'TRUE' };
    });
    var win = Number(settings['決定報告と受注シートを結び付ける日数'] || 3);
    var holidays0 = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
      .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
    var res = matchDecisions(decisions, orders, { before: win, after: win }, {
      today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), holidays: holidays0,
      applyDays: Number(settings['申込から受注シートに載るまでの営業日数'] || 2)
    }, {
      // 契約の期間や請求に響かない違いは、食い違いにしない（中身は「（参考）」として残す）
      dateSlack: settingNumberOr_(settings['決定報告の日付のずれを見逃す日数'], 0),
      ignore: String(settings['決定報告の照合で食い違いにしない項目'] || '').split(/[、,]/)
        .map(function (x) { return x.trim(); }).filter(function (x) { return x; })
    });

    var rows = res.rows.map(function (r) {
      var notes = r.notes.concat(r.minor.length ? ['（参考）' + r.minor.join('、')] : []);
      return [r.posted, r.sender, r.kind, r.company, r.operator, r.agency, r.media, r.amount, r.start, r.end,
        r.autoRenew, r.onbo, r.result, r.orderRow, notes.join('、'), r.heading, r.messageId];
    });
    res.sheetOnly.forEach(function (o) {
      rows.push([o.date, '', o.kind, o.company, '', '', '', '', o.start, o.end, '', '',
        '決定報告に報告がない（受注シートだけ）', o.row, '', '', '']);
    });
    res.extraRows.forEach(function (o) {
      rows.push([o.date, '', o.kind, o.company, '', '', '', '', o.start, o.end, '', '',
        '1件の報告に受注シートが複数行', o.row, '', '', '']);
    });
    replaceTextTab_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER, rows);

    var count = {};
    res.rows.forEach(function (r) { var k = r.result.replace(/（.*$/, ''); count[k] = (count[k] || 0) + 1; });
    var msg = '決定報告の受注 ' + res.rows.length + '件を照合（' + Object.keys(count).map(function (k) { return k + ' ' + count[k]; }).join('、') +
      '）。受注シートだけ ' + res.sheetOnly.length + '件、1件の報告に複数行 ' + res.extraRows.length + '件';
    log_('決定報告の照合', 'OK', res.rows.length, msg);
    return msg;
  });
}

// ---- 受注シート（orders）への反映漏れ ----

var ORDERS_CHECK_HEADER = [
  '種類 (type)', '会社 (company)', '日付 (date)', '中身 (detail)', 'スレッドID (thread_id)', '受注シートの行 (order_row)', 'キー (key)'
];

/**
 * 受注シート（orders）への反映漏れを確かめ、「データ_受注シートへの反映」に書く。
 * 休止・解約申請と申込のメール、チャットの変更の連絡、請求シートとのずれ。
 */
/** 振り分けたスレッド（最初の日つき）と、CS が送ったメール。解約の停止日を読むのに使う。 */
function threadsAndCsMails() {
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var firstDate = {};
  displayRows_(SHEETS.THREADS, THREAD_HEADER.length).forEach(function (r) { firstDate[r[TH('thread_id')]] = normalizeDateTime(r[TH('first_date')]); });
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var threads = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).map(function (r) {
    return { threadId: r[R('thread_id')], subject: r[R('subject')], route: r[R('route')], company: r[R('company')],
             lastDate: normalizeDateTime(r[R('last_date')]), firstDate: firstDate[r[R('thread_id')]] || '' };
  });
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var csMails = displayRows_(SHEETS.MAILS, MAIL_HEADER.length).filter(function (r) {
    return !r[M('excluded')] && r[M('from_kind')] === SENDER_KIND.CS;
  }).map(function (r) { return { threadId: r[M('thread_id')], date: normalizeDateTime(r[M('date')]), excerpt: r[M('excerpt')] }; });
  return { threads: threads, csMails: csMails };
}

function buildOrdersCheckTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
    var mail = threadsAndCsMails();
    var threads = mail.threads, csMails = mail.csMails;
    var O = function (k) { return headerIndex(ORDER_HEADER, k); };
    var orders = (hasTab_(SHEETS.ORDERS) ? readTable_(SHEETS.ORDERS) : []).map(function (r) {
      return { row: r[O('row')], date: normalizeDateCell(r[O('order_date')], tz), key: String(r[O('company_key')] || ''),
               company: r[O('company')], start: normalizeDateCell(r[O('start')], tz), end: normalizeDateCell(r[O('end')], tz),
               autoRenew: r[O('auto_renew')] === true || String(r[O('auto_renew')]).toUpperCase() === 'TRUE' };
    });
    // 請求シートの行（契約中の印が外れた行も。会社名欄に書かれた期間を見るため）
    var B = function (k) { return headerIndex(BILLING_HEADER, k); };
    var billing = (hasTab_(SHEETS.BILLING) ? readTable_(SHEETS.BILLING) : []).map(function (r) {
      return { id: String(r[B('billing_id')] || ''), mark: String(r[B('active_mark')] || ''), key: String(r[B('company_key')] || ''),
               end: normalizeDateCell(r[B('end')], tz), raw: String(r[B('raw')] || '') };
    });
    var holidays = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
      .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
    var res = checkOrdersReflection({ threads: threads, csMails: csMails, orders: orders, billing: billing }, {
      cancelWords: rules['解約申請の件名'] || [], applyWords: rules['受注シートに載るはずの申込'] || [],
      applyDays: Number(settings['申込から受注シートに載るまでの営業日数'] || 2),
      today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), holidays: holidays
    });
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    // チャットの変更の連絡（設定_チャットのルーム）と、受注シート・請求シートのずれ
    res = res.concat(checkChatChanges(chatMsgsFromTab_(), orders, billing, {
      changeWords: rules['チャットの変更の言葉'] || [], companies: companyDictionary_(),
      since: normalizeDateCell(settings['チャットの依頼を拾い始める日'], tz), today: today,
      applyDays: Number(settings['申込から受注シートに載るまでの営業日数'] || 2), holidays: holidays
    }));
    res = res.concat(checkOrdersBilling(orders, billing, {
      today: today, gapDays: Number(settings['満了日のずれを挙げる日数'] || 7),
      waitDays: settingNumberOr_(settings['請求シートに載るのを待つ日数'], 7)
    }));
    replaceTextTab_(SHEETS.ORDERS_CHECK, ORDERS_CHECK_HEADER, res.map(function (x) {
      return [x.type, x.company, x.date, x.detail, x.threadId, x.orderRow, x.key];
    }));
    var count = {};
    res.forEach(function (x) { count[x.type] = (count[x.type] || 0) + 1; });
    var msg = '受注シートへの反映：' + (res.length ? Object.keys(count).map(function (k) { return k + ' ' + count[k] + '件'; }).join('、') : '漏れなし');
    log_('受注シートへの反映', res.length ? '確認' : 'OK', res.length, msg);
    return msg;
  });
}

/** 設定の数（空なら既定。0 も使える）。 */
function settingNumberOr_(v, dflt) {
  var n = Number(v);
  return v === '' || v === null || v === undefined || isNaN(n) ? dflt : n;
}

// ===== Gmail.js =====
/**
 * 手順5：cs-board@ の受信箱を読み、CSボードの「データ_メール」「データ_スレッド」に書き出す（§4.4・§17.1）。
 * cs-board@ は scoutable-sales@・scoutable-cs@ のメンバーなので、両方のコピーが届いている。
 *
 * - Gmail は読み取り専用の権限（gmail.readonly）で、Gmail API（拡張サービス）から読む。
 *   ラベル付け・既読化・送信はしない（できない権限にしてある）。
 * - 前回の続きから読む。1回の実行は MAIL_TIME_BUDGET_MS で区切り、残りは次の実行で読む。
 * - 同じメッセージは Gmail のメッセージIDで1回だけ取り込む。
 */

var MAIL_HEADER = [
  'メッセージID (message_id)', 'スレッドID (thread_id)', '日時 (date)', '送信元 (from_email)',
  '送信元の名前 (from_name)', '送信元の区分 (from_kind)', '宛先 (to_cc)', '外部のドメイン (external_domains)',
  '届いたグループ (groups)', '件名 (subject)', '除外の理由 (excluded)', '添付 (attachments)',
  '抜粋 (excerpt)', 'Message-ID (rfc_message_id)', '会社名の手がかり (company_hints)',
  '署名のあたり (signature)', '自分の書いた部分 (own_text)'
];

/** 自分の書いた部分（引用を除く）として残す文字数。長いメールの最後のお願い（「ご確認いただけますか」など）まで見るため。 */
var OWN_TEXT_LEN_ = 800;

var THREAD_HEADER = [
  'スレッドID (thread_id)', '件名 (subject)', '最初 (first_date)', '最後 (last_date)', '件数 (count)',
  '起点の区分 (starter_kind)', '起点 (starter)', '最後の区分 (last_kind)', '最後の送信者 (last)',
  '外部のドメイン (external_domains)', '外部が書いた (external_wrote)', '届いたグループ (groups)',
  '除外の理由 (excluded)', '最後の外部の日時 (last_external)', '最後のMAPの日時 (last_map)', '最新の抜粋 (excerpt)'
];

var MAIL_TIME_BUDGET_MS = 4 * 60 * 1000;
var MAIL_CURSOR_KEY_ = 'MAIL_CURSOR_MS';

/** 設定から、送信元の区分を決めるための材料を作る。 */
function mailContext_(settings) {
  var list = function (key) {
    return String(settings[key] || '').split(/[,、\s]+/).map(function (s) { return s.trim().toLowerCase(); })
      .filter(function (s) { return s; });
  };
  var members = {};
  readTable_(SHEETS.MEMBERS).forEach(function (r) {
    var email = String(r[0] || '').trim().toLowerCase();
    var active = r[3] === true || String(r[3]).toUpperCase() === 'TRUE';
    if (email && active) members[email] = String(r[2] || '').trim();
  });
  return {
    members: members,
    csGroups: list('CSのグループアドレス'),
    salesGroups: list('セールスのグループアドレス'),
    internalDomains: list('社内のドメイン')
  };
}

function exclusionRules_() {
  if (!hasTab_(SHEETS.EXCLUDE)) return [];
  return readTable_(SHEETS.EXCLUDE).map(function (r) {
    return { kind: String(r[0] || '').trim(), value: String(r[1] || ''), condition: String(r[2] || ''), note: String(r[3] || '') };
  });
}

/** Gmail API のヘッダー配列から1つ取り出す。 */
function header_(headers, name) {
  var n = name.toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i].name).toLowerCase() === n) return String(headers[i].value || '');
  }
  return '';
}

/**
 * 本文のデータをバイト列にする。Apps Script の Gmail 拡張サービスは、バイトの配列で返すことも、
 * base64url の文字列（末尾の = が省かれていることがある）で返すこともあるので、両方を受ける。
 */
function bodyBytes_(data) {
  if (!data) return null;
  if (typeof data !== 'string') return data; // すでにバイトの配列
  var t = data.replace(/\s+/g, '');
  while (t.length % 4) t += '=';
  try { return Utilities.base64DecodeWebSafe(t); } catch (e) { /* 標準の base64 のことがある */ }
  try { return Utilities.base64Decode(t.replace(/-/g, '+').replace(/_/g, '/')); } catch (e2) { return null; }
}

/** 本文の1パートを文字にする。ISO-2022-JP などは宣言された文字コードで読み直す。 */
function decodePart_(part) {
  var bytes = bodyBytes_(part.body && part.body.data);
  if (!bytes || !bytes.length) return '';
  var s = Utilities.newBlob(bytes).getDataAsString('UTF-8');
  if (/\u001b[$(]|�/.test(s)) {
    var ct = header_(part.headers || [], 'Content-Type');
    var cs = (ct.match(/charset="?([^";\s]+)"?/i) || [])[1] || (/\u001b[$(]/.test(s) ? 'ISO-2022-JP' : 'Shift_JIS');
    try { s = Utilities.newBlob(bytes).getDataAsString(cs); } catch (e) { /* 読めなければ UTF-8 のまま */ }
  }
  return s;
}

/** text/plain を優先し、なければ text/html を文字にする。添付の有無も返す。 */
function bodyOf_(payload) {
  var plain = '', html = '', attachments = 0;
  (function walk(p) {
    if (!p) return;
    if (p.filename) { attachments++; return; }
    var type = String(p.mimeType || '').toLowerCase();
    if (type === 'text/plain' && !plain) plain = decodePart_(p);
    else if (type === 'text/html' && !html) html = decodePart_(p);
    (p.parts || []).forEach(walk);
  })(payload);
  return { text: plain || htmlToText(html), attachments: attachments };
}

/** どのグループ宛てに届いたか（To・Cc・List-Id から）。 */
function groupsOf_(headers, ctx) {
  var hay = [header_(headers, 'To'), header_(headers, 'Cc'), header_(headers, 'List-Id'),
             header_(headers, 'X-Original-To')].join(' ').toLowerCase();
  var out = [];
  ctx.csGroups.concat(ctx.salesGroups).forEach(function (g) {
    var p = g.split('@');
    if (hay.indexOf(g) >= 0 || hay.indexOf(p[0] + '.' + p[1]) >= 0) out.push(g);
  });
  return out;
}

/** Gmail API のメッセージ1件を、データ_メールの1行にする。 */
function mailRow_(msg, ctx, rules, excerptLen, tz) {
  var headers = (msg.payload && msg.payload.headers) || [];
  var from = resolveSender(parseAddressList(header_(headers, 'From'))[0] || { email: '', name: '', domain: '' },
    header_(headers, 'X-Original-Sender'), header_(headers, 'Reply-To'), ctx);
  var rcpt = parseAddressList(header_(headers, 'To')).concat(parseAddressList(header_(headers, 'Cc')));
  var subject = cleanText(header_(headers, 'Subject'));
  var kind = senderKind(from.email, ctx);
  var groups = groupsOf_(headers, ctx);
  // cs-board@ 自身に届いた通知（Google のセキュリティ通知・共有の通知など）は CS の対象外
  var excluded = groups.length ? exclusionReason({ from: from.email, subject: subject }, rules) : 'グループ宛てではない';
  var external = {};
  [from].concat(rcpt).forEach(function (a) {
    if (a.domain && senderKind(a.email, ctx) === SENDER_KIND.EXTERNAL) external[a.domain] = true;
  });
  var body = excluded ? { text: '', attachments: 0 } : bodyOf_(msg.payload);
  var date = Utilities.formatDate(new Date(Number(msg.internalDate)), tz, 'yyyy-MM-dd HH:mm');
  // 自動の通知（フォームの通知など）に署名はないので、罫線の下も本文として残す
  var auto = kind === SENDER_KIND.AUTO;
  return [
    msg.id, msg.threadId, date, from.email, from.name, kind,
    // 宛先の列は、どこからも読んでいないので書かない（タブを軽くするため。列は残す。外部のドメインと届いたグループは次の列にある）
    '', Object.keys(external).join('、'),
    groups.join('、'), subject, excluded, body.attachments || '',
    excluded ? '' : makeExcerpt(body.text, excerptLen, auto), header_(headers, 'Message-ID'),
    // 署名・フォームの「会社名」欄などから拾った会社名（自分の書いた部分が先、引用・転送の部分が後。抜粋は署名を落とすので別に残す）
    excluded ? '' : bodyCompanyHints(body.text, 8).join('、'),
    // こちらから送ったメールだけ、署名のあたりを残す（グループのアドレスから送った CS の名前を読むため）
    (!excluded && (kind === SENDER_KIND.CS || kind === SENDER_KIND.SALES)) ? signatureText(body.text, 160) : '',
    excluded ? '' : makeExcerpt(body.text, OWN_TEXT_LEN_, auto)
  ];
}

/** CSボードのタブを丸ごと書き直す。値は文字として書く（日時を日付型にさせない）。 */
function replaceTextTab_(sheetName, header, rows) {
  var ss = board_();
  var sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
  // 前回と同じ中身なら書かない（新しいメールがない回のやることの更新など）
  var digest = tabDigest(header, rows);
  if (sameAsLastWrite(sh, sheetName, digest, rows.length)) return;
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setNumberFormat('@').setValues(safeRows_(rows));
  sh.setFrozenRows(1);
  rememberWrite(sheetName, digest);
  touchBoard_(sheetName);
}

/** CSボードのタブの末尾に行を足す（タブがなければ見出しつきで作る）。 */
function appendDataRows_(sheetName, header, rows) {
  var ss = board_();
  var sh = ss.getSheetByName(sheetName);
  if (!sh) {
    sh = ss.insertSheet(sheetName);
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // 列を足したときは、見出しを書き直す（前からある行の新しい列は空のまま）
  if (sh.getLastColumn() < header.length || String(sh.getRange(1, header.length).getValue()) !== header[header.length - 1]) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  }
  if (!rows.length) return;
  // タブの下に空きがなければ、先に行を足す（使っていない行を消して軽くしてあるため）
  ensureGrid_(sh, sh.getLastRow() + rows.length, header.length);
  // 日時が勝手に日付型にならないよう、書式を文字にしてから書く
  var range = sh.getRange(sh.getLastRow() + 1, 1, rows.length, header.length);
  range.setNumberFormat('@').setValues(safeRows_(rows));
  touchBoard_(sheetName);
}

/**
 * メールを取り込む。5分おきの定期実行でも軽いように、次のことをしている。
 * - 新しいメールがなければ、シートを読まずにすぐ終える。
 * - 重複の確認は、直近に取り込んだIDの控え（スクリプトのプロパティ）だけで行い、データ_メールを読み直さない。
 * - スレッドは、これまでのスレッド（データ_スレッド）に新しいメッセージだけを足して書き直す。
 */
function importMail() {
  requireBoardOwner('メールの取り込み');
  return withLock_(function () {
    var started = Date.now();
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var props = PropertiesService.getScriptProperties();
    var cursor = Number(props.getProperty(MAIL_CURSOR_KEY_) || 0);
    if (!cursor) {
      var startDay = requireDateSetting_(settings, 'メールの取り込み開始日', tz);
      cursor = Utilities.parseDate(startDay, tz, 'yyyy-MM-dd').getTime();
    }
    // 前の回でスレッドの更新に失敗していたら、データ_メールの全件から作り直す
    if (props.getProperty(MAIL_THREADS_DIRTY_KEY_)) {
      rebuildAllThreads_();
      props.deleteProperty(MAIL_THREADS_DIRTY_KEY_);
    }
    var recent = recentMailIds_(props);

    // 前回の続き（1時間さかのぼって読み、重複は ID で落とす）
    var q = 'after:' + Math.floor((cursor - MAIL_OVERLAP_MS_) / 1000) + ' -in:chats';
    var ids = [], token = null;
    do {
      var res = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: token });
      (res.messages || []).forEach(function (m) { if (!recent[m.id]) ids.push(m.id); });
      token = res.nextPageToken;
    } while (token);
    if (!ids.length) return '新しいメールはありません';
    ids.reverse(); // 一覧は新しい順なので、古い順に読む

    var excerptLen = Number(settings['メールの抜粋の文字数'] || 200);
    var ctx = mailContext_(settings);
    var rules = exclusionRules_();
    var rows = [], lastMs = cursor, done = true, failed = 0, throttled = false;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - started > MAIL_TIME_BUDGET_MS) { done = false; break; }
      var msg = getMessageWithRetry_(ids[i]);
      // 上限に当たって待っても読めなければ、ここまでの分を残して、続きは次の回に読む
      if (!msg) { done = false; throttled = true; break; }
      recent[msg.id] = Number(msg.internalDate);
      if ((msg.labelIds || []).indexOf('DRAFT') >= 0) continue;
      var row;
      try {
        row = mailRow_(msg, ctx, rules, excerptLen, tz);
      } catch (e) {
        // 1通が読めなくても止めない。本文なしで残し、理由を抜粋の欄に書く
        failed++;
        row = mailRow_({ id: msg.id, threadId: msg.threadId, internalDate: msg.internalDate,
                         payload: { headers: (msg.payload && msg.payload.headers) || [] } }, ctx, rules, excerptLen, tz);
        row[12] = '（本文を読めませんでした：' + (e && e.message || e) + '）';
      }
      rows.push(row);
      lastMs = Math.max(lastMs, Number(msg.internalDate));
    }
    appendDataRows_(SHEETS.MAILS, MAIL_HEADER, rows);
    // スレッドの更新が失敗しても、取り込んだメールは二重に取り込まない。
    // その代わり「作り直しが要る」印を残し、次の回でデータ_メールの全件から作り直す。
    var threads = { total: 0, external: 0 }, threadError = '';
    if (rows.length) {
      try { threads = updateThreads_(rows); }
      catch (e) { threadError = String(e && e.message || e); props.setProperty(MAIL_THREADS_DIRTY_KEY_, '1'); }
    }
    props.setProperty(MAIL_CURSOR_KEY_, String(lastMs));
    saveRecentMailIds_(props, recent, lastMs);
    if (threadError) {
      log_('メールの取り込み', '失敗', rows.length, 'メールは取り込んだが、スレッドの更新に失敗（次の回で作り直す）：' + threadError);
    }
    var excluded = rows.filter(function (r) { return r[10]; }).length;
    var external = rows.filter(function (r) { return !r[10] && r[5] === SENDER_KIND.EXTERNAL; }).length;
    var secs = Math.round((Date.now() - started) / 1000);
    var msg2 = 'メール ' + rows.length + '件を取り込み（外部から ' + external + '件、除外 ' + excluded + '件。' +
      'スレッド ' + threads.total + '件、うち外部が書いた ' + threads.external + '件。' + secs + '秒）' +
      (failed ? '。本文を読めなかった ' + failed + '件' : '') +
      (done ? '' : '。' + (throttled ? 'Gmail の1分あたりの上限に当たったので' : '時間の都合で') + '残り ' + (ids.length - i) +
        '件は次の実行（5分おきの自動の取り込み）で読む');
    log_('メールの取り込み', done ? 'OK' : '続きあり', rows.length, msg2);
    return msg2;
  }, 'mail');
}

var MAIL_OVERLAP_MS_ = 3600 * 1000;

/** Gmail の上限（1分あたり・1秒あたり）に当たったときのエラーか。 */
function isGmailRateLimit_(e) {
  return /Quota exceeded|Rate Limit|rateLimitExceeded|userRateLimitExceeded|Too many concurrent|429/i.test(String(e && e.message || e));
}

/**
 * メッセージを1通読む。上限に当たったら少し待って読み直す（2・4・8・16秒）。
 * それでも読めなければ null（呼ぶ側は、そこまでの分を残して続きを次の回に回す）。上限以外のエラーはそのまま投げる。
 */
function getMessageWithRetry_(id) {
  var waits = [2000, 4000, 8000, 16000];
  for (var k = 0; ; k++) {
    try {
      return Gmail.Users.Messages.get('me', id, { format: 'full' });
    } catch (e) {
      if (!isGmailRateLimit_(e) || k >= waits.length) {
        if (isGmailRateLimit_(e)) return null;
        throw e;
      }
      Utilities.sleep(waits[k]);
    }
  }
}
var MAIL_THREADS_DIRTY_KEY_ = 'MAIL_THREADS_DIRTY';
var MAIL_RECENT_KEY_ = 'MAIL_RECENT_IDS';

/**
 * 直近に取り込んだメッセージIDの控え（{id: 受信時刻}）。
 * 控えがないとき（初回・取り込み直しのあと）は、データ_メールの ID の列だけを読む。
 */
function recentMailIds_(props) {
  var raw = props.getProperty(MAIL_RECENT_KEY_);
  if (raw) { try { return JSON.parse(raw); } catch (e) { /* 壊れていたら読み直す */ } }
  var out = {};
  var sh = board_().getSheetByName(SHEETS.MAILS);
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { if (r[0]) out[String(r[0])] = 1; });
  }
  return out;
}

/** 控えは、重ねて読む時間（1時間）より古いものを捨てて小さく保つ。 */
function saveRecentMailIds_(props, recent, lastMs) {
  var keep = {};
  Object.keys(recent).forEach(function (id) {
    if (Number(recent[id]) >= lastMs - 2 * MAIL_OVERLAP_MS_) keep[id] = recent[id];
  });
  props.setProperty(MAIL_RECENT_KEY_, JSON.stringify(keep));
}

/** データ_メールの1行を、buildThreads に渡す形にする。 */
function mailRowToMsg_(r) {
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  return {
    threadId: String(r[M('thread_id')]), date: normalizeDateTime(r[M('date')]), fromEmail: r[M('from_email')],
    fromKind: r[M('from_kind')], subject: r[M('subject')], groups: r[M('groups')], excluded: r[M('excluded')],
    excerpt: r[M('excerpt')], externalDomains: r[M('external_domains')]
  };
}

/** スレッドを書き出す。 */
function writeThreads_(threads) {
  var rows = threads.map(function (t) {
    return [t.threadId, t.subject, t.firstDate, t.lastDate, t.count, t.starterKind, t.starter, t.lastKind, t.last,
      t.externalDomains, t.externalWrote, t.groups, t.excludeReason, t.lastExternalDate, t.lastMapDate, t.lastExcerpt];
  });
  // 日時を文字のまま保つ（日付型にされると、次に読み戻したときに比べられなくなる）
  replaceTextTab_(SHEETS.THREADS, THREAD_HEADER, rows);
  return { total: rows.length, external: threads.filter(function (t) { return t.externalWrote; }).length };
}

/** データ_メールの全件から、データ_スレッドを作り直す（更新に失敗したあとの立て直し用）。 */
function rebuildAllThreads_() {
  var sh = board_().getSheetByName(SHEETS.MAILS);
  var rows = (sh && sh.getLastRow() > 1) ? displayBlock_(sh, 2, sh.getLastRow() - 1, MAIL_HEADER.length) : [];
  return writeThreads_(buildThreads(rows.filter(function (r) { return r[0]; }).map(mailRowToMsg_)));
}

/** データ_スレッドに、新しく取り込んだメッセージだけを足して書き直す。 */
function updateThreads_(newRows) {
  var T = function (k) { return headerIndex(THREAD_HEADER, k); };
  var msgs = newRows.map(mailRowToMsg_);
  var sh = board_().getSheetByName(SHEETS.THREADS);
  var priorRows = (sh && sh.getLastRow() > 1) ? displayBlock_(sh, 2, sh.getLastRow() - 1, THREAD_HEADER.length) : [];
  // 保管したスレッドの続きが来たら、保管から戻す（最初からのやり取りとして振り分けるため）
  var known = {};
  priorRows.forEach(function (r) { known[r[T('thread_id')]] = true; });
  var unknown = {};
  msgs.forEach(function (m) { if (!known[m.threadId]) unknown[m.threadId] = true; });
  priorRows = priorRows.concat(restoreArchivedThreads(Object.keys(unknown)));
  var prior = [];
  if (priorRows.length) {
    prior = priorRows.map(function (r) {
      return {
        threadId: r[T('thread_id')], subject: r[T('subject')], firstDate: r[T('first_date')], lastDate: r[T('last_date')],
        count: r[T('count')], starterKind: r[T('starter_kind')], starter: r[T('starter')], lastKind: r[T('last_kind')],
        last: r[T('last')], externalDomains: r[T('external_domains')], externalWrote: r[T('external_wrote')],
        groups: r[T('groups')], excludeReason: r[T('excluded')], lastExternalDate: r[T('last_external')],
        lastMapDate: r[T('last_map')], lastExcerpt: r[T('excerpt')]
      };
    });
  }
  return writeThreads_(buildThreads(msgs, prior));
}

/**
 * データ_メール・データ_スレッドを空にし、設定の「メールの取り込み開始日」から取り込み直す。
 * ルールを変えたあとに、過去の分にも当て直したいとき用。消すのは CSボード自身のタブだけ。
 */
function reimportMail() {
  requireBoardOwner('メールの取り込み直し');
  // 先に Gmail を読めるか確かめる。読めないまま今のタブを消すと、取り込んだメールがなくなってしまう
  Gmail.Users.Messages.list('me', { maxResults: 1 });
  withLock_(function () {
    PropertiesService.getScriptProperties().deleteProperty(MAIL_CURSOR_KEY_);
    PropertiesService.getScriptProperties().deleteProperty(MAIL_RECENT_KEY_);
    PropertiesService.getScriptProperties().deleteProperty(MAIL_THREADS_DIRTY_KEY_);
    [SHEETS.MAILS, SHEETS.THREADS].forEach(function (name) {
      var sh = board_().getSheetByName(name);
      if (sh) board_().deleteSheet(sh);
    });
  }, 'mail');
  return importMail();
}

// ===== HandTodo.js =====
/**
 * 手順11：やることを手で足す（要件定義 §23.2・§24.2）。
 * Slack・LINE WORKS・電話など、メールにも Google Chat にも残らない依頼を、画面から足す。
 * 足したものは「入力_手で追加」（CSボード自身のタブ）に残り、ほかのやることと同じように一覧に出る：
 *   足した直後は未着手。期限は足すときに決める（決めなければその日）。担当も足すときに決める。
 *   状態は人が画面で変える（自動では完了にならない）。「先方待ち」にしたものは、ほかと同じ営業日数で追いかけに戻る。
 * どこで受けたか（経路）は設定_全般「手で追加の経路」から選ぶ。経路ごとの件数は、あとで読み込みを足すかの判断に使う。
 */

/** やることのスレッドID の頭（メールのスレッド・チャットの依頼と見分ける）。 */
var HAND_TODO_PREFIX = 'hand:';

var HAND_HEADER = [
  '日時 (at)', '番号 (id)', '行き先 (route)', '経路 (channel)', '会社 (company)', '要点 (text)',
  'リンク (link)', '担当 (owner)', '期限 (due)', 'だれ (by)'
];

/** 要点・リンクの長さの上限（貼り付けの間違いで、タブに大きな文を入れないため）。 */
var HAND_TEXT_MAX_ = 1000;
var HAND_LINK_MAX_ = 500;

/** 手で足せる立場（§24.2）。見るだけの人は足せない。 */
function canAddTodo(role) {
  return role === '管理者' || role === 'CS' || role === 'セールス';
}

/** 設定_全般「手で追加の経路」（「Slack、LINE WORKS、電話」のように書く）。空なら、画面に足すボタンを出さない。 */
function handChannels(settings) {
  return String((settings || {})['手で追加の経路'] || '').split(/[、,]/)
    .map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

/**
 * 画面から届いた入力を確かめて、そろえる（純粋関数）。
 * 要点にパスワードなどが貼られていたら伏せる。リンクが空で、要点に URL が貼ってあれば、それをリンクにする。
 * @param {Object} input {text, channel, route, company, owner, due, link}
 * @param {{channels:string[], owners:string[], today:string}} ctx 選べる経路、選べる担当（名前）、今日
 * @return {{ok:boolean, message:string, value:?Object}} value は {text, channel, route, company, owner, due, link}
 */
function checkHandTodo(input, ctx) {
  input = input || {};
  var str = function (v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim(); };
  var no = function (message) { return { ok: false, message: message, value: null }; };
  var text = maskSecrets(str(input.text)), channel = str(input.channel), route = str(input.route),
    company = cleanText(input.company), owner = str(input.owner), due = str(input.due), link = str(input.link);
  if (!text) return no('頼まれたこと（要点）を入れてください');
  if (text.length > HAND_TEXT_MAX_) return no('要点が長すぎます（' + HAND_TEXT_MAX_ + '文字まで）');
  if ((ctx.channels || []).indexOf(channel) < 0) return no('どこで受けたかを選んでください');
  if (route !== ROUTE.CS && route !== ROUTE.SALES) return no('行き先は CS かセールスにしてください');
  if (company.length > 100) return no('会社名が長すぎます');
  if (owner && (ctx.owners || []).indexOf(owner) < 0) return no('設定_メンバーにいない人です：' + owner);
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || normalizeDateCell(due) !== due)) return no('期限を日付として読めません：' + due);
  if (due && due < ctx.today) return no('期限は今日より前にはできません');
  if (link) {
    if (!/^https?:\/\/[^\s<>"']+$/.test(link)) return no('リンクは https:// で始まる URL を入れてください');
    if (link.length > HAND_LINK_MAX_) return no('リンクが長すぎます');
  } else {
    var m = text.match(/https?:\/\/[^\s<>"'）)」]+/);
    if (m && m[0].length <= HAND_LINK_MAX_) link = m[0];
  }
  return { ok: true, message: '', value: { text: text, channel: channel, route: route, company: company, owner: owner,
                                          due: due || ctx.today, link: link } };
}

/**
 * 入力_手で追加の行を、やることにする（純粋関数。buildTodos の手で追加版）。
 * 自動で決まる状態は「未着手」だけ。あとは人が決めた状態（入力_状態）を当てる。
 * 完了にしてから keepDays 日を過ぎたものは出さない（入力_手で追加には残る）。
 * @param {Array<Array>} rows 入力_手で追加の行（見出しなし）
 * @param {Object<string,Object>} prev 前回のやること（スレッドID → {state}）
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {{followDays:number, holidays:string[], today:string, keepDays:number=}} ctx
 * @return {{todos:Array<Object>, changes:Array<Object>}}
 */
function buildHandTodos(rows, prev, manual, ctx) {
  var H = function (k) { return headerIndex(HAND_HEADER, k); };
  var todos = [], changes = [];
  var keepFrom = ctx.keepDays > 0 ? addDays_(ctx.today, -ctx.keepDays) : '';
  (rows || []).forEach(function (r) {
    var id = String(r[H('id')] || '').trim();
    if (!id) return;
    var threadId = HAND_TODO_PREFIX + id, at = normalizeDateTime(r[H('at')]);
    var text = String(r[H('text')] || ''), channel = String(r[H('channel')] || '').trim();
    var by = String(r[H('by')] || '').trim() || 'だれか';
    var owner = String(r[H('owner')] || '').trim();
    var rule = { state: TODO_STATE.NEW, owner: owner, since: at, followOn: '',
                 reason: by + ' が手で追加（' + (channel || '経路なし') + '。' + at + '）' };
    var m = (manual || {})[threadId];
    var eff = effectiveState(rule, m, at, ctx);
    if (eff.state === TODO_STATE.DONE && keepFrom && m && String(m.at).slice(0, 10) < keepFrom) return;
    var firstLine = cleanText(text.split(/\n/).filter(function (s) { return s.trim(); })[0] || '');
    var company = String(r[H('company')] || '').trim(), subject = '［' + (channel || '手で追加') + '］' + firstLine.slice(0, 60);
    var due = normalizeDateCell(r[H('due')]) || at.slice(0, 10);
    todos.push({
      threadId: threadId, route: String(r[H('route')] || '').trim() || ROUTE.CS, state: eff.state, owner: owner, company: company,
      subject: subject, since: eff.since, followOn: eff.followOn || '', reason: eff.reason, lastDate: at,
      excerpt: cleanText(text).slice(0, 200), manual: !!eff.manual, due: due
    });
    var before = (prev || {})[threadId] ? prev[threadId].state : '';
    if (!eff.manual && before !== eff.state) {
      changes.push({ threadId: threadId, company: company, subject: subject, before: before, after: eff.state, reason: eff.reason });
    }
  });
  return { todos: todos, changes: changes };
}

/**
 * 経路ごとの件数（これまでに足した数。純粋関数）。
 * @param {Array<Array>} rows 入力_手で追加の行
 * @return {string} 「Slack 3、電話 1」の形（多い順）。なければ ''
 */
function handChannelCounts(rows) {
  var H = headerIndex(HAND_HEADER, 'channel'), n = {};
  (rows || []).forEach(function (r) { var c = String(r[H] || '').trim() || '経路なし'; n[c] = (n[c] || 0) + 1; });
  return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || a.localeCompare(b); })
    .map(function (c) { return c + ' ' + n[c]; }).join('、');
}

/**
 * 画面からやることを足す。入力_手で追加に1行、データ_やることに1行足す（作り直しを待たずに、すぐ一覧に出すため）。
 * どちらも CSボード自身のタブ。やることの作り直しと重ならないよう、ロックを取る。
 * @param {Object} input {text, channel, route, company, owner, due, link}
 */
function addTodoFromWeb(input) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (!canAddTodo(me.role)) return { ok: false, message: 'やることを足す権限がありません' };
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var owners = webMembers_().filter(function (m) {
    return canAddTodo(m.role) && m.name && (!m.until || today <= m.until);
  }).map(function (m) { return m.name; });
  var checked = checkHandTodo(input, { channels: handChannels(settings), owners: owners, today: today });
  if (!checked.ok) return { ok: false, message: checked.message };
  var v = checked.value;

  var at = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');
  // 番号：足した時刻（秒まで）と、同じ秒に足しても重ならないための4文字
  var id = Utilities.formatDate(now, tz, 'yyyyMMddHHmmss') + '-' + Math.random().toString(36).slice(2, 6);
  var row = [at, id, v.route, v.channel, v.company, v.text, v.link, v.owner, v.due, me.name || me.email];
  var todo = buildHandTodos([row], {}, {}, {
    followDays: Number(settings['追いかけまでの営業日数'] || 2), holidays: boardHolidays_(settings, tz), today: today
  }).todos[0];
  withLock_(function () {
    appendOneRow(SHEETS.HAND_TODOS, HAND_HEADER, row);
    appendOneRow(SHEETS.TODOS, TODO_HEADER, todoRow(todo).map(String));
  });
  return { ok: true, message: 'やることに足しました', threadId: todo.threadId };
}

/** 手で足したやることの詳細（足した内容・リンク・人が変えた記録）。 */
function handTodoDetail_(threadId, me) {
  var H = function (k) { return headerIndex(HAND_HEADER, k); };
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var id = String(threadId).slice(HAND_TODO_PREFIX.length);
  var src = (rowsWhere_(SHEETS.HAND_TODOS, HAND_HEADER.length, H('id'), id)[0] || {}).values;
  if (!src) return { ok: false, message: 'このやることは見つかりませんでした。画面を読み直してください' };
  var todo = (rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0] || {}).values;
  // 状態は、やることのタブに、作り直したあとに画面で押した分を重ねたもの（一覧と同じ）
  var eff = todo ? todoStateNow_(threadId, todo) : null;
  var at = normalizeDateTime(src[H('at')]), route = src[H('route')] || ROUTE.CS, channel = src[H('channel')], by = src[H('by')];
  var link = /^https?:\/\//.test(String(src[H('link')] || '')) ? src[H('link')] : '';
  var history = rowsWhere_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length, 1, threadId).map(function (h) {
    var x = h.values; return { at: normalizeDateTime(x[0]), field: '状態', value: x[2], by: x[3] };
  }).sort(function (a, b) { return b.at.localeCompare(a.at); });
  return {
    ok: true, hand: true, threadId: threadId,
    subject: todo ? todo[T('subject')] : '［' + channel + '］' + cleanText(src[H('text')]).slice(0, 60),
    route: route, routeReason: by + ' さんが足すときに決めた',
    company: src[H('company')], companyBy: src[H('company')] ? '足すときの入力' : '', agency: '',
    owner: src[H('owner')], ownerBy: src[H('owner')] ? '足すときの入力' : '', fixed: '',
    state: eff ? eff.state : '', stateReason: eff ? eff.reason : '完了にしてから日がたったので、一覧から外れています',
    followOn: eff ? eff.followOn : '', due: normalizeDateCell(src[H('due')]) || '',
    domains: [], gmail: '', chatLink: '', link: link,
    mails: [{ date: at, fromName: by, fromEmail: '', fromKind: channel || '手で追加', subject: '', excerpt: src[H('text')], attachments: '' }],
    history: history.slice(0, 20),
    canOperate: !!eff && canOperate(me.role, route), canFix: false
  };
}

// ===== MailParse.js =====
/**
 * メールの読み替え（純粋関数）。要件定義 §4.4・§17.1・§18.1。
 * Gmail から取ったヘッダーと本文を、CSボードで扱う形（送信元の区分・除外の理由・最新部分の抜粋）にする。
 * 振り分け（CS／セールス／要確認）は手順6、状態の自動更新は手順7で足す。
 */

var SENDER_KIND = {
  CS: 'CS',
  SALES: 'セールス',
  INTERNAL: '社内',
  EXTERNAL: '外部',
  AUTO: '自動'
};

/**
 * 「名前 <a@b.jp>, c@d.jp」を [{name, email, domain}] にする。
 * かっこの中のカンマ（"山田, 太郎" <x@y>）では区切らない。
 */
function parseAddressList(s) {
  var t = String(s == null ? '' : s);
  var parts = [], cur = '', quote = false, angle = 0;
  for (var i = 0; i < t.length; i++) {
    var ch = t.charAt(i);
    if (ch === '"') quote = !quote;
    if (ch === '<') angle++;
    if (ch === '>') angle = Math.max(0, angle - 1);
    if (ch === ',' && !quote && !angle) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts.map(function (p) {
    p = p.trim();
    if (!p) return null;
    var m = p.match(/^(.*)<([^<>]+)>\s*$/);
    var email = (m ? m[2] : p).trim().toLowerCase();
    if (email.indexOf('@') < 0) return null;
    var name = m ? m[1].trim().replace(/^"(.*)"$/, '$1').trim() : '';
    return { name: name, email: email, domain: email.split('@')[1] };
  }).filter(function (x) { return x; });
}

/**
 * 本当の送信元を決める。Google グループ経由のメールは、送信元が「'山田' via グループ名 <group@…>」に
 * 書き換えられるので、X-Original-Sender（なければ Reply-To）を使う。
 * @param {{name,email,domain}} from From ヘッダーを分解したもの
 * @param {string} originalSender X-Original-Sender ヘッダー
 * @param {string} replyTo Reply-To ヘッダー
 * @param {{csGroups:string[], salesGroups:string[]}} ctx
 */
function resolveSender(from, originalSender, replyTo, ctx) {
  var groups = ctx.csGroups.concat(ctx.salesGroups);
  if (!from || groups.indexOf(from.email) < 0) return from;
  var orig = parseAddressList(originalSender)[0];
  if (orig && orig.email !== from.email) {
    return { name: from.name.replace(/^'?(.*?)'?\s+via\s+.*$/i, '$1'), email: orig.email, domain: orig.domain };
  }
  if (/\svia\s/i.test(from.name)) {
    var rt = parseAddressList(replyTo).filter(function (a) { return groups.indexOf(a.email) < 0; })[0];
    if (rt) return { name: from.name.replace(/^'?(.*?)'?\s+via\s+.*$/i, '$1'), email: rt.email, domain: rt.domain };
  }
  return from;
}

/**
 * 送信元の区分を決める。
 * @param {string} email
 * @param {{members:Object<string,string>, csGroups:string[], salesGroups:string[], internalDomains:string[]}} ctx
 *   members はメールアドレス → 立場（CS／セールス／管理者／見るだけ）
 */
function senderKind(email, ctx) {
  var e = String(email || '').toLowerCase();
  var domain = e.split('@')[1] || '';
  if (ctx.csGroups.indexOf(e) >= 0) return SENDER_KIND.CS;
  if (ctx.salesGroups.indexOf(e) >= 0) return SENDER_KIND.SALES;
  var role = ctx.members[e];
  if (role === 'CS') return SENDER_KIND.CS;
  if (role === 'セールス') return SENDER_KIND.SALES;
  if (ctx.internalDomains.indexOf(domain) >= 0) return SENDER_KIND.INTERNAL;
  var local = e.split('@')[0];
  if (/(^|[-_.+])(no-?reply|do-?not-?reply|noreply)([-_.+]|$)/i.test(local) ||
      /^(mailer-daemon|postmaster|bounce[s]?|notifications?)$/i.test(local)) {
    return SENDER_KIND.AUTO;
  }
  return SENDER_KIND.EXTERNAL;
}

/**
 * 設定_除外のルールに当てる。当たれば理由、当たらなければ ''。
 * rules は [{kind:'送信元'|'件名', value, condition, note}]。
 * 送信元はアドレスの完全一致か、ドメイン（サブドメインを含む）の一致。件名は含むかどうか。
 * 追加の条件は「件名に「○○」」の形だけ読む。
 */
function exclusionReason(msg, rules) {
  var from = String(msg.from || '').toLowerCase();
  var domain = from.split('@')[1] || '';
  var subject = cleanText(msg.subject);
  // 一斉送信への返信（Re:・Fwd:）はお客様の依頼のことがあるので、件名のルールは当てない
  var isReply = /^(re|fw|fwd|返信|転送)\s*[:：]/i.test(subject);
  for (var i = 0; i < rules.length; i++) {
    var r = rules[i];
    var v = cleanText(r.value).toLowerCase();
    if (!v) continue;
    var hit = false;
    if (r.kind === '送信元') {
      hit = v.indexOf('@') >= 0 ? from === v : (domain === v || domain.slice(-(v.length + 1)) === '.' + v);
    } else if (r.kind === '件名' && !isReply) {
      hit = subject.toLowerCase().indexOf(v) >= 0;
    }
    if (!hit) continue;
    var cond = cleanText(r.condition).match(/^件名に「(.+)」$/);
    if (cond && subject.indexOf(cond[1]) < 0) continue;
    return cleanText(r.note) || (r.kind + '：' + r.value);
  }
  return '';
}

/** HTML をざっと文字にする（本文が HTML しかないとき用）。 */
function htmlToText(html) {
  return String(html || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/** 引用（過去のやり取り）が始まる行の目印。 */
var QUOTE_START_RES_ = [
  /^>/,
  /^\d{4}年\d{1,2}月\d{1,2}日\s*[(（].[)）]\s*\d{1,2}:\d{2}/,   // 2026年11月27日(金) 17:29 名前 <a@b>:
  /<[^<>\s]+@[^<>\s]+>\s*[》)）]?\s*[:：]\s*$/,               // 《"名前" <a@b>》： ／ 名前 <a@b>:
  /^On .+wrote:\s*$/i,
  /^\d{4}年\d{1,2}月\d{1,2}日.*(書きました|wrote)\s*[:：]?\s*$/,
  /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}.*(のメッセージ|書きました|wrote)\s*[:：]?\s*$/,
  /^-{2,}\s*Original Message\s*-{2,}/i,
  /^-{2,}\s*元のメッセージ\s*-{2,}/,
  /^-{2,}\s*Forwarded message\s*-{2,}/i,
  /^(From|差出人|送信者)\s*[:：]\s*.+/i,
  /^_{10,}\s*$/
];

/** 署名の区切り（「-- 」はいつでも署名の始まり）。 */
var SIGNATURE_DELIM_RE_ = /^--\s*$/;
/** 罫線。署名の前に引くことが多いが、本文の途中で囲みに使うこともある。 */
var RULE_LINE_RE_ = /^[-－━─=＝_＿*＊~〜]{6,}\s*$/;
/** 罫線のすぐ後にこれがあれば署名とみなす。 */
var SIGNATURE_HINT_RE_ = /(株式会社|有限会社|合同会社|法人|TEL|Tel|電話|E-?mail|Mail\s*[:：]|〒|https?:\/\/|カスタマーサクセス)/;

/**
 * 本文から最新の部分だけを取り出す（引用と署名を落とす）。
 * 「〇〇様」で始まる宛名の行は残す（誰宛てかの手がかりになるため）。
 */
function latestText(body) {
  var lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/\s+$/, '');
    var t = line.trim();
    if (QUOTE_START_RES_.some(function (re) { return re.test(t); })) break;
    // 署名の区切りは、本文が少しでもあってから（先頭の罫線は飾りのことがある）
    if (out.join('').trim()) {
      if (SIGNATURE_DELIM_RE_.test(t)) break;
      if (RULE_LINE_RE_.test(t) && looksLikeSignature_(lines, i)) break;
    }
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * i 行目の罫線から下が署名らしいか。次の6行に会社名・電話・メールなどがあるか、
 * それが最後の罫線で、引用の始まりまでが8行以内（本文の終わり近く）なら署名とみなす。
 * 本文の途中で「-----」で囲んだ説明（送信元・件名など）は署名にしない。
 */
function looksLikeSignature_(lines, i) {
  var rest = [];
  for (var j = i + 1; j < lines.length; j++) {
    var t = lines[j].trim();
    if (QUOTE_START_RES_.some(function (re) { return re.test(t); })) break;
    rest.push(t);
  }
  if (rest.slice(0, 6).some(function (t) { return SIGNATURE_HINT_RE_.test(t); })) return true;
  // 下にまだ罫線があるなら、これは本文の途中の囲み。最後の罫線で、その下が短いときだけ署名とみなす
  if (rest.some(function (t) { return RULE_LINE_RE_.test(t); })) return false;
  return rest.filter(function (t) { return t; }).length <= 8;
}

/**
 * 日時の文字を 'yyyy-MM-dd HH:mm' にそろえる。シートが日付型にして
 * 「2026/11/28 16:13:00」のように返したものも、文字どうしで比べられる形に戻す。読めなければそのまま。
 */
function normalizeDateTime(s) {
  var m = String(s == null ? '' : s).trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (!m) return String(s == null ? '' : s).trim();
  var p2 = function (n) { return ('0' + n).slice(-2); };
  return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) + ' ' + p2(m[4] || 0) + ':' + p2(m[5] || 0);
}

/**
 * パスワードなどの秘密の値を伏せる。アカウント発行の通知メールには、お客様のパスワードが平文で入っている。
 * 「パスワード:xxxx」「PW：xxxx」「password=xxxx」などの値の部分を「（伏せました）」にする。
 */
var SECRET_LABEL_RE_ = /(パスワード|ﾊﾟｽﾜｰﾄﾞ|暗証番号|パスコード|認証コード|確認コード|password|passwd|pass\s*code|\bPW\b|\bPASS\b)(\s*[:：=＝]\s*)(\S+)/gi;
function maskSecrets(text) {
  return String(text == null ? '' : text).replace(SECRET_LABEL_RE_, function (_, label, sep) {
    return label + sep.trim() + '（伏せました）';
  });
}

/**
 * 抜粋：最新部分を1行にまとめ、秘密の値を伏せてから先頭 n 文字。
 * keepBelowRule が true なら、罫線の下を署名とみなさない（引用だけ落とす）。
 * フォームの通知は「-----」の下に会社名・電話の欄が並ぶので、署名とみなすと中身がすべて落ちてしまう。
 */
function makeExcerpt(body, n, keepBelowRule) {
  // 長い URL（クリック計測のリンクなど）は抜粋の枠を食うので「(URL)」にする
  var t = maskSecrets(cleanText((keepBelowRule ? ownText(body) : latestText(body)).replace(/\n+/g, ' ')))
    .replace(/[(（<]?\s*https?:\/\/\S{30,}\s*[)）>]?/g, '(URL)');
  return t.length > n ? t.slice(0, n).trim() + '…' : t;
}

/**
 * スレッドの一覧を作る。prior（これまでのスレッド）があれば、それに新しいメッセージだけを足す。
 * 毎回全メッセージを読み直さずに済むので、5分おきの取り込みでも軽い。
 * @param {Array<Object>} msgs {threadId, date('yyyy-MM-dd HH:mm'), fromEmail, fromKind,
 *   subject, groups, excluded, excerpt, externalDomains}
 * @param {Array<Object>=} prior buildThreads が前に返したスレッド（データ_スレッドから読み戻したもの）
 * @return {Array<Object>} 最後の日時の新しい順
 */
function buildThreads(msgs, prior) {
  var by = {};
  var toSet = function (str) {
    var o = {};
    String(str || '').split(/[、,\s]+/).forEach(function (x) { if (x) o[x] = true; });
    return o;
  };
  (prior || []).forEach(function (p) {
    by[p.threadId] = {
      threadId: p.threadId, subject: p.subject, firstDate: normalizeDateTime(p.firstDate), lastDate: normalizeDateTime(p.lastDate),
      count: Number(p.count) || 0, starterKind: p.starterKind, starter: p.starter, lastKind: p.lastKind || '',
      last: p.last || '', externalDomains: toSet(p.externalDomains), externalWrote: p.externalWrote === true ||
      String(p.externalWrote).toUpperCase() === 'TRUE', groups: toSet(p.groups), excludedAll: !!p.excludeReason,
      excludeReason: p.excludeReason || '', lastExcerpt: p.lastExcerpt || '',
      lastExternalDate: normalizeDateTime(p.lastExternalDate), lastMapDate: normalizeDateTime(p.lastMapDate),
      lastIncludedDate: p.excludeReason ? '' : normalizeDateTime(p.lastDate)
    };
  });
  msgs.map(function (m) { return Object.assign({}, m, { date: normalizeDateTime(m.date) }); })
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })
    .forEach(function (m) {
      var t = by[m.threadId];
      if (!t) {
        t = by[m.threadId] = {
          threadId: m.threadId, subject: m.subject, firstDate: m.date, lastDate: m.date, count: 0,
          starterKind: m.fromKind, starter: m.fromEmail, lastKind: '', last: '',
          externalDomains: {}, externalWrote: false, groups: {}, excludedAll: true, excludeReason: '',
          lastExcerpt: '', lastExternalDate: '', lastMapDate: '', lastIncludedDate: ''
        };
      }
      t.count++;
      if (m.date < t.firstDate) { t.firstDate = m.date; t.subject = m.subject; t.starterKind = m.fromKind; t.starter = m.fromEmail; }
      if (m.date > t.lastDate) t.lastDate = m.date;
      if (m.excluded) { if (!t.excludeReason) t.excludeReason = m.excluded; } else t.excludedAll = false;
      if (!m.excluded) {
        // 「最後の送信者」は除外していないメッセージのうち一番新しいもの
        if (m.date >= t.lastIncludedDate) {
          t.lastIncludedDate = m.date; t.lastKind = m.fromKind; t.last = m.fromEmail; t.lastExcerpt = m.excerpt;
        }
        if (m.fromKind === SENDER_KIND.EXTERNAL) {
          t.externalWrote = true;
          if (m.date > t.lastExternalDate) t.lastExternalDate = m.date;
        }
        if ((m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL) &&
            m.date > t.lastMapDate) {
          t.lastMapDate = m.date;
        }
      }
      String(m.externalDomains || '').split(/[、,\s]+/).forEach(function (d) { if (d) t.externalDomains[d] = true; });
      String(m.groups || '').split(/[、,\s]+/).forEach(function (g) { if (g) t.groups[g] = true; });
    });
  return Object.keys(by).map(function (k) {
    var t = by[k];
    t.externalDomains = Object.keys(t.externalDomains).join('、');
    t.groups = Object.keys(t.groups).join('、');
    t.excludeReason = t.excludedAll ? t.excludeReason : '';
    delete t.lastIncludedDate;
    return t;
  }).sort(function (a, b) { return String(b.lastDate).localeCompare(String(a.lastDate)); });
}

// ---- 会社名の手がかり（署名・フォームの「会社名」欄・「○○の△△です」など） ----

/** 本文のうち、引用より上（署名を含む）。会社名の手がかりは署名に多いので、署名は落とさない。 */
function ownText(body) {
  var lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var t = lines[i].trim();
    if (QUOTE_START_RES_.some(function (re) { return re.test(t); })) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

var HINT_FORM_RE_ = '(?:株式会社|有限会社|合同会社|合資会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|社会福祉法人|医療法人社団|医療法人財団|医療法人|学校法人|\\(株\\)|\\(有\\))';
var HINT_NAME_CH_ = '[^\\s¶、。,:;「」『』【】()\\[\\]<>|/"\'*＊※!?・─━—–=＝~〜_-]';
/** 英字だけの名前（「RITA」）と、そのうしろに空白をはさんで続く英字の言葉（「 Partners」）。続きは3語まで。 */
var HINT_LATIN_RE_ = /^[A-Za-z][A-Za-z0-9&.]*$/;
var HINT_LATIN_MORE_RE_ = /^((?: [A-Za-z][A-Za-z0-9&.]*){1,3})(?= ?(?:様|さま|御中|殿)|[)\]】」』]| ?¶|$)/;
/** 会社名に見えても会社名ではない言葉（文の決まり文句）。 */
var HINT_NOT_NAME_RE_ = /^(会社名|弊社|貴社|御社|当社|同社|各社|関連会社|親会社|子会社|グループ会社)$/;

/** 名前の後ろについた「様」「の」などを落とす。落とした結果と、「の」より前だけの2つを返す。 */
function hintVariants_(name) {
  var n = String(name || '').split(/様|さま|御中|殿|宛|経由|向け|サーバー|でございます|です|と申します/)[0];
  var short = n.split(/[のがはをにへでと]/)[0];
  // 短い方（「の」より前）を先に。長い方は「木下の介護」のような名前のときのため
  return short && short !== n ? [short, n] : [n];
}

/**
 * 文から会社名の手がかりを出す（出てきた順、重なりなし）。
 *  - フォームの「会社名」欄
 *  - 法人格つきの名前（「株式会社ミナト」「ミナト株式会社」「(株)ミナト」）
 *  - 「ミナト商事の山田です」「ミナト商事 山田でございます」（名乗り）
 *  - カタカナ・英字3文字以上の名前のすぐ後の「様」（「ミナトロジ様」）。人の名前と取り違えにくいものだけ
 * 自社名・代理店などを外すのは、使う側（振り分け）で行う。
 * @param {string} text
 * @return {Array<{name:string, by:string}>}
 */
function companyHints(text) {
  var t = cleanText(String(text || '').replace(/\r\n?/g, '\n').replace(/\n/g, ' ¶ '));
  var found = [], seen = {};
  var add = function (name, by, at) {
    hintVariants_(name).forEach(function (n, i) {
      n = n.replace(/^[\s　]+|[\s　]+$/g, '');
      var key = nameKey(n);
      if (key.length < 2 || key.length > 30 || seen[key]) return;
      if (!/[一-龥ぁ-んァ-ヶA-Za-z]/.test(key) || HINT_NOT_NAME_RE_.test(stripLegalForms(n))) return;
      if (i > 0) by += '（長い形）';
      seen[key] = true;
      found.push({ name: n, by: by, at: at + i * 0.1 });
    });
  };
  var m, re;
  // フォームの「会社名」欄（同じ行か、次の行に値がある形。英語のフォームの company も）
  re = /(?:^|[\s¶])(?:会社名|企業名|貴社名|御社名|法人名|company|company name)\s*[:：]?\s*(?:¶\s*)*([^¶]{2,40}?)(?=\s{2,}|\s¶|¶|\sご利用|\s部署|\sお名前|\sメール|\s電話|$)/gi;
  while ((m = re.exec(t))) {
    // 引用の印（>）や、かっこ以降（「株式会社ミナト(代理店経由)」）は落とす
    var v = m[1].replace(/^[>\s]+/, '').split(/[(（]/)[0].trim();
    if (v) add(v, 'フォームの会社名', m.index);
  }
  // 後ろに法人格（「ミナト株式会社」）を先に探し、その法人格の位置を覚える。
  // 「ミナト株式会社 山田様」の「株式会社 山田」を、前に法人格のある名前として拾わないため
  var used = {}, joined = [];
  re = new RegExp('(' + HINT_NAME_CH_ + '{1,25})\\s?(' + HINT_FORM_RE_ + ')', 'g');
  while ((m = re.exec(t))) {
    var name = m[1];
    if (new RegExp('^' + HINT_FORM_RE_ + '$').test(name)) continue;
    used[m.index + m[0].length - m[2].length] = true;
    add(m[0].replace(/\s/g, ''), '法人格つき', m.index);
  }
  re = new RegExp(HINT_FORM_RE_ + '\\s?(' + HINT_NAME_CH_ + '{1,25})', 'g');
  while ((m = re.exec(t))) {
    if (used[m.index]) continue;
    // 「株式会社RITA Partners様」：英字の言葉が空白をはさんで続く社名。うしろが「様」「御中」や行の終わりのときだけ
    // 1つの名前にする（「株式会社ミナト 山田様」の人の名前や、「株式会社ABC OfferBox のご利用」の媒体名を巻き込まないため）
    var more = HINT_LATIN_RE_.test(m[1]) ? t.slice(re.lastIndex).match(HINT_LATIN_MORE_RE_) : null;
    if (more) {
      add(m[0].replace(/\s/g, '') + more[1], '法人格つき', m.index);
      joined.push([re.lastIndex, re.lastIndex + more[1].length]);
      continue;
    }
    add(m[0].replace(/\s/g, ''), '法人格つき', m.index);
  }
  re = new RegExp('(?:^|[\\s。、¶])(' + HINT_NAME_CH_ + '{2,20})(?:の|\\s)([一-龥]{1,4})(?:です|でございます|と申します)', 'g');
  while ((m = re.exec(t))) {
    if (/(部|課|室|チーム|センター|担当|事業部|本部)$/.test(m[1])) continue;
    add(m[1], '名乗り', m.index);
  }
  re = /(?:^|[\s。、¶「])([ァ-ヶーA-Za-z0-9&＆]{3,20})(?:様|さま)/g;
  while ((m = re.exec(t))) {
    // 「株式会社RITA Partners様」の「Partners」は、上で社名の一部として拾ってあるので、別の名前にしない
    var at = m.index;
    if (joined.some(function (j) { return at >= j[0] && at < j[1]; })) continue;
    add(m[1], '様つき', m.index);
  }
  return found.sort(function (a, b) { return a.at - b.at; }).map(function (h) { return { name: h.name, by: h.by }; });
}

/**
 * メール本文から会社名の手がかりを出す。自分の書いた部分（引用より上、署名を含む）を先に、
 * 引用・転送の部分（転送されたお客様のメールの署名など）をその後に並べる。最大 max 件。
 */
function bodyCompanyHints(body, max) {
  var text = String(body || '').replace(/\r\n?/g, '\n');
  var own = ownText(text);
  var seen = {}, out = [];
  [own, text.slice(own.length)].forEach(function (part) {
    companyHints(part).forEach(function (h) {
      var k = nameKey(h.name);
      if (!seen[k]) { seen[k] = true; out.push(h.name); }
    });
  });
  return out.slice(0, max || 8);
}

/** 本文のうち、自分の書いた部分の終わり（署名のあたり）。CS がグループのアドレスから送ったときの担当の判定に使う。 */
function signatureText(body, n) {
  var own = cleanText(ownText(body));
  return own.slice(-(n || 160));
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
 * @param {function(string):boolean=} isMedia 言葉が媒体名かを答える関数（設定_媒体から。なければ見ない）。
 *   「株式会社Ｘ OfferBox」のように、英字の社名のうしろに書かれた媒体名を社名に含めないために使う
 * @return {{company:string, operator:string, agencyHint:string, subAgency:string,
 *           forAgent:boolean, added:boolean, selfUse:boolean, resale:boolean, notes:string[]}}
 */
function parseCompanyCell(raw, findAgency, isMedia) {
  findAgency = findAgency || function () { return null; };
  var out = { company: '', operator: '', agencyHint: '', subAgency: '',
              forAgent: false, added: false, selfUse: false, resale: false, successFee: false, notes: [] };
  // (株)(有) はかっことして扱わないよう、先に法人格の言葉に戻す
  var s = cleanText(raw).replace(/\(株\)/g, '株式会社').replace(/\(有\)/g, '有限会社');

  if (/\[for ?AG\]|\(for ?AGENT\)|forエージェント/i.test(s)) out.forAgent = true;
  s = s.replace(/\[for ?AG\]|\(for ?AGENT\)/gi, '').replace(ORDER_MARKS_RE, '').trim();
  // 先頭の角かっこはメモ（「[追加]」「[成果報酬]」「[Ｘへ15%]」など）。会社名には含めない
  for (var lead; (lead = s.match(/^\[([^\[\]]*)\]/));) {
    var memo = lead[1].trim();
    if (memo === '追加') out.added = true;
    else if (memo === '成果報酬') out.successFee = true;
    else if (memo) out.notes.push(memo);
    s = s.slice(lead[0].length).replace(ORDER_MARKS_RE, '').trim();
  }

  // かっこより前の部分（「株式会社Ｘ Ｙ(代理店:…)」の「株式会社Ｘ Ｙ」）。英字の社名がどこまでかを決めるのに使う
  var head = s.split('(')[0];

  // かっこの中身を取り出して意味ごとに振り分ける
  var groups = [];
  var take = function (_, inner) { groups.push(inner.trim()); return ' '; };
  // 「（無（直販））」のような二重のかっこは内側から順に外す
  for (var guard = 0; guard < 5 && /\([^()]*\)/.test(s); guard++) s = s.replace(/\(([^()]*)\)/g, take);
  // 閉じかっこが欠けた末尾の「(…」も拾う
  s = s.replace(/\(([^()]*)$/, take);

  groups.forEach(function (g) {
    if (/内部利用/.test(g)) {
      // 「内部利用：利用企業」「内部利用エンド：利用企業」「内部利用エンドユーザー：利用企業」「内部利用エンド利用企業」
      var m = g.match(/内部利用\s*(?:エンド(?:ユーザー)?\s*[:：]?|[:：])\s*(.+)$/);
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
    } else if (/^エンド(?:ユーザー)?\s*[:：]/.test(g)) {
      // 「運用会社 内部利用（エンド：利用企業）」
      out.company = g.replace(/^エンド(?:ユーザー)?\s*[:：]\s*/, '').trim();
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

  // かっこの外の「Ｘ 内部利用：Ｙ」（古い形式）。「Ｘ 内部利用エンドＹ」のように「：」がない書き方も読む
  var outside = s.match(/^(.*?)\s*内部利用\s*(?:エンド(?:ユーザー)?\s*[:：]?|[:：])\s*(.+)$/);
  if (outside) {
    out.operator = firstCompanyToken_(outside[1], null, isMedia);
    out.company = firstCompanyToken_(outside[2], null, isMedia);
    return finish_(out);
  }

  var base = firstCompanyToken_(s, head, isMedia);
  if (out.operator === 'pending') {
    out.operator = base;
    if (!out.company) out.company = base;
  } else {
    out.company = base;
  }
  return finish_(out);
}

/** 会社名の書き方をそろえる（重なった法人格、法人格のあとの空白、「/」「※」より後ろを落とす）。 */
function companyTextNorm_(s) {
  return cleanText(s).replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1')
    .split(/[\/／※]/)[0].trim();
}

/**
 * 「株式会社RITA Partners」のように、法人格のあとに英字の言葉が空白をはさんで続く社名を、1つの名前として返す。
 * どこまでが社名かを決められるときだけ返す（決められなければ ''）：
 *   - 文の終わりまで英字の言葉だけ（「株式会社RITA Partners」）
 *   - 英字の言葉のあとに「、」や媒体名が来る（「株式会社Ｘ Ｙ OfferBox, 3ヶ月」→「株式会社Ｘ Ｙ」）
 * 英字の言葉のあとに日本語のメモや日付が続くもの（「株式会社Ｘ Ｙ 月末基準」）は決められない。
 * @param {string} t そろえた文（companyTextNorm_ の結果）
 * @param {string} form 先頭の法人格
 * @param {function(string):boolean=} isMedia
 */
function spacedLatinName_(t, form, isMedia) {
  if (t.indexOf(form) !== 0) return '';
  var toks = t.slice(form.length).trim().split(' '), words = [], sure = false;
  for (var i = 0; i < toks.length; i++) {
    var w = toks[i].split(/[,、，]/)[0], cut = w !== toks[i];
    if (i && isMedia && (isMedia(w) || (i + 1 < toks.length && isMedia(w + toks[i + 1].split(/[,、，]/)[0])))) { sure = true; break; }
    if (!/^[A-Za-z][A-Za-z0-9&.]*$/.test(w)) break;
    if (words.length === 4) return ''; // 英字の言葉が長く続くのは社名ではなく英文
    words.push(w);
    if (cut || i === toks.length - 1) { sure = true; break; }
  }
  return sure && words.length ? form + words.join(' ') : '';
}

/**
 * 先頭の会社名だけを取り出す（後ろに続く媒体名やメモを落とす）。
 * @param {string} s かっこを除いた文
 * @param {?string} head かっこより前の部分（なければ s の全部で見る）
 * @param {function(string):boolean=} isMedia
 */
function firstCompanyToken_(s, head, isMedia) {
  var t = companyTextNorm_(s);
  if (!t) return '';
  var m = t.match(LEGAL_FORM_RE);
  if (m) {
    var idx = t.indexOf(m[0]);
    if (idx === 0) {
      // 「株式会社RITA Partners」「株式会社RITA Partners(代理店:…)」：英字の言葉が空白をはさんで続く社名
      var spaced = spacedLatinName_(head == null ? t : companyTextNorm_(head), m[0], isMedia);
      if (spaced) return spaced;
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
  // 「株式会社Ｘ自社採用」：会社名のうしろに続けて書かれた「自社採用」は会社名に含めない
  var self = out.company.match(/^(.+?)\s*自社(?:採用|利用)$/);
  if (self && nameKey(self[1])) { out.company = self[1]; out.selfUse = true; }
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
    var isMedia = getMediaCheck();
    var out = [], skippedAgent = 0, skippedBlank = 0;

    values.forEach(function (r, i) {
      var rowNo = startRow + i;
      var date = r[1], raw = r[8];
      if (!date && !raw) return;
      // 会社名欄が空の行（末尾の 2099/12/31 の見本行など）は追うものがないので飛ばす
      if (!cleanText(raw)) { skippedBlank++; return; }
      var p = parseCompanyCell(raw, find, isMedia);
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

// ===== OrdersCheck.js =====
/**
 * 受注シート（orders）への反映漏れを見つける（純粋関数）。
 * 決定報告・Gフォーム・メールの申込は、最後はすべて orders に書かれ、請求まで orders で管理する。
 * そこで、入口に来たものが orders に反映されたかを確かめ、反映されていないものを要確認に出す。
 *
 *   解約が反映されていない：休止・解約申請のあと、CS が先方に「停止日」を返信したのに、
 *     その会社の orders の稼働終了予定日（T列）がまだ停止日より後。orders にない会社（昔からのお客様）は請求シートを見て、
 *     契約中の印（✔）が外れていれば（△ 終了予定・- 終了）反映済みとして出さない
 *   申込が受注シートにない：申込のメール（設定_振り分けの「受注シートに載るはずの申込」）から決まった営業日数たっても、
 *     orders にその会社の行がない。同じ会社からそのあと休止・解約申請が来ていれば出さない
 *   チャットの変更が受注シートに反映されていない：チャットで「変更」などの言葉と期間が書かれた連絡のあと、
 *     orders（なければ請求シート）の終了日がその期間の終わりになっていない
 *   請求シートとのずれ：今の契約（orders の終了日が今日以降）で、その受注の期間が請求シートにない。
 *     請求シートは1社に複数の行・複数の期間（媒体ごと、先の月の分）があるので、会社のいちばん遅い満了日ではなく、
 *     同じ終わりの日の期間が書いてあるかで比べる
 */

var ORDERS_CHECK_TYPE = {
  CANCEL: '解約が受注シートに反映されていない',
  APPLY: '申込が受注シートにない',
  CHANGE: 'チャットの変更が受注シートに反映されていない',
  NO_BILLING: '受注シートにあるのに請求シートにない',
  BILL_LATER: '請求の満了日が受注シートより後',
  BILL_EARLIER: '請求の満了日が受注シートより前'
};

/**
 * CS の返信の本文から「停止日」の日付を読む（「サーバー停止日は2026年12月31日」「停止日> 媒体A:2026年12月31 媒体B:2027年1月18日」）。
 * 「停止日」のあと120文字の中の日付をすべて返す。
 * @return {string[]} 'yyyy-MM-dd'
 */
function stopDatesInText(text) {
  var t = cleanText(text), out = [];
  var re = /停止日/g, m;
  while ((m = re.exec(t))) {
    var tail = t.slice(m.index, m.index + 120);
    var dr = /(\d{4})\s*[年\/\-.]\s*(\d{1,2})\s*[月\/\-.]\s*(\d{1,2})/g, d;
    while ((d = dr.exec(tail))) {
      var ymd = formatYmd(Number(d[1]), Number(d[2]), Number(d[3]));
      if (out.indexOf(ymd) < 0) out.push(ymd);
    }
  }
  return out;
}

/** その会社のスレッドで、day 以降に CS が送ったメールに書かれた停止日（古い順ではない）。 */
function stopsAfter_(key, day, csMails, companyOf) {
  var stops = [];
  csMails.forEach(function (m) {
    if (nameKey(companyOf[m.threadId] || '') !== key || String(m.date).slice(0, 10) < day) return;
    stopDatesInText(m.excerpt).forEach(function (d) { if (stops.indexOf(d) < 0) stops.push(d); });
  });
  return stops;
}

/**
 * 休止・解約申請のあと CS が返信した停止日を、会社ごとにまとめる（自動更新の会社がいつ終わるかを知るため）。
 * @param {Array<Object>} threads データ_振り分けの行 {threadId, subject, company, firstDate, lastDate}
 * @param {Array<Object>} csMails CS が送ったメール {threadId, date, excerpt}
 * @param {string[]} cancelWords 解約申請の件名の言葉
 * @return {Object<string,{stop:string, day:string, company:string, threadId:string}>} 照合キー → いちばん新しい申請の停止日
 */
function cancelStops(threads, csMails, cancelWords) {
  var companyOf = {};
  threads.forEach(function (t) { companyOf[t.threadId] = t.company; });
  var out = {};
  threads.forEach(function (t) {
    var key = nameKey(t.company || '');
    var day = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (!key || !day || !firstHit_(t.subject, cancelWords || [])) return;
    var stops = stopsAfter_(key, day, csMails, companyOf);
    if (!stops.length) return;
    if (!out[key] || day > out[key].day) out[key] = { stop: stops.sort().pop(), day: day, company: t.company, threadId: t.threadId };
  });
  return out;
}

/**
 * 請求シートの行を、会社の照合キーから引けるようにする。
 * 照合キーが同じ行がなければ、会社名欄にその会社の名前が書いてある行（代理店の名義の行の中に利用企業が書かれている、など）を返す。
 * @param {Array<Object>} rows データ_請求の行 {id, mark: 契約中の印, key, end: 満了日, raw: 会社名欄}
 * @return {function(string):Array<Object>}
 */
function billingRowsBy(rows) {
  var byKey = {}, texts = null, memo = {};
  (rows || []).forEach(function (b) { if (b.key) (byKey[b.key] = byKey[b.key] || []).push(b); });
  return function (key) {
    if (!key) return [];
    if (memo[key]) return memo[key];
    var out = byKey[key] || [];
    if (!out.length && key.length >= 4) {
      texts = texts || (rows || []).map(function (b) { return nameKey(b.raw || ''); });
      out = (rows || []).filter(function (b, i) { return texts[i].indexOf(key) >= 0; });
    }
    return (memo[key] = out);
  };
}

/** 請求シートの1行に書いてある、期間の終わりの日すべて（会社名欄の期間と、満了日の欄）。 */
function billingEndsOf_(b) {
  var ends = findPeriods(b.raw || '').map(function (p) { return p.end; }).filter(function (e) { return e; });
  if (b.end && ends.indexOf(b.end) < 0) ends.push(b.end);
  return ends;
}

/** 請求シートの行の ID を「、」でつなぐ。 */
function billingIds_(rows) {
  return rows.map(function (b) { return b.id; }).filter(function (x) { return x; }).join('、');
}

/** いちばん遅い満了日（なければ ''）。 */
function billingMaxEnd_(rows) {
  return rows.reduce(function (acc, b) { return b.end && b.end > acc ? b.end : acc; }, '');
}

/**
 * 受注シートへの反映漏れを出す。
 * @param {Object} input {
 *   threads: データ_振り分けの行 {threadId, subject, route, company, lastDate, firstDate},
 *   csMails: CS が送ったメール {threadId, date, excerpt}（会社はスレッドの会社を使う）,
 *   orders: データ_受注の行 {row, date, key, company, end},
 *   billing: データ_請求の行 {id, mark, key, end, raw}（orders にない会社の解約が、請求シートに反映されたかを見るため） }
 * @param {Object} ctx {cancelWords: 解約申請の件名の言葉, applyWords: 受注シートに載るはずの申込の件名の言葉,
 *   applyDays: 申込から受注シートに載るまでの営業日数, today, holidays}
 * @return {Array<Object>} {type, key, company, date, detail, threadId, orderRow}
 */
function checkOrdersReflection(input, ctx) {
  var ordersByKey = {};
  (input.orders || []).forEach(function (o) {
    if (o.key) (ordersByKey[o.key] = ordersByKey[o.key] || []).push(o);
  });
  var companyOf = {}, cancelDay = {};
  (input.threads || []).forEach(function (t) {
    companyOf[t.threadId] = t.company;
    var k = nameKey(t.company || ''), d = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (k && d && firstHit_(t.subject, ctx.cancelWords || []) && (!cancelDay[k] || d > cancelDay[k])) cancelDay[k] = d;
  });
  var billOf = billingRowsBy(input.billing);
  var out = [];

  (input.threads || []).forEach(function (t) {
    var key = nameKey(t.company || '');
    var day = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (!key || !day) return;

    // 1. 休止・解約申請 → CS が返信した停止日と、orders の稼働終了予定日
    if (firstHit_(t.subject, ctx.cancelWords || [])) {
      var stops = stopsAfter_(key, day, input.csMails || [], companyOf);
      if (!stops.length) return; // まだ停止日が決まっていない（CS のやることとして一覧に出ている）
      var stop = stops.sort().pop();
      var rows = ordersByKey[key] || [];
      if (!rows.length) {
        // orders を使い始める前からのお客様は、請求シートで管理されている。請求シートで止まっていれば反映済み
        var brs = billOf(key);
        var active = brs.filter(function (b) { return b.mark === '✔'; });
        if (brs.length && !active.length) return; // 契約中の印が外れている（△ 終了予定・- 終了）
        // 契約中の印のまま：満了日が停止日より後・満了日がない・自動更新（満了日のあとも続く）なら、止め忘れ
        var open = active.filter(function (b) { return !b.end || b.end > stop || billingRenewOf(b.raw) === true; });
        if (active.length && !open.length) return;
        var e = billingMaxEnd_(open);
        var bill = !brs.length ? '請求シートにもない'
          : '請求シート ' + billingIds_(open) + (!e ? ' に満了日の記載なし' : ' の満了日 ' + e + (e > stop ? '（停止日より後）' : '（自動更新のまま）'));
        out.push({ type: ORDERS_CHECK_TYPE.CANCEL, key: 'orders:cancel|' + key + '|' + stop, company: t.company, date: day,
                   detail: '停止日 ' + stop + '。受注シートにこの会社の行がない。' + bill, threadId: t.threadId, orderRow: '' });
        return;
      }
      var latest = rows.filter(function (o) { return o.end; }).sort(function (a, b) { return String(a.end).localeCompare(String(b.end)); }).pop();
      if (!latest || latest.end > stop) {
        out.push({ type: ORDERS_CHECK_TYPE.CANCEL, key: 'orders:cancel|' + key + '|' + stop, company: t.company, date: day,
                   detail: '停止日 ' + stop + '／受注シートの稼働終了予定日 ' + (latest ? latest.end + '（' + latest.row + '行目）' : 'なし'),
                   threadId: t.threadId, orderRow: latest ? latest.row : '' });
      }
      return;
    }

    // 2. 申込 → orders に行があるか（申込の日の2週間前から）
    if (firstHit_(t.subject, ctx.applyWords || [])) {
      var due = addBusinessDays(day, ctx.applyDays || 2, ctx.holidays || []);
      if (ctx.today < due) return; // まだ記入を待つ
      if (cancelDay[key] && cancelDay[key] >= day) return; // そのあと休止・解約申請が来ている（書く申込ではない。解約のほうで確かめる）
      var from = addDays_(day, -14);
      var found = (ordersByKey[key] || []).some(function (o) { return !o.date || o.date >= from; });
      if (!found) {
        out.push({ type: ORDERS_CHECK_TYPE.APPLY, key: 'orders:apply|' + key + '|' + day, company: t.company, date: day,
                   detail: day + ' に申込のメール。' + (ctx.applyDays || 2) + '営業日たっても受注シートにこの会社の行がない',
                   threadId: t.threadId, orderRow: '' });
      }
    }
  });
  return out;
}

/**
 * チャットの本文から、変更後の期間を読む（「変更後」と書いてあればそのあとだけ）。期間が複数なら、いちばん早い始まりと遅い終わり。
 * 「2026年11月30日~2027年2月28日」のような書き方も読む。
 * @return {?{start:string, end:string}}
 */
function changedPeriodInText(text, refYear) {
  var t = normalizeJapaneseDates_(cleanText(text));
  var i = t.indexOf('変更後');
  if (i >= 0) t = t.slice(i);
  var ps = findPeriods(t, refYear).filter(function (p) { return p.end; });
  if (!ps.length) return null;
  var start = ps.map(function (p) { return p.start; }).filter(Boolean).sort()[0] || '';
  var end = ps.map(function (p) { return p.end; }).sort().pop();
  return { start: start, end: end };
}

/**
 * チャットの変更の連絡が、受注シート（なければ請求シート）に反映されたか。
 * @param {Array<Object>} msgs データ_チャットの行 {room, messageId, threadId, created, text}
 * @param {Array<Object>} orders データ_受注の行 {row, key, start, end}
 * @param {Array<Object>} billing データ_請求の行 {id, mark, key, end, raw}
 * @param {Object} ctx {changeWords, companies, since, today, applyDays, holidays}
 */
function checkChatChanges(msgs, orders, billing, ctx) {
  var billOf = billingRowsBy(billing);
  var byKey = {};
  orders.forEach(function (o) { if (o.key) (byKey[o.key] = byKey[o.key] || []).push(o); });
  var threadText = {};
  msgs.forEach(function (m) { var k = m.threadId || m.messageId; threadText[k] = (threadText[k] || '') + ' ' + m.text; });
  var near = function (a, b) { return a && b && Math.abs(daysBetween(a, b)) <= 1; };
  var seen = {}, out = [];
  msgs.forEach(function (m) {
    var text = String(m.text || ''), day = String(m.created || '').slice(0, 10);
    if (!day || (ctx.since && day < ctx.since)) return;
    if (DECISION_HEADING_RE_.test(text) || !firstHit_(text, ctx.changeWords || [])) return;
    var p = changedPeriodInText(text, Number(day.slice(0, 4)));
    if (!p) return;
    var co = findCompanyInText(text, ctx.companies || []) || findCompanyInText(threadText[m.threadId || m.messageId], ctx.companies || []);
    if (!co) return;
    if (ctx.today < addBusinessDays(day, ctx.applyDays || 2, ctx.holidays || [])) return; // まだ記入を待つ
    var key = nameKey(co.name);
    var rows = byKey[key] || [];
    if (rows.some(function (o) { return near(o.end, p.end); })) return;
    // 受注シートに書かない変更（請求シートだけ直すもの）：請求シートのこの会社の行に、変更後の終わりの日が書いてある
    if (billOf(key).some(function (b) { return billingEndsOf_(b).some(function (e) { return near(e, p.end); }); })) return;
    var id = 'orders:change|' + key + '|' + p.end;
    if (seen[id]) return;
    seen[id] = true;
    var latest = rows.filter(function (o) { return o.end; }).sort(function (a, b) { return String(a.end).localeCompare(String(b.end)); }).pop();
    out.push({ type: ORDERS_CHECK_TYPE.CHANGE, key: id, company: co.name, date: day,
               detail: 'チャット（' + (m.room || '') + ' ' + String(m.created).slice(5, 16) + '）の期間 ' + (p.start ? p.start : '') + '〜' + p.end +
                 '／受注シート ' + (latest ? (latest.start || '') + '〜' + latest.end + '（' + latest.row + '行目）' : 'に行がない'),
               threadId: CHAT_TODO_PREFIX + (m.threadId || m.messageId), orderRow: latest ? latest.row : '' });
  });
  return out;
}

/**
 * 受注シートと請求シートのずれ（今の契約だけ。orders の終了日が今日以降）。
 * その受注と同じ終わりの日の期間が請求シートのその会社の行に書いてあれば、反映済みとする
 * （請求シートには、ほかの媒体の長い契約や先の月の分も書いてあるので、会社でいちばん遅い満了日とは比べない）。
 * @param {Array<Object>} orders データ_受注の行 {row, key, company, start, end, autoRenew}
 * @param {Array<Object>} billing データ_請求の行 {id, mark: 契約中の印, key, end: 満了日, raw: 会社名欄}
 * @param {Object} ctx {today, gapDays: 満了日のずれを挙げる日数, waitDays: 始まる前の受注を請求シートに載るまで待つ日数}
 */
function checkOrdersBilling(orders, billing, ctx) {
  // 0 も使える（0 = 開始日になるまで待つ）
  var waitDays = ctx.waitDays === 0 || ctx.waitDays ? ctx.waitDays : 7;
  var gap = ctx.gapDays || 7;
  var billOf = billingRowsBy(billing);
  var latestByKey = {};
  orders.forEach(function (o) {
    if (!o.key || !o.end) return;
    if (!latestByKey[o.key] || o.end > latestByKey[o.key].end) latestByKey[o.key] = o;
  });
  var out = [];
  Object.keys(latestByKey).forEach(function (key) {
    var o = latestByKey[key];
    if (o.end < ctx.today) return;
    var rows = billOf(key);
    // 同じ終わりの日の期間が請求シートにある → 反映済み
    if (rows.some(function (b) { return billingEndsOf_(b).some(function (e) { return Math.abs(daysBetween(o.end, e)) <= gap; }); })) return;
    var where = '受注シート ' + (o.start || '') + '〜' + o.end + '（' + o.row + '行目）';
    var notYet = o.start && o.start > addDays_(ctx.today, waitDays); // まだ先の受注は、請求シートに載るのを待つ
    var active = rows.filter(function (b) { return b.mark === '✔'; });
    if (!active.length) {
      if (notYet) return;
      out.push({ type: ORDERS_CHECK_TYPE.NO_BILLING, key: 'orders:nobill|' + key + '|' + o.end, company: o.company, date: o.start || '',
                 detail: where + '。' + (rows.length ? '請求シートのこの会社の行（' + billingIds_(rows) + '）に契約中の印がない' : '請求シートにこの会社がない'),
                 threadId: '', orderRow: o.row });
      return;
    }
    var billingEnd = billingMaxEnd_(active), ids = billingIds_(active);
    if (!billingEnd) return;
    var diff = daysBetween(o.end, billingEnd);
    if (diff > gap && !o.autoRenew) {
      out.push({ type: ORDERS_CHECK_TYPE.BILL_LATER, key: 'orders:billlater|' + key + '|' + o.end + '|' + billingEnd, company: o.company,
                 date: o.end, detail: where + '／請求シート ' + ids + ' の満了日 ' + billingEnd +
                   '（同じ期間が請求シートにない。請求が長く続くか、継続の受注が受注シートにない）', threadId: '', orderRow: o.row });
    } else if (diff < -gap) {
      // 次の期間（継続）がまだ始まっていなければ、請求シートに載るのを待つ
      if (notYet) return;
      // 請求シートが自動更新なら、満了日が古いままでも請求は続く
      if (active.some(function (b) { return billingRenewOf(b.raw) === true; })) return;
      out.push({ type: ORDERS_CHECK_TYPE.BILL_EARLIER, key: 'orders:billearly|' + key + '|' + o.end + '|' + billingEnd, company: o.company,
                 date: billingEnd, detail: where + '／請求シート ' + ids + ' の満了日 ' + billingEnd + '（請求の更新漏れ）', threadId: '', orderRow: o.row });
    }
  });
  return out;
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
    // 「2027/4/292027/5/29」：終わりの日のすぐうしろに、間をあけずにもう1つ日付が続くのは、
    // 取り消し線で消した日付のあとに書き直した日付（セルの値では取り消し線が消えてつながる）。書き直したほうを採る。
    // 「2027/1/72027/2/6」のように日が1桁だと、次の年の頭の数字まで日として読んでしまうので、それも分け直す。
    // うしろの日付に「〜」が続くときは、次の期間の始まりなので直さない
    if (m[2] && /^\d{4}\//.test(m[2])) {
      var rest = t.slice(PERIOD_RE_.lastIndex), again = /^(\d{4}\/\d{1,2}\/\d{1,2})(?!\d)(?!\s*[～〜~\-−–])/;
      var fix = rest.match(again), carry = 0;
      if (!fix && /\/\d\d$/.test(m[2])) { fix = (m[2].slice(-1) + rest).match(again); carry = fix ? 1 : 0; }
      var fixed = fix ? readDate_(fix[1], null) : null;
      if (fixed) { b = fixed; PERIOD_RE_.lastIndex += fix[1].length - carry; }
    }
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
    if (typeof Utilities !== 'undefined') return Utilities.formatDate(v, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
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

// ===== Quotes.js =====
/**
 * ヨミの左の2列と右端の1列。新しく導入を検討している会社の、見積もりの前後。
 *   見積依頼・未提出：お客様・代理店から見積もりを頼まれたが、こちらからまだ見積もりを出していない
 *   見積・検討中：見積もりを出し、導入を検討している
 *   失注・見送り：見積もりのあと失注した（Zoho で失注、お断りのメール、動きがないまま日数が過ぎた）。「失注を残す日数」のあいだ残す
 *
 * 材料（メールを正とし、Zoho は補い）
 *   メール：件名・本文・添付の名前に「見積もりの言葉」（設定_振り分け）があるメール。
 *     「見積もりメールを拾い始める日」（設定_全般）から読む。ふだんのメールの取り込みとは別に、見積もりのメールだけを探す
 *     依頼：お客様・代理店からのメールで、件名か本文に「見積もり依頼の言葉」がある
 *     提出：こちら（CS・セールス・社内）からのメールで、添付の名前に見積もりの言葉がある、本文に「見積もり提出の言葉」がある、
 *           または件名に見積もりの言葉がある新しいメール（返信ではない）。代理店が見積書を添付して送ってきたものも提出とみなす
 *   Zoho 商談：ステージが「Zohoで見積とみなすステージ」（設定_全般）のもの。Zoho は入力が遅いので補いに使う
 * 外すもの
 *   いま契約中の会社（追加・延長の見積もりはヨミに入れない。新しく導入を検討している会社だけ）。
 *   ただし、いま契約中の会社からの見積もりの依頼で、まだ出していないものは「見積依頼・未提出」に「既存」の印つきで出す
 *   （出し忘れを防ぐため。見積もりを出したら消える）
 *   トライアル中の会社（ヨミのほかの列に出ている）、見積もり（依頼）のあとに受注シートに受注が入った会社
 * 失注・見送りにするもの
 *   Zoho で失注になった会社（最後のメールより後に失注）
 *   お客様・代理店から、見積もり（依頼）のあとに「見送りの言葉」（設定_振り分け）があるメールが来た会社
 *   最後の動き（メール・Zoho の更新）から「見積で失注とみなす日数」（設定_全般）を過ぎた会社
 *   見積書を作った知らせ（件名に「見積の知らせの件名」。例：【新規見積もり】）だけで、その会社とのメール・Zoho の動きが
 *   「見積の知らせだけで見送りとみなす日数」（設定_全般）ない会社（反応なし）
 */

var QUOTE_STATUS = {
  REQUESTED: '見積依頼・未提出',
  SENT: '見積・検討中',
  LOST: '失注・見送り'
};

var QUOTE_MAIL_HEADER = [
  'メッセージID (message_id)', 'スレッドID (thread_id)', '日時 (date)', '送信元 (from_email)', '送信元の名前 (from_name)',
  '送信元の区分 (from_kind)', '外部のドメイン (external_domains)', '件名 (subject)', '添付の名前 (attachment_names)',
  '抜粋 (snippet)', '除外の理由 (excluded)', 'Message-ID (rfc_message_id)'
];

var QUOTE_HEADER = [
  '照合キー (company_key)', '会社 (company)', '代理店 (agency)', '出どころ (source)', '見積の日 (quote_date)',
  '最後の動き (last_date)', '担当 (owner)', '件名 (subject)', 'スレッドID (thread_id)', 'Message-ID (rfc_message_id)',
  'Zohoのステージ (zoho_stage)', 'Zohoの完了予定日 (zoho_close)', '根拠 (reason)', 'ドメイン (domain)',
  '状態 (status)', '依頼の日 (request_date)', '提出の目安 (due)', '遅れ (late)', '失注の日 (lost_date)', '失注の理由 (lost_reason)',
  '既存のお客様 (existing)'
];

/**
 * 見積もりのメールを、スレッドごとの「依頼」と「提出」にまとめる（純粋関数）。
 * @param {Array<Object>} msgs データ_見積メールの行 {threadId, date, fromName, fromKind, externalDomains, subject,
 *   attachmentNames, snippet, excluded, rfc}
 * @param {Object} ctx {words: 見積もりの言葉, requestWords: 見積もり依頼の言葉, sentWords: 見積もり提出の言葉,
 *   companies: buildCompanyDictionary の結果, knownDomains: ドメイン → 会社名, agencyByDomain: ドメイン → {id, name},
 *   ignoreDomains: 会社のドメインにしないもの（フリーメール・フォームのサービス）, routeCompany: スレッドID → 振り分けで決まった会社名,
 *   notCompanyWords: 会社名にしない言葉（自社名など）, memberNames: メールアドレス → 設定_メンバーの氏名,
 *   mediaKeys: 媒体名の照合キー（ビズリーチなど、会社名にもある媒体名を会社にしない）, isAgency: 会社名が代理店か,
 *   refuseWords: 見送りの言葉}
 * @return {Array<Object>} スレッドごと {threadId, company, key, agency, domain, quoteDate（最初の提出）, lastQuoteDate（最後の提出）,
 *   requestDate（最後の依頼）, refuseDate・refuseText（最後のお断り）,
 *   lastDate, subject, owner, rfc, requestRfc}。依頼も提出もないスレッドは出さない
 */
function quoteThreadsFromMails(msgs, ctx) {
  var by = {}, order = [];
  msgs.forEach(function (m) {
    if (m.excluded) return;
    if (!by[m.threadId]) { by[m.threadId] = []; order.push(m.threadId); }
    by[m.threadId].push(m);
  });
  var words = ctx.words || [];
  var ours = function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL; };
  var isReply = function (s) { return /^(re|fw|fwd|返信|転送)\s*[:：]/i.test(cleanText(s)); };
  var out = [];
  order.forEach(function (id) {
    var list = by[id].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var domains = {};
    list.forEach(function (m) { String(m.externalDomains || '').split(/[、,\s]+/).forEach(function (d) { if (d) domains[d] = true; }); });
    var agency = null, customer = [];
    Object.keys(domains).forEach(function (d) {
      if ((ctx.agencyByDomain || {})[d]) { if (!agency) agency = ctx.agencyByDomain[d]; }
      else if (!addressIn_('x@' + d, ctx.ignoreDomains || [])) customer.push(d);
    });
    var attached = function (m) { return !!firstHit_(m.attachmentNames || '', words); };
    var fromAgency = function (m) {
      return m.fromKind === SENDER_KIND.EXTERNAL && String(m.externalDomains || '').split(/[、,\s]+/).some(function (d) { return (ctx.agencyByDomain || {})[d]; });
    };
    var sent = list.filter(function (m) {
      if (ours(m)) return attached(m) || !!firstHit_(m.snippet || '', ctx.sentWords || []) || (!!firstHit_(m.subject, words) && !isReply(m.subject));
      return fromAgency(m) && attached(m); // 代理店が見積書を作って送ってきた
    });
    // 依頼：本文（自分の書いた部分）か、返信ではない件名に依頼の言葉（「Re: 見積依頼の件」のお礼などは依頼にしない）
    var requests = list.filter(function (m) {
      if (m.fromKind !== SENDER_KIND.EXTERNAL || attached(m)) return false;
      return !!firstHit_(m.snippet || '', ctx.requestWords || []) || (!isReply(m.subject) && !!firstHit_(m.subject, ctx.requestWords || []));
    });
    // お断り：お客様・代理店からのメールの本文（自分の書いた部分）に見送りの言葉
    var refusals = list.filter(function (m) {
      return m.fromKind === SENDER_KIND.EXTERNAL && !!firstHit_(m.snippet || '', ctx.refuseWords || []);
    });
    if (!sent.length && !requests.length) return;
    // 社内だけのやり取りは、こちらが見積書を添付したもの（見積もりツールの「【新規見積もり】○○様」の通知など）だけ拾う
    if (!agency && !customer.length && !sent.some(function (m) { return ours(m) && attached(m); })) return;

    var own = ctx.notCompanyWords || [];
    var okName = function (n) {
      var k = nameKey(n);
      return k.length >= 2 && !firstHit_(n, own) && !(ctx.mediaKeys || {})[k];
    };
    var company = null, foundBy = '';
    var routed = (ctx.routeCompany || {})[id];
    if (routed) { company = { name: routed }; foundBy = '振り分け'; }
    // お客様のドメインから（人が決めたドメイン・ドメインの名前）。文中の名前より確か（本文には媒体名や他社名も出るため）
    for (var i = 0; !company && i < customer.length; i++) {
      var kd = (ctx.knownDomains || {})[customer[i]];
      if (kd) { company = { name: kd }; foundBy = 'ドメイン'; break; }
      var byName = companyByDomainName(customer[i], ctx.companies || []);
      if (byName && okName(byName.company.name)) { company = { name: byName.company.name }; foundBy = 'ドメイン'; }
    }
    if (!company) {
      var text = list.map(function (m) { return m.subject + ' ' + (m.snippet || '') + ' ' + (m.attachmentNames || ''); }).join(' ');
      var found = findCompanyInText(text, (ctx.companies || []).filter(function (d) { return okName(d.name); }));
      if (found) { company = { name: found.name }; foundBy = '社名'; }
    }
    if (!company) {
      // 辞書にない新しい会社：件名・添付の名前の法人格つきの名前（「【新規見積もり】ミナト株式会社様」「お見積書_ミナト株式会社御中.pdf」）
      var hint = companyHints(list.map(function (m) { return m.subject + ' ' + (m.attachmentNames || ''); }).join(' ')).filter(function (h) {
        return okName(h.name);
      })[0];
      if (hint) { company = { name: hint.name }; foundBy = '件名'; }
    }
    // 代理店そのものあての見積もり（月次の受注報告など）は、導入を検討している会社ではない
    if (company && ctx.isAgency && ctx.isAgency(company.name)) return;
    var firstSent = sent[0], lastSent = sent[sent.length - 1], lastReq = requests[requests.length - 1];
    var mine = sent.filter(ours)[0];
    // 会社が読めないものは、お客様のドメインがあるときだけ拾う（あとでほかのスレッドから覚えたドメインで会社を補う）
    if (!company && !customer.length) return;
    out.push({
      by: foundBy, domains: customer,
      threadId: id, company: company ? company.name : '', key: company ? nameKey(company.name) : '',
      agency: agency ? agency.name : '', domain: customer[0] || '',
      quoteDate: firstSent ? String(firstSent.date).slice(0, 10) : '',
      lastQuoteDate: lastSent ? String(lastSent.date).slice(0, 10) : '',
      requestDate: lastReq ? String(lastReq.date).slice(0, 10) : '',
      lastDate: String(list[list.length - 1].date).slice(0, 10),
      subject: (firstSent || lastReq).subject,
      // 担当は設定_メンバーの氏名（見積もりツールの通知は送信元の名前が空なので、アドレスから引く）
      owner: mine ? ((ctx.memberNames || {})[String(mine.fromEmail || '').toLowerCase()] || mine.fromName || '') : '',
      rfc: (firstSent || lastReq).rfc || '', requestRfc: lastReq ? (lastReq.rfc || '') : '',
      refuseDate: refusals.length ? String(refusals[refusals.length - 1].date).slice(0, 10) : '',
      refuseText: refusals.length ? firstHit_(refusals[refusals.length - 1].snippet, ctx.refuseWords || []) : ''
    });
  });
  // ドメインと会社の対応を覚え、会社が読めなかったスレッドを補う（お客様のドメインが1つだけのスレッドから）
  var learned = {};
  out.forEach(function (t) { if (t.company && t.domains.length === 1 && !learned[t.domains[0]]) learned[t.domains[0]] = t.company; });
  out.forEach(function (t) {
    if (t.company) return;
    var d = t.domains.filter(function (x) { return learned[x]; })[0];
    if (d) { t.company = learned[d]; t.key = nameKey(t.company); t.by = 'ほかの見積もりのメールのドメイン'; }
  });
  return out;
}

/**
 * 見積依頼・未提出と、見積・検討中の会社を決める（純粋関数）。
 * @param {Array<Object>} threads quoteThreadsFromMails の結果
 * @param {Array<Array>} deals データ_Zoho商談の行
 * @param {Object} ctx {today, expireDays: 見積で失注とみなす日数, quoteStages: Zohoで見積とみなすステージ,
 *   lostStages: Zohoで失注とみなすステージ, currentKeys: いま契約中の会社, yomiKeys: ヨミ（トライアル）にいる会社,
 *   orderDates: 会社 → 受注シートの受注日の一覧, submitDays: 見積の提出の目安（営業日）, holidays, toYmd,
 *   refusals: 会社 → {date, text}（ふだんのメールで届いたお断り）, keepLostDays: 失注を残す日数,
 *   noticeWords: 見積の知らせの件名, noticeDays: 見積の知らせだけで見送りとみなす日数,
 *   activity: 会社 → ふだんのメールでいちばん新しいやり取りの日時（データ_振り分け）}
 * @return {{rows:Array<Array>, counts:Object}} rows は QUOTE_HEADER の並び
 */
function buildQuotes(threads, deals, ctx) {
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };
  var toYmd = ctx.toYmd || function (v) { return String(v || '').slice(0, 10); };
  var by = {};
  var entry = function (key, company) {
    if (!by[key]) by[key] = { key: key, company: company, agency: '', sources: [], quoteDate: '', requestDate: '', lastDate: '',
                             lastQuote: '', owner: '', subject: '', threadId: '', rfc: '', zohoStage: '', zohoClose: '', zohoUpdated: '', domain: '',
                             reqSubject: '', reqThread: '', reqRfc: '', refuseDate: '', refuseText: '', onlyNotice: true };
    return by[key];
  };
  threads.forEach(function (t) {
    var c = entry(t.key || 'domain:' + (t.domain || t.threadId), t.company);
    if (c.sources.indexOf('メール') < 0) c.sources.push('メール');
    // 見積書を作った知らせ（【新規見積もり】など）だけのスレッドか。先方とのやり取りや依頼があれば、知らせだけではない
    if (t.requestDate || !firstHit_(t.subject, ctx.noticeWords || [])) c.onlyNotice = false;
    if (t.quoteDate && (!c.quoteDate || t.quoteDate < c.quoteDate)) {
      c.quoteDate = t.quoteDate; c.subject = t.subject; c.threadId = t.threadId; c.rfc = t.rfc;
      if (t.owner) c.owner = t.owner;
    }
    if (t.lastQuoteDate > c.lastQuote) c.lastQuote = t.lastQuoteDate;
    if (t.requestDate && t.requestDate > c.requestDate) {
      c.requestDate = t.requestDate; c.reqSubject = t.subject; c.reqThread = t.threadId; c.reqRfc = t.requestRfc;
    }
    if (!c.owner && t.owner) c.owner = t.owner;
    if (t.lastDate > c.lastDate) c.lastDate = t.lastDate;
    if (t.agency) c.agency = t.agency;
    if (t.domain && !c.domain) c.domain = t.domain;
    if (t.refuseDate > c.refuseDate) { c.refuseDate = t.refuseDate; c.refuseText = t.refuseText; }
  });

  // Zoho：会社ごとにいちばん新しい商談。失注は会社ごとの最後の日
  var latest = {}, lostAt = {}, lostStage = {};
  deals.forEach(function (r) {
    var key = String(r[D('company_key')] || '');
    if (!key) return;
    var up = toYmd(r[D('updated')]);
    if (!latest[key] || up > latest[key].up) latest[key] = { up: up, r: r };
    if ((ctx.lostStages || []).indexOf(r[D('stage')]) >= 0 && up > (lostAt[key] || '')) { lostAt[key] = up; lostStage[key] = r[D('stage')]; }
  });
  Object.keys(latest).forEach(function (key) {
    var r = latest[key].r;
    if ((ctx.quoteStages || []).indexOf(r[D('stage')]) < 0) return;
    var c = entry(key, r[D('company')]);
    c.sources.push('Zoho');
    c.onlyNotice = false;
    c.zohoStage = r[D('stage')]; c.zohoClose = toYmd(r[D('close_date')]); c.zohoUpdated = latest[key].up;
    if (!c.owner) c.owner = cleanText(r[D('owner')]).replace(/\s+/g, '');
  });

  var counts = { requested: 0, sent: 0, current: 0, ordered: 0, lost: 0, refused: 0, expired: 0, noReply: 0, yomi: 0, lostOld: 0,
                 currentRequested: 0 };
  var expireDays = ctx.expireDays || 90, keepLost = ctx.keepLostDays || 90, noticeDays = ctx.noticeDays || 0;
  var rows = [];
  Object.keys(by).forEach(function (k) {
    var c = by[k];
    var key = c.key.indexOf('domain:') === 0 ? '' : c.key;
    // 提出したか：いちばん新しい依頼の日以降にメールで見積もりを出した、または Zoho が見積のステージで更新された
    var sentDate = c.quoteDate || c.zohoUpdated;
    var requested = !!c.requestDate && !(c.lastQuote >= c.requestDate) && !(c.zohoStage && c.zohoUpdated >= c.requestDate);
    var since = requested ? c.requestDate : (c.quoteDate || c.zohoUpdated);
    var last = [c.lastDate, c.zohoUpdated].sort().pop();
    // いま契約中の会社：まだ出していない依頼だけ「既存」の印で出す。出したもの・失注は出さない
    var existing = !!(key && (ctx.currentKeys || {})[key]);
    if (existing && !requested) { counts.current++; return; }
    if (key && (ctx.yomiKeys || {})[key]) { counts.yomi++; return; }
    if (key && ((ctx.orderDates || {})[key] || []).some(function (d) { return d && d >= since; })) { counts.ordered++; return; }

    // 失注：Zoho の失注・お断りのメール・動きがないまま日数が過ぎた（いちばん早く当てはまったもの）
    var mailRefuse = (ctx.refusals || {})[key];
    var refuseDate = c.refuseDate, refuseText = c.refuseText;
    if (key && mailRefuse && mailRefuse.date > refuseDate) { refuseDate = mailRefuse.date; refuseText = mailRefuse.text; }
    var lostDate = '', lostReason = '', lostKind = '';
    var latestAsk = [c.lastQuote, c.requestDate, c.quoteDate, c.zohoUpdated].sort().pop();
    // 知らせだけの会社は、ふだんのメールのやり取りも動きに数える
    var moved = [last, String((ctx.activity || {})[key] || '').slice(0, 10)].sort().pop();
    if (existing) {
      // 既存のお客様の依頼は、失注にはしない（見積もりを出すまで出し続ける）
    } else if (key && lostAt[key] && lostAt[key] >= (c.lastDate || since)) {
      lostDate = lostAt[key]; lostReason = 'Zoho で「' + lostStage[key] + '」'; lostKind = 'lost';
    } else if (refuseDate && refuseDate >= latestAsk) {
      lostDate = refuseDate; lostReason = 'お断りのメール（「' + refuseText + '」）'; lostKind = 'refused';
    } else if (c.onlyNotice && noticeDays && moved && daysBetween(moved, ctx.today) > noticeDays) {
      lostDate = addDays_(moved, noticeDays);
      lostReason = '反応なし（見積書を作った知らせだけで、' + noticeDays + '日やり取りがない。最後の動き ' + moved + '）'; lostKind = 'noReply';
    } else if (last && daysBetween(last, ctx.today) > expireDays) {
      lostDate = addDays_(last, expireDays); lostReason = expireDays + '日動きがない（最後の動き ' + last + '）'; lostKind = 'expired';
    }
    if (lostDate) {
      if (daysBetween(lostDate, ctx.today) > keepLost) { counts.lostOld++; return; }
      counts[lostKind]++;
      rows.push([key, c.company, c.agency, c.sources.join('・'), sentDate, last, c.owner, c.subject || c.reqSubject,
        c.threadId || c.reqThread, c.rfc || c.reqRfc, c.zohoStage, c.zohoClose, '失注：' + lostReason, c.domain,
        QUOTE_STATUS.LOST, c.requestDate, '', '', lostDate, lostReason, '']);
      return;
    }

    var status = requested ? QUOTE_STATUS.REQUESTED : QUOTE_STATUS.SENT;
    var due = '', late = '';
    if (requested) {
      due = addBusinessDays(c.requestDate, ctx.submitDays || 2, ctx.holidays || []);
      if (ctx.today > due) late = '提出の目安 ' + due + ' を過ぎている';
      counts.requested++;
      if (existing) counts.currentRequested++;
    } else {
      counts.sent++;
    }
    var reason = requested
      ? '見積もりの依頼のメール ' + c.requestDate + '（' + c.reqSubject + '）のあと、見積もりを出したメールがない' +
        (c.quoteDate ? '（前の見積もり ' + c.quoteDate + '）' : '')
      : (c.quoteDate ? '見積もりのメール ' + c.quoteDate + '（' + c.subject + '）' : '') +
        (c.zohoStage ? (c.quoteDate ? '。' : '') + 'Zoho の商談が「' + c.zohoStage + '」（更新 ' + c.zohoUpdated + '）' : '');
    rows.push([key, c.company, c.agency, c.sources.join('・'), requested ? '' : sentDate, last, c.owner,
      requested ? c.reqSubject : c.subject, requested ? c.reqThread : c.threadId, requested ? c.reqRfc : c.rfc,
      c.zohoStage, c.zohoClose, reason, c.domain, status, c.requestDate, due, late, '', '', existing ? '既存' : '']);
  });
  rows.sort(function (a, b) { return String(b[15] || b[4]).localeCompare(String(a[15] || a[4])); });
  return { rows: rows, counts: counts };
}

/** 会社ごとの、ふだんのメールでいちばん新しいやり取りの日時（データ_振り分けの最後のメール）。 */
function companyActivity_() {
  var out = {};
  if (!hasTab_(SHEETS.ROUTES)) return out;
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) {
    var key = nameKey(r[R('company')] || ''), d = normalizeDateTime(r[R('last_date')]);
    if (key && d > (out[key] || '')) out[key] = d;
  });
  return out;
}

/**
 * ふだんのメール（データ_メール）から、お客様・代理店のお断りを会社ごとに集める（いちばん新しいもの）。
 * 会社はデータ_振り分けで決まった会社。
 * @return {Object<string,{date:string, text:string}>} 照合キー → お断り
 */
function refusalsFromMails(words, routeCompany) {
  var out = {};
  if (!words.length || !hasTab_(SHEETS.MAILS)) return out;
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  displayRows_(SHEETS.MAILS, MAIL_HEADER.length).forEach(function (r) {
    if (r[M('excluded')] || r[M('from_kind')] !== SENDER_KIND.EXTERNAL) return;
    var hit = firstHit_(r[M('excerpt')], words);
    var company = routeCompany[r[M('thread_id')]];
    if (!hit || !company) return;
    var key = nameKey(company), date = String(normalizeDateTime(r[M('date')])).slice(0, 10);
    if (!out[key] || date > out[key].date) out[key] = { date: date, text: hit };
  });
  return out;
}

/** Gmail のメッセージの添付の名前（「、」区切り）。 */
function attachmentNames_(payload) {
  var names = [];
  (function walk(p) {
    if (!p) return;
    if (p.filename) names.push(p.filename);
    (p.parts || []).forEach(walk);
  })(payload);
  return names.join('、');
}

/**
 * 見積もりのメールを読む（件名・本文・添付の名前に見積もりの言葉があるもの）。読んだことのあるメールは読み直さない。
 * 本文は、引用と署名を除いた自分の書いた部分の抜粋だけを残す（依頼・提出の言葉を見るため）。
 *
 * メニューから押した人のアカウントの Gmail を読む（cs-board@ が受け取る前の過去分は、グループに入っている人のアカウントで押す）。
 * 個人宛てのメールを入れないよう、CS・セールスのグループ宛てのメールだけを読む。
 * どのアカウントで読んでも同じメールは Message-ID が同じなので、それで重複を除く。
 * 1回の上限の時間を過ぎたら、そこまでを残して次の回に続ける。
 */
function importQuoteMails() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var start = requireDateSetting_(settings, '見積もりメールを拾い始める日', tz);
    var words = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES))['見積もりの言葉'] || [];
    if (!words.length) return '見積もり：設定_振り分けに「見積もりの言葉」がありません';
    var ctx = mailContext_(settings);
    var groups = ctx.csGroups.concat(ctx.salesGroups);
    if (!groups.length) return '見積もり：設定_全般に CS・セールスのグループアドレスがありません';
    var q = '(' + words.map(function (w) { return w + ' OR filename:' + w; }).join(' OR ') + ') ' +
      '{' + groups.map(function (g) { return 'to:' + g + ' cc:' + g + ' list:' + g; }).join(' ') + '} after:' +
      start.replace(/-/g, '/') + ' -in:chats';

    var knownId = {}, knownRfc = {};
    if (hasTab_(SHEETS.QUOTE_MAILS)) {
      var Q = function (k) { return headerIndex(QUOTE_MAIL_HEADER, k); };
      readTable_(SHEETS.QUOTE_MAILS).forEach(function (r) {
        knownId[String(r[Q('message_id')])] = true;
        var rfc = String(r[Q('rfc_message_id')] || '').trim();
        if (rfc) knownRfc[rfc] = true;
      });
    }
    var ids = [], token = null;
    do {
      var res = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: token });
      (res.messages || []).forEach(function (m) { if (!knownId[m.id]) ids.push(m.id); });
      token = res.nextPageToken;
    } while (token);
    var me = '';
    try { me = Session.getActiveUser().getEmail(); } catch (e) { /* 取れなくても続ける */ }
    var total = Object.keys(knownId).length;
    if (!ids.length) return '見積もりのメール：新しいものはありません（' + total + '件を読み取り済み）' + (me ? '。読んだ Gmail：' + me : '');

    var rules = exclusionRules_();
    var began = Date.now(), rows = [], rest = 0, same = 0, notGroup = 0;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - began > MAIL_TIME_BUDGET_MS) { rest = ids.length - i; break; }
      var msg = getMessageWithRetry_(ids[i]);
      if (!msg) { rest = ids.length - i; break; } // 1分あたりの上限。次の回に続ける
      var headers = (msg.payload && msg.payload.headers) || [];
      var rfcId = header_(headers, 'Message-ID').trim();
      if (rfcId && knownRfc[rfcId]) { same++; continue; } // ほかのアカウントで読んだもの
      if (!groupsOf_(headers, ctx).length) { notGroup++; continue; } // グループ宛てではない（個人宛て）
      var from = resolveSender(parseAddressList(header_(headers, 'From'))[0] || { email: '', name: '', domain: '' },
        header_(headers, 'X-Original-Sender'), header_(headers, 'Reply-To'), ctx);
      var rcpt = parseAddressList(header_(headers, 'To')).concat(parseAddressList(header_(headers, 'Cc')));
      var subject = cleanText(header_(headers, 'Subject'));
      var external = {};
      [from].concat(rcpt).forEach(function (a) {
        if (a.domain && senderKind(a.email, ctx) === SENDER_KIND.EXTERNAL) external[a.domain] = true;
      });
      var excluded = exclusionReason({ from: from.email, subject: subject }, rules);
      rows.push([
        msg.id, msg.threadId, Utilities.formatDate(new Date(Number(msg.internalDate)), tz, 'yyyy-MM-dd HH:mm'),
        from.email, from.name, senderKind(from.email, ctx), Object.keys(external).join('、'), subject,
        attachmentNames_(msg.payload), excluded ? '' : makeExcerpt(bodyOf_(msg.payload).text, 300),
        excluded, rfcId
      ]);
      if (rfcId) knownRfc[rfcId] = true;
    }
    appendDataRows_(SHEETS.QUOTE_MAILS, QUOTE_MAIL_HEADER, rows);
    var msgText = '見積もりのメール ' + rows.length + '件を新しく読み取り（' + start + ' から。計 ' + (total + rows.length) + '件' +
      (same ? '。ほかのアカウントで読み取り済み ' + same + '件' : '') + (notGroup ? '。グループ宛てではないので読まない ' + notGroup + '件' : '') + '）' +
      (me ? '。読んだ Gmail：' + me : '') + (rest ? '。残り ' + rest + '件は次の回に読む' : '');
    log_('見積もりのメールの読み取り', 'OK', rows.length, msgText);
    return msgText;
  });
}

/** 見積依頼・未提出と見積・検討中の会社をまとめ、データ_見積に書き出す。 */
function buildQuoteTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var toYmd = function (v) { return normalizeDateCell(v, tz); };
    var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
    var list = function (key) { return String(settings[key] || '').split(/[、,]/).map(function (s) { return s.trim(); }).filter(function (s) { return s; }); };

    var Q = function (k) { return headerIndex(QUOTE_MAIL_HEADER, k); };
    var msgs = (hasTab_(SHEETS.QUOTE_MAILS) ? displayRows_(SHEETS.QUOTE_MAILS, QUOTE_MAIL_HEADER.length) : []).map(function (r) {
      return { threadId: r[Q('thread_id')], date: normalizeDateTime(r[Q('date')]), fromName: r[Q('from_name')], fromEmail: r[Q('from_email')],
               fromKind: r[Q('from_kind')],
               externalDomains: r[Q('external_domains')], subject: r[Q('subject')], attachmentNames: r[Q('attachment_names')],
               snippet: r[Q('snippet')], excluded: r[Q('excluded')], rfc: r[Q('rfc_message_id')] };
    });
    var routeCompany = {};
    if (hasTab_(SHEETS.ROUTES)) {
      var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
      displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) { if (r[R('company')]) routeCompany[r[R('thread_id')]] = r[R('company')]; });
    }
    // 媒体名（設定_媒体の書き方とそろえた名前）。会社名の辞書に同じ名前の会社があっても、見積もりの会社にはしない
    var mediaKeys = {};
    if (hasTab_(SHEETS.MEDIA)) readTable_(SHEETS.MEDIA).forEach(function (r) { [r[0], r[1]].forEach(function (v) { var k = nameKey(v); if (k) mediaKeys[k] = true; }); });
    // 代理店（設定_代理店）。名前の前の方が同じなら代理店とみなす（「株式会社ベネッセ i-キャリア」→「ベネッセ」）
    var agencyKeys = Object.keys(getAgencyIndex()).filter(function (k) { return k.length >= 3; });
    var isAgency = function (name) {
      var k = nameKey(name);
      return k.length >= 3 && agencyKeys.some(function (a) { return a === k || a.indexOf(k) === 0 || k.indexOf(a) === 0; });
    };
    var memberNames = {};
    activeMembers_().forEach(function (m) { if (m.email) memberNames[m.email] = m.name; });
    var ignore = [].concat(rules['フリーメール'] || [], rules['CSへ（送信元）'] || [], rules['セールスへ（送信元）'] || [], rules['対応不要（送信元）'] || [])
      .map(function (a) { return String(a).indexOf('@') >= 0 ? String(a).split('@')[1] : a; });
    var threads = quoteThreadsFromMails(msgs, {
      words: rules['見積もりの言葉'] || [], requestWords: rules['見積もり依頼の言葉'] || [], sentWords: rules['見積もり提出の言葉'] || [],
      companies: companyDictionary_(), knownDomains: knownDomains_(), agencyByDomain: agencyByDomain_(),
      ignoreDomains: ignore, routeCompany: routeCompany, notCompanyWords: rules['会社名にしない言葉'] || [],
      memberNames: memberNames, mediaKeys: mediaKeys, isAgency: isAgency, refuseWords: rules['見送りの言葉'] || []
    });
    // ふだんのメール（データ_メール）で届いたお断り。見積もりの言葉がない返信でも拾うため
    var refusals = refusalsFromMails(rules['見送りの言葉'] || [], routeCompany);

    var currentKeys = {};
    if (hasTab_(SHEETS.CONTRACTS)) {
      var K = function (k) { return headerIndex(CONTRACT_HEADER, k); };
      readTable_(SHEETS.CONTRACTS).forEach(function (r) {
        if (r[K('stage')] !== CONTRACT_STAGE.CHECK) currentKeys[String(r[K('company_key')])] = true;
      });
    }
    var yomiKeys = {};
    if (hasTab_(SHEETS.YOMI)) readTable_(SHEETS.YOMI).forEach(function (r) { yomiKeys[String(r[0])] = true; });
    var orderDates = {};
    if (hasTab_(SHEETS.ORDERS)) {
      var O = function (k) { return headerIndex(ORDER_HEADER, k); };
      readTable_(SHEETS.ORDERS).forEach(function (r) {
        var key = String(r[O('company_key')] || '');
        if (key) (orderDates[key] = orderDates[key] || []).push(toYmd(r[O('order_date')]));
      });
    }
    var holidays = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
      .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
    var res = buildQuotes(threads, hasTab_(SHEETS.ZOHO_DEALS) ? readTable_(SHEETS.ZOHO_DEALS) : [], {
      today: today, expireDays: Number(settings['見積で失注とみなす日数'] || 90),
      quoteStages: list('Zohoで見積とみなすステージ'), lostStages: list('Zohoで失注とみなすステージ'),
      currentKeys: currentKeys, yomiKeys: yomiKeys, orderDates: orderDates, toYmd: toYmd,
      submitDays: Number(settings['見積の提出の目安（営業日）'] || 2), holidays: holidays,
      refusals: refusals, keepLostDays: Number(settings['失注を残す日数'] || 90),
      noticeWords: rules['見積の知らせの件名'] || [], noticeDays: Number(settings['見積の知らせだけで見送りとみなす日数'] || 0),
      activity: companyActivity_()
    });
    replaceDataTab_(SHEETS.QUOTES, QUOTE_HEADER, res.rows);
    var c = res.counts;
    var msg = '見積依頼・未提出 ' + c.requested + '社（うち既存のお客様 ' + c.currentRequested + '）、見積・検討中 ' + c.sent + '社、失注・見送り ' +
      (c.lost + c.refused + c.expired + c.noReply) +
      '社（Zoho で失注 ' + c.lost + '、お断りのメール ' + c.refused + '、反応なし ' + c.noReply + '、動きがなく失注扱い ' + c.expired + '）。' +
      'ほかの列に移ったもの：契約中 ' + c.current + '、トライアル中 ' + c.yomi + '、受注済み ' + c.ordered +
      (c.lostOld ? '。失注から日がたって消したもの ' + c.lostOld : '');
    log_('見積・検討中', 'OK', c.requested + c.sent, msg);
    return msg;
  });
}

// ===== Repo.js =====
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

// ===== Route.js =====
/**
 * 手順6：スレッドの振り分けと、会社・担当の読み取り（純粋関数）。要件定義 §16.2・§17.2・§4.4。
 *
 * 行き先：
 *   CS / セールス     … 対応一覧のそれぞれの列へ
 *   申込受付          … 申込のメール（代理店の【利用申込書送付】、社内の【新規申込】など）
 *   要確認            … どちらか決められない、CS とセールスの話題が混ざっている、会社が特定できない
 *   対応不要          … 自動の通知（アカウント発行の控えなど）、社内だけのやり取り、フォームから届いた営業メール
 * こちら（MAP）から送ったまま先方の返事がないスレッドは、始めた側（CS／セールス）に置き、
 * 理由に「先方の返信待ち」と書く（状態の自動更新は手順7）。
 *
 * ルールの言葉はすべて設定_振り分けから渡す（コードに書かない）。
 */

var ROUTE = {
  CS: 'CS',
  SALES: 'セールス',
  APPLY: '申込受付',
  CHECK: '要確認',
  NONE: '対応不要'
};

/**
 * 設定_振り分けの行（[種類, 言葉, メモ]）を、種類ごとの言葉の一覧にする。
 * @return {Object<string,string[]>}
 */
function routeRulesFrom(rows) {
  var out = {};
  rows.forEach(function (r) {
    var kind = String(r[0] || '').trim(), word = cleanText(r[1]);
    if (kind && word) (out[kind] = out[kind] || []).push(word);
  });
  return out;
}

/** text に words のどれかが入っていれば、その言葉を返す。 */
function firstHit_(text, words) {
  var t = cleanText(text).toLowerCase();
  for (var i = 0; i < (words || []).length; i++) {
    if (t.indexOf(words[i].toLowerCase()) >= 0) return words[i];
  }
  return '';
}

/** アドレスが一覧（アドレスそのもの、またはドメイン）に当たるか。 */
function addressIn_(email, list) {
  var e = String(email || '').toLowerCase(), d = e.split('@')[1] || '';
  return (list || []).some(function (v) {
    v = String(v).toLowerCase();
    return v.indexOf('@') >= 0 ? e === v : (d === v || d.slice(-(v.length + 1)) === '.' + v);
  });
}

/**
 * CS の返信の本文から担当者の名字を読む（「カスタマーサクセスチームの山川でございます」「…チーム海野です」）。
 * @param {string} text 抜粋
 * @param {string[]} signatureWords 設定_振り分けの「CSの署名」
 * @param {Array<{name:string, role:string}>} members
 * @return {string} メンバーの氏名（見つからなければ ''）
 */
function csNameFromText(text, signatureWords, members) {
  var t = cleanText(text);
  var named = nameBeforeSelfIntro_(t, members);
  for (var i = 0; i < (signatureWords || []).length; i++) {
    var idx = t.indexOf(signatureWords[i]);
    if (idx < 0) continue;
    var after = t.slice(idx + signatureWords[i].length).replace(/^\s*の?\s*/, '');
    var hit = members.filter(function (m) {
      var family = surnameOf_(m.name);
      return family && after.indexOf(family) === 0;
    })[0];
    if (hit) return hit.name;
  }
  // 署名の言葉がなくても、名字のすぐ後に「です」「でございます」と名乗っていればその人
  return named;
}

/** 名字のすぐ後に「です」「でございます」「と申します」と名乗っているメンバー（1人に決まるときだけ）。 */
function nameBeforeSelfIntro_(t, members) {
  var hit = (members || []).filter(function (m) {
    var family = surnameOf_(m.name);
    return family && new RegExp(family + '\\s?(?:です|でございます|と申します)').test(t);
  });
  return hit.length === 1 ? hit[0].name : '';
}

/**
 * 先方のメールの宛名にあるメンバー（書き出しの20文字の「○○様」「○○さま」）。1人に決まるときだけ。
 * @return {?{name:string, role:string}}
 */
function addresseeOf_(text, members) {
  var head = cleanText(text).slice(0, 20);
  var hit = (members || []).filter(function (m) {
    var family = surnameOf_(m.name);
    return family && new RegExp(family + '\\s?(?:様|さま)').test(head);
  });
  return hit.length === 1 ? hit[0] : null;
}

/** 氏名から名字を取る（設定_メンバーは「山川花子」のように空白なしで書かれている）。 */
function surnameOf_(name) {
  var n = cleanText(name).replace(/\s+/g, '');
  // 漢字2文字の名字が多い。3文字の名字は名前の側がかなで始まる・漢字1字などで区別できないので、
  // 前方一致で「長い名字から」試せるよう、2文字を基本にする
  return n.slice(0, 2);
}

/**
 * 会社名の辞書を作る。代理店の名前は外す（署名に代理店名が出るため）。
 * @param {Array<string>} names 会社名（データ_契約・データ_ヨミ・データ_受注から）
 * @param {Object} agencyIndex buildAgencyIndex の結果
 * @return {Array<{key:string, name:string, full:string}>} キーの長い順。full は法人格つきの表記
 */
function buildCompanyDictionary(names, agencyIndex) {
  var seen = {};
  names.forEach(function (n) {
    var k = nameKey(n);
    if (k.length < 2 || agencyIndex[k] || seen[k]) return;
    seen[k] = cleanText(n).replace(/\s+/g, '');
  });
  // full は法人格つきの表記のときだけ使う（法人格のない短い名前「hash」などが URL などの文字に当たらないように）
  return Object.keys(seen).map(function (k) {
    var hasForm = nameKey(seen[k]) !== seen[k].replace(/[\s・.,、。'"「」『』]/g, '').toLowerCase();
    return { key: k, name: seen[k], full: hasForm ? seen[k] : '' };
  })
    .sort(function (a, b) { return b.key.length - a.key.length; });
}

/** 会社名と取り違えやすいので、法人格や「様」がついていないと会社名とみなさない長さ。 */
var COMPANY_LOOSE_MIN_ = 5;

/**
 * 文中に出てくる会社名のうち、いちばん長いもの。次のどれかで出てきたときだけ会社名とみなす。
 *  - 法人格つきの表記のまま（「株式会社ミナト」「ミナト株式会社」）
 *  - 名前のすぐ後に「様」（「ミナト様」）
 *  - 5文字以上の名前（短い名前は「いつも」「サクセス」のように普通の言葉と取り違えるため）
 */
function findCompanyInText(text, dict) {
  var raw = cleanText(text).replace(/\s+/g, '');
  var keyText = nameKey(text);
  if (!keyText) return null;
  for (var i = 0; i < dict.length; i++) {
    var d = dict[i];
    if (d.full && raw.indexOf(d.full) >= 0) return d;
    if (keyText.indexOf(d.key + '様') >= 0) return d;
    if (d.key.length >= COMPANY_LOOSE_MIN_ && keyText.indexOf(d.key) >= 0) return d;
  }
  return null;
}

/**
 * スレッドを振り分ける。
 * @param {Array<Object>} threads buildThreads の結果（除外されたスレッドは振り分けない）
 * @param {Array<Object>} msgs データ_メールの各行 {threadId, date, fromEmail, fromName, fromKind, subject,
 *   toCc, externalDomains, groups, excluded, excerpt, ownText}
 * @param {Object} ctx {
 *   rules: routeRulesFrom の結果,
 *   csGroups, salesGroups: string[],
 *   members: Array<{email, name, role}>,
 *   agencyByDomain: Object<string,{id,name}>,
 *   companies: buildCompanyDictionary の結果 }
 * @return {Array<Object>} {threadId, lastDate, subject, route, reason, company, companyBy, agency, owner,
 *   lastKind, externalWrote, excerpt, groups}
 */
/**
 * フォームの通知（LP・お問い合わせ）が、問い合わせではなく営業メール（売り込み・協賛や相互リンクの持ちかけ）か。
 * フォームの文面（自分の書いた部分、なければ抜粋）に「営業メールの言葉」があり、「営業メールにしない言葉」
 * （利用を検討中のチェック・取り扱いたいという相談など）がなければ、当たった言葉を返す。
 *   - こちらがそのスレッドで返信していれば、営業メールにしない（やり取りが始まっている）
 *   - 1つのスレッドにフォームの通知が複数あれば、すべてが営業メールのときだけ
 * @param {Array<Object>} list スレッドのメッセージ {fromEmail, fromKind, ownText, excerpt}
 * @param {Object} R 振り分けのルール（routeRulesFrom の結果）
 * @return {string} 当たった「営業メールの言葉」（営業メールでなければ ''）
 */
function salesPitchWord(list, R) {
  var words = R['営業メールの言葉'] || [];
  if (!words.length) return '';
  var ours = (list || []).some(function (m) {
    return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
  });
  if (ours) return '';
  var senders = (R['CSへ（送信元）'] || []).concat(R['セールスへ（送信元）'] || []);
  var forms = (list || []).filter(function (m) { return addressIn_(m.fromEmail, senders); });
  var hit = '';
  for (var i = 0; i < forms.length; i++) {
    var text = forms[i].ownText || forms[i].excerpt || '';
    if (firstHit_(text, R['営業メールにしない言葉'])) return '';
    var w = firstHit_(text, words);
    if (!w) return '';
    hit = hit || w;
  }
  return hit;
}

/** こちら（CS・セールス・社内）が送ったあとに、外部の人が返信しているか。 */
function customerRepliedToUs_(list) {
  var ours = false;
  for (var i = 0; i < list.length; i++) {
    var k = list[i].fromKind;
    if (k === SENDER_KIND.CS || k === SENDER_KIND.SALES || k === SENDER_KIND.INTERNAL) ours = true;
    else if (ours && k === SENDER_KIND.EXTERNAL) return true;
  }
  return false;
}

function routeThreads(threads, msgs, ctx) {
  var R = ctx.rules;
  var byThread = {};
  msgs.forEach(function (m) { if (!m.excluded) (byThread[m.threadId] = byThread[m.threadId] || []).push(m); });
  var memberByEmail = {};
  ctx.members.forEach(function (m) { memberByEmail[String(m.email).toLowerCase()] = m; });
  // 担当の終了日を過ぎた人には、新しく担当を振らない（返信した人の見分けには使う）
  var gone = {};
  ctx.members.forEach(function (m) { if (m.until && ctx.today && ctx.today > m.until) gone[m.name] = true; });
  var free = R['フリーメール'] || [];
  // フォームや通知のサービス（設定_振り分けの「〜（送信元）」）のドメインは、会社のドメインにしない
  var serviceSenders = [].concat(R['CSへ（送信元）'] || [], R['セールスへ（送信元）'] || [], R['対応不要（送信元）'] || [])
    .map(function (a) { return String(a).indexOf('@') >= 0 ? String(a).split('@')[1] : a; });

  // 自社のドメイン（設定_メンバーのメールアドレスから）
  var ourDomains = {};
  ctx.members.forEach(function (m) { var d = String(m.email).split('@')[1]; if (d) ourDomains[d.toLowerCase()] = true; });

  // 1回目：文中の会社名とドメインから会社を特定し、ドメインと会社の対応を覚える
  var learned = {};
  var found = threads.filter(function (t) { return !t.excludeReason; }).map(function (t) {
    var list = (byThread[t.threadId] || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var text = [t.subject].concat(list.map(function (m) { return m.excerpt; })).join(' ');
    var company = findCompanyInText(text, ctx.companies);
    var companyBy = company ? '社名' : '';
    if (!company) {
      var guess = companyFromHints(t.subject, list, ctx);
      if (guess) { company = guess.company; companyBy = guess.by; }
    }
    var domains = String(t.externalDomains || '').split(/[、,\s]+/).filter(function (d) { return d; });
    var agency = null, customerDomains = [];
    domains.forEach(function (d) {
      if (ctx.agencyByDomain[d]) { if (!agency) agency = ctx.agencyByDomain[d]; }
      else if (!addressIn_('x@' + d, free) && !addressIn_('x@' + d, serviceSenders)) customerDomains.push(d);
    });
    // 人が「このドメインはこの会社」と決めたものは、文中の社名より先に使う
    var known = ctx.knownDomains || {};
    var kd = customerDomains.filter(function (d) { return known[d]; })[0];
    if (kd) return { t: t, list: list, company: { name: known[kd] }, companyBy: '人が決めたドメイン（' + kd + '）', agency: agency, customerDomains: customerDomains };
    if (company && customerDomains.length === 1) learned[customerDomains[0]] = company;
    // フォームの通知などで、本文にお客様のメールアドレスと会社名があるなら、そのドメインも覚える
    if (company) {
      var mentioned = mentionedDomains_(text).filter(function (d) {
        return !ctx.agencyByDomain[d] && !addressIn_('x@' + d, free) && !addressIn_('x@' + d, serviceSenders) && !ourDomains[d];
      });
      if (mentioned.length === 1 && !learned[mentioned[0]]) learned[mentioned[0]] = company;
    }
    var mentionedAll = mentionedDomains_(text).filter(function (d) {
      return !ctx.agencyByDomain[d] && !addressIn_('x@' + d, free) && !addressIn_('x@' + d, serviceSenders) && !ourDomains[d];
    });
    return { t: t, list: list, company: company, companyBy: companyBy, agency: agency, customerDomains: customerDomains,
             mentioned: mentionedAll };
  });

  var out = found.map(function (f) {
    var t = f.t, list = f.list;
    if (!f.company) {
      var d = f.customerDomains.filter(function (x) { return learned[x]; })[0];
      if (d) { f.company = learned[d]; f.companyBy = 'ドメイン（' + d + '）'; }
    }
    // 先方のドメインがないとき（社内からの不達の知らせなど）は、本文に出てくるアドレスのドメインを使う
    var candDomains = f.customerDomains.length ? f.customerDomains : f.mentioned;
    if (!f.company) {
      var ld = candDomains.filter(function (x) { return learned[x] || (ctx.knownDomains || {})[x]; })[0];
      if (ld) {
        f.company = (ctx.knownDomains || {})[ld] ? { name: ctx.knownDomains[ld] } : learned[ld];
        f.companyBy = 'ドメイン（' + ld + '）';
      }
    }
    if (!f.company && !f.customerDomains.length) {
      // 抜粋の終わりで切れたアドレス（「a@kakuu-shoji…」）は、人が決めたドメイン・覚えたドメインの先頭と合えば使う
      var cut = cutDomainPrefixes_([t.subject].concat(list.map(function (m) { return m.excerpt; })).join(' '));
      var all = Object.keys(ctx.knownDomains || {}).concat(Object.keys(learned));
      for (var ci = 0; ci < cut.length && !f.company; ci++) {
        var full = all.filter(function (d) { return d.indexOf(cut[ci]) === 0; });
        if (full.length === 1) {
          f.company = (ctx.knownDomains || {})[full[0]] ? { name: ctx.knownDomains[full[0]] } : learned[full[0]];
          f.companyBy = 'ドメイン（' + full[0] + '・抜粋で途中まで）';
        }
      }
    }
    if (!f.company) {
      // ドメインの名前が会社名の英字・カタカナの読みと同じ（例：kakuu-shoji.example と カクウショウジ）
      for (var di = 0; di < candDomains.length && !f.company; di++) {
        var byName = companyByDomainName(candDomains[di], ctx.companies);
        if (byName) { f.company = byName.company; f.companyBy = 'ドメインの名前（' + candDomains[di] + '・' + byName.how + '）'; }
      }
    }
    if (!f.company) {
      // 相手が代理店（文中・送り主の表示名の代理店名、終わりの1文字の書き間違いも。なければドメイン）なら、代理店の名前を会社にする。
      // 同じドメインを使うグループ会社があるので、文中の名前を先に見る
      var agText = [t.subject].concat(list.map(function (m) { return (m.fromName || '') + ' ' + m.excerpt; })).join(' ');
      var ag = agencyInText(agText, ctx.agencyIndex) || f.agency;
      if (ag && ag.id !== 'DIRECT') { f.company = { name: ag.name }; f.companyBy = '代理店（' + ag.name + '）'; }
    }
    var external = list.filter(function (m) { return m.fromKind === SENDER_KIND.EXTERNAL; });
    var lastExternal = external[external.length - 1];
    var kwText = t.subject + ' ' + (lastExternal ? lastExternal.excerpt : (list[list.length - 1] || {}).excerpt || '');
    var route, reason;

    var apply = firstHit_(t.subject, R['申込']);
    // フォームの控え・お知らせ・社内の集計など、件名で先方に返信しないとわかるもの
    // ただし、こちらから送ったお知らせに先方が返信してきたら、ふつうのやり取りとして扱う
    var noReply = firstHit_(t.subject, R['対応不要（件名）']);
    if (noReply && customerRepliedToUs_(list)) noReply = '';
    var csSender = list.filter(function (m) { return addressIn_(m.fromEmail, R['CSへ（送信元）']); })[0];
    var salesSender = list.filter(function (m) { return addressIn_(m.fromEmail, R['セールスへ（送信元）']); })[0];
    var onlyRecord = list.length && list.every(function (m) {
      return m.fromKind === SENDER_KIND.AUTO || addressIn_(m.fromEmail, R['対応不要（送信元）']);
    });

    // フォームから届いた営業メール（売り込みなど）は、やることにしない
    var pitch = (csSender || salesSender) ? salesPitchWord(list, R) : '';

    if (noReply) {
      route = ROUTE.NONE; reason = '件名に「' + noReply + '」（先方に返信しないもの。記録として残す）';
    } else if (apply) {
      route = ROUTE.APPLY; reason = '件名に「' + apply + '」';
    } else if (pitch) {
      route = ROUTE.NONE; reason = 'フォームからの営業メール（「' + pitch + '」）。問い合わせではないので、やることにしない';
    } else if (csSender) {
      route = ROUTE.CS; reason = '送信元 ' + csSender.fromEmail + '（お問い合わせフォーム）';
    } else if (salesSender) {
      route = ROUTE.SALES; reason = '送信元 ' + salesSender.fromEmail + '（LP などからの問い合わせの通知）';
    } else if (onlyRecord) {
      route = ROUTE.NONE; reason = '自動の通知だけ（記録として残す）';
    } else if (!lastExternal) {
      var cs0 = firstHit_(kwText, R['CSへ']), sales0 = firstHit_(kwText, R['セールスへ']);
      if (!f.customerDomains.length && !f.agency) {
        // 社内だけのやり取り。CS への依頼の言葉があるときだけ CS に回す
        if (cs0) { route = ROUTE.CS; reason = '社内から CS への連絡（「' + cs0 + '」）'; }
        else if (sales0) { route = ROUTE.SALES; reason = '社内の連絡（「' + sales0 + '」）'; }
        else { route = ROUTE.NONE; reason = '社内だけのやり取り'; }
      } else {
        // 最後に送った側（CS が引き継いで返信したなら CS）に置く
        var lastMap = list.filter(function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; }).pop();
        route = !lastMap ? ROUTE.CHECK : lastMap.fromKind === SENDER_KIND.CS ? ROUTE.CS : ROUTE.SALES;
        reason = route === ROUTE.CHECK ? 'こちらから送ったが、送った人が CS かセールスかわからない' : 'こちらから送って、先方の返信待ち';
      }
    } else {
      var cs = firstHit_(kwText, R['CSへ']), sales = firstHit_(kwText, R['セールスへ']);
      var base = '', baseWhy = '';
      if (t.starterKind === SENDER_KIND.CS) { base = ROUTE.CS; baseWhy = 'CS が始めたスレッド'; }
      else if (t.starterKind === SENDER_KIND.SALES) { base = ROUTE.SALES; baseWhy = 'セールスが始めたスレッド'; }
      else {
        var g = String(t.groups || '');
        var toCs = ctx.csGroups.some(function (x) { return g.indexOf(x) >= 0; });
        var toSales = ctx.salesGroups.some(function (x) { return g.indexOf(x) >= 0; });
        if (toCs && !toSales) { base = ROUTE.CS; baseWhy = 'CS 宛てに届いた'; }
        else if (toSales && !toCs) { base = ROUTE.SALES; baseWhy = 'セールス宛てに届いた'; }
        // 両方に届いたものは、途中でこちらから返信した側（いちばん新しい返信）を手がかりにする
        var replier = list.filter(function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; }).pop();
        if (!base && replier) {
          base = replier.fromKind === SENDER_KIND.CS ? ROUTE.CS : ROUTE.SALES;
          baseWhy = (base === ROUTE.CS ? 'CS' : 'セールス') + 'が返信しているスレッド';
        }
      }
      if (cs && sales) {
        // 混ざっていても、こちらの誰かがもう返信していれば、最後に返信した人の側（CS／セールス）で受け持つ
        var mixedBy = list.filter(function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; }).pop();
        var mixed = 'CS の話題（「' + cs + '」）とセールスの話題（「' + sales + '」）が混ざっている';
        if (mixedBy) {
          route = mixedBy.fromKind === SENDER_KIND.CS ? ROUTE.CS : ROUTE.SALES;
          reason = mixed + '。最後に返信した' + (route === ROUTE.CS ? ' CS ' : 'セールス') + 'へ';
        } else { route = ROUTE.CHECK; reason = mixed; }
      }
      else if (cs) { route = ROUTE.CS; reason = '「' + cs + '」' + (base && base !== ROUTE.CS ? '（' + baseWhy + '。言葉で CS へ）' : ''); }
      else if (sales) { route = ROUTE.SALES; reason = '「' + sales + '」' + (base && base !== ROUTE.SALES ? '（' + baseWhy + '。言葉でセールスへ）' : ''); }
      else if (base) { route = base; reason = baseWhy; }
      else { route = ROUTE.CHECK; reason = 'CS かセールスか決められない'; }
      if (!f.company) {
        // フリーメールからで会社がわからないものは、誰の話か決められないので要確認。
        // 会社のドメインからなら、まだ取引のない見込み客のこともあるので、行き先はそのままにする
        var fromFree = external.some(function (m) { return addressIn_(m.fromEmail, free); });
        if (fromFree && route !== ROUTE.CHECK) {
          route = ROUTE.CHECK; reason = 'フリーメールからで会社が特定できない（ルールでは ' + reason + '）';
        } else {
          reason += '（会社は特定できていない）';
        }
      }
    }

    // 担当：CS なら最後に返信した CS の人、セールスなら最後に送ったセールスの人
    var owner = '', ownerBy = '';
    var side = route === ROUTE.CS ? 'CS' : (route === ROUTE.SALES || route === ROUTE.APPLY) ? 'SALES' : '';
    for (var i = list.length - 1; i >= 0 && !owner; i--) {
      var who = replierOf_(list[i]);
      if (who && who.side === side && !gone[who.name]) { owner = who.name; ownerBy = 'このスレッドで返信した人'; }
    }
    // 返信した人がいなければ、先方のメールの宛名（書き出しの「○○様」）
    for (i = list.length - 1; i >= 0 && !owner && side; i--) {
      if (list[i].fromKind !== SENDER_KIND.EXTERNAL) continue;
      var to = addresseeOf_(list[i].excerpt, ctx.members);
      if (to && !gone[to.name] && (side === 'CS' ? to.role === 'CS' : to.role === 'セールス')) { owner = to.name; ownerBy = '先方のメールの宛名'; }
    }

    // 会社がわからず代理店だけわかるものは、代理店の名前を出す（代理店そのものとのやり取りのことが多い）
    if (!f.company && f.agency) { f.company = { name: f.agency.name }; f.companyBy = '代理店（エンドの会社は未特定）'; }

    return {
      threadId: t.threadId, lastDate: t.lastDate, subject: t.subject, route: route, reason: reason,
      company: f.company ? f.company.name : '', companyBy: f.companyBy, agency: f.agency ? f.agency.name : '',
      owner: owner, ownerBy: ownerBy, side: side, lastKind: t.lastKind, externalWrote: !!lastExternal, excerpt: t.lastExcerpt,
      groups: t.groups
    };
  });

  // 担当が決まらないものは、同じ会社のほかのやり取りで最後に返信した人（CS なら CS、セールスならセールス）、
  // それもなければ（セールスの行は）Zoho 商談の担当にする
  var history = {};
  found.forEach(function (f) {
    if (!f.company) return;
    var key = nameKey(f.company.name);
    f.list.forEach(function (m) {
      var who = replierOf_(m);
      if (!who || gone[who.name]) return;
      var h = history[key + '|' + who.side];
      if (!h || String(m.date) >= h.date) history[key + '|' + who.side] = { name: who.name, date: String(m.date) };
    });
  });
  var deals = ctx.dealOwners || {};
  out.forEach(function (o) {
    if (o.owner || !o.side || !o.company || o.companyBy.indexOf('代理店') === 0) return;
    var key = nameKey(o.company);
    var h = history[key + '|' + o.side];
    if (h) { o.owner = h.name; o.ownerBy = '同じ会社のほかのやり取りで返信した人（' + h.date.slice(0, 10) + '）'; return; }
    if (o.side === 'SALES' && deals[key] && !gone[deals[key]]) { o.owner = deals[key]; o.ownerBy = 'Zoho 商談の担当'; }
  });
  // CS の行で、それでも担当が決まらないものは、担当できる CS に順番に割り振る（同じスレッドはいつも同じ人）
  var csNames = ctx.members.filter(function (m) { return m.role === 'CS' && m.name && !gone[m.name]; })
    .map(function (m) { return m.name; }).sort();
  out.forEach(function (o) {
    if (o.owner || o.side !== 'CS' || !csNames.length) return;
    o.owner = csNames[stableHash_(o.threadId) % csNames.length]; o.ownerBy = '順番に割り振り';
  });
  out.forEach(function (o) { delete o.side; });
  return out;

  /** メッセージを送った CS・セールスの人（設定_メンバー）。CS はグループのアドレスから送るので署名で見分ける。 */
  function replierOf_(m) {
    var mem = memberByEmail[String(m.fromEmail).toLowerCase()];
    if (m.fromKind === SENDER_KIND.CS) {
      var name = (mem && mem.role === 'CS') ? mem.name
        : csNameFromText(m.excerpt + ' ' + (m.signature || ''), R['CSの署名'], ctx.members.filter(function (x) { return x.role === 'CS'; }));
      return name ? { side: 'CS', name: name } : null;
    }
    if (m.fromKind === SENDER_KIND.SALES && mem) return { side: 'SALES', name: mem.name };
    return null;
  }
}

// ---- ドメインから会社を決める ----

/** 文中のメールアドレスのドメイン（小文字、重なりなし）。 */
function mentionedDomains_(text) {
  var seen = {}, out = [];
  String(text || '').replace(/[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g, function (all, d) {
    d = d.toLowerCase();
    if (!seen[d]) { seen[d] = true; out.push(d); }
    return all;
  });
  return out;
}

/** 抜粋の終わり（「…」の前）で切れたアドレスのドメインの部分。6文字以上のものだけ。 */
function cutDomainPrefixes_(text) {
  var out = [];
  String(text || '').replace(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]{6,})…/g, function (all, d) { out.push(d.toLowerCase()); return all; });
  return out;
}

/** ドメインのうち、会社の名前にあたる部分（例：mail.kakuu-shoji.co.jp → kakuushoji）。 */
function domainLabel_(domain) {
  var parts = String(domain || '').toLowerCase().split('.');
  // 末尾の co.jp・com などを外し、残りのいちばん右（www・mail などなら、その左）
  while (parts.length > 1 && /^(jp|com|net|org|co|or|ne|ac|go|ed|lg|gr|biz|info|inc|tokyo|osaka|io|ai|tech|work|group|asia|example)$/.test(parts[parts.length - 1])) parts.pop();
  var label = parts[parts.length - 1] || '';
  if (/^(www|mail|mx|smtp)$/.test(label) && parts.length > 1) label = parts[parts.length - 2];
  return label.replace(/[^a-z0-9]/g, '');
}

var KANA_ROMAJI_ = {
  'キャ': 'kya', 'キュ': 'kyu', 'キョ': 'kyo', 'シャ': 'sha', 'シュ': 'shu', 'ショ': 'sho', 'チャ': 'cha', 'チュ': 'chu', 'チョ': 'cho',
  'ニャ': 'nya', 'ニュ': 'nyu', 'ニョ': 'nyo', 'ヒャ': 'hya', 'ヒュ': 'hyu', 'ヒョ': 'hyo', 'ミャ': 'mya', 'ミュ': 'myu', 'ミョ': 'myo',
  'リャ': 'rya', 'リュ': 'ryu', 'リョ': 'ryo', 'ギャ': 'gya', 'ギュ': 'gyu', 'ギョ': 'gyo', 'ジャ': 'ja', 'ジュ': 'ju', 'ジョ': 'jo',
  'ビャ': 'bya', 'ビュ': 'byu', 'ビョ': 'byo', 'ピャ': 'pya', 'ピュ': 'pyu', 'ピョ': 'pyo', 'ティ': 'ti', 'ディ': 'di', 'ファ': 'fa',
  'フィ': 'fi', 'フェ': 'fe', 'フォ': 'fo', 'ウィ': 'wi', 'ウェ': 'we', 'ウォ': 'wo', 'ヴァ': 'va', 'ヴィ': 'vi', 'ヴェ': 've', 'ヴォ': 'vo',
  'シェ': 'she', 'ジェ': 'je', 'チェ': 'che', 'デュ': 'dyu', 'トゥ': 'tu',
  'ア': 'a', 'イ': 'i', 'ウ': 'u', 'エ': 'e', 'オ': 'o', 'カ': 'ka', 'キ': 'ki', 'ク': 'ku', 'ケ': 'ke', 'コ': 'ko',
  'サ': 'sa', 'シ': 'shi', 'ス': 'su', 'セ': 'se', 'ソ': 'so', 'タ': 'ta', 'チ': 'chi', 'ツ': 'tsu', 'テ': 'te', 'ト': 'to',
  'ナ': 'na', 'ニ': 'ni', 'ヌ': 'nu', 'ネ': 'ne', 'ノ': 'no', 'ハ': 'ha', 'ヒ': 'hi', 'フ': 'fu', 'ヘ': 'he', 'ホ': 'ho',
  'マ': 'ma', 'ミ': 'mi', 'ム': 'mu', 'メ': 'me', 'モ': 'mo', 'ヤ': 'ya', 'ユ': 'yu', 'ヨ': 'yo',
  'ラ': 'ra', 'リ': 'ri', 'ル': 'ru', 'レ': 're', 'ロ': 'ro', 'ワ': 'wa', 'ヲ': 'o', 'ン': 'n',
  'ガ': 'ga', 'ギ': 'gi', 'グ': 'gu', 'ゲ': 'ge', 'ゴ': 'go', 'ザ': 'za', 'ジ': 'ji', 'ズ': 'zu', 'ゼ': 'ze', 'ゾ': 'zo',
  'ダ': 'da', 'ヂ': 'ji', 'ヅ': 'zu', 'デ': 'de', 'ド': 'do', 'バ': 'ba', 'ビ': 'bi', 'ブ': 'bu', 'ベ': 'be', 'ボ': 'bo',
  'パ': 'pa', 'ピ': 'pi', 'プ': 'pu', 'ペ': 'pe', 'ポ': 'po', 'ヴ': 'vu', 'ァ': 'a', 'ィ': 'i', 'ゥ': 'u', 'ェ': 'e', 'ォ': 'o'
};

/** カタカナと英字の名前をローマ字にする（ッは次の子音を重ね、ーは落とす）。ほかの文字（漢字など）があれば ''。 */
function kanaToRomaji_(name) {
  var s = String(name || ''), out = '', i = 0;
  while (i < s.length) {
    var two = s.substr(i, 2), one = s.charAt(i);
    if (KANA_ROMAJI_[two]) { out += KANA_ROMAJI_[two]; i += 2; continue; }
    if (one === 'ッ') { var nx = KANA_ROMAJI_[s.substr(i + 1, 2)] || KANA_ROMAJI_[s.charAt(i + 1)] || ''; out += nx.charAt(0); i++; continue; }
    if (one === 'ー') { i++; continue; }
    if (KANA_ROMAJI_[one]) { out += KANA_ROMAJI_[one]; i++; continue; }
    if (/[a-z0-9]/.test(one)) { out += one; i++; continue; }
    return '';
  }
  return out;
}

/**
 * 読みの比べ方：ローマ字の書き方の違い（c/k、l/r、v/b、shi/si、chi/ti、tsu/tu、fu/hu、ji/zi など）を寄せ、
 * 母音を落として子音の並びだけにする（例：「kakuureal」と「kakuuriaru」→ どちらも「kkrr」）。
 */
function soundKey_(s) {
  return String(s || '').toLowerCase()
    .replace(/ph/g, 'h').replace(/sh/g, 's').replace(/ch/g, 't').replace(/ts/g, 't').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/q/g, 'k').replace(/x/g, 'ks').replace(/l/g, 'r').replace(/v/g, 'b').replace(/f/g, 'h').replace(/j/g, 'z')
    .replace(/([^aeiouy])\1+/g, '$1').replace(/[aeiouy]/g, '');
}

/**
 * ドメインの名前に合う会社（辞書から）。英字の名前が同じなら「英字」、カタカナの読みの子音の並びが同じなら「読み（推定）」。
 * 読みでの一致は取り違えを避けるため、ドメインの名前が6文字以上・子音が4つ以上で、合う会社が1社だけのときにする。
 * @param {string} domain
 * @param {Array<{key:string}>} dict buildCompanyDictionary の結果
 * @return {?{company:Object, how:string}}
 */
function companyByDomainName(domain, dict) {
  var label = domainLabel_(domain);
  if (label.length < 3) return null;
  var latin = (dict || []).filter(function (d) {
    var k = String(d.key);
    return /^[a-z0-9]{3,}$/.test(k) && k === label;
  });
  if (latin.length === 1) return { company: latin[0], how: '英字' };
  var lk = soundKey_(label);
  if (label.length < 6 || lk.length < 4) return null;
  var byKana = (dict || []).filter(function (d) {
    var r = kanaToRomaji_(String(d.key));
    return r && soundKey_(r) === lk;
  });
  return byKana.length === 1 ? { company: byKana[0], how: '読み（推定）' } : null;
}

// ---- 署名などの手がかりから会社を決める ----

/**
 * 会社名の辞書で決められなかったスレッドの会社を、手がかり（companyHints）から決める。
 *  1. 手がかりの名前が辞書の会社と同じ（法人格・空白を除いて一致）なら、その会社
 *  2. 辞書にない会社（見込み客など）：先方が書いたメールの手がかり → 件名 → こちらが送ったメールの宛名、の順に、
 *     自社名（設定_振り分けの「会社名にしない言葉」）と代理店を除いた最初の名前
 *     こちらが送ったメールからは、法人格つきの名前だけを使う（「○○の△△です」はこちらの名乗りなので）
 * @param {string} subject
 * @param {Array<Object>} list スレッドのメッセージ（古い順）{fromKind, companyHints}
 * @param {Object} ctx routeThreads の ctx（companies, rules, agencyIndex）
 * @return {?{company:{name:string}, by:string}}
 */
function companyFromHints(subject, list, ctx) {
  var stop = {};
  (ctx.rules['会社名にしない言葉'] || []).forEach(function (w) { stop[nameKey(w)] = true; });
  var agencies = ctx.agencyIndex || {};
  var byKey = {};
  (ctx.companies || []).forEach(function (d) { byKey[d.key] = d; });
  var hasForm = function (n) { return nameKey(n) !== cleanText(n).replace(/[\s・.,、。'"「」『』]/g, '').toLowerCase(); };
  var groups = [];
  // 先方の新しいメールから。送り主の表示名（「ミナト商事株式会社 山田」）を本文の手がかりより先に
  list.slice().reverse().forEach(function (m) {
    if (m.fromKind !== SENDER_KIND.EXTERNAL) return;
    var fromName = companyHints(m.fromName || '').map(function (h) { return h.name; });
    groups.push({ from: 'ext', names: fromName.concat(String(m.companyHints || '').split('、')) });
  });
  // フォームの通知（LP・お問い合わせ。送信元は noreply など自動）の「会社名」欄
  list.slice().reverse().forEach(function (m) {
    if (m.fromKind === SENDER_KIND.AUTO) groups.push({ from: 'auto', names: String(m.companyHints || '').split('、') });
  });
  groups.push({ from: 'subject', names: companyHints(subject).map(function (h) { return h.name; }) });
  // こちらから送ったメール（宛名・引用されたお客様の署名）。辞書の会社と同じ名前なら法人格がなくても使う
  list.slice().reverse().forEach(function (m) {
    if (m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES) {
      groups.push({ from: 'ours', names: String(m.companyHints || '').split('、') });
    }
  });
  var stopKeys = Object.keys(stop);
  // 自社名で始まる名前（「株式会社（自社名）の山川」「（自社名）海野」）も使わない。短すぎる言葉は前方一致にしない
  var stopped = function (k) {
    return stopKeys.some(function (w) { return k === w || (w.length >= 3 && k.indexOf(w) === 0); });
  };
  var usable = function (n) { var k = nameKey(n); return k.length >= 2 && !stopped(k) && !agencies[k]; };
  // 後ろについた人の名前（「株式会社ミナトの山田」）を落とす
  var trimPerson = function (n) { return String(n).replace(/の[一-龥]{1,4}$/, ''); };
  // 辞書にない会社として出すのは、法人格つきの名前か、カタカナ・英字3文字以上の名前だけ
  // （漢字だけの短い言葉は「参加者」のように会社名でないことが多い）
  var looksLikeCompany = function (n) {
    // ひらがなの入った名前（文の一部を拾ったもの）は使わない
    if (/[ぁ-ん]/.test(stripLegalForms(n))) return false;
    return hasForm(n) || /^[ァ-ヶーA-Za-z0-9&＆・ ]{3,}$/.test(cleanText(n));
  };
  // 1. 辞書の会社と同じ名前
  for (var i = 0; i < groups.length; i++) {
    for (var j = 0; j < groups[i].names.length; j++) {
      var n = groups[i].names[j];
      var hit = n && usable(n) && (byKey[nameKey(n)] || byKey[nameKey(trimPerson(n))]);
      if (hit) return { company: hit, by: '署名など（' + n + '）' };
    }
  }
  // 2. 辞書にない会社。こちらから送ったメールの名前は法人格つきだけ。
  //    フォームの通知（LP・お問い合わせ）のいちばん初めの名前は「会社名」欄なので、法人格がなくても使う（「ミナト電力サービス」など）
  for (i = 0; i < groups.length; i++) {
    for (j = 0; j < groups[i].names.length; j++) {
      n = groups[i].names[j];
      n = n ? trimPerson(n) : n;
      if (!n || !usable(n)) continue;
      if (groups[i].from === 'ours' && !hasForm(n)) continue;
      var formField = groups[i].from === 'auto' && j === 0 && !/[ぁ-ん]/.test(stripLegalForms(n)) && nameKey(n).length >= 3;
      if (formField || looksLikeCompany(n)) return { company: { name: n }, by: '署名など・未登録の会社（' + n + '）' };
    }
  }
  return null;
}

/**
 * 文中の代理店の名前（設定_代理店の名前と別名）。終わりの1文字が違う書き間違いも、7文字以上なら当てる。
 * 英字だけの名前は、ほかの英単語の一部に当たらないよう、単語として出てきたときだけ。
 * @param {string} text
 * @param {Object<string,{id,name}>} agencyIndex buildAgencyIndex の結果
 * @return {?{id:string, name:string}}
 */
function agencyInText(text, agencyIndex) {
  var raw = cleanText(text).toLowerCase();
  var keyText = nameKey(text);
  if (!keyText) return null;
  var keys = Object.keys(agencyIndex || {}).filter(function (k) { return k.length >= 4; })
    .sort(function (a, b) { return b.length - a.length; });
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (/^[a-z0-9&]+$/.test(k)) {
      if (new RegExp('(^|[^a-z0-9])' + k.replace(/&/g, '\\&') + '([^a-z0-9]|$)').test(raw)) return agencyIndex[k];
    } else if (keyText.indexOf(k) >= 0 || (k.length >= 7 && keyText.indexOf(k.slice(0, -1)) >= 0)) {
      return agencyIndex[k];
    }
  }
  return null;
}

// ---- 人の直し（画面の「直す」から。入力_振り分けの修正・入力_ドメインの会社） ----

/** 人が直せる項目。入力_振り分けの修正の「項目」列の言葉。 */
var ROUTE_FIX_FIELD = { ROUTE: '行き先', COMPANY: '会社', OWNER: '担当' };

/**
 * 入力_振り分けの修正の行から、スレッドごと・項目ごとにいちばん新しい直しを選ぶ。
 * @param {Array<Array>} rows [日時, スレッドID, 項目, 値, だれ, メモ]
 * @return {Object<string, Object<string, {value:string, by:string, at:string}>>} スレッドID → 項目 → 直し
 */
function latestRouteFixes(rows) {
  var out = {};
  rows.forEach(function (r) {
    var at = normalizeDateTime(r[0]), id = String(r[1] || ''), field = String(r[2] || '').trim();
    if (!id || !field) return;
    var byField = out[id] = out[id] || {};
    if (!byField[field] || at >= byField[field].at) byField[field] = { value: String(r[3] == null ? '' : r[3]).trim(), by: String(r[4] || ''), at: at };
  });
  return out;
}

/**
 * 入力_ドメインの会社の行から、ドメイン → 会社 を作る（新しい行が勝つ。会社が空なら覚えたのを消す）。
 * @param {Array<Array>} rows [日時, ドメイン, 会社, だれ, 元のスレッド]
 */
function knownDomainsFrom(rows) {
  var latest = {};
  rows.forEach(function (r) {
    var at = normalizeDateTime(r[0]), d = String(r[1] || '').trim().toLowerCase();
    if (d && (!latest[d] || at >= latest[d].at)) latest[d] = { at: at, company: String(r[2] || '').trim() };
  });
  var out = {};
  Object.keys(latest).forEach(function (d) { if (latest[d].company) out[d] = latest[d].company; });
  return out;
}

/**
 * 振り分けの1件に人の直しを当てる。行き先・会社・担当を上書きし、fixed に「何をだれが直したか」を入れる。
 * 理由（reason）は自動の理由のまま残す（同じ直しを何度当てても同じ結果になる）。
 * @param {Object} r routeThreads の1件
 * @param {?Object<string,{value,by,at}>} fix latestRouteFixes の1スレッド分
 */
function applyRouteFix(r, fix) {
  var out = Object.assign({}, r, { fixed: '' });
  if (!fix) return out;
  var notes = [];
  var f = fix[ROUTE_FIX_FIELD.ROUTE];
  if (f && f.value) { out.route = f.value; notes.push('行き先（' + f.by + '）'); }
  f = fix[ROUTE_FIX_FIELD.COMPANY];
  if (f && f.value) { out.company = f.value; out.companyBy = '人が決めた'; notes.push('会社（' + f.by + '）'); }
  f = fix[ROUTE_FIX_FIELD.OWNER];
  if (f && f.value) { out.owner = f.value; out.ownerBy = '人が決めた'; notes.push('担当（' + f.by + '）'); }
  out.fixed = notes.join('、');
  return out;
}

/**
 * 直してよいか（§24.2）。CS・管理者はすべて、セールスはセールスと要確認の行だけ。
 * @param {string} role
 * @param {string} route
 */
function canFixRoute(role, route) {
  if (role === '管理者' || role === 'CS') return true;
  if (role === 'セールス') return route === ROUTE.SALES || route === ROUTE.CHECK;
  return false;
}

// ===== RouteTab.js =====
/**
 * 手順6：振り分けの結果を CSボードの「データ_振り分け」に書き出す。
 * あわせて、CS に結果を確かめてもらう「振り分けの確認」シート（別ファイル）を作り、集計する。
 */

var ROUTE_HEADER = [
  'スレッドID (thread_id)', '最後 (last_date)', '件名 (subject)', '行き先 (route)', '理由 (reason)',
  '会社 (company)', '会社の手がかり (company_by)', '代理店 (agency)', '担当 (owner)', '最後の区分 (last_kind)',
  '外部が書いた (external_wrote)', '最新の抜粋 (excerpt)', '届いたグループ (groups)', '人が直した (fixed)',
  '担当の手がかり (owner_by)'
];

var ROUTE_FIX_HEADER = ['日時 (at)', 'スレッドID (thread_id)', '項目 (field)', '値 (value)', 'だれ (by)', 'メモ (note)'];
var DOMAIN_COMPANY_HEADER = ['日時 (at)', 'ドメイン (domain)', '会社 (company)', 'だれ (by)', '元のスレッド (thread_id)'];

/** 入力_振り分けの修正（タブがなければ空）。 */
function routeFixes_() {
  return latestRouteFixes(hasTab_(SHEETS.ROUTE_FIXES) ? displayRows_(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER.length) : []);
}

/** 入力_ドメインの会社（タブがなければ空）。 */
function knownDomains_() {
  return knownDomainsFrom(hasTab_(SHEETS.DOMAIN_COMPANIES) ? displayRows_(SHEETS.DOMAIN_COMPANIES, DOMAIN_COMPANY_HEADER.length) : []);
}

/**
 * Zoho 商談の担当（会社の照合キー → 設定_メンバーの氏名）。同じ会社の商談が複数あれば、更新日が新しいもの。
 * Zoho は「山川 花子」のように空白入りなので、空白を除いて設定_メンバーの氏名と合わせる。
 */
function dealOwners_() {
  // Zoho 商談（約1,000行）は週1回しか変わらないので、商談のタブが変わるまで覚えておく（メンバーの変更は10分で効く）
  var props = PropertiesService.getScriptProperties().getProperties();
  return webCache_('dealOwners|' + tabsVersion(props, [SHEETS.ZOHO_DEALS]), 600, dealOwnersRead_);
}

function dealOwnersRead_() {
  if (!hasTab_(SHEETS.ZOHO_DEALS)) return {};
  var members = {};
  activeMembers_().forEach(function (m) { members[cleanText(m.name).replace(/\s+/g, '')] = m.name; });
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };
  var latest = {};
  readTable_(SHEETS.ZOHO_DEALS).forEach(function (r) {
    var key = nameKey(r[D('company')]), name = members[cleanText(r[D('owner')]).replace(/\s+/g, '')];
    var updated = String(r[D('updated')] instanceof Date ? r[D('updated')].getTime() : r[D('updated')]);
    if (key && name && (!latest[key] || updated >= latest[key].updated)) latest[key] = { name: name, updated: updated };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { out[k] = latest[k].name; });
  return out;
}

/** 会社名の辞書：契約・ヨミ・受注に加えて、Zoho の取引先と商談（見込み客）の会社名も使う。 */
var COMPANY_NAMES_KEY_ = 'companyNames';

/**
 * 辞書のもとの会社名（重なりなし）。5つのタブ（約3,000行）を読むので、6時間覚えておく。
 * 受注・請求・Zoho・契約・ヨミを書き直したとき（replaceDataTab_）に捨てて、次に使うときに作り直す。
 */
function companyNames_() {
  return webCache_(COMPANY_NAMES_KEY_, 21600, function () {
    var seen = {}, out = [];
    [].concat(
      columnValues_(SHEETS.CONTRACTS, CONTRACT_HEADER, 'company'),
      columnValues_(SHEETS.YOMI, YOMI_HEADER, 'company'),
      columnValues_(SHEETS.ORDERS, ORDER_HEADER, 'company'),
      columnValues_(SHEETS.ZOHO_ACCOUNTS, ZOHO_ACCOUNT_HEADER, 'company'),
      columnValues_(SHEETS.ZOHO_DEALS, ZOHO_DEAL_HEADER, 'company')
    ).forEach(function (n) { n = String(n).trim(); if (n && !seen[n]) { seen[n] = true; out.push(n); } });
    return out;
  });
}

function companyDictionary_(agencies) {
  return buildCompanyDictionary(companyNames_(), agencies || getAgencyIndex());
}

/** 振り分けの1件を、データ_振り分けの1行にする。 */
function routeRow_(x) {
  return [x.threadId, x.lastDate, x.subject, x.route, x.reason, x.company, x.companyBy, x.agency, x.owner,
    x.lastKind, x.externalWrote, x.excerpt, x.groups, x.fixed || '', x.ownerBy || ''];
}

/** 設定_代理店の「メールのドメイン」から、ドメイン → 代理店 の対応を作る。 */
function agencyByDomain_() {
  var out = {};
  readTable_(SHEETS.AGENCIES).forEach(function (r) {
    var id = String(r[0] || '').trim(), name = String(r[1] || '').trim();
    if (!id || !name) return;
    String(r[3] || '').split(/[、,\s]+/).forEach(function (d) {
      d = d.trim().toLowerCase();
      if (d && !out[d]) out[d] = { id: id, name: name };
    });
  });
  return out;
}

/** 有効なメンバー（設定_メンバー）。 */
function activeMembers_() {
  return readTable_(SHEETS.MEMBERS).filter(function (r) {
    return r[3] === true || String(r[3]).toUpperCase() === 'TRUE';
  }).map(function (r) {
    // 担当の終了日（退職・異動の日）。この日を過ぎたら、新しく担当を振らない
    var until = r[4] instanceof Date ? Utilities.formatDate(r[4], boardTimeZone_(), 'yyyy-MM-dd') : normalizeDateCell(r[4], boardTimeZone_());
    return { email: String(r[0]).trim().toLowerCase(), name: String(r[1] || '').trim(), role: String(r[2] || '').trim(),
             until: until || '', kana: String(r[5] || '').trim() };
  });
}

/** データのタブから、指定した見出しの列の値を集める（タブがなければ空）。 */
function columnValues_(sheetName, header, key) {
  if (!hasTab_(sheetName)) return [];
  var i = headerIndex(header, key);
  return readTable_(sheetName).map(function (r) { return String(r[i] || ''); }).filter(function (v) { return v; });
}

function buildRouteTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var list = function (key) {
      return String(settings[key] || '').split(/[,、\s]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(function (s) { return s; });
    };
    var agencies = getAgencyIndex();

    var ctx = {
      rules: routeRulesFrom(readTable_(SHEETS.ROUTE_RULES)),
      csGroups: list('CSのグループアドレス'),
      salesGroups: list('セールスのグループアドレス'),
      members: activeMembers_(),
      today: Utilities.formatDate(new Date(), boardTimeZone_(settings), 'yyyy-MM-dd'),
      agencyByDomain: agencyByDomain_(),
      companies: companyDictionary_(agencies),
      agencyIndex: agencies,
      dealOwners: dealOwners_(),
      knownDomains: knownDomains_()
    };

    var T = function (k) { return headerIndex(THREAD_HEADER, k); };
    var threadRows = displayRows_(SHEETS.THREADS, THREAD_HEADER.length);
    var threads = threadRows.map(function (r) {
      return {
        threadId: r[T('thread_id')], subject: r[T('subject')], lastDate: normalizeDateTime(r[T('last_date')]),
        starterKind: r[T('starter_kind')], lastKind: r[T('last_kind')], externalDomains: r[T('external_domains')],
        groups: r[T('groups')], excludeReason: r[T('excluded')], lastExcerpt: r[T('excerpt')]
      };
    });
    var M = function (k) { return headerIndex(MAIL_HEADER, k); };
    var msgs = displayRows_(SHEETS.MAILS, MAIL_HEADER.length).map(function (r) {
      return {
        threadId: r[M('thread_id')], date: normalizeDateTime(r[M('date')]), fromEmail: r[M('from_email')],
        fromName: r[M('from_name')], fromKind: r[M('from_kind')], subject: r[M('subject')],
        externalDomains: r[M('external_domains')], groups: r[M('groups')], excluded: r[M('excluded')], excerpt: r[M('excerpt')],
        companyHints: r[M('company_hints')], signature: r[M('signature')], ownText: r[M('own_text')]
      };
    });

    var fixes = routeFixes_();
    var routed = routeThreads(threads, msgs, ctx).map(function (x) { return applyRouteFix(x, fixes[x.threadId]); });
    var rows = routed.map(routeRow_);
    replaceTextTab_(SHEETS.ROUTES, ROUTE_HEADER, rows);

    var count = {};
    routed.forEach(function (x) { count[x.route] = (count[x.route] || 0) + 1; });
    var parts = Object.keys(ROUTE).map(function (k) { return ROUTE[k] + ' ' + (count[ROUTE[k]] || 0); });
    var msg = '振り分け ' + rows.length + 'スレッド（' + parts.join('、') + '）';
    var pitches = routed.filter(function (x) { return /^フォームからの営業メール/.test(x.reason); }).length;
    if (pitches) msg += '。うちフォームからの営業メール ' + pitches + '件は対応不要にした';
    log_('振り分け', 'OK', rows.length, msg);
    return msg;
  });
}

/** CSボードのタブを、見えている文字のまま読む（日時を日付型にしない）。 */
function displayRows_(sheetName, width) {
  // 1回の実行のあいだは、読んだ中身を覚えて使い回す（振り分け → やること → 受注シートへの反映 で、データ_メールを何度も読まないため）。
  // そのタブに書いたら touchBoard_ が捨てる
  var memoKey = sheetName + '|' + width;
  if (RUN_ROWS_[memoKey]) return RUN_ROWS_[memoKey].slice();
  var sh = board_().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = displayBlock_(sh, 2, sh.getLastRow() - 1, width).filter(function (r) { return r[0]; });
  RUN_ROWS_[memoKey] = rows;
  return rows.slice();
}

/** displayRows_ が1回の実行のあいだ覚えておく中身（タブ名|列の数 → 行）。 */
var RUN_ROWS_ = {};

/** そのタブについて覚えた中身を捨てる（書いたあと。名前がなければ全部）。 */
function forgetRunRows(sheetName) {
  Object.keys(RUN_ROWS_).forEach(function (k) {
    if (!sheetName || k.indexOf(sheetName + '|') === 0) delete RUN_ROWS_[k];
  });
}

// ---- 振り分けの確認（CS に結果を見てもらう） ----

var ROUTE_CHECK_KEY_ = 'ROUTE_CHECK_SHEET_ID';
var ROUTE_CHECK_HEADER_ = ['スレッドID', '最後', '件名', '会社', '最新の抜粋', 'ルールの行き先', 'ルールの理由',
  '合っている？', '正しい行き先（違うときだけ）', 'メモ'];

/**
 * 直近 days 日のスレッドの振り分け結果を、別のスプレッドシートに書き出す。
 * CS（設定_メンバーの立場が CS）と管理者を編集者にする。CSボード本体の権限は変えない。
 */
function createRouteCheckSheet(days) {
  var settings = getGeneralSettings();
  var tz = boardTimeZone_(settings);
  days = Number(days || settings['振り分けの確認の日数'] || 7);
  var since = Utilities.formatDate(new Date(Date.now() - days * 86400000), tz, 'yyyy-MM-dd HH:mm');
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var rows = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length)
    .filter(function (r) { return normalizeDateTime(r[R('last_date')]) >= since; })
    .map(function (r) {
      return [r[R('thread_id')], r[R('last_date')], r[R('subject')], r[R('company')], r[R('excerpt')],
        r[R('route')], r[R('reason')], '', '', ''];
    });
  if (!rows.length) return '直近 ' + days + '日のスレッドがありません';

  var title = 'CSボード 振り分けの確認 ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var ss = SpreadsheetApp.create(title);
  var sh = ss.getSheets()[0].setName('確認');
  sh.getRange(1, 1, 1, ROUTE_CHECK_HEADER_.length).setValues([ROUTE_CHECK_HEADER_]).setFontWeight('bold');
  sh.getRange(2, 1, rows.length, ROUTE_CHECK_HEADER_.length).setNumberFormat('@').setValues(safeRows_(rows));
  sh.setFrozenRows(1);
  sh.getRange(2, 8, rows.length, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['合っている', '違う'], true).build());
  sh.getRange(2, 9, rows.length, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(ROUTE).map(function (k) { return ROUTE[k]; }), true).build());
  sh.hideColumns(1);
  sh.setColumnWidth(3, 260); sh.setColumnWidth(5, 420); sh.setColumnWidth(7, 260);
  sh.getRange(2, 5, rows.length, 1).setWrap(true);

  var editors = activeMembers_().filter(function (m) { return m.role === 'CS' || m.role === '管理者'; })
    .map(function (m) { return m.email; });
  if (editors.length) ss.addEditors(editors);
  PropertiesService.getScriptProperties().setProperty(ROUTE_CHECK_KEY_, ss.getId());
  var msg = '振り分けの確認シートを作りました（' + rows.length + 'スレッド、直近' + days + '日）：' + ss.getUrl() +
    '　CS と管理者を編集者にしました';
  log_('振り分けの確認', 'OK', rows.length, msg);
  return msg;
}

/**
 * 振り分けの確認シートの印を集計する（一致率と、要確認に回った割合）。
 * @return {{labeled:number, agree:number, checkShare:number, mistakes:Object}} と表示用の文
 */
function summarizeRouteCheck_(rows) {
  var labeled = 0, agree = 0, check = 0, total = rows.length, mistakes = {};
  rows.forEach(function (r) {
    var rule = r[5], mark = r[7], right = r[8];
    if (rule === ROUTE.CHECK) check++;
    if (mark !== '合っている' && mark !== '違う') return;
    labeled++;
    if (mark === '合っている') { agree++; return; }
    var k = rule + ' → ' + (right || '（正しい行き先の記入なし）');
    mistakes[k] = (mistakes[k] || 0) + 1;
  });
  return { total: total, labeled: labeled, agree: agree, check: check, mistakes: mistakes };
}

function summarizeRouteCheck() {
  var id = PropertiesService.getScriptProperties().getProperty(ROUTE_CHECK_KEY_);
  if (!id) return 'まだ振り分けの確認シートを作っていません';
  var sh = SpreadsheetApp.openById(id).getSheetByName('確認');
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ROUTE_CHECK_HEADER_.length).getDisplayValues() : [];
  var s = summarizeRouteCheck_(rows);
  var pct = function (a, b) { return b ? Math.round(a * 1000 / b) / 10 + '%' : '—'; };
  var top = Object.keys(s.mistakes).sort(function (a, b) { return s.mistakes[b] - s.mistakes[a]; })
    .slice(0, 5).map(function (k) { return k + ' ' + s.mistakes[k] + '件'; });
  var msg = '振り分けの確認：' + s.labeled + '/' + s.total + 'スレッドに印。一致率 ' + pct(s.agree, s.labeled) +
    '、要確認に回った割合 ' + pct(s.check, s.total) + (top.length ? '。多い間違い：' + top.join('、') : '');
  log_('振り分けの確認', 'OK', s.labeled, msg);
  return msg;
}

// ===== Schedule.js =====
/**
 * 定期実行。メールは数分おき、決定報告は平日の日中に10分おきなど、シート（受注・請求・Zoho・契約・ヨミ）は数時間おきに動かす。
 * 間隔は設定_全般で決める。処理ログには失敗だけを残し、直近の結果は「自動実行の状態」で見る。
 *
 * 負荷の目安（5分おき）：1日288回。新しいメールがない回は Gmail の一覧を1回見るだけで数秒で終わる。
 * Google Workspace の定期実行の上限（1日あたりの合計実行時間）に対して十分に小さい。
 */

var SCHEDULE_HANDLERS_ = ['scheduledMail', 'scheduledSheets', 'scheduledDecisions'];
var MAIL_MINUTES_ALLOWED_ = [1, 5, 10, 15, 30];
var SHEET_HOURS_ALLOWED_ = [1, 2, 4, 6, 8, 12];

/** 定期実行から呼ばれる：メールの取り込み。 */
function scheduledMail() {
  runScheduled_('mail', 'メールの取り込み', function () {
    var r = importMail();
    // 新しいメールが入ったときだけ、振り分けをやり直す
    if (/^メール [1-9]\d*件を取り込み/.test(r)) {
      r += ' ／ ' + runStep_('振り分け', buildRouteTab).message + ' ／ ' + runStep_('やることの更新', buildTodoTab).message;
    }
    return r;
  });
}

/**
 * 時刻 'HH:mm' が時間帯 'HH:mm-HH:mm' の中か（終わりの時刻は含まない）。時間帯が読めなければ false。
 * @param {string} hhmm
 * @param {string} range 例 '09:00-20:00'
 */
function inTimeWindow(hhmm, range) {
  var m = /^\s*(\d{1,2}):(\d{2})\s*[-〜~－]\s*(\d{1,2}):(\d{2})\s*$/.exec(String(range || ''));
  if (!m) return false;
  var pad = function (h, mm) { return ('0' + h).slice(-2) + ':' + mm; };
  var from = pad(m[1], m[2]), to = pad(m[3], m[4]), t = String(hhmm);
  return from <= to ? (t >= from && t < to) : (t >= from || t < to);
}

/** 決定報告を細かく（10分おきなどで）読む時間か。営業日（土日と設定_全般の休業日を除く）の、設定の時間帯だけ。 */
function decisionWindowOpen_(settings, now) {
  var tz = boardTimeZone_(settings);
  var ymd = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var holidays = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
    .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
  if (!isBusinessDay(ymd, holidays)) return false;
  return inTimeWindow(Utilities.formatDate(now, tz, 'HH:mm'), settings['決定報告を細かく読む時間帯'] || '09:00-20:00');
}

/**
 * 定期実行から呼ばれる：決定報告の読み取りと照合（平日の日中だけ。ほかの時間はシートの読み直しのときに読む）。
 * 投稿が前回から変わっていなければ、照合はしない。
 */
function scheduledDecisions() {
  var settings = getGeneralSettings();
  if (!decisionWindowOpen_(settings, new Date())) return;
  runScheduled_('decisions', '決定報告の読み取り', function () {
    var a = runStep_('決定報告の読み取り', importDecisionChat);
    var msg = a.message;
    if (a.ok && a.message.indexOf(DECISION_UNCHANGED_MSG_) !== 0) msg += ' ／ ' + runStep_('決定報告の照合', buildDecisionMatchTab).message;
    // 依頼を読むルーム（設定_チャット）も、同じ間隔で読む。変わっていれば、やることを作り直す
    var c = runStep_('チャットの読み取り', importChatRequests);
    msg += ' ／ ' + c.message;
    if (c.ok && c.message.indexOf(CHAT_UNCHANGED_MSG_) !== 0 && !/読むルームがありません/.test(c.message)) {
      msg += ' ／ ' + runStep_('やることの更新', buildTodoTab).message;
    }
    return msg;
  });
}

/**
 * 定期実行から呼ばれる：シートの読み直し（受注 → 請求 → Zoho → 契約 → ヨミ）。
 * 受注シート・請求シート・Zoho の CSV のどれも変わっておらず、日付も同じなら、何もしないで終える。
 * （残り日数や段階は日付で変わるので、日が変わったら必ず1回は読み直す）
 */
function scheduledSheets() {
  runScheduled_('sheets', 'シートの読み直し', function () {
    var props = PropertiesService.getScriptProperties();
    // 1日1回、終わって日がたったスレッドのメールを保管のタブへ移す（毎回読むデータ_メールを小さく保つ）
    var archived = runStep_('古いメールの保管', archiveOldMailDaily).message;
    // 1日1回、古い処理ログ・自動の記録と、使っていない行・列を消す（スプレッドシートを軽く保つ）
    var slim = runStep_('タブを軽くする', slimBoardDaily).message;
    if (slim) archived = (archived ? archived + ' ／ ' : '') + slim;
    // 「追いかけ」は時間がたつだけで変わるので、やることの更新は毎回する
    var todo = (archived ? archived + ' ／ ' : '') + runStep_('やることの更新', buildTodoTab).message;
    // 決定報告：平日の日中は scheduledDecisions が細かく読むので、ここでは時間外の分だけ読む
    var settings = getGeneralSettings();
    var decisionsElsewhere = decisionWindowOpen_(settings, new Date()) &&
      ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'scheduledDecisions'; });
    if (!decisionsElsewhere) {
      todo += ' ／ ' + runStep_('決定報告の読み取り', importDecisionChat).message;
      // チャットの依頼：時間外はここで読む（やることの更新はこの回の最初にしているので、読んだら作り直す）
      var c = runStep_('チャットの読み取り', importChatRequests);
      todo += ' ／ ' + c.message;
      if (c.ok && c.message.indexOf(CHAT_UNCHANGED_MSG_) !== 0 && !/読むルームがありません/.test(c.message)) {
        todo += ' ／ ' + runStep_('やることの更新', buildTodoTab).message;
      }
    }
    // 受注シートへの反映漏れ（申込から日がたつだけで変わるので、毎回確かめる）
    todo += ' ／ ' + runStep_('受注シートへの反映', buildOrdersCheckTab).message;
    var sig = sourcesSignature_();
    var unchanged = sig && props.getProperty('SHEETS_SIGNATURE') === sig;
    if (unchanged) {
      // 見積もりのメール（シートが変わっていなくても新しいメールは来る。90日の失注扱いは日がたつだけで変わる）。
      // シートが変わった回は runAll の中で読む
      todo += ' ／ ' + runStep_('見積もりのメールの読み取り', importQuoteMails).message;
      todo += ' ／ ' + runStep_('見積・検討中のまとめ', buildQuoteTab).message;
      // シートは同じでも、決定報告が増えていれば照合し直す
      if (!decisionsElsewhere && todo.indexOf(DECISION_UNCHANGED_MSG_) < 0) todo += ' ／ ' + runStep_('決定報告の照合', buildDecisionMatchTab).message;
      // 接点の件数（メールとチャットは増えていくので、シートが同じでも数え直す。シートが変わった回は runAll の中で数える）
      todo += ' ／ ' + runStep_('接点の件数', buildContactsTab).message;
      return todo + ' ／ シートは前回から変更がないので見送り';
    }
    var result = runAll();
    // 失敗や見送りがあった回は「済み」にしない（次の回でもう一度読み直す）
    if (sig && !result.some(function (r) { return /で失敗：|は見送り/.test(r); })) props.setProperty('SHEETS_SIGNATURE', sig);
    return result.join(' ／ ');
  });
}

/** 読み取り元の最終更新日時と今日の日付をつないだ文字列。取れなければ ''（そのときは毎回読み直す）。 */
function sourcesSignature_() {
  try {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var parts = [Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')];
    ['受注シートID', '請求シートID'].forEach(function (k) {
      parts.push(DriveApp.getFileById(requireSetting_(settings, k)).getLastUpdated().getTime());
    });
    var files = DriveApp.getFolderById(requireSetting_(settings, 'Zoho取込フォルダID')).getFiles();
    var latest = 0;
    while (files.hasNext()) latest = Math.max(latest, files.next().getLastUpdated().getTime());
    parts.push(latest);
    return parts.join('|');
  } catch (e) {
    return '';
  }
}

/**
 * 定期実行の共通部分。処理ログは失敗だけ、直近の結果はスクリプトのプロパティに残す。
 * ほかの処理が動いていて待ちきれなかったときは、次の回に任せて静かに終える。
 */
function runScheduled_(key, job, fn) {
  var started = new Date();
  var result, ok = true;
  QUIET_LOG_ = true;
  try {
    result = fn();
    if (/で失敗：/.test(String(result))) ok = false; // 失敗した手順は runStep_ が処理ログに書いている
  } catch (e) {
    if (/ほかの処理が動いている/.test(String(e && e.message))) { result = '前の回がまだ動いていたので見送り'; }
    else { ok = false; result = String(e && e.message || e); log_(job, '失敗', 0, job + 'で失敗：' + result); }
  } finally {
    QUIET_LOG_ = false;
  }
  // データが変わっていれば、画面のデータを先に作っておく（開いた人を待たせない）
  if (ok) warmWebCaches_();
  var tz = boardTimeZone_();
  var props = PropertiesService.getScriptProperties();
  var at = Utilities.formatDate(started, tz, 'yyyy-MM-dd HH:mm');
  var prev = {};
  try { prev = JSON.parse(props.getProperty('STATUS_' + key) || '{}'); } catch (e) { /* 前の記録が読めなくても続ける */ }
  // done：最後に読み取りまで済んだ時刻（見送り・失敗の回は前の時刻のまま）。画面の「最終読み込み」に出す
  var skipped = /見送り$/.test(String(result)) && !/変更がないので見送り$/.test(String(result));
  props.setProperty('STATUS_' + key, JSON.stringify({
    at: at, done: (ok && !skipped) ? at : (prev.done || ''),
    secs: Math.round((Date.now() - started.getTime()) / 1000),
    ok: ok, result: String(result).slice(0, 400)
  }));
}

/** 近い許可値に丸める（GAS の定期実行は決まった間隔しか選べない）。 */
function nearestAllowed_(v, allowed) {
  var n = Number(v);
  return allowed.reduce(function (best, a) { return Math.abs(a - n) < Math.abs(best - n) ? a : best; }, allowed[0]);
}

/** 設定_全般の間隔で、定期実行を作り直す。 */
function installSchedules() {
  var settings = getGeneralSettings();
  var mailMin = nearestAllowed_(settings['メールの取り込み間隔（分）'] || 5, MAIL_MINUTES_ALLOWED_);
  var sheetHours = nearestAllowed_(settings['シートの読み直し間隔（時間）'] || 1, SHEET_HOURS_ALLOWED_);
  var decMin = nearestAllowed_(settings['決定報告の読み取り間隔（分）'] || 10, MAIL_MINUTES_ALLOWED_);
  var window = settings['決定報告を細かく読む時間帯'] || '09:00-20:00';
  removeSchedules();
  ScriptApp.newTrigger('scheduledMail').timeBased().everyMinutes(mailMin).create();
  ScriptApp.newTrigger('scheduledSheets').timeBased().everyHours(sheetHours).create();
  ScriptApp.newTrigger('scheduledDecisions').timeBased().everyMinutes(decMin).create();
  var msg = '定期実行を設定しました：メール ' + mailMin + '分おき、シートの読み直し ' + sheetHours + '時間おき、' +
    '決定報告とチャットの依頼 平日 ' + window + ' は' + decMin + '分おき（ほかの時間はシートの読み直しと一緒に）';
  log_('定期実行の設定', 'OK', 3, msg);
  return msg;
}

/** このスクリプトの定期実行をすべて止める。 */
function removeSchedules() {
  var n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (SCHEDULE_HANDLERS_.indexOf(t.getHandlerFunction()) >= 0) { ScriptApp.deleteTrigger(t); n++; }
  });
  return '定期実行を ' + n + '件止めました';
}

/** 定期実行の状態（設定されているか、直近の結果）。 */
function scheduleStatus() {
  var props = PropertiesService.getScriptProperties();
  var handlers = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  var line = function (key, label, handler) {
    var on = handlers.indexOf(handler) >= 0 ? '動いている' : '止まっている';
    var st = props.getProperty('STATUS_' + key);
    if (!st) return label + '：' + on + '（まだ実行されていない）';
    var s = JSON.parse(st);
    return label + '：' + on + '。直近 ' + s.at + '（' + s.secs + '秒、' + (s.ok ? 'OK' : '失敗') + '）' + s.result;
  };
  return [line('mail', 'メール', 'scheduledMail'), line('decisions', '決定報告', 'scheduledDecisions'),
    line('sheets', 'シート', 'scheduledSheets')].join('\n');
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

// ===== Slim.js =====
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

// ===== Status.js =====
/**
 * 手順7：やること（メールのスレッドごと）の状態を自動で進める（純粋関数）。要件定義 §20.3。
 *
 *   こちらが返信し、契約に関わるお願い・質問がある   → 先方待ち（担当は返信した人）
 *     （見積・申込・継続・解約・請求など。設定_振り分けの「契約に関わる言葉（区分）」。contractHitOf）
 *   こちらが返信し、返事を待つだけのお願いがある     → 先方待ち（追いかけにはしない。日程調整など。
 *     設定_振り分けの「返事を待つだけの言葉（区分）」。waitOnlyHitOf）
 *   こちらが返信し、契約に関わらないお願いがある     → 完了（返事は待たない。返事が来たら、また対応中として出る）
 *   こちらが返信し、お願い・質問がない（承知・御礼）  → 完了
 *   「調査いたします」などと返信した                 → 社内待ち
 *   先方がお礼・承知だけで返した（依頼なし）         → 完了
 *   先方待ちのまま N 営業日たった                   → 追いかけ（対応一覧に戻す）
 *   先方待ち・追いかけ・LP のフォームのあと、申込・解約申請の知らせが届いた、受注シートに受注が入った → 完了
 *   先方から依頼が来た                             → 未着手（だれも返信していない）／対応中（前に返信した人がいる）
 *   フォームの通知（LP・お問い合わせ）に返信がなくても、同じ会社にこちらから別のメールを送っていれば → 完了
 *   お問い合わせフォーム（Tayori など。返信はフォームの画面）は、N 営業日たったら → 完了の候補
 *
 * 「こちら」は CS・セールス、または社内の人がお客様あて（外部のドメインが入っている）に送ったメール。
 * お客様とのやり取りがあるスレッドでは、社内だけに送ったメモ・転送は数えない。
 * 人が状態を変えたとき（画面の操作や「元に戻す」）は、そのあと新しいメールが来るまで人の決めた状態を優先する。
 * ルールの言葉（完了の候補・社内待ち・依頼の言葉・先方へのお願いの言葉）は設定_振り分けから渡す。
 */

var TODO_STATE = {
  NEW: '未着手',
  DOING: '対応中',
  WAIT_CLIENT: '先方待ち',
  WAIT_INTERNAL: '社内待ち',
  FOLLOW: '追いかけ',
  DONE_CANDIDATE: '完了の候補',
  DONE: '完了'
};

/** 'yyyy-MM-dd' の曜日（0=日曜）。 */
function weekday_(ymd) {
  var p = ymd.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

/** 営業日か（土日と、休業日の一覧にある日は休み）。 */
function isBusinessDay(ymd, holidays) {
  var w = weekday_(ymd);
  return w !== 0 && w !== 6 && (holidays || []).indexOf(ymd) < 0;
}

/** ymd から n 営業日後の日（ymd の翌日から数える）。 */
function addBusinessDays(ymd, n, holidays) {
  var d = ymd, count = 0;
  while (count < n) {
    d = addDays_(d, 1);
    if (isBusinessDay(d, holidays)) count++;
  }
  return d;
}

/**
 * 先方のメールが、お礼・承知だけで終わっているか（依頼や質問を含まないか）。
 * @param {string} text 抜粋
 * @param {string[]} closeWords 完了の候補の言葉（ありがとうございました、承知しました など）
 * @param {string[]} requestWords 依頼の言葉（？、ください、いただけ、でしょうか など）
 * @return {string} 当たった完了の言葉（依頼を含むか、どれにも当たらなければ ''）
 */
function closingWordOf(text, closeWords, requestWords) {
  var close = firstHit_(text, closeWords);
  if (!close) return '';
  return firstHit_(text, requestWords) ? '' : close;
}

/**
 * こちらのメールに、先方へのお願い・質問があるか。決まり文句（「ご不明な点がございましたらご連絡ください」など）は除いて見る。
 * 自分の書いた部分（own_text）があればそれを、なければ抜粋を見る。抜粋が途中で切れていて当たらなければ、
 * 最後のほうにお願いがあるかもしれないので、お願いありとみなす（先方待ちのまま）。
 * @return {string} 当たったお願いの言葉。お願いがなければ ''
 */
function askWordOf(m, askWords, notAskWords) {
  var text = String(m.ownText || m.excerpt || '');
  (notAskWords || []).forEach(function (w) { if (w) text = text.split(w).join(' '); });
  var hit = firstHit_(text, askWords || []);
  if (hit) return hit;
  if (!m.ownText && /…$/.test(String(m.excerpt || ''))) return '（抜粋が途中で切れている）';
  return '';
}

/**
 * こちらのメールが、契約に関わる連絡か。返事を待って追いかけるのは、契約に関わるお願いだけ
 * （ほかのお願いは待たない。返事が来たら、また出る）。
 * 設定_振り分けの「契約に関わる言葉（見積・申込）」「契約に関わる言葉（継続・解約）」のように、
 * 種類の名前の（ ）に区分の呼び名を書く（呼び名は画面の「〇〇の返事をもらうまで」に出る）。区分ごと行を消せば、その区分は待たなくなる。
 * お礼や控えの言い回し（「継続利用開始となります」など。「契約に関わらない言い回し」）は除いてから見る。
 * 「契約に関わる言葉…」が1つも設定されていなければ、どのお願いも待つ（前の動き。all = true）。
 * @param {Object} m こちらのメッセージ {ownText, excerpt}
 * @param {Object<string,string[]>} R routeRulesFrom の結果
 * @param {string} ask 当たったお願いの言葉
 * @return {?{word:string, label:string, all:boolean}} 契約に関わらなければ null
 */
function contractHitOf(m, R, ask) {
  var kinds = Object.keys(R || {}).filter(function (k) { return k.indexOf('契約に関わる言葉') === 0; });
  if (!kinds.length) return { word: ask || '', label: '', all: true };
  var text = String(m.ownText || m.excerpt || '');
  (R['契約に関わらない言い回し'] || []).forEach(function (w) { if (w) text = text.split(w).join(' '); });
  for (var i = 0; i < kinds.length; i++) {
    var hit = firstHit_(text, R[kinds[i]]);
    if (hit) return { word: hit, label: (/（(.+)）\s*$/.exec(kinds[i]) || [])[1] || '', all: false };
  }
  return null;
}

/**
 * こちらのメールが、返事を待つだけの連絡か（日程調整のお願いなど）。契約には関わらないが、返事が来るまで先方待ちに出す。
 * 日数がたっても追いかけにはしない。
 * 設定_振り分けの「返事を待つだけの言葉（日程調整）」のように、種類の名前の（ ）に区分の呼び名を書く。行を消せば待たなくなる。
 * @param {Object} m こちらのメッセージ {ownText, excerpt}
 * @param {Object<string,string[]>} R routeRulesFrom の結果
 * @return {?{word:string, label:string}} 当たらなければ null
 */
function waitOnlyHitOf(m, R) {
  var kinds = Object.keys(R || {}).filter(function (k) { return k.indexOf('返事を待つだけの言葉') === 0; });
  var text = String(m.ownText || m.excerpt || '');
  for (var i = 0; i < kinds.length; i++) {
    var hit = firstHit_(text, R[kinds[i]]);
    if (hit) return { word: hit, label: (/（(.+)）\s*$/.exec(kinds[i]) || [])[1] || '' };
  }
  return null;
}

/**
 * スレッドのメッセージから、ルールで決まる状態を出す。
 * @param {Array<Object>} list スレッドのメッセージ（除外したものを除く、古い順）{date, fromEmail, fromKind, excerpt, ownText, externalDomains}
 * @param {Object} ctx {rules, members, followDays, holidays, today('yyyy-MM-dd'),
 *   oursSentAfter: function(日時):?{date, subject}（同じ会社にこちらから送ったメールのうち、その日時より後のもの）}
 * @return {{state:string, owner:string, since:string, reason:string, followOn:string, waitOnly:(boolean|undefined)}}
 *   waitOnly：返事を待つだけの先方待ち（追いかけにしない。followOn は ''）
 */
function ruleState(list, ctx) {
  var R = ctx.rules;
  var hasExt = function (m) { return !!String(m.externalDomains || '').trim(); };
  // こちら：CS とセールス、または社内の人がお客様あてに送ったもの。社内のほかの人からの連絡（管理者からの不達の知らせなど）は依頼として扱う
  var isMap = function (m) {
    return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || (m.fromKind === SENDER_KIND.INTERNAL && hasExt(m));
  };
  // お客様とのやり取りがあるスレッドでは、こちらが社内だけに送ったメモ・転送（「CS 向けに転送します」）は数えない
  if (list.some(hasExt)) list = list.filter(function (m) { return !(isMap(m) && !hasExt(m)); });
  var last = list[list.length - 1];
  if (!last) return { state: TODO_STATE.NEW, owner: '', since: '', reason: 'メッセージなし', followOn: '' };
  var ownerOf = function (m) {
    var mem = ctx.members.filter(function (x) { return x.email === String(m.fromEmail).toLowerCase(); })[0];
    if (mem) return mem.name;
    return csNameFromText(m.excerpt, R['CSの署名'], ctx.members.filter(function (x) { return x.role === 'CS'; }));
  };
  var lastMap = list.filter(isMap).pop();
  var owner = lastMap ? ownerOf(lastMap) : '';
  var day = String(last.date).slice(0, 10);

  if (isMap(last)) {
    var internalWord = firstHit_(last.excerpt, R['社内待ち']);
    if (internalWord) {
      return { state: TODO_STATE.WAIT_INTERNAL, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが「' + internalWord + '」と返信（' + last.date + '）' };
    }
    var ask = askWordOf(last, R['先方へのお願いの言葉'], R['お願いにしない言葉']);
    if (!ask) {
      return { state: TODO_STATE.DONE, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが返信し、先方へのお願いや質問がない（' + last.date + '）' };
    }
    // 返事を待って追いかけるのは、契約に関わるお願いだけ。ほかのお願いは待たない（返事が来たら、また対応中として出る）
    var contract = contractHitOf(last, R, ask);
    if (!contract) {
      // 日程調整のお願いなど：返事が来るまで先方待ちに出すが、追いかけにはしない
      var waitOnly = waitOnlyHitOf(last, R);
      if (waitOnly) {
        return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: '', waitOnly: true,
                 reason: (waitOnly.label ? '「' + waitOnly.label + '」' : 'お願い') + 'の返事待ち（「' + waitOnly.word + '」。' +
                   last.date + ' に連絡）。追いかけにはしない' };
      }
      return { state: TODO_STATE.DONE, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが連絡（お願いは「' + ask + '」。' + last.date + '）。契約に関わらないので、返事は待たない' };
    }
    var followOn = addBusinessDays(day, ctx.followDays, ctx.holidays);
    if (contract.all) {
      // 「契約に関わる言葉」の設定がないとき：どのお願いも待つ（前の動き）
      if (ctx.today >= followOn) {
        return { state: TODO_STATE.FOLLOW, owner: owner, since: last.date, followOn: followOn,
                 reason: last.date + ' に返信（「' + ask + '」）してから ' + ctx.followDays + '営業日、先方の返信がない' };
      }
      return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: followOn,
               reason: 'こちらが返信（「' + ask + '」。' + last.date + '）。' + followOn + ' まで返信がなければ追いかけ' };
    }
    var what = '契約に関わる連絡（' + (contract.label ? contract.label + '：' : '') + '「' + contract.word + '」）';
    if (ctx.today >= followOn) {
      return { state: TODO_STATE.FOLLOW, owner: owner, since: last.date, followOn: followOn,
               reason: what + 'に、' + ctx.followDays + '営業日返事がない（' + last.date + ' に連絡）' };
    }
    return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: followOn,
             reason: what + 'の返事待ち（' + last.date + ' に連絡）。' + followOn + ' まで返事がなければ追いかけ' };
  }

  // 最後が先方
  var close = closingWordOf(last.excerpt, R['完了の候補'], R['依頼の言葉']);
  if (close) {
    return { state: TODO_STATE.DONE, owner: owner, since: last.date, followOn: '',
             reason: '先方が「' + close + '」で返信し、依頼や質問がない（' + last.date + '）' };
  }
  // フォームの通知（LP・お問い合わせ）：返信は別のメールやフォームの画面でするので、スレッドには返信がない
  var csForm = addressIn_(last.fromEmail, R['CSへ（送信元）']);
  var salesForm = addressIn_(last.fromEmail, R['セールスへ（送信元）']);
  if ((csForm || salesForm) && !lastMap) {
    var other = ctx.oursSentAfter ? ctx.oursSentAfter(last.date) : null;
    if (other) {
      return { state: TODO_STATE.DONE, owner: other.owner || owner, since: other.date, followOn: '',
               reason: 'フォームの通知のあと、同じ会社に別のメールで連絡済み（' + other.date + '「' + String(other.subject).slice(0, 40) + '」）' };
    }
    if (csForm) {
      var formDue = addBusinessDays(day, ctx.followDays, ctx.holidays);
      if (ctx.today >= formDue) {
        return { state: TODO_STATE.DONE_CANDIDATE, owner: owner, since: last.date, followOn: '',
                 reason: 'お問い合わせフォームの問い合わせ（返信はフォームの画面）から ' + ctx.followDays + '営業日たった。返信済みなら完了に' };
      }
      return { state: TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
               reason: 'お問い合わせフォームの問い合わせ（' + last.date + '）。返信はフォームの画面で' };
    }
  }
  if (salesForm && !lastMap) {
    return { state: TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
             reason: 'フォームから申込・問い合わせ（' + last.date + '）。お客様への連絡がまだ' };
  }
  var from = last.fromKind === SENDER_KIND.INTERNAL ? '社内から連絡' : '先方から連絡';
  return { state: lastMap ? TODO_STATE.DOING : TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
           reason: from + '（' + last.date + '）' + (lastMap ? '。前に ' + (owner || 'こちら') + ' が返信している' : '') };
}

/** 別のスレッドで、その日時より後のいちばん早いやり取り（なければ null）。 */
function laterTalk_(talks, threadId, since) {
  return (talks || []).filter(function (x) { return x.threadId !== threadId && String(x.date) > String(since); })
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })[0] || null;
}

/**
 * 人が決めた状態（画面の操作・元に戻す）を当てる。人が決めたあとに新しいメールが来ていなければ、人の状態を使う。
 * 人が「先方待ち」にしたものも、決めた日から追いかけの日数が過ぎたら「追いかけ」に戻す（ctx があるとき）。
 * @param {Object} rule ruleState の結果
 * @param {?{state:string, at:string, by:string}} manual いちばん新しい人の操作
 * @param {string} lastMessageDate スレッドの最後のメッセージの日時
 * @param {Object=} ctx ruleState の ctx（followDays, holidays, today）
 */
function effectiveState(rule, manual, lastMessageDate, ctx) {
  if (manual && manual.state && String(manual.at) >= String(lastMessageDate)) {
    var who = manual.by || '人';
    if (manual.state === TODO_STATE.WAIT_CLIENT && ctx) {
      var followOn = addBusinessDays(String(manual.at).slice(0, 10), ctx.followDays, ctx.holidays);
      if (ctx.today >= followOn) {
        return { state: TODO_STATE.FOLLOW, owner: rule.owner, since: manual.at, followOn: followOn,
                 reason: who + ' が「先方待ち」にしてから ' + ctx.followDays + '営業日、先方の返信がない' };
      }
      return { state: manual.state, owner: rule.owner, since: manual.at, followOn: followOn, manual: true,
               reason: who + ' が「先方待ち」にした（' + manual.at + '）。' + followOn + ' まで返信がなければ追いかけ' };
    }
    return { state: manual.state, owner: rule.owner, since: manual.at, followOn: '',
             reason: who + ' が「' + manual.state + '」にした（' + manual.at + '）', manual: true };
  }
  return rule;
}

/**
 * データ_やることの行に、そのあとに人が画面で決めた状態を重ねる（タブを作り直さずに、押した結果をすぐ画面に出すため）。
 * 次にやることを作り直したときと同じ結果になる（effectiveState と同じ決まり）。人が決めたあとに新しいメールが来ていれば、重ねない。
 * @param {Array<Object>} todos {threadId, state, owner, since, followOn, reason, lastDate, manual}
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {Object} ctx {followDays, holidays, today}
 * @return {Array<Object>} 重ねたあとの行（元の行は変えない）
 */
function applyManualStates(todos, manual, ctx) {
  return todos.map(function (t) {
    var m = manual[t.threadId];
    if (!m) return t;
    var rule = { state: t.state, owner: t.owner, since: t.since, followOn: t.followOn, reason: t.reason };
    var chat = String(t.threadId).indexOf(CHAT_TODO_PREFIX) === 0;
    var eff = chat ? effectiveState(rule, m, t.lastDate) : effectiveState(rule, m, t.lastDate, ctx);
    if (eff === rule) return t;
    return Object.assign({}, t, { state: eff.state, since: eff.since, followOn: eff.followOn || '', reason: eff.reason, manual: !!eff.manual });
  });
}

/**
 * やることの一覧を作り、前回から自動で変わったものを記録用に返す。
 * @param {Array<Object>} routed データ_振り分けの行 {threadId, subject, route, company, owner, lastDate, excerpt, fixed}
 * @param {Object<string,Array<Object>>} msgsByThread スレッドID → メッセージ（古い順、除外なし）。
 *   companyHints（会社名の手がかり。「、」区切り）があれば、日程の予約の通知がどの会社のものかを見るのに使う
 * @param {Object<string,Object>} prev 前回のやること（スレッドID → {state}）
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {Object} ctx ruleState の ctx と同じ（oursSentAfter はここで作る）。
 *   orderDates: 会社の照合キー → 受注シートの受注日の一覧（あれば、契約の返事待ち・LP のフォームを受注で決着にする）
 * @return {{todos:Array<Object>, changes:Array<Object>}}
 */
function buildTodos(routed, msgsByThread, prev, manual, ctx) {
  var skip = [ROUTE.NONE, ROUTE.APPLY]; // 申込はヨミ・契約中で扱い、対応不要はやることにしない
  var todos = [], changes = [];
  // 会社ごとに、こちらからお客様あてに送ったメール（フォームの通知に別のメールで返したかを見るため）
  var sentByCompany = {};
  routed.forEach(function (r) {
    var key = nameKey(r.company || '');
    if (!key) return;
    (msgsByThread[r.threadId] || []).forEach(function (m) {
      var ours = m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
      if (ours && String(m.externalDomains || '').trim()) {
        (sentByCompany[key] = sentByCompany[key] || []).push({ date: m.date, subject: m.subject || r.subject, owner: '' });
      }
    });
  });
  // 会社と行き先ごとに、お客様とのやり取り（先方から・こちらからお客様あて）があったメール
  var talkByCompanyRoute = {};
  routed.forEach(function (r) {
    var key = nameKey(r.company || '');
    if (!key || skip.indexOf(r.route) >= 0) return;
    (msgsByThread[r.threadId] || []).forEach(function (m) {
      var ours = m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
      if (m.fromKind === SENDER_KIND.EXTERNAL || (ours && String(m.externalDomains || '').trim())) {
        (talkByCompanyRoute[key + '|' + r.route] = talkByCompanyRoute[key + '|' + r.route] || [])
          .push({ threadId: r.threadId, date: m.date, subject: m.subject || r.subject, fromUs: ours });
      }
    });
  });
  // 会社ごとの、申込・解約申請の知らせ（申込受付のスレッドと、「解約申請の件名」のスレッド）。契約の返事待ちは、これが来たら決着
  var settledByCompany = {};
  routed.forEach(function (r) {
    var key = nameKey(r.company || '');
    if (!key || !r.lastDate) return;
    var kind = r.route === ROUTE.APPLY ? '申込' : firstHit_(r.subject, (ctx.rules || {})['解約申請の件名'] || []) ? '休止・解約の申請' : '';
    if (kind) (settledByCompany[key] = settledByCompany[key] || []).push({ threadId: r.threadId, date: r.lastDate, subject: r.subject, kind: kind });
  });
  // 会社ごとの、日程の予約の通知（予約ツールからの知らせ。設定_振り分けの「日程の予約の通知（送信元）」）。
  // 日程調整の返事待ちは、お客様が予約ツールで予約すると返信が来ないので、この通知が届いたら決着にする
  // どの会社の予約かは、通知の文面の会社名（会社名の手がかり。法人格のない書き方や代理店の名前も含む）と、振り分けの会社で見る
  var bookedByCompany = {};
  var bookingFrom = (ctx.rules || {})['日程の予約の通知（送信元）'] || [];
  if (bookingFrom.length) {
    routed.forEach(function (r) {
      (msgsByThread[r.threadId] || []).forEach(function (m) {
        if (!addressIn_(m.fromEmail, bookingFrom)) return;
        var keys = {};
        [r.company].concat(String(m.companyHints || '').split('、')).forEach(function (n) { var k = nameKey(n || ''); if (k) keys[k] = true; });
        Object.keys(keys).forEach(function (k) {
          (bookedByCompany[k] = bookedByCompany[k] || []).push({ threadId: r.threadId, date: m.date, subject: m.subject || r.subject });
        });
      });
    });
  }
  routed.forEach(function (r) {
    if (skip.indexOf(r.route) >= 0) return;
    var list = msgsByThread[r.threadId] || [];
    var key = nameKey(r.company || '');
    var rule = ruleState(list, Object.assign({}, ctx, {
      oursSentAfter: function (date) {
        return ((key && sentByCompany[key]) || []).filter(function (x) { return x.date > date; })
          .sort(function (a, b) { return a.date.localeCompare(b.date); })[0] || null;
      }
    }));
    // 先方待ち・追いかけでも、同じ会社と同じ行き先（CS 同士・セールス同士）の別のスレッドで、あとからやり取りがあれば完了
    // （見積書の送り直し、別のスレッドでの先方の返事など。話はそちらで続いている）
    // 契約の返事待ちと、LP のフォームの申込・問い合わせは、そのあと受注シートに受注（トライアルを含む）が入っていれば決着
    // 返事を待つだけの先方待ち（日程調整など）は、受注や申込では決着にしない（日程は別の話）。予約の通知が届いたら決着
    var waitOnly = !!rule.waitOnly;
    if (key && waitOnly) {
      var booked = laterTalk_(bookedByCompany[key], r.threadId, rule.since);
      if (booked) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: booked.date, followOn: '',
                 reason: 'そのあと日程の予約の通知が届いた（' + booked.date + '「' + String(booked.subject).slice(0, 40) + '」）' };
      }
    }
    var waitingReply = !waitOnly && (rule.state === TODO_STATE.WAIT_CLIENT || rule.state === TODO_STATE.FOLLOW);
    if (key && (waitingReply || /^フォームから申込・問い合わせ/.test(rule.reason))) {
      var sinceDay = String(rule.since).slice(0, 10);
      var ordered = ((ctx.orderDates || {})[key] || []).filter(function (d) { return d && d >= sinceDay; }).sort()[0];
      if (ordered) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: rule.since, followOn: '',
                 reason: 'そのあと受注シートに受注が入った（' + ordered + '）' };
      }
    }
    if (key && (rule.state === TODO_STATE.WAIT_CLIENT || rule.state === TODO_STATE.FOLLOW)) {
      var settled = waitOnly ? null : laterTalk_(settledByCompany[key], r.threadId, rule.since);
      var later = laterTalk_(talkByCompanyRoute[key + '|' + r.route], r.threadId, rule.since);
      if (settled) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: settled.date, followOn: '',
                 reason: 'そのあと' + settled.kind + 'が届いた（' + settled.date + '「' + String(settled.subject).slice(0, 40) + '」）' };
      } else if (later) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: later.date, followOn: '',
                 reason: 'あとから同じ会社と別のスレッドでやり取りがあった（' + later.date + (later.fromUs ? ' こちらから' : ' 先方から') +
                   '「' + String(later.subject).slice(0, 40) + '」）' };
      }
    }
    var eff = effectiveState(rule, manual[r.threadId], r.lastDate, ctx);
    // 担当を人が直していれば、それを使う
    var ownerFixed = /担当/.test(r.fixed || '');
    var before = prev[r.threadId] ? prev[r.threadId].state : '';
    var todo = {
      threadId: r.threadId, route: r.route, state: eff.state, owner: ownerFixed ? r.owner : (eff.owner || r.owner || ''),
      company: r.company, subject: r.subject, since: eff.since, followOn: eff.followOn || '',
      reason: eff.reason, lastDate: r.lastDate, excerpt: r.excerpt, manual: !!eff.manual
    };
    todos.push(todo);
    // 人が決めた状態のままなら、自動の変更ではないので記録しない
    if (!eff.manual && before !== eff.state) {
      changes.push({ threadId: r.threadId, company: r.company, subject: r.subject, before: before, after: eff.state, reason: eff.reason });
    }
  });
  var order = [TODO_STATE.FOLLOW, TODO_STATE.NEW, TODO_STATE.DOING, TODO_STATE.DONE_CANDIDATE,
               TODO_STATE.WAIT_INTERNAL, TODO_STATE.WAIT_CLIENT, TODO_STATE.DONE];
  todos.sort(function (a, b) {
    return order.indexOf(a.state) - order.indexOf(b.state) || String(b.lastDate).localeCompare(String(a.lastDate));
  });
  return { todos: todos, changes: changes };
}

// ===== StatusTab.js =====
/**
 * 手順7：やることの状態を自動で進め、「データ_やること」に書き出す。
 * 自動で変えたものはすべて「データ_自動の記録」に残し、「元に戻す」で戻せるようにする。
 * 人が変えた状態（画面の操作・元に戻す）は「入力_状態」に残す（CSボード自身のタブ）。
 */

var TODO_HEADER = [
  'スレッドID (thread_id)', '行き先 (route)', '状態 (state)', '担当 (owner)', '会社 (company)', '件名 (subject)',
  'いつから (since)', '追いかけの日 (follow_on)', '理由 (reason)', '最後 (last_date)', '最新の抜粋 (excerpt)',
  '人が決めた (manual)', '期限 (due)'
];

/** やること1件を、データ_やることの1行にする。期限は、手で足したものだけに入る（ほかは受けた日が期限）。 */
function todoRow(t) {
  return [t.threadId, t.route, t.state, t.owner, t.company, t.subject, t.since, t.followOn, t.reason, t.lastDate,
    t.excerpt, t.manual, t.due || ''];
}

var AUTO_LOG_HEADER = [
  '番号 (no)', '日時 (at)', 'スレッドID (thread_id)', '会社 (company)', '件名 (subject)', '変更前 (before)',
  '変更後 (after)', '理由 (reason)', '元に戻した (undone)'
];

var MANUAL_HEADER = ['日時 (at)', 'スレッドID (thread_id)', '状態 (state)', 'だれ (by)', 'メモ (note)'];

/** 入力_状態から、スレッドごとのいちばん新しい人の操作を読む。 */
function latestManualStates_() {
  var out = {};
  displayRows_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length).forEach(function (r) {
    var at = normalizeDateTime(r[0]), id = r[1];
    if (!out[id] || at >= out[id].at) out[id] = { at: at, state: r[2], by: r[3] };
  });
  return out;
}

function buildTodoTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var now = new Date();
    var ctx = {
      rules: routeRulesFrom(readTable_(SHEETS.ROUTE_RULES)),
      members: activeMembers_(),
      followDays: Number(requireSetting_(settings, '追いかけまでの営業日数')),
      holidays: String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
        .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; }),
      today: Utilities.formatDate(now, tz, 'yyyy-MM-dd')
    };

    var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
    var routed = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).map(function (r) {
      return { threadId: r[R('thread_id')], subject: r[R('subject')], route: r[R('route')], company: r[R('company')],
               owner: r[R('owner')], lastDate: normalizeDateTime(r[R('last_date')]), excerpt: r[R('excerpt')],
               fixed: r[R('fixed')] };
    });
    var M = function (k) { return headerIndex(MAIL_HEADER, k); };
    var byThread = {};
    displayRows_(SHEETS.MAILS, MAIL_HEADER.length).forEach(function (r) {
      if (r[M('excluded')]) return;
      (byThread[r[M('thread_id')]] = byThread[r[M('thread_id')]] || []).push({
        date: normalizeDateTime(r[M('date')]), fromEmail: r[M('from_email')], fromKind: r[M('from_kind')], excerpt: r[M('excerpt')],
        externalDomains: r[M('external_domains')], ownText: r[M('own_text')], subject: r[M('subject')],
        companyHints: r[M('company_hints')]
      });
    });
    Object.keys(byThread).forEach(function (k) { byThread[k].sort(function (a, b) { return a.date.localeCompare(b.date); }); });

    var T = function (k) { return headerIndex(TODO_HEADER, k); };
    var prev = {};
    displayRows_(SHEETS.TODOS, TODO_HEADER.length).forEach(function (r) { prev[r[T('thread_id')]] = { state: r[T('state')] }; });

    var manual = latestManualStates_();
    // 受注シートの受注日（会社ごと）。契約の返事待ち・LP のフォームは、そのあと受注が入っていれば完了にする
    // （受注のタブは1時間おきにしか変わらないので、変わるまで覚えておく。5分おきの更新のたびに約570行を読まない）
    ctx.orderDates = webCache_('orderDates|' + tabsVersion(PropertiesService.getScriptProperties().getProperties(), [SHEETS.ORDERS]), 21600, function () {
      var out = {};
      if (!hasTab_(SHEETS.ORDERS)) return out;
      var O = function (k) { return headerIndex(ORDER_HEADER, k); };
      readTable_(SHEETS.ORDERS).forEach(function (r) {
        var ok = String(r[O('company_key')] || ''), od = normalizeDateCell(r[O('order_date')], tz);
        if (ok && od) (out[ok] = out[ok] || []).push(od);
      });
      return out;
    });
    var res = buildTodos(routed, byThread, prev, manual, ctx);
    // Google Chat の依頼（設定_チャットのルーム）も、やることに混ぜる
    var chatMsgs = chatMsgsFromTab_();
    if (chatMsgs.length) {
      var requests = buildChatRequests(chatMsgs, {
        members: ctx.members, today: ctx.today, rules: ctx.rules, companies: companyDictionary_(), agencyIndex: getAgencyIndex(),
        since: normalizeDateCell(settings['チャットの依頼を拾い始める日'], tz), followDays: ctx.followDays, holidays: ctx.holidays,
        chatDoneDays: Number(settings['チャットの対応中を完了にする営業日数'] || 0),
        noMentionSpaces: chatSpaces_().reduce(function (o, sp) { if (sp.noMention) o[sp.space] = true; return o; }, {}) });
      var chat = buildChatTodos(requests, prev, manual);
      res.todos = res.todos.concat(chat.todos);
      res.changes = res.changes.concat(chat.changes);
    }
    // 画面から手で足したやること（入力_手で追加）も混ぜる
    var handRows = displayRows_(SHEETS.HAND_TODOS, HAND_HEADER.length);
    if (handRows.length) {
      var hand = buildHandTodos(handRows, prev, manual, { followDays: ctx.followDays, holidays: ctx.holidays, today: ctx.today,
        keepDays: Number(settings['メールを保管に移す日数'] || 0) });
      res.todos = res.todos.concat(hand.todos);
      res.changes = res.changes.concat(hand.changes);
    }
    replaceTextTab_(SHEETS.TODOS, TODO_HEADER, res.todos.map(todoRow));

    // 自動で変わったものを記録する（初めて見るスレッドの「未着手」などは、変化ではないので記録しない）
    var logged = res.changes.filter(function (c) { return c.before; });
    if (logged.length) {
      var at = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');
      var next = nextAutoLogNo_();
      appendDataRows_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER, logged.map(function (c, i) {
        return [String(next + i), at, c.threadId, c.company, c.subject, c.before, c.after, c.reason, ''];
      }));
    }

    var count = {};
    res.todos.forEach(function (t) { count[t.state] = (count[t.state] || 0) + 1; });
    var parts = Object.keys(TODO_STATE).map(function (k) { return TODO_STATE[k] + ' ' + (count[TODO_STATE[k]] || 0); });
    var msg = 'やること ' + res.todos.length + '件（' + parts.join('、') + '）。自動で状態を変えた ' + logged.length + '件' +
      (handRows.length ? '。手で足したのは、これまでに ' + handRows.length + '件（' + handChannelCounts(handRows) + '）' : '');
    log_('やることの更新', 'OK', res.todos.length, msg);
    return msg;
  });
}

/** データ_自動の記録の次の番号。 */
function nextAutoLogNo_() {
  var sh = board_().getSheetByName(SHEETS.AUTO_LOG);
  if (!sh || sh.getLastRow() < 2) return 1;
  var nums = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().map(function (r) { return Number(r[0]) || 0; });
  return Math.max.apply(null, nums.concat([0])) + 1;
}

/**
 * 自動の変更を元に戻す。入力_状態に「変更前の状態」を人の操作として書き、記録に「元に戻した」と残す。
 * そのあと新しいメールが来るまでは、変更前の状態のままになる。
 * @param {string|number} no データ_自動の記録の番号
 * @param {string=} by 元に戻した人（画面から呼ぶときはその人のメールアドレス）
 */
function undoAutoChange(no, by) {
  // 画面から押すことが多いので、ロックは取らない（1時間おきの読み直しが動いていても待たせない）。
  // 記録のタブは足すだけで行がずれないので、番号で行を探して、その行の「元に戻した」だけを書く
  var L = function (k) { return headerIndex(AUTO_LOG_HEADER, k); };
  var hit = rowsWhere_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER.length, L('no'), String(no))[0];
  if (!hit) throw new Error('番号 ' + no + ' の記録が見つかりません');
  var row = hit.values;
  if (row[L('undone')]) return '番号 ' + no + ' はすでに元に戻しています';
  var before = row[L('before')];
  if (!before) throw new Error('番号 ' + no + ' には変更前の状態がないため、元に戻せません');

  var tz = boardTimeZone_();
  var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  var who = by || '';
  if (!who) { try { who = Session.getActiveUser().getEmail(); } catch (e) { /* 取れなくても戻す */ } }
  who = who || '不明';
  appendOneRow(SHEETS.MANUAL_STATES, MANUAL_HEADER, [at, row[L('thread_id')], before, who, '自動の記録 ' + no + ' を元に戻す']);
  board_().getSheetByName(SHEETS.AUTO_LOG).getRange(hit.rowNo, L('undone') + 1).setNumberFormat('@').setValue(at + ' ' + who);
  touchBoard_(SHEETS.AUTO_LOG);
  return '番号 ' + no + '（' + row[L('company')] + '）を「' + row[L('after')] + '」から「' + before + '」に戻しました';
}

// ===== WebApp.js =====
/**
 * 手順9：CSボードの画面（Webアプリ）。要件定義 §20・§24。
 *
 * - 公開範囲は map-on.co.jp の中だけ（appsscript.json の webapp.access = DOMAIN）。インターネットには公開しない。
 * - 画面を開いた人が設定_メンバーにいなければ、何も表示しない。
 * - Webアプリは cs-board@ の権限で動き、画面に出す項目だけを返す。シートそのものは見る人に共有しない。
 * - 操作（完了にする・元に戻すなど）は、設定_メンバーの立場で分ける（canOperate）。
 */

/** 画面を開いた人。設定_メンバーにいなければ allowed = false。 */
function currentViewer_() {
  var email = '';
  try { email = String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { /* 取れなければ見せない */ }
  var m = email ? webMembers_().filter(function (x) { return x.email === email; })[0] : null;
  var role = m ? m.role : '';
  // 担当の終了日を過ぎた人（現場を離れた人）は、見られるが操作はできない
  if (m && m.until) {
    var today = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd');
    if (today > m.until) role = '見るだけ';
  }
  return { email: email, name: m ? m.name : '', role: role, allowed: !!m };
}

/** 設定_メンバー（5分だけ覚えておく。メンバーを変えたら、画面に効くまで最大5分）。 */
function webMembers_() {
  return webCache_('members', 300, activeMembers_);
}

/** 設定_全般（5分だけ覚えておく）。タイムゾーンもここで決まる。 */
function webSettings_() {
  var settings = webCache_('settings', 300, function () {
    var raw = getGeneralSettings(), out = {};
    // 日付の設定は文字にしてから覚える（覚えるときに日付型のままだと形が変わるため）
    Object.keys(raw).forEach(function (k) {
      var v = raw[k];
      out[k] = (v instanceof Date) ? Utilities.formatDate(v, boardTimeZone_(raw), 'yyyy-MM-dd') : v;
    });
    return out;
  });
  BOARD_TZ_ = String(settings['タイムゾーン'] || '').trim() || BOARD_TZ_;
  return settings;
}

/** 設定_振り分けの言葉（5分だけ覚えておく）。 */
function webRouteRules_() {
  return routeRulesFrom(webCache_('routeRules', 300, function () { return readTable_(SHEETS.ROUTE_RULES); }));
}

function doGet() {
  var me = currentViewer_();
  if (!me.allowed) {
    return HtmlService.createHtmlOutput(
      '<meta charset="utf-8"><div style="font-family:sans-serif;padding:32px;color:#1B1C1E">' +
      '<h1 style="font-size:18px">CSボードを見る権限がありません</h1>' +
      '<p style="font-size:14px;color:#5B5E66">スカウト事業部のメンバーとして登録されたアカウントで開いてください。' +
      '登録が必要なときは管理者に連絡してください。</p></div>').setTitle('CSボード');
  }
  return HtmlService.createHtmlOutput(pageWithFirstData_(WEB_INDEX_HTML_))
    .setTitle('CSボード')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * 最初に出す対応一覧のデータを、ページの中に入れて返す（開いた直後に画面がデータを取りに行く1往復を省く）。
 * 作れなかったときは、そのままのページを返す（画面が今までどおり読みに行く）。
 * 「<」は \u003c に直す（データの中の文字で script の終わりとみなされないように）。
 */
function pageWithFirstData_(html) {
  try {
    var json = JSON.stringify(getBoardData(''))
      .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    var tag = '<script>window.BOOT_DATA = ' + json + ';<\/script>';
    // 置き換える文字に「$」があっても、そのまま入るように関数で渡す
    return String(html).replace('<!--BOOT_DATA-->', function () { return tag; });
  } catch (e) {
    return html;
  }
}

/**
 * 画面に出すデータ（google.script.run から1分ごとに呼ぶ）。
 * 画面が持っている印（clientVersion）がいまの印と同じなら、データは読まずに最終読み込みの時刻だけ返す。
 * 印が変わっていれば作り直し、全員で使い回す（印が変われば作り直す）。作り直しも、変わったタブの部分だけを読む（boardPayload_）。
 * @param {string=} clientVersion 前回受け取った version
 */
function getBoardData(clientVersion) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  // スクリプトのプロパティ（更新の印・自動実行の状態）は1回だけ読んで使い回す
  var props = PropertiesService.getScriptProperties().getProperties();
  var version = (props[BOARD_VERSION_KEY_] || '0') + '|' + today;
  var head = { version: version, today: today, freshness: dataFreshness_(settings, now, tz, props),
               generatedAt: Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss') };
  if (clientVersion && clientVersion === version) return Object.assign({ same: true }, head);

  var payload = webCache_('board|' + version, 21600, function () { return boardPayload_(settings, tz, now, today, props); });
  // 立場で変わるのは、押せるかどうかだけ（データは全員で同じものを使い回す。押したときの確かめはサーバーでする）
  return Object.assign(payload, head, {
    same: false, me: { name: me.name, role: me.role, email: me.email },
    canUndo: me.role === '管理者' || me.role === 'CS', canResolve: canResolveReview_(me.role),
    canContacts: canSeeContacts(me.role, settings),
    // やることを手で足せるか（足せる立場で、設定に経路があるとき）と、選べる経路
    canAdd: canAddTodo(me.role) && handChannels(settings).length > 0, addChannels: handChannels(settings)
  });
}

/**
 * 接点の画面（CS ごとの件数）を見られる立場か。設定_全般「接点の画面を見られる立場」に書いた立場だけ（「管理者、CS」のように書く）。
 * 設定が空なら、だれにも出さない。
 */
function canSeeContacts(role, settings) {
  var roles = String((settings || {})['接点の画面を見られる立場'] || '').split(/[、,]/)
    .map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  return !!role && roles.indexOf(role) >= 0;
}

/**
 * 接点の画面のデータ（google.script.run から呼ぶ）。データ_接点を読むだけ。印が同じならデータは読まない。
 * 見られる立場でなければ返さない。
 * @param {string=} clientVersion
 */
function getContactData(clientVersion) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  if (!canSeeContacts(me.role, settings)) throw new Error('接点の画面を見る権限がありません');
  var tz = boardTimeZone_(settings);
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var weeksShown = Number(settings['接点の画面に出す週の数'] || 8);
  var version = tabsVersion(PropertiesService.getScriptProperties().getProperties(), [SHEETS.CONTACTS]) + '|' + today + '|' + weeksShown;
  if (clientVersion && clientVersion === version) return { same: true, version: version };
  var payload = webCache_('contacts|' + version, 21600, function () {
    var order = webMembers_().filter(function (m) { return m.role === 'CS'; }).map(function (m) { return m.name; });
    return contactView(contactRows_(), order, weeksShown, today);
  });
  // メールを数え始めた週（取り込み開始日のあとの最初の月曜）。画面の注記に使う
  var mailStart = normalizeDateCell(settings['メールの取り込み開始日'], tz);
  return Object.assign(payload, { same: false, version: version, today: today,
    mailStart: mailStart, firstWeek: mailStart ? mondayOnOrAfter(mailStart) : '' });
}

/** 設定_全般の休業日（'yyyy-MM-dd' の並び）。 */
function boardHolidays_(settings, tz) {
  return String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
    .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
}

/** データ_やることを、画面に出す形で読む。 */
function readTodosForBoard_() {
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  // 画面で行き先を対応不要・申込受付に直した行は、次に作り直すまでタブに残るので、ここで除く
  return displayRows_(SHEETS.TODOS, TODO_HEADER.length).filter(function (r) {
    return r[T('route')] !== ROUTE.NONE && r[T('route')] !== ROUTE.APPLY;
  }).map(function (r) {
    return { threadId: r[T('thread_id')], route: r[T('route')], state: r[T('state')], owner: r[T('owner')],
             company: r[T('company')], subject: r[T('subject')], since: normalizeDateTime(r[T('since')]),
             followOn: r[T('follow_on')], reason: r[T('reason')], lastDate: normalizeDateTime(r[T('last_date')]),
             excerpt: String(r[T('excerpt')]).slice(0, 120), manual: String(r[T('manual')]).toUpperCase() === 'TRUE',
             due: r[T('due')] || '' };
  });
}

/** やることに、データ_やることを作り直したあとに画面で押した状態を重ねたもの（押した結果をすぐ出すため）。 */
function boardTodos_(settings, tz, today, props) {
  var part = boardPart_(props);
  return applyManualStates(
    part('todos', [SHEETS.TODOS], readTodosForBoard_),
    part('manual', [SHEETS.MANUAL_STATES], function () { return hasTab_(SHEETS.MANUAL_STATES) ? latestManualStates_() : {}; }),
    { followDays: Number(settings['追いかけまでの営業日数'] || 2), holidays: boardHolidays_(settings, tz), today: today });
}

/**
 * 画面のデータの部分ごとの覚え先。部分が使うタブの印が変わったときだけ、その部分を読み直す。
 * （「完了」を押したあとは、入力_状態だけを読み直せば済む）
 */
function boardPart_(props) {
  return function (name, sheets, fn, extra) {
    return webCache_('bp|' + name + '|' + tabsVersion(props, sheets) + (extra ? '|' + extra : ''), 21600, fn);
  };
}

/** 画面のデータの本体（立場によらず同じなので、全員で使い回す）。 */
function boardPayload_(settings, tz, now, today, props) {
  props = props || PropertiesService.getScriptProperties().getProperties();
  var part = boardPart_(props);
  var rules = webRouteRules_();
  var todos = boardTodos_(settings, tz, today, props);
  var board = buildBoardList(todos, today, rules);

  // 要確認：もとになるタブ（振り分け・照合・受注シートへの反映）と、人の対応（入力_要確認の対応）を分けて覚える
  var since14 = Utilities.formatDate(new Date(now.getTime() - 14 * 86400000), tz, 'yyyy-MM-dd');
  var since30 = Utilities.formatDate(new Date(now.getTime() - 30 * 86400000), tz, 'yyyy-MM-dd');
  // 契約や請求に響かない種類は帯に出さない（設定_全般「要確認に出さない種類」。件数だけ出す）
  var skipTypes = String(settings['要確認に出さない種類'] || '').split(/[、,]/)
    .map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  var src = part('reviews', [SHEETS.ROUTES, SHEETS.DECISION_MATCH, SHEETS.ORDERS_CHECK],
    function () { return reviewSources_(since14, since30, skipTypes); }, today + '|' + skipTypes.join('、'));
  var done = part('reviewDone', [SHEETS.REVIEW_DONE], function () {
    var rows = hasTab_(SHEETS.REVIEW_DONE) ? displayRows_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length) : [];
    return { resolved: resolvedReviewKeys(rows), assignees: reviewAssignees(rows) };
  });
  var picked = pickReviews(src, done.resolved);

  // 種別ごとに並べ、CS の担当を振る（担当の終了日を過ぎた人は除く）
  var csNames = availableCs_(today);
  var companyOwner = {}, coAt = {};
  todos.forEach(function (t) {
    var k = nameKey(t.company);
    if (k && t.route === ROUTE.CS && t.owner && (!coAt[k] || t.lastDate >= coAt[k])) { companyOwner[k] = t.owner; coAt[k] = t.lastDate; }
  });
  var reviews = assignReviewers(sortReviews(picked.reviews), csNames, companyOwner, done.assignees);

  // 最近自動で動いたもの（新しい記録300行から、1スレッド1件にまとめて新しい順に20件）
  var autoLog = part('autoLog', [SHEETS.AUTO_LOG], function () {
    var L = function (k) { return headerIndex(AUTO_LOG_HEADER, k); };
    return groupAutoLog(tailRows_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER.length, 300).map(function (r) {
      return { no: r[L('no')], at: normalizeDateTime(r[L('at')]), threadId: r[L('thread_id')], company: r[L('company')],
               subject: r[L('subject')], before: r[L('before')], after: r[L('after')], reason: r[L('reason')], undone: r[L('undone')] };
    }), 20);
  });

  // 自動更新の会社には「自更」の印（解約の申し出は1か月前まで、などを見落とさないため）
  var autoKeys = part('autoKeys', [SHEETS.CONTRACTS], autoRenewKeys_);
  var markAuto = function (x) { if (x.company && autoKeys[nameKey(x.company)]) x.auto = true; };
  board.groups.forEach(function (g) { g.items.forEach(markAuto); });
  board.waiting.forEach(markAuto);
  reviews.forEach(markAuto);

  return {
    board: board,
    reviews: reviews,
    autoLog: autoLog,
    reviewsHidden: picked.hidden,
    // 設定で帯に出さないことにした種類と、その件数
    reviewsQuiet: src.quiet || {},
    // 受注シートの URL（行の番号は画面で付ける。行ごとに調べると遅いので1回だけ）
    ordersUrl: ordersSheetLink_(settings, ''),
    // 担当を直すときの選択肢（名前と立場だけ）
    members: webMembers_().filter(function (m) {
      return ['CS', 'セールス', '管理者'].indexOf(m.role) >= 0 && m.name && (!m.until || today <= m.until);
    })
      .map(function (m) { return { name: m.name, role: m.role }; })
  };
}

/**
 * 要確認のもと（人の対応を当てる前）：振り分けで決められなかったスレッド（直近14日）、決定報告と受注シートのずれ（直近30日）、
 * 受注シートへの反映漏れ。
 * @param {string} since14
 * @param {string} since30
 * @param {string[]=} skipTypes 帯に出さない種類（「決定報告に報告がない」など）。件数だけ quiet に入れる
 * @return {{mail:Array<Object>, decisions:Array<Object>, orders:Array<Object>, quiet:Object<string,number>}}
 */
function reviewSources_(since14, since30, skipTypes) {
  var quiet = {};
  var skip = function (type) {
    if ((skipTypes || []).indexOf(type) < 0) return false;
    quiet[type] = (quiet[type] || 0) + 1;
    return true;
  };
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var mail = rowsWhere_(SHEETS.ROUTES, ROUTE_HEADER.length, R('route'), ROUTE.CHECK)
    .map(function (x) { return x.values; })
    .filter(function (r) { return normalizeDateTime(r[R('last_date')]) >= since14; })
    .map(function (r) {
      return { kind: 'メールの振り分け', key: 'thread:' + r[R('thread_id')], threadId: r[R('thread_id')], company: r[R('company')],
               title: r[R('subject')], detail: r[R('reason')], date: normalizeDateTime(r[R('last_date')]),
               todo: reviewTodo('メールの振り分け', ''), need: reviewNeed('メールの振り分け', ''), owner: r[R('owner')] };
    });
  var decisions = [];
  if (hasTab_(SHEETS.DECISION_MATCH)) {
    var DM = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
    displayRows_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length).forEach(function (r) {
      var result = r[DM('result')], posted = normalizeDateTime(r[DM('posted')]);
      if (posted < since30) return;
      if (!/^食い違い|^記入漏れの候補|^決定報告に報告がない|^1件の報告に受注シートが複数行/.test(result)) return;
      if (skip(result.replace(/（.*$/, ''))) return;
      var x = decisionMatchRow_(r);
      x.kind = '決定報告と受注シート';
      x.title = result.replace(/（.*$/, '');
      x.detail = r[DM('notes')] || result.replace(/^[^（]*（?|）$/g, '');
      x.date = posted;
      x.todo = reviewTodo(x.kind, result);
      x.need = reviewNeed(x.kind, result);
      decisions.push(x);
    });
  }
  var orders = [];
  if (hasTab_(SHEETS.ORDERS_CHECK)) {
    var OC = function (k) { return headerIndex(ORDERS_CHECK_HEADER, k); };
    displayRows_(SHEETS.ORDERS_CHECK, ORDERS_CHECK_HEADER.length).forEach(function (r) {
      var orderRow = r[OC('order_row')];
      if (skip(r[OC('type')])) return;
      orders.push({ kind: '受注シートへの反映', key: r[OC('key')], threadId: r[OC('thread_id')], company: r[OC('company')],
                    title: r[OC('type')], detail: r[OC('detail')], date: r[OC('date')], orderRow: orderRow,
                    // メールもチャットもないもの（請求シートとのずれ）は、押すと受注シートのその行を開く
                    link: !r[OC('thread_id')] && orderRow ? 'row' : '',
                    todo: reviewTodo('受注シートへの反映', r[OC('type')], r[OC('detail')]),
                    need: reviewNeed('受注シートへの反映', r[OC('type')]) });
    });
  }
  return { mail: mail, decisions: decisions, orders: orders, quiet: quiet };
}

/** 契約の型が自動更新の会社（照合キー → true）。 */
function autoRenewKeys_() {
  var out = {};
  if (!hasTab_(SHEETS.CONTRACTS)) return out;
  var K = function (k) { return headerIndex(CONTRACT_HEADER, k); };
  readTable_(SHEETS.CONTRACTS).forEach(function (r) {
    if (r[K('contract_type')] === CONTRACT_TYPE.AUTO && r[K('stage')] !== CONTRACT_STAGE.CHECK) out[String(r[K('company_key')])] = true;
  });
  return out;
}

/**
 * 画面から状態を変える（完了にする、など）。人の操作として入力_状態に残す。
 * 画面を開いたあとにだれかが先に変えていたら、上書きせずに知らせる。
 * @param {string} threadId
 * @param {string} state 新しい状態（TODO_STATE のどれか）
 * @param {string} expected 画面に出ていた状態
 */
function setTodoStateFromWeb(threadId, state, expected) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  // 画面からはどの状態にもできる（「元に戻す」で前の状態に戻すため）
  var allowed = Object.keys(TODO_STATE).map(function (k) { return TODO_STATE[k]; });
  if (allowed.indexOf(state) < 0) throw new Error('この状態にはできません：' + state);
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var hit = rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0];
  if (!hit) return { ok: false, message: 'このやることは見つかりませんでした。画面を読み直してください' };
  var row = hit.values;
  if (!canOperate(me.role, row[T('route')])) return { ok: false, message: 'このやることを変える権限がありません' };
  // いまの状態：データ_やることに、作り直したあとに押された分を重ねたもの（画面に出ているのと同じ）
  var eff = todoStateNow_(threadId, row);
  var cur = eff.state;
  if (expected && cur !== expected) {
    return { ok: false, message: (eff.by ? eff.by + ' さん' : 'ほかの人か自動の更新') + 'が先に「' + cur + '」にしています' };
  }
  // 入力_状態に1行足すだけ（やることのタブは作り直さない。画面には重ねて出し、次の自動の更新でタブにも入る）
  var at = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd HH:mm');
  appendOneRow(SHEETS.MANUAL_STATES, MANUAL_HEADER, [at, threadId, state, me.name || me.email, '画面から']);
  return { ok: true, message: '「' + state + '」にしました', before: cur };
}

/**
 * やること1件のいまの状態（データ_やることの行に、そのあと画面で押した分を重ねる）。
 * @param {string} threadId
 * @param {Array<string>} row データ_やることの行（見えている文字）
 * @return {{state:string, reason:string, followOn:string, by:string}} by：重ねた人の操作をした人（なければ ''）
 */
function todoStateNow_(threadId, row) {
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var mine = latestManualFor_(threadId);
  var manual = {};
  if (mine) manual[threadId] = mine;
  var t = applyManualStates([{
    threadId: threadId, state: row[T('state')], owner: row[T('owner')], since: normalizeDateTime(row[T('since')]),
    followOn: row[T('follow_on')], reason: row[T('reason')], lastDate: normalizeDateTime(row[T('last_date')])
  }], manual, { followDays: Number(settings['追いかけまでの営業日数'] || 2), holidays: boardHolidays_(settings, tz),
                today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') })[0];
  return { state: t.state, reason: t.reason, followOn: t.followOn || '', by: t.manual && mine ? mine.by : '' };
}

/** 入力_状態から、そのスレッドのいちばん新しい人の操作（なければ null）。そのスレッドの行だけを読む。 */
function latestManualFor_(threadId) {
  var out = null;
  rowsWhere_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length, 1, threadId).forEach(function (h) {
    var x = h.values, at = normalizeDateTime(x[0]);
    if (!out || at >= out.at) out = { at: at, state: x[2], by: x[3] };
  });
  return out;
}

/** 画面の「最近自動で動いたもの」から元に戻す。CS と管理者だけ。 */
function undoFromWeb(no) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (me.role !== '管理者' && me.role !== 'CS') return { ok: false, message: '元に戻す権限がありません' };
  // やることのタブは作り直さない（戻した状態は、画面に重ねて出す）
  return { ok: true, message: undoAutoChange(no, me.name || me.email) };
}

// ---- 1件の詳細と「直す」 ----

/** 元のメールを、開いた人の Gmail で探すリンク（Message-ID で探すので、受信箱が違っても同じメールが出る）。 */
function gmailLink_(rfcMessageId, email) {
  var id = String(rfcMessageId || '').replace(/^<|>$/g, '').trim();
  if (!id) return '';
  return 'https://mail.google.com/mail/' + (email ? '?authuser=' + encodeURIComponent(email) : '') +
    '#search/' + encodeURIComponent('rfc822msgid:' + id);
}

/**
 * 1件の詳細（画面の右に開く）。なぜこの行き先・会社・担当・状態なのかと、スレッドのメール。
 * @param {string} threadId
 */
function getTodoDetail(threadId) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (String(threadId).indexOf(CHAT_TODO_PREFIX) === 0) return chatTodoDetail_(threadId, me);
  if (String(threadId).indexOf(HAND_TODO_PREFIX) === 0) return handTodoDetail_(threadId, me);
  var props = PropertiesService.getScriptProperties().getProperties();
  // 見る人によらない中身（振り分け・メール・直しの記録）は、もとのタブが変わるまで覚えておく。
  // 定期実行のあとに、画面に出ているスレッドの分は先に作っておく（warmDetails_）ので、ふだんはシートを読まずに返せる
  var key = 'dt|' + detailGeneration_(props) + '|' + threadId;
  var core = cacheGetJson_(key);
  if (!core) {
    core = detailCore_(threadId, singleDetailSource_());
    if (!core) return { ok: false, message: 'このスレッドは見つかりませんでした。画面を読み直してください' };
    cachePutJson_(key, core, 21600);
  }
  return finishDetail_(core, me, props);
}

/** 詳細の中身の更新の印（振り分け・やること・メール・スレッド・直しの記録・覚えたドメインのどれかが変われば変わる）。 */
function detailGeneration_(props) {
  return tabsVersion(props, [SHEETS.ROUTES, SHEETS.TODOS, SHEETS.MAILS, SHEETS.THREADS, SHEETS.ROUTE_FIXES, SHEETS.DOMAIN_COMPANIES]);
}

/** 1件ずつ読むときの読み先（そのスレッドの行だけを探して読む）。 */
function singleDetailSource_() {
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var one = function (sheet, width, col, id) { return hasTab_(sheet) ? (rowsWhere_(sheet, width, col, id)[0] || {}).values || null : null; };
  return {
    route: function (id) { return one(SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), id); },
    archivedRoute: function (id) { return one(ARCHIVE_SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), id); },
    todo: function (id) { return one(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), id); },
    mails: function (id, archived) {
      var sheet = archived ? ARCHIVE_SHEETS.MAILS : SHEETS.MAILS;
      return hasTab_(sheet) ? rowsWhere_(sheet, MAIL_HEADER.length, M('thread_id'), id).map(function (x) { return x.values; }) : [];
    },
    thread: function (id, archived) { return one(archived ? ARCHIVE_SHEETS.THREADS : SHEETS.THREADS, THREAD_HEADER.length, TH('thread_id'), id); },
    fixes: function (id) { return hasTab_(SHEETS.ROUTE_FIXES) ? rowsWhere_(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER.length, 1, id).map(function (x) { return x.values; }) : []; },
    rules: webRouteRules_(),
    agencyDomains: webCache_('agencyByDomain', 300, agencyByDomain_),
    known: webCache_('knownDomains|' + tabsVersion(PropertiesService.getScriptProperties().getProperties(), [SHEETS.DOMAIN_COMPANIES]),
      21600, knownDomains_)
  };
}

/**
 * 見る人によらない詳細の中身（覚えておく分）。スレッドが見つからなければ null。
 * @param {string} threadId
 * @param {Object} src 読み先（singleDetailSource_ か、まとめて読んだもの）
 */
function detailCore_(threadId, src) {
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var r = src.route(threadId);
  // 古くなって保管のタブへ移したスレッドは、保管のタブから読む（見るだけ。直すのは、続きのメールが来て戻ってから）
  var archived = false;
  if (!r && src.archivedRoute) { r = src.archivedRoute(threadId); archived = !!r; }
  if (!r) return null;
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var t = src.todo(threadId);
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var mails = src.mails(threadId, archived)
    .filter(function (x) { return !x[M('excluded')]; })
    .map(function (x) {
      return { date: normalizeDateTime(x[M('date')]), fromName: x[M('from_name')], fromEmail: x[M('from_email')],
               fromKind: x[M('from_kind')], subject: x[M('subject')], excerpt: x[M('excerpt')],
               attachments: x[M('attachments')], rfcId: x[M('rfc_message_id')] };
    })
    .sort(function (a, b) { return b.date.localeCompare(a.date); });
  // 会社を覚えさせられるドメイン：先方のドメインから、フリーメールと代理店を除いたもの
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var th = src.thread(threadId, archived);
  var domains = String(th ? th[TH('external_domains')] : '').split(/[、,\s]+/).filter(function (d) {
    return d && !src.agencyDomains[d] && !addressIn_('x@' + d, src.rules['フリーメール'] || []);
  });
  return {
    threadId: threadId, archived: archived,
    subject: r[R('subject')], route: r[R('route')], routeReason: r[R('reason')],
    company: r[R('company')], companyBy: r[R('company_by')], agency: r[R('agency')],
    owner: t ? t[T('owner')] : r[R('owner')], fixed: r[R('fixed')], ownerBy: r[R('owner_by')],
    todo: t ? { threadId: threadId, state: t[T('state')], owner: t[T('owner')], since: normalizeDateTime(t[T('since')]),
                followOn: t[T('follow_on')], reason: t[T('reason')], lastDate: normalizeDateTime(t[T('last_date')]) } : null,
    domains: domains.map(function (d) { return { domain: d, company: src.known[d] || '' }; }),
    mails: mails,
    fixHistory: src.fixes(threadId).map(function (x) { return { at: normalizeDateTime(x[0]), field: x[2], value: x[3], by: x[4] }; })
  };
}

/** 入力_状態を、スレッドごとの新しい順の記録（20件まで）にする。 */
function manualHistory_() {
  var out = {};
  if (!hasTab_(SHEETS.MANUAL_STATES)) return out;
  displayRows_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length).forEach(function (x) {
    (out[x[1]] = out[x[1]] || []).push({ at: normalizeDateTime(x[0]), state: x[2], by: x[3] });
  });
  Object.keys(out).forEach(function (k) { out[k] = out[k].sort(function (a, b) { return b.at.localeCompare(a.at); }).slice(0, 20); });
  return out;
}

/** 詳細の中身に、見る人ごとのもの（押せるか・Gmail のリンク）と、画面で押した状態を足して返す。 */
function finishDetail_(core, me, props) {
  var part = boardPart_(props);
  var id = core.threadId;
  var manual = part('manual', [SHEETS.MANUAL_STATES], function () { return hasTab_(SHEETS.MANUAL_STATES) ? latestManualStates_() : {}; });
  var hist = part('manualHist', [SHEETS.MANUAL_STATES], manualHistory_)[id] || [];
  var eff = null;
  if (core.todo) {
    var settings = webSettings_();
    var tz = boardTimeZone_(settings);
    var m = {};
    if (manual[id]) m[id] = manual[id];
    eff = applyManualStates([core.todo], m, { followDays: Number(settings['追いかけまでの営業日数'] || 2),
      holidays: boardHolidays_(settings, tz), today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') })[0];
  }
  var history = core.fixHistory.concat(hist.map(function (h) { return { at: h.at, field: '状態', value: h.state, by: h.by }; }))
    .sort(function (a, b) { return b.at.localeCompare(a.at); });
  var withId = core.mails.filter(function (x) { return x.rfcId; })[0];
  return {
    ok: true,
    threadId: id,
    subject: core.subject,
    route: core.route, routeReason: core.routeReason + (core.archived ? '（古いスレッドなので保管のタブから表示しています）' : ''),
    company: core.company, companyBy: core.companyBy, agency: core.agency,
    owner: core.owner, fixed: core.fixed, ownerBy: core.ownerBy,
    state: eff ? eff.state : '', stateReason: eff ? eff.reason : '（やることにしていない行き先です）',
    followOn: eff ? eff.followOn || '' : '',
    domains: core.domains,
    gmail: withId ? gmailLink_(withId.rfcId, me.email) : '',
    mails: core.mails.map(function (x) { var o = Object.assign({}, x); delete o.rfcId; return o; }),
    history: history.slice(0, 20),
    canOperate: !!core.todo && canOperate(me.role, core.route),
    canFix: !core.archived && canFixRoute(me.role, core.route)
  };
}

/**
 * 画面に出ているスレッド（一覧・帯・要確認・自動の記録）の詳細の中身を、先に作って覚えておく（定期実行のあと）。
 * タブはまとめて1回だけ読む（同じ実行で振り分け・やることを作り直していれば、その読んだ中身を使い回す）。
 * 中身の印が前回と同じなら何もしない。
 */
function warmDetails_(payload, props) {
  var gen = detailGeneration_(props);
  var sp = PropertiesService.getScriptProperties();
  if (sp.getProperty('DETAIL_WARM') === gen) return;
  var want = {};
  // チャットの依頼と手で足したものは、開いたときに読む（メールのスレッドではないので、ここでは作らない）
  var add = function (id) {
    if (id && String(id).indexOf(CHAT_TODO_PREFIX) !== 0 && String(id).indexOf(HAND_TODO_PREFIX) !== 0) want[id] = true;
  };
  (payload.board.groups || []).forEach(function (g) { g.items.forEach(function (t) { add(t.threadId); }); });
  (payload.board.waiting || []).forEach(function (t) { add(t.threadId); });
  (payload.reviews || []).forEach(function (x) { add(x.threadId); });
  (payload.autoLog || []).forEach(function (x) { add(x.threadId); });
  var ids = Object.keys(want);
  if (!ids.length) { sp.setProperty('DETAIL_WARM', gen); return; }

  var byId = function (sheet, width, col) {
    var out = {};
    if (hasTab_(sheet)) displayRows_(sheet, width).forEach(function (r) { if (want[r[col]]) out[r[col]] = r; });
    return out;
  };
  var groupBy = function (sheet, width, col) {
    var out = {};
    if (hasTab_(sheet)) displayRows_(sheet, width).forEach(function (r) { if (want[r[col]]) (out[r[col]] = out[r[col]] || []).push(r); });
    return out;
  };
  var routes = byId(SHEETS.ROUTES, ROUTE_HEADER.length, headerIndex(ROUTE_HEADER, 'thread_id'));
  var todos = byId(SHEETS.TODOS, TODO_HEADER.length, headerIndex(TODO_HEADER, 'thread_id'));
  var threads = byId(SHEETS.THREADS, THREAD_HEADER.length, headerIndex(THREAD_HEADER, 'thread_id'));
  var mails = groupBy(SHEETS.MAILS, MAIL_HEADER.length, headerIndex(MAIL_HEADER, 'thread_id'));
  var fixes = groupBy(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER.length, 1);
  var src = {
    route: function (id) { return routes[id] || null; },
    archivedRoute: null,
    todo: function (id) { return todos[id] || null; },
    mails: function (id) { return mails[id] || []; },
    thread: function (id) { return threads[id] || null; },
    fixes: function (id) { return fixes[id] || []; },
    rules: routeRulesFrom(readTable_(SHEETS.ROUTE_RULES)),
    agencyDomains: agencyByDomain_(),
    known: knownDomains_()
  };
  var batch = {};
  ids.forEach(function (id) {
    var core = detailCore_(id, src);
    if (!core) return;
    var json = JSON.stringify(core);
    var k = 'dt|' + gen + '|' + id;
    if (json.length <= CACHE_CHUNK_) batch[k] = json;
    else cachePutJson_(k, core, 21600);
  });
  try { if (Object.keys(batch).length) CacheService.getScriptCache().putAll(batch, 21600); } catch (e) { /* 覚えられなくても、開いたときに作る */ }
  sp.setProperty('DETAIL_WARM', gen);
}

/**
 * 振り分けを直した1件を、データ_やることの行にも当てる（行き先・会社・担当）。行がなければ false（作り直しが要る）。
 * 行き先を対応不要・申込受付にしたものは、画面のやることには出さない（readTodosForBoard_）。
 * @param {boolean} ownerFixed 担当を直したか（直していなければ、やることの担当はそのまま）
 */
function patchTodoRoute_(threadId, fixed, ownerFixed) {
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var hit = rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0];
  if (!hit) return false;
  var v = hit.values.slice();
  v[T('route')] = fixed.route;
  v[T('company')] = fixed.company;
  if (ownerFixed) v[T('owner')] = fixed.owner;
  board_().getSheetByName(SHEETS.TODOS).getRange(hit.rowNo, 1, 1, TODO_HEADER.length).setNumberFormat('@').setValues(safeRows_([v]));
  touchBoard_(SHEETS.TODOS);
  return true;
}

/** 会社を直すときの候補（データ_契約・データ_ヨミ・データ_受注の会社名）。 */
function getCompanyNames() {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  // 会社名の辞書と同じものを使う（受注・契約などを読み直すまで覚えている）
  return companyNames_().slice().sort();
}

/**
 * 画面の「直す」から、行き先・会社・担当を直す。入力_振り分けの修正に人の操作として残す。
 * 会社を直すときに learnDomain を渡すと、そのドメインからのメールを以後もその会社にする（入力_ドメインの会社）。
 * @param {string} threadId
 * @param {{route?:string, company?:string, owner?:string, learnDomain?:string}} changes 変えるものだけ
 */
function fixRouteFromWeb(threadId, changes) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  changes = changes || {};
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var sh = board_().getSheetByName(SHEETS.ROUTES);
  var hit = rowsWhere_(SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), threadId)[0];
  if (!hit) return { ok: false, message: 'このスレッドは見つかりませんでした。画面を読み直してください' };
  var cur = hit.values;
  if (!canFixRoute(me.role, cur[R('route')])) return { ok: false, message: 'この行を直す権限がありません' };

  var routes = Object.keys(ROUTE).map(function (k) { return ROUTE[k]; });
  var owners = activeMembers_().map(function (m) { return m.name; });
  var add = [], who = me.name || me.email;
  var tz = boardTimeZone_();
  var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
  var trim = function (v) { return String(v == null ? '' : v).trim(); };
  if (changes.route != null && trim(changes.route) !== cur[R('route')]) {
    if (routes.indexOf(trim(changes.route)) < 0) throw new Error('この行き先にはできません：' + changes.route);
    if (me.role === 'セールス' && trim(changes.route) !== ROUTE.SALES && trim(changes.route) !== ROUTE.CS && trim(changes.route) !== ROUTE.CHECK) {
      return { ok: false, message: 'セールスの方は、CS・セールス・要確認のどれかにだけ直せます' };
    }
    add.push([at, threadId, ROUTE_FIX_FIELD.ROUTE, trim(changes.route), who, '画面から']);
  }
  if (changes.company != null && trim(changes.company) && trim(changes.company) !== cur[R('company')]) {
    if (trim(changes.company).length > 100) throw new Error('会社名が長すぎます');
    add.push([at, threadId, ROUTE_FIX_FIELD.COMPANY, trim(changes.company), who, '画面から']);
  }
  if (changes.owner != null && trim(changes.owner) && trim(changes.owner) !== cur[R('owner')]) {
    if (owners.indexOf(trim(changes.owner)) < 0) throw new Error('設定_メンバーにいない人です：' + changes.owner);
    add.push([at, threadId, ROUTE_FIX_FIELD.OWNER, trim(changes.owner), who, '画面から']);
  }
  var learn = trim(changes.learnDomain).toLowerCase();
  if (learn) {
    if (!(trim(changes.company) || cur[R('company')])) return { ok: false, message: '覚えさせる会社名を入れてください' };
    var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
    var th = (rowsWhere_(SHEETS.THREADS, THREAD_HEADER.length, TH('thread_id'), threadId)[0] || {}).values;
    var doms = String(th ? th[TH('external_domains')] : '').split(/[、,\s]+/);
    if (doms.indexOf(learn) < 0) throw new Error('このスレッドのドメインではありません：' + learn);
  }
  if (!add.length && !learn) return { ok: false, message: '変わったところがありません' };

  withLock_(function () {
    if (add.length) appendDataRows_(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER, add);
    if (learn) {
      appendDataRows_(SHEETS.DOMAIN_COMPANIES, DOMAIN_COMPANY_HEADER,
        [[at, learn, trim(changes.company) || cur[R('company')], who, threadId]]);
    }
  });
  var todoPatched = false;
  if (learn) {
    // 同じドメインのほかのスレッドも変わるので、振り分けを作り直す
    buildRouteTab();
  } else {
    // この1行だけに直しを当てる（自動の理由はそのまま）。読んだあとに振り分けが作り直されていることもあるので、探し直す
    withLock_(function () {
      var now = rowsWhere_(SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), threadId)[0];
      if (!now) return;
      var v = now.values;
      var x = {
        threadId: v[R('thread_id')], lastDate: v[R('last_date')], subject: v[R('subject')], route: v[R('route')],
        reason: v[R('reason')], company: v[R('company')], companyBy: v[R('company_by')], agency: v[R('agency')],
        owner: v[R('owner')], lastKind: v[R('last_kind')], externalWrote: v[R('external_wrote')],
        excerpt: v[R('excerpt')], groups: v[R('groups')], ownerBy: v[R('owner_by')]
      };
      var fixed = applyRouteFix(x, routeFixes_()[threadId]);
      sh.getRange(now.rowNo, 1, 1, ROUTE_HEADER.length).setNumberFormat('@').setValues(safeRows_([routeRow_(fixed)]));
      touchBoard_(SHEETS.ROUTES);
      // やることも、このスレッドの1行だけ直す（全体は作り直さない。状態は次の自動の更新で決め直す）
      todoPatched = patchTodoRoute_(threadId, fixed, add.some(function (a) { return a[2] === ROUTE_FIX_FIELD.OWNER; }));
    });
  }
  // 同じドメインを覚えさせたとき（ほかのスレッドも変わる）と、やることがまだない行を直したときだけ、やることを作り直す
  if (!todoPatched) buildTodoTab();
  var parts = add.map(function (a) { return a[2] + 'を「' + a[3] + '」'; });
  if (learn) parts.push(learn + ' からのメールを「' + (trim(changes.company) || cur[R('company')]) + '」として覚える');
  return { ok: true, message: parts.join('、') + 'にしました' };
}

// ---- 要確認：決定報告と受注シートのずれ ----

var REVIEW_DONE_HEADER = ['日時 (at)', '種類 (kind)', 'キー (key)', '対応 (action)', 'だれ (by)', 'メモ (note)'];

/** 確認済みにできる人（見るだけの人はできない）。 */
function canResolveReview_(role) {
  return role === '管理者' || role === 'CS' || role === 'セールス';
}

/** 担当できる CS（設定_メンバーの立場が CS で、担当の終了日を過ぎていない人）。 */
function availableCs_(today) {
  return webMembers_().filter(function (m) { return m.role === 'CS' && m.name && (!m.until || today <= m.until); })
    .map(function (m) { return m.name; });
}

/** 入力_要確認の対応から、人が決めた担当。 */
function reviewAssignees_() {
  return reviewAssignees(hasTab_(SHEETS.REVIEW_DONE) ? displayRows_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length) : []);
}

/** 入力_要確認の対応から、確認済みのキー。 */
function resolvedReviewKeys_() {
  return resolvedReviewKeys(hasTab_(SHEETS.REVIEW_DONE) ? displayRows_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length) : []);
}

/** データ_決定報告の照合の1行を、画面に出す形にする。 */
function decisionMatchRow_(r) {
  var DM = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
  var x = {
    posted: normalizeDateTime(r[DM('posted')]), sender: r[DM('sender')], decisionKind: r[DM('kind')], company: r[DM('company')],
    operator: r[DM('operator')], agency: r[DM('agency')], media: r[DM('media')], amount: r[DM('amount')],
    start: r[DM('start')], end: r[DM('end')], autoRenew: r[DM('auto_renew')], onbo: r[DM('onbo')],
    result: r[DM('result')], orderRow: r[DM('order_row')], notes: r[DM('notes')], heading: r[DM('heading')],
    messageId: r[DM('message_id')]
  };
  x.key = decisionReviewKey(x);
  return x;
}

/** 受注シートのタブの gid（リンク用）。一度読んだら覚えておく。 */
function ordersSheetLink_(settings, row) {
  var id = String(settings['受注シートID'] || '').trim();
  if (!id) return '';
  var props = PropertiesService.getScriptProperties();
  var tab = String(settings['受注シートのタブ名'] || '');
  var cacheKey = 'ORDERS_GID_' + tab;
  var gid = props.getProperty(cacheKey);
  if (gid == null) {
    try {
      var sh = SpreadsheetApp.openById(id).getSheetByName(tab);
      gid = sh ? String(sh.getSheetId()) : '';
      props.setProperty(cacheKey, gid);
    } catch (e) { gid = ''; }
  }
  return 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(id) + '/edit' +
    (gid !== '' ? '#gid=' + gid + (row ? '&range=' + row + ':' + row : '') : '');
}

/** Google Chat の投稿（スレッド）を開くリンク。 */
function chatLink_(messageName, threadName) {
  var sp = /^spaces\/([^/]+)/.exec(String(threadName || messageName || ''));
  if (!sp) return '';
  var th = /\/threads\/([^/]+)$/.exec(String(threadName || ''));
  return 'https://chat.google.com/room/' + encodeURIComponent(sp[1]) + (th ? '/' + encodeURIComponent(th[1]) : '');
}

/**
 * 要確認（決定報告と受注シート）1件の詳細：決定報告の投稿の本文と、受注シートの行。
 * @param {string} key decisionReviewKey
 */
function getDecisionDetail(key) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  // キーの先頭はメッセージID、2つ目は受注シートの行。どちらかの列で探して、その行だけ読む
  var parts = String(key || '').split('|');
  var DMI = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
  var cands = parts[0] ? rowsWhere_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length, DMI('message_id'), parts[0])
    : rowsWhere_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length, DMI('order_row'), parts[1]);
  var x = cands.map(function (h) { return decisionMatchRow_(h.values); }).filter(function (y) { return y.key === key; })[0];
  if (!x) return { ok: false, message: 'この件はもうありません（照合し直して、ずれがなくなった可能性があります）。画面を読み直してください' };

  var post = null;
  if (x.messageId) {
    var C = function (k) { return headerIndex(CHAT_HEADER, k); };
    var p = (rowsWhere_(SHEETS.DECISIONS, CHAT_HEADER.length, C('message_id'), x.messageId)[0] || {}).values;
    if (p) post = { posted: normalizeDateTime(p[C('created')]), sender: p[C('sender')], text: p[C('text')],
                    link: chatLink_(p[C('message_id')], p[C('thread_id')]) };
  }
  var order = null;
  if (x.orderRow && hasTab_(SHEETS.ORDERS)) {
    var O = function (k) { return headerIndex(ORDER_HEADER, k); };
    var tz = boardTimeZone_(settings);
    var o = (rowsWhere_(SHEETS.ORDERS, ORDER_HEADER.length, O('row'), x.orderRow)[0] || {}).values;
    if (o) {
      var d = function (k) { return normalizeDateCell(o[O(k)], tz) || String(o[O(k)] || ''); };
      order = { row: x.orderRow, date: d('order_date'), kind: o[O('kind')], company: o[O('company')], operator: o[O('operator')],
                agency: o[O('agency')], media: o[O('media')], start: d('start'), end: d('end'), autoRenew: String(o[O('auto_renew')]),
                raw: o[O('raw_name')], flags: o[O('flags')], notes: o[O('notes')] };
    }
  }
  var history = rowsWhere_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length, 2, key)
    .map(function (h) { var r = h.values; return { at: r[0], action: r[3], by: r[4], note: r[5] }; }).reverse();
  x.todo = reviewTodo('決定報告と受注シート', x.result);
  x.need = reviewNeed('決定報告と受注シート', x.result);
  var today = Utilities.formatDate(new Date(), boardTimeZone_(settings), 'yyyy-MM-dd');
  var csNames = availableCs_(today);
  var assigned = assignReviewers([x], csNames, {}, reviewAssignees_())[0];
  return {
    reviewer: assigned.reviewer, reviewerBy: assigned.reviewerBy, csNames: csNames,
    ok: true, item: x, post: post, order: order, history: history,
    sheetLink: ordersSheetLink_(settings, x.orderRow),
    canResolve: canResolveReview_(me.role)
  };
}

/**
 * 要確認を確認済みにする（action = '確認済み'）か、確認済みを戻す（action = '戻す'）。
 * 受注シートや決定報告には書かない。CSボードの入力_要確認の対応に名前つきで残すだけ。
 */
function resolveReviewFromWeb(key, action, note) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (!canResolveReview_(me.role)) return { ok: false, message: '確認済みにする権限がありません' };
  if (action !== '確認済み' && action !== '戻す' && action !== '担当') throw new Error('この対応はできません：' + action);
  var tzNow = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd');
  if (action === '担当' && availableCs_(tzNow).indexOf(String(note || '')) < 0) {
    return { ok: false, message: '担当にできるのは、設定_メンバーの CS（担当の終了日を過ぎていない人）だけです' };
  }
  if (!key || String(key).length > 2000) throw new Error('キーが正しくありません');
  var at = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd HH:mm:ss');
  // 1行足すだけ（ロックを待たない。1時間おきの読み直しが動いていても待たせない）
  appendOneRow(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER,
    [at, /^thread:/.test(key) ? 'メールの振り分け' : /^orders:/.test(key) ? '受注シートへの反映' : '決定報告と受注シート', key, action, me.name || me.email,
      String(note || '').slice(0, 200)]);
  return { ok: true, message: action === '確認済み' ? '完了にしました（要確認から外れます）' :
    action === '担当' ? '担当を ' + note + ' さんにしました' : '要確認に戻しました' };
}

/** 帯の「完了」（先方待ち・社内待ち）：やることを完了にする。setTodoStateFromWeb と同じ確かめをする。 */
function resolveWaitingFromWeb(threadId, expected) {
  return setTodoStateFromWeb(threadId, TODO_STATE.DONE, expected);
}

/** 受注シートを直したあとに、受注シートを読み直して決定報告と照合し直す。 */
function rematchFromWeb() {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (!canResolveReview_(me.role)) return { ok: false, message: '照合し直す権限がありません' };
  importOrders();
  var msg = buildDecisionMatchTab();
  return { ok: true, message: '受注シートを読み直して照合しました。' + msg };
}

/**
 * データの最終読み込み（画面の上に出す）。定期実行の直近の結果から、読み取りまで済んだ時刻と、遅れていないかを出す。
 * 遅れ：決まった間隔の3回分（シートは2回分）を過ぎても読めていない、または直近が失敗。
 */
function dataFreshness_(settings, now, tz, allProps) {
  // allProps：getProperties() の結果（渡されなければここで1回だけ読む）
  var props = allProps || PropertiesService.getScriptProperties().getProperties();
  var mailMin = nearestAllowed_(settings['メールの取り込み間隔（分）'] || 5, MAIL_MINUTES_ALLOWED_);
  var decMin = nearestAllowed_(settings['決定報告の読み取り間隔（分）'] || 10, MAIL_MINUTES_ALLOWED_);
  var sheetHours = nearestAllowed_(settings['シートの読み直し間隔（時間）'] || 1, SHEET_HOURS_ALLOWED_);
  var decWindow = decisionWindowOpen_(settings, now);
  var items = [
    { key: 'mail', label: 'メール', limitMin: mailMin * 3 + 2, every: mailMin + '分おき' },
    { key: 'decisions', label: '決定報告', limitMin: decWindow ? decMin * 3 + 2 : sheetHours * 120 + 10, alt: 'sheets',
      every: '平日 ' + (settings['決定報告を細かく読む時間帯'] || '09:00-20:00') + ' は' + decMin + '分おき、ほかは' + sheetHours + '時間おき' },
    { key: 'chat', label: 'チャット', limitMin: decWindow ? decMin * 3 + 2 : sheetHours * 120 + 10,
      every: '平日 ' + (settings['決定報告を細かく読む時間帯'] || '09:00-20:00') + ' は' + decMin + '分おき、ほかは' + sheetHours + '時間おき' },
    { key: 'sheets', label: '受注・請求・Zoho', limitMin: sheetHours * 120 + 10, every: sheetHours + '時間おき' }
  ];
  var read = function (k) { try { return JSON.parse(props['STATUS_' + k] || 'null'); } catch (e) { return null; } };
  var parse = function (at) { return at ? Utilities.parseDate(at, tz, 'yyyy-MM-dd HH:mm') : null; };
  return items.map(function (it) {
    var st = read(it.key);
    var done = st ? (st.done || (st.ok ? st.at : '')) : '';
    // 時間外の決定報告は、シートの読み直しと一緒に読むので、新しい方を出す
    if (it.alt) {
      var alt = read(it.alt), altDone = alt ? (alt.done || (alt.ok ? alt.at : '')) : '';
      if (altDone > done) done = altDone;
    }
    var d = parse(done);
    var ageMin = d ? Math.round((now.getTime() - d.getTime()) / 60000) : null;
    return { label: it.label, every: it.every, done: done, ok: !st || st.ok !== false, stale: ageMin == null || ageMin > it.limitMin,
             result: st ? String(st.result || '').slice(0, 160) : 'まだ自動では読んでいません' };
  });
}

/** チャットの依頼の詳細（データ_チャットのスレッドの投稿と、Google Chat へのリンク）。 */
function chatTodoDetail_(threadId, me) {
  var key = String(threadId).slice(CHAT_TODO_PREFIX.length);
  var C = function (k) { return headerIndex(CHAT_MSG_HEADER, k); };
  var rows = rowsWhere_(SHEETS.CHAT_MSGS, CHAT_MSG_HEADER.length, C('thread_id'), key);
  if (!rows.length) rows = rowsWhere_(SHEETS.CHAT_MSGS, CHAT_MSG_HEADER.length, C('message_id'), key);
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var todo = (rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0] || {}).values;
  // 状態は、やることのタブに、作り直したあとに画面で押した分を重ねたもの（一覧と同じ）
  var eff = todo ? todoStateNow_(threadId, todo) : null;
  if (!todo && !rows.length) return { ok: false, message: 'このチャットは見つかりませんでした。画面を読み直してください' };
  // やることになっていないチャット（要確認の「チャットの変更」から開いたときなど）も、投稿は見せる
  if (!todo) {
    todo = TODO_HEADER.map(function () { return ''; });
    todo[T('route')] = ROUTE.CS;
    todo[T('subject')] = '［' + rows[0].values[C('room')] + '］' + cleanText(rows[0].values[C('text')]).slice(0, 60);
    todo[T('reason')] = '（やることにしていないチャットです）';
  }
  var noTodo = !todo[T('state')];
  if (eff) { todo[T('state')] = eff.state; todo[T('reason')] = eff.reason; }
  var msgs = rows.map(function (h) { return h.values; }).map(function (v) {
    return { date: normalizeDateTime(v[C('created')]), fromName: v[C('sender')] || '（名前なし）', fromEmail: '', fromKind: 'チャット',
             subject: '', excerpt: v[C('text')], attachments: v[C('reactions')] ? 'リアクション ' + v[C('reactions')] : '' };
  }).sort(function (a, b) { return b.date.localeCompare(a.date); });
  var first = rows.length ? rows[0].values : null;
  var history = rowsWhere_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length, 1, threadId).map(function (h) {
    var x = h.values; return { at: normalizeDateTime(x[0]), field: '状態', value: x[2], by: x[3] };
  }).sort(function (a, b) { return b.at.localeCompare(a.at); });
  var route = todo[T('route')];
  return {
    ok: true, chat: true, threadId: threadId, subject: todo[T('subject')],
    route: route, routeReason: 'Google Chat の「' + (first ? first[C('room')] : '') + '」ルームの依頼',
    company: todo[T('company')], companyBy: todo[T('company')] ? 'チャットの本文' : '', agency: '',
    owner: todo[T('owner')], ownerBy: '', fixed: '',
    state: todo[T('state')], stateReason: todo[T('reason')], followOn: '',
    domains: [], gmail: '', chatLink: first ? chatLink_(first[C('message_id')], first[C('thread_id')]) : '',
    mails: msgs, history: history.slice(0, 20),
    canOperate: !noTodo && canOperate(me.role, route), canFix: false
  };
}

// ---- 手順10：ヨミと契約中 ----

/** データのタブを、見出しの key を名前にした入れ物の並びで読む（日付は 'yyyy-MM-dd'）。 */
function rowsAsObjects_(sheetName, header, tz) {
  if (!hasTab_(sheetName)) return [];
  var keys = header.map(function (h) { var m = /\(([^)]+)\)\s*$/.exec(h); return m ? m[1] : h; });
  return readTable_(sheetName).map(function (r) {
    var o = {};
    keys.forEach(function (k, i) {
      var v = r[i];
      o[k] = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : (v === true ? 'TRUE' : v === false ? '' : String(v == null ? '' : v));
    });
    return o;
  });
}

/**
 * ヨミと契約中の画面のデータ（google.script.run から呼ぶ）。印が同じならデータは読まない。
 * @param {string=} clientVersion
 */
function getPipelineData(clientVersion) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var version = pipelineVersion_(PropertiesService.getScriptProperties().getProperties(), today);
  if (clientVersion && clientVersion === version) return { same: true, version: version };
  var payload = webCache_('pipe|' + version, 21600, function () { return pipelinePayload_(settings, tz); });
  return Object.assign(payload, { same: false, version: version, today: today });
}

/**
 * ヨミと契約中の画面の更新の印。使うタブ（やること・契約・ヨミ・見積）が変わったときだけ変わる
 * （「完了」を押したり、メールを取り込んだりしただけでは作り直さない）。
 */
function pipelineVersion_(props, today) {
  return tabsVersion(props, [SHEETS.TODOS, SHEETS.CONTRACTS, SHEETS.YOMI, SHEETS.QUOTES]) + '|' + today;
}

/** ヨミと契約中の画面のデータの本体（全員で使い回す）。 */
function pipelinePayload_(settings, tz) {
  // やることが残っている会社（完了以外）。契約中の「稼働中」は、この会社だけカードにする
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var busy = {};
  displayRows_(SHEETS.TODOS, TODO_HEADER.length).forEach(function (r) {
    if (r[T('state')] !== TODO_STATE.DONE && r[T('company')]) busy[nameKey(r[T('company')])] = true;
  });
  var soonDays = Number(settings['満了が近いとみなす日数'] || 30);
  // 媒体の書き方をそろえる（設定_媒体）
  var aliases = {};
  if (hasTab_(SHEETS.MEDIA)) {
    readTable_(SHEETS.MEDIA).forEach(function (r) { if (r[0] && r[1]) aliases[mediaKey(r[0])] = String(r[1]).trim(); });
  }
  var withMedia = function (rows) { rows.forEach(function (r) { r.media = normalizeMediaList(r.media, aliases); }); return rows; };
  var contractRows = withMedia(rowsAsObjects_(SHEETS.CONTRACTS, CONTRACT_HEADER, tz));
  return {
    yomi: buildYomiColumns(withMedia(rowsAsObjects_(SHEETS.YOMI, YOMI_HEADER, tz)), rowsAsObjects_(SHEETS.QUOTES, QUOTE_HEADER, tz),
      Number(settings['見積で失注とみなす日数'] || 90), Number(settings['失注を残す日数'] || 90)),
    contracts: buildContractColumns(contractRows, busy, soonDays),
    past: buildPastColumns(contractRows),
    ordersUrl: ordersSheetLink_(settings, '')
  };
}

/**
 * 画面のデータを先に作って覚えておく（定期実行のあとに呼ぶ）。データが変わったあと最初に開いた人を待たせないため。
 * 覚えているものがあれば何もしない。
 */
function warmWebCaches_() {
  try {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var now = new Date();
    var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
    var props = PropertiesService.getScriptProperties().getProperties();
    var version = (props[BOARD_VERSION_KEY_] || '0') + '|' + today;
    var payload = webCache_('board|' + version, 21600, function () { return boardPayload_(settings, tz, now, today, props); });
    // 画面に出ているスレッドの詳細も先に作っておく（開いたときに待たせないため）
    try { warmDetails_(payload, props); } catch (e) { /* 先回りできなくても、開いたときに作る */ }
    var pv = pipelineVersion_(props, today);
    webCache_('pipe|' + pv, 21600, function () { return pipelinePayload_(settings, tz); });
  } catch (e) { /* 先回りできなくても、画面を開いたときに作る */ }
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

/**
 * ヨミの段階を判定する（純粋関数）。
 * @param {Array<Array>} orders データ_受注の行
 * @param {Array<Array>} deals データ_Zoho商談の行
 * @param {string} today 'yyyy-mm-dd'
 * @param {{trialDays:number, stuckDays:number, zohoOnlyDays:number, lostStages:string[],
 *          trialStages:string[], decidingStages:string[], agentWords:string[]}} opt
 *   ステージ名と for エージェントの言葉は設定_全般から渡す（コードに書かない）
 * @param {function(*):string} toYmd
 * @return {{rows:Array<Array>, moved:number, lost:number}}
 */
function buildYomi(orders, deals, today, opt, toYmd) {
  var O = function (k) { return headerIndex(ORDER_HEADER, k); };
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };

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
    if (opt.trialStages.indexOf(String(d.row[D('stage')])) < 0) return;
    var nameKeyless = name.replace(/\s+/g, '').toLowerCase();
    if (opt.agentWords.some(function (w) { return nameKeyless.indexOf(w.replace(/\s+/g, '').toLowerCase()) >= 0; })) return;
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
    if (opt.lostStages.indexOf(stage) >= 0) { lost++; return; }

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
    if (opt.decidingStages.indexOf(stage) >= 0) {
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
    var tz = boardTimeZone_(settings);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var opt = {
      trialDays: Number(settings['トライアルの日数'] || 7),
      stuckDays: Number(settings['ヨミで止まっているとみなす日数'] || 7),
      zohoOnlyDays: Number(settings['Zohoだけのトライアルを拾う日数'] || 90),
      lostStages: requireList_(settings, 'Zohoで失注とみなすステージ'),
      trialStages: requireList_(settings, 'Zohoでトライアル中とみなすステージ'),
      decidingStages: requireList_(settings, 'Zohoで本契約判断中とみなすステージ'),
      agentWords: requireList_(settings, 'for AGENTとみなす商談名の言葉')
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
  // CSV を新しい順に並べ、見出しが合う最初の1つだけを読む（古い CSV がたまっても重くならない）
  var list = [];
  var it = DriveApp.getFolderById(folderId).getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (/\.csv$/i.test(f.getName()) || f.getMimeType() === 'text/csv') list.push({ file: f, updated: f.getLastUpdated() });
  }
  list.sort(function (a, b) { return b.updated.getTime() - a.updated.getTime(); });
  for (var i = 0; i < list.length; i++) {
    var rows = Utilities.parseCsv(list[i].file.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
    var cols = rows.length ? colsFn(rows[0]) : null;
    if (cols) return { file: list[i].file, rows: rows, cols: cols, updated: list[i].updated };
  }
  return null;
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

// ===== web/Index.html =====
var WEB_INDEX_HTML_ = "<!doctype html>\n<html lang=\"ja\">\n<head>\n<meta charset=\"utf-8\">\n<base target=\"_top\">\n<style>\n:root{--bg:#F6F5F1;--card:#FFFFFF;--line:#E2E0DA;--text:#1B1C1E;--mut:#5B5E66;--cs:#2643C9;--sales:#B85A00;--hot:#9F1D12;\n  --strip:#FFF8E6;--stripLine:#D9B45A;--stripText:#6B4700;--ok:#1D6B2C}\n*{box-sizing:border-box}\n[hidden]{display:none !important}\nbody{margin:0;background:var(--bg);color:var(--text);font:12px/1.5 \"Hiragino Sans\",\"Noto Sans JP\",\"Yu Gothic UI\",sans-serif}\nheader{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:10px 20px;background:#1F2A44;color:#fff}\nheader .logo{font-weight:700;font-size:15px}\nheader nav{display:flex;gap:4px;flex-wrap:wrap}\nheader nav a{color:#C9D2E8;text-decoration:none;padding:6px 10px;border-radius:7px;font-size:13px;white-space:nowrap}\nheader nav a.on{background:rgba(255,255,255,.14);color:#fff}\nheader nav a.soon{opacity:.55;pointer-events:none}\nheader .me{font-size:12px;color:#C9D2E8}\nheader .fresh{margin-left:auto;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font-size:13px;color:#fff;\n  background:rgba(255,255,255,.10);border-radius:8px;padding:5px 12px}\nheader .fresh .lb{color:#C9D2E8;font-size:12px}\nheader .fresh .f{white-space:nowrap}\nheader .fresh .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:#5BD27A}\nheader .fresh .f.stale .dot{background:#F2B33D}\nheader .fresh .f.ng .dot{background:#FF6B5B}\nheader .fresh .f.stale b,header .fresh .f.ng b{color:#FFD58A}\nheader .fresh .now{color:#C9D2E8;font-size:11px}\nmain{display:flex;gap:12px;flex-wrap:wrap;padding:14px 20px 28px}\n.col{flex:999 1 640px;min-width:0;display:flex;flex-direction:column;gap:10px}\naside{flex:0 1 270px;min-width:230px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;align-self:flex-start}\nh1{margin:0;font-size:20px}\n.head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px}\n.mut{color:var(--mut)}\n.seg{margin-left:auto;display:flex;border:1px solid var(--line);border-radius:7px;overflow:hidden;background:#fff}\n.seg button{border:0;background:none;padding:5px 12px;font:inherit;cursor:pointer;color:var(--mut)}\n.seg button.on{background:var(--text);color:#fff}\n.strip{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:9px 14px;border-radius:10px;font-size:13px;\n  background:var(--strip);border:1px dashed var(--stripLine)}\n.strip b{color:var(--stripText)}\n.strip button{margin-left:auto;border:0;background:none;color:var(--cs);font:inherit;cursor:pointer}\n.panel{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:6px 10px}\n.panel .row{display:grid;grid-template-columns:52px 150px minmax(0,1fr) 110px 14px;gap:10px;align-items:center;padding:7px 4px;border-top:1px solid #F0EEE9}\n.panel .row .st{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}\n.panel .row .ch,.it .ch{color:#A3A099;font-size:15px;text-align:right}\n.panel .row .tw{min-width:0}\n.panel .row .tw b{font-weight:700}\n.panel .row .tw .line1{display:block}\n.panel .row .tw > b{display:block}\n.panel .row .tw .sub{display:block;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.panel .grp{font-weight:700;font-size:12px;color:var(--stripText);padding:8px 4px 2px;border-top:1px solid #F0EEE9}\n.panel .grp:first-child{border-top:0}\n.panel .grp .n{color:var(--mut);font-weight:400;margin-left:6px}\n.panel.rev .row{grid-template-columns:52px 170px minmax(0,1fr) 92px 92px 14px}\n.done-btn{border:1px solid #9FC5A8;background:#F1FAF3;color:var(--ok);border-radius:6px;padding:3px 0;font:inherit;font-size:12px;\n  cursor:pointer;width:48px}\n.done-btn:hover{background:#DFF2E4}\n.done-btn:disabled{opacity:.4;cursor:default}\n.panel .row .who{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.it .c3{font-weight:700}\n.kd{display:inline-block;font-size:10px;padding:1px 6px;border-radius:4px;white-space:nowrap}\n.kd-mail{background:#EDE7F3;color:#5B2A70}.kd-ord{background:#FCEBDD;color:#8A3B00}.kd-chat{background:#E3F4EC;color:#1D6B2C}.kd-dec{background:#E6EEF8;color:#1F4E8C}\n.kd-hand{background:#FFF1D6;color:#7A4B00}\n/* やることを手で足すフォーム */\n.add{display:grid;grid-template-columns:1fr 1fr;gap:12px 10px;margin-top:12px}\n.add .full{grid-column:1/-1}\n.add label,.add .lb{display:block;color:var(--mut);margin-bottom:3px}\n.add .req{color:var(--hot);margin-left:4px}\n.add textarea,.add input,.add select{font:inherit;font-size:14px;padding:7px 9px;border:1px solid #CFCCC4;border-radius:7px;width:100%;background:#fff;color:var(--text)}\n.add textarea{min-height:96px;resize:vertical;line-height:1.6}\n.add .btns .btn{font-size:13px;padding:6px 12px}\n.add .go{justify-self:start;font-size:14px;padding:7px 22px}\n.cmp{width:100%;border-collapse:collapse;font-size:12px}\n.cmp th,.cmp td{border-top:1px solid #F0EEE9;padding:5px 6px;text-align:left;vertical-align:top}\n.cmp th{color:var(--mut);font-weight:400;width:64px}\n.cmp thead th{color:var(--mut);font-size:11px}\n.cmp tr.diff td{background:#FFF1EE;color:var(--hot);font-weight:600}\n.post{white-space:pre-wrap;word-break:break-word;border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:#FAF9F6}\n.note-in{font:inherit;padding:5px 7px;border:1px solid #CFCCC4;border-radius:6px;width:100%;margin:6px 0}\n.panel .row:first-child{border-top:0}\n.sec{font-weight:700;font-size:13px;padding:6px 2px 2px}\n.sec .n{color:var(--mut);font-weight:400;margin-left:6px}\n.sec.over{color:var(--hot)}\n.list{background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden}\n.it{display:grid;grid-template-columns:52px 30px minmax(220px,1fr) 170px 150px 56px 14px;gap:8px;align-items:center;padding:7px 10px;border-top:1px solid #F0EEE9}\n.it:first-child{border-top:0}\n.it.over{background:#FFF5F3}\n.it .do{min-width:0}\n.it .do b{display:block;font-weight:600}\n.it .do .sub{display:block;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.it .do .need{display:block;color:#3E4148;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.it .hot b{color:var(--hot)}\n.u{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;font-weight:700;font-size:11px;color:#fff}\n.u-S{background:var(--hot)}.u-A{background:#B26A00}.u-B{background:#2F63C4}.u-C{background:#8A8D93}\n.rl{display:inline-block;font-size:10px;padding:0 5px;border-radius:4px;margin-right:4px;color:#fff}\n.rl-cs{background:var(--cs)}.rl-sales{background:var(--sales)}.rl-check{background:#8A3D99}\n.due{text-align:right;font-variant-numeric:tabular-nums}\n.due.hot{color:var(--hot);font-weight:700}\n.empty{padding:14px;color:var(--mut)}\n.cell{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.alog{border-top:1px solid #F0EEE9;padding:7px 0}\n.alog:first-of-type{border-top:0}\n.alog .t{color:var(--mut);font-size:11px}\n.alog button{border:0;background:none;color:var(--cs);font:inherit;font-size:11px;cursor:pointer;float:right}\n.alog .nm{font-weight:700;margin-top:2px}\n.alog .sj{color:var(--mut);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.alog .chain{margin:2px 0}\n.alog .why1{color:var(--mut);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.alog.click{cursor:pointer;margin:0 -6px;padding:7px 6px;border-radius:6px}\n.alog.click:hover{background:#FAF9F6}\n.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1B1C1E;color:#fff;padding:9px 14px;border-radius:9px;\n  display:none;gap:14px;align-items:center;font-size:13px;z-index:11}\n.toast button{border:0;background:none;color:#9DB4FF;font:inherit;cursor:pointer}\n.foot{font-size:11px;color:var(--mut)}\n.it,.panel .row.click{cursor:pointer}\n.it:hover,.panel .row.click:hover{background:#FAF9F6}\n.it.sel{box-shadow:inset 3px 0 0 var(--cs);background:#F3F5FD}\n.it:focus-visible,.panel .row.click:focus-visible{outline:2px solid var(--cs);outline-offset:-2px}\n.unk{color:var(--mut);border-bottom:1px dashed #B9B6AE}\n.drawer{position:fixed;top:0;right:0;bottom:0;width:min(480px,100%);background:#fff;border-left:1px solid var(--line);\n  box-shadow:-10px 0 28px rgba(0,0,0,.10);z-index:9;overflow:auto;padding:14px 18px 32px;display:none}\n.drawer.open{display:block}\n.drawer h2{margin:2px 0 2px;font-size:17px}\n.drawer h3{margin:18px 0 6px;font-size:13px}\n.drawer .x{float:right;border:1px solid var(--line);background:#fff;border-radius:7px;padding:3px 10px;font:inherit;cursor:pointer}\n.btn{display:inline-block;border:1px solid var(--line);background:#fff;border-radius:7px;padding:5px 11px;font:inherit;cursor:pointer;\n  color:var(--text);text-decoration:none}\n.btn.pri{background:var(--cs);border-color:var(--cs);color:#fff}\n.btn.on{background:var(--text);border-color:var(--text);color:#fff}\n.btn:disabled{opacity:.45;cursor:default}\n.btns{display:flex;flex-wrap:wrap;gap:6px}\n.why{display:grid;grid-template-columns:64px 1fr;gap:6px 10px;margin:0}\n.why dt{color:var(--mut)}\n.why dd{margin:0;min-width:0}\n.why .s{display:block;color:var(--mut);font-size:11px}\n.fix{display:grid;grid-template-columns:64px 1fr;gap:8px 10px;align-items:center;background:#FAF9F6;border:1px solid var(--line);\n  border-radius:9px;padding:10px}\n.fix select,.fix input[type=text]{font:inherit;padding:5px 7px;border:1px solid #CFCCC4;border-radius:6px;width:100%;background:#fff}\n.fix .full{grid-column:1/-1}\n.mail{border:1px solid var(--line);border-radius:9px;padding:8px 10px;margin-bottom:8px}\n.mail .h{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}\n.mail .h .k{font-size:10px;padding:0 5px;border-radius:4px;background:#ECEAE4;color:var(--mut)}\n.mail .b{white-space:pre-wrap;word-break:break-word;margin-top:4px}\n.hist{font-size:11px;color:var(--mut)}\n#pipeView{padding:14px 20px 28px}\n.phead{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-bottom:10px}\n.pfil{margin-left:auto;display:flex;flex-wrap:wrap;gap:8px;align-items:center}\n.pfil select,.pfil input{font:inherit;padding:4px 7px;border:1px solid #CFCCC4;border-radius:6px;background:#fff}\n.chip{border:1px solid var(--line);background:#fff;border-radius:999px;padding:4px 12px;font:inherit;cursor:pointer}\n.chip.on{background:var(--hot);border-color:var(--hot);color:#fff}\n.kanban{display:flex;gap:10px;overflow-x:auto;align-items:flex-start;padding-bottom:8px}\n.kcol{flex:0 0 260px;background:#EEECE6;border-radius:10px;padding:8px;max-height:calc(100vh - 170px);overflow-y:auto}\n.kcol h3{margin:2px 4px 2px;font-size:13px;display:flex;gap:6px;align-items:baseline}\n.kcol h3 .bar{width:4px;height:14px;border-radius:2px;display:inline-block;align-self:center}\n.kcol .cnt{color:var(--mut);font-weight:400}\n.kcol .knote{color:var(--mut);font-size:11px;margin:0 4px 6px}\n.kc{background:#fff;border:1px solid var(--line);border-radius:8px;padding:7px 9px;margin-bottom:6px;cursor:pointer;\n  height:92px;overflow:hidden;display:flex;flex-direction:column;gap:2px}\n.kc > div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.kc:hover{border-color:#B9B6AE}\n.kc .kt{display:inline-block;font-size:10px;padding:0 5px;border-radius:4px;margin-right:5px;color:#fff;vertical-align:1px}\n.kt-トライ{background:#2F63C4}.kt-本契約{background:#1D6B2C}.kt-延長{background:#0E7A68}.kt-依頼{background:#B3261E}.kt-失注{background:#8A8D93}.kt-見積{background:#7A6A1F}.kt-満了{background:#B26A00}.kt-解約{background:#B3261E}.kt-稼働{background:#5B5E66}.kt-過去{background:#8A8D93}\n.kt-申込{background:#5A4FB0}.kt-オンボ調整{background:#8A3D99}.kt-オンボ{background:#0E7A68}.kt-判断中{background:#1D6B2C}\n.kc .ex{display:inline-block;font-size:10px;padding:0 5px;border-radius:4px;margin-right:5px;border:1px solid #B3261E;color:#B3261E;vertical-align:1px}\n/* 自動更新の会社の印 */\n.jk{display:inline-block;font-size:10px;line-height:15px;padding:0 4px;border-radius:4px;border:1px solid #6B3FA0;color:#6B3FA0;\n  background:#F3EEF9;font-weight:700;margin:0 5px 0 0;vertical-align:1px;white-space:nowrap}\n.kc .co{font-weight:700}\n.kc .l2{color:var(--mut);font-size:11px}\n.kc .fl{color:var(--hot);font-size:11px;margin-top:auto}\n.kc.flag{border-left:3px solid var(--hot)}\n.kmore{border:0;background:none;color:var(--cs);font:inherit;font-size:12px;cursor:pointer;padding:4px}\n/* 接点（CS ごと・週ごとの件数） */\n#contactView{padding:14px 20px 28px}\n.ctab{overflow-x:auto;padding:0}\n.ctab table{border-collapse:collapse;width:100%;font-size:13px}\n.ctab th,.ctab td{padding:9px 14px;border-top:1px solid #F0EEE9;text-align:right;white-space:nowrap;vertical-align:top}\n.ctab thead th{border-top:0;color:var(--mut);font-weight:400;font-size:12px}\n.ctab thead th.cur{color:var(--text);font-weight:700}\n.ctab th:first-child,.ctab td:first-child{text-align:left;position:sticky;left:0;background:#fff}\n.ctab td b{font-size:16px;font-variant-numeric:tabular-nums}\n.ctab td .s{display:block;color:var(--mut);font-size:11px;font-variant-numeric:tabular-nums}\n.ctab tr.unk td{color:var(--mut)}\n.ctab tfoot td,.ctab tfoot td:first-child{border-top:2px solid var(--line);background:#FAF9F6}\n.cleg{margin-top:8px;max-width:920px;font-size:12px}\n#cSeg{flex-wrap:wrap}\n#cSeg button{white-space:nowrap}\n@media (max-width:760px){.it{grid-template-columns:52px 30px 1fr 56px 14px}.it .c3,.it .c4{display:none}\n  .panel .row,.panel.rev .row{grid-template-columns:52px 1fr 14px}.panel .row .st,.panel .row .dt,.panel .row .who,.panel .row .cell{grid-column:2}}\n</style>\n</head>\n<body>\n<!--BOOT_DATA-->\n<header>\n  <span class=\"logo\">CSボード</span>\n  <nav aria-label=\"メインメニュー\"><a class=\"on\" href=\"#\" data-view=\"todo\">対応一覧</a><a href=\"#\" data-view=\"yomi\">ヨミ</a><a href=\"#\" data-view=\"contracts\">契約中</a><a href=\"#\" data-view=\"past\">過去クライアント</a><a href=\"#\" data-view=\"contact\" id=\"navContact\" hidden>接点</a></nav>\n  <span class=\"fresh\" id=\"fresh\" aria-label=\"データの最終読み込み\"></span>\n  <span class=\"me\" id=\"me\"></span>\n</header>\n<main id=\"todoView\">\n  <div class=\"col\">\n    <div class=\"head\">\n      <h1>今日のやること</h1>\n      <span class=\"mut\" id=\"today\"></span>\n      <span id=\"counts\"></span>\n      <button id=\"addBtn\" class=\"btn pri\" type=\"button\" hidden>＋ やることを足す</button>\n      <div class=\"seg\" role=\"group\" aria-label=\"表示する範囲\">\n        <button data-f=\"me\">自分</button><button data-f=\"cs\">CS</button><button data-f=\"sales\">セールス</button><button data-f=\"all\" class=\"on\">すべて</button>\n      </div>\n    </div>\n    <div class=\"strip\" id=\"waitStrip\"><b id=\"waitTitle\"></b><span class=\"mut\">契約に関わる返事待ちだけをここに置きます。返信が来たら、または返事がないまま期日が来たら、自動で下のリストに戻ります。片づいたものは「完了」</span><button id=\"waitBtn\">一覧を開く</button></div>\n    <div class=\"panel\" id=\"waitPanel\" hidden></div>\n    <div class=\"strip\" id=\"revStrip\"><b id=\"revTitle\"></b><span class=\"mut\">契約や請求に響く、受注シート・請求シート・決定報告のずれと、振り分けを決めきれなかったメール。片づいたものは「完了」、中身を見るときは行を押す</span><span class=\"mut\" id=\"revHidden\"></span><button id=\"revBtn\">中身を見る</button></div>\n    <div class=\"panel rev\" id=\"revPanel\" hidden></div>\n    <div id=\"groups\"></div>\n    <div class=\"foot\" id=\"foot\"></div>\n  </div>\n  <aside aria-label=\"最近自動で動いたもの\">\n    <div style=\"display:flex;align-items:baseline\"><b style=\"font-size:13px\">最近自動で動いたもの</b></div>\n    <div class=\"mut\" style=\"font-size:11px;margin-bottom:4px\">間違いに気づいたら「元に戻す」</div>\n    <div id=\"alog\"></div>\n  </aside>\n</main>\n<section id=\"pipeView\" hidden>\n  <div class=\"phead\">\n    <h1 id=\"pTitle\"></h1><span class=\"mut\" id=\"pNote\"></span>\n    <div class=\"pfil\">\n      <label>代理店 <select id=\"fAgency\"></select></label>\n      <label>媒体 <select id=\"fMedia\"></select></label>\n      <label id=\"fTypeL\">契約の型 <select id=\"fType\"><option value=\"\">すべて</option><option value=\"自動更新\">自更だけ</option><option value=\"期間契約\">期間契約だけ</option><option value=\"不明\">不明</option></select></label>\n      <input type=\"search\" id=\"fSearch\" placeholder=\"会社名で探す\">\n      <button id=\"fStuck\" class=\"chip\">注意クライアント <b id=\"fStuckN\">0</b>件</button>\n    </div>\n  </div>\n  <div class=\"kanban\" id=\"kanban\"></div>\n</section>\n<section id=\"contactView\" hidden>\n  <div class=\"phead\">\n    <h1>接点</h1><span class=\"mut\" id=\"cNote\"></span>\n    <div class=\"seg\" role=\"group\" aria-label=\"数えるもの\" id=\"cSeg\">\n      <button data-m=\"sent\" class=\"on\">送ったメール</button><button data-m=\"received\">届いたメール</button><button data-m=\"companies\">やり取りした会社</button><button data-m=\"chat\">社内チャット</button>\n    </div>\n  </div>\n  <div class=\"panel ctab\" id=\"cTable\"></div>\n  <div class=\"mut cleg\" id=\"cLegend\"></div>\n</section>\n<div class=\"drawer\" id=\"drawer\" role=\"dialog\" aria-modal=\"false\" aria-labelledby=\"dTitle\"></div>\n<datalist id=\"companyList\"></datalist>\n<div class=\"toast\" id=\"toast\" role=\"status\"><span id=\"toastMsg\"></span><button id=\"toastUndo\" hidden>元に戻す</button></div>\n<script>\nvar DATA = null, VERSION = '', FILTER = 'all', busy = false, OPEN = null, DETAIL = null, COMPANIES = null, OPEN_REV = null;\n// 「完了」を押したものは、サーバーの返事を待たずにすぐ画面から外す（返事が来て、新しいデータを読んだら印を消す）\nvar HIDE_TODO = {}, HIDE_REV = {};\n// 読み込みの順番（あとから頼んだ読み込みの結果を、先に頼んだ古い結果で上書きしないため）\nvar LOAD_SEQ = 0, APPLIED_SEQ = 0;\nfunction vis(t) { return !HIDE_TODO[t.threadId]; }\nfunction visRev(x) { return !HIDE_REV[x.key]; }\nfunction el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }\n// 「2026-11-30 13:25」→「11/30 13:25」、「2026-12-02」→「12/2」\nfunction shortDates(t) {\n  return String(t || '').replace(/\\d{4}-(\\d{2})-(\\d{2})(?: (\\d{2}:\\d{2}))?/g, function (_, m, d, hm) {\n    return Number(m) + '/' + Number(d) + (hm ? ' ' + hm : '');\n  });\n}\nfunction md(d) { return d ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) : ''; }\nfunction short(n) { return String(n || '').replace(/株式会社|有限会社|合同会社|医療法人(社団|財団)?|社会福祉法人|学校法人|一般社団法人|公益財団法人|[(（]株[)）]/g, '').trim(); }\nfunction toast(msg, undo) {\n  var t = document.getElementById('toast'); document.getElementById('toastMsg').textContent = msg;\n  var b = document.getElementById('toastUndo'); b.hidden = !undo; b.onclick = undo || null;\n  t.style.display = 'flex'; clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.display = 'none'; }, 8000);\n}\nfunction roleOk(t) {\n  if (FILTER === 'all') return true;\n  if (FILTER === 'cs') return t.route === 'CS';\n  if (FILTER === 'sales') return t.route === 'セールス';\n  return t.owner && DATA && t.owner === DATA.me.name;\n}\nfunction renderFresh() {\n  var d = DATA; if (!d) return;\n  var fr = document.getElementById('fresh'); fr.textContent = '';\n  fr.append(el('span', 'lb', '最終読み込み'));\n  (d.freshness || []).forEach(function (f) {\n    var s = el('span', 'f' + (!f.ok ? ' ng' : f.stale ? ' stale' : ''));\n    s.title = f.label + '：' + f.every + 'に読み込み。' + (f.ok ? '' : '直近の自動実行が失敗しました。') +\n      (f.stale && f.ok ? '予定より遅れています。' : '') + '\\n' + f.result;\n    var when = !f.done ? 'まだ' : f.done.slice(0, 10) === d.today ? f.done.slice(11, 16) : md(f.done) + ' ' + f.done.slice(11, 16);\n    s.append(el('span', 'dot'), document.createTextNode(f.label + ' '), el('b', null, when + (!f.ok ? '（失敗）' : f.stale ? '（遅れ）' : '')));\n    fr.append(s);\n  });\n  fr.append(el('span', 'now', '画面 ' + d.generatedAt.slice(11, 16)));\n}\nfunction render() {\n  // 接点の画面は、見られる立場の人にだけメニューを出す（設定_全般「接点の画面を見られる立場」）\n  document.getElementById('navContact').hidden = !(DATA && DATA.canContacts);\n  // 「やることを足す」は、足せる立場の人にだけ出す\n  document.getElementById('addBtn').hidden = !(DATA && DATA.canAdd);\n  var d = DATA; if (!d) return;\n  document.getElementById('me').textContent = d.me.name + '（' + d.me.role + '）';\n  renderFresh();\n  var w = ['日', '月', '火', '水', '木', '金', '土'][new Date(d.today + 'T00:00:00').getDay()];\n  document.getElementById('today').textContent = Number(d.today.slice(5, 7)) + '月' + Number(d.today.slice(8, 10)) + '日（' + w + '）';\n  var groupsV = d.board.groups.map(function (g) { return { name: g.name, overdue: g.overdue, items: g.items.filter(vis) }; });\n  var cnt = function (name) { return (groupsV.filter(function (g) { return g.name === name; })[0] || { items: [] }).items.length; };\n  var c = { overdue: cnt('期限切れ'), today: cnt('今日'), later: cnt('明日以降') }, counts = document.getElementById('counts'); counts.textContent = '';\n  var b1 = el('b', null, String(c.overdue)); b1.style.color = '#9F1D12';\n  counts.append(b1, ' 期限切れ　', el('b', null, String(c.today)), ' 今日　', el('b', null, String(c.later)), ' 明日以降');\n\n  // 上の一覧と同じ「CS／セールス／自分」の絞り込みを効かせる\n  var waiting = d.board.waiting.filter(vis).filter(roleOk);\n  document.getElementById('waitTitle').textContent = '先方待ち・社内待ち ' + waiting.length + '件';\n  var wp = document.getElementById('waitPanel'); wp.textContent = '';\n  // 種別（社内待ち・先方待ち）ごとに、追いかけの日が近い順\n  var lastState = null;\n  waiting.slice().sort(function (a, b) {\n    return (a.state === '社内待ち' ? 0 : 1) - (b.state === '社内待ち' ? 0 : 1) || String(a.followOn || '9').localeCompare(String(b.followOn || '9'));\n  }).forEach(function (t) {\n    if (t.state !== lastState) {\n      lastState = t.state;\n      var gh = el('div', 'grp', t.state);\n      gh.append(el('span', 'n', waiting.filter(function (x) { return x.state === t.state; }).length + '件'));\n      wp.append(gh);\n    }\n    var r = el('div', 'row click');\n    var tw = el('span', 'tw');\n    var nb = el('b', t.company ? null : 'unk', short(t.company) || '（会社未特定）');\n    if (t.auto) nb.prepend(jk());\n    // なぜ待っているか（契約に関わる返事待ち、など）を件名の前に出す\n    var ws = el('span', 'sub', (t.need ? t.need + '　｜　' : '') + t.subject); ws.title = t.reason || '';\n    tw.append(nb, ws);\n    // 「完了」はいちばん左（すぐ押せるように）\n    r.append(doneButton(canOp(t.route), function () { resolveWaiting(t); }),\n      el('span', 'st', t.state + (t.followOn ? '（' + md(t.followOn) + ' まで）' : '')), tw,\n      el('span', 'mut cell', (t.owner || '担当未定')), el('span', 'ch', '›'));\n    clickable(r, t.threadId); wp.append(r);\n  });\n  if (!waiting.length) wp.append(el('div', 'empty', '先方待ち・社内待ちはありません'));\n\n  var revs = d.reviews.filter(visRev);\n  document.getElementById('revTitle').textContent = '要確認 ' + revs.length + '件';\n  var rp = document.getElementById('revPanel'); rp.textContent = '';\n  var lastType = null;\n  revs.forEach(function (x) {\n    var type = x.kind === 'メールの振り分け' ? 'メールの振り分け' : x.title;\n    var ordersKind = x.kind === '受注シートへの反映';\n    if (type !== lastType) {\n      lastType = type;\n      var gh = el('div', 'grp', type);\n      gh.append(el('span', 'n', revs.filter(function (y) { return (y.kind === 'メールの振り分け' ? 'メールの振り分け' : y.title) === type; }).length + '件'));\n      rp.append(gh);\n    }\n    var r = el('div', 'row click');\n    var mail = x.kind === 'メールの振り分け';\n    var kd = el('span', 'st'); kd.append(el('span', 'kd ' + (mail ? 'kd-mail' : ordersKind ? 'kd-ord' : 'kd-dec'), mail ? 'メール' : ordersKind ? '受注シート' : '決定報告'),\n      document.createTextNode(' ' + (mail ? '振り分け' : REVIEW_LABEL[x.title] || x.title)));\n    kd.title = mail ? 'メールの振り分け' : x.title;\n    var tw = el('span', 'tw');\n    var line = el('span', 'line1');\n    if (x.auto) line.append(jk());\n    line.append(el('b', x.company ? null : 'unk', short(x.company) || '（会社未特定）'), document.createTextNode('：' + x.todo));\n    var why = x.need ? x.need + '　｜　' : '';\n    var sb = el('span', 'sub', why + (mail ? x.title + '　' + x.detail : x.detail)); sb.title = x.detail || '';\n    tw.append(line, sb);\n    var who = el('span', 'who' + (x.reviewer ? '' : ' unk'), x.reviewer || '未割当');\n    who.title = x.reviewer ? '担当：' + x.reviewer + '（' + x.reviewerBy + '）' : '';\n    r.append(doneButton(d.canResolve, function () { resolveReview(x); }), kd, tw, who, el('span', 'mut dt', x.date.slice(5, 16)),\n      el('span', 'ch', '›'));\n    if (mail || (ordersKind && x.threadId)) clickable(r, x.threadId);\n    else if (ordersKind && x.link && d.ordersUrl) {\n      var url = ordersRowUrl(d.ordersUrl, x.orderRow);\n      r.tabIndex = 0; r.setAttribute('role', 'link'); r.title = '受注シートの ' + x.orderRow + '行目を開く';\n      r.onclick = function () { window.open(url, '_blank', 'noopener'); };\n      r.onkeydown = function (e) { if (e.key === 'Enter') window.open(url, '_blank', 'noopener'); };\n    }\n    else if (!ordersKind) { r.tabIndex = 0; r.setAttribute('role', 'button'); r.onclick = function () { openReview(x.key); };\n      r.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReview(x.key); } }; }\n    rp.append(r);\n  });\n  var quiet = d.reviewsQuiet || {}, quietN = 0;\n  var quietText = Object.keys(quiet).map(function (k) { quietN += quiet[k]; return (REVIEW_LABEL[k] || k) + ' ' + quiet[k]; }).join('、');\n  var rh = document.getElementById('revHidden');\n  rh.textContent = (d.reviewsHidden ? '（完了にした ' + d.reviewsHidden + '件は出していません）' : '') +\n    (quietN ? '（契約・請求に響かない ' + quietN + '件は出していません：' + quietText + '）' : '');\n  rh.title = quietN ? '設定_全般の「要確認に出さない種類」で決めています。中身はデータ_決定報告の照合のタブで見られます' : '';\n  if (!revs.length) rp.append(el('div', 'empty', '要確認はありません'));\n\n  var gs = document.getElementById('groups'); gs.textContent = '';\n  groupsV.forEach(function (g) {\n    var items = g.items.filter(roleOk);\n    var h = el('div', 'sec' + (g.overdue ? ' over' : ''), g.name + (g.name === '今日' ? '（' + md(d.today) + '）' : ''));\n    h.append(el('span', 'n', items.length + '件')); gs.append(h);\n    var list = el('div', 'list');\n    if (!items.length) list.append(el('div', 'empty', 'ありません'));\n    items.forEach(function (t) {\n      var row = el('div', 'it' + (g.overdue ? ' over' : '') + (OPEN === t.threadId ? ' sel' : ''));\n      // 帯と同じ緑の「完了」ボタン（押すと完了。画面下の「元に戻す」で戻せる）\n      var cb = doneButton(canOp(t.route), function () {\n        completeTodo(t, function (run) { run.setTodoStateFromWeb(t.threadId, '完了', t.state); });\n      });\n      cb.setAttribute('aria-label', (short(t.company) || '（会社未特定）') + '：' + t.todo + 'を完了にする');\n      var u = el('span', 'u u-' + t.urgency, t.urgency);\n      var dodiv = el('span', 'do' + (t.hot ? ' hot' : ''));\n      var sub = el('span', 'sub');\n      if (String(t.threadId).indexOf('chat:') === 0) sub.append(el('span', 'kd kd-chat', 'チャット'), document.createTextNode(' '));\n      var hand = String(t.threadId).indexOf('hand:') === 0;\n      if (hand) sub.append(el('span', 'kd kd-hand', '手で追加'), document.createTextNode(' '));\n      // 手で足したものの件名は、足した内容の1行目なので、経路の印のあとに内容を続けて出す（同じ文を2回出さない）\n      sub.append(document.createTextNode(hand ? (/^［[^］]*］/.exec(t.subject) || [''])[0] + (t.excerpt || '').slice(0, 110)\n        : t.subject + '　' + (t.excerpt || '').slice(0, 80)));\n      // 1行目：何をするまで残るか。2行目：なぜ要るか。3行目：件名と抜粋\n      dodiv.append(el('b', null, t.todo), el('span', 'need', t.need || ''), sub);\n      dodiv.title = (t.need ? t.need + '\\n' : '') + '判定：' + t.reason;\n      var co = el('span', 'cell c3' + (t.company ? '' : ' unk'));\n      if (t.auto) co.append(jk());\n      co.append(document.createTextNode(short(t.company) || '（会社未特定）'));\n      var who = el('span', 'cell c4');\n      var rl = t.route === 'CS' ? 'rl rl-cs' : t.route === 'セールス' ? 'rl rl-sales' : 'rl rl-check';\n      who.append(el('span', rl, t.route), t.owner ? document.createTextNode(t.owner) : el('span', 'unk', '未割当'));\n      var due = el('span', 'due' + (g.overdue ? ' hot' : ''), md(t.due));\n      row.append(cb, u, dodiv, co, who, due, el('span', 'ch', '›'));\n      clickable(row, t.threadId); list.append(row);\n    });\n    gs.append(list);\n  });\n\n  var al = document.getElementById('alog'); al.textContent = '';\n  d.autoLog.forEach(function (x) {\n    var a = el('div', 'alog' + (x.threadId ? ' click' : ''));\n    var top = el('div', 't', x.at.slice(5, 16) + (x.count > 1 ? '　（自動で ' + x.count + '回）' : ''));\n    if (d.canUndo && !x.undone && x.before) {\n      var ub = el('button', null, '元に戻す'); ub.title = 'いちばん新しい変更（' + x.before + ' → ' + x.after + '）を戻す';\n      ub.onclick = function (e) { e.stopPropagation(); undo(x.no); }; top.append(ub);\n    }\n    if (x.undone) top.append(el('span', null, '　（元に戻した）'));\n    // 会社名だけを出す（件名はカーソルを合わせると出る）\n    var name = el('div', 'nm', short(x.company) || '（会社未特定）'); name.title = x.subject || '';\n    var ch = el('div', 'chain');\n    x.chain.forEach(function (s, i) {\n      if (i) ch.append(document.createTextNode(' → '));\n      ch.append(i === x.chain.length - 1 ? el('b', null, s) : el('span', 'mut', s));\n    });\n    // 理由は1行に短くし（日付は「12/2」の形）、全文はカーソルを合わせると出す\n    var why = el('div', 'why1', shortDates(x.reason)); why.title = x.reason;\n    a.append(top, name, ch, why);\n    if (x.threadId) clickable(a, x.threadId);\n    al.append(a);\n  });\n  if (!d.autoLog.length) al.append(el('div', 'empty', 'まだありません'));\n  document.getElementById('foot').textContent = '画面は1分ごとに自動で更新（読み込みの間隔は、上の「最終読み込み」の時刻にカーソルを合わせると出ます）。やることの1行目は「何をするまで残るか」、2行目は「なぜ要るか」です。返事を待って追いかけるのは、契約に関わる連絡だけです（ほかは、返事が来たらまた出ます）。「完了」を押すと一覧から外れます（画面下の「元に戻す」で戻せます。新しいメールが来たら自動でまた出ます）。行を押すと、理由とメールを見て直せます。';\n}\n// 要確認の帯の左の短い名前（長い名前は行を押した先に出す）\nvar REVIEW_LABEL = { '記入漏れの候補': '記入漏れ？', '決定報告に報告がない': '報告なし', '1件の報告に受注シートが複数行': '複数行', '食い違い': '食い違い',\n  '解約が受注シートに反映されていない': '解約未反映', '申込が受注シートにない': '申込未記入',\n  'チャットの変更が受注シートに反映されていない': '変更未反映', '請求の満了日が受注シートより後': '請求が長い',\n  '受注シートにあるのに請求シートにない': '請求なし', '請求の満了日が受注シートより前': '請求が短い' };\n// 押せるかどうか（サーバーの canOperate と同じ決まり。押したときの確かめはサーバーでもする）\n// 受注シートの URL に行を付ける（サーバーは URL を1回だけ送る）\nfunction ordersRowUrl(base, row) {\n  return base + (base.indexOf('#gid=') >= 0 && row ? '&range=' + row + ':' + row : '');\n}\nfunction canOp(route) {\n  var role = DATA && DATA.me ? DATA.me.role : '';\n  return role === '管理者' || role === 'CS' || (role === 'セールス' && route === 'セールス');\n}\n// 「完了」ボタン（今日のやること・帯の行を、開かずに片づける）\nfunction doneButton(enabled, fn) {\n  var b = el('button', 'done-btn', '完了'); b.type = 'button';\n  b.disabled = !enabled || busy;\n  b.title = enabled ? 'これで片づいた（帯から外す。元に戻せます）' : '片づける権限がありません';\n  b.onclick = function (e) { e.stopPropagation(); if (!busy) fn(); };\n  b.onkeydown = function (e) { e.stopPropagation(); };\n  return b;\n}\nfunction resolveWaiting(t) {\n  completeTodo(t, function (run) { run.resolveWaitingFromWeb(t.threadId, t.state); });\n}\n// やることを完了にする：すぐ画面から外し、サーバーには後ろで記録する。できなかったら戻して知らせる\nfunction completeTodo(t, call) {\n  var id = t.threadId, name = short(t.company) || '（会社未特定）';\n  HIDE_TODO[id] = true; forgetDetail(id); render();\n  call(google.script.run.withSuccessHandler(function (r) {\n    if (!r.ok) { delete HIDE_TODO[id]; toast(r.message); load(true); return; }\n    toast(name + '：完了にしました', function () {\n      delete HIDE_TODO[id]; render();\n      google.script.run.withSuccessHandler(function (r2) { toast(r2.message); load(true); })\n        .withFailureHandler(function (e) { toast('元に戻せませんでした：' + e.message); load(true); })\n        .setTodoStateFromWeb(id, r.before, '完了');\n    });\n    load(true, function () { delete HIDE_TODO[id]; });\n  }).withFailureHandler(function (e) { delete HIDE_TODO[id]; render(); toast('できませんでした：' + e.message); }));\n}\nfunction resolveReview(x) {\n  var key = x.key, name = short(x.company) || '（会社未特定）';\n  HIDE_REV[key] = true;\n  if (OPEN_REV === key) closeDetail(); else render();\n  google.script.run.withSuccessHandler(function (r) {\n    if (!r.ok) { delete HIDE_REV[key]; toast(r.message); render(); return; }\n    toast(name + '：' + r.message, function () {\n      delete HIDE_REV[key]; render();\n      google.script.run.withSuccessHandler(function (r2) { toast(r2.message); load(true); })\n        .withFailureHandler(function (e) { toast('元に戻せませんでした：' + e.message); load(true); })\n        .resolveReviewFromWeb(key, '戻す', '');\n    });\n    load(true, function () { delete HIDE_REV[key]; });\n  }).withFailureHandler(function (e) { delete HIDE_REV[key]; render(); toast('できませんでした：' + e.message); })\n    .resolveReviewFromWeb(key, '確認済み', '');\n}\nfunction clickable(node, threadId) {\n  node.tabIndex = 0; node.setAttribute('role', 'button');\n  node.onclick = function () { openDetail(threadId); };\n  node.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(threadId); } };\n  // マウスを乗せたら（スマホは触れたら）、押す前に詳細を読み始める\n  var timer = null;\n  node.addEventListener('mouseenter', function () { timer = setTimeout(function () { fetchDetail(threadId); }, 150); });\n  node.addEventListener('mouseleave', function () { clearTimeout(timer); });\n  node.addEventListener('touchstart', function () { fetchDetail(threadId); }, { passive: true });\n}\n// 詳細の先読み：スレッドID → {ver, data, waiting}。画面のデータの印（VERSION）が変わったら使わない\nvar DETAIL_CACHE = {};\nfunction fetchDetail(threadId, cb) {\n  var c = DETAIL_CACHE[threadId];\n  if (c && c.ver === VERSION) {\n    if (c.data) { if (cb) cb(c.data); return; }\n    if (cb) c.waiting.push(cb);\n    return;\n  }\n  c = DETAIL_CACHE[threadId] = { ver: VERSION, data: null, waiting: cb ? [cb] : [] };\n  var done = function (d) {\n    if (d && d.ok) c.data = d; else if (DETAIL_CACHE[threadId] === c) delete DETAIL_CACHE[threadId];\n    c.waiting.splice(0).forEach(function (f) { f(d); });\n  };\n  google.script.run.withSuccessHandler(done)\n    .withFailureHandler(function (e) { done({ ok: false, message: '読み込めませんでした：' + e.message }); }).getTodoDetail(threadId);\n}\nfunction forgetDetail(threadId) { delete DETAIL_CACHE[threadId]; }\n// 一覧に出ている行（やること・帯・要確認）を探す（詳細を開いたとき、読み込みを待たずに分かっていることを先に出すため）\nfunction boardItem(threadId) {\n  if (!DATA) return null;\n  var hit = null;\n  DATA.board.groups.forEach(function (g) { g.items.forEach(function (t) { if (t.threadId === threadId) hit = t; }); });\n  if (!hit) DATA.board.waiting.forEach(function (t) { if (t.threadId === threadId) hit = t; });\n  if (!hit) DATA.reviews.forEach(function (x) { if (x.threadId === threadId && !hit) hit = { company: x.company, subject: x.title, reason: x.detail, route: '要確認' }; });\n  return hit;\n}\nfunction openDetail(threadId) {\n  OPEN = threadId; DETAIL = null; ADDING = false; render();\n  var dr = document.getElementById('drawer'); dr.textContent = ''; dr.classList.add('open');\n  var x = el('button', 'x', '閉じる ×'); x.onclick = closeDetail; dr.append(x);\n  // 分かっていることを先に出す（会社・件名・状態・理由・最新の抜粋）。メールと履歴は読み込み中\n  var t = boardItem(threadId);\n  if (t) {\n    var h = el('h2', null, t.company || '（会社未特定）'); h.id = 'dTitle';\n    dr.append(h, el('div', 'mut', t.subject || ''));\n    if (t.state) { dr.append(el('h3', null, '状態'), el('div', null, t.state + (t.followOn ? '（' + md(t.followOn) + ' まで）' : ''))); }\n    if (t.todo) dr.append(el('div', null, t.todo));\n    if (t.need) dr.append(el('div', 'hist', t.need));\n    else if (t.reason) dr.append(el('div', 'hist', t.reason));\n    if (t.excerpt) { dr.append(el('h3', null, '最新の抜粋'), el('div', 'hist', t.excerpt)); }\n  }\n  dr.append(el('div', 'empty', 'メールと履歴を読み込み中…'));\n  fetchDetail(threadId, function (d) {\n    if (OPEN !== threadId) return;\n    if (!d.ok) { toast(d.message); closeDetail(); return; }\n    DETAIL = d; renderDetail();\n    if (d.canFix && !COMPANIES) loadCompanies();\n  });\n}\nfunction closeDetail() {\n  OPEN = null; OPEN_REV = null; DETAIL = null; ADDING = false; document.getElementById('drawer').classList.remove('open'); render();\n}\n// やることを手で足す（Slack・LINE WORKS・電話など、メールにも Google Chat にも残らない依頼）\nvar ADDING = false;\nfunction openAdd() {\n  var d = DATA; if (!d || !d.canAdd) return;\n  OPEN = null; OPEN_REV = null; DETAIL = null; ADDING = true; render();\n  if (!COMPANIES) loadCompanies();\n  var dr = document.getElementById('drawer'); dr.textContent = ''; dr.classList.add('open');\n  var x = el('button', 'x', '閉じる ×'); x.onclick = closeDetail;\n  var h = el('h2', null, 'やることを足す'); h.id = 'dTitle';\n  dr.append(x, h, el('div', 'mut', 'Slack・LINE WORKS・電話など、メールにも Google Chat にも残らない依頼を、ここから足します。'));\n  var f = el('form', 'add'); f.noValidate = true;\n  var field = function (cls, label, id, node, required) {\n    var w = el('div', cls), l = el('label', null, label); l.htmlFor = id; node.id = id;\n    if (required) l.append(el('span', 'req', '必須'));\n    w.append(l, node); f.append(w); return node;\n  };\n  var ta = field('full', '頼まれたこと', 'aText', el('textarea'), true);\n  ta.maxLength = 1000; ta.placeholder = '要点を書くか、届いたメッセージをそのまま貼り付けます';\n  // どこで受けたか（押して選ぶ）\n  var ch = '', cw = el('div', 'full'), cl = el('span', 'lb', 'どこで受けたか'), cb = el('div', 'btns');\n  cl.id = 'aChL'; cl.append(el('span', 'req', '必須')); cb.setAttribute('role', 'group'); cb.setAttribute('aria-labelledby', 'aChL');\n  (d.addChannels || []).forEach(function (name) {\n    var b = el('button', 'btn', name); b.type = 'button'; b.setAttribute('aria-pressed', 'false');\n    b.onclick = function () {\n      ch = name;\n      Array.prototype.forEach.call(cb.children, function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b)); });\n    };\n    cb.append(b);\n  });\n  cw.append(cl, cb); f.append(cw);\n  var ci = field('full', '会社（わかれば）', 'aCompany', el('input'));\n  ci.type = 'text'; ci.setAttribute('list', 'companyList'); ci.maxLength = 100; ci.placeholder = '候補から選ぶか入力';\n  var rs = field('', '行き先', 'aRoute', el('select'));\n  ['CS', 'セールス'].forEach(function (r) { var o = el('option', null, r); o.value = r; o.selected = (d.me.role === 'セールス') === (r === 'セールス'); rs.append(o); });\n  var os = field('', '担当', 'aOwner', el('select'));\n  var none = el('option', null, '（未割当）'); none.value = ''; os.append(none);\n  (d.members || []).forEach(function (m) {\n    var o = el('option', null, m.name + '（' + m.role + '）'); o.value = m.name; o.selected = m.name === d.me.name; os.append(o);\n  });\n  var du = field('', '期限', 'aDue', el('input')); du.type = 'date'; du.value = d.today; du.min = d.today;\n  var li = field('', 'リンク（あれば）', 'aLink', el('input')); li.type = 'url'; li.maxLength = 500; li.placeholder = 'https://…';\n  var go = el('button', 'btn pri go full', '足す'); go.type = 'submit';\n  f.append(go, el('div', 'hist full', '足したものは、期限の日のやることに「未着手」で出ます。自動では完了にならないので、済んだら「完了」を押します。' +\n    '「先方待ち」にすると、ほかと同じ日数で追いかけに戻ります。'));\n  f.onsubmit = function (e) {\n    e.preventDefault();\n    var text = ta.value.trim();\n    if (!text) { toast('頼まれたことを入れてください'); ta.focus(); return; }\n    if (!ch) { toast('どこで受けたかを選んでください'); cb.children[0] && cb.children[0].focus(); return; }\n    go.disabled = true; go.textContent = '足しています…';\n    var back = function (msg) { go.disabled = false; go.textContent = '足す'; toast(msg); };\n    google.script.run.withSuccessHandler(function (r) {\n      if (!r.ok) { back(r.message); return; }\n      if (ADDING) closeDetail();\n      toast(r.message); load(true);\n    }).withFailureHandler(function (e2) { back('足せませんでした：' + e2.message); })\n      .addTodoFromWeb({ text: text, channel: ch, route: rs.value, company: ci.value.trim(), owner: os.value, due: du.value, link: li.value.trim() });\n  };\n  dr.append(f);\n  ta.focus();\n}\nfunction openReview(key) {\n  OPEN = null; OPEN_REV = key; DETAIL = null; ADDING = false; render();\n  var dr = document.getElementById('drawer'); dr.textContent = ''; dr.classList.add('open');\n  var x = el('button', 'x', '閉じる ×'); x.onclick = closeDetail; dr.append(x, el('div', 'empty', '読み込み中…'));\n  google.script.run.withSuccessHandler(function (d) {\n    if (OPEN_REV !== key) return;\n    if (!d.ok) { toast(d.message); closeDetail(); load(true); return; }\n    renderReview(d);\n  }).withFailureHandler(function (e) { toast('読み込めませんでした：' + e.message); closeDetail(); }).getDecisionDetail(key);\n}\nfunction renderReview(d) {\n  var it = d.item, o = d.order, p = d.post, dr = document.getElementById('drawer'); dr.textContent = '';\n  var x = el('button', 'x', '閉じる ×'); x.onclick = closeDetail; dr.append(x);\n  var h = el('h2', null, it.company || '（会社未特定）'); h.id = 'dTitle';\n  dr.append(h, el('div', 'mut', '決定報告と受注シート：' + it.result));\n  dr.append(el('h3', null, 'すること'), el('div', null, it.todo));\n  if (it.need) dr.append(el('div', 'hist', it.need));\n\n  var top = el('div', 'btns'); top.style.marginTop = '8px';\n  if (d.sheetLink) {\n    var a = el('a', 'btn pri', it.orderRow ? '受注シートの ' + it.orderRow + '行目を開く ↗' : '受注シートを開く ↗');\n    a.href = d.sheetLink; a.target = '_blank'; a.rel = 'noopener'; top.append(a);\n  }\n  if (p && p.link) { var c = el('a', 'btn', 'Google Chat で決定報告を開く ↗'); c.href = p.link; c.target = '_blank'; c.rel = 'noopener'; top.append(c); }\n  dr.append(top, el('div', 'hist', '受注シートは CSボードからは書き換えません。直すときは受注シートで直して、下の「照合し直す」を押してください。'));\n\n  dr.append(el('h3', null, '見比べる'));\n  var tb = el('table', 'cmp'), th = el('thead'), hr = el('tr');\n  hr.append(el('th', null, ''), el('th', null, '決定報告' + (it.posted ? '（' + it.posted.slice(5, 16) + '）' : '')),\n    el('th', null, '受注シート' + (o ? '（' + o.row + '行目）' : '')));\n  th.append(hr); tb.append(th);\n  var body = el('tbody');\n  var rowsDef = [['種類', it.decisionKind, o && o.kind], ['会社', it.company, o && o.company], ['開始', it.start, o && o.start],\n    ['終了', it.end, o && o.end], ['媒体', it.media, o && o.media], ['代理店', it.agency, o && o.agency],\n    ['自動更新', it.autoRenew, o && o.autoRenew], ['金額', it.amount, ''], ['オンボ', it.onbo, '']];\n  rowsDef.forEach(function (r) {\n    if (!r[1] && !r[2]) return;\n    var diff = r[1] && r[2] && String(r[1]).replace(/の候補$/, '') !== String(r[2]) && r[0] !== '会社';\n    var tr = el('tr', diff ? 'diff' : null);\n    tr.append(el('th', null, r[0]), el('td', null, r[1] || '—'), el('td', null, r[2] || (o ? '—' : '（行なし）')));\n    body.append(tr);\n  });\n  tb.append(body); dr.append(tb);\n  if (it.notes) dr.append(el('div', 'hist', '食い違い：' + it.notes));\n  if (o && (o.flags || o.notes)) dr.append(el('div', 'hist', '受注シートの読み取りメモ：' + [o.flags, o.notes].filter(Boolean).join('／')));\n\n  // 担当（一覧と同じ振り方。変えられる）\n  var listItem = (DATA && DATA.reviews || []).filter(function (y) { return y.key === it.key; })[0] || {};\n  var reviewer = listItem.reviewer || d.reviewer, reviewerBy = listItem.reviewerBy || d.reviewerBy;\n  dr.append(el('h3', null, '担当'));\n  var wr = el('div', 'btns'); wr.style.alignItems = 'center';\n  wr.append(el('b', reviewer ? null : 'unk', reviewer || '未割当'), el('span', 'hist', reviewer ? '（' + reviewerBy + '）' : ''));\n  if (d.canResolve && d.csNames.length) {\n    var sel = el('select'); sel.style.marginLeft = 'auto';\n    var o0 = el('option', null, '担当を変える…'); o0.value = ''; sel.append(o0);\n    d.csNames.forEach(function (n) { var o = el('option', null, n); o.value = n; sel.append(o); });\n    sel.onchange = function () {\n      if (!sel.value) return;\n      google.script.run.withSuccessHandler(function (r) { toast(r.message); load(true); setTimeout(function () { openReview(it.key); }, 800); })\n        .withFailureHandler(function (e) { toast('変えられませんでした：' + e.message); }).resolveReviewFromWeb(it.key, '担当', sel.value);\n    };\n    wr.append(sel);\n  }\n  dr.append(wr);\n\n  if (d.canResolve) {\n    dr.append(el('h3', null, '片づける'));\n    var box = el('div', 'fix');\n    var re = el('button', 'btn pri full', '照合し直す（受注シートを直したあと）'); re.style.justifySelf = 'start';\n    re.onclick = function () {\n      re.disabled = true; re.textContent = '受注シートを読み直しています…（数十秒かかることがあります）'; busy = true;\n      google.script.run.withSuccessHandler(function (r) { busy = false; toast(r.message); load(true); openReview(it.key); })\n        .withFailureHandler(function (e) { busy = false; toast('照合し直せませんでした：' + e.message); openReview(it.key); }).rematchFromWeb();\n    };\n    var note = el('input', 'note-in full'); note.type = 'text'; note.placeholder = 'メモ（書かなくてよい）';\n    var ok = el('button', 'btn full', '完了（このままでよい）'); ok.style.justifySelf = 'start';\n    ok.onclick = function () {\n      ok.disabled = true;\n      google.script.run.withSuccessHandler(function (r) {\n        toast(short(it.company) + '：' + r.message, function () {\n          google.script.run.withSuccessHandler(function (r2) { toast(r2.message); load(true); }).resolveReviewFromWeb(it.key, '戻す', '');\n        });\n        closeDetail(); load(true);\n      }).withFailureHandler(function (e) { ok.disabled = false; toast('できませんでした：' + e.message); }).resolveReviewFromWeb(it.key, '確認済み', note.value);\n    };\n    box.append(re, el('div', 'hist full', '受注シートを直したら押してください。ずれがなくなれば、この件は要確認から消えます。'), note, ok,\n      el('div', 'hist full', '直すものがないときに。帯の「完了」と同じです。だれがいつ完了にしたかは自動で残ります。'));\n    dr.append(box);\n  }\n\n  if (p) {\n    dr.append(el('h3', null, '決定報告の本文（' + (p.sender || '') + '・' + p.posted.slice(5, 16) + '）'));\n    dr.append(el('div', 'post', p.text || '（本文なし）'));\n  } else if (!it.messageId) {\n    dr.append(el('h3', null, '決定報告'), el('div', 'hist', 'この受注に当たる決定報告が、受注日の前後の投稿に見つかっていません。'));\n  }\n  if (d.history.length) {\n    dr.append(el('h3', null, '記録'));\n    d.history.forEach(function (x) {\n      dr.append(el('div', 'hist', String(x.at).slice(5, 16) + '　' + x.by + '：' + x.action + (x.action === '担当' ? 'を ' + x.note + ' さんに' : '')));\n    });\n  }\n}\nfunction loadCompanies() {\n  google.script.run.withSuccessHandler(function (list) {\n    COMPANIES = list; var dl = document.getElementById('companyList'); dl.textContent = '';\n    list.forEach(function (n) { var o = el('option'); o.value = n; dl.append(o); });\n  }).getCompanyNames();\n}\nfunction why(dl, label, main, sub, unknown) {\n  var dd = el('dd'); dd.append(el('b', unknown ? 'unk' : null, main));\n  if (sub) dd.append(el('span', 's', sub));\n  dl.append(el('dt', null, label), dd);\n}\nfunction renderDetail() {\n  var d = DETAIL, dr = document.getElementById('drawer'); dr.textContent = '';\n  var x = el('button', 'x', '閉じる ×'); x.onclick = closeDetail; dr.append(x);\n  var h = el('h2', null, d.company || '（会社未特定）'); h.id = 'dTitle'; dr.append(h, el('div', 'mut', d.subject));\n\n  var top = el('div', 'btns'); top.style.marginTop = '10px';\n  if (d.gmail) {\n    var a = el('a', 'btn pri', 'Gmail で元のメールを開く ↗'); a.href = d.gmail; a.target = '_blank'; a.rel = 'noopener';\n    top.append(a);\n  }\n  if (d.chatLink) {\n    var ca = el('a', 'btn pri', 'Google Chat で開く ↗'); ca.href = d.chatLink; ca.target = '_blank'; ca.rel = 'noopener';\n    top.append(ca);\n  }\n  if (d.link && /^https?:\\/\\//.test(d.link)) {\n    var la = el('a', 'btn pri', '貼ってあるリンクを開く ↗'); la.href = d.link; la.target = '_blank'; la.rel = 'noopener noreferrer';\n    top.append(la);\n  }\n  dr.append(top);\n  if (d.gmail) dr.append(el('div', 'hist', '自分の受信箱（グループのメール）で探します。届いていないアカウントでは見つかりません。'));\n\n  // 状態\n  dr.append(el('h3', null, '状態'));\n  var sb = el('div', 'btns');\n  ['未着手', '対応中', '先方待ち', '社内待ち', '完了'].forEach(function (s) {\n    var b = el('button', 'btn' + (d.state === s ? ' on' : ''), s);\n    b.disabled = !d.canOperate || busy || d.state === s;\n    b.onclick = function () { setState({ threadId: d.threadId, company: d.company, state: d.state }, s); };\n    sb.append(b);\n  });\n  dr.append(sb);\n  if (!d.canOperate) dr.append(el('div', 'hist', d.state ? 'この行の状態を変える権限がありません' : 'やることの一覧に出ない行き先です（行き先を直すと出ます）'));\n\n  // なぜこの表示か\n  dr.append(el('h3', null, 'なぜこの表示か'));\n  var w = el('dl', 'why');\n  why(w, '状態', d.state || '—', d.stateReason + (d.followOn ? '（追いかけの日 ' + d.followOn + '）' : ''));\n  why(w, '行き先', d.route, d.routeReason);\n  if (d.hand && d.due) why(w, '期限', md(d.due), '足すときに決めた日');\n  why(w, '会社', d.company || '（会社未特定）', d.company ? '手がかり：' + (d.companyBy || '—') + (d.agency ? '　代理店：' + d.agency : '')\n    : d.hand ? '足すときに会社を入れていません。'\n    : '件名・本文に登録済みの会社名がなく、送信元のドメインもまだ会社とつながっていません。下の「直す」で決められます。', !d.company);\n  why(w, '担当', d.owner || '未割当', d.owner ? (d.ownerBy ? '手がかり：' + d.ownerBy : '') :\n    d.hand ? '足すときに担当を決めていません。' :\n    (d.route === 'セールス' ? 'このスレッドでも同じ会社のほかのやり取りでもセールスのだれも送っておらず、Zoho 商談の担当も見つかりません。' :\n    'このスレッドでも同じ会社のほかのやり取りでも CS のだれも返信していません（署名から名前を読み取れないときも）。') +\n    '下の「直す」で決められます。', !d.owner);\n  if (d.fixed) why(w, '人の直し', d.fixed, '直したものは、自動の更新でも上書きされません');\n  dr.append(w);\n\n  // 直す\n  if (d.canFix) {\n    dr.append(el('h3', null, '直す'));\n    var f = el('div', 'fix');\n    var rs = el('select'); rs.id = 'fRoute';\n    [['CS', 'CS'], ['セールス', 'セールス'], ['要確認', '要確認'], ['申込受付', '申込受付（一覧に出さない）'], ['対応不要', '対応不要（一覧から外す）']]\n      .forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; op.selected = o[0] === d.route; rs.append(op); });\n    var ci = el('input'); ci.type = 'text'; ci.id = 'fCompany'; ci.setAttribute('list', 'companyList'); ci.value = d.company || '';\n    ci.placeholder = '会社名（候補から選ぶか入力）';\n    var os = el('select'); os.id = 'fOwner';\n    var none = el('option', null, '（未割当のまま）'); none.value = ''; os.append(none);\n    (DATA ? DATA.members : []).forEach(function (m) {\n      var op = el('option', null, m.name + '（' + m.role + '）'); op.value = m.name; op.selected = m.name === d.owner; os.append(op);\n    });\n    var lab = function (t, forId) { var l = el('label', null, t); l.htmlFor = forId; return l; };\n    f.append(lab('行き先', 'fRoute'), rs, lab('会社', 'fCompany'), ci, lab('担当', 'fOwner'), os);\n    d.domains.forEach(function (x, i) {\n      var wrap = el('label', 'full'); var cb = el('input'); cb.type = 'checkbox'; cb.className = 'fLearn'; cb.value = x.domain;\n      wrap.append(cb, document.createTextNode(' ' + x.domain + ' からのメールは、これからもこの会社にする' + (x.company ? '（いまは「' + x.company + '」）' : '')));\n      f.append(wrap);\n    });\n    var save = el('button', 'btn pri full', '直す'); save.style.justifySelf = 'start';\n    save.onclick = function () { saveFix(save); };\n    f.append(save, el('div', 'hist full', '直したことは「入力_振り分けの修正」に名前つきで残り、次の自動更新でも上書きされません。'));\n    dr.append(f);\n  }\n\n  // メールの流れ\n  dr.append(el('h3', null, d.hand ? '足した内容' : (d.chat ? 'チャットの投稿' : 'メール') + '（新しい順・' + d.mails.length + '件）'));\n  d.mails.forEach(function (m) {\n    var c = el('div', 'mail'), hh = el('div', 'h');\n    hh.append(el('b', null, m.fromName || m.fromEmail), el('span', 'k', m.fromKind), el('span', 'mut', m.date.slice(5, 16)));\n    c.append(hh);\n    if (m.subject && m.subject !== d.subject) c.append(el('div', 'mut', m.subject));\n    c.append(el('div', 'b', m.excerpt || '（本文なし）'));\n    if (m.attachments) c.append(el('div', 'hist', '添付：' + m.attachments));\n    dr.append(c);\n  });\n  if (!d.mails.length) dr.append(el('div', 'empty', 'メールがありません'));\n\n  if (d.history.length) {\n    dr.append(el('h3', null, '人が変えた記録'));\n    d.history.forEach(function (x) { dr.append(el('div', 'hist', x.at.slice(5, 16) + '　' + x.by + '：' + x.field + 'を「' + x.value + '」')); });\n  }\n}\nfunction saveFix(btn) {\n  var d = DETAIL; if (!d) return;\n  var ch = {}, route = document.getElementById('fRoute').value, company = document.getElementById('fCompany').value.trim(),\n    owner = document.getElementById('fOwner').value;\n  if (route !== d.route) ch.route = route;\n  if (company && company !== d.company) ch.company = company;\n  if (owner && owner !== d.owner) ch.owner = owner;\n  var learn = Array.prototype.filter.call(document.querySelectorAll('.fLearn'), function (c) { return c.checked; })[0];\n  if (learn) {\n    if (!company) { toast('覚えさせる会社名を入れてください'); return; }\n    ch.learnDomain = learn.value; ch.company = company;\n  }\n  if (!Object.keys(ch).length) { toast('変わったところがありません'); return; }\n  btn.disabled = true; btn.textContent = '直しています…'; busy = true;\n  var prevRoute = d.route, id = d.threadId;\n  google.script.run.withSuccessHandler(function (r) {\n    busy = false;\n    var undo = (r.ok && ch.route) ? function () {\n      google.script.run.withSuccessHandler(function (r2) { toast(r2.message); load(true); forgetDetail(id); if (OPEN === id) openDetail(id); })\n        .fixRouteFromWeb(id, { route: prevRoute });\n    } : null;\n    toast((d.company ? short(d.company) + '：' : '') + r.message, undo);\n    load(true); forgetDetail(id); if (OPEN === id) openDetail(id);\n  }).withFailureHandler(function (e) { busy = false; toast('直せませんでした：' + e.message); forgetDetail(id); if (OPEN === id) openDetail(id); })\n    .fixRouteFromWeb(id, ch);\n}\n// 1分ごとの読み直しでは、前回の印を送る。データが変わっていなければ、最終読み込みの時刻だけが返る。\n// 自分で操作したあとは force で読み直す。\n// ---- 手順10：ヨミと契約中 ----\nvar VIEW = 'todo', PIPE = null, PIPE_VERSION = '', PF = { agency: '', media: '', q: '', stuck: false, type: '' }, SHOW_ALL = {};\n// 自動更新の会社の印「自更」\nfunction jk() { var s = el('span', 'jk', '自更'); s.title = '自動更新の会社（満了日のあとも1か月ごとに続く。解約は申し出の期限までに）'; return s; }\nvar COL_COLOR = ['#2F63C4', '#0E7A68', '#1D6B2C', '#8A3D99', '#B26A00'];\nfunction setView(v) {\n  VIEW = v;\n  document.querySelectorAll('header nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.view === v); });\n  document.getElementById('todoView').hidden = v !== 'todo';\n  document.getElementById('contactView').hidden = v !== 'contact';\n  document.getElementById('pipeView').hidden = v === 'todo' || v === 'contact';\n  closeDetail();\n  if (v === 'contact') { renderContact(); loadContact(!CONTACT); }\n  else if (v !== 'todo') { renderPipe(); loadPipe(!PIPE); }\n}\n// ---- 接点：CS ごと・週ごとの件数（データ_接点を読むだけ） ----\nvar CONTACT = null, CONTACT_VERSION = '', CMETRIC = 'sent';\nvar CLEGEND = {\n  sent: 'CS のメンバーが、お客様・代理店あてに送ったメールの数です。下の小さい数字は、そのうちの一斉のお知らせ・控え（行き先が「対応不要」のスレッド）。CS のグループアドレスから送ったものは、本文の名乗りかスレッドの担当で人を決めています。',\n  received: '担当がその人のスレッドに、お客様・代理店から届いたメールの数です（セールスのスレッドは数えません）。',\n  companies: 'その週にメールを送った・届いた会社の数です（会社がわからないスレッドは、相手のドメインで数えます）。下の小さい数字はスレッドの数。人をまたいだ合計は、同じ会社を重ねて数えてしまうので出していません。',\n  chat: '社内のチャット（設定_チャットのルーム）への投稿の数です。お客様とのやり取りではなく、社内の連携の数として見てください。'\n};\nfunction loadContact(force) {\n  google.script.run.withSuccessHandler(function (d) {\n    if (!d.same) CONTACT = d;\n    CONTACT_VERSION = d.version || '';\n    renderContact();\n  }).withFailureHandler(function (e) { toast('読み込めませんでした：' + e.message); }).getContactData(force ? '' : CONTACT_VERSION);\n}\nfunction renderContact() {\n  if (VIEW !== 'contact') return;\n  var box = document.getElementById('cTable'); box.textContent = '';\n  document.getElementById('cLegend').textContent = CLEGEND[CMETRIC];\n  document.querySelectorAll('#cSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.m === CMETRIC); });\n  if (!CONTACT) { box.append(el('div', 'empty', '読み込み中…')); return; }\n  document.getElementById('cNote').textContent = '月曜〜日曜で数えます。1時間おきに数え直し' +\n    (CONTACT.firstWeek ? '。メールは ' + md(CONTACT.firstWeek) + ' の週から（受け取り開始が ' + md(CONTACT.mailStart) + '）' : '');\n  var weeks = CONTACT.weeks || [], people = CONTACT.people || [];\n  if (!weeks.length) {\n    box.append(el('div', 'empty', 'まだ数えた週がありません。次の自動実行（1時間おき）で入ります'));\n    return;\n  }\n  var num = function (c) { return CMETRIC === 'sent' ? c.sent : CMETRIC === 'received' ? c.received : CMETRIC === 'companies' ? c.companies : c.chat; };\n  var sub = function (c) {\n    if (CMETRIC === 'sent') return c.notice ? 'うちお知らせ ' + c.notice : '';\n    if (CMETRIC === 'companies') return c.threads ? 'スレッド ' + c.threads : '';\n    return '';\n  };\n  var table = el('table'), thead = el('thead'), hr = el('tr');\n  hr.append(el('th', null, '人'));\n  weeks.forEach(function (w) {\n    hr.append(el('th', w.current ? 'cur' : null, w.current ? '今週（' + md(w.start) + '〜）' : md(w.start) + '〜' + md(w.end)));\n  });\n  thead.append(hr); table.append(thead);\n  var tbody = el('tbody'), total = {};\n  people.forEach(function (p) {\n    var unknown = p.name.charAt(0) === '（';\n    // 社内チャットは人ごとの数だけ（「担当がわからない」の行は、メールのときだけ）\n    if (unknown && CMETRIC === 'chat') return;\n    var tr = el('tr', unknown ? 'unk' : null);\n    tr.append(el('td', null, p.name));\n    weeks.forEach(function (w) {\n      var c = p.cells[w.start], td = el('td');\n      if (!c) { td.append(el('span', 'mut', '—')); }\n      else {\n        td.append(el('b', null, String(num(c))));\n        var s2 = sub(c); if (s2) td.append(el('span', 's', s2));\n        var t = total[w.start] || (total[w.start] = { n: 0, notice: 0 });\n        t.n += num(c); t.notice += c.notice || 0;\n      }\n      tr.append(td);\n    });\n    tbody.append(tr);\n  });\n  table.append(tbody);\n  if (CMETRIC !== 'companies') {\n    var tfoot = el('tfoot'), fr = el('tr');\n    fr.append(el('td', null, 'CS 合計'));\n    weeks.forEach(function (w) {\n      var t = total[w.start], td = el('td');\n      if (!t) td.append(el('span', 'mut', '—'));\n      else {\n        td.append(el('b', null, String(t.n)));\n        if (CMETRIC === 'sent' && t.notice) td.append(el('span', 's', 'うちお知らせ ' + t.notice));\n      }\n      fr.append(td);\n    });\n    tfoot.append(fr); table.append(tfoot);\n  }\n  box.append(table);\n  // 幅がせまくて横に流れるときは、今週（右端）が見えるようにする\n  box.scrollLeft = box.scrollWidth;\n}\ndocument.querySelectorAll('#cSeg button').forEach(function (b) {\n  b.onclick = function () { CMETRIC = b.dataset.m; renderContact(); };\n});\nfunction loadPipe(force) {\n  google.script.run.withSuccessHandler(function (d) {\n    if (!d.same) PIPE = d;\n    PIPE_VERSION = d.version || '';\n    renderPipe();\n  }).withFailureHandler(function (e) { toast('読み込めませんでした：' + e.message); }).getPipelineData(force ? '' : PIPE_VERSION);\n}\nfunction pipeCols() { return PIPE ? (VIEW === 'yomi' ? PIPE.yomi : VIEW === 'past' ? (PIPE.past || []) : PIPE.contracts) : []; }\nfunction cardOk(k) {\n  if (PF.agency && k.agency !== PF.agency) return false;\n  if (PF.media && String(k.media || '').indexOf(PF.media) < 0) return false;\n  if (PF.q && String(k.company).indexOf(PF.q) < 0) return false;\n  if (PF.type && VIEW !== 'yomi' && k.contractType !== PF.type) return false;\n  if (PF.stuck && !k.flag && VIEW !== 'past') return false; // 過去クライアントには注意がないので絞り込まない\n  return true;\n}\nfunction fillSelect(id, values, cur) {\n  var sel = document.getElementById(id), keep = cur;\n  sel.textContent = '';\n  var o0 = el('option', null, 'すべて'); o0.value = ''; sel.append(o0);\n  values.forEach(function (v) { var o = el('option', null, v); o.value = v; o.selected = v === keep; sel.append(o); });\n}\nfunction renderPipe() {\n  if (VIEW === 'todo' || VIEW === 'contact') return;\n  document.getElementById('pTitle').textContent = VIEW === 'yomi' ? 'ヨミ' : VIEW === 'past' ? '過去クライアント' : '契約中';\n  document.getElementById('pNote').textContent = VIEW === 'yomi'\n    ? '見積もり・トライアルのお客様。トライアルが入ると右の列へ、本契約になったら「契約中」に移ります'\n    : VIEW === 'past'\n      ? '満了日を過ぎた・読めない・Zoho にだけある会社。続いていたら受注シートか請求シートを直すと「契約中」に戻ります'\n      : '本契約・延長のお客様。立ち上げ → 送れているかの見守り → 満了前の継続確認';\n  document.getElementById('fStuck').hidden = VIEW === 'past';\n  document.getElementById('fTypeL').hidden = VIEW === 'yomi';\n  var kb = document.getElementById('kanban'); kb.textContent = '';\n  if (!PIPE) { kb.append(el('div', 'empty', '読み込み中…')); return; }\n  var cols = pipeCols(), all = [];\n  cols.forEach(function (c) { all = all.concat(c.cards); });\n  var agencies = {}, medias = {};\n  all.forEach(function (k) {\n    if (k.agency) agencies[k.agency] = 1;\n    String(k.media || '').split('・').forEach(function (m) { m = m.trim(); if (m) medias[m] = 1; });\n  });\n  fillSelect('fAgency', Object.keys(agencies).sort(), PF.agency);\n  fillSelect('fMedia', Object.keys(medias).sort(), PF.media);\n  var stuckN = all.filter(function (k) { return k.flag && (!PF.agency || k.agency === PF.agency); }).length;\n  document.getElementById('fStuckN').textContent = String(stuckN);\n  document.getElementById('fStuck').classList.toggle('on', PF.stuck);\n  cols.forEach(function (c, ci) {\n    var cards = c.cards.filter(cardOk);\n    var col = el('div', 'kcol');\n    var h = el('h3'); var bar = el('span', 'bar'); bar.style.background = COL_COLOR[ci % COL_COLOR.length];\n    h.append(bar, document.createTextNode(c.name), el('span', 'cnt', cards.length + '件'));\n    col.append(h);\n    if (c.note || c.hidden) col.append(el('div', 'knote', (c.note || '') + (c.hidden ? '（ほか ' + c.hidden + '社はやることなし）' : '')));\n    var max = SHOW_ALL[VIEW + ci] ? 9999 : 40;\n    cards.slice(0, max).forEach(function (k) {\n      var card = el('div', 'kc' + (k.flag ? ' flag' : ''));\n      var t1 = el('div'); t1.append(el('span', 'kt kt-' + k.type, k.type));\n      if (k.existing) { var ex = el('span', 'ex', '既存'); ex.title = '今のお客様からの見積もりの依頼（出し忘れ防止）'; t1.append(ex); }\n      if (k.auto) t1.append(jk());\n      t1.append(el('span', 'co', short(k.company) || k.company));\n      card.append(t1);\n      // どのカードも同じ高さ（会社・媒体・日付・経由・注意の5行。長いものは「…」で切り、全文はカーソルを合わせると出る）\n      card.append(el('div', 'l2', k.type === '失注' ? '理由：' + (k.lostReason || '—') : k.type === '依頼' ? '件名：' + (k.subject || '—') : k.type === '見積' ? '担当：' + (k.owner || '—') + (k.zohoStage ? '・Zoho ' + k.zohoStage : '') : (k.media || '媒体の記入なし')));\n      card.append(el('div', 'l2', k.line));\n      card.append(el('div', 'l2', '経由：' + (k.agency || '—')));\n      if (k.flag) card.append(el('div', 'fl', '⚠ ' + k.flag));\n      card.title = [k.company + (k.auto ? '（自更：自動更新）' : ''), k.media, k.line, '経由：' + (k.agency || '—'), k.flag ? '注意：' + k.flag : ''].filter(Boolean).join('\\n');\n      card.tabIndex = 0; card.setAttribute('role', 'button');\n      card.onclick = function () { openCard(k); };\n      card.onkeydown = function (e) { if (e.key === 'Enter') openCard(k); };\n      col.append(card);\n    });\n    if (!cards.length) col.append(el('div', 'empty', 'ありません'));\n    if (cards.length > max) {\n      var more = el('button', 'kmore', 'ほか ' + (cards.length - max) + '件を出す');\n      more.onclick = function () { SHOW_ALL[VIEW + ci] = true; renderPipe(); };\n      col.append(more);\n    }\n    kb.append(col);\n  });\n}\nfunction openCard(k) {\n  OPEN = null; OPEN_REV = null;\n  var dr = document.getElementById('drawer'); dr.textContent = ''; dr.classList.add('open');\n  var x = el('button', 'x', '閉じる ×'); x.onclick = closeDetail; dr.append(x);\n  var h = el('h2', null, k.company); h.id = 'dTitle';\n  dr.append(h, el('div', 'mut', (VIEW === 'yomi' ? 'ヨミ' : VIEW === 'past' ? '過去クライアント' : '契約中') + '：' + k.type + '　経由：' + (k.agency || '—')));\n  if (k.orderRow && PIPE && PIPE.ordersUrl) {\n    var top = el('div', 'btns'); top.style.marginTop = '10px';\n    var a = el('a', 'btn pri', '受注シートの ' + k.orderRow + '行目を開く ↗'); a.href = ordersRowUrl(PIPE.ordersUrl, k.orderRow);\n    a.target = '_blank'; a.rel = 'noopener';\n    top.append(a); dr.append(top);\n  }\n  dr.append(el('h3', null, 'いまの状態'));\n  var w = el('dl', 'why');\n  why(w, '段階', k.line, k.reason || '');\n  if (k.media) why(w, '媒体', k.media, '');\n  if (k.flag) why(w, '注意', k.flag, '直すか確かめてください', true);\n  if (VIEW === 'contracts' || VIEW === 'past') {\n    if (k.auto && k.cancelStop) {\n      why(w, '契約の型', '自更（自動更新）・解約あり', '休止・解約申請のあと CS が返信した停止日 ' + k.cancelStop + ' で終わる');\n    } else if (k.auto && k.nextRenewal) {\n      why(w, '契約の型', '自更（自動更新・1か月ごと）', '次の更新 ' + k.nextRenewal + '（この日で止めるには ' + k.noticeBy + ' までに申し出）。' +\n        '今日申し出たときの終了日 ' + k.earliestEnd);\n    } else if (k.auto && k.type !== '過去') {\n      why(w, '契約の型', '自更（期間の定めなし）', '満了日の記載がなく、請求シートで契約中。解約の申し出があるまで毎月続く（申し出は1か月前まで）');\n    } else if (k.contractType === '期間契約') {\n      why(w, '契約の型', '期間契約', '満了日で終わる。続けるなら延長の受注');\n    } else {\n      why(w, '契約の型', k.contractType || '不明', k.auto ? '満了日を過ぎ、請求シートにも契約中の印がない' : '受注シートの「自動更新」が読めない（受注シートにない会社）');\n    }\n    why(w, '満了日', k.end || '—', '受注 ' + (k.orderEnd || '—') + '／請求 ' + (k.billingEnd || '—') + '（Zoho ' + (k.zohoEnd || '—') + '）');\n    why(w, '出どころ', k.sources || '—', '請求ID ' + (k.billingIds || '—') + '／Zoho ' + (k.zohoStatus || '—'));\n    if (k.zohoNote) why(w, 'Zoho', 'ずれ（参考）', k.zohoNote + '。Zoho は週1回ほどの入力なので、受注シート・請求シートを正とし、注意にはしていません');\n  }\n  if (k.type === '失注') {\n    why(w, '失注', k.date || '—', k.lostReason || '');\n    why(w, '担当', k.owner || '—', '');\n    if (k.subject) why(w, '件名', k.subject, '');\n    why(w, '戻すには', '—', '失注ではなかったら、お客様とのやり取り（メール）か Zoho の商談を進めると、次の読み直しで見積・検討中に戻る');\n  }\n  if (k.type === '依頼') {\n    why(w, '依頼', k.requestDate || '—', '提出の目安 ' + (k.due || '—') + (k.existing\n      ? '。今のお客様からの依頼。見積もりを出したら、見積書を添付して返信すると次の読み直しで消える'\n      : '。見積もりを出したら、見積書を添付して返信すると次の読み直しで「見積」に変わる'));\n    if (k.subject) why(w, '件名', k.subject, '');\n  }\n  if (k.type === '見積') {\n    why(w, '見積', k.date || '—', '出どころ：' + (k.source || '—') + (k.lastDate ? '。最後の動き ' + k.lastDate : ''));\n    why(w, '担当', k.owner || '—', '見積もりのメールを送った人（なければ Zoho の担当）');\n    if (k.subject) why(w, '件名', k.subject, '');\n    if (k.zohoStage) why(w, 'Zoho', k.zohoStage, k.zohoClose ? '完了予定日 ' + k.zohoClose : '');\n  }\n  dr.append(w);\n  if ((k.type === '見積' || k.type === '依頼' || k.type === '失注') && k.rfc) {\n    var gb = el('div', 'btns'); gb.style.marginTop = '8px';\n    var ga = el('a', 'btn' + (k.type === '依頼' ? ' pri' : ''), (k.type === '依頼' ? '依頼のメール' : '見積もりのメール') + 'を Gmail で開く ↗');\n    var mail = DATA && DATA.me && DATA.me.email ? '?authuser=' + encodeURIComponent(DATA.me.email) : '';\n    ga.href = 'https://mail.google.com/mail/' + mail + '#search/' + encodeURIComponent('rfc822msgid:' + String(k.rfc).replace(/^<|>$/g, ''));\n    ga.target = '_blank'; ga.rel = 'noopener';\n    gb.append(ga); dr.append(gb);\n  }\n  // この会社のやること（対応一覧から）\n  var mine = [];\n  if (DATA) {\n    DATA.board.groups.forEach(function (g) { g.items.filter(vis).forEach(function (t) { if (sameCo(t.company, k.company)) mine.push(t); }); });\n    DATA.board.waiting.filter(vis).forEach(function (t) { if (sameCo(t.company, k.company)) mine.push(t); });\n  }\n  dr.append(el('h3', null, 'この会社のやること（' + mine.length + '件）'));\n  mine.forEach(function (t) {\n    var r = el('div', 'mail'); r.style.cursor = 'pointer';\n    var hh = el('div', 'h'); hh.append(el('b', null, t.state), el('span', 'mut', t.owner || '未割当'));\n    r.append(hh, el('div', 'b', t.subject));\n    r.onclick = function () { setView('todo'); openDetail(t.threadId); };\n    dr.append(r);\n  });\n  if (!mine.length) dr.append(el('div', 'hist', 'いま残っているやることはありません'));\n}\nfunction sameCo(a, b) { var f = function (s) { return short(s).replace(/\\s+/g, ''); }; return a && b && f(a) === f(b); }\ndocument.querySelectorAll('header nav a').forEach(function (a) {\n  a.onclick = function (e) { e.preventDefault(); setView(a.dataset.view); };\n});\ndocument.getElementById('fAgency').onchange = function () { PF.agency = this.value; renderPipe(); };\ndocument.getElementById('fMedia').onchange = function () { PF.media = this.value; renderPipe(); };\ndocument.getElementById('fType').onchange = function () { PF.type = this.value; renderPipe(); };\ndocument.getElementById('fSearch').oninput = function () { PF.q = this.value.trim(); renderPipe(); };\ndocument.getElementById('fStuck').onclick = function () { PF.stuck = !PF.stuck; renderPipe(); };\n// done：読み込みが済んだら呼ぶ（「完了」の印を消すため）\nfunction load(force, done) {\n  var seq = ++LOAD_SEQ;\n  google.script.run.withSuccessHandler(function (d) {\n    // あとから頼んだ読み込みがもう済んでいれば、この古い結果は使わない\n    if (seq < APPLIED_SEQ) { if (done) done(); render(); return; }\n    APPLIED_SEQ = seq;\n    VERSION = d.version || '';\n    if (done) done();\n    // データが変わっていなければ、上部の「最終読み込み」だけを書き換える（一覧は作り直さない）\n    if (d.same && DATA) { DATA.freshness = d.freshness; DATA.generatedAt = d.generatedAt; renderFresh(); if (done) render(); return; }\n    var first = !DATA;\n    DATA = d;\n    render();\n    // 最初の表示のあと、ヨミ・契約中・過去クライアントのデータを裏で先に読んでおく（初めて開くときに待たせない）\n    if (first && !PIPE) setTimeout(function () { if (!PIPE) loadPipe(true); }, 1500);\n  }).withFailureHandler(function (e) { if (done) { done(); render(); } toast('読み込めませんでした：' + e.message); }).getBoardData(force ? '' : VERSION);\n}\nfunction setState(t, state) {\n  busy = true; forgetDetail(t.threadId); render();\n  google.script.run.withSuccessHandler(function (r) {\n    busy = false;\n    if (!r.ok) { toast(r.message); load(true); return; }\n    toast((short(t.company) || '（会社未特定）') + '：' + r.message, function () {\n      google.script.run.withSuccessHandler(function (r2) { toast(r2.message); load(true); forgetDetail(t.threadId); if (OPEN === t.threadId) openDetail(t.threadId); })\n        .setTodoStateFromWeb(t.threadId, r.before, state);\n    });\n    load(true); forgetDetail(t.threadId); if (OPEN === t.threadId) openDetail(t.threadId);\n  }).withFailureHandler(function (e) { busy = false; toast('変えられませんでした：' + e.message); load(true); })\n    .setTodoStateFromWeb(t.threadId, state, t.state);\n}\nfunction undo(no) {\n  google.script.run.withSuccessHandler(function (r) { toast(r.message); load(true); })\n    .withFailureHandler(function (e) { toast('元に戻せませんでした：' + e.message); }).undoFromWeb(no);\n}\ndocument.querySelectorAll('#todoView .seg button').forEach(function (b) {\n  b.onclick = function () { FILTER = b.dataset.f; document.querySelectorAll('#todoView .seg button').forEach(function (x) { x.classList.toggle('on', x === b); }); render(); };\n});\ndocument.getElementById('waitBtn').onclick = function () { var p = document.getElementById('waitPanel'); p.hidden = !p.hidden; this.textContent = p.hidden ? '一覧を開く' : '閉じる'; };\ndocument.getElementById('revBtn').onclick = function () { var p = document.getElementById('revPanel'); p.hidden = !p.hidden; this.textContent = p.hidden ? '中身を見る' : '閉じる'; };\ndocument.getElementById('addBtn').onclick = openAdd;\ndocument.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (OPEN || OPEN_REV || ADDING)) closeDetail(); });\n// 最初のデータはページに入って届く（サーバーが入れられなかったときだけ、読みに行く）\n(function () {\n  var boot = window.BOOT_DATA; window.BOOT_DATA = null;\n  if (boot && boot.board && boot.me) {\n    APPLIED_SEQ = ++LOAD_SEQ;\n    VERSION = boot.version || '';\n    DATA = boot;\n    render();\n    // ヨミ・契約中・過去クライアントのデータを裏で先に読んでおく\n    setTimeout(function () { if (!PIPE) loadPipe(true); }, 800);\n  } else {\n    load(true);\n  }\n})();\nsetInterval(function () {\n  if (busy || document.visibilityState !== 'visible') return;\n  load(false);\n  if (VIEW === 'contact') loadContact(false);\n  else if (VIEW !== 'todo') loadPipe(false);\n}, 60000);\n// 別のタブから戻ってきたときは、すぐ確かめる\ndocument.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !busy) load(false); });\n</script>\n</body>\n</html>\n";
