// やることの状態の自動更新（§20.3）。架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const rules = g.routeRulesFrom([
  ['完了の候補', 'ありがとうございました'], ['完了の候補', '承知しました'], ['完了の候補', '承知いたしました'],
  ['社内待ち', '調査いたします'], ['社内待ち', '確認いたします'],
  ['依頼の言葉', '？'], ['依頼の言葉', '?'], ['依頼の言葉', 'ください'], ['依頼の言葉', 'いただけ'], ['依頼の言葉', 'でしょうか'],
  ['CSの署名', 'カスタマーサクセスチーム'],
  ['先方へのお願いの言葉', 'いただけますでしょうか'], ['先方へのお願いの言葉', 'ご確認ください'], ['先方へのお願いの言葉', 'ご連絡ください'],
  ['お願いにしない言葉', 'ご不明な点がございましたらご連絡ください'],
  ['CSへ（送信元）', 'form@inquiry.example'], ['セールスへ（送信元）', 'noreply@lp.example'],
]);
const members = [
  { email: 'cs1@ourco.jp', name: '山川花子', role: 'CS' },
  { email: 'sales1@ourco.jp', name: '森田一郎', role: 'セールス' },
];
const ctx = (today) => ({ rules, members, followDays: 2, holidays: ['2026-12-31'], today });
const M = (date, fromEmail, fromKind, excerpt) => ({ date, fromEmail, fromKind, excerpt: excerpt || '' });

test('営業日の計算（土日・休業日を飛ばす）', () => {
  assert.strictEqual(g.addBusinessDays('2026-12-04', 2, []), '2026-12-08'); // 金 → 火
  assert.strictEqual(g.addBusinessDays('2026-12-30', 1, ['2026-12-31']), '2027-01-01');
  assert.strictEqual(g.isBusinessDay('2026-12-05', []), false);
});

test('こちらが返信したら先方待ち。2営業日たったら追いかけ', () => {
  const list = [M('2026-12-03 10:00', 'x@client.example', '外部', '設定方法を教えてください'),
                M('2026-12-04 11:00', 'cs1@ourco.jp', 'CS', '手順をお送りします。お手数ですがご確認ください')];
  const wait = J(g.ruleState(list, ctx('2026-12-07')));
  assert.strictEqual(wait.state, '先方待ち');
  assert.strictEqual(wait.owner, '山川花子');
  assert.strictEqual(wait.followOn, '2026-12-08');
  assert.strictEqual(J(g.ruleState(list, ctx('2026-12-08'))).state, '追いかけ');
});

test('「調査いたします」と返信したら社内待ち', () => {
  const list = [M('2026-12-03 10:00', 'x@client.example', '外部', 'エラーが出ます'),
                M('2026-12-03 11:00', 'cs-team@ourco.jp', 'CS', 'カスタマーサクセスチームの山川です。詳細を調査いたします。')];
  const r = J(g.ruleState(list, ctx('2026-12-10')));
  assert.strictEqual(r.state, '社内待ち');
  assert.strictEqual(r.owner, '山川花子', 'グループのアドレスからでも署名で担当がわかる');
});

test('先方がお礼だけで返したら完了。質問が入っていれば対応中', () => {
  const base = [M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', 'アカウントを発行しました')];
  const thanks = base.concat([M('2026-12-03 12:00', 'x@client.example', '外部', 'ログインできました。ご対応いただきありがとうございました。')]);
  const ask = base.concat([M('2026-12-03 12:00', 'x@client.example', '外部', 'ありがとうございました。もう1名追加できますでしょうか？')]);
  assert.strictEqual(J(g.ruleState(thanks, ctx('2026-12-03'))).state, '完了');
  const r = J(g.ruleState(ask, ctx('2026-12-03')));
  assert.strictEqual(r.state, '対応中');
  assert.strictEqual(r.owner, '山川花子');
  const fresh = [M('2026-12-03 12:00', 'x@client.example', '外部', '解約日をご連絡いただけますでしょうか')];
  assert.strictEqual(J(g.ruleState(fresh, ctx('2026-12-03'))).state, '未着手');
});

test('人が決めた状態は、そのあと新しいメールが来るまで優先する', () => {
  const rule = { state: '完了の候補', owner: '山川花子', since: '2026-12-03 12:00', reason: 'r', followOn: '' };
  assert.strictEqual(g.effectiveState(rule, { state: '対応中', at: '2026-12-03 13:00', by: 'cs1' }, '2026-12-03 12:00').state, '対応中');
  assert.strictEqual(g.effectiveState(rule, { state: '対応中', at: '2026-12-03 11:00', by: 'cs1' }, '2026-12-03 12:00').state, '完了の候補');
});

test('人が先方待ちにしたものも、追いかけの日数が過ぎたら追いかけに戻り、記録に残る', () => {
  const routed = [{ threadId: 'w', route: 'CS', subject: 's', company: 'W社', lastDate: '2026-12-01 10:00' }];
  const msgs = { w: [M('2026-12-01 10:00', 'x@client.example', '外部', 'ご確認ください')] };
  const manual = { w: { state: '先方待ち', at: '2026-12-01 15:00', by: '山川花子' } };
  const before = J(g.buildTodos(routed, msgs, {}, manual, ctx('2026-12-02')));
  assert.strictEqual(before.todos[0].state, '先方待ち');
  assert.ok(before.todos[0].followOn > '2026-12-02');
  const after = J(g.buildTodos(routed, msgs, { w: { state: '先方待ち' } }, manual, ctx(before.todos[0].followOn)));
  assert.strictEqual(after.todos[0].state, '追いかけ');
  assert.deepStrictEqual(after.changes.map((c) => [c.before, c.after]), [['先方待ち', '追いかけ']]);
});

test('担当を人が直したら、返信した人より直した担当を使う', () => {
  const routed = [{ threadId: 'o', route: 'CS', subject: 's', company: 'O社', owner: '海野太郎', fixed: '担当（山川花子）', lastDate: '2026-12-03 11:00' }];
  const msgs = { o: [M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', '返信です')] };
  assert.strictEqual(J(g.buildTodos(routed, msgs, {}, {}, ctx('2026-12-03'))).todos[0].owner, '海野太郎');
});

test('一覧と変更の記録：申込受付・対応不要はやることにしない。人が決めたものは記録しない', () => {
  const routed = [
    { threadId: 'a', route: 'CS', subject: 's', company: 'A社', lastDate: '2026-12-04 11:00' },
    { threadId: 'b', route: '申込受付', subject: 's', company: 'B社', lastDate: '2026-12-04 11:00' },
    { threadId: 'c', route: 'セールス', subject: 's', company: 'C社', lastDate: '2026-12-03 12:00' },
  ];
  const msgs = {
    a: [M('2026-12-04 11:00', 'cs1@ourco.jp', 'CS', '返信です。ご確認ください')],
    c: [M('2026-12-03 12:00', 'x@client.example', '外部', '承知しました')],
  };
  const prev = { a: { state: '先方待ち' }, c: { state: '先方待ち' } };
  const res = J(g.buildTodos(routed, msgs, prev, { c: { state: '先方待ち', at: '2026-12-07 13:00', by: 'cs1' } }, ctx('2026-12-08')));
  assert.deepStrictEqual(res.todos.map((t) => t.threadId).sort(), ['a', 'c']);
  assert.deepStrictEqual(res.changes.map((c) => [c.threadId, c.before, c.after]), [['a', '先方待ち', '追いかけ']]);
  assert.strictEqual(res.todos[0].state, '追いかけ', '追いかけが一番上');
});

test('社内の人から CS への連絡（不達の知らせなど）は未着手', () => {
  const list = [M('2026-12-03 10:00', 'admin@ourco.jp', '社内', '宛先不明で届きませんでした。確認をお願いします')];
  const r = J(g.ruleState(list, ctx('2026-12-10')));
  assert.strictEqual(r.state, '未着手');
  assert.match(r.reason, /社内から連絡/);
});

test('時間帯の判定：始まりは含み、終わりは含まない。日をまたぐ時間帯も読める', () => {
  assert.strictEqual(g.inTimeWindow('09:00', '09:00-20:00'), true);
  assert.strictEqual(g.inTimeWindow('19:59', '9:00〜20:00'), true);
  assert.strictEqual(g.inTimeWindow('20:00', '09:00-20:00'), false);
  assert.strictEqual(g.inTimeWindow('08:59', '09:00-20:00'), false);
  assert.strictEqual(g.inTimeWindow('23:30', '22:00-06:00'), true);
  assert.strictEqual(g.inTimeWindow('12:00', 'いつでも'), false);
});

test('こちらの返信にお願いや質問がなければ完了。決まり文句は除く。抜粋が切れていて見えなければ先方待ち', () => {
  const q = M('2026-12-03 10:00', 'x@client.example', '外部', '日程を予約しました');
  const done = [q, M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', 'ご予約ありがとうございます。当日はよろしくお願いいたします。ご不明な点がございましたらご連絡ください')];
  const r = J(g.ruleState(done, ctx('2026-12-10')));
  assert.strictEqual(r.state, '完了');
  assert.match(r.reason, /お願いや質問がない/);
  const cut = [q, M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', '契約期間についてご案内いたします。■契約期間 2026…')];
  assert.strictEqual(J(g.ruleState(cut, ctx('2026-12-04'))).state, '先方待ち');
  // 自分の書いた部分（長めに残したもの）があれば、それで見る
  const own = [q, Object.assign(M('2026-12-03 11:00', 'cs1@ourco.jp', 'CS', '契約期間についてご案内いたします。■契約期間 2026…'),
    { ownText: '契約期間についてご案内いたします。■契約期間 2026年12月1日〜 以上、引き続きよろしくお願いいたします。' })];
  assert.strictEqual(J(g.ruleState(own, ctx('2026-12-04'))).state, '完了');
});

test('社内の人がお客様あてに送ったら返信として数える。お客様とのスレッドの社内メモ・転送は数えない', () => {
  const E = (o) => Object.assign(M(o.date, o.from, o.kind, o.text), { externalDomains: o.ext || '' });
  const list = [E({ date: '2026-12-03 10:00', from: 'x@client.example', kind: '外部', text: 'ロゴを取り下げてください', ext: 'client.example' }),
                E({ date: '2026-12-03 11:00', from: 'pr@ourco.jp', kind: '社内', text: '取り下げ対応を進めます。ご確認ください', ext: 'client.example' })];
  assert.strictEqual(J(g.ruleState(list, ctx('2026-12-04'))).state, '先方待ち');
  const memo = [E({ date: '2026-12-03 10:00', from: 'x@client.example', kind: '外部', text: '入金日は12日です', ext: 'client.example' }),
                E({ date: '2026-12-03 10:30', from: 'sales1@ourco.jp', kind: 'セールス', text: 'CS 向けに転送します' }),
                E({ date: '2026-12-03 11:00', from: 'sales1@ourco.jp', kind: 'セールス', text: '承知いたしました。担当にも共有しております', ext: 'client.example' })];
  assert.strictEqual(J(g.ruleState(memo, ctx('2026-12-04'))).state, '完了');
});

test('フォームの通知：同じ会社に別のメールで連絡していれば完了。お問い合わせフォームは日数がたてば完了の候補', () => {
  const routed = [
    { threadId: 'f', route: 'セールス', subject: '問い合わせがありました', company: 'ミナト株式会社', lastDate: '2026-12-03 10:00' },
    { threadId: 'g', route: 'セールス', subject: 'お問い合わせありがとうございます', company: 'ミナト株式会社', lastDate: '2026-12-03 11:00' },
    { threadId: 'h', route: 'CS', subject: 'お問い合わせがありました', company: 'カワベ株式会社', lastDate: '2026-12-03 10:00' },
  ];
  const msgs = {
    f: [M('2026-12-03 10:00', 'noreply@lp.example', '自動', 'company ミナト株式会社')],
    g: [Object.assign(M('2026-12-03 11:00', 'sales1@ourco.jp', 'セールス', '資料をお送りします。ご確認ください'), { externalDomains: 'minato.example', subject: 'お問い合わせありがとうございます' })],
    h: [M('2026-12-03 10:00', 'form@inquiry.example', '外部', 'お問い合わせ 会社名 カワベ株式会社')],
  };
  const res = J(g.buildTodos(routed, msgs, {}, {}, ctx('2026-12-08')));
  const by = Object.fromEntries(res.todos.map((t) => [t.threadId, t]));
  assert.strictEqual(by.f.state, '完了');
  assert.match(by.f.reason, /別のメールで連絡済み/);
  assert.strictEqual(by.h.state, '完了の候補');
  assert.strictEqual(J(g.buildTodos(routed, msgs, {}, {}, ctx('2026-12-03'))).todos.filter((t) => t.threadId === 'h')[0].state, '未着手');
});

test('先方待ち・追いかけでも、同じ会社・同じ行き先の別のスレッドであとからやり取りがあれば完了。行き先が違えばそのまま', () => {
  const ext = (o) => Object.assign(o, { externalDomains: 'minato.example' });
  const routed = [
    { threadId: 'p', route: 'セールス', subject: '見積書の確認', company: 'ミナト株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'q', route: 'セールス', subject: '再送 見積書の確認', company: 'ミナト株式会社', lastDate: '2026-12-02 10:00' },
    { threadId: 'r', route: 'CS', subject: 'ログインの件', company: 'ミナト株式会社', lastDate: '2026-12-01 09:00' },
  ];
  const msgs = {
    p: [ext(M('2026-12-01 10:00', 'sales1@ourco.jp', 'セールス', '見積書をお送りします。ご確認ください'))],
    q: [ext(M('2026-12-02 10:00', 'sales1@ourco.jp', 'セールス', '再送いたします。ご確認ください'))],
    r: [ext(M('2026-12-01 09:00', 'cs1@ourco.jp', 'CS', '手順をお送りします。ご確認ください'))],
  };
  const by = Object.fromEntries(J(g.buildTodos(routed, msgs, {}, {}, ctx('2026-12-03'))).todos.map((t) => [t.threadId, t]));
  assert.strictEqual(by.p.state, '完了');
  assert.match(by.p.reason, /別のスレッドでやり取りがあった（2026-12-02 10:00 こちらから/);
  assert.strictEqual(by.q.state, '先方待ち');
  assert.strictEqual(by.r.state, '追いかけ'); // CS のスレッドは、セールスのやり取りでは消さない
});

test('画面で押した状態を、やることの行に重ねる（作り直したときと同じ結果）。押したあとに新しいメールが来ていれば重ねない', () => {
  const todos = [
    { threadId: 'a', state: '先方待ち', owner: '山川花子', since: '2026-12-01 10:00', followOn: '2026-12-03', reason: 'こちらが返信', lastDate: '2026-12-01 10:00' },
    { threadId: 'b', state: '未着手', owner: '', since: '2026-12-02 10:00', followOn: '', reason: '先方から連絡', lastDate: '2026-12-02 10:00' },
    { threadId: 'chat:x', state: '未着手', owner: '', since: '2026-12-01 09:00', followOn: '', reason: '依頼', lastDate: '2026-12-01 09:00' },
    { threadId: 'c', state: '対応中', owner: '', since: '2026-12-01 09:00', followOn: '', reason: '先方から連絡', lastDate: '2026-12-01 09:00' },
  ];
  const manual = {
    a: { at: '2026-12-02 11:00', state: '完了', by: '山川花子' },
    b: { at: '2026-12-01 09:00', state: '完了', by: '山川花子' }, // 押したあとに新しいメール → 重ねない
    'chat:x': { at: '2026-12-02 12:00', state: '完了', by: '森田一郎' },
    c: { at: '2026-12-01 12:00', state: '先方待ち', by: '山川花子' },
  };
  const out = J(g.applyManualStates(todos, manual, { followDays: 2, holidays: [], today: '2026-12-04' }));
  assert.strictEqual(out[0].state, '完了');
  assert.strictEqual(out[0].manual, true);
  assert.strictEqual(out[1].state, '未着手');
  assert.strictEqual(out[2].state, '完了');
  assert.strictEqual(out[3].state, '追いかけ'); // 人が先方待ちにしてから2営業日たった
  assert.strictEqual(todos[0].state, '先方待ち'); // 元の行は変えない
});

test('返事を待って追いかけるのは、契約に関わるお願いだけ。お礼の言い回しは契約の言葉に数えない', () => {
  const rows = [
    ['先方へのお願いの言葉', 'いただけますと幸'], ['先方へのお願いの言葉', 'ご確認ください'],
    ['契約に関わる言葉（見積・申込）', '見積'], ['契約に関わる言葉（継続・解約）', '継続の有無'], ['契約に関わる言葉（継続・解約）', '継続利用'],
    ['契約に関わらない言い回し', '継続利用開始'],
  ];
  const c = (today) => ({ rules: g.routeRulesFrom(rows), members, followDays: 2, holidays: [], today });
  const ours = (text) => [Object.assign(M('2026-12-01 10:00', 'cs1@ourco.jp', 'CS', ''), { externalDomains: 'minato.example', ownText: text })];
  // 契約に関わるお願い → 先方待ち → 追いかけ（理由に契約の言葉）
  const keep = ours('ご利用継続の有無をご教示いただけますと幸いです');
  assert.strictEqual(J(g.ruleState(keep, c('2026-12-02'))).state, '先方待ち');
  const follow = J(g.ruleState(keep, c('2026-12-03')));
  assert.strictEqual(follow.state, '追いかけ');
  assert.match(follow.reason, /^契約に関わる連絡（継続・解約：「継続の有無」）に、2営業日返事がない/);
  // 契約に関わらないお願い（設定の見直しなど）→ 返事は待たずに完了
  const ops = J(g.ruleState(ours('検索条件を見直していただけますと幸いです'), c('2026-12-03')));
  assert.strictEqual(ops.state, '完了');
  assert.match(ops.reason, /契約に関わらないので、返事は待たない/);
  // 「継続利用開始となります」は控えの言い回しなので、契約の言葉に数えない
  assert.strictEqual(J(g.ruleState(ours('本日より継続利用開始となります。残数をご確認ください'), c('2026-12-03'))).state, '完了');
  // 「契約に関わる言葉」の設定がなければ、どのお願いも待つ（前の動き）
  assert.strictEqual(J(g.ruleState(ours('検索条件を見直していただけますと幸いです'), ctx('2026-12-02'))).state, '完了'); // ctx のお願いの言葉に当たらない
  assert.strictEqual(J(g.ruleState(ours('手順をご確認ください'), ctx('2026-12-02'))).state, '先方待ち');
});

test('契約の返事待ちは、そのあと申込・解約申請が届いたら完了。LP のフォームは「連絡がまだ」と出す', () => {
  const rows = [['先方へのお願いの言葉', 'いただけますと幸'], ['契約に関わる言葉', '継続の有無'], ['解約申請の件名', '【休止・解約申請】'],
    ['セールスへ（送信元）', 'noreply@lp.example']];
  const c = { rules: g.routeRulesFrom(rows), members, followDays: 2, holidays: [], today: '2026-12-04' };
  const ask = (id, dom) => [Object.assign(M('2026-12-01 10:00', 'cs1@ourco.jp', 'CS', ''), { externalDomains: dom, ownText: 'ご利用継続の有無をご教示いただけますと幸いです' })];
  const routed = [
    { threadId: 'a', route: 'CS', subject: 'ご契約満了日が近づいています', company: 'ミナト株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'a2', route: '申込受付', subject: '【新規申込】ミナト株式会社様', company: 'ミナト株式会社', lastDate: '2026-12-02 17:00' },
    { threadId: 'b', route: 'CS', subject: 'ご契約満了日が近づいています', company: 'カワベ株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'b2', route: '対応不要', subject: '【休止・解約申請】カワベ株式会社', company: 'カワベ株式会社', lastDate: '2026-12-02 09:00' },
    { threadId: 'c', route: 'CS', subject: 'ご契約満了日が近づいています', company: 'ソラ株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'f', route: 'セールス', subject: '無料トライアルにお申し込みがありました', company: 'ウミ株式会社', lastDate: '2026-12-03 10:00' },
  ];
  const msgs = { a: ask('a', 'minato.example'), b: ask('b', 'kawabe.example'), c: ask('c', 'sora.example'),
    f: [M('2026-12-03 10:00', 'noreply@lp.example', '自動', 'company ウミ株式会社')] };
  const by = Object.fromEntries(J(g.buildTodos(routed, msgs, {}, {}, c)).todos.map((t) => [t.threadId, t]));
  assert.strictEqual(by.a.state, '完了');
  assert.match(by.a.reason, /^そのあと申込が届いた（2026-12-02 17:00/);
  assert.strictEqual(by.b.state, '完了');
  assert.match(by.b.reason, /^そのあと休止・解約の申請が届いた/);
  assert.strictEqual(by.c.state, '追いかけ');
  assert.strictEqual(by.f.state, '未着手');
  assert.match(by.f.reason, /^フォームから申込・問い合わせ/);
  // そのあと受注シートに受注（トライアルを含む）が入っていれば、フォームも契約の返事待ちも完了
  const c2 = Object.assign({}, c, { orderDates: { [g.nameKey('ウミ株式会社')]: ['2026-12-03'], [g.nameKey('ソラ株式会社')]: ['2026-11-20', '2026-12-02'] } });
  const by2 = Object.fromEntries(J(g.buildTodos(routed, msgs, {}, {}, c2)).todos.map((t) => [t.threadId, t]));
  assert.strictEqual(by2.f.state, '完了');
  assert.match(by2.f.reason, /^そのあと受注シートに受注が入った（2026-12-03）/);
  assert.strictEqual(by2.c.state, '完了');
});

test('日程調整のお願いは、返事が来るまで先方待ちに出すが、追いかけにはしない。契約に関わる言葉があれば、そちらを優先する', () => {
  const rows = [
    ['先方へのお願いの言葉', 'いただけますと幸'], ['先方へのお願いの言葉', 'いただけますでしょうか'],
    ['契約に関わる言葉（見積・申込）', '見積'],
    ['返事を待つだけの言葉（日程調整）', '候補日'], ['返事を待つだけの言葉（日程調整）', 'ご都合のよろしい日'],
  ];
  const c = (today) => ({ rules: g.routeRulesFrom(rows), members, followDays: 2, holidays: [], today });
  const ours = (text) => [Object.assign(M('2026-12-01 10:00', 'cs1@ourco.jp', 'CS', ''), { externalDomains: 'minato.example', ownText: text })];
  const ask = ours('初期設定のお打ち合わせにつきまして、ご都合のよろしい日時をご選択いただけますと幸いです');
  const w = J(g.ruleState(ask, c('2026-12-01')));
  assert.strictEqual(w.state, '先方待ち');
  assert.strictEqual(w.followOn, '');
  assert.strictEqual(w.owner, '山川花子');
  assert.strictEqual(w.reason, '「日程調整」の返事待ち（「ご都合のよろしい日」。2026-12-01 10:00 に連絡）。追いかけにはしない');
  // 何日たっても追いかけにはならない
  assert.strictEqual(J(g.ruleState(ask, c('2026-12-25'))).state, '先方待ち');
  // 先方が返事をしたら、ふつうどおり対応中
  const replied = ask.concat([Object.assign(M('2026-12-02 09:00', 'x@minato.example', '外部', '12/8 の午後でお願いできますか？'), { externalDomains: 'minato.example' })]);
  assert.strictEqual(J(g.ruleState(replied, c('2026-12-02'))).state, '対応中');
  // 契約に関わる言葉もあれば、契約の返事待ち（日数がたてば追いかけ）
  const both = ours('見積書をお送りします。あわせて、お打ち合わせの候補日をいただけますでしょうか');
  assert.strictEqual(J(g.ruleState(both, c('2026-12-03'))).state, '追いかけ');
  // お願いの言葉がなければ、日程の言葉があっても完了（「下記の候補日で承りました」など）
  assert.strictEqual(J(g.ruleState(ours('候補日のうち、12/8 で承りました'), c('2026-12-03'))).state, '完了');
  // どちらの言葉にも当たらないお願いは、これまでどおり待たずに完了
  assert.strictEqual(J(g.ruleState(ours('検索条件を見直していただけますと幸いです'), c('2026-12-03'))).state, '完了');
  // 「返事を待つだけの言葉」の設定がなければ、日程のお願いも待たない（前の動き）
  const c0 = { rules: g.routeRulesFrom(rows.slice(0, 3)), members, followDays: 2, holidays: [], today: '2026-12-03' };
  assert.strictEqual(J(g.ruleState(ask, c0)).state, '完了');
});

test('日程調整の返事待ちは、同じ会社の予約の通知が届いたら完了。受注や申込では完了にしない', () => {
  const rows = [
    ['先方へのお願いの言葉', 'いただけますと幸'], ['契約に関わる言葉（見積・申込）', '見積'],
    ['返事を待つだけの言葉（日程調整）', 'ご都合のよろしい日'],
    ['日程の予約の通知（送信元）', 'booking.example'], ['対応不要（送信元）', 'booking.example'],
  ];
  const c = { rules: g.routeRulesFrom(rows), members, followDays: 2, holidays: [], today: '2026-12-10' };
  const ask = (dom) => [Object.assign(M('2026-12-01 10:00', 'cs1@ourco.jp', 'CS', ''), { externalDomains: dom,
    ownText: 'ご都合のよろしい日時をご選択いただけますと幸いです' })];
  const notice = (date) => [M(date, 'notifications@booking.example', '自動', '予定が追加されました')];
  const routed = [
    { threadId: 'a', route: 'CS', subject: '初期設定のご案内', company: 'ミナト株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'a2', route: '対応不要', subject: '山田さんが新しい予定を追加しました', company: 'ミナト株式会社', lastDate: '2026-12-02 15:00' },
    { threadId: 'b', route: 'CS', subject: '初期設定のご案内', company: 'カワベ株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'b2', route: '対応不要', subject: '川辺さんが新しい予定を追加しました', company: 'カワベ株式会社', lastDate: '2026-11-30 09:00' },
    { threadId: 'c', route: 'CS', subject: '初期設定のご案内', company: 'ソラ株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'c2', route: '申込受付', subject: '【新規申込】ソラ株式会社様', company: 'ソラ株式会社', lastDate: '2026-12-02 17:00' },
    { threadId: 'd', route: 'セールス', subject: 'お問合せいただきありがとうございます', company: 'ハヤテ電力株式会社', lastDate: '2026-12-01 10:00' },
    { threadId: 'd2', route: '対応不要', subject: '早手さんが新しい予定を追加しました', company: '予約ツール株式会社', lastDate: '2026-12-02 11:00' },
  ];
  const msgs = { a: ask('minato.example'), a2: notice('2026-12-02 15:00'), b: ask('kawabe.example'), b2: notice('2026-11-30 09:00'),
    c: ask('sora.example'), d: ask('hayate.example'),
    // 通知の「会社名」欄が法人格なしで、振り分けの会社が予約ツールの運営会社になっていても、文面の会社名で結び付ける
    d2: [Object.assign(notice('2026-12-02 11:00')[0], { companyHints: '株式会社OURCO、ハヤテ電力、予約ツール株式会社' })] };
  const c2 = Object.assign({}, c, { orderDates: { [g.nameKey('ソラ株式会社')]: ['2026-12-02'] } });
  const by = Object.fromEntries(J(g.buildTodos(routed, msgs, {}, {}, c2)).todos.map((t) => [t.threadId, t]));
  // お願いのあとに、同じ会社の予約の通知が届いた → 完了
  assert.strictEqual(by.a.state, '完了');
  assert.strictEqual(by.a.reason, 'そのあと日程の予約の通知が届いた（2026-12-02 15:00「山田さんが新しい予定を追加しました」）');
  // お願いより前の予約の通知は数えない。日数がたっても先方待ちのまま
  assert.strictEqual(by.b.state, '先方待ち');
  assert.strictEqual(by.b.followOn, '');
  // 受注や申込が入っても、日程の返事待ちは完了にしない
  assert.strictEqual(by.c.state, '先方待ち');
  // 通知の文面の会社名（会社名の手がかり）でも結び付く
  assert.strictEqual(by.d.state, '完了');
  assert.match(by.d.reason, /^そのあと日程の予約の通知が届いた（2026-12-02 11:00「早手さん/);
  // 予約の通知そのものは、やることに出ない
  assert.strictEqual(by.a2, undefined);
});
