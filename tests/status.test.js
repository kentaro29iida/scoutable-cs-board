// やることの状態の自動更新（§20.3）。架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const rules = g.routeRulesFrom([
  ['完了の候補', 'ありがとうございました'], ['完了の候補', '承知しました'], ['完了の候補', '承知いたしました'],
  ['社内待ち', '調査いたします'], ['社内待ち', '確認いたします'],
  ['依頼の言葉', '？'], ['依頼の言葉', '?'], ['依頼の言葉', 'ください'], ['依頼の言葉', 'いただけ'], ['依頼の言葉', 'でしょうか'],
  ['CSの署名', 'カスタマーサクセスチーム'],
]);
const members = [
  { email: 'cs1@ourco.jp', name: '山川花子', role: 'CS' },
  { email: 'sales1@ourco.jp', name: '森田一郎', role: 'セールス' },
];
const ctx = (today) => ({ rules, members, followDays: 2, holidays: ['2026-12-31'], today });
const M = (date, fromEmail, fromKind, excerpt) => ({ date, fromEmail, fromKind, excerpt: excerpt || '' });

test('営業日の計算（土日・休業日を飛ばす）', () => {
  assert.strictEqual(g.addBusinessDays('2026-12-04', 2, []), '2026-12-08'); // 金 → 火
  assert.strictEqual(g.addBusinessDays('2026-12-30', 1, ['2026-12-31']), '2027-01-01');
  assert.strictEqual(g.isBusinessDay('2026-12-05', []), false);
});

test('こちらが返信したら先方待ち。2営業日たったら追いかけ', () => {
  const list = [M('2026-12-03 10:00', 'x@client.example', '外部', '設定方法を教えてください'),
                M('2026-12-04 11:00', 'cs1@ourco.jp', 'CS', '手順をお送りします')];
  const wait = J(g.ruleState(list, ctx('2026-12-07')));
  assert.strictEqual(wait.state, '先方待ち');
  assert.strictEqual(wait.owner, '山川花子');
  assert.strictEqual(wait.followOn, '2026-12-08');
  assert.strictEqual(J(g.ruleState(list, ctx('2026-12-08'))).state, '追いかけ');
});

test('「調査いたします」と返信したら社内待ち', () => {
  const list = [M('2026-12-03 10:00', 'x@client.example', '外部', 'エラーが出ます'),
                M('2026-12-03 11:00', 'cs-team@ourco.jp', 'CS', 'カスタマーサクセスチームの山川です。詳細を調査いたします。')];
  const r = J(g.ruleState(list, ctx('2026-12-10')));
  assert.strictEqual(r.state, '社内待ち');
  assert.strictEqual(r.owner, '山川花子', 'グループのアドレスからでも署名で担当がわかる');
});

test('先方がお礼だけで返したら完了の候補。質問が入っていれば対応中', () => {
  const base = [M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', 'アカウントを発行しました')];
  const thanks = base.concat([M('2026-12-03 12:00', 'x@client.example', '外部', 'ログインできました。ご対応いただきありがとうございました。')]);
  const ask = base.concat([M('2026-12-03 12:00', 'x@client.example', '外部', 'ありがとうございました。もう1名追加できますでしょうか？')]);
  assert.strictEqual(J(g.ruleState(thanks, ctx('2026-12-03'))).state, '完了の候補');
  const r = J(g.ruleState(ask, ctx('2026-12-03')));
  assert.strictEqual(r.state, '対応中');
  assert.strictEqual(r.owner, '山川花子');
  const fresh = [M('2026-12-03 12:00', 'x@client.example', '外部', '解約日をご連絡いただけますでしょうか')];
  assert.strictEqual(J(g.ruleState(fresh, ctx('2026-12-03'))).state, '未着手');
});

test('人が決めた状態は、そのあと新しいメールが来るまで優先する', () => {
  const rule = { state: '完了の候補', owner: '山川花子', since: '2026-12-03 12:00', reason: 'r', followOn: '' };
  assert.strictEqual(g.effectiveState(rule, { state: '対応中', at: '2026-12-03 13:00', by: 'cs1' }, '2026-12-03 12:00').state, '対応中');
  assert.strictEqual(g.effectiveState(rule, { state: '対応中', at: '2026-12-03 11:00', by: 'cs1' }, '2026-12-03 12:00').state, '完了の候補');
});

test('人が先方待ちにしたものも、追いかけの日数が過ぎたら追いかけに戻り、記録に残る', () => {
  const routed = [{ threadId: 'w', route: 'CS', subject: 's', company: 'W社', lastDate: '2026-12-01 10:00' }];
  const msgs = { w: [M('2026-12-01 10:00', 'x@client.example', '外部', 'ご確認ください')] };
  const manual = { w: { state: '先方待ち', at: '2026-12-01 15:00', by: '山川花子' } };
  const before = J(g.buildTodos(routed, msgs, {}, manual, ctx('2026-12-02')));
  assert.strictEqual(before.todos[0].state, '先方待ち');
  assert.ok(before.todos[0].followOn > '2026-12-02');
  const after = J(g.buildTodos(routed, msgs, { w: { state: '先方待ち' } }, manual, ctx(before.todos[0].followOn)));
  assert.strictEqual(after.todos[0].state, '追いかけ');
  assert.deepStrictEqual(after.changes.map((c) => [c.before, c.after]), [['先方待ち', '追いかけ']]);
});

test('担当を人が直したら、返信した人より直した担当を使う', () => {
  const routed = [{ threadId: 'o', route: 'CS', subject: 's', company: 'O社', owner: '海野太郎', fixed: '担当（山川花子）', lastDate: '2026-12-03 11:00' }];
  const msgs = { o: [M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', '返信です')] };
  assert.strictEqual(J(g.buildTodos(routed, msgs, {}, {}, ctx('2026-12-03'))).todos[0].owner, '海野太郎');
});

test('一覧と変更の記録：申込受付・対応不要はやることにしない。人が決めたものは記録しない', () => {
  const routed = [
    { threadId: 'a', route: 'CS', subject: 's', company: 'A社', lastDate: '2026-12-04 11:00' },
    { threadId: 'b', route: '申込受付', subject: 's', company: 'B社', lastDate: '2026-12-04 11:00' },
    { threadId: 'c', route: 'セールス', subject: 's', company: 'C社', lastDate: '2026-12-03 12:00' },
  ];
  const msgs = {
    a: [M('2026-12-04 11:00', 'cs1@ourco.jp', 'CS', '返信です')],
    c: [M('2026-12-03 12:00', 'x@client.example', '外部', '承知しました')],
  };
  const prev = { a: { state: '先方待ち' }, c: { state: '先方待ち' } };
  const res = J(g.buildTodos(routed, msgs, prev, { c: { state: '先方待ち', at: '2026-12-07 13:00', by: 'cs1' } }, ctx('2026-12-08')));
  assert.deepStrictEqual(res.todos.map((t) => t.threadId).sort(), ['a', 'c']);
  assert.deepStrictEqual(res.changes.map((c) => [c.threadId, c.before, c.after]), [['a', '先方待ち', '追いかけ']]);
  assert.strictEqual(res.todos[0].state, '追いかけ', '追いかけが一番上');
});

test('社内の人から CS への連絡（不達の知らせなど）は未着手', () => {
  const list = [M('2026-12-03 10:00', 'admin@ourco.jp', '社内', '宛先不明で届きませんでした。確認をお願いします')];
  const r = J(g.ruleState(list, ctx('2026-12-10')));
  assert.strictEqual(r.state, '未着手');
  assert.match(r.reason, /社内から連絡/);
});

test('時間帯の判定：始まりは含み、終わりは含まない。日をまたぐ時間帯も読める', () => {
  assert.strictEqual(g.inTimeWindow('09:00', '09:00-20:00'), true);
  assert.strictEqual(g.inTimeWindow('19:59', '9:00〜20:00'), true);
  assert.strictEqual(g.inTimeWindow('20:00', '09:00-20:00'), false);
  assert.strictEqual(g.inTimeWindow('08:59', '09:00-20:00'), false);
  assert.strictEqual(g.inTimeWindow('23:30', '22:00-06:00'), true);
  assert.strictEqual(g.inTimeWindow('12:00', 'いつでも'), false);
});
