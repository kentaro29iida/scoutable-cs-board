// 契約期間の読み取り（§19.2）。書き方の型だけを架空の文で確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();

const P = (t, y) => JSON.parse(JSON.stringify(g.findPeriods(t, y)));

test('年つき・2桁の年', () => {
  assert.deepStrictEqual(P('OfferBox（2026/12/1～2027/5/31）'), [{ start: '2026-12-01', end: '2027-05-31' }]);
  assert.deepStrictEqual(P('月額プラン（OfferBox 1.4万円 26/10/8~27/10/2 12ヶ月）'), [{ start: '2026-10-08', end: '2027-10-02' }]);
});

test('終わりの年の省略は、月が戻れば翌年', () => {
  assert.deepStrictEqual(P('3カ月延長 26/9/29~12/27'), [{ start: '2026-09-29', end: '2026-12-27' }]);
  assert.deepStrictEqual(P('26/11/1~2/28'), [{ start: '2026-11-01', end: '2027-02-28' }]);
});

test('始まりの年の省略は、終わりの年から補う', () => {
  assert.deepStrictEqual(P('5/12~27/7/11 14ヶ月'), [{ start: '2026-05-12', end: '2027-07-11' }]);
});

test('どちらにも年がなければ refYear を使い、なければ読まない', () => {
  assert.deepStrictEqual(P('4/24~7/23 3ヶ月', 2026), [{ start: '2026-04-24', end: '2026-07-23' }]);
  assert.deepStrictEqual(P('4/24~7/23 3ヶ月'), []);
});

test('「〜Nヶ月」と終わりのない書き方', () => {
  assert.deepStrictEqual(P('2026/03/09～3ヶ月'), [{ start: '2026-03-09', end: '2026-06-08' }]);
  assert.deepStrictEqual(P('OfferBox 2万円 26/6/1~）※自動更新あり'), [{ start: '2026-06-01', end: '' }]);
  assert.deepStrictEqual(P('10/1～12月'), []); // 「12月」は月数ではない
});

test('丸数字・全角の区切り・複数の期間', () => {
  const ps = P('①26/10/7~26/11/5 1ヶ月、②27/2/1~27/3/2 1ヶ月');
  assert.deepStrictEqual(ps, [{ start: '2026-10-07', end: '2026-11-05' }, { start: '2027-02-01', end: '2027-03-02' }]);
  assert.strictEqual(g.latestEnd(ps), '2027-03-02');
  assert.strictEqual(g.earliestStart(ps), '2026-10-07');
  assert.deepStrictEqual(P('媒体／2026/11/05〜2027/04/03／5ヶ月'), [{ start: '2026-11-05', end: '2027-04-03' }]);
});

test('書き間違い（終わりが始まりより前、ありえない月）は読まない', () => {
  assert.deepStrictEqual(P('26/7/6~26/7/5'), []);
  assert.deepStrictEqual(P('26/19~27/3/18'), []);
});

test('自動更新は最後の記載を採る', () => {
  assert.strictEqual(g.autoRenewOf('※自動更新あり；延長 ※自動更新無し'), false);
  assert.strictEqual(g.autoRenewOf('※自動更新有り'), true);
  assert.strictEqual(g.autoRenewOf('※一括請求'), null);
});

test('日付のセル', () => {
  assert.strictEqual(g.normalizeDateCell('27/3/31'), '2027-03-31');
  assert.strictEqual(g.normalizeDateCell('2027/02/10'), '2027-02-10');
  assert.strictEqual(g.normalizeDateCell('2027-02-10'), '2027-02-10');
  assert.strictEqual(g.normalizeDateCell(''), '');
  assert.strictEqual(g.daysBetween('2026-11-28', '2026-12-28'), 30);
});

test('取り消し線で消した日付のあとに書き直した日付（セルの値ではつながる）は、書き直したほうを採る', () => {
  assert.deepStrictEqual(P('媒体A(2027/3/1 〜 2027/4/292027/5/29、発行日:9/1)'), [{ start: '2027-03-01', end: '2027-05-29' }]);
  // 日が1桁で、次の年の頭の数字とつながる書き方
  assert.deepStrictEqual(P('媒体A(2026/12/9 〜 2027/1/72027/2/6)'), [{ start: '2026-12-09', end: '2027-02-06' }]);
  // 次の期間が間をあけずに続くだけなら、終わりの日を書き換えない
  assert.strictEqual(P('2026/10/1~2026/12/292027/1/5~2027/2/3')[0].end, '2026-12-29');
  // ふつうの書き方は変わらない
  assert.deepStrictEqual(P('2026/10/1~2026/12/29 2027/1/5~2027/2/3'),
    [{ start: '2026-10-01', end: '2026-12-29' }, { start: '2027-01-05', end: '2027-02-03' }]);
});
