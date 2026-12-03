// やることを手で足す（Slack・LINE WORKS・電話など、メールにも Google Chat にも残らない依頼）。
// 架空の会社・架空のメンバーだけで確かめる。画面のサーバー側は Apps Script のまね（gasmock）の上で動かす。
const test = require('node:test');
const assert = require('node:assert');
const load = require('./load');
const gasMock = require('./gasmock');

const J = (x) => JSON.parse(JSON.stringify(x));
const g0 = load();
const ctx0 = { channels: ['Slack', 'LINE WORKS', '電話'], owners: ['山川花子', '森田一郎'], today: '2026-12-03' };
const ok = { text: 'アカウントを1つ足してほしい', channel: 'Slack', route: 'CS' };

test('入力の確かめ：要点・経路・行き先は必須。期限は決めなければその日', () => {
  const r = J(g0.checkHandTodo(ok, ctx0));
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.value, { text: 'アカウントを1つ足してほしい', channel: 'Slack', route: 'CS', company: '', owner: '',
    due: '2026-12-03', link: '' });
  const bad = (o) => g0.checkHandTodo(Object.assign({}, ok, o), ctx0);
  assert.match(bad({ text: '  ' }).message, /頼まれたこと/);
  assert.match(bad({ text: 'あ'.repeat(1001) }).message, /長すぎます/);
  assert.match(bad({ channel: '' }).message, /どこで受けたか/);
  assert.match(bad({ channel: 'メール' }).message, /どこで受けたか/); // 設定にない経路
  assert.match(bad({ route: '対応不要' }).message, /行き先/);
  assert.match(bad({ owner: '知らない人' }).message, /設定_メンバーにいない/);
  assert.match(bad({ due: '12/5' }).message, /期限/);
  assert.match(bad({ due: '2026-12-02' }).message, /今日より前/);
  assert.strictEqual(bad({ due: '2026-12-08', owner: '森田一郎', company: ' ミナト株式会社 ' }).value.company, 'ミナト株式会社');
});

test('入力の確かめ：リンクは http(s) だけ。空なら要点に貼った URL を拾う。パスワードは伏せる', () => {
  const v = (o) => g0.checkHandTodo(Object.assign({}, ok, o), ctx0);
  assert.match(v({ link: 'javascript:alert(1)' }).message, /https:\/\//);
  assert.match(v({ link: 'https://example.com/a b' }).message, /https:\/\//);
  assert.strictEqual(v({ link: 'https://example.com/t/1' }).value.link, 'https://example.com/t/1');
  assert.strictEqual(v({ text: '山田さんから。https://chat.example.com/archives/C1/p2 を見て対応' }).value.link, 'https://chat.example.com/archives/C1/p2');
  assert.strictEqual(v({ text: '（https://example.com/x）の件' }).value.link, 'https://example.com/x');
  assert.strictEqual(v({ text: 'ログインできないとのこと パスワード: abc12345' }).value.text, 'ログインできないとのこと パスワード:（伏せました）');
});

const H = (o) => g0.HAND_HEADER.map((h) => { const k = /\(([^)]+)\)/.exec(h)[1]; return k in o ? o[k] : ''; });
const base = { at: '2026-12-01 10:00', id: 'h1', route: 'CS', channel: '電話', company: 'ミナト株式会社',
  text: '請求書の宛名を変えたい\n担当は経理の方', link: '', owner: '山川花子', due: '2026-12-04', by: '山川花子' };
const bctx = { followDays: 2, holidays: [], today: '2026-12-03', keepDays: 90 };

test('やることにする：足した直後は未着手。期限・担当・会社はそのまま、件名は経路と1行目', () => {
  const r = J(g0.buildHandTodos([H(base)], {}, {}, bctx));
  assert.deepStrictEqual(r.todos, [{
    threadId: 'hand:h1', route: 'CS', state: '未着手', owner: '山川花子', company: 'ミナト株式会社',
    subject: '［電話］請求書の宛名を変えたい', since: '2026-12-01 10:00', followOn: '',
    reason: '山川花子 が手で追加（電話。2026-12-01 10:00）', lastDate: '2026-12-01 10:00',
    excerpt: '請求書の宛名を変えたい 担当は経理の方', manual: false, due: '2026-12-04' }]);
  // 初めて出たもの（前回の状態なし）は、変化として返す（記録には、前の状態があるものだけを残す）
  assert.deepStrictEqual(r.changes.map((c) => [c.before, c.after]), [['', '未着手']]);
  assert.deepStrictEqual(J(g0.buildHandTodos([H(base)], { 'hand:h1': { state: '未着手' } }, {}, bctx)).changes, []);
  // 番号のない行は読まない
  assert.deepStrictEqual(J(g0.buildHandTodos([H(Object.assign({}, base, { id: '' }))], {}, {}, bctx)).todos, []);
});

test('やることにする：人が決めた状態を当てる。先方待ちは、ほかと同じ営業日数で追いかけに戻る', () => {
  const run = (manual, today) => J(g0.buildHandTodos([H(base)], { 'hand:h1': { state: '先方待ち' } },
    { 'hand:h1': manual }, Object.assign({}, bctx, { today: today || bctx.today }))).todos[0];
  const done = run({ state: '完了', at: '2026-12-02 15:00', by: '山川花子' });
  assert.strictEqual(done.state, '完了');
  assert.strictEqual(done.manual, true);
  // 12/1（火）に先方待ち → 2営業日後の 12/3（木）に追いかけ
  const wait = run({ state: '先方待ち', at: '2026-12-01 11:00', by: '山川花子' }, '2026-12-02');
  assert.strictEqual(wait.state, '先方待ち');
  assert.strictEqual(wait.followOn, '2026-12-03');
  const follow = run({ state: '先方待ち', at: '2026-12-01 11:00', by: '山川花子' }, '2026-12-03');
  assert.strictEqual(follow.state, '追いかけ');
  assert.strictEqual(follow.manual, false);
  // 追いかけに戻ったことは、自動の変更として返す
  const ch = J(g0.buildHandTodos([H(base)], { 'hand:h1': { state: '先方待ち' } },
    { 'hand:h1': { state: '先方待ち', at: '2026-12-01 11:00', by: '山川花子' } }, bctx)).changes;
  assert.deepStrictEqual(ch.map((c) => [c.before, c.after]), [['先方待ち', '追いかけ']]);
});

test('やることにする：完了にしてから長くたったものは出さない（入力のタブには残る）', () => {
  const run = (at, keepDays) => g0.buildHandTodos([H(base)], {}, { 'hand:h1': { state: '完了', at: at, by: '山川花子' } },
    Object.assign({}, bctx, { today: '2027-04-01', keepDays: keepDays })).todos.length;
  assert.strictEqual(run('2026-12-02 15:00', 90), 0);
  assert.strictEqual(run('2027-03-01 15:00', 90), 1);
  assert.strictEqual(run('2026-12-02 15:00', 0), 1); // 日数の設定がなければ、外さない
});

test('経路ごとの件数：多い順', () => {
  const rows = ['電話', 'Slack', '電話', ''].map((c, i) => H(Object.assign({}, base, { id: 'h' + i, channel: c })));
  assert.strictEqual(g0.handChannelCounts(rows), '電話 2、Slack 1、経路なし 1');
  assert.strictEqual(g0.handChannelCounts([]), '');
});

test('一覧の表示：期限は足すときに決めた日。することは「〇〇で受けた依頼を済ませて完了を押すまで」', () => {
  const t = g0.buildHandTodos([H(base)], {}, {}, bctx).todos[0];
  const d = g0.decorateTodo(t, {});
  assert.strictEqual(d.due, '2026-12-04');
  assert.strictEqual(d.urgency, 'A');
  assert.strictEqual(d.todo, '電話で受けた依頼を済ませて「完了」を押すまで');
  assert.match(d.need, /^山川花子 さんが手で足しました（12\/1 10:00）。自動では完了にならない/);
  // 期限で 期限切れ／今日／明日以降 に分かれる
  const groups = (today) => g0.buildBoardList([t], today, {}).groups.map((x) => x.items.length);
  assert.deepStrictEqual(J(groups('2026-12-03')), [0, 0, 1]);
  assert.deepStrictEqual(J(groups('2026-12-04')), [0, 1, 0]);
  assert.deepStrictEqual(J(groups('2026-12-05')), [1, 0, 0]);
  // メールのやることは、これまでどおり受けた日が期限
  assert.strictEqual(g0.decorateTodo({ threadId: 't1', state: '未着手', since: '2026-12-01 09:00', reason: '先方から連絡', subject: '', excerpt: '' }, {}).due, '2026-12-01');
});

// ---- 画面から足す ----

function ymd(offsetDays) {
  return new Date(Date.now() + 9 * 3600 * 1000 + (offsetDays || 0) * 86400000).toISOString().slice(0, 10);
}

function setup(email, channels) {
  const g = load();
  const tabs = {
    設定_全般: [['項目 (key)', '値 (value)', '説明 (note)'], ['タイムゾーン', 'Asia/Tokyo'], ['追いかけまでの営業日数', '2'],
      ['手で追加の経路', channels == null ? 'Slack、LINE WORKS、電話' : channels]],
    設定_メンバー: [['メール', '名前', '立場', '有効', '終了日'],
      ['cs1@ourco.example', '山川花子', 'CS', true, ''], ['sales1@ourco.example', '森田一郎', 'セールス', true, ''],
      ['view1@ourco.example', '川辺二郎', '見るだけ', true, '']],
    設定_振り分け: [['種類', '言葉'], ['完了の候補', 'ありがとうございました']],
    データ_やること: [g.TODO_HEADER],
    入力_状態: [g.MANUAL_HEADER],
    データ_振り分け: [g.ROUTE_HEADER],
    データ_契約: [g.CONTRACT_HEADER],
    設定_代理店: [['管理番号', '名前', '別名', 'メールのドメイン']],
    データ_メール: [g.MAIL_HEADER],
  };
  const mock = gasMock(tabs, email || 'cs1@ourco.example');
  Object.assign(g, mock.globals);
  return { g, mock };
}

const allItems = (d) => [].concat.apply([], d.board.groups.map((x) => x.items));

test('画面から足す：入力のタブとやることのタブに1行ずつ足し、すぐ一覧に出る', () => {
  const { g, mock } = setup();
  const d0 = J(g.getBoardData(''));
  assert.strictEqual(d0.canAdd, true);
  assert.deepStrictEqual(d0.addChannels, ['Slack', 'LINE WORKS', '電話']);

  const r = g.addTodoFromWeb({ text: 'アカウントを1つ足してほしい\nhttps://chat.example.com/p/1', channel: 'Slack', route: 'CS',
    company: 'ミナト株式会社', owner: '山川花子', due: ymd(2), link: '' });
  assert.strictEqual(r.ok, true);
  assert.match(r.threadId, /^hand:\d{14}-[a-z0-9]+$/);
  const hand = mock.sheets['入力_手で追加'].data;
  assert.deepStrictEqual(J(hand[0]), J(g.HAND_HEADER));
  assert.strictEqual(hand.length, 2);
  assert.strictEqual(hand[1][g.HAND_HEADER.indexOf('だれ (by)')], '山川花子');
  assert.strictEqual(hand[1][g.HAND_HEADER.indexOf('リンク (link)')], 'https://chat.example.com/p/1');
  assert.strictEqual(mock.sheets['データ_やること'].data.length, 2);

  const d1 = J(g.getBoardData(''));
  const item = allItems(d1).filter((t) => t.threadId === r.threadId)[0];
  assert.strictEqual(item.state, '未着手');
  assert.strictEqual(item.due, ymd(2));
  assert.strictEqual(item.owner, '山川花子');
  assert.strictEqual(item.subject, '［Slack］アカウントを1つ足してほしい');
  assert.deepStrictEqual(d1.board.groups.map((x) => x.items.length), [0, 0, 1]); // 期限が明後日なので「明日以降」

  // やることを作り直しても、同じものが1件だけ残る（入力のタブから作り直す）
  g.buildTodoTab();
  assert.strictEqual(mock.sheets['データ_やること'].data.length, 2);
  assert.strictEqual(allItems(J(g.getBoardData(''))).filter((t) => t.threadId === r.threadId).length, 1);
});

test('画面から足す：足したものは、ほかのやることと同じに「完了」にでき、詳細も開ける', () => {
  const { g } = setup();
  const r = g.addTodoFromWeb({ text: '折り返しの電話がほしい', channel: '電話', route: 'CS', owner: '' });
  const d = J(g.getTodoDetail(r.threadId));
  assert.strictEqual(d.ok, true);
  assert.strictEqual(d.hand, true);
  assert.strictEqual(d.state, '未着手');
  assert.strictEqual(d.canOperate, true);
  assert.strictEqual(d.canFix, false);
  assert.strictEqual(d.mails[0].excerpt, '折り返しの電話がほしい');
  assert.strictEqual(d.mails[0].fromKind, '電話');
  assert.strictEqual(d.due, ymd(0));

  const done = g.setTodoStateFromWeb(r.threadId, '完了', '未着手');
  assert.strictEqual(done.ok, true);
  const b = J(g.getBoardData(''));
  assert.strictEqual(allItems(b).length, 0);
  assert.strictEqual(J(g.getTodoDetail(r.threadId)).state, '完了');
  // 作り直しても完了のまま
  g.buildTodoTab();
  assert.strictEqual(allItems(J(g.getBoardData(''))).length, 0);
  assert.match(J(g.getTodoDetail(r.threadId)).history[0].value, /完了/);
});

test('画面から足す：見るだけの人は足せない。セールスは足せて、セールスあての自分のものを完了にできる', () => {
  const viewer = setup('view1@ourco.example');
  assert.strictEqual(J(viewer.g.getBoardData('')).canAdd, false);
  const no = viewer.g.addTodoFromWeb({ text: 'x', channel: '電話', route: 'CS' });
  assert.strictEqual(no.ok, false);
  assert.strictEqual(viewer.mock.sheets['入力_手で追加'], undefined);

  const sales = setup('sales1@ourco.example');
  const r = sales.g.addTodoFromWeb({ text: '見積の再送を頼まれた', channel: 'LINE WORKS', route: 'セールス', owner: '森田一郎' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(sales.g.setTodoStateFromWeb(r.threadId, '完了', '未着手').ok, true);
  // CS あてに足したものは、セールスの人は完了にできない（CS が片づける）
  const r2 = sales.g.addTodoFromWeb({ text: 'CS に確認をお願いしたい', channel: 'LINE WORKS', route: 'CS' });
  assert.strictEqual(sales.g.setTodoStateFromWeb(r2.threadId, '完了', '未着手').ok, false);
});

test('画面から足す：入力がおかしければ足さない。設定に経路がなければ、足すボタンを出さない', () => {
  const { g, mock } = setup();
  const r = g.addTodoFromWeb({ text: '', channel: 'Slack', route: 'CS' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(mock.sheets['入力_手で追加'], undefined);
  assert.strictEqual(mock.sheets['データ_やること'].data.length, 1);

  const none = setup('cs1@ourco.example', '');
  assert.strictEqual(J(none.g.getBoardData('')).canAdd, false);
  assert.strictEqual(none.g.addTodoFromWeb({ text: 'x', channel: 'Slack', route: 'CS' }).ok, false);
});

test('やることの更新の結果に、手で足した件数（経路ごと）が出る', () => {
  const { g } = setup();
  g.addTodoFromWeb({ text: 'a', channel: '電話', route: 'CS' });
  g.addTodoFromWeb({ text: 'b', channel: '電話', route: 'CS' });
  g.addTodoFromWeb({ text: 'c', channel: 'Slack', route: 'CS' });
  assert.match(g.buildTodoTab(), /手で足したのは、これまでに 3件（電話 2、Slack 1）/);
});
