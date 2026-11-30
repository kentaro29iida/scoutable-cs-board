/**
 * 定期実行。メールは数分おき、シート（受注・請求・Zoho・契約・ヨミ）は数時間おきに動かす。
 * 間隔は設定_全般で決める。処理ログには失敗だけを残し、直近の結果は「自動実行の状態」で見る。
 *
 * 負荷の目安（5分おき）：1日288回。新しいメールがない回は Gmail の一覧を1回見るだけで数秒で終わる。
 * Google Workspace の定期実行の上限（1日あたりの合計実行時間）に対して十分に小さい。
 */

var SCHEDULE_HANDLERS_ = ['scheduledMail', 'scheduledSheets'];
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
 * 定期実行から呼ばれる：シートの読み直し（受注 → 請求 → Zoho → 契約 → ヨミ）。
 * 受注シート・請求シート・Zoho の CSV のどれも変わっておらず、日付も同じなら、何もしないで終える。
 * （残り日数や段階は日付で変わるので、日が変わったら必ず1回は読み直す）
 */
function scheduledSheets() {
  runScheduled_('sheets', 'シートの読み直し', function () {
    var props = PropertiesService.getScriptProperties();
    // 「追いかけ」は時間がたつだけで変わるので、やることの更新は毎回する
    var todo = runStep_('やることの更新', buildTodoTab).message;
    // 決定報告は受注シートと別に増えるので、毎回読み直して照合する（1か月で数百件なので軽い）
    todo += ' ／ ' + runStep_('決定報告の読み取り', importDecisionChat).message +
      ' ／ ' + runStep_('決定報告の照合', buildDecisionMatchTab).message;
    var sig = sourcesSignature_();
    if (sig && props.getProperty('SHEETS_SIGNATURE') === sig) return todo + ' ／ シートは前回から変更がないので見送り';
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
  var tz = boardTimeZone_();
  PropertiesService.getScriptProperties().setProperty('STATUS_' + key, JSON.stringify({
    at: Utilities.formatDate(started, tz, 'yyyy-MM-dd HH:mm'),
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
  removeSchedules();
  ScriptApp.newTrigger('scheduledMail').timeBased().everyMinutes(mailMin).create();
  ScriptApp.newTrigger('scheduledSheets').timeBased().everyHours(sheetHours).create();
  var msg = '定期実行を設定しました：メール ' + mailMin + '分おき、シートの読み直し ' + sheetHours + '時間おき';
  log_('定期実行の設定', 'OK', 2, msg);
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
  return [line('mail', 'メール', 'scheduledMail'), line('sheets', 'シート', 'scheduledSheets')].join('\n');
}
