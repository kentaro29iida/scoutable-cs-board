/**
 * 手順7：やること（メールのスレッドごと）の状態を自動で進める（純粋関数）。要件定義 §20.3。
 *
 *   こちらが返信した                         → 先方待ち（担当は返信した人）
 *   「調査いたします」などと返信した           → 社内待ち
 *   先方がお礼・承知だけで返した（依頼なし）   → 完了の候補
 *   先方待ちのまま N 営業日たった             → 追いかけ（対応一覧に戻す）
 *   先方から依頼が来た                       → 未着手（だれも返信していない）／対応中（前に返信した人がいる）
 *
 * 人が状態を変えたとき（画面の操作や「元に戻す」）は、そのあと新しいメールが来るまで人の決めた状態を優先する。
 * ルールの言葉（完了の候補・社内待ち・依頼の言葉）は設定_振り分けから渡す。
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
 * スレッドのメッセージから、ルールで決まる状態を出す。
 * @param {Array<Object>} list スレッドのメッセージ（除外したものを除く、古い順）{date, fromEmail, fromKind, excerpt}
 * @param {Object} ctx {rules, members, followDays, holidays, today('yyyy-MM-dd')}
 * @return {{state:string, owner:string, since:string, reason:string, followOn:string}}
 */
function ruleState(list, ctx) {
  var R = ctx.rules;
  // 返信する側は CS とセールス。社内のほかの人（管理者からの不達の知らせなど）からの連絡は、依頼として扱う
  var isMap = function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; };
  var last = list[list.length - 1];
  if (!last) return { state: TODO_STATE.NEW, owner: '', since: '', reason: 'メッセージなし', followOn: '' };
  var ownerOf = function (m) {
    var mem = ctx.members.filter(function (x) { return x.email === String(m.fromEmail).toLowerCase(); })[0];
    if (mem) return mem.name;
    return csNameFromText(m.excerpt, R['CSの署名'], ctx.members.filter(function (x) { return x.role === 'CS'; }));
  };
  var lastMap = list.filter(isMap).pop();
  var owner = lastMap ? ownerOf(lastMap) : '';

  if (isMap(last)) {
    var internalWord = firstHit_(last.excerpt, R['社内待ち']);
    if (internalWord) {
      return { state: TODO_STATE.WAIT_INTERNAL, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが「' + internalWord + '」と返信（' + last.date + '）' };
    }
    var day = String(last.date).slice(0, 10);
    var followOn = addBusinessDays(day, ctx.followDays, ctx.holidays);
    if (ctx.today >= followOn) {
      return { state: TODO_STATE.FOLLOW, owner: owner, since: last.date, followOn: followOn,
               reason: last.date + ' に返信してから ' + ctx.followDays + '営業日、先方の返信がない' };
    }
    return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: followOn,
             reason: 'こちらが返信（' + last.date + '）。' + followOn + ' まで返信がなければ追いかけ' };
  }

  // 最後が先方
  var close = closingWordOf(last.excerpt, R['完了の候補'], R['依頼の言葉']);
  if (close) {
    return { state: TODO_STATE.DONE_CANDIDATE, owner: owner, since: last.date, followOn: '',
             reason: '先方が「' + close + '」で返信し、依頼や質問がない（' + last.date + '）' };
  }
  var from = last.fromKind === SENDER_KIND.INTERNAL ? '社内から連絡' : '先方から連絡';
  return { state: lastMap ? TODO_STATE.DOING : TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
           reason: from + '（' + last.date + '）' + (lastMap ? '。前に ' + (owner || 'こちら') + ' が返信している' : '') };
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
 * やることの一覧を作り、前回から自動で変わったものを記録用に返す。
 * @param {Array<Object>} routed データ_振り分けの行 {threadId, subject, route, company, owner, lastDate, excerpt, fixed}
 * @param {Object<string,Array<Object>>} msgsByThread スレッドID → メッセージ（古い順、除外なし）
 * @param {Object<string,Object>} prev 前回のやること（スレッドID → {state}）
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {Object} ctx ruleState の ctx と同じ
 * @return {{todos:Array<Object>, changes:Array<Object>}}
 */
function buildTodos(routed, msgsByThread, prev, manual, ctx) {
  var skip = [ROUTE.NONE, ROUTE.APPLY]; // 申込はヨミ・契約中で扱い、対応不要はやることにしない
  var todos = [], changes = [];
  routed.forEach(function (r) {
    if (skip.indexOf(r.route) >= 0) return;
    var list = msgsByThread[r.threadId] || [];
    var rule = ruleState(list, ctx);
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
