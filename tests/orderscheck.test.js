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

test('チャットの変更：変更後の期間が受注シート（なければ請求シート）に反映されていなければ出す', () => {
  const companies = g.buildCompanyDictionary(['株式会社ミナト商事'], {});
  const c = { changeWords: ['変更'], companies, since: '2026-12-01', today: '2026-12-04', applyDays: 2, holidays: [] };
  const msg = { room: '決定報告', messageId: 'm1', threadId: 'th1', created: '2026-12-01 10:00',
    text: '@山川 花子 株式会社ミナト商事 利用期間に変更がありました ▼変更前: 2026/10/9 〜 2026/12/7 ▼変更後: 2026年12月9日~2027年2月6日' };
  assert.deepStrictEqual(J(g.changedPeriodInText(msg.text, 2026)), { start: '2026-12-09', end: '2027-02-06' });
  const orders = [{ row: 20, key: 'ミナト商事', start: '2026-10-09', end: '2026-12-07' }];
  const r = J(g.checkChatChanges([msg], orders, {}, c));
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].type, 'チャットの変更が受注シートに反映されていない');
  assert.strictEqual(r[0].threadId, 'chat:th1');
  assert.match(r[0].detail, /期間 2026-12-09〜2027-02-06／受注シート 2026-10-09〜2026-12-07（20行目）/);
  // 受注シートが直っていれば・請求シートだけ直すものなら・まだ日がたっていなければ出さない
  assert.strictEqual(g.checkChatChanges([msg], [{ row: 20, key: 'ミナト商事', end: '2027-02-06' }], {}, c).length, 0);
  assert.strictEqual(g.checkChatChanges([msg], orders, { 'ミナト商事': { billingIds: 'B-1', billingEnd: '2027-02-06' } }, c).length, 0);
  assert.strictEqual(g.checkChatChanges([msg], orders, {}, Object.assign({}, c, { today: '2026-12-02' })).length, 0);
});

test('請求シートとのずれ：請求シートにない・請求が長い（自動更新なし）・請求が短い。終わった契約とまだ先の受注は出さない', () => {
  const ctx2 = { today: '2026-12-01', gapDays: 7, waitDays: 7 };
  const orders = [
    { row: 1, key: 'a', company: 'A社', start: '2026-11-01', end: '2027-01-31' },
    { row: 2, key: 'b', company: 'B社', start: '2026-10-01', end: '2026-12-31', autoRenew: false },
    { row: 3, key: 'c', company: 'C社', start: '2026-10-01', end: '2027-03-31' },
    { row: 4, key: 'd', company: 'D社', start: '2026-10-01', end: '2026-12-31', autoRenew: true },
    { row: 5, key: 'e', company: 'E社', start: '2026-06-01', end: '2026-10-31' },
    { row: 6, key: 'f', company: 'F社', start: '2027-01-15', end: '2027-04-14' },
    { row: 7, key: 'g', company: 'G社', start: '2026-12-22', end: '2027-02-21' },
  ];
  const contracts = {
    b: { billingIds: 'B-2', billingEnd: '2027-03-31' }, c: { billingIds: 'B-3', billingEnd: '2026-12-31' },
    d: { billingIds: 'B-4', billingEnd: '2027-03-31' }, e: { billingIds: 'B-5', billingEnd: '2027-03-31' },
    g: { billingIds: 'B-7', billingEnd: '2026-12-21' },
  };
  // G社は次の期間（12/22〜）がまだ先なので、請求が短くてもまだ出さない
  const r = J(g.checkOrdersBilling(orders, contracts, ctx2)).map((x) => [x.company, x.type]);
  assert.deepStrictEqual(r.sort(), [
    ['A社', '受注シートにあるのに請求シートにない'],
    ['B社', '請求の満了日が受注シートより後'],
    ['C社', '請求の満了日が受注シートより前'],
  ]);
});

test('解約の停止日を会社ごとにまとめる（いちばん新しい申請）', () => {
  const threads = [
    { threadId: 't1', subject: '【休止・解約申請】株式会社ミナト', company: '株式会社ミナト', firstDate: '2026-11-01 10:00' },
    { threadId: 't2', subject: '【休止・解約申請】株式会社ミナト', company: '株式会社ミナト', firstDate: '2026-11-20 10:00' },
    { threadId: 't3', subject: 'ご相談', company: '株式会社カワベ', firstDate: '2026-11-20 10:00' },
  ];
  const csMails = [
    { threadId: 't1', date: '2026-11-02 10:00', excerpt: 'サーバー停止日は2026年11月30日です' },
    { threadId: 't2', date: '2026-11-21 10:00', excerpt: '停止日は2026年12月31日となります' },
    { threadId: 't3', date: '2026-11-21 10:00', excerpt: '停止日は2026年12月31日' },
  ];
  const r = J(g.cancelStops(threads, csMails, ['【休止・解約申請】']));
  assert.deepStrictEqual(Object.keys(r), [g.nameKey('株式会社ミナト')]);
  assert.strictEqual(r[g.nameKey('株式会社ミナト')].stop, '2026-12-31');
  assert.strictEqual(r[g.nameKey('株式会社ミナト')].day, '2026-11-20');
});

test('請求シートに載るのを待つ日数 0：開始日になるまでは「請求シートにない」を出さない', () => {
  const orders = [{ row: 1, key: 'a', company: 'A社', start: '2026-12-07', end: '2027-01-06' }];
  assert.strictEqual(g.checkOrdersBilling(orders, {}, { today: '2026-12-02', gapDays: 7, waitDays: 0 }).length, 0);
  assert.strictEqual(g.checkOrdersBilling(orders, {}, { today: '2026-12-07', gapDays: 7, waitDays: 0 }).length, 1);
});
