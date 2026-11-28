// ヨミの段階（§20.4）と日程の読み取り。架空の会社・架空のメモで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();

const J = (x) => JSON.parse(JSON.stringify(x));
const S = (t, ref) => J(g.extractSchedule(t, ref));

test('日程：TR の期間・オンボ・前回連絡', () => {
  assert.deepStrictEqual(S('オンボ9/15　TR9/19～9/25　前回連絡11/27', '2026-11-27'),
    { trialStart: '2026-09-19', trialEnd: '2026-09-25', onbo: '2026-09-15', lastContact: '2026-11-27' });
  assert.deepStrictEqual(S('再オンボ9/8　トライアル・09月17日（木）～10月16日（金）', '2026-11-27'),
    { trialStart: '2026-09-17', trialEnd: '2026-10-16', onbo: '2026-09-08', lastContact: '' });
  assert.deepStrictEqual(S('TR12/2から12/8', '2026-11-27').trialEnd, '2026-12-08');
});

test('日程：年またぎと、先の日付', () => {
  assert.deepStrictEqual(S('1/7オンボ、1/8利用開始', '2026-11-27'),
    { trialStart: '2027-01-08', trialEnd: '', onbo: '2027-01-07', lastContact: '' });
  assert.deepStrictEqual(S('12/28~1/3', '2026-12-20').trialEnd, '2027-01-03');
  // 90日より先の候補は選びにくい（メモは過去のことが多い）
  assert.strictEqual(S('3/16~3/22', '2026-11-27').trialStart, '2026-03-16');
});

test('日程：始まりだけ・終わりだけ', () => {
  assert.strictEqual(S('開始希望日：2026/11/05　担当者メモ', '2026-10-30').trialStart, '2026-11-05');
  assert.strictEqual(S('12/4（金）　～媒体にて利用希望', '2026-11-24').trialStart, '2026-12-04');
  assert.strictEqual(S('確認中、11/4トライアル終了', '2026-11-27').trialEnd, '2026-11-04');
});

function row(header, obj) {
  return header.map((h) => {
    const k = h.match(/\(([^)]+)\)/)[1];
    return k in obj ? obj[k] : '';
  });
}
const O = (o) => row(g.ORDER_HEADER, o);
const D = (o) => row(g.ZOHO_DEAL_HEADER, o);
const today = '2026-11-28';
const opt = {
  trialDays: 7, stuckDays: 7, zohoOnlyDays: 90,
  lostStages: ['失注', '競合選択による失注'], trialStages: ['トライアル受注', '口頭受注'],
  decidingStages: ['口頭受注', '正式受注'], agentWords: ['forエージェント', 'for AG'],
};
const run = (orders, deals) => {
  const res = g.buildYomi(orders, deals, today, opt, (v) => g.normalizeDateCell(v));
  const by = {};
  for (const r of res.rows) by[r[0]] = Object.fromEntries(g.YOMI_HEADER.map((h, i) => [h.match(/\(([^)]+)\)/)[1], r[i]]));
  return { by, moved: res.moved, lost: res.lost };
};
const trial = (key, date, extra) => O(Object.assign({ company_key: key, company: key + '社', kind: 'トライアル', order_date: date, row: 10 }, extra || {}));

test('段階：日程なし→申込受付、開始予定→オンボ調整中、オンボ日→オンボ実施中', () => {
  const { by } = run(
    [trial('a', '2026/11/26'), trial('b', '2026/11/20', { trial_info: '12/4～利用開始希望' }), trial('c', '2026/11/19')],
    [D({ company_key: 'c', stage: 'トライアル受注', updated: '2026-11-27', onbo: '2027-01-07', trial_start: '2027-01-08' })]
  );
  assert.strictEqual(by.a.stage, '申込受付');
  assert.strictEqual(by.a.stuck, '');
  assert.strictEqual(by.b.stage, 'オンボ調整中');
  assert.strictEqual(by.c.stage, 'オンボ実施中');
  assert.strictEqual(by.c.stuck, '', '先に予定があれば止まっていない');
});

test('段階：期間中→稼働中、終了後→本契約判断中、口頭受注→本契約判断中', () => {
  const { by } = run(
    [trial('d', '2026/11/17'), trial('e', '2026/10/09'), trial('f', '2026/11/04')],
    [D({ company_key: 'd', stage: 'トライアル受注', updated: '2026-11-27', trial_start: '2026-11-24', trial_end: '2026-11-30' }),
     D({ company_key: 'e', stage: 'トライアル受注', updated: '2026-11-27', trial_end: '2026-10-26' }),
     D({ company_key: 'f', stage: '口頭受注', updated: '2026-11-25', trial_start: '2026-11-18', trial_end: '2026-11-24' })]
  );
  assert.strictEqual(by.d.stage, '稼働中（トライアル）');
  assert.strictEqual(by.e.stage, '本契約判断中');
  assert.strictEqual(by.e.stuck, '止まっている');
  assert.strictEqual(by.f.stage, '本契約判断中');
  assert.match(by.f.reason, /口頭受注/);
});

test('外すもの：本契約に移った・Zoho で失注', () => {
  const res = run(
    [trial('g', '2026/11/02'), O({ company_key: 'g', company: 'g社', kind: '本契約', order_date: '2026/11/20' }), trial('h', '2026/11/02')],
    [D({ company_key: 'h', stage: '失注', updated: '2026-11-20' })]
  );
  assert.deepStrictEqual(Object.keys(res.by), []);
  assert.strictEqual(res.moved, 1);
  assert.strictEqual(res.lost, 1);
});

test('Zoho だけのトライアル：直近の日付があるものだけ、for エージェントは外す', () => {
  const { by } = run([], [
    D({ company_key: 'i', company: 'i社', stage: '口頭受注', updated: '2026-11-27', trial_start: '2026-09-19', trial_end: '2026-09-25' }),
    D({ company_key: 'j', company: 'j社', stage: 'トライアル受注', updated: '2026-11-27', trial_end: '2026-05-21' }),
    D({ company_key: 'k', company: 'k社', stage: 'トライアル受注', updated: '2026-11-27' }),
    D({ company_key: 'l', company: 'l社', stage: 'トライアル受注', updated: '2026-11-27', trial_start: '2026-12-02', deal_name: 'forエージェント、媒体' }),
  ]);
  assert.deepStrictEqual(Object.keys(by), ['i']);
  assert.match(by.i.reason, /Zoho 商談のみ/);
});
