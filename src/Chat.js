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
