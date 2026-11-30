// 受注シート（orders）への反映漏れ。架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const ctx = { cancelWords: ['【休止・解約申請】'], applyWords: ['【新規申込】', '【利用申込書送付】'], applyDays: 2, today: '2026-12-04', holidays: [] };

test('停止日を本文から読む（日がない書き方・複数の媒体も）', () => {
  assert.deepStrictEqual(J(g.stopDatesInText('最短でのサーバー停止日は2026年12月31日となります')), ['2026-12-31']);
  assert.deepStrictEqual(J(g.stopDatesInText('<サーバー停止日> 媒体Aサーバー:2026年12月31 媒体Bサーバー:2027年1月18日 以上')), ['2026-12-31', '2027-01-18']);
  assert.deepStrictEqual(J(g.stopDatesInText('ご利用期間は2027年1月まで')), []);
});

test('解約：停止日より後の終了予定日が残っていれば出す。直っていれば出さない。停止日がまだなら出さない', () => {
  const threads = [
    { threadId: 'app', subject: '【休止・解約申請】株式会社ミナト商事', company: '株式会社ミナト商事', firstDate: '2026-11-30 14:00' },
    { threadId: 'reply', subject: '解約のお願い', company: '株式会社ミナト商事', firstDate: '2026-11-30 15:00' },
    { threadId: 'app2', subject: '【休止・解約申請】架空工業株式会社', company: '架空工業株式会社', firstDate: '2026-11-30 14:00' },
  ];
  const csMails = [{ threadId: 'reply', date: '2026-11-30 16:00', excerpt: 'サーバー停止日は2026年12月31日となります' }];
  const orders = [{ row: 10, key: 'ミナト商事', end: '2027-03-31', date: '2026-04-01' }, { row: 5, key: 'ミナト商事', end: '2026-09-30', date: '2025-10-01' }];
  const res = J(g.checkOrdersReflection({ threads, csMails, orders }, ctx));
  assert.strictEqual(res.length, 1);
  assert.strictEqual(res[0].type, '解約が受注シートに反映されていない');
  assert.match(res[0].detail, /停止日 2026-12-31／受注シートの稼働終了予定日 2027-03-31（10行目）/);
  const fixed = J(g.checkOrdersReflection({ threads, csMails, orders: [{ row: 10, key: 'ミナト商事', end: '2026-12-31' }] }, ctx));
  assert.strictEqual(fixed.length, 0);
});

test('申込：決まった営業日数たっても orders に行がなければ出す。行があれば・まだ日がたっていなければ出さない', () => {
  const t = { threadId: 'a1', subject: '【新規申込】架空工業株式会社様', company: '架空工業株式会社', firstDate: '2026-12-01 10:00' };
  assert.strictEqual(J(g.checkOrdersReflection({ threads: [t], csMails: [], orders: [] }, ctx))[0].type, '申込が受注シートにない');
  assert.strictEqual(g.checkOrdersReflection({ threads: [t], csMails: [], orders: [{ row: 3, key: '架空工業', date: '2026-12-01' }] }, ctx).length, 0);
  assert.strictEqual(g.checkOrdersReflection({ threads: [t], csMails: [], orders: [] }, Object.assign({}, ctx, { today: '2026-12-02' })).length, 0);
});

test('解約：受注シートにない会社は、請求シートの状態も出す', () => {
  const threads = [
    { threadId: 'app', subject: '【休止・解約申請】架空工業株式会社', company: '架空工業株式会社', firstDate: '2026-11-30 14:00' },
    { threadId: 'r', subject: '解約', company: '架空工業株式会社', firstDate: '2026-11-30 15:00' },
  ];
  const csMails = [{ threadId: 'r', date: '2026-11-30 16:00', excerpt: 'サーバー停止日は2026年12月31日となります' }];
  const one = (contracts) => J(g.checkOrdersReflection({ threads, csMails, orders: [], contracts }, ctx))[0].detail;
  assert.match(one({ '架空工業': { billingIds: 'B-001', billingEnd: '2027-02-28' } }), /請求シート B-001 の満了日 2027-02-28（停止日より後）/);
  assert.match(one({ '架空工業': { billingIds: 'B-001', billingEnd: '' } }), /請求シート B-001 に満了日の記載なし/);
  assert.match(one({}), /請求シートにもない/);
});
