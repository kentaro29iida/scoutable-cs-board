// ヨミの「見積・検討中」。架空の会社で、メールと Zoho からの拾い方と、外す条件を確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const dict = g.buildCompanyDictionary(['株式会社ミナト', '株式会社カワベ', '株式会社ヒカリ', '株式会社ソラ'], {});
const ctx = {
  words: ['見積'], companies: dict, knownDomains: { 'kawabe.example': '株式会社カワベ' },
  agencyByDomain: { 'agent.example': { id: 'PS-1', name: '架空代理店' } }, ignoreDomains: ['gmail.com'], routeCompany: {}
};
const M = (o) => Object.assign({ fromName: '', fromKind: 'セールス', externalDomains: '', subject: '', attachmentNames: '', snippet: '', excluded: '', rfc: '' }, o);

test('見積もりのメール：件名か添付の名前で拾い、会社は本文の社名・覚えたドメインで決める。社内だけ・会社も読めず送ってもいないものは拾わない', () => {
  const msgs = [
    M({ threadId: 't1', date: '2026-10-05 10:00', fromName: '海野太郎', externalDomains: 'minato.example', subject: '【スカウタブル】お見積書を送付いたします/株式会社ミナト様' }),
    M({ threadId: 't1', date: '2026-10-07 10:00', fromKind: '外部', externalDomains: 'minato.example', subject: 'Re: 【スカウタブル】お見積書を送付いたします/株式会社ミナト様' }),
    M({ threadId: 't2', date: '2026-10-10 10:00', externalDomains: 'kawabe.example', subject: '資料の件', attachmentNames: '御見積書_2026.pdf' }),
    M({ threadId: 't3', date: '2026-10-11 10:00', subject: '見積の社内確認' }),
    M({ threadId: 't4', date: '2026-10-12 10:00', fromKind: '外部', externalDomains: 'vendor.example', subject: 'お見積りのご依頼' }),
    M({ threadId: 't5', date: '2026-10-13 10:00', fromKind: '外部', externalDomains: 'agent.example', subject: '株式会社ヒカリ様 見積書' }),
  ];
  const r = Object.fromEntries(J(g.quoteThreadsFromMails(msgs, ctx)).map((x) => [x.threadId, x]));
  assert.strictEqual(r.t1.company, '株式会社ミナト');
  assert.strictEqual(r.t1.quoteDate, '2026-10-05');
  assert.strictEqual(r.t1.lastDate, '2026-10-07');
  assert.strictEqual(r.t1.owner, '海野太郎');
  assert.strictEqual(r.t2.company, '株式会社カワベ', '添付の名前で拾い、覚えたドメインで会社を決める');
  assert.ok(!r.t3, '社内だけのやり取りは拾わない');
  assert.ok(!r.t4, '会社が読めず、こちらから送っていないものは拾わない');
  assert.strictEqual(r.t5.company, '株式会社ヒカリ');
  assert.strictEqual(r.t5.agency, '架空代理店', '代理店からの見積もりも拾う');
});

test('見積・検討中：契約中・トライアル中・見積もりのあとの受注・Zoho の失注・90日動きなしを外す。Zoho は見積のステージだけ足す', () => {
  const T = (o) => Object.assign({ agency: '', subject: '見積', owner: '', rfc: '', domain: '' }, o);
  const threads = [
    T({ threadId: 'a', company: '株式会社ミナト', key: g.nameKey('株式会社ミナト'), quoteDate: '2026-11-20', lastDate: '2026-11-25' }),
    T({ threadId: 'b', company: '株式会社カワベ', key: g.nameKey('株式会社カワベ'), quoteDate: '2026-11-01', lastDate: '2026-11-01' }),
    T({ threadId: 'c', company: '株式会社ヒカリ', key: g.nameKey('株式会社ヒカリ'), quoteDate: '2026-10-01', lastDate: '2026-10-05' }),
    T({ threadId: 'd', company: '株式会社ソラ', key: g.nameKey('株式会社ソラ'), quoteDate: '2026-11-10', lastDate: '2026-11-10' }),
    T({ threadId: 'e', company: '株式会社モリ', key: 'もり', quoteDate: '2026-08-01', lastDate: '2026-08-20' }),
    T({ threadId: 'f', company: '株式会社タニ', key: 'たに', quoteDate: '2026-11-15', lastDate: '2026-11-15' }),
  ];
  const D = (o) => g.ZOHO_DEAL_HEADER.map((h) => { const k = h.match(/\(([^)]+)\)/)[1]; return k in o ? o[k] : ''; });
  const deals = [
    D({ company: '株式会社ヒカリ', company_key: g.nameKey('株式会社ヒカリ'), stage: '失注', updated: '2026-10-20' }),
    D({ company: '株式会社ウミ', company_key: 'うみ', stage: '見積もり(条件提示)', updated: '2026-11-27', close_date: '2026-12-10', owner: '山川 花子' }),
    D({ company: '株式会社ヤマ', company_key: 'やま', stage: 'ヨミC', updated: '2026-11-27' }),
  ];
  const res = J(g.buildQuotes(threads, deals, {
    today: '2026-12-02', expireDays: 90, quoteStages: ['見積もり(条件提示)'], lostStages: ['失注', '競合選択による失注'],
    currentKeys: { [g.nameKey('株式会社カワベ')]: true }, yomiKeys: { たに: true },
    orderDates: { [g.nameKey('株式会社ソラ')]: ['2026-11-12'] }
  }));
  const by = Object.fromEntries(res.rows.map((r) => [r[1], r]));
  assert.deepStrictEqual(Object.keys(by).sort(), ['株式会社ウミ', '株式会社ミナト'].sort());
  assert.strictEqual(by['株式会社ミナト'][3], 'メール');
  assert.strictEqual(by['株式会社ウミ'][3], 'Zoho');
  assert.strictEqual(by['株式会社ウミ'][6], '山川花子');
  assert.deepStrictEqual(res.counts, { shown: 2, current: 1, ordered: 1, lost: 1, expired: 1, yomi: 1 });
});
