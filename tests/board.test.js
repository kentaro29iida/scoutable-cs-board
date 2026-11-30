// 対応一覧の並びと権限（§20.2・§7.2・§24.2）。架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));
const rules = g.routeRulesFrom([['緊急度S', 'エラー'], ['緊急度S', '解約']]);
const T = (o) => Object.assign({ route: 'CS', owner: '', company: '架空商事', subject: '件名', followOn: '', reason: '先方から連絡', excerpt: '' }, o);

test('緊急度・期限・すること、期限切れ／今日／明日以降、帯', () => {
  const todos = [
    T({ threadId: 'a', state: '未着手', since: '2026-12-01 10:00', excerpt: 'お問い合わせです' }),
    T({ threadId: 'b', state: '未着手', since: '2026-12-02 09:00', excerpt: '送信でエラーが出ます' }),
    T({ threadId: 'c', state: '追いかけ', since: '2026-11-27 10:00', followOn: '2026-12-01' }),
    T({ threadId: 'd', state: '完了の候補', since: '2026-12-02 11:00' }),
    T({ threadId: 'e', state: '先方待ち', since: '2026-12-02 12:00', followOn: '2026-12-04' }),
    T({ threadId: 'f', state: '未着手', since: '2026-12-02 08:00', reason: '社内から連絡（2026-12-02 08:00）' }),
    T({ threadId: 'g', state: '完了', since: '2026-12-02 08:00' }),
  ];
  const b = J(g.buildBoardList(todos, '2026-12-02', rules));
  assert.deepStrictEqual(b.groups[0].items.map((t) => [t.threadId, t.urgency]), [['a', 'A'], ['c', 'B']]);
  assert.deepStrictEqual(b.groups[1].items.map((t) => [t.threadId, t.urgency]), [['b', 'S'], ['f', 'B'], ['d', 'C']]);
  assert.match(b.groups[1].items[0].todo, /エラー/);
  assert.deepStrictEqual(b.waiting.map((t) => t.threadId), ['e']);
  assert.deepStrictEqual(b.counts, { overdue: 2, today: 3, later: 0, waiting: 1 });
});

test('操作できる人：CS・管理者はすべて、セールスはセールスの行だけ、見るだけは操作なし', () => {
  assert.strictEqual(g.canOperate('CS', 'セールス'), true);
  assert.strictEqual(g.canOperate('管理者', '要確認'), true);
  assert.strictEqual(g.canOperate('セールス', 'セールス'), true);
  assert.strictEqual(g.canOperate('セールス', 'CS'), false);
  assert.strictEqual(g.canOperate('見るだけ', 'CS'), false);
});

test('画面の HTML が貼り付け用と同じ変数で読める', () => {
  assert.match(g.WEB_INDEX_HTML_, /今日のやること/);
});

test('要確認：すること・確認済みのキー（中身が変われば別のキー）・いちばん新しい対応', () => {
  assert.match(g.reviewTodo('決定報告と受注シート', '記入漏れの候補（決定報告にあり、受注シートにない）'), /受注シートに書く/);
  assert.match(g.reviewTodo('決定報告と受注シート', '食い違い（終了日）'), /どちらが正しいか/);
  assert.match(g.reviewTodo('メールの振り分け', ''), /CS かセールスか/);
  const a = { messageId: 'spaces/x/messages/1', orderRow: '120', company: '架空商事', result: '食い違い（終了日）', notes: '終了日：決定報告 2027-01-31／受注シート 2027-01-30' };
  const k = g.decisionReviewKey(a);
  assert.strictEqual(k, g.decisionReviewKey(Object.assign({}, a, { result: '食い違い（開始日）' })));
  assert.notStrictEqual(k, g.decisionReviewKey(Object.assign({}, a, { notes: '終了日：決定報告 2027-02-28／受注シート 2027-01-30' })));
  const done = J(g.resolvedReviewKeys([
    ['2026-12-01 10:00:00', '決定報告と受注シート', k, '確認済み', '山川花子', ''],
    ['2026-12-01 09:00:00', '決定報告と受注シート', 'other', '確認済み', '山川花子', ''],
    ['2026-12-01 11:00:00', '決定報告と受注シート', 'other', '戻す', '海野太郎', ''],
  ]));
  assert.deepStrictEqual(Object.keys(done), [k]);
  assert.strictEqual(done[k].by, '山川花子');
});
