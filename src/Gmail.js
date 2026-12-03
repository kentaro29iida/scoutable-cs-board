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
