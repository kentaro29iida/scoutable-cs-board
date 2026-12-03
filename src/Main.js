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
