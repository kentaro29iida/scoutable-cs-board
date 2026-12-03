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
