/**
 * Google Chat の依頼を、やることにする（純粋関数）。手順11（チャットの依頼）。
 *
 * 読むルームは「設定_チャット」で指定したものだけ。スレッドごとに見て、
 *   依頼：CS のメンバーへのメンション（@）か、依頼の言葉（設定_振り分けの「チャットの依頼の言葉」）がある投稿
 *         （「よろしくお願いします」のような決まり文句は「チャットの依頼にしない言葉」で外す。決定報告の投稿は依頼にしない）
 *   完了：最後の依頼のあと、CS が完了の言葉（「チャットの完了の言葉」）で返信した、
 *         または依頼の投稿に完了のリアクション（「チャットの完了のリアクション」）が付いた
 *   対応中：最後の依頼のあと、CS が返信した（完了の言葉なし）
 *   未着手：まだ CS が返信していない
 * 担当：メンションされた CS → 返信した CS → 担当できる CS に順番に割り振り。
 */

var CHAT_TODO_PREFIX = 'chat:';

/** 名前を比べる形（空白をすべて落とす）。 */
function chatNameKey_(s) {
  return cleanText(s).replace(/\s+/g, '');
}

/**
 * 投稿を、スレッドごとの依頼の状態にまとめる。
 * @param {Array<Object>} msgs データ_チャットの行 {space, room, route, messageId, threadId, created, senderId, sender,
 *   text, mentions, reactions}（mentions は「users/…」か名前を「、」でつないだもの、reactions は「✅×2」を「、」でつないだもの）
 * @param {Object} ctx {
 *   members: Array<{name, role, until}>, today: 'yyyy-MM-dd',
 *   rules: routeRulesFrom の結果（チャットの依頼の言葉・チャットの依頼にしない言葉・チャットの完了の言葉・チャットの完了のリアクション）,
 *   companies: buildCompanyDictionary の結果 }
 * @return {Array<Object>} スレッドごと {threadId('chat:…'), route, state, owner, ownerBy, company, subject, since, lastDate,
 *   reason, excerpt, link}
 */
function buildChatRequests(msgs, ctx) {
  var R = ctx.rules || {};
  var requestWords = R['チャットの依頼の言葉'] || [];
  var notRequest = R['チャットの依頼にしない言葉'] || [];
  var doneWords = R['チャットの完了の言葉'] || [];
  var doneReactions = R['チャットの完了のリアクション'] || [];

  // メンバー（名前の形 → メンバー）と、投稿者の ID → メンバー（メンションの ID を名前に直すため）
  var byName = {};
  (ctx.members || []).forEach(function (m) { byName[chatNameKey_(m.name)] = m; });
  var byId = {};
  msgs.forEach(function (m) { var mem = byName[chatNameKey_(m.sender)]; if (mem && m.senderId) byId[m.senderId] = mem; });
  var memberOf = function (m) { return byName[chatNameKey_(m.sender)] || byId[m.senderId] || null; };
  var isCs = function (mem) { return mem && mem.role === 'CS'; };
  var available = function (mem) { return mem && (!mem.until || !ctx.today || ctx.today <= mem.until); };
  var csNames = (ctx.members || []).filter(function (m) { return isCs(m) && available(m); }).map(function (m) { return m.name; }).sort();

  // 投稿でメンションされた CS（ID でも、本文の「@名前」でも）
  var mentionedCs = function (m) {
    var out = [];
    String(m.mentions || '').split('、').forEach(function (x) {
      x = x.trim();
      var mem = byId[x] || byName[chatNameKey_(x)];
      if (isCs(mem) && out.indexOf(mem) < 0) out.push(mem);
    });
    var text = chatNameKey_(m.text);
    (ctx.members || []).forEach(function (mem) {
      if (isCs(mem) && text.indexOf('@' + chatNameKey_(mem.name)) >= 0 && out.indexOf(mem) < 0) out.push(mem);
    });
    return out;
  };
  var stripPhrases = function (t) {
    var s = String(t || '');
    notRequest.forEach(function (w) { if (w) s = s.split(w).join(' '); });
    return s;
  };
  var isRequest = function (m) {
    if (DECISION_HEADING_RE_.test(String(m.text || ''))) return false; // 決定報告そのものは依頼ではない
    if (mentionedCs(m).length) return true;
    if (isCs(memberOf(m))) return false; // CS どうしの返信は、メンションがなければ依頼にしない
    return !!firstHit_(stripPhrases(m.text), requestWords);
  };
  var doneReaction = function (m) {
    var r = String(m.reactions || '');
    return doneReactions.filter(function (e) { return e && r.indexOf(e) >= 0; })[0] || '';
  };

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
    var csReplies = after.filter(function (m) { return isCs(memberOf(m)); });
    var doneBy = csReplies.filter(function (m) { return firstHit_(m.text, doneWords); }).pop();
    var reaction = doneReaction(req);

    var state, reason;
    if (doneBy) {
      state = TODO_STATE.DONE;
      reason = memberOf(doneBy).name + ' が「' + firstHit_(doneBy.text, doneWords) + '」と返信（' + doneBy.created + '）';
    } else if (reaction) {
      state = TODO_STATE.DONE;
      reason = '依頼に ' + reaction + ' のリアクション';
    } else if (csReplies.length) {
      state = TODO_STATE.DOING;
      reason = memberOf(csReplies[csReplies.length - 1]).name + ' が返信（' + csReplies[csReplies.length - 1].created + '）';
    } else {
      state = TODO_STATE.NEW;
      reason = (req.sender || 'だれか') + ' から依頼（' + req.created + '）';
    }

    var owner = '', ownerBy = '';
    var mentioned = mentionedCs(req).filter(available)[0];
    if (mentioned) { owner = mentioned.name; ownerBy = 'チャットでメンションされた人'; }
    if (!owner) {
      var replier = csReplies.map(memberOf).filter(available).pop();
      if (replier) { owner = replier.name; ownerBy = 'チャットで返信した人'; }
    }
    if (!owner && csNames.length) { owner = csNames[stableHash_(k) % csNames.length]; ownerBy = '順番に割り振り'; }

    var allText = list.map(function (m) { return m.text; }).join(' ');
    var company = findCompanyInText(allText, ctx.companies || []);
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
