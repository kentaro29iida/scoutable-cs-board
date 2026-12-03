/**
 * 手順11：やることを手で足す（要件定義 §23.2・§24.2）。
 * Slack・LINE WORKS・電話など、メールにも Google Chat にも残らない依頼を、画面から足す。
 * 足したものは「入力_手で追加」（CSボード自身のタブ）に残り、ほかのやることと同じように一覧に出る：
 *   足した直後は未着手。期限は足すときに決める（決めなければその日）。担当も足すときに決める。
 *   状態は人が画面で変える（自動では完了にならない）。「先方待ち」にしたものは、ほかと同じ営業日数で追いかけに戻る。
 * どこで受けたか（経路）は設定_全般「手で追加の経路」から選ぶ。経路ごとの件数は、あとで読み込みを足すかの判断に使う。
 */

/** やることのスレッドID の頭（メールのスレッド・チャットの依頼と見分ける）。 */
var HAND_TODO_PREFIX = 'hand:';

var HAND_HEADER = [
  '日時 (at)', '番号 (id)', '行き先 (route)', '経路 (channel)', '会社 (company)', '要点 (text)',
  'リンク (link)', '担当 (owner)', '期限 (due)', 'だれ (by)'
];

/** 要点・リンクの長さの上限（貼り付けの間違いで、タブに大きな文を入れないため）。 */
var HAND_TEXT_MAX_ = 1000;
var HAND_LINK_MAX_ = 500;

/** 手で足せる立場（§24.2）。見るだけの人は足せない。 */
function canAddTodo(role) {
  return role === '管理者' || role === 'CS' || role === 'セールス';
}

/** 設定_全般「手で追加の経路」（「Slack、LINE WORKS、電話」のように書く）。空なら、画面に足すボタンを出さない。 */
function handChannels(settings) {
  return String((settings || {})['手で追加の経路'] || '').split(/[、,]/)
    .map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

/**
 * 画面から届いた入力を確かめて、そろえる（純粋関数）。
 * 要点にパスワードなどが貼られていたら伏せる。リンクが空で、要点に URL が貼ってあれば、それをリンクにする。
 * @param {Object} input {text, channel, route, company, owner, due, link}
 * @param {{channels:string[], owners:string[], today:string}} ctx 選べる経路、選べる担当（名前）、今日
 * @return {{ok:boolean, message:string, value:?Object}} value は {text, channel, route, company, owner, due, link}
 */
function checkHandTodo(input, ctx) {
  input = input || {};
  var str = function (v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim(); };
  var no = function (message) { return { ok: false, message: message, value: null }; };
  var text = maskSecrets(str(input.text)), channel = str(input.channel), route = str(input.route),
    company = cleanText(input.company), owner = str(input.owner), due = str(input.due), link = str(input.link);
  if (!text) return no('頼まれたこと（要点）を入れてください');
  if (text.length > HAND_TEXT_MAX_) return no('要点が長すぎます（' + HAND_TEXT_MAX_ + '文字まで）');
  if ((ctx.channels || []).indexOf(channel) < 0) return no('どこで受けたかを選んでください');
  if (route !== ROUTE.CS && route !== ROUTE.SALES) return no('行き先は CS かセールスにしてください');
  if (company.length > 100) return no('会社名が長すぎます');
  if (owner && (ctx.owners || []).indexOf(owner) < 0) return no('設定_メンバーにいない人です：' + owner);
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || normalizeDateCell(due) !== due)) return no('期限を日付として読めません：' + due);
  if (due && due < ctx.today) return no('期限は今日より前にはできません');
  if (link) {
    if (!/^https?:\/\/[^\s<>"']+$/.test(link)) return no('リンクは https:// で始まる URL を入れてください');
    if (link.length > HAND_LINK_MAX_) return no('リンクが長すぎます');
  } else {
    var m = text.match(/https?:\/\/[^\s<>"'）)」]+/);
    if (m && m[0].length <= HAND_LINK_MAX_) link = m[0];
  }
  return { ok: true, message: '', value: { text: text, channel: channel, route: route, company: company, owner: owner,
                                          due: due || ctx.today, link: link } };
}

/**
 * 入力_手で追加の行を、やることにする（純粋関数。buildTodos の手で追加版）。
 * 自動で決まる状態は「未着手」だけ。あとは人が決めた状態（入力_状態）を当てる。
 * 完了にしてから keepDays 日を過ぎたものは出さない（入力_手で追加には残る）。
 * @param {Array<Array>} rows 入力_手で追加の行（見出しなし）
 * @param {Object<string,Object>} prev 前回のやること（スレッドID → {state}）
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {{followDays:number, holidays:string[], today:string, keepDays:number=}} ctx
 * @return {{todos:Array<Object>, changes:Array<Object>}}
 */
function buildHandTodos(rows, prev, manual, ctx) {
  var H = function (k) { return headerIndex(HAND_HEADER, k); };
  var todos = [], changes = [];
  var keepFrom = ctx.keepDays > 0 ? addDays_(ctx.today, -ctx.keepDays) : '';
  (rows || []).forEach(function (r) {
    var id = String(r[H('id')] || '').trim();
    if (!id) return;
    var threadId = HAND_TODO_PREFIX + id, at = normalizeDateTime(r[H('at')]);
    var text = String(r[H('text')] || ''), channel = String(r[H('channel')] || '').trim();
    var by = String(r[H('by')] || '').trim() || 'だれか';
    var owner = String(r[H('owner')] || '').trim();
    var rule = { state: TODO_STATE.NEW, owner: owner, since: at, followOn: '',
                 reason: by + ' が手で追加（' + (channel || '経路なし') + '。' + at + '）' };
    var m = (manual || {})[threadId];
    var eff = effectiveState(rule, m, at, ctx);
    if (eff.state === TODO_STATE.DONE && keepFrom && m && String(m.at).slice(0, 10) < keepFrom) return;
    var firstLine = cleanText(text.split(/\n/).filter(function (s) { return s.trim(); })[0] || '');
    var company = String(r[H('company')] || '').trim(), subject = '［' + (channel || '手で追加') + '］' + firstLine.slice(0, 60);
    var due = normalizeDateCell(r[H('due')]) || at.slice(0, 10);
    todos.push({
      threadId: threadId, route: String(r[H('route')] || '').trim() || ROUTE.CS, state: eff.state, owner: owner, company: company,
      subject: subject, since: eff.since, followOn: eff.followOn || '', reason: eff.reason, lastDate: at,
      excerpt: cleanText(text).slice(0, 200), manual: !!eff.manual, due: due
    });
    var before = (prev || {})[threadId] ? prev[threadId].state : '';
    if (!eff.manual && before !== eff.state) {
      changes.push({ threadId: threadId, company: company, subject: subject, before: before, after: eff.state, reason: eff.reason });
    }
  });
  return { todos: todos, changes: changes };
}

/**
 * 経路ごとの件数（これまでに足した数。純粋関数）。
 * @param {Array<Array>} rows 入力_手で追加の行
 * @return {string} 「Slack 3、電話 1」の形（多い順）。なければ ''
 */
function handChannelCounts(rows) {
  var H = headerIndex(HAND_HEADER, 'channel'), n = {};
  (rows || []).forEach(function (r) { var c = String(r[H] || '').trim() || '経路なし'; n[c] = (n[c] || 0) + 1; });
  return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || a.localeCompare(b); })
    .map(function (c) { return c + ' ' + n[c]; }).join('、');
}

/**
 * 画面からやることを足す。入力_手で追加に1行、データ_やることに1行足す（作り直しを待たずに、すぐ一覧に出すため）。
 * どちらも CSボード自身のタブ。やることの作り直しと重ならないよう、ロックを取る。
 * @param {Object} input {text, channel, route, company, owner, due, link}
 */
function addTodoFromWeb(input) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (!canAddTodo(me.role)) return { ok: false, message: 'やることを足す権限がありません' };
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var owners = webMembers_().filter(function (m) {
    return canAddTodo(m.role) && m.name && (!m.until || today <= m.until);
  }).map(function (m) { return m.name; });
  var checked = checkHandTodo(input, { channels: handChannels(settings), owners: owners, today: today });
  if (!checked.ok) return { ok: false, message: checked.message };
  var v = checked.value;

  var at = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');
  // 番号：足した時刻（秒まで）と、同じ秒に足しても重ならないための4文字
  var id = Utilities.formatDate(now, tz, 'yyyyMMddHHmmss') + '-' + Math.random().toString(36).slice(2, 6);
  var row = [at, id, v.route, v.channel, v.company, v.text, v.link, v.owner, v.due, me.name || me.email];
  var todo = buildHandTodos([row], {}, {}, {
    followDays: Number(settings['追いかけまでの営業日数'] || 2), holidays: boardHolidays_(settings, tz), today: today
  }).todos[0];
  withLock_(function () {
    appendOneRow(SHEETS.HAND_TODOS, HAND_HEADER, row);
    appendOneRow(SHEETS.TODOS, TODO_HEADER, todoRow(todo).map(String));
  });
  return { ok: true, message: 'やることに足しました', threadId: todo.threadId };
}

/** 手で足したやることの詳細（足した内容・リンク・人が変えた記録）。 */
function handTodoDetail_(threadId, me) {
  var H = function (k) { return headerIndex(HAND_HEADER, k); };
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var id = String(threadId).slice(HAND_TODO_PREFIX.length);
  var src = (rowsWhere_(SHEETS.HAND_TODOS, HAND_HEADER.length, H('id'), id)[0] || {}).values;
  if (!src) return { ok: false, message: 'このやることは見つかりませんでした。画面を読み直してください' };
  var todo = (rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0] || {}).values;
  // 状態は、やることのタブに、作り直したあとに画面で押した分を重ねたもの（一覧と同じ）
  var eff = todo ? todoStateNow_(threadId, todo) : null;
  var at = normalizeDateTime(src[H('at')]), route = src[H('route')] || ROUTE.CS, channel = src[H('channel')], by = src[H('by')];
  var link = /^https?:\/\//.test(String(src[H('link')] || '')) ? src[H('link')] : '';
  var history = rowsWhere_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length, 1, threadId).map(function (h) {
    var x = h.values; return { at: normalizeDateTime(x[0]), field: '状態', value: x[2], by: x[3] };
  }).sort(function (a, b) { return b.at.localeCompare(a.at); });
  return {
    ok: true, hand: true, threadId: threadId,
    subject: todo ? todo[T('subject')] : '［' + channel + '］' + cleanText(src[H('text')]).slice(0, 60),
    route: route, routeReason: by + ' さんが足すときに決めた',
    company: src[H('company')], companyBy: src[H('company')] ? '足すときの入力' : '', agency: '',
    owner: src[H('owner')], ownerBy: src[H('owner')] ? '足すときの入力' : '', fixed: '',
    state: eff ? eff.state : '', stateReason: eff ? eff.reason : '完了にしてから日がたったので、一覧から外れています',
    followOn: eff ? eff.followOn : '', due: normalizeDateCell(src[H('due')]) || '',
    domains: [], gmail: '', chatLink: '', link: link,
    mails: [{ date: at, fromName: by, fromEmail: '', fromKind: channel || '手で追加', subject: '', excerpt: src[H('text')], attachments: '' }],
    history: history.slice(0, 20),
    canOperate: !!eff && canOperate(me.role, route), canFix: false
  };
}
