// 対応一覧の並びと権限（§20.2・§7.2・§24.2）。架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));
const rules = g.routeRulesFrom([['緊急度S', 'エラー'], ['緊急度S', '解約']]);
const T = (o) => Object.assign({ route: 'CS', owner: '', company: '架空商事', subject: '件名', followOn: '', reason: '先方から連絡', excerpt: '' }, o);

test('緊急度・期限・すること、期限切れ／今日／明日以降、帯', () => {
  const todos = [
    T({ threadId: 'a', state: '未着手', since: '2026-12-01 10:00', excerpt: 'お問い合わせです' }),
    T({ threadId: 'b', state: '未着手', since: '2026-12-02 09:00', excerpt: '送信でエラーが出ます' }),
    T({ threadId: 'c', state: '追いかけ', since: '2026-11-27 10:00', followOn: '2026-12-01' }),
    T({ threadId: 'd', state: '完了の候補', since: '2026-12-02 11:00' }),
    T({ threadId: 'e', state: '先方待ち', since: '2026-12-02 12:00', followOn: '2026-12-04' }),
    T({ threadId: 'f', state: '未着手', since: '2026-12-02 08:00', reason: '社内から連絡（2026-12-02 08:00）' }),
    T({ threadId: 'g', state: '完了', since: '2026-12-02 08:00' }),
  ];
  const b = J(g.buildBoardList(todos, '2026-12-02', rules));
  assert.deepStrictEqual(b.groups[0].items.map((t) => [t.threadId, t.urgency]), [['a', 'A'], ['c', 'B']]);
  assert.deepStrictEqual(b.groups[1].items.map((t) => [t.threadId, t.urgency]), [['b', 'S'], ['f', 'B'], ['d', 'C']]);
  assert.match(b.groups[1].items[0].todo, /エラー/);
  assert.deepStrictEqual(b.waiting.map((t) => t.threadId), ['e']);
  assert.deepStrictEqual(b.counts, { overdue: 2, today: 3, later: 0, waiting: 1 });
});

test('操作できる人：CS・管理者はすべて、セールスはセールスの行だけ、見るだけは操作なし', () => {
  assert.strictEqual(g.canOperate('CS', 'セールス'), true);
  assert.strictEqual(g.canOperate('管理者', '要確認'), true);
  assert.strictEqual(g.canOperate('セールス', 'セールス'), true);
  assert.strictEqual(g.canOperate('セールス', 'CS'), false);
  assert.strictEqual(g.canOperate('見るだけ', 'CS'), false);
});

test('画面の HTML が貼り付け用と同じ変数で読める', () => {
  assert.match(g.WEB_INDEX_HTML_, /今日のやること/);
});

test('要確認：すること・確認済みのキー（中身が変われば別のキー）・いちばん新しい対応', () => {
  assert.match(g.reviewTodo('決定報告と受注シート', '記入漏れの候補（決定報告にあり、受注シートにない）'), /受注シートに書く/);
  assert.match(g.reviewTodo('決定報告と受注シート', '食い違い（終了日）'), /どちらが正しいか/);
  assert.match(g.reviewTodo('メールの振り分け', ''), /CS かセールスか/);
  // 「何をするまで残るか」と「なぜ要るか」
  assert.match(g.reviewTodo('決定報告と受注シート', '食い違い'), /まで$/);
  assert.strictEqual(g.reviewTodo('受注シートへの反映', '解約が受注シートに反映されていない', '停止日 2026-12-31／受注シートの稼働終了予定日 2027-03-31（20行目）'),
    '受注シートの終了日（T列）を停止日に直すまで');
  assert.strictEqual(g.reviewTodo('受注シートへの反映', '解約が受注シートに反映されていない', '停止日 2026-12-31。受注シートにこの会社の行がない。請求シート B-001 に満了日の記載なし'),
    '請求シートを停止日で止めるまで');
  assert.match(g.reviewNeed('受注シートへの反映', '解約が受注シートに反映されていない'), /請求が続く/);
  assert.match(g.reviewNeed('受注シートへの反映', '受注シートにあるのに請求シートにない'), /請求されない/);
  assert.match(g.reviewNeed('決定報告と受注シート', '記入漏れの候補（決定報告にあり、受注シートにない）'), /書かないと請求されない/);
  assert.match(g.reviewNeed('メールの振り分け', ''), /だれのやることにも出ない/);
  const a = { messageId: 'spaces/x/messages/1', orderRow: '120', company: '架空商事', result: '食い違い（終了日）', notes: '終了日：決定報告 2027-01-31／受注シート 2027-01-30' };
  const k = g.decisionReviewKey(a);
  assert.strictEqual(k, g.decisionReviewKey(Object.assign({}, a, { result: '食い違い（開始日）' })));
  assert.notStrictEqual(k, g.decisionReviewKey(Object.assign({}, a, { notes: '終了日：決定報告 2027-02-28／受注シート 2027-01-30' })));
  const done = J(g.resolvedReviewKeys([
    ['2026-12-01 10:00:00', '決定報告と受注シート', k, '確認済み', '山川花子', ''],
    ['2026-12-01 09:00:00', '決定報告と受注シート', 'other', '確認済み', '山川花子', ''],
    ['2026-12-01 11:00:00', '決定報告と受注シート', 'other', '戻す', '海野太郎', ''],
  ]));
  assert.deepStrictEqual(Object.keys(done), [k]);
  assert.strictEqual(done[k].by, '山川花子');
});

test('最近自動で動いたもの：1スレッド1件にまとめ、移り変わりを並べる', () => {
  const E = (no, at, threadId, before, after, company = '') => ({ no: String(no), at, threadId, company, subject: 's', before, after, reason: 'r' + no, undone: '' });
  const cards = J(g.groupAutoLog([
    E(1, '2026-11-30 12:37', 'a', '先方待ち', '完了の候補', '架空商事'),
    E(2, '2026-11-30 12:43', 'b', '先方待ち', '完了の候補'),
    E(3, '2026-11-30 13:07', 'a', '先方待ち', '完了の候補', '架空商事'),
    E(4, '2026-11-30 13:27', 'b', '完了の候補', '先方待ち', '架空工業'),
    E(5, '2026-11-30 13:07', 'c', '未着手', '先方待ち'),
    E(6, '2026-11-30 13:13', 'c', '対応中', '先方待ち'),
  ], 10));
  assert.deepStrictEqual(cards.map((c) => [c.threadId, c.no, c.count]), [['b', '4', 2], ['c', '6', 2], ['a', '3', 2]]);
  assert.deepStrictEqual(cards[0].chain, ['先方待ち', '完了の候補', '先方待ち']);
  assert.strictEqual(cards[0].company, '架空工業');
  assert.deepStrictEqual(cards[1].chain, ['未着手', '先方待ち', '対応中', '先方待ち']);
  assert.deepStrictEqual(cards[2].chain, ['先方待ち', '完了の候補', '先方待ち', '完了の候補']);
  assert.strictEqual(cards[2].reason, 'r3');
  assert.strictEqual(g.groupAutoLog([E(1, 'x', 'a', '', '未着手')], 0).length, 0);
});

test('要確認：種別ごとに並べ、CS の担当を振る（人が決めた → スレッドの担当 → 会社の CS → 順番）', () => {
  const R = (o) => Object.assign({ kind: '決定報告と受注シート', company: '', owner: '', date: '2026-11-30 10:00' }, o);
  const list = [
    R({ key: 'k1', title: '食い違い', date: '2026-11-30 09:00' }),
    R({ key: 'k2', title: '記入漏れの候補' }),
    R({ kind: 'メールの振り分け', threadId: 't1', title: '件名', owner: '海野太郎' }),
    R({ key: 'k3', title: '食い違い', date: '2026-11-30 12:00', company: '株式会社ミナト商事' }),
    R({ key: 'k4', title: '決定報告に報告がない' }),
  ];
  assert.deepStrictEqual(J(g.sortReviews(list).map((x) => x.key || x.threadId)), ['t1', 'k2', 'k3', 'k1', 'k4']);
  const cs = ['山川花子', '海野太郎'];
  const out = J(g.assignReviewers(list, cs, { 'ミナト商事': '山川花子' }, { k1: '海野太郎', k2: '辞めた人' }));
  const by = Object.fromEntries(out.map((x) => [x.key || x.threadId, [x.reviewer, x.reviewerBy]]));
  assert.deepStrictEqual(by.k1, ['海野太郎', '人が決めた']);
  assert.deepStrictEqual(by.t1, ['海野太郎', 'このスレッドの担当']);
  assert.deepStrictEqual(by.k3, ['山川花子', 'この会社の CS 担当']);
  assert.strictEqual(by.k2[1], '順番に割り振り');
  assert.ok(cs.includes(by.k2[0]));
  assert.deepStrictEqual(J(g.assignReviewers([R({ key: 'k2' })], cs, {}, {}))[0].reviewer, by.k2[0], '同じ件はいつも同じ人');
  assert.deepStrictEqual(J(g.reviewAssignees([
    ['2026-12-01 10:00:00', '決定報告と受注シート', 'k1', '担当', '山川花子', '海野太郎'],
    ['2026-12-01 11:00:00', '決定報告と受注シート', 'k1', '担当', '海野太郎', '山川花子'],
    ['2026-12-01 12:00:00', '決定報告と受注シート', 'k1', '確認済み', '海野太郎', ''],
  ])), { k1: '山川花子' });
});

test('ヨミと契約中の列：段階ごと、注意ありが先、開始準備は本契約と延長に分ける、稼働中はやることのある会社だけ', () => {
  const yomi = J(g.buildYomiColumns([
    { company_key: 'a', company: 'A社', stage: 'オンボ調整中', order_date: '2026-11-20', stuck: '' },
    { company_key: 'b', company: 'B社', stage: 'オンボ調整中', order_date: '2026-11-25', stuck: '止まっている', last_event: '2026-11-10' },
    { company_key: 'c', company: 'C社', stage: '稼働中（トライアル）', trial_start: '2026-11-25', trial_end: '2026-12-01' },
  ]));
  // 5列にまとめる。まとめた列のカードには段階の印
  assert.deepStrictEqual(yomi.map((c) => c.name), ['見積（依頼・検討中）', '申込・オンボ', 'トライアル中', '本契約判断中', '失注・見送り']);
  assert.deepStrictEqual(yomi[1].cards.map((k) => [k.company, k.type]), [['B社', 'オンボ調整'], ['A社', 'オンボ調整']]);
  assert.match(yomi[1].cards[0].flag, /止まっている（最後の動き 11\/10）/);
  assert.match(yomi[2].cards[0].line, /トライアル 11\/25〜12\/1/);

  const cons = J(g.buildContractColumns([
    { company_key: 'p', company: 'P社', stage: '開始準備', next_kind: '本契約', next_start: '2026-12-10' },
    { company_key: 'q', company: 'Q社', stage: '開始準備', next_kind: '延長', next_start: '2026-12-05' },
    { company_key: 'r', company: 'R社', stage: '稼働中', end: '2026-09-30', contract_type: '自動更新', next_renewal: '2026-12-31', notice_by: '2026-11-30' },
    { company_key: 's', company: 'S社', stage: '稼働中', end: '2027-03-31' },
    { company_key: 't', company: 'T社', stage: '満了まで30日以内', end: '2026-12-20', days_left: 19, auto_renew: 'なし', flags: '満了日が古いまま：請求 2026-11-30' },
    { company_key: 'u', company: 'U社', stage: '過去クライアント', bucket: '満了日が読めない', stage_reason: '満了日が受注シートにも請求シートにもない' },
  ], { r: true }, 30));
  // 急ぐものから：満了まで → 開始準備（本契約・延長）→ 稼働中
  assert.deepStrictEqual(cons.map((c) => [c.name, c.cards.map((k) => k.company), c.hidden]), [
    ['満了まで30日以内', ['T社'], 0], ['開始準備・本契約', ['P社'], 0], ['開始準備・延長', ['Q社'], 0],
    ['稼働中', ['R社'], 1],
  ]);
  assert.match(cons[0].cards[0].line, /満了 12\/20（残り 19日）/);
  assert.strictEqual(cons[0].cards[0].type, '満了');
  assert.ok(cons[0].cards[0].flag);
  // 自動更新の会社は「自更」の印と、次の更新日
  assert.strictEqual(cons[3].cards[0].auto, true);
  assert.match(cons[3].cards[0].line, /次の更新 12\/31（申し出 11\/30まで）/);
  assert.strictEqual(cons[0].cards[0].auto, false);
});

test('媒体の書き方をそろえる（対応表にないものはそのまま、重なりは1つに）', () => {
  const al = { offerbox: 'OfferBox', doda_campus: 'dodaキャンパス', dodaキャンパス: 'dodaキャンパス' };
  assert.strictEqual(g.normalizeMediaList('offerbox;doda_campus', al), 'OfferBox・dodaキャンパス');
  assert.strictEqual(g.normalizeMediaList('OfferBox、 dodaキャンパス, OFFERBOX', al), 'OfferBox・dodaキャンパス');
  assert.strictEqual(g.normalizeMediaList('架空媒体', al), '架空媒体');
  assert.strictEqual(g.normalizeMediaList('', al), '');
});

test('過去クライアント：理由ごとの3列。満了日を過ぎたものは新しい順', () => {
  const past = J(g.buildPastColumns([
    { company_key: 'a', company: 'A社', stage: '過去クライアント', bucket: '満了日を過ぎている', end: '2026-08-31', stage_reason: '満了 2026-08-31 を過ぎている（自動更新の記載なし）' },
    { company_key: 'b', company: 'B社', stage: '過去クライアント', bucket: '満了日を過ぎている', end: '2026-10-31', stage_reason: '満了 2026-10-31 を過ぎている（自動更新の記載なし）' },
    { company_key: 'c', company: 'C社', stage: '過去クライアント', bucket: '満了日が読めない', end: '', stage_reason: '満了日が受注シートにも請求シートにもない' },
    { company_key: 'd', company: 'D社', stage: '過去クライアント', bucket: '31日以上先', end: '2027-05-31', stage_reason: 'Zoho にだけある（受注シート・請求シートにない）' },
    { company_key: 'e', company: 'E社', stage: '稼働中', end: '2027-03-31' },
  ]));
  assert.deepStrictEqual(past.map((c) => [c.name, c.cards.map((k) => k.company)]), [
    ['満了日を過ぎている', ['B社', 'A社']], ['満了日が読めない', ['C社']], ['Zoho にだけある', ['D社']],
  ]);
  assert.strictEqual(past[0].cards[0].flag, '', '過去クライアントは注意にしない');
});

test('要確認：完了にしたものを除き、記入漏れの候補と同じ会社の「申込が受注シートにない」は1件にする', () => {
  const src = {
    mail: [{ key: 'thread:t1', date: '2026-12-02 10:00', company: 'ミナト株式会社' }, { key: 'thread:t2', date: '2026-12-02 10:00' }],
    decisions: [{ key: 'd1', title: '記入漏れの候補', company: '株式会社ソラ' }, { key: 'd2', title: '食い違い', company: '株式会社ウミ' }],
    orders: [{ key: 'o1', title: '申込が受注シートにない', company: 'ソラ株式会社' }, { key: 'o2', title: '申込が受注シートにない', company: '株式会社クモ' }],
  };
  const resolved = { 'thread:t1': { at: '2026-12-02 11:00' }, 'thread:t2': { at: '2026-12-01 09:00' }, d2: { at: '2026-12-02 09:00' } };
  const r = J(g.pickReviews(src, resolved));
  assert.deepStrictEqual(r.reviews.map((x) => x.key), ['thread:t2', 'd1', 'o2']); // t2 は完了のあとに新しいメール
  assert.strictEqual(r.hidden, 2);
});

test('契約中：どの列も日付の近い順。注意のあるカードも順番を変えない', () => {
  const cons = J(g.buildContractColumns([
    { company_key: 'a', company: 'A社', stage: '満了まで30日以内', end: '2026-12-31', days_left: 29, flags: '満了日が古いまま' },
    { company_key: 'b', company: 'B社', stage: '満了まで30日以内', end: '2026-12-05', days_left: 3 },
    { company_key: 'c', company: 'C社', stage: '開始準備', next_kind: '本契約', next_start: '2027-04-13', flags: '満了日が古いまま' },
    { company_key: 'd', company: 'D社', stage: '開始準備', next_kind: '本契約', next_start: '2026-12-03' },
  ], {}, 30));
  assert.deepStrictEqual(cons[0].cards.map((k) => k.company), ['B社', 'A社']);
  assert.deepStrictEqual(cons[1].cards.map((k) => k.company), ['D社', 'C社']);
});

test('ヨミ：見積の列は、まだ出していない依頼（既存の印つき）が上、その下に見積（新しい順）', () => {
  const yomi = J(g.buildYomiColumns([], [
    { company_key: 'm', company: 'ミナト', status: '見積・検討中', quote_date: '2026-11-20' },
    { company_key: 'k', company: 'カワベ', status: '見積・検討中', quote_date: '2026-11-25' },
    { company_key: 'u', company: 'ウミ', status: '見積依頼・未提出', request_date: '2026-11-28', due: '2026-12-02', existing: '既存' },
    { company_key: 's', company: 'ソラ', status: '失注・見送り', lost_date: '2026-11-19', lost_reason: '反応なし' },
  ]));
  assert.deepStrictEqual(yomi[0].cards.map((k) => [k.company, k.type, !!k.existing]), [['ウミ', '依頼', true], ['カワベ', '見積', false], ['ミナト', '見積', false]]);
  assert.deepStrictEqual(yomi[4].cards.map((k) => k.company), ['ソラ']);
});

test('やることの文言：「何をするまで残るか」と「なぜ要るか」', () => {
  const D = (o) => J(g.decorateTodo(T(o), rules));
  const a = D({ state: '未着手', since: '2026-12-03 09:00', reason: '先方から連絡（2026-12-03 09:00）' });
  assert.strictEqual(a.todo, '先方のメールに返信するまで');
  assert.match(a.need, /先方が返事を待っています（12\/3 09:00 に受信/);
  const b = D({ state: '対応中', since: '2026-12-03 09:00', excerpt: '送信でエラーが出ます', reason: '先方から連絡（2026-12-03 09:00）。前に 山川花子 が返信している' });
  assert.strictEqual(b.todo, '「エラー」の件の続きに返信するまで');
  const c = D({ state: '追いかけ', since: '2026-12-01 10:00', followOn: '2026-12-03', reason: '契約に関わる連絡（「継続の有無」）に、2営業日返事がない（2026-12-01 10:00 に連絡）' });
  assert.strictEqual(c.todo, '契約に関わる返事をもらうまで');
  assert.match(c.need, /^契約に関わる連絡（「継続の有無」）に、12\/1 10:00 から返事がありません。もう一度連絡する/);
  // 区分の呼び名があれば、それを出す
  const c2 = D({ state: '追いかけ', since: '2026-12-01 10:00', followOn: '2026-12-03', reason: '契約に関わる連絡（継続・解約：「継続の有無」）に、2営業日返事がない（2026-12-01 10:00 に連絡）' });
  assert.strictEqual(c2.todo, '「継続・解約」の返事をもらうまで');
  const d = D({ state: '未着手', since: '2026-12-03 10:00', reason: 'フォームから申込・問い合わせ（2026-12-03 10:00）。お客様への連絡がまだ' });
  assert.strictEqual(d.todo, '申込・問い合わせのお客様に連絡するまで');
  const e = D({ threadId: 'chat:x', state: '未着手', since: '2026-12-03 11:00', reason: '森田一郎 から依頼（2026-12-03 11:00）' });
  assert.strictEqual(e.todo, '森田一郎 さんの依頼に対応するまで');
  const f = D({ threadId: 'chat:y', state: '対応中', since: '2026-12-03 11:00', reason: '森田一郎 からの依頼。山川花子 が返信（2026-12-03 11:20）' });
  assert.strictEqual(f.todo, '森田一郎 さんの依頼を済ませて、チャットで報告するまで');
  assert.match(f.need, /^山川花子 が返信（12\/3 11:20）。完了の報告がまだありません/);
  const h = D({ state: '対応中', since: '2026-12-03 12:00', reason: '山川花子 が「対応中」にした（2026-12-03 12:00）' });
  assert.match(h.need, /^山川花子 さんが「対応中」にしました/);
  // 帯：なぜ待っているか
  const w = J(g.buildBoardList([T({ threadId: 'w', state: '先方待ち', since: '2026-12-03 10:00', followOn: '2026-12-07',
    reason: '契約に関わる連絡（見積・申込：「見積」）の返事待ち（2026-12-03 10:00 に連絡）。2026-12-07 まで返事がなければ追いかけ' })], '2026-12-03', rules));
  assert.strictEqual(w.waiting[0].need, '契約に関わる（見積・申込）ので、返事を待つ');
  // 返事を待つだけの先方待ち（日程調整）：追いかけの日はなく、帯には「追いかけにはしない」と出す
  const w2 = J(g.buildBoardList([T({ threadId: 'w2', state: '先方待ち', since: '2026-12-03 10:00', followOn: '',
    reason: '「日程調整」の返事待ち（「候補日」。2026-12-03 10:00 に連絡）。追いかけにはしない' })], '2026-12-20', rules));
  assert.strictEqual(w2.waiting.length, 1);
  assert.strictEqual(w2.waiting[0].need, '「日程調整」の返事か予約を待つ（追いかけにはしない。済んでいれば「完了」を押す）');
});
