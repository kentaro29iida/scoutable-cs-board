// 会社ごとのまとめ（§19.2）。架空の会社で区分と食い違いを確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

function row(header, obj) {
  return header.map((h) => {
    const k = h.match(/\(([^)]+)\)/)[1];
    return k in obj ? obj[k] : '';
  });
}
const O = (o) => row(g.ORDER_HEADER, o);
const B = (o) => row(g.BILLING_HEADER, o);
const Z = (o) => row(g.ZOHO_ACCOUNT_HEADER, o);
const today = '2026-11-28';
const build = (o, b, z) => g.buildContracts(o, b, z, today, 30, (v) => g.normalizeDateCell(v), 7);
const C = (r) => Object.fromEntries(g.CONTRACT_HEADER.map((h, i) => [h.match(/\(([^)]+)\)/)[1], r[i]]));

test('3つの出どころのうちいちばん遅い満了日を採り、古い方を挙げる', () => {
  const out = build(
    [O({ company_key: 'みなと', company: '株式会社ミナト', kind: '延長', order_date: '2026/11/20', end: '2027/02/19', auto_renew: 'FALSE', agency: 'サンプル代理店' })],
    [B({ company_key: 'みなと', company: '株式会社ミナト', active_mark: '✔', billing_id: 'B-00001', end: '2026-11-19' })],
    [Z({ company_key: 'みなと', company: '株式会社ミナト', rpa_status: '稼働中', end: '2027-02-19', auto_renew: 'なし', account_no: '1' })]
  );
  assert.strictEqual(out.length, 1);
  const c = C(out[0]);
  assert.strictEqual(c.end, '2027-02-19');
  assert.strictEqual(c.bucket, '31日以上先');
  assert.strictEqual(c.sources, '受注・請求・Zoho');
  assert.match(c.flags, /満了日が古いまま：請求 2026-11-19/);
});

test('区分：30日以内・期限切れ（自動更新あり／なし）・読めない', () => {
  const out = build([], [], [
    Z({ company_key: 'a', company: 'A社', rpa_status: '稼働中', end: '2026-12-20' }),
    Z({ company_key: 'b', company: 'B社', rpa_status: '稼働中', end: '2026-10-31', auto_renew: 'あり' }),
    Z({ company_key: 'c', company: 'C社', rpa_status: '稼働中', end: '2026-10-31', auto_renew: 'なし' }),
    Z({ company_key: 'd', company: 'D社', rpa_status: '稼働中', end: '' }),
    Z({ company_key: 'e', company: 'E社', rpa_status: '稼働待ち', end: '2027-01-31' }),
  ]);
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.strictEqual(by.a.bucket, '満了まで30日以内');
  // 自動更新でも、満了日を過ぎて請求シートに契約中の印がなければ終わったとみなす
  assert.strictEqual(by.b.bucket, '満了日を過ぎている');
  assert.strictEqual(by.b.contract_type, '自動更新');
  assert.strictEqual(by.c.bucket, '満了日を過ぎている');
  assert.strictEqual(by.d.bucket, '満了日が読めない');
  assert.ok(!by.e, '稼働待ちだけの会社は並べない');
});

test('トライアルの受注は契約に数えない。請求は契約中なのに Zoho が稼働待ちなら挙げる', () => {
  const out = build(
    [O({ company_key: 't', company: 'T社', kind: 'トライアル', order_date: '2026/11/20', end: '2027/01/01' })],
    [B({ company_key: 'u', company: 'U社', active_mark: '✔', billing_id: 'B-00002', start: '2026-10-01', end: '2027-03-31' }),
     B({ company_key: 'v', company: 'V社', active_mark: '✔', billing_id: 'B-00003', start: '2026-12-01', end: '2027-05-31' })],
    [Z({ company_key: 'u', company: 'U社', rpa_status: '稼働待ち' }),
     Z({ company_key: 'v', company: 'V社', rpa_status: '稼働待ち' })]
  );
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.ok(!by.t, 'トライアルだけの会社は並べない');
  // Zoho とのずれは注意（flags）にせず、参考（zoho_note）に残す
  assert.match(by.u.zoho_note, /請求は契約中なのに Zoho は稼働待ち/);
  assert.doesNotMatch(by.u.flags, /Zoho/);
  assert.doesNotMatch(by.v.zoho_note, /稼働待ち/, '始まる前の契約は稼働待ちで正しい');
});

test('Zoho は稼働中なのに請求シートに契約中の印がない', () => {
  const out = build([],
    [B({ company_key: 'w', company: 'W社', active_mark: '-', billing_id: 'B-00004', end: '2026-08-31' })],
    [Z({ company_key: 'w', company: 'W社', rpa_status: '稼働中', end: '2027-01-31' }),
     Z({ company_key: 'x', company: 'X社', rpa_status: '稼働中', end: '2027-01-31' })]);
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.match(by.w.zoho_note, /請求シートに契約中の印がない/);
  assert.match(by.x.zoho_note, /請求シートにない/);
  assert.strictEqual(by.x.stage, '過去クライアント', 'Zoho にだけある会社は過去クライアントで見直す');
  assert.strictEqual(by.x.flags, '');
});

test('Zoho がまだ読めていなければ「Zoho に取引先がない」は出さない', () => {
  const out = build([], [B({ company_key: 'y', company: 'Y社', active_mark: '✔', billing_id: 'B-00005', end: '2027-01-31' })], []);
  assert.strictEqual(out.length, 1);
  assert.doesNotMatch(C(out[0]).flags + C(out[0]).zoho_note, /Zoho/);
});

test('段階：開始前の受注は開始準備、30日以内は満了、期限切れは確認', () => {
  const out = build(
    [O({ company_key: 'p', company: 'P社', kind: '本契約', order_date: '2026/11/20', start: '2026/12/01', end: '2027/05/31' })],
    [B({ company_key: 'q', company: 'Q社', active_mark: '✔', billing_id: 'B-1', end: '2026-12-15' }),
     B({ company_key: 'r', company: 'R社', active_mark: '✔', billing_id: 'B-2', end: '2026-10-31' }),
     B({ company_key: 's', company: 'S社', active_mark: '✔', billing_id: 'B-3', end: '2027-06-30' })],
    []
  );
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.strictEqual(by.p.stage, '開始準備');
  assert.strictEqual(by.p.next_start, '2026-12-01');
  assert.strictEqual(by.q.stage, '満了まで30日以内');
  assert.strictEqual(by.r.stage, '過去クライアント');
  assert.strictEqual(by.r.flags, '', '満了日を過ぎただけでは注意にしない');
  assert.strictEqual(by.s.stage, '稼働中');
});

test('開始準備の種別（本契約／延長）と媒体を残す', () => {
  const out = build(
    [O({ company_key: 'p', company: 'P社', kind: '延長', order_date: '2026/11/20', start: '2026/12/10', end: '2027/03/09', media: '架空媒体' })],
    [], []
  );
  const c = C(out[0]);
  assert.strictEqual(c.stage, '開始準備');
  assert.strictEqual(c.next_kind, '延長');
  assert.strictEqual(c.media, '架空媒体');
});

test('満了日は受注シートと請求シートを正とし、Zoho は両方にないときだけ使う。Zoho とのずれは注意にしない', () => {
  const out = build(
    [O({ company_key: 'm', company: 'M社', kind: '本契約', order_date: '2026/10/01', end: '2027/01/31', auto_renew: 'FALSE' })],
    [B({ company_key: 'm', company: 'M社', active_mark: '✔', billing_id: 'B-9', end: '2027-01-31' })],
    [Z({ company_key: 'm', company: 'M社', rpa_status: '稼働中', end: '2027-06-30', auto_renew: 'あり' })]
  );
  const c = C(out[0]);
  assert.strictEqual(c.end, '2027-01-31');
  assert.strictEqual(c.auto_renew, 'なし');
  assert.strictEqual(c.flags, '');
  assert.match(c.zoho_note, /Zoho の満了日 2027-06-30/);
});

test('自動更新の日付：満了日のあと1か月ごと。申し出は各期間の終わりの1か月前まで', () => {
  // 満了日がまだ先：次の更新は満了日
  assert.deepStrictEqual(J(g.autoRenewDates('2026-12-29', '2026-11-28', 1)),
    { next: '2026-12-29', noticeBy: '2026-11-29', earliestEnd: '2026-12-29' });
  // 申し出期限を過ぎていたら、今日申し出ても次の期間の終わりまで
  assert.deepStrictEqual(J(g.autoRenewDates('2026-12-15', '2026-11-28', 1)),
    { next: '2026-12-15', noticeBy: '2026-11-15', earliestEnd: '2027-01-15' });
  // 満了日を過ぎていたら1か月ずつ送る（2026-09-30 → 10-31 → 11-30）
  assert.deepStrictEqual(J(g.autoRenewDates('2026-09-30', '2026-11-28', 1)),
    { next: '2026-11-30', noticeBy: '2026-10-30', earliestEnd: '2026-12-31' });
  // その月にない日は月末にする
  assert.strictEqual(g.shiftMonths_('2027-01-31', 1), '2027-02-28');
});

test('契約の型：受注シートの自動更新を正とし、自動更新は満了日のあとも稼働中（1か月ごとの次の更新日つき）', () => {
  const out = build(
    [O({ company_key: 'a', company: 'A社', kind: '本契約', order_date: '2026/06/01', end: '2026/09/30', auto_renew: 'TRUE' }),
     O({ company_key: 'f', company: 'F社', kind: '本契約', order_date: '2026/06/01', end: '2026/12/10', auto_renew: 'FALSE' }),
     O({ company_key: 'k', company: 'K社', kind: '本契約', order_date: '2026/06/01', end: '2026/12/10', auto_renew: 'TRUE' })],
    [B({ company_key: 'a', company: 'A社', active_mark: '✔', billing_id: 'B-1', end: '2026-11-30' })],
    []
  );
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.strictEqual(by.a.contract_type, '自動更新');
  assert.strictEqual(by.a.stage, '稼働中');
  assert.strictEqual(by.a.bucket, '自動更新で続く');
  assert.strictEqual(by.a.next_renewal, '2026-11-30');
  assert.strictEqual(by.a.flags, '', '自動更新は受注シートの満了日が請求シートより前でも注意にしない');
  assert.strictEqual(by.f.contract_type, '期間契約');
  assert.strictEqual(by.f.stage, '満了まで30日以内');
  assert.match(by.f.stage_reason, /期間契約/);
  // 自動更新は満了日が近くても「満了まで」に並べない
  assert.strictEqual(by.k.stage, '稼働中');
  assert.strictEqual(by.k.next_renewal, '2026-12-10');
  assert.strictEqual(by.k.notice_by, '2026-11-10');
  assert.strictEqual(by.k.earliest_end, '2027-01-10');
});

test('自動更新の解約：停止日で終わる。申請より新しい受注があれば解約は使わない', () => {
  const o = [O({ company_key: 'a', company: 'A社', kind: '本契約', order_date: '2026/06/01', end: '2026/09/30', auto_renew: 'TRUE' }),
             O({ company_key: 'b', company: 'B社', kind: '本契約', order_date: '2026/06/01', end: '2026/09/30', auto_renew: 'TRUE' }),
             O({ company_key: 'c', company: 'C社', kind: '延長', order_date: '2026/11/20', end: '2027/02/19', auto_renew: 'TRUE' })];
  const b = ['a', 'b', 'c'].map((k, i) => B({ company_key: k, company: k.toUpperCase() + '社', active_mark: '✔', billing_id: 'B-' + i, end: '2026-11-30' }));
  const out = g.buildContracts(o, b, [], today, 30, (v) => g.normalizeDateCell(v), 7, {
    cancels: { a: { stop: '2026-12-20', day: '2026-11-10' }, b: { stop: '2026-11-15', day: '2026-10-10' }, c: { stop: '2026-11-30', day: '2026-10-01' } }
  });
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.strictEqual(by.a.stage, '満了まで30日以内');
  assert.strictEqual(by.a.cancel_stop, '2026-12-20');
  assert.strictEqual(by.a.end, '2026-12-20');
  assert.strictEqual(by.b.stage, '過去クライアント');
  assert.match(by.b.stage_reason, /解約/);
  assert.strictEqual(by.c.cancel_stop, '', '解約のあとに延長の受注がある');
  assert.strictEqual(by.c.stage, '稼働中');
});

test('請求シートの会社名欄から自動更新を読む。満了日がなく請求で契約中なら期間の定めのない自動更新', () => {
  assert.strictEqual(g.billingRenewOf('ミナト株式会社 offerbox →月跨ぎ自動更新(1ヶ月毎)'), true);
  assert.strictEqual(g.billingRenewOf('ミナト株式会社 期間固定2026/9/14~2027/1/13'), false);
  assert.strictEqual(g.billingRenewOf('ミナト株式会社 自動更新無し'), false);
  assert.strictEqual(g.billingRenewOf('ミナト株式会社 (OfferBox)'), null);
  const out = build([],
    [B({ company_key: 'a', company: 'A社', active_mark: '✔', billing_id: 'B-1', raw: 'A社 (OfferBox)' }),
     B({ company_key: 'b', company: 'B社', active_mark: '✔', billing_id: 'B-2', end: '2026-12-31', raw: 'B社 OfferBox 自動更新' }),
     B({ company_key: 'c', company: 'C社', active_mark: '✔', billing_id: 'B-3', end: '2027-03-31', raw: 'C社 期間固定' }),
     B({ company_key: 'd', company: 'D社', active_mark: '-', billing_id: 'B-4', raw: 'D社 (OfferBox)' })],
    []);
  const by = Object.fromEntries(out.map((r) => [r[0], C(r)]));
  assert.strictEqual(by.a.contract_type, '自動更新');
  assert.strictEqual(by.a.stage, '稼働中');
  assert.strictEqual(by.a.bucket, '自動更新で続く');
  assert.match(by.a.stage_reason, /期間の定めのない自動更新/);
  assert.strictEqual(by.b.contract_type, '自動更新');
  assert.strictEqual(by.b.next_renewal, '2026-12-31');
  assert.strictEqual(by.c.contract_type, '期間契約');
  assert.ok(!by.d, '契約中の印がない会社は並べない');
});
