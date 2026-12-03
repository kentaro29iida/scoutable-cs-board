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
  const run = (billing) => J(g.checkOrdersReflection({ threads, csMails, orders: [], billing }, ctx));
  const row = (o) => Object.assign({ id: 'B-001', mark: '✔', key: '架空工業', end: '', raw: '' }, o);
  assert.match(run([row({ end: '2027-02-28' })])[0].detail, /請求シート B-001 の満了日 2027-02-28（停止日より後）/);
  assert.match(run([row({})])[0].detail, /請求シート B-001 に満了日の記載なし/);
  assert.match(run([])[0].detail, /請求シートにもない/);
  // 請求シートで止まっていれば（契約中の印が外れている・満了日が停止日まで）、反映済みとして出さない
  assert.strictEqual(run([row({ mark: '△', raw: '架空工業株式会社 12月31日停止' })]).length, 0);
  assert.strictEqual(run([row({ mark: '-' }), row({ id: 'B-002', mark: '△' })]).length, 0);
  assert.strictEqual(run([row({ end: '2026-12-31' })]).length, 0);
  // 満了日が停止日まででも、自動更新のままなら請求が続くので出す
  assert.match(run([row({ end: '2026-11-30', raw: '架空工業株式会社 11/1~11/30 自動更新あり' })])[0].detail, /B-001 の満了日 2026-11-30（自動更新のまま）/);
  // 契約中の印が外れた行と、契約中のままの行があれば、契約中のままの行だけを挙げる
  assert.match(run([row({ mark: '△' }), row({ id: 'B-002', end: '2027-03-31' })])[0].detail, /請求シート B-002 の満了日 2027-03-31/);
});

test('申込：同じ会社から、そのあと休止・解約申請が来ていれば出さない', () => {
  const apply = { threadId: 'a1', subject: 'Re: 【新規申込】架空工業株式会社様', company: '架空工業株式会社', firstDate: '2026-11-30 10:00' };
  const cancel = { threadId: 'c1', subject: '【休止・解約申請】架空工業株式会社', company: '架空工業株式会社', firstDate: '2026-11-30 14:00' };
  assert.strictEqual(g.checkOrdersReflection({ threads: [apply], csMails: [], orders: [] }, ctx).length, 1);
  assert.strictEqual(g.checkOrdersReflection({ threads: [apply, cancel], csMails: [], orders: [] }, ctx).length, 0);
  // 解約申請のほうが前（解約のあとに、あらためて申込）なら出す
  const old = Object.assign({}, cancel, { firstDate: '2026-11-10 14:00' });
  assert.strictEqual(g.checkOrdersReflection({ threads: [apply, old], csMails: [], orders: [] }, ctx).length, 1);
});

test('チャットの変更：変更後の期間が受注シート（なければ請求シート）に反映されていなければ出す', () => {
  const companies = g.buildCompanyDictionary(['株式会社ミナト商事'], {});
  const c = { changeWords: ['変更'], companies, since: '2026-12-01', today: '2026-12-04', applyDays: 2, holidays: [] };
  const msg = { room: '決定報告', messageId: 'm1', threadId: 'th1', created: '2026-12-01 10:00',
    text: '@山川 花子 株式会社ミナト商事 利用期間に変更がありました ▼変更前: 2026/10/9 〜 2026/12/7 ▼変更後: 2026年12月9日~2027年2月6日' };
  assert.deepStrictEqual(J(g.changedPeriodInText(msg.text, 2026)), { start: '2026-12-09', end: '2027-02-06' });
  const orders = [{ row: 20, key: 'ミナト商事', start: '2026-10-09', end: '2026-12-07' }];
  const r = J(g.checkChatChanges([msg], orders, [], c));
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].type, 'チャットの変更が受注シートに反映されていない');
  assert.strictEqual(r[0].threadId, 'chat:th1');
  assert.match(r[0].detail, /期間 2026-12-09〜2027-02-06／受注シート 2026-10-09〜2026-12-07（20行目）/);
  // 受注シートが直っていれば・請求シートだけ直すものなら・まだ日がたっていなければ出さない
  assert.strictEqual(g.checkChatChanges([msg], [{ row: 20, key: 'ミナト商事', end: '2027-02-06' }], [], c).length, 0);
  assert.strictEqual(g.checkChatChanges([msg], orders, [{ id: 'B-1', mark: '✔', key: 'ミナト商事', end: '2027-02-06', raw: '' }], c).length, 0);
  assert.strictEqual(g.checkChatChanges([msg], orders, [], Object.assign({}, c, { today: '2026-12-02' })).length, 0);
  // 請求シートの会社名欄に、変更後の期間が書いてあれば出さない（満了日の欄がほかの媒体の遅い日でも）
  const bill = [{ id: 'B-1', mark: '✔', key: 'ミナト商事', end: '2027-06-30',
    raw: '株式会社ミナト商事 媒体A(2026/12/9~2027/2/6) 媒体B(2026/7/1~2027/6/30)' }];
  assert.strictEqual(g.checkChatChanges([msg], orders, bill, c).length, 0);
  // 取り消し線で消した日付のあとに書き直した日付（セルの値ではつながる）も、書き直したほうで読む
  const struck = [{ id: 'B-1', mark: '✔', key: 'ミナト商事', end: '2027-01-07', raw: '株式会社ミナト商事 媒体A(2026/12/9 〜 2027/1/72027/2/6、発行日:12/1)' }];
  assert.strictEqual(g.checkChatChanges([msg], orders, struck, c).length, 0);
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
  const B = (key, id, end, o) => Object.assign({ id, mark: '✔', key, end, raw: '' }, o);
  const billing = [B('b', 'B-2', '2027-03-31'), B('c', 'B-3', '2026-12-31'), B('d', 'B-4', '2027-03-31'),
    B('e', 'B-5', '2027-03-31'), B('g', 'B-7', '2026-12-21')];
  // G社は次の期間（12/22〜）がまだ先なので、請求が短くてもまだ出さない
  const r = J(g.checkOrdersBilling(orders, billing, ctx2)).map((x) => [x.company, x.type]);
  assert.deepStrictEqual(r.sort(), [
    ['A社', '受注シートにあるのに請求シートにない'],
    ['B社', '請求の満了日が受注シートより後'],
    ['C社', '請求の満了日が受注シートより前'],
  ]);
});

test('請求シートとのずれ：同じ終わりの日の期間が請求シートに書いてあれば、反映済み（会社でいちばん遅い満了日とは比べない）', () => {
  const ctx2 = { today: '2026-12-01', gapDays: 7, waitDays: 0 };
  const o = (key, company, start, end) => ({ row: 9, key, company, start, end, autoRenew: false });
  const B = (key, id, end, raw, mark) => ({ id, mark: mark || '✔', key, end, raw: raw || '' });
  const types = (orders, billing) => J(g.checkOrdersBilling(orders, billing, ctx2)).map((x) => x.type);
  // 別の媒体の長い契約がある（会社の満了日は遅い）が、この受注と同じ期間の行もある
  assert.deepStrictEqual(types([o('a', 'A社', '2026-10-01', '2026-12-29')],
    [B('a', 'B-1', '2027-01-29', 'A社 媒体X(2026/8/3 〜 2027/1/29)'), B('a', 'B-2', '2026-12-29', 'A社 媒体Y(2026/10/1~2026/12/29)')]), []);
  // 1行の中に、この受注の期間と、先の月の期間が書いてある
  assert.deepStrictEqual(types([o('b', 'B社', '2026-11-02', '2026-12-31')],
    [B('b', 'B-3', '2027-05-29', 'B社 媒体X(2026/11/2~2026/12/31) 媒体X(2027/3/1 〜 2027/5/29)')]), []);
  // 同じ始まりで終わりだけ違う（同じ期間がない）ものは出す
  const later = J(g.checkOrdersBilling([o('c', 'C社', '2026-10-23', '2026-12-22')], [B('c', 'B-4', '2027-01-27', 'C社 媒体X(2026/10/23~2027/1/27)')], ctx2));
  assert.strictEqual(later[0].type, '請求の満了日が受注シートより後');
  assert.match(later[0].detail, /同じ期間が請求シートにない/);
  // 契約中の印が外れた行（終了予定）に同じ期間があれば、請求シートにないとはしない
  assert.deepStrictEqual(types([o('d', 'D社', '2026-10-29', '2026-12-28')], [B('d', 'B-5', '2026-12-28', 'D社 媒体X(2026/10/29~2026/12/28)←で終了', '△')]), []);
  // 契約中の印が外れた行しかなく、同じ期間もなければ出す（どの行かも出す）
  const off = J(g.checkOrdersBilling([o('e', 'E社', '2026-11-01', '2027-01-31')], [B('e', 'B-6', '2026-10-31', '', '-')], ctx2));
  assert.strictEqual(off[0].type, '受注シートにあるのに請求シートにない');
  assert.match(off[0].detail, /請求シートのこの会社の行（B-6）に契約中の印がない/);
  // 請求シートが自動更新なら、満了日が古いままでも「請求が短い」にしない
  assert.deepStrictEqual(types([o('f', 'F社', '2026-11-16', '2026-12-15')], [B('f', 'B-7', '2026-08-07', 'F社 媒体X 26/6/8-26/8/7 自動更新')]), []);
  assert.deepStrictEqual(types([o('f', 'F社', '2026-11-16', '2026-12-15')], [B('f', 'B-7', '2026-08-07', 'F社 媒体X 26/6/8-26/8/7')]), ['請求の満了日が受注シートより前']);
});

test('請求シートの行を会社から引く：照合キーが違っても、会社名欄にその会社の名前があれば拾う', () => {
  const rows = [
    { id: 'B-1', mark: '✔', key: g.nameKey('株式会社架空エージェント'), end: '2027-08-27', raw: '株式会社架空エージェント 担当:ミナト商事株式会社 媒体X 2026/9/28~2027/8/27' },
    { id: 'B-2', mark: '✔', key: g.nameKey('株式会社カワベ'), end: '2027-01-31', raw: '株式会社カワベ 媒体X' },
  ];
  const of = g.billingRowsBy(rows);
  assert.deepStrictEqual(J(of(g.nameKey('ミナト商事株式会社'))).map((b) => b.id), ['B-1']);
  assert.deepStrictEqual(J(of(g.nameKey('株式会社カワベ'))).map((b) => b.id), ['B-2']);
  assert.deepStrictEqual(J(of(g.nameKey('株式会社ソラ'))), []);
  // 名前が見つかった行に同じ期間があれば、請求シートにないとはしない
  const orders = [{ row: 5, key: g.nameKey('ミナト商事株式会社'), company: 'ミナト商事株式会社', start: '2026-09-28', end: '2027-08-27' }];
  assert.strictEqual(g.checkOrdersBilling(orders, rows, { today: '2026-12-01', gapDays: 7, waitDays: 0 }).length, 0);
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
  assert.strictEqual(g.checkOrdersBilling(orders, [], { today: '2026-12-02', gapDays: 7, waitDays: 0 }).length, 0);
  assert.strictEqual(g.checkOrdersBilling(orders, [], { today: '2026-12-07', gapDays: 7, waitDays: 0 }).length, 1);
});
