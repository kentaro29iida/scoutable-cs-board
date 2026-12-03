// 振り分け（§16.2・§17.2）。架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const rules = g.routeRulesFrom([
  ['CSへ', 'エラー'], ['CSへ', 'ログイン'], ['CSへ', 'アカウント'], ['CSへ', '不達'],
  ['セールスへ', '見積'], ['セールスへ', '契約書'], ['セールスへ', '料金'],
  ['申込', '【利用申込書送付】'], ['申込', '【新規申込】'],
  ['CSへ（送信元）', 'info@form.example'],
  ['セールスへ（送信元）', 'lp.example'],
  ['対応不要（送信元）', 'no-reply@service.example'],
  ['フリーメール', 'freemail.example'],
  ['CSの署名', 'カスタマーサクセスチーム'],
]);
const members = [
  { email: 'cs1@ourco.jp', name: '山川花子', role: 'CS' },
  { email: 'cs2@ourco.jp', name: '海野太郎', role: 'CS' },
  { email: 'sales1@ourco.jp', name: '森田一郎', role: 'セールス' },
];
const agencies = g.buildAgencyIndex([['PS-0001', 'サンプル代理店', 'サンプル']]);
const ctx = {
  rules, members,
  csGroups: ['cs-team@ourco.jp'], salesGroups: ['sales-team@ourco.jp'],
  agencyByDomain: { 'agency.example': { id: 'PS-0001', name: 'サンプル代理店' } },
  companies: g.buildCompanyDictionary(['株式会社ミナト商事', '架空工業株式会社', 'サンプル代理店'], agencies),
};

let n = 0;
const T = (o) => Object.assign({ threadId: 't' + (++n), excludeReason: '', groups: 'sales-team@ourco.jp', externalDomains: '', lastExcerpt: '' }, o);
const M = (o) => Object.assign({ excluded: '', excerpt: '', fromName: '', groups: '' }, o);
const route = (threads, msgs) => Object.fromEntries(g.routeThreads(threads, msgs, ctx).map((r) => [r.threadId, JSON.parse(JSON.stringify(r))]));

test('会社名の辞書：代理店の名前は入れない。短い名前は法人格つきか「様」つきのときだけ当てる', () => {
  const keys = ctx.companies.map((c) => c.key);
  assert.ok(keys.includes('ミナト商事'));
  assert.ok(!keys.includes('サンプル代理店'));
  const dict = g.buildCompanyDictionary(['株式会社いつも', '株式会社サクセス', '株式会社ヒカリ'], agencies);
  assert.strictEqual(g.findCompanyInText('いつも大変お世話になっております。カスタマーサクセスチームです', dict), null);
  assert.strictEqual(g.findCompanyInText('株式会社ヒカリ 架空様 お世話になっております', dict).name, '株式会社ヒカリ');
  assert.strictEqual(g.findCompanyInText('ヒカリ様 お世話になっております', dict).name, '株式会社ヒカリ');
});

test('セールスのスレッドでも「エラー」は CS へ。担当は CS の署名から', () => {
  const t = T({ subject: 'Re: ご案内／ミナト商事様', starterKind: 'セールス', externalDomains: 'minato.example' });
  const msgs = [
    M({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', excerpt: 'ミナト商事 架空様 ご案内です' }),
    M({ threadId: t.threadId, date: '2026-12-01 10:00', fromEmail: 'a@minato.example', fromKind: '外部', excerpt: '送信時にエラーが出ました' }),
    M({ threadId: t.threadId, date: '2026-12-01 11:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: 'お世話になっております。カスタマーサクセスチームの海野でございます。' }),
  ];
  const r = route([t], msgs)[t.threadId];
  assert.strictEqual(r.route, 'CS');
  assert.match(r.reason, /エラー/);
  assert.strictEqual(r.company, '株式会社ミナト商事');
  assert.strictEqual(r.owner, '海野太郎');
});

test('CS のスレッドでも「見積」はセールスへ。両方あれば要確認', () => {
  const a = T({ subject: '継続のご確認', starterKind: 'CS', groups: 'cs-team@ourco.jp', externalDomains: 'kaku.example' });
  const b = T({ subject: '継続のご確認', starterKind: 'CS', groups: 'cs-team@ourco.jp', externalDomains: 'kaku.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'x@kaku.example', fromKind: '外部', excerpt: '架空工業です。見積をお願いします' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'x@kaku.example', fromKind: '外部', excerpt: '架空工業です。見積と、ログインできない件もお願いします' }),
  ];
  const r = route([a, b], msgs);
  assert.strictEqual(r[a.threadId].route, 'セールス');
  assert.strictEqual(r[b.threadId].route, '要確認');
});

test('申込の件名・お問い合わせフォーム・自動の通知・社内だけ', () => {
  const ap = T({ subject: '【利用申込書送付】ミナト商事株式会社', starterKind: '外部', externalDomains: 'agency.example' });
  const form = T({ subject: 'お問い合わせがありました', starterKind: '外部', externalDomains: 'form.example' });
  const auto = T({ subject: 'アカウント発行のお知らせ', starterKind: '自動', groups: 'cs-team@ourco.jp', externalDomains: 'minato.example' });
  const inner = T({ subject: '社内の連絡', starterKind: '社内' });
  const bounce = T({ subject: 'メール不達のお知らせ', starterKind: '社内', groups: 'cs-team@ourco.jp' });
  const msgs = [
    M({ threadId: ap.threadId, date: '2026-12-01 09:00', fromEmail: 'p@agency.example', fromKind: '外部' }),
    M({ threadId: form.threadId, date: '2026-12-01 09:00', fromEmail: 'info@form.example', fromKind: '外部', excerpt: 'お名前 架空 会社名 ミナト商事' }),
    M({ threadId: auto.threadId, date: '2026-12-01 09:00', fromEmail: 'no-reply@service.example', fromKind: '自動' }),
    M({ threadId: inner.threadId, date: '2026-12-01 09:00', fromEmail: 'admin@ourco.jp', fromKind: '社内', excerpt: '共有です' }),
    M({ threadId: bounce.threadId, date: '2026-12-01 09:00', fromEmail: 'admin@ourco.jp', fromKind: '社内', excerpt: '宛先不明で届きませんでした' }),
  ];
  const r = route([ap, form, auto, inner, bounce], msgs);
  assert.strictEqual(r[ap.threadId].route, '申込受付');
  assert.strictEqual(r[ap.threadId].agency, 'サンプル代理店');
  assert.strictEqual(r[form.threadId].route, 'CS');
  assert.strictEqual(r[auto.threadId].route, '対応不要');
  assert.strictEqual(r[inner.threadId].route, '対応不要');
  assert.strictEqual(r[bounce.threadId].route, 'CS', '件名の「不達」で CS へ');
});

test('こちらから送ったまま：送った側に置く。会社が特定できない外部のメールは要確認', () => {
  const sent = T({ subject: '資料のご案内', starterKind: 'セールス', externalDomains: 'other.example' });
  const unknown = T({ subject: 'ご相談', starterKind: '外部', groups: 'cs-team@ourco.jp', externalDomains: 'freemail.example' });
  const msgs = [
    M({ threadId: sent.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', excerpt: 'ご案内です' }),
    M({ threadId: unknown.threadId, date: '2026-12-01 09:00', fromEmail: 'someone@freemail.example', fromKind: '外部', excerpt: '使い方を教えてください' }),
  ];
  const r = route([sent, unknown], msgs);
  assert.strictEqual(r[sent.threadId].route, 'セールス');
  assert.match(r[sent.threadId].reason, /先方の返信待ち/);
  assert.strictEqual(r[sent.threadId].owner, '森田一郎');
  assert.match(r[sent.threadId].reason, /会社は特定できていない|先方の返信待ち/);
  assert.strictEqual(r[unknown.threadId].route, '要確認');
  assert.match(r[unknown.threadId].reason, /フリーメール.*会社が特定できない/);
});

test('社名で特定した会社のドメインを覚え、社名のないスレッドにも当てる', () => {
  const a = T({ subject: 'ミナト商事様 ご案内', starterKind: 'CS', groups: 'cs-team@ourco.jp', externalDomains: 'minato.example' });
  const b = T({ subject: 'Re: 先日の件', starterKind: '外部', groups: 'cs-team@ourco.jp', externalDomains: 'minato.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'cs1@ourco.jp', fromKind: 'CS' }),
    M({ threadId: b.threadId, date: '2026-12-01 10:00', fromEmail: 'y@minato.example', fromKind: '外部', excerpt: 'ありがとうございます' }),
  ];
  const r = route([a, b], msgs);
  assert.strictEqual(r[b.threadId].company, '株式会社ミナト商事');
  assert.match(r[b.threadId].companyBy, /ドメイン/);
  assert.strictEqual(r[b.threadId].route, 'CS');
});

test('確認シートの集計：一致率と要確認の割合', () => {
  const rows = [
    ['t1', '', '', '', '', 'CS', '', '合っている', '', ''],
    ['t2', '', '', '', '', 'セールス', '', '違う', 'CS', ''],
    ['t3', '', '', '', '', '要確認', '', '合っている', '', ''],
    ['t4', '', '', '', '', 'CS', '', '', '', ''],
  ];
  const s = JSON.parse(JSON.stringify(g.summarizeRouteCheck_(rows)));
  assert.deepStrictEqual(s, { total: 4, labeled: 3, agree: 2, check: 1, mistakes: { 'セールス → CS': 1 } });
});

test('セールスが始めて CS が引き継いで送ったスレッドは、先方の返信待ちとして CS に置く', () => {
  const t = T({ subject: 'お申込みの御礼／ミナト商事様', starterKind: 'セールス', externalDomains: 'minato.example' });
  const msgs = [
    M({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス' }),
    M({ threadId: t.threadId, date: '2026-12-01 10:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: 'カスタマーサクセスチーム山川です。アカウントを発行しました' }),
  ];
  const r = route([t], msgs)[t.threadId];
  assert.strictEqual(r.route, 'CS');
  assert.strictEqual(r.owner, '山川花子');
});

test('会社のドメインからなら、会社が特定できなくても行き先はそのまま（見込み客のことがある）', () => {
  const t = T({ subject: 'ご提案の件', starterKind: 'セールス', externalDomains: 'prospect.example' });
  const msgs = [M({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'p@prospect.example', fromKind: '外部', excerpt: '料金を教えてください' })];
  const r = route([t], msgs)[t.threadId];
  assert.strictEqual(r.route, 'セールス');
  assert.match(r.reason, /会社は特定できていない/);
});

test('LP の問い合わせ通知（自動の送信元でも）はセールスへ', () => {
  const t = T({ subject: '問い合わせがありました #1', starterKind: '自動' });
  const msgs = [M({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'noreply@lp.example', fromKind: '自動', excerpt: 'お問い合わせ内容' })];
  assert.strictEqual(route([t], msgs)[t.threadId].route, 'セールス');
});

test('代理店が始め、両方のグループに届いたスレッドは、こちらから返信した側に置く', () => {
  const t = T({ subject: 'Re: お申込みに関して', starterKind: '外部', groups: 'cs-team@ourco.jp、sales-team@ourco.jp', externalDomains: 'agency.example' });
  const msgs = [
    M({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'p@agency.example', fromKind: '外部', excerpt: 'ミナト商事様の件です' }),
    M({ threadId: t.threadId, date: '2026-12-01 10:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: 'カスタマーサクセスチームの山川です' }),
    M({ threadId: t.threadId, date: '2026-12-01 11:00', fromEmail: 'p@agency.example', fromKind: '外部', excerpt: '承知しました' }),
  ];
  const r = route([t], msgs)[t.threadId];
  assert.strictEqual(r.route, 'CS');
  assert.match(r.reason, /CSが返信しているスレッド/);
});

test('人の直し：項目ごとにいちばん新しい直しを当てる。理由は自動のまま、何度当てても同じ', () => {
  const fixes = g.latestRouteFixes([
    ['2026-12-01 10:00:00', 'x1', '行き先', 'セールス', '山川花子', '画面から'],
    ['2026-12-01 11:00:00', 'x1', '行き先', 'CS', '海野太郎', '画面から'],
    ['2026-12-01 10:30:00', 'x1', '会社', '株式会社ミナト商事', '山川花子', '画面から'],
    ['2026-12-01 10:40:00', 'x1', '担当', '海野太郎', '山川花子', '画面から'],
  ]);
  const base = { threadId: 'x1', route: '要確認', reason: 'CS かセールスか決められない', company: '', companyBy: '', owner: '' };
  const once = J(g.applyRouteFix(base, fixes.x1));
  assert.strictEqual(once.route, 'CS');
  assert.strictEqual(once.company, '株式会社ミナト商事');
  assert.strictEqual(once.companyBy, '人が決めた');
  assert.strictEqual(once.owner, '海野太郎');
  assert.strictEqual(once.reason, 'CS かセールスか決められない');
  assert.strictEqual(once.fixed, '行き先（海野太郎）、会社（山川花子）、担当（山川花子）');
  assert.deepStrictEqual(J(g.applyRouteFix(once, fixes.x1)), once);
  assert.strictEqual(J(g.applyRouteFix(base, undefined)).fixed, '');
});

test('人が決めたドメインは、文中の社名より先に使う。会社を空にすると忘れる', () => {
  const known = g.knownDomainsFrom([
    ['2026-12-01 10:00:00', 'Kaku.example', '架空工業株式会社', '山川花子', 'x'],
    ['2026-12-01 10:00:00', 'old.example', '株式会社ミナト商事', '山川花子', 'x'],
    ['2026-12-02 10:00:00', 'old.example', '', '山川花子', 'x'],
  ]);
  assert.deepStrictEqual(J(known), { 'kaku.example': '架空工業株式会社' });
  const t = T({ subject: 'ミナト商事様の件', externalDomains: 'kaku.example' });
  const msgs = [M({ threadId: t.threadId, date: '2026-12-01 10:00', fromEmail: 'a@kaku.example', fromKind: '外部', excerpt: 'ログインできません' })];
  const r = g.routeThreads([t], msgs, Object.assign({}, ctx, { knownDomains: known }))[0];
  assert.strictEqual(r.company, '架空工業株式会社');
  assert.match(r.companyBy, /人が決めたドメイン（kaku\.example）/);
});

test('直してよい人：CS・管理者はすべて、セールスはセールスと要確認だけ、見るだけは直せない', () => {
  assert.strictEqual(g.canFixRoute('CS', '対応不要'), true);
  assert.strictEqual(g.canFixRoute('セールス', '要確認'), true);
  assert.strictEqual(g.canFixRoute('セールス', 'CS'), false);
  assert.strictEqual(g.canFixRoute('見るだけ', 'セールス'), false);
});

test('署名などの手がかり：辞書の会社 → 未登録の会社（先方 → 件名 → こちらの宛名）。自社名・代理店は使わない', () => {
  const c2 = Object.assign({}, ctx, {
    rules: Object.assign({}, rules, { '会社名にしない言葉': ['OURCO', 'スカウタブル'] }),
    agencyIndex: g.buildAgencyIndex([['PS-0001', 'サンプル代理店', 'サンプル']]),
  });
  // 1. 署名に辞書の会社（抜粋にはない）
  const a = T({ subject: 'ログインについて', externalDomains: 'kaku.example', groups: 'cs-team@ourco.jp' });
  // 2. 辞書にない見込み客：先方の名乗り
  const b = T({ subject: 'Re: お打ち合わせ', externalDomains: 'kakuup.example' });
  // 3. こちらが送っただけ：宛名の法人格つきの名前（自社の署名は使わない）
  const c = T({ subject: '資料ダウンロードありがとうございます', externalDomains: 'tomorrow.example' });
  // 4. 代理店だけわかる
  const d = T({ subject: 'ご質問', externalDomains: 'agency.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'x@kaku.example', fromKind: '外部', excerpt: 'ログインできません', companyHints: '架空工業株式会社' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', excerpt: 'ご案内です', companyHints: '株式会社OURCO' }),
    M({ threadId: b.threadId, date: '2026-12-01 10:00', fromEmail: 'y@kakuup.example', fromKind: '外部', excerpt: 'カクウアップの杉山です', companyHints: 'カクウアップ' }),
    M({ threadId: c.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', excerpt: '株式会社トゥモロー架空 川西様', companyHints: '株式会社トゥモロー架空、株式会社OURCO、スカウタブル' }),
    M({ threadId: d.threadId, date: '2026-12-01 09:00', fromEmail: 'z@agency.example', fromKind: '外部', excerpt: 'サンプル代理店の佐藤です', companyHints: 'サンプル代理店' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b, c, d], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].company, '架空工業株式会社');
  assert.match(r[a.threadId].companyBy, /署名など/);
  assert.strictEqual(r[b.threadId].company, 'カクウアップ');
  assert.match(r[b.threadId].companyBy, /未登録/);
  assert.strictEqual(r[c.threadId].company, '株式会社トゥモロー架空');
  assert.strictEqual(r[d.threadId].company, 'サンプル代理店');
  assert.match(r[d.threadId].companyBy, /代理店/);
});

test('会社名の手がかり：署名・名乗り・フォームの会社名・法人格つき。決まり文句や区切り線は拾わない', () => {
  const names = (t) => J(g.companyHints(t).map((h) => h.name));
  assert.deepStrictEqual(names('お世話になっております。\n株式会社架空製作所の木村です。\n─── 株式会社 架空製作所 ───'),
    ['株式会社架空製作所', '株式会社架空製作所の木村']);
  assert.deepStrictEqual(names('海野様 お世話になっております。 架空製紙 吉村です。'), ['架空製紙']);
  assert.deepStrictEqual(names('架空ウェブ株式会社 高岩様 お世話になっております。'), ['架空ウェブ株式会社']);
  assert.deepStrictEqual(names('お名前 山田\n会社名 株式会社カクウ\nご利用媒体名 なし'), ['株式会社カクウ']);
  assert.deepStrictEqual(names('アサヒカクウ様ですが、終了が決まりました'), ['アサヒカクウ']);
  assert.deepStrictEqual(names('貴社のご担当者様 弊社株式会社にて'), []);
});

test('会社名の手がかり：英字の社名が空白をはさんで続く形（「株式会社Ｘ Ｙ様」）は1つの名前にする', () => {
  const names = (t) => J(g.companyHints(t).map((h) => h.name));
  // うしろが「様」「御中」・行の終わり・閉じかっこのとき
  assert.deepStrictEqual(names('【二次代理店登録新規申込】株式会社サンプル代理店様経由・株式会社KAKUU Partners様'),
    ['株式会社サンプル代理店', '株式会社KAKUU Partners']);
  assert.deepStrictEqual(names('株式会社 KAKUU Partners 御中'), ['株式会社KAKUU Partners']);
  assert.deepStrictEqual(names('株式会社KAKUU Partners御中'), ['株式会社KAKUU Partners']);
  assert.deepStrictEqual(names('お世話になっております。\n株式会社KAKUU Global Works\n営業部'), ['株式会社KAKUU Global Works']);
  assert.deepStrictEqual(names('【ご請求】（株式会社KAKUU X）'), ['株式会社KAKUU X']);
  // うしろに文が続くとき・人の名前が続くときは、これまでどおり最初の言葉まで（媒体名や人の名前を巻き込まない）
  assert.deepStrictEqual(names('株式会社KAKUU OfferBox のご利用について'), ['株式会社KAKUU']);
  assert.deepStrictEqual(names('株式会社ミナト 山田様'), ['株式会社ミナト']);
  // 空白のある書き方と、ない書き方は同じ照合キーになる
  assert.strictEqual(g.nameKey('株式会社KAKUU Partners'), g.nameKey('株式会社KAKUUPartners'));
});

test('手がかりの取り違えを防ぐ：自社名で始まる名前・人の名前つき・漢字だけの言葉・サービスのドメイン・法人格のない短い名前', () => {
  const c2 = Object.assign({}, ctx, {
    rules: Object.assign({}, rules, { '会社名にしない言葉': ['OURCO'], 'CSへ（送信元）': ['info@form.example'] }),
    companies: g.buildCompanyDictionary(['hash', '株式会社ミナト商事'], {}),
  });
  const a = T({ subject: 'ご入金日について', externalDomains: 'x.example' });
  const b = T({ subject: 'エラーについて', externalDomains: 'kakuni.example' });
  const c = T({ subject: 'ご質問', externalDomains: 'y.example' });
  const d = T({ subject: 'https://example.com/#hash の件', externalDomains: 'z.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', excerpt: '架空様', companyHints: '株式会社OURCOの山川、株式会社OURCO海野' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'p@kakuni.example', fromKind: '外部', excerpt: 'エラーです', companyHints: '株式会社カクウニの相澤' }),
    M({ threadId: c.threadId, date: '2026-12-01 09:00', fromEmail: 'q@y.example', fromKind: '外部', excerpt: '質問です', companyHints: '参加者' }),
    M({ threadId: d.threadId, date: '2026-12-01 09:00', fromEmail: 'r@z.example', fromKind: '外部', excerpt: 'URL を開けません' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b, c, d], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].company, '');
  assert.strictEqual(r[b.threadId].company, '株式会社カクウニ');
  assert.strictEqual(r[c.threadId].company, '');
  assert.strictEqual(r[d.threadId].company, '');
  // フォームのサービスのドメインは、会社のドメインとして覚えない
  const e1 = T({ subject: '株式会社ミナト商事 からのお問い合わせ', externalDomains: 'form.example' });
  const e2 = T({ subject: 'お問い合わせ', externalDomains: 'form.example' });
  const r2 = g.routeThreads([e1, e2], [
    M({ threadId: e1.threadId, date: '2026-12-01 09:00', fromEmail: 'info@form.example', fromKind: '外部', excerpt: '' }),
    M({ threadId: e2.threadId, date: '2026-12-01 10:00', fromEmail: 'info@form.example', fromKind: '外部', excerpt: '' }),
  ], c2);
  assert.strictEqual(r2[0].company, '株式会社ミナト商事');
  assert.strictEqual(r2[1].company, '');
});

test('担当が決まらないとき：同じ会社のほかのやり取りで返信した人 → （セールスは）Zoho 商談の担当', () => {
  const c2 = Object.assign({}, ctx, { dealOwners: { '架空工業': '森田一郎' } });
  const old = T({ subject: 'ミナト商事様 アカウントの件', groups: 'cs-team@ourco.jp', externalDomains: 'minato.example' });
  const now = T({ subject: '【休止・解約申請】株式会社ミナト商事', groups: 'cs-team@ourco.jp' });
  const sales = T({ subject: '架空工業株式会社様 見積のご依頼', externalDomains: 'kaku.example' });
  const msgs = [
    M({ threadId: old.threadId, date: '2026-11-20 10:00', fromEmail: 'a@minato.example', fromKind: '外部', excerpt: 'ログインできません' }),
    M({ threadId: old.threadId, date: '2026-11-20 11:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: 'カスタマーサクセスチームの山川でございます' }),
    M({ threadId: now.threadId, date: '2026-12-01 10:00', fromEmail: 'form@ourco.jp', fromKind: '社内', excerpt: 'アカウントの解約の申請がありました' }),
    M({ threadId: sales.threadId, date: '2026-12-01 10:00', fromEmail: 'b@kaku.example', fromKind: '外部', excerpt: '見積をお願いします' }),
  ];
  const r = Object.fromEntries(g.routeThreads([old, now, sales], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[now.threadId].route, 'CS');
  assert.strictEqual(r[now.threadId].owner, '山川花子');
  assert.match(r[now.threadId].ownerBy, /同じ会社のほかのやり取り/);
  assert.strictEqual(r[sales.threadId].owner, '森田一郎');
  assert.strictEqual(r[sales.threadId].ownerBy, 'Zoho 商談の担当');
});

test('フォームの通知（自動）の「company」欄から会社名を出す', () => {
  const hints = J(g.companyHints('You have a new response in\n\ncompany\n\n株式会社カクウハウジング\n\naddress\n\n架空県').map((h) => h.name));
  assert.strictEqual(hints[0], '株式会社カクウハウジング');
  const t = T({ subject: '【スカウタブル】無料トライアルにお申し込みがありました #1' });
  const r = g.routeThreads([t], [M({ threadId: t.threadId, date: '2026-12-01 10:00', fromEmail: 'noreply@lp.example', fromKind: '自動',
    excerpt: 'You have a new response in', companyHints: hints.join('、') })], ctx)[0];
  assert.strictEqual(r.company, '株式会社カクウハウジング');
});

test('ドメインから会社：本文のメールアドレスで覚える・英字の名前・カタカナの読み（推定）', () => {
  const c2 = Object.assign({}, ctx, { companies: g.buildCompanyDictionary(['株式会社ミナト商事', 'KAKUTEC株式会社', 'カクウリアル株式会社'], {}) });
  // フォームの通知：本文に会社名とメールアドレス → そのドメインを覚え、同じドメインの別スレッドに使う
  const form = T({ subject: '【休止・解約申請】株式会社ミナト商事', groups: 'cs-team@ourco.jp' });
  const other = T({ subject: 'ご相談', externalDomains: 'minato-s.example' });
  const latin = T({ subject: 'ご質問', externalDomains: 'kakutec.co.jp' });
  const kana = T({ subject: 'ご質問', externalDomains: 'kakuureal.co.jp' });
  const msgs = [
    M({ threadId: form.threadId, date: '2026-12-01 09:00', fromEmail: 'form@ourco.jp', fromKind: '社内', excerpt: '■ メールアドレス taro@minato-s.example ■ 導入企業名 株式会社ミナト商事' }),
    M({ threadId: other.threadId, date: '2026-12-01 10:00', fromEmail: 'jiro@minato-s.example', fromKind: '外部', excerpt: 'アカウントの件です' }),
    M({ threadId: latin.threadId, date: '2026-12-01 10:00', fromEmail: 'a@kakutec.co.jp', fromKind: '外部', excerpt: 'アカウントの件です' }),
    M({ threadId: kana.threadId, date: '2026-12-01 10:00', fromEmail: 'b@kakuureal.co.jp', fromKind: '外部', excerpt: 'アカウントの件です' }),
  ];
  const r = Object.fromEntries(g.routeThreads([form, other, latin, kana], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[other.threadId].company, '株式会社ミナト商事');
  assert.match(r[other.threadId].companyBy, /ドメイン（minato-s\.example）/);
  assert.strictEqual(r[latin.threadId].company, 'KAKUTEC株式会社');
  assert.match(r[latin.threadId].companyBy, /英字/);
  assert.strictEqual(r[kana.threadId].company, 'カクウリアル株式会社');
  assert.match(r[kana.threadId].companyBy, /読み（推定）/);
  // 読みの子音が少ない（取り違えやすい）ドメインは使わない
  assert.strictEqual(g.companyByDomainName('kaku.co.jp', c2.companies), null);
});

test('担当：名字のすぐ後の名乗り（署名の言葉なし）と、先方のメールの宛名', () => {
  const a = T({ subject: 'サーバーの件', groups: 'cs-team@ourco.jp', externalDomains: 'kaku.example' });
  const b = T({ subject: 'ログインの件', groups: 'cs-team@ourco.jp', externalDomains: 'kaku2.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: 'お世話になっております。カスタマーサクセス海野です。サーバーの件' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'x@kaku2.example', fromKind: '外部', excerpt: '山川様 お世話になっております。ログインできました' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b], msgs, ctx).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].owner, '海野太郎');
  assert.strictEqual(r[b.threadId].owner, '山川花子');
  assert.strictEqual(r[b.threadId].ownerBy, '先方のメールの宛名');
});

test('辞書にない会社として、ひらがなの入った名前は出さない', () => {
  const t = T({ subject: 'ご連絡', externalDomains: 'zz.example' });
  const r = g.routeThreads([t], [M({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'z@zz.example', fromKind: '外部',
    excerpt: 'ご連絡です', companyHints: '参加者は株式会社' })], ctx)[0];
  assert.strictEqual(r.company, '');
});

test('担当の終了日を過ぎた人には、新しく担当を振らない', () => {
  const c2 = Object.assign({}, ctx, { today: '2027-01-05',
    members: ctx.members.map((m) => (m.name === '海野太郎' ? Object.assign({}, m, { until: '2026-12-31' }) : m)) });
  const t = T({ subject: 'サーバーの件', groups: 'cs-team@ourco.jp', externalDomains: 'kaku.example' });
  const msgs = [M({ threadId: t.threadId, date: '2027-01-04 09:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: 'カスタマーサクセスチームの海野でございます' })];
  // 海野さんは終了日を過ぎたので、ほかの CS に順番に割り振る
  const after = g.routeThreads([t], msgs, c2)[0];
  assert.strictEqual(after.owner, '山川花子');
  assert.strictEqual(after.ownerBy, '順番に割り振り');
  assert.strictEqual(g.routeThreads([t], msgs, Object.assign({}, c2, { today: '2026-12-30' }))[0].owner, '海野太郎');
});

test('会社名の手がかり：転送・引用の部分（お客様の署名）からも拾う。自分の書いた部分が先', () => {
  const body = '転送です\n株式会社OURCO 山川\n\n---------- Forwarded message ---------\nFrom: 架空 <a@kaku.example>\n\nお世話になっております。\n架空空調株式会社の架空です。\n';
  assert.deepStrictEqual(J(g.bodyCompanyHints(body, 8)), ['株式会社OURCO', '架空空調株式会社']);
});

test('担当：グループのアドレスから送った CS は署名のあたりで見分ける。不達の知らせは本文のアドレスのドメインで会社を探す', () => {
  const c2 = Object.assign({}, ctx, { companies: g.buildCompanyDictionary(['KAKUTEC株式会社'], {}) });
  const a = T({ subject: '稼働開始のご案内', groups: 'cs-team@ourco.jp', externalDomains: 'kaku.example' });
  const b = T({ subject: 'メール不達：宛先不明', groups: 'cs-team@ourco.jp' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', excerpt: '本日より稼働開始です',
        signature: '引き続きよろしくお願いいたします。 スカウタブル カスタマーサクセスチーム 海野 太郎' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'notice@ourco.jp', fromKind: '社内', excerpt: 'アカウントの不達です。失敗した宛先:saiyou@kakutec.co.jp' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].owner, '海野太郎');
  assert.strictEqual(r[a.threadId].ownerBy, 'このスレッドで返信した人');
  assert.strictEqual(r[b.threadId].company, 'KAKUTEC株式会社');
});

test('フォームの会社名：引用の印とかっこ以降を落とす', () => {
  assert.strictEqual(J(g.companyHints('> 会社名 >> 株式会社カクウ採用(カクウ代理店(株)'))[0].name, '株式会社カクウ採用');
});

test('件名で対応不要（フォームの控え・お知らせなど）。申込より先に見る', () => {
  const c2 = Object.assign({}, ctx, { rules: Object.assign({}, rules, { '対応不要（件名）': ['【休止・解約申請】', '機能説明会'] }) });
  const a = T({ subject: '【休止・解約申請】株式会社ミナト商事', groups: 'cs-team@ourco.jp' });
  const b = T({ subject: '【架空媒体】機能説明会のご案内', externalDomains: 'media.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'form@ourco.jp', fromKind: '社内', excerpt: 'フォームが送信されました。アカウントの解約' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'info@media.example', fromKind: '外部', excerpt: 'ログイン方法の説明会のご案内です' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].route, '対応不要');
  assert.match(r[a.threadId].reason, /【休止・解約申請】/);
  assert.strictEqual(r[a.threadId].company, '株式会社ミナト商事', '会社は今までどおり特定する（受注シートへの反映の確認に使う）');
  assert.strictEqual(r[b.threadId].route, '対応不要');
});

test('件名で対応不要でも、こちらのお知らせに先方が返信したら、ふつうのやり取りにする', () => {
  const c2 = Object.assign({}, ctx, { rules: Object.assign({}, rules, { '対応不要（件名）': ['資料ダウンロードありがとうございます'] }) });
  const a = T({ subject: '【架空】資料ダウンロードありがとうございます', externalDomains: 'minato.example' });
  const b = T({ subject: 'Re: 【架空】資料ダウンロードありがとうございます', externalDomains: 'kawabe.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'sales@ourco.jp', fromKind: 'セールス', excerpt: '資料のダウンロードありがとうございます' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'sales@ourco.jp', fromKind: 'セールス', excerpt: '資料のダウンロードありがとうございます' }),
    M({ threadId: b.threadId, date: '2026-12-01 10:00', fromEmail: 'jinji@kawabe.example', fromKind: '外部', excerpt: '料金について教えてください' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].route, '対応不要');
  assert.notStrictEqual(r[b.threadId].route, '対応不要');
});

test('会社が読めないとき：相手が代理店（ドメイン・文中の名前・終わりの1文字の書き間違い）なら代理店の名前を会社にする', () => {
  const ag2 = g.buildAgencyIndex([['PS-0001', 'サンプル代理店', 'サンプル'], ['PS-0002', 'ハヤテクリエイティブ', '']]);
  const c2 = Object.assign({}, ctx, { agencyIndex: ag2 });
  const a = T({ subject: '請求書の送付先について', externalDomains: 'agency.example' });
  const b = T({ subject: '請求書の送付先について', externalDomains: 'other-agency.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', externalDomains: 'agency.example', excerpt: '請求書の送付先を変更します' }),
    M({ threadId: b.threadId, date: '2026-12-01 09:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', externalDomains: 'other-agency.example', excerpt: 'ハヤテクリエイティ山田様 お世話になっております' }),
  ];
  const r = Object.fromEntries(g.routeThreads([a, b], msgs, c2).map((x) => [x.threadId, x]));
  assert.strictEqual(r[a.threadId].company, 'サンプル代理店');
  assert.strictEqual(r[b.threadId].company, 'ハヤテクリエイティブ', '「ハヤテクリエイティ」の書き間違いでも当てる');
  assert.match(r[b.threadId].companyBy, /代理店/);
});

test('フォームの通知の会社名欄は、法人格がなくても会社にする。代理店の英字の名前は単語のときだけ当てる', () => {
  const a = T({ subject: '【スカウタブル】問い合わせがありました #9', externalDomains: '' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'noreply@form.example', fromKind: '自動',
        excerpt: 'You have a new response. company ミナト電力サービス Name 山田 太郎', companyHints: 'ミナト電力サービス' }),
  ];
  const r = g.routeThreads([a], msgs, ctx)[0];
  assert.strictEqual(r.company, 'ミナト電力サービス');
  const ag3 = g.buildAgencyIndex([['PS-0003', 'Yell', '']]);
  assert.strictEqual(g.agencyInText('Yellow の件で', ag3), null);
  assert.strictEqual(g.agencyInText('yell 様の件で', ag3).name, 'Yell');
});

test('送り主の表示名の会社名を使う。代理店の表示名なら代理店の名前にする（書き出しの「サポート様」などは会社にしない）', () => {
  const ag2 = g.buildAgencyIndex([['PS-0001', 'サンプル代理店', 'サンプル'], ['PS-0004', 'ハヤテ・パートナーズ', '']]);
  const c2 = Object.assign({}, ctx, {
    agencyIndex: ag2, rules: Object.assign({}, rules, { '会社名にしない言葉': (rules['会社名にしない言葉'] || []).concat(['サポート']) })
  });
  const a = T({ subject: 'RE: 【スカウタブル】エラー発生', externalDomains: 'hayate-p.example', groups: 'cs-team@ourco.jp' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'yamada@hayate-p.example', fromName: 'ハヤテパートナーズ株式会社　山田', fromKind: '外部',
        externalDomains: 'hayate-p.example', excerpt: 'お世話になっております。 サポート様 下記が届いておりますが', companyHints: 'サポート' }),
  ];
  const r = g.routeThreads([a], msgs, c2)[0];
  assert.strictEqual(r.company, 'ハヤテ・パートナーズ');
});

test('不達の知らせで抜粋の終わりにアドレスが切れていても、人が決めたドメインの先頭と合えば会社にする', () => {
  const c2 = Object.assign({}, ctx, { knownDomains: { 'kakuu-shoji.example': '架空工業株式会社' } });
  const a = T({ subject: '【スカウタブル】メール不達:宛先不明', groups: 'cs-team@ourco.jp' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'notice@ourco.jp', fromKind: '社内',
        excerpt: 'メール不達について確認をお願いします。 失敗した宛先:a.yamada@kakuu-shoji…' }),
  ];
  const r = g.routeThreads([a], msgs, c2)[0];
  assert.strictEqual(r.company, '架空工業株式会社');
  assert.match(r.companyBy, /抜粋で途中まで/);
});

test('CS とセールスの話題が混ざっていても、こちらがもう返信していれば、最後に返信した側に置く', () => {
  const a = T({ subject: '継続とログインの件', starterKind: '外部', groups: 'cs-team@ourco.jp,sales-team@ourco.jp', externalDomains: 'kaku.example' });
  const msgs = [
    M({ threadId: a.threadId, date: '2026-12-01 09:00', fromEmail: 'x@kaku.example', fromKind: '外部', excerpt: '架空工業です。見積と、ログインできない件もお願いします' }),
    M({ threadId: a.threadId, date: '2026-12-01 10:00', fromEmail: 'cs1@ourco.jp', fromKind: 'CS', excerpt: 'ログインの件はこちらで確認します' }),
    M({ threadId: a.threadId, date: '2026-12-01 11:00', fromEmail: 'x@kaku.example', fromKind: '外部', excerpt: 'ありがとうございます。見積の件も引き続きお願いします' }),
  ];
  const r = route([a], msgs);
  assert.strictEqual(r[a.threadId].route, 'CS');
  assert.match(r[a.threadId].reason, /混ざっている。最後に返信した CS へ/);
});

test('フォームからの営業メール：言葉があれば対応不要。検討中のチェック・取り扱いの相談・返信済みは残す', () => {
  const rules2 = g.routeRulesFrom([
    ['CSへ（送信元）', 'info@form.example'], ['セールスへ（送信元）', 'lp.example'], ['セールスへ', '見積'],
    ['営業メールの言葉', '突然のご連絡'], ['営業メールの言葉', '相互リンク'],
    ['営業メールにしない言葉', '検討中'], ['営業メールにしない言葉', '取り扱'],
  ]);
  const ctx2 = Object.assign({}, ctx, { rules: rules2 });
  const run = (threads, msgs) => Object.fromEntries(g.routeThreads(threads, msgs, ctx2).map((r) => [r.threadId, J(r)]));
  const lp = (text, o) => {
    const t = T({ subject: '問い合わせがありました #' + (n + 1), starterKind: '自動' });
    return { t, m: M(Object.assign({ threadId: t.threadId, date: '2026-12-01 09:00', fromEmail: 'noreply@lp.example', fromKind: '自動',
      excerpt: 'New response', ownText: 'New response form1 of サンプルLP. company 架空広告株式会社 Name 架空 次郎 ' + text }, o)) };
  };
  const pitch = lp('Checkbox その他 Message 突然のご連絡失礼いたします。弊社は広告運用の会社です。');
  const considering = lp('Checkbox 新卒採用で検討中 Message 突然のご連絡失礼いたします。料金を知りたいです。');
  const partner = lp('Checkbox その他 Message 突然のご連絡失礼いたします。弊社でも取り扱えないかのご相談です。');
  const plain = lp('Checkbox その他 Message サービスの詳細を伺いたいです。');
  // 自分の書いた部分がない行（前に取り込んだメール）は、抜粋で見る
  const old = lp('', { ownText: '', excerpt: 'New response Checkbox その他 Message 相互リンクのお願いです' });
  // セールスがそのスレッドで返信していれば、やり取りが始まっているので残す
  const replied = lp('Checkbox その他 Message 突然のご連絡失礼いたします。');
  const reply = M({ threadId: replied.t.threadId, date: '2026-12-01 10:00', fromEmail: 'sales1@ourco.jp', fromKind: 'セールス', excerpt: 'ご連絡ありがとうございます' });
  const all = [pitch, considering, partner, plain, old, replied];
  const r = run(all.map((x) => x.t), all.map((x) => x.m).concat([reply]));
  assert.strictEqual(r[pitch.t.threadId].route, '対応不要');
  assert.match(r[pitch.t.threadId].reason, /^フォームからの営業メール（「突然のご連絡」）/);
  assert.strictEqual(r[considering.t.threadId].route, 'セールス');
  assert.strictEqual(r[partner.t.threadId].route, 'セールス');
  assert.strictEqual(r[plain.t.threadId].route, 'セールス');
  assert.strictEqual(r[old.t.threadId].route, '対応不要');
  assert.match(r[old.t.threadId].reason, /相互リンク/);
  assert.strictEqual(r[replied.t.threadId].route, 'セールス');

  // 1つのスレッドにフォームの通知が2通：片方がふつうの問い合わせなら残す。両方とも営業メールなら対応不要
  const cs = (id, text) => M({ threadId: id, date: '2026-12-01 09:00', fromEmail: 'info@form.example', fromKind: '外部', excerpt: text, ownText: text });
  const mixed = T({ subject: 'お問い合わせがありました', starterKind: '外部', groups: 'cs-team@ourco.jp' });
  const both = T({ subject: 'お問い合わせがありました', starterKind: '外部', groups: 'cs-team@ourco.jp' });
  const r2 = run([mixed, both], [
    cs(mixed.threadId, '会社名 架空広告株式会社 お問い合せ内容 突然のご連絡失礼いたします。'), cs(mixed.threadId, '会社名 株式会社ミナト商事 お問い合せ内容 ログインできません'),
    cs(both.threadId, '会社名 架空広告株式会社 お問い合せ内容 突然のご連絡失礼いたします。'), cs(both.threadId, '会社名 架空制作株式会社 お問い合せ内容 相互リンクのお願い'),
  ]);
  assert.strictEqual(r2[mixed.threadId].route, 'CS');
  assert.strictEqual(r2[both.threadId].route, '対応不要');

  // フォームではないメールは、同じ言葉があっても変わらない。「営業メールの言葉」の設定がなければ、これまでどおり
  const direct = T({ subject: 'お見積りのお願い', starterKind: '外部', externalDomains: 'client.example' });
  const dm = M({ threadId: direct.threadId, date: '2026-12-01 09:00', fromEmail: 'a@client.example', fromKind: '外部', excerpt: '突然のご連絡失礼いたします。見積をお願いします' });
  assert.strictEqual(run([direct], [dm])[direct.threadId].route, 'セールス');
  assert.strictEqual(route([pitch.t], [pitch.m])[pitch.t.threadId].route, 'セールス');
  assert.strictEqual(g.salesPitchWord([pitch.m], rules), '');
});
