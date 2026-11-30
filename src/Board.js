/**
 * 手順9：対応一覧（今日のやること）に出す形を作る（純粋関数）。要件定義 §20.2・§7.2。
 *
 *   緊急度 S：設定_振り分けの「緊急度S」の言葉（エラー・送れない・解約 など）が先方のメールにある
 *   緊急度 A：先方（お客様・代理店）からの依頼の既定
 *   緊急度 B：社内からの連絡、追いかけ
 *   緊急度 C：完了の候補（完了にしてよいかの確認だけ）
 *   期限：依頼は受けた日（即日回答）、追いかけは追いかけの日、完了の候補は返信の日
 * 先方待ち・社内待ちは一覧に入れず、上の帯にまとめる。
 */

var BOARD_SHOWN_STATES_ = ['未着手', '対応中', '追いかけ', '完了の候補'];
var BOARD_WAITING_STATES_ = ['先方待ち', '社内待ち'];
var URGENCY_ORDER_ = { S: 0, A: 1, B: 2, C: 3 };

/**
 * やること1件に、緊急度・期限・すること（動詞で始まる文）をつける。
 * @param {Object} t データ_やることの1件 {threadId, route, state, owner, company, subject, since, followOn, reason, excerpt}
 * @param {Object<string,string[]>} rules routeRulesFrom の結果（「緊急度S」の言葉を使う）
 */
function decorateTodo(t, rules) {
  var day = String(t.since || '').slice(0, 10);
  var fromInternal = /社内から連絡/.test(t.reason);
  var hot = firstHit_(t.subject + ' ' + t.excerpt, rules['緊急度S']);
  var urgency, todo, due;
  if (t.state === '追いかけ') {
    urgency = 'B'; todo = '返事がないので追いかける'; due = t.followOn || day;
  } else if (t.state === '完了の候補') {
    urgency = 'C'; todo = '完了にしてよいか確かめる'; due = day;
  } else {
    urgency = hot ? 'S' : (fromInternal ? 'B' : 'A');
    todo = hot ? '「' + hot + '」の件に対応する' : (t.state === '対応中' ? '続きに対応する' : '返信する');
    due = day;
  }
  return Object.assign({}, t, { urgency: urgency, todo: todo, due: due, hot: !!hot });
}

/**
 * 対応一覧のまとまり（期限切れ／今日／明日以降）と、帯（先方待ち・社内待ち）を作る。
 * @param {Array<Object>} todos データ_やることの行
 * @param {string} today 'yyyy-MM-dd'
 * @param {Object} rules
 * @return {{groups:Array<{name:string, items:Array}>, waiting:Array, counts:Object}}
 */
function buildBoardList(todos, today, rules) {
  var shown = todos.filter(function (t) { return BOARD_SHOWN_STATES_.indexOf(t.state) >= 0; })
    .map(function (t) { return decorateTodo(t, rules); });
  var byUrg = function (a, b) {
    return URGENCY_ORDER_[a.urgency] - URGENCY_ORDER_[b.urgency] || String(a.due).localeCompare(String(b.due)) ||
      String(a.since).localeCompare(String(b.since));
  };
  var over = shown.filter(function (t) { return t.due < today; }).sort(byUrg);
  var now = shown.filter(function (t) { return t.due === today; }).sort(byUrg);
  var later = shown.filter(function (t) { return t.due > today; }).sort(byUrg);
  var waiting = todos.filter(function (t) { return BOARD_WAITING_STATES_.indexOf(t.state) >= 0; })
    .sort(function (a, b) { return String(a.followOn || '9').localeCompare(String(b.followOn || '9')); });
  return {
    groups: [
      { name: '期限切れ', overdue: true, items: over },
      { name: '今日', overdue: false, items: now },
      { name: '明日以降', overdue: false, items: later }
    ],
    waiting: waiting,
    counts: { overdue: over.length, today: now.length, later: later.length, waiting: waiting.length }
  };
}

/**
 * 画面を開いた人が何をできるか（§24.2）。設定_メンバーの立場で決める。
 * @param {string} role CS／セールス／管理者／見るだけ
 * @param {string} route やることの行き先（CS／セールス／要確認）
 */
function canOperate(role, route) {
  if (role === '管理者' || role === 'CS') return true;
  if (role === 'セールス') return route === 'セールス';
  return false;
}

// ---- 要確認（帯）の1件ごとの「すること」と、確認済みにするためのキー ----

/**
 * 要確認の結果から、すること（動詞で始まる文）を出す。
 * @param {string} kind 'メールの振り分け' か '決定報告と受注シート'
 * @param {string} result データ_決定報告の照合の結果（メールのときは空）
 */
function reviewTodo(kind, result) {
  if (kind === 'メールの振り分け') return 'CS かセールスか（対応不要か）を決める';
  result = String(result || '');
  if (/^記入漏れの候補/.test(result)) return '受注シートに書く（受注でなければ確認済みにする）';
  if (/^決定報告に報告がない/.test(result)) return '決定報告が要る受注か確かめる';
  if (/^食い違い/.test(result)) return 'どちらが正しいか確かめて、違う方を直す';
  if (/^1件の報告に受注シートが複数行/.test(result)) return '受注シートの行が重なっていないか確かめる';
  return '中身を確かめる';
}

/**
 * 決定報告と受注シートのずれ1件を見分けるキー（確認済みにしたものを、次の照合のあとも隠すため）。
 * 中身（食い違いの項目）が変われば別のキーになり、もう一度出る。
 * @param {{messageId:string, orderRow:string, company:string, result:string, notes:string}} r
 */
function decisionReviewKey(r) {
  return [r.messageId || '', r.orderRow || '', r.company || '', String(r.result || '').replace(/（.*$/, ''), r.notes || ''].join('|');
}

/**
 * 入力_要確認の対応から、キーごとのいちばん新しい対応を選び、確認済みのキーを返す。
 * @param {Array<Array>} rows [日時, 種類, キー, 対応（確認済み／戻す）, だれ, メモ]
 * @return {Object<string,{at:string, by:string}>}
 */
function resolvedReviewKeys(rows) {
  var latest = {};
  rows.forEach(function (r) {
    var at = String(r[0] || ''), key = String(r[2] || '');
    if (key && (!latest[key] || at >= latest[key].at)) latest[key] = { at: at, action: String(r[3] || ''), by: String(r[4] || '') };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { if (latest[k].action === '確認済み') out[k] = { at: latest[k].at, by: latest[k].by }; });
  return out;
}

/**
 * 「最近自動で動いたもの」を、スレッドごとに1件（1案件1カセット）にまとめる。
 * いちばん新しい変更を見出しにし、それまでの状態の移り変わりを chain に入れる。
 * @param {Array<Object>} entries データ_自動の記録の行 {no, at, threadId, company, subject, before, after, reason, undone}
 * @param {number} limit 出すスレッドの数
 * @return {Array<Object>} 新しい順。{no, at, threadId, company, subject, before, after, reason, undone, count, chain}
 */
function groupAutoLog(entries, limit) {
  var byThread = {}, order = [];
  entries.forEach(function (e) {
    var k = e.threadId || ('no:' + e.no);
    if (!byThread[k]) { byThread[k] = []; order.push(k); }
    byThread[k].push(e);
  });
  var cards = order.map(function (k) {
    var list = byThread[k].slice().sort(function (a, b) {
      return String(a.at).localeCompare(String(b.at)) || Number(a.no) - Number(b.no);
    });
    var last = list[list.length - 1];
    var chain = [];
    list.forEach(function (e) {
      [e.before, e.after].forEach(function (s) { if (s && chain[chain.length - 1] !== s) chain.push(s); });
    });
    return Object.assign({}, last, {
      company: list.map(function (e) { return e.company; }).filter(Boolean).pop() || '',
      count: list.length, chain: chain.slice(-5)
    });
  });
  cards.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)) || Number(b.no) - Number(a.no); });
  return cards.slice(0, limit);
}
