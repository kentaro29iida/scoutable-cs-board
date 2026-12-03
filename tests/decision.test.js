// 決定報告の読み取りと受注シートとの照合（§17.3・§18.2・§18.3）。架空の会社・架空の投稿だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const headingRules = [['トライアル受注', 'トライアル'], ['正規受注', '本契約'], ['新規受注', '本契約'], ['けいぞく受注', '延長の候補'],
  ['ついか受注', '延長か新規かを判定'], ['単価UP', '延長'], ['for AGENT', '取り込まない']].map(([pattern, type]) => ({ pattern, type }));
const aliases = [['会社', '会社名'], ['会社', '企業名'], ['会社', '運用者'], ['利用企業', 'エンド'], ['利用企業', '利用形態'],
  ['代理店', '経由'], ['代理店', '代理店'], ['媒体', '媒体'], ['金額', '月額'], ['金額', '受注売上'], ['期間', '山川用'],
  ['期間', '利用期間'], ['期間', '申込時開始日'], ['オンボ', 'オンボ']].map(([field, alias]) => ({ field, alias }));
const ctx = { headingRules, aliases };

test('見出しの種類：設定の下にある、より詳しい見出しを採る', () => {
  assert.strictEqual(g.decisionKind('【スカウタブル(for人事) 正規受注】単価UP', headingRules), '延長');
  assert.strictEqual(g.decisionKind('【スカウタブル(for 人事)けいぞく/ついか受注】', headingRules), '延長か新規かを判定');
  assert.strictEqual(g.decisionKind('【スカウタブル（for 人事）新規受注】', headingRules), '本契約');
});

test('1つの投稿に2件、内部利用のエンド、日本語の日付、自動更新', () => {
  const text = [
    '【スカウタブル(for人事) 正規受注】　※内部利用', '運用者：株式会社サンプル代理店', '利用形態：内部利用（エンド：株式会社ミナト商事）',
    '媒体：OfferBox', '月額：18,900円', '', '山川用：2026/11/27～2027/5/26　※自動更新無し', '', '',
    '【スカウタブル(for人事) 正規受注】　※再販', '会社名：架空工業株式会社', '媒体：dodaダイレクト', '月額：21,000円', '経由：テストA',
    '山川用：2026年11月30日～2027年2月28日　※自動更新無し',
  ].join('\n');
  const ps = J(g.parseDecisionPost(text, '2026-11-13', ctx));
  assert.strictEqual(ps.length, 2);
  assert.strictEqual(ps[0].company, '株式会社ミナト商事');
  assert.strictEqual(ps[0].operator, '株式会社サンプル代理店');
  assert.strictEqual(ps[0].internal, true);
  assert.strictEqual(ps[0].amount, 18900);
  assert.deepStrictEqual([ps[0].start, ps[0].end, ps[0].autoRenew], ['2026-11-27', '2027-05-26', 'なし']);
  assert.strictEqual(ps[1].company, '架空工業株式会社');
  assert.strictEqual(ps[1].resale, true);
  assert.strictEqual(ps[1].agency, 'テストA');
  assert.deepStrictEqual([ps[1].start, ps[1].end], ['2026-11-30', '2027-02-28']);
});

test('「利用形態：エンド利用、…」は会社名にしない。年のない期間は投稿の年で補う', () => {
  const text = '【スカウタブル(for 人事)新規受注】\n会社名：株式会社ミナト\n媒体：マイナビ\n受注売上：14,000円\n利用形態：エンド利用、自動更新無、オンボ有\n利用期間：11/18～12/17（1ヶ月）、自動更新無し、オンボ無';
  const p = J(g.parseDecisionPost(text, '2026-11-17', ctx))[0];
  assert.strictEqual(p.company, '株式会社ミナト');
  assert.strictEqual(p.internal, false);
  assert.deepStrictEqual([p.start, p.end], ['2026-11-18', '2026-12-17']);
  assert.strictEqual(p.onbo, 'なし');
});

const D = (o) => Object.assign({ kind: '本契約', company: '', operator: '', start: '', end: '', heading: '', messageId: 'm' + Math.random() }, o);
const O = (o) => Object.assign({ kind: '本契約', start: '', end: '' }, o, { key: g.nameKey(o.company) });

test('照合：一致・期間の食い違い・新規か継続か・記入漏れの候補・受注シートだけ・1件の報告に複数行', () => {
  const decisions = [
    D({ posted: '2026-11-02 10:00', company: '株式会社ミナト', start: '2026-11-05', end: '2026-12-04' }),
    D({ posted: '2026-11-02 11:00', company: '架空工業株式会社', start: '2026-11-20', end: '2027-02-19' }),
    D({ posted: '2026-11-03 10:00', company: '株式会社ヒカリ', kind: '延長の候補' }),
    D({ posted: '2026-11-04 10:00', company: '株式会社ソラ' }),
    D({ posted: '2026-11-05 10:00', company: '株式会社ウミ', kind: '延長の候補' }),
  ];
  const orders = [
    O({ row: 10, date: '2026-11-02', company: '株式会社ミナト', start: '2026-11-05', end: '2026-12-04' }),
    O({ row: 11, date: '2026-11-02', company: '架空工業株式会社', start: '2026-11-18', end: '2027-02-19' }),
    O({ row: 12, date: '2026-11-03', company: '株式会社ヒカリ' }),
    O({ row: 13, date: '2026-11-04', company: '株式会社クモ' }),
    O({ row: 14, date: '2026-11-05', company: '株式会社ウミ', kind: '延長' }),
    O({ row: 15, date: '2026-11-05', company: '株式会社ウミ', kind: '延長' }),
  ];
  const res = J(g.matchDecisions(decisions, orders, { before: 3, after: 3 }));
  const by = Object.fromEntries(res.rows.map((r) => [r.company, r]));
  assert.strictEqual(by['株式会社ミナト'].result, '一致');
  assert.strictEqual(by['架空工業株式会社'].result, '食い違い');
  assert.match(by['架空工業株式会社'].notes[0], /開始日：決定報告 2026-11-20／受注シート 2026-11-18/);
  assert.match(by['株式会社ヒカリ'].notes[0], /新規か継続か/);
  assert.match(by['株式会社ソラ'].result, /記入漏れの候補/);
  assert.deepStrictEqual(res.sheetOnly.map((o) => o.row), [13]);
  assert.deepStrictEqual(res.extraRows.map((o) => o.row), [15]);
});

test('再報告と取り消し：同じ日の再投稿は後を採る。あとの投稿で取り消されたものは照合しない', () => {
  let ds = [
    D({ posted: '2026-11-13 10:00', company: '株式会社ミナト', end: '2026-12-17', messageId: 'a' }),
    D({ posted: '2026-11-13 11:40', company: '株式会社ミナト', end: '2027-04-17', messageId: 'b' }),
    D({ posted: '2026-11-13 12:00', company: '株式会社ヒカリ', kind: 'トライアル', messageId: 'c' }),
    D({ posted: '2026-11-13 12:00', company: '株式会社ヒカリ', kind: 'トライアル', messageId: 'c' }),
  ];
  ds = g.markReposts(ds, 1);
  assert.ok(ds[0].superseded && !ds[1].superseded);
  assert.ok(!ds[2].superseded, '同じ投稿の中の2件目は再報告ではない');
  const posts = [
    { posted: '2026-11-13 14:00', text: '先ほど報告した株式会社ヒカリ様ですが、トライアル無しになりました。Orders削除をお願いします' },
    { posted: '2026-11-13 15:00', text: '株式会社ミナト様のアカウントは削除しております' },
  ];
  ds = J(g.markCancellations(ds, posts, ['Orders削除', '無しになりました'], 14));
  assert.ok(ds[2].cancelled);
  assert.ok(!ds[1].cancelled, 'アカウントの削除は受注の取り消しではない');
});

test('「〜まで」の延長と、翌年の年のない日付', () => {
  const ext = '【スカウタブル(for人事) けいぞく受注】\n会社名：株式会社ミナト\n\n2026年6月22日～2026年12月21日（6ヶ月）→2ヶ月延長　2027年2月21日まで';
  const a = J(g.parseDecisionPost(ext, '2026-11-16', ctx))[0];
  assert.deepStrictEqual([a.start, a.end], ['2026-12-22', '2027-02-21']);
  const tr = '【スカウタブル(for人事) トライアル受注】\n企業名：株式会社ヒカリ\n※備考※\n1/8~利用開始　※1/7：オンボーディング予定';
  const b = J(g.parseDecisionPost(tr, '2026-11-19', ctx))[0];
  assert.strictEqual(b.start, '2027-01-08');
});

test('同じ会社でも報告から日が離れた受注シートの行は「報告がない」', () => {
  const res = J(g.matchDecisions(
    [D({ posted: '2026-11-02 10:00', company: '株式会社ミナト' }), D({ posted: '2026-11-30 10:00', company: '株式会社ソラ' })],
    [O({ row: 1, date: '2026-11-02', company: '株式会社ミナト' }), O({ row: 2, date: '2026-11-30', company: '株式会社ミナト' }),
     O({ row: 3, date: '2026-11-30', company: '株式会社ソラ' })],
    { before: 3, after: 3 }));
  assert.deepStrictEqual(res.sheetOnly.map((o) => o.row), [2]);
  assert.deepStrictEqual(res.extraRows, []);
});

test('照合：自動更新の食い違い（決定報告に書いてあるときだけ比べる）', () => {
  const decisions = [
    D({ posted: '2026-11-02 10:00', company: '株式会社ミナト', autoRenew: 'なし' }),
    D({ posted: '2026-11-02 11:00', company: '株式会社カワベ', autoRenew: '' }),
    D({ posted: '2026-11-02 12:00', company: '株式会社ヒカリ', autoRenew: 'あり' }),
  ];
  const orders = [
    O({ row: 10, date: '2026-11-02', company: '株式会社ミナト', autoRenew: true }),
    O({ row: 11, date: '2026-11-02', company: '株式会社カワベ', autoRenew: true }),
    O({ row: 12, date: '2026-11-02', company: '株式会社ヒカリ', autoRenew: true }),
  ];
  const by = Object.fromEntries(J(g.matchDecisions(decisions, orders, { before: 3, after: 3 })).rows.map((r) => [r.company, r]));
  assert.match(by['株式会社ミナト'].notes.join(), /自動更新：決定報告 なし／受注シート あり/);
  assert.strictEqual(by['株式会社カワベ'].result, '一致');
  assert.strictEqual(by['株式会社ヒカリ'].result, '一致');
});

test('記入漏れの候補：同じ会社・同じ期間の別の報告が受注シートと合っていれば出さない。投稿から2営業日は記入を待つ', () => {
  const decisions = [
    D({ posted: '2026-11-02 11:00', company: '株式会社ミナト', start: '2026-11-03', end: '2027-02-02' }),
    D({ posted: '2026-11-05 15:00', company: '株式会社ミナト', kind: '延長か新規かを判定', start: '2026-11-03', end: '2027-02-02' }),
    D({ posted: '2026-12-02 12:00', company: '株式会社ソラ' }),
  ];
  const orders = [O({ row: 20, date: '2026-11-05', company: '株式会社ミナト', start: '2026-11-03', end: '2027-02-02' })];
  const wait = { today: '2026-12-03', applyDays: 2, holidays: [] };
  const rows = J(g.matchDecisions(decisions, orders, { before: 3, after: 3 }, wait)).rows;
  assert.match(rows[0].result, /^同じ受注の別の報告と合っている/);
  assert.strictEqual(rows[0].orderRow, 20);
  assert.strictEqual(rows[1].result, '一致');
  assert.strictEqual(rows[2].result, '受注シートへの記入待ち（2026-12-04 まで）');
  const later = J(g.matchDecisions(decisions, orders, { before: 3, after: 3 }, Object.assign({}, wait, { today: '2026-12-04' }))).rows;
  assert.match(later[2].result, /^記入漏れの候補/);
});

test('照合：契約や請求に響かない違い（日付の小さなずれ・新規か継続かの書き方）は食い違いにせず、参考に残す', () => {
  const decisions = [
    D({ posted: '2026-11-02 10:00', company: '株式会社ミナト', start: '2026-11-15', end: '2026-12-14', kind: '延長の候補' }),
    D({ posted: '2026-11-02 11:00', company: '架空工業株式会社', start: '2026-11-18', end: '2027-04-17' }),
    D({ posted: '2026-11-03 10:00', company: '株式会社ヒカリ', kind: '延長の候補' }),
    D({ posted: '2026-11-04 10:00', company: '株式会社ソラ', start: '2026-11-10', end: '2026-12-09', autoRenew: 'あり' }),
  ];
  const orders = [
    O({ row: 10, date: '2026-11-02', company: '株式会社ミナト', start: '2026-11-14', end: '2026-12-13', kind: '延長' }),
    O({ row: 11, date: '2026-11-02', company: '架空工業株式会社', start: '2026-11-18', end: '2027-03-19' }),
    O({ row: 12, date: '2026-11-03', company: '株式会社ヒカリ' }),
    O({ row: 13, date: '2026-11-04', company: '株式会社ソラ', start: '2026-11-10', end: '2026-12-10', autoRenew: false }),
  ];
  const run = (tol) => Object.fromEntries(J(g.matchDecisions(decisions, orders, { before: 3, after: 3 }, null, tol)).rows.map((r) => [r.company, r]));
  // 決めごとがなければ、これまでどおりすべて食い違い
  const before = run();
  assert.deepStrictEqual(Object.values(before).map((r) => r.result), ['食い違い', '食い違い', '食い違い', '食い違い']);
  const by = run({ dateSlack: 1, ignore: ['新規か継続か'] });
  // 1日のずれだけ → 一致。中身は参考に残る
  assert.strictEqual(by['株式会社ミナト'].result, '一致');
  assert.strictEqual(by['株式会社ミナト'].notes.length, 0);
  assert.strictEqual(by['株式会社ミナト'].minor.length, 2);
  // 終了日が大きく違う → 食い違い
  assert.strictEqual(by['架空工業株式会社'].result, '食い違い');
  assert.match(by['架空工業株式会社'].notes[0], /終了日：決定報告 2027-04-17／受注シート 2027-03-19/);
  // 新規か継続かの書き方だけ → 一致
  assert.strictEqual(by['株式会社ヒカリ'].result, '一致');
  assert.match(by['株式会社ヒカリ'].minor[0], /新規か継続か/);
  // 自動更新の違いは契約の型に響くので食い違いのまま。1日のずれは参考へ
  assert.strictEqual(by['株式会社ソラ'].result, '食い違い');
  assert.deepStrictEqual(by['株式会社ソラ'].notes.map((n) => n.split('：')[0]), ['自動更新']);
  assert.deepStrictEqual(by['株式会社ソラ'].minor.map((n) => n.split('：')[0]), ['終了日']);
});
