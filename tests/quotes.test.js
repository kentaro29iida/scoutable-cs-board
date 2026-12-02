// ヨミの「見積依頼・未提出」と「見積・検討中」。架空の会社で、メールと Zoho からの拾い方と、外す条件を確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const dict = g.buildCompanyDictionary(['株式会社ミナト', '株式会社カワベ', '株式会社ヒカリ', '株式会社ソラ', '株式会社ウミ'], {});
const ctx = {
  words: ['見積'], requestWords: ['見積もりをお願い', 'お見積りいただけます', '見積依頼'], sentWords: ['見積書を送付', 'お見積りをお送り'],
  companies: dict, knownDomains: { 'kawabe.example': '株式会社カワベ' },
  agencyByDomain: { 'agent.example': { id: 'PS-1', name: '架空代理店' } }, ignoreDomains: ['gmail.com'], routeCompany: {}
};
const M = (o) => Object.assign({ fromName: '', fromKind: 'セールス', externalDomains: '', subject: '', attachmentNames: '', snippet: '', excluded: '', rfc: '' }, o);

test('見積もりのメール：提出（添付・提出の言葉・新しい件名）と依頼（お客様の本文・件名の依頼の言葉）を分ける', () => {
  const msgs = [
    // ミナト：こちらから見積もりを出した
    M({ threadId: 't1', date: '2026-10-05 10:00', fromName: '海野太郎', externalDomains: 'minato.example', subject: '【スカウタブル】お見積書/株式会社ミナト様', attachmentNames: '御見積書.pdf' }),
    M({ threadId: 't1', date: '2026-10-07 10:00', fromKind: '外部', externalDomains: 'minato.example', subject: 'Re: 【スカウタブル】お見積書/株式会社ミナト様', snippet: 'お見積りいただけてありがとうございます' }),
    // カワベ：依頼され、こちらは「確認します」と返しただけ（未提出）
    M({ threadId: 't2', date: '2026-11-27 10:00', fromKind: '外部', externalDomains: 'kawabe.example', subject: 'ご相談', snippet: 'OfferBox の見積もりをお願いできますでしょうか' }),
    M({ threadId: 't2', date: '2026-11-27 11:00', externalDomains: 'kawabe.example', subject: 'Re: ご相談', snippet: '確認してご連絡します' }),
    // ヒカリ：依頼のあと、見積書を送付
    M({ threadId: 't3', date: '2026-11-20 10:00', fromKind: '外部', externalDomains: 'hikari.example', subject: '見積依頼/株式会社ヒカリ' }),
    M({ threadId: 't3', date: '2026-11-21 10:00', externalDomains: 'hikari.example', subject: 'Re: 見積依頼/株式会社ヒカリ', snippet: '見積書を送付いたします' }),
    // ソラ：代理店が見積書を作って送ってきた
    M({ threadId: 't4', date: '2026-11-10 10:00', fromKind: '外部', externalDomains: 'agent.example', subject: '株式会社ソラ様の件', attachmentNames: '見積書_ソラ.pdf' }),
    // 社内だけ
    M({ threadId: 't5', date: '2026-11-11 10:00', subject: '見積の社内確認' }),
  ];
  const r = Object.fromEntries(J(g.quoteThreadsFromMails(msgs, ctx)).map((x) => [x.threadId, x]));
  assert.strictEqual(r.t1.company, '株式会社ミナト');
  assert.strictEqual(r.t1.quoteDate, '2026-10-05');
  assert.strictEqual(r.t1.requestDate, '', 'お礼の「お見積りいただけて」は依頼にしない（依頼の言葉は「いただけます」など頼む形にする）');
  assert.strictEqual(r.t2.company, '株式会社カワベ');
  assert.strictEqual(r.t2.requestDate, '2026-11-27');
  assert.strictEqual(r.t2.quoteDate, '', '「Re:」の返信で見積書がないものは提出にしない');
  assert.strictEqual(r.t3.requestDate, '2026-11-20');
  assert.strictEqual(r.t3.lastQuoteDate, '2026-11-21');
  assert.strictEqual(r.t4.agency, '架空代理店');
  assert.strictEqual(r.t4.quoteDate, '2026-11-10');
  assert.ok(!r.t5, '社内だけのやり取りは拾わない');
});

test('見積依頼・未提出：依頼のあとに提出がなければ未提出。目安の営業日を過ぎたら遅れ', () => {
  const T = (o) => Object.assign({ agency: '', subject: '件名', owner: '', rfc: '', requestRfc: '', domain: '', quoteDate: '', lastQuoteDate: '', requestDate: '' }, o);
  const threads = [
    T({ threadId: 'k', company: '株式会社カワベ', key: g.nameKey('株式会社カワベ'), requestDate: '2026-11-26', lastDate: '2026-11-26' }),
    T({ threadId: 'h', company: '株式会社ヒカリ', key: g.nameKey('株式会社ヒカリ'), requestDate: '2026-11-20', quoteDate: '2026-11-21', lastQuoteDate: '2026-11-21', lastDate: '2026-11-21' }),
    // 前に見積もりを出したが、新しい依頼にはまだ
    T({ threadId: 'm1', company: '株式会社ミナト', key: g.nameKey('株式会社ミナト'), quoteDate: '2026-10-05', lastQuoteDate: '2026-10-05', lastDate: '2026-10-05' }),
    T({ threadId: 'm2', company: '株式会社ミナト', key: g.nameKey('株式会社ミナト'), requestDate: '2026-12-01', lastDate: '2026-12-01' }),
  ];
  const res = J(g.buildQuotes(threads, [], {
    today: '2026-12-02', expireDays: 90, quoteStages: [], lostStages: [], currentKeys: {}, yomiKeys: {}, orderDates: {},
    submitDays: 2, holidays: []
  }));
  const H = g.QUOTE_HEADER.map((h) => h.match(/\(([^)]+)\)/)[1]);
  const by = Object.fromEntries(res.rows.map((r) => [r[1], Object.fromEntries(H.map((k, i) => [k, r[i]]))]));
  assert.strictEqual(by['株式会社カワベ'].status, '見積依頼・未提出');
  assert.strictEqual(by['株式会社カワベ'].due, '2026-11-30');
  assert.match(by['株式会社カワベ'].late, /提出の目安 2026-11-30 を過ぎている/);
  assert.strictEqual(by['株式会社ヒカリ'].status, '見積・検討中');
  assert.strictEqual(by['株式会社ミナト'].status, '見積依頼・未提出');
  assert.strictEqual(by['株式会社ミナト'].late, '');
  assert.deepStrictEqual([res.counts.requested, res.counts.sent], [2, 1]);
});

test('見積・検討中：契約中・トライアル中・見積もりのあとの受注・Zoho の失注・90日動きなしを外す。Zoho は見積のステージだけ足す', () => {
  const T = (o) => Object.assign({ agency: '', subject: '見積', owner: '', rfc: '', requestRfc: '', domain: '', requestDate: '' }, o);
  const q = (d) => ({ quoteDate: d, lastQuoteDate: d });
  const threads = [
    T(Object.assign({ threadId: 'a', company: '株式会社ミナト', key: g.nameKey('株式会社ミナト'), lastDate: '2026-11-25' }, q('2026-11-20'))),
    T(Object.assign({ threadId: 'b', company: '株式会社カワベ', key: g.nameKey('株式会社カワベ'), lastDate: '2026-11-01' }, q('2026-11-01'))),
    T(Object.assign({ threadId: 'c', company: '株式会社ヒカリ', key: g.nameKey('株式会社ヒカリ'), lastDate: '2026-10-05' }, q('2026-10-01'))),
    T(Object.assign({ threadId: 'd', company: '株式会社ソラ', key: g.nameKey('株式会社ソラ'), lastDate: '2026-11-10' }, q('2026-11-10'))),
    T(Object.assign({ threadId: 'e', company: '株式会社モリ', key: 'もり', lastDate: '2026-08-20' }, q('2026-08-01'))),
    T(Object.assign({ threadId: 'f', company: '株式会社タニ', key: 'たに', lastDate: '2026-11-15' }, q('2026-11-15'))),
  ];
  const D = (o) => g.ZOHO_DEAL_HEADER.map((h) => { const k = h.match(/\(([^)]+)\)/)[1]; return k in o ? o[k] : ''; });
  const deals = [
    D({ company: '株式会社ヒカリ', company_key: g.nameKey('株式会社ヒカリ'), stage: '失注', updated: '2026-10-20' }),
    D({ company: '株式会社ウミ', company_key: g.nameKey('株式会社ウミ'), stage: '見積もり(条件提示)', updated: '2026-11-27', close_date: '2026-12-10', owner: '山川 花子' }),
    D({ company: '株式会社ヤマ', company_key: 'やま', stage: 'ヨミC', updated: '2026-11-27' }),
  ];
  const res = J(g.buildQuotes(threads, deals, {
    today: '2026-12-02', expireDays: 90, quoteStages: ['見積もり(条件提示)'], lostStages: ['失注', '競合選択による失注'],
    currentKeys: { [g.nameKey('株式会社カワベ')]: true }, yomiKeys: { たに: true },
    orderDates: { [g.nameKey('株式会社ソラ')]: ['2026-11-12'] }
  }));
  const H = g.QUOTE_HEADER.map((h) => h.match(/\(([^)]+)\)/)[1]);
  const by = Object.fromEntries(res.rows.map((r) => [r[1], Object.fromEntries(H.map((k, i) => [k, r[i]]))]));
  assert.deepStrictEqual(Object.keys(by).sort(), ['株式会社ウミ', '株式会社ミナト', '株式会社ヒカリ', '株式会社モリ'].sort());
  assert.strictEqual(by['株式会社ミナト'].source, 'メール');
  assert.strictEqual(by['株式会社ウミ'].source, 'Zoho');
  assert.strictEqual(by['株式会社ウミ'].owner, '山川花子');
  // 失注は消さずに「失注・見送り」に残す（理由と日付つき）
  assert.strictEqual(by['株式会社ヒカリ'].status, '失注・見送り');
  assert.strictEqual(by['株式会社ヒカリ'].lost_date, '2026-10-20');
  assert.match(by['株式会社ヒカリ'].lost_reason, /Zoho で「失注」/);
  assert.strictEqual(by['株式会社モリ'].status, '失注・見送り');
  assert.strictEqual(by['株式会社モリ'].lost_date, '2026-11-18', '最後の動き 8/20 から90日');
  assert.deepStrictEqual(res.counts, { requested: 0, sent: 2, current: 1, ordered: 1, lost: 1, refused: 0, expired: 1, noReply: 0, yomi: 1, lostOld: 0, currentRequested: 0 });
});

test('見積もりツールの通知（社内だけ・見積書の添付）は、件名・添付の名前の会社名で提出として拾う。自社名は会社にしない', () => {
  const msgs = [
    M({ threadId: 'n1', date: '2026-12-02 13:54', fromName: '', fromEmail: 'umino@ourco.example', subject: '【新規見積もり】アオゾラ株式会社様', attachmentNames: 'お見積書_アオゾラ株式会社御中_2026年12月2日.pdf', snippet: '新しいお見積もりがありました。' }),
    M({ threadId: 'n2', date: '2026-12-02 14:00', subject: '見積の社内確認/株式会社OURCO 海野', snippet: '確認お願いします' }),
    M({ threadId: 'n3', date: '2026-12-02 15:00', subject: '社内メモ', attachmentNames: '見積書_ひな形.xlsx' }),
  ];
  const r = Object.fromEntries(J(g.quoteThreadsFromMails(msgs, Object.assign({}, ctx, { notCompanyWords: ['OURCO'], memberNames: { 'umino@ourco.example': '海野太郎' } }))).map((x) => [x.threadId, x]));
  assert.strictEqual(r.n1.company, 'アオゾラ株式会社');
  assert.strictEqual(r.n1.quoteDate, '2026-12-02');
  assert.strictEqual(r.n1.owner, '海野太郎', '送信元の名前が空でも、アドレスからメンバーの氏名を引く');
  assert.ok(!r.n2, '社内だけで見積書の添付がないものは拾わない');
  assert.ok(!r.n3, '会社が読めない社内のものは拾わない');
});

test('会社の決め方：お客様のドメインを文中の名前より先に。媒体名は会社にしない。代理店あての見積もりは拾わない。ほかのスレッドで覚えたドメインで補う', () => {
  const dict2 = g.buildCompanyDictionary(['株式会社ミナト', '株式会社カワベ', '株式会社リクナビ'], {});
  const c2 = Object.assign({}, ctx, {
    companies: dict2, knownDomains: { 'kawabe.example': '株式会社カワベ' }, mediaKeys: { [g.nameKey('リクナビ')]: true },
    isAgency: (n) => g.nameKey(n).indexOf(g.nameKey('ハヤテ')) === 0
  });
  const msgs = [
    // カワベのドメインなのに、本文にミナト・媒体名がある → ドメインのカワベ
    M({ threadId: 'd1', date: '2026-11-01 10:00', externalDomains: 'kawabe.example', subject: 'お見積書の件', attachmentNames: '御見積書.pdf', snippet: '株式会社ミナト様の事例と、リクナビの件' }),
    // 媒体名だけが書いてある → 会社にしない（ドメインもないので拾わない）
    M({ threadId: 'd2', date: '2026-11-02 10:00', subject: '【新規見積もり】株式会社リクナビ様', attachmentNames: '見積書.pdf' }),
    // 代理店あて
    M({ threadId: 'd3', date: '2026-11-03 10:00', subject: '【新規見積もり】ハヤテ人材株式会社様', attachmentNames: 'お見積書_ハヤテ人材株式会社御中.pdf' }),
    // ソラ：1つ目のスレッドで社名とドメインがわかり、2つ目はドメインだけ
    M({ threadId: 'd4', date: '2026-11-04 10:00', externalDomains: 'sora.example', subject: 'お見積書/ソラ物産株式会社様', attachmentNames: '見積書.pdf' }),
    M({ threadId: 'd5', date: '2026-11-05 10:00', fromKind: '外部', externalDomains: 'sora.example', subject: 'ご相談', snippet: '見積もりをお願いします' }),
  ];
  const r = Object.fromEntries(J(g.quoteThreadsFromMails(msgs, c2)).map((x) => [x.threadId, x]));
  assert.strictEqual(r.d1.company, '株式会社カワベ');
  assert.ok(!r.d2, '媒体名は会社にしない');
  assert.ok(!r.d3, '代理店あての見積もりは拾わない');
  assert.strictEqual(r.d4.company, 'ソラ物産株式会社');
  assert.strictEqual(r.d5.company, 'ソラ物産株式会社', 'ほかのスレッドで覚えたドメインで補う');
});

test('お断りのメール：見積もりのあとにお客様から見送りの言葉が来たら失注・見送り。失注から日がたったものは消す', () => {
  const c3 = Object.assign({}, ctx, { refuseWords: ['今回は見送', 'お断り'] });
  const msgs = [
    M({ threadId: 'r1', date: '2026-11-10 10:00', externalDomains: 'minato.example', subject: 'お見積書/株式会社ミナト様', attachmentNames: '見積書.pdf' }),
    M({ threadId: 'r1', date: '2026-11-20 10:00', fromKind: '外部', externalDomains: 'minato.example', subject: 'Re: お見積書/株式会社ミナト様', snippet: '社内で検討しましたが、今回は見送ることになりました' }),
  ];
  const threads = J(g.quoteThreadsFromMails(msgs, c3));
  assert.strictEqual(threads[0].refuseDate, '2026-11-20');
  const T = (o) => Object.assign({ agency: '', subject: '見積', owner: '', rfc: '', requestRfc: '', domain: '', requestDate: '', refuseDate: '', refuseText: '' }, o);
  const res = J(g.buildQuotes(threads.concat([
    // ふだんのメールで届いたお断り（見積もりのメールには入っていない）
    T({ threadId: 'k', company: '株式会社カワベ', key: g.nameKey('株式会社カワベ'), quoteDate: '2026-11-01', lastQuoteDate: '2026-11-01', lastDate: '2026-11-01' }),
    // 失注から日がたったもの
    T({ threadId: 's', company: '株式会社ソラ', key: g.nameKey('株式会社ソラ'), quoteDate: '2026-05-01', lastQuoteDate: '2026-05-01', lastDate: '2026-05-01' }),
  ]), [], {
    today: '2026-12-02', expireDays: 90, keepLostDays: 90, quoteStages: [], lostStages: [], currentKeys: {}, yomiKeys: {}, orderDates: {},
    refusals: { [g.nameKey('株式会社カワベ')]: { date: '2026-11-05', text: 'お断り' } }
  }));
  const H = g.QUOTE_HEADER.map((h) => h.match(/\(([^)]+)\)/)[1]);
  const by = Object.fromEntries(res.rows.map((r) => [r[1], Object.fromEntries(H.map((k, i) => [k, r[i]]))]));
  assert.strictEqual(by['株式会社ミナト'].status, '失注・見送り');
  assert.match(by['株式会社ミナト'].lost_reason, /お断りのメール（「今回は見送」）/);
  assert.strictEqual(by['株式会社カワベ'].status, '失注・見送り');
  assert.ok(!by['株式会社ソラ'], '失注から90日を過ぎたら消す');
  assert.strictEqual(res.counts.refused, 2);
  assert.strictEqual(res.counts.lostOld, 1);
});

test('見積書を作った知らせだけの会社は、やり取りが決まった日数なければ「反応なし」で見送り。既存のお客様のまだ出していない依頼は「既存」で出す', () => {
  const T = (o) => Object.assign({ agency: '', owner: '', rfc: '', requestRfc: '', domain: '', requestDate: '' }, o);
  const threads = [
    // 知らせだけ・やり取りなし → 反応なし
    T({ threadId: 'n1', company: '株式会社ミナト', key: g.nameKey('株式会社ミナト'), subject: '【新規見積もり】株式会社ミナト様', quoteDate: '2026-10-20', lastQuoteDate: '2026-10-20', lastDate: '2026-10-20' }),
    // 知らせのあと、ふだんのメールでやり取りがある → 検討中のまま
    T({ threadId: 'n2', company: '株式会社カワベ', key: g.nameKey('株式会社カワベ'), subject: '【新規見積もり】株式会社カワベ様', quoteDate: '2026-10-20', lastQuoteDate: '2026-10-20', lastDate: '2026-10-20' }),
    // 知らせだけでも、まだ日数がたっていない → 検討中
    T({ threadId: 'n3', company: '株式会社ソラ', key: g.nameKey('株式会社ソラ'), subject: '【新規見積もり】株式会社ソラ様', quoteDate: '2026-11-25', lastQuoteDate: '2026-11-25', lastDate: '2026-11-25' }),
    // 先方とのやり取りで出した見積は、知らせの決まりは当てない（90日）
    T({ threadId: 'm1', company: '株式会社ヒカリ', key: g.nameKey('株式会社ヒカリ'), subject: '御見積書をお送りします', quoteDate: '2026-10-20', lastQuoteDate: '2026-10-20', lastDate: '2026-10-20' }),
    // 既存のお客様からの依頼（まだ出していない）と、既存のお客様に出した見積
    T({ threadId: 'e1', company: '株式会社ウミ', key: g.nameKey('株式会社ウミ'), subject: '来年度のお見積りのご依頼', requestDate: '2026-11-28', lastDate: '2026-11-28' }),
    T({ threadId: 'e2', company: '株式会社モリ', key: 'もり', subject: '御見積書', quoteDate: '2026-11-20', lastQuoteDate: '2026-11-20', lastDate: '2026-11-20' }),
  ];
  const res = J(g.buildQuotes(threads, [], {
    today: '2026-12-02', expireDays: 90, noticeWords: ['【新規見積もり】'], noticeDays: 30,
    activity: { [g.nameKey('株式会社カワベ')]: '2026-11-30 10:00' },
    currentKeys: { [g.nameKey('株式会社ウミ')]: true, もり: true },
  }));
  const H = g.QUOTE_HEADER.map((h) => h.match(/\(([^)]+)\)/)[1]);
  const by = Object.fromEntries(res.rows.map((r) => [r[1], Object.fromEntries(H.map((k, i) => [k, r[i]]))]));
  assert.strictEqual(by['株式会社ミナト'].status, '失注・見送り');
  assert.match(by['株式会社ミナト'].lost_reason, /^反応なし/);
  assert.strictEqual(by['株式会社ミナト'].lost_date, '2026-11-19');
  assert.strictEqual(by['株式会社カワベ'].status, '見積・検討中');
  assert.strictEqual(by['株式会社ソラ'].status, '見積・検討中');
  assert.strictEqual(by['株式会社ヒカリ'].status, '見積・検討中');
  assert.strictEqual(by['株式会社ウミ'].status, '見積依頼・未提出');
  assert.strictEqual(by['株式会社ウミ'].existing, '既存');
  assert.strictEqual(by['株式会社モリ'], undefined);
  assert.strictEqual(res.counts.noReply, 1);
  assert.strictEqual(res.counts.currentRequested, 1);
});
