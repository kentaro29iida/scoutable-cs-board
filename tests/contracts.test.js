// 会社ごとのまとめ（§19.2）。架空の会社で区分と食い違いを確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();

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
  assert.strictEqual(by.b.bucket, '満了日を過ぎている（自動更新あり）');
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
