// 受注シートの会社名欄の型（要件定義 §9.2）を、架空の社名で確かめる。
// 実在の顧客名はリポジトリに入れない。実データでの確認は GAS 上で行う。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();

const agencies = g.buildAgencyIndex([
  ['PS-0001', 'サンプル代理店', 'サンプル、サンプルHD'],
  ['PS-0002', 'テストエージェント', 'テストA'],
]);
const find = (t) => g.lookupAgency(agencies, t);

const cases = [
  ['株式会社ミナト商事', { company: '株式会社ミナト商事', operator: '' }],
  ['ミナト商事株式会社 ', { company: 'ミナト商事株式会社' }],
  ['株式会社サンプル代理店（内部利用：株式会社ミナト商事）', { company: '株式会社ミナト商事', operator: '株式会社サンプル代理店' }],
  ['株式会社サンプル代理店　(内部利用：ミナト商事株式会社）', { company: 'ミナト商事株式会社', operator: '株式会社サンプル代理店' }],
  ['株式会社サンプル代理店 内部利用：株式会社ミナト商事　OfferBox', { company: '株式会社ミナト商事', operator: '株式会社サンプル代理店' }],
  ['サンプル内部利用：ミナト商事株式会社', { company: 'ミナト商事株式会社', operator: 'サンプル' }],
  ['ミナト商事株式会社（サンプル/内部利用）マイナビ転職', { company: 'ミナト商事株式会社', operator: 'サンプル', agencyHint: 'サンプル' }],
  ['株式会社サンプル 内部利用： 株式会社ミナト・センター/採用部　OfferBox', { company: '株式会社ミナト・センター', operator: '株式会社サンプル' }],
  ['🌸🦒社会福祉法人みなと会（テストA）マイナビ新卒27、OfferBox', { company: '社会福祉法人みなと会', agencyHint: 'テストA' }],
  ['🌸株式会社ミナト（サンプル/再販）マイナビ新卒2027', { company: '株式会社ミナト', resale: true, agencyHint: 'サンプル' }],
  ['株式会社ミナト製作所（テストA：株式会社サブ代理）', { company: '株式会社ミナト製作所', agencyHint: 'テストA', subAgency: '株式会社サブ代理' }],
  ['ミナト株式会社　(経由：テストA) dodaキャンパス', { company: 'ミナト株式会社', agencyHint: 'テストA' }],
  ['株式会社ミナト(代理店：株式会社サンプル)', { company: '株式会社ミナト', agencyHint: '株式会社サンプル' }],
  ['株式会社テストエージェント（自社採用）', { company: '株式会社テストエージェント', selfUse: true }],
  ['[追加]ミナト株式会社 山田様 営業部', { company: 'ミナト株式会社', added: true }],
  ['[for AG]株式会社ミナト', { forAgent: true }],
  ['株式会社ミナト (forAGENT) 媒体追加', { forAgent: true }],
  ['株式会社サンプル代理店（内部利用：株式会社 ⽊の介護）', { company: '株式会社木の介護' }],
  ['株式会社サンプル（内部利用：みなと連合会 関⻄地区）', { company: 'みなと連合会 関西地区' }],
  ['株式会社サンプル（内部利用：岩崎株式会社株式会社）', { company: '岩崎株式会社' }],
  // 請求シートの会社名欄の型
  ['株式会社ミナト商店（無（直販））', { company: '株式会社ミナト商店', agencyHint: '無' }],
  ['[成果報酬]株式会社ミナト', { company: '株式会社ミナト', successFee: true }],
  ['株式会社ミナト※旧サンプル', { company: '株式会社ミナト' }],
  ['サンプル 内部利用エンド:ミナト・リサーチ株式会社', { company: 'ミナト・リサーチ株式会社', operator: 'サンプル' }],
  ['株式会社サンプル　内部利用（エンド：ミナト食堂株式会社）', { company: 'ミナト食堂株式会社', operator: '株式会社サンプル' }],
  ['(株)ミナト（テストA）', { company: '株式会社ミナト', agencyHint: 'テストA' }],
  ['サンプル 内部利用エンド: 株式会社', { company: '' }],
  ['株式会社サンプル(内部利用エンド:ミナト・サポート株式会社) OfferBox, 2026/9/28~2027/8/27', { company: 'ミナト・サポート株式会社', operator: '株式会社サンプル' }],
  ['サンプル(内部利用エンドユーザー:株式会社ミナト商事)', { company: '株式会社ミナト商事', operator: 'サンプル' }],
  ['株式会社サンプル 内部利用エンド株式会社ミナト商事 OfferBox, 26/6/8-26/8/7', { company: '株式会社ミナト商事', operator: '株式会社サンプル' }],
  ['株式会社サンプル自社採用(サンプル) OfferBox(2026/10/22~2026/12/21)', { company: '株式会社サンプル', selfUse: true }],
];

for (const [raw, want] of cases) {
  test(raw, () => {
    const got = g.parseCompanyCell(raw, find);
    for (const [k, v] of Object.entries(want)) assert.deepStrictEqual(got[k], v, k);
  });
}

test('代理店の引き当て', () => {
  assert.strictEqual(find('テストA').id, 'PS-0002');
  assert.strictEqual(find('サンプルＨＤ').id, 'PS-0001');
  assert.strictEqual(find('無（直販）').id, 'DIRECT');
  assert.strictEqual(find('知らない会社'), null);
});

test('受注の種類', () => {
  assert.strictEqual(g.orderKind('FALSE', 'TRUE'), 'トライアル');
  assert.strictEqual(g.orderKind('TRUE', 'FALSE'), '延長');
  assert.strictEqual(g.orderKind('', ''), '本契約');
});

test('照合キー', () => {
  assert.strictEqual(g.nameKey('株式会社ミナト・商事'), g.nameKey('ミナト商事（株）'));
  assert.strictEqual(g.nameKey('ＡＢＣ株式会社'), 'abc');
});
