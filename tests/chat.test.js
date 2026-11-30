// Google Chat の依頼（手順11）。架空の人・架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const rules = g.routeRulesFrom([
  ['チャットの依頼の言葉', 'お願いします'], ['チャットの依頼の言葉', 'ください'], ['チャットの依頼の言葉', '？'],
  ['チャットの依頼にしない言葉', 'よろしくお願いします'],
  ['チャットの完了の言葉', '対応しました'], ['チャットの完了の言葉', '完了しました'],
  ['チャットの完了のリアクション', '✅'],
]);
const members = [
  { name: '山川花子', role: 'CS' }, { name: '海野太郎', role: 'CS', until: '2026-12-31' }, { name: '森田一郎', role: 'セールス' },
];
const ctx = { members, today: '2026-12-01', rules, companies: g.buildCompanyDictionary(['株式会社ミナト商事'], {}) };
let n = 0;
const M = (o) => Object.assign({ room: 'CS依頼', route: 'CS', messageId: 'm' + (++n), threadId: 't1', senderId: '', mentions: '', reactions: '' }, o);
const run = (msgs, c = ctx) => J(g.buildChatRequests(msgs, c));

test('依頼の言葉かメンションで依頼。CS が返信したら対応中、完了の言葉で完了', () => {
  const req = M({ created: '2026-12-01 10:00', sender: '森田 一郎', senderId: 'users/3', text: 'ミナト商事様のアカウント追加をお願いします' });
  let r = run([req]);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].threadId, 'chat:t1');
  assert.strictEqual(r[0].state, '未着手');
  assert.strictEqual(r[0].company, '株式会社ミナト商事');
  assert.match(r[0].subject, /^［CS依頼］ミナト商事様/);
  const reply = M({ created: '2026-12-01 10:10', sender: '山川 花子', senderId: 'users/1', text: '確認します' });
  r = run([req, reply]);
  assert.strictEqual(r[0].state, '対応中');
  assert.strictEqual(r[0].owner, '山川花子');
  const done = M({ created: '2026-12-01 11:00', sender: '山川 花子', senderId: 'users/1', text: 'アカウントを追加し、対応しました' });
  r = run([req, reply, done]);
  assert.strictEqual(r[0].state, '完了');
  assert.match(r[0].reason, /対応しました/);
});

test('完了のリアクションで完了。決まり文句や決定報告は依頼にしない。メンションされた CS が担当', () => {
  const a = M({ threadId: 'ta', created: '2026-12-01 10:00', sender: '森田 一郎', text: '@海野 太郎 ログインの件、見てもらえますか？', mentions: 'users/2' });
  const r1 = run([a]);
  assert.strictEqual(r1[0].owner, '海野太郎');
  assert.strictEqual(r1[0].ownerBy, 'チャットでメンションされた人');
  assert.strictEqual(run([Object.assign({}, a, { reactions: '✅×1' })])[0].state, '完了');
  // 決まり文句だけ・決定報告の投稿は依頼にしない
  assert.strictEqual(run([M({ threadId: 'tb', created: '2026-12-01 10:00', sender: '森田 一郎', text: '本日もよろしくお願いします' })]).length, 0);
  assert.strictEqual(run([M({ threadId: 'tc', created: '2026-12-01 10:00', sender: '森田 一郎', text: '【本契約受注】ミナト商事様 お願いします' })]).length, 0);
});

test('担当の終了日を過ぎた CS には振らず、順番に割り振る。人が決めた状態は新しい投稿まで優先', () => {
  const a = M({ threadId: 'td', created: '2027-01-05 10:00', sender: '森田 一郎', text: '@海野 太郎 確認をお願いします' });
  const r = run([a], Object.assign({}, ctx, { today: '2027-01-05' }));
  assert.strictEqual(r[0].owner, '山川花子');
  assert.strictEqual(r[0].ownerBy, '順番に割り振り');
  const todos = J(g.buildChatTodos(r, { 'chat:td': { state: '未着手' } }, { 'chat:td': { state: '完了', at: '2027-01-05 11:00', by: '山川花子' } }));
  assert.strictEqual(todos.todos[0].state, '完了');
  assert.strictEqual(todos.changes.length, 0);
});
