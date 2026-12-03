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
