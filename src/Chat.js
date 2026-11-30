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
