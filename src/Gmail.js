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
  '抜粋 (excerpt)', 'Message-ID (rfc_message_id)'
];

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
  return [
    msg.id, msg.threadId, date, from.email, from.name, kind,
    rcpt.map(function (a) { return a.email; }).join('、'), Object.keys(external).join('、'),
    groups.join('、'), subject, excluded, body.attachments || '',
    excluded ? '' : makeExcerpt(body.text, excerptLen), header_(headers, 'Message-ID')
  ];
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
  if (!rows.length) return;
  // 日時が勝手に日付型にならないよう、書式を文字にしてから書く
  var range = sh.getRange(sh.getLastRow() + 1, 1, rows.length, header.length);
  range.setNumberFormat('@').setValues(safeRows_(rows));
}

function importMail() {
  return withLock_(function () {
    var started = Date.now();
    var settings = getGeneralSettings();
    var tz = String(settings['タイムゾーン'] || 'Asia/Tokyo').trim();
    var excerptLen = Number(settings['メールの抜粋の文字数'] || 200);
    var ctx = mailContext_(settings);
    var rules = exclusionRules_();

    var props = PropertiesService.getScriptProperties();
    var cursor = Number(props.getProperty(MAIL_CURSOR_KEY_) || 0);
    if (!cursor) {
      var startDay = normalizeDateCell(requireSetting_(settings, 'メールの取り込み開始日'), tz);
      cursor = new Date(startDay + 'T00:00:00+09:00').getTime();
    }

    // 取り込み済みのメッセージID
    var seen = {};
    if (hasTab_(SHEETS.MAILS)) readTable_(SHEETS.MAILS).forEach(function (r) { seen[String(r[0])] = true; });

    // 前回の続き（1時間さかのぼって読み、重複は ID で落とす）
    var q = 'after:' + Math.floor((cursor - 3600 * 1000) / 1000) + ' -in:chats';
    var ids = [], token = null;
    do {
      var res = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: token });
      (res.messages || []).forEach(function (m) { if (!seen[m.id]) ids.push(m.id); });
      token = res.nextPageToken;
    } while (token);
    ids.reverse(); // 一覧は新しい順なので、古い順に読む

    var rows = [], lastMs = cursor, done = true, failed = 0;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - started > MAIL_TIME_BUDGET_MS) { done = false; break; }
      var msg = Gmail.Users.Messages.get('me', ids[i], { format: 'full' });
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
    props.setProperty(MAIL_CURSOR_KEY_, String(lastMs));

    var threads = rebuildThreads_(tz);
    var excluded = rows.filter(function (r) { return r[10]; }).length;
    var external = rows.filter(function (r) { return !r[10] && r[5] === SENDER_KIND.EXTERNAL; }).length;
    var secs = Math.round((Date.now() - started) / 1000);
    var msg2 = 'メール ' + rows.length + '件を取り込み（外部から ' + external + '件、除外 ' + excluded + '件。' +
      'スレッド ' + threads.total + '件、うち外部が書いた ' + threads.external + '件。' + secs + '秒）' +
      (failed ? '。本文を読めなかった ' + failed + '件' : '') +
      (done ? '' : '。時間の都合で残り ' + (ids.length - i) + '件は次の実行で読む');
    log_('メールの取り込み', done ? 'OK' : '続きあり', rows.length, msg2);
    return msg2;
  });
}

/** データ_メールの全件から、データ_スレッドを作り直す。 */
function rebuildThreads_(tz) {
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var asText = function (v) {
    return Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm') : String(v);
  };
  var msgs = (hasTab_(SHEETS.MAILS) ? readTable_(SHEETS.MAILS) : []).map(function (r) {
    return {
      threadId: String(r[M('thread_id')]), date: asText(r[M('date')]), fromEmail: r[M('from_email')],
      fromKind: r[M('from_kind')], subject: r[M('subject')], groups: r[M('groups')], excluded: r[M('excluded')],
      excerpt: r[M('excerpt')], externalDomains: r[M('external_domains')]
    };
  });
  var threads = buildThreads(msgs);
  var rows = threads.map(function (t) {
    return [t.threadId, t.subject, t.firstDate, t.lastDate, t.count, t.starterKind, t.starter, t.lastKind, t.last,
      t.externalDomains, t.externalWrote, t.groups, t.excludeReason, t.lastExternalDate, t.lastMapDate, t.lastExcerpt];
  });
  replaceDataTab_(SHEETS.THREADS, THREAD_HEADER, rows);
  return { total: rows.length, external: threads.filter(function (t) { return t.externalWrote; }).length };
}

/**
 * データ_メール・データ_スレッドを空にし、設定の「メールの取り込み開始日」から取り込み直す。
 * ルールを変えたあとに、過去の分にも当て直したいとき用。消すのは CSボード自身のタブだけ。
 */
function reimportMail() {
  withLock_(function () {
    PropertiesService.getScriptProperties().deleteProperty(MAIL_CURSOR_KEY_);
    [SHEETS.MAILS, SHEETS.THREADS].forEach(function (name) {
      var sh = board_().getSheetByName(name);
      if (sh) board_().deleteSheet(sh);
    });
  });
  return importMail();
}
