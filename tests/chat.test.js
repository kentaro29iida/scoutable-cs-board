// Google Chat の依頼（手順11）。架空の人・架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

const rules = g.routeRulesFrom([
  ['チャットの依頼の言葉', 'お願いします'], ['チャットの依頼の言葉', 'ください'], ['チャットの依頼の言葉', '？'],
  ['チャットの依頼にしない言葉', 'よろしくお願いします'],
  ['チャットの完了の言葉', '対応しました'], ['チャットの完了の言葉', '完了しました'],
  ['チャットの完了のリアクション', '✅'],
]);
const members = [
  { name: '山川花子', role: 'CS' }, { name: '海野太郎', role: 'CS', until: '2026-12-31' }, { name: '森田一郎', role: 'セールス' },
];
// 決定報告のルーム（s1）はメンションなしの依頼も拾う。チームのルーム（s2）は拾わない
const ctx = { members, today: '2026-12-01', rules, companies: g.buildCompanyDictionary(['株式会社ミナト商事'], {}), noMentionSpaces: { s1: true } };
let n = 0;
const M = (o) => Object.assign({ room: 'CS依頼', space: 's1', route: 'CS', messageId: 'm' + (++n), threadId: 't1', senderId: '', mentions: '', reactions: '' }, o);
const run = (msgs, c = ctx) => J(g.buildChatRequests(msgs, c));

test('依頼の言葉かメンションで依頼。CS が返信したら対応中、完了の言葉で完了', () => {
  const req = M({ created: '2026-12-01 10:00', sender: '森田 一郎', senderId: 'users/3', text: 'ミナト商事様のアカウント追加をお願いします' });
  let r = run([req]);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].threadId, 'chat:t1');
  assert.strictEqual(r[0].state, '未着手');
  assert.strictEqual(r[0].company, '株式会社ミナト商事');
  assert.match(r[0].subject, /^［CS依頼］ミナト商事様/);
  const reply = M({ created: '2026-12-01 10:10', sender: '山川 花子', senderId: 'users/1', text: '確認します' });
  r = run([req, reply]);
  assert.strictEqual(r[0].state, '対応中');
  assert.strictEqual(r[0].owner, '山川花子');
  const done = M({ created: '2026-12-01 11:00', sender: '山川 花子', senderId: 'users/1', text: 'アカウントを追加し、対応しました' });
  r = run([req, reply, done]);
  assert.strictEqual(r[0].state, '完了');
  assert.match(r[0].reason, /対応しました/);
});

test('完了のリアクションで完了。決まり文句や決定報告は依頼にしない。メンションされた CS が担当', () => {
  const a = M({ threadId: 'ta', created: '2026-12-01 10:00', sender: '森田 一郎', text: '@海野 太郎 ログインの件、見てもらえますか？', mentions: 'users/2' });
  const r1 = run([a]);
  assert.strictEqual(r1[0].owner, '海野太郎');
  assert.strictEqual(r1[0].ownerBy, 'チャットでメンションされた人');
  assert.strictEqual(run([Object.assign({}, a, { reactions: '✅×1' })])[0].state, '完了');
  // 決まり文句だけ・決定報告の投稿は依頼にしない
  assert.strictEqual(run([M({ threadId: 'tb', created: '2026-12-01 10:00', sender: '森田 一郎', text: '本日もよろしくお願いします' })]).length, 0);
  assert.strictEqual(run([M({ threadId: 'tc', created: '2026-12-01 10:00', sender: '森田 一郎', text: '【本契約受注】ミナト商事様 お願いします' })]).length, 0);
});

test('担当の終了日を過ぎた CS には振らず、順番に割り振る。人が決めた状態は新しい投稿まで優先', () => {
  const a = M({ threadId: 'td', created: '2027-01-05 10:00', sender: '森田 一郎', text: '@海野 太郎 確認をお願いします' });
  const r = run([a], Object.assign({}, ctx, { today: '2027-01-05' }));
  assert.strictEqual(r[0].owner, '山川花子');
  assert.strictEqual(r[0].ownerBy, '順番に割り振り');
  const todos = J(g.buildChatTodos(r, { 'chat:td': { state: '未着手' } }, { 'chat:td': { state: '完了', at: '2027-01-05 11:00', by: '山川花子' } }));
  assert.strictEqual(todos.todos[0].state, '完了');
  assert.strictEqual(todos.changes.length, 0);
});

test('依頼にしないもの：お礼だけ・CS 以外だけへの連絡・CS どうしの報告・自分へのメンション・拾い始める日より前', () => {
  const c = Object.assign({}, ctx, {
    rules: g.routeRulesFrom([
      ['チャットの依頼の言葉', 'お願いします'], ['チャットの依頼の言葉', 'でしょうか'],
      ['チャットの依頼にしない言葉', 'ありがとう'], ['チャットの依頼にしない言葉', 'よろしくお願いします'],
    ]),
    since: '2026-12-01',
  });
  const one = (o) => run([M(Object.assign({ threadId: 'x' + (++n), created: '2026-12-01 10:00' }, o))], c).length;
  assert.strictEqual(one({ sender: '森田 一郎', text: 'ありがとう〜!! @山川 花子' }), 0, 'お礼だけ');
  assert.strictEqual(one({ sender: '森田 一郎', text: '@山川 花子 ありがとう、続けて設定をお願いします' }), 1, 'お礼があっても依頼の言葉があれば依頼');
  assert.strictEqual(one({ sender: '山川 花子', text: '@森田 一郎 開始日はいつでしょうか' }), 0, 'CS 以外だけへの質問');
  assert.strictEqual(one({ sender: '山川 花子', text: '@海野 太郎 受注明細を変更しています' }), 0, 'CS どうしの報告');
  assert.strictEqual(one({ sender: '山川 花子', text: '@海野 太郎 明日の作業をお願いします' }), 1, 'CS どうしの依頼');
  assert.strictEqual(one({ sender: '森田 一郎', text: '@森田 一郎 備忘録' }), 0, '自分へのメンション');
  assert.strictEqual(one({ sender: '森田 一郎', text: '@山川 花子 利用期間の変更がありました' }), 0, '依頼の言葉のない連絡・報告は依頼にしない');
  assert.strictEqual(one({ sender: '森田 一郎', text: '@山川 花子 日程が決まりました。念のため私も同席します!' }), 0, 'メンションつきの報告');
  assert.strictEqual(one({ sender: '森田 一郎', text: '@山川 花子 設定をお願いします', created: '2026-11-20 10:00' }), 0, '拾い始める日より前');
});

test('対応中のリアクションで対応中。対応中のまま動きがなければ完了の候補', () => {
  const c = Object.assign({}, ctx, {
    rules: g.routeRulesFrom([['チャットの依頼の言葉', 'お願いします'], ['チャットの対応中のリアクション', '🫡']]),
    followDays: 2, holidays: [], today: '2026-12-01',
  });
  const req = M({ threadId: 'y1', created: '2026-12-01 10:00', sender: '森田 一郎', text: 'アカウント発行をお願いします', reactions: '🫡×1' });
  assert.strictEqual(run([req], c)[0].state, '対応中');
  const later = run([req], Object.assign({}, c, { today: '2026-12-03' }))[0];
  assert.strictEqual(later.state, '完了の候補');
  assert.match(later.reason, /2営業日動きがない/);
});

test('読み（ひらがな）で呼ばれた CS を、メンションと同じに扱う', () => {
  const c = Object.assign({}, ctx, { members: [
    { name: '山川花子', role: 'CS', kana: 'やまかわ' }, { name: '海野太郎', role: 'CS', kana: 'うみの' }, { name: '森田一郎', role: 'セールス' },
  ] });
  const r = run([M({ threadId: 'k1', created: '2026-12-01 09:00', sender: '森田 一郎', text: 'うみのくんか、ヤマカワさんか、お手すきで確認お願いします!' })], c);
  assert.strictEqual(r.length, 1);
  assert.ok(['海野太郎', '山川花子'].includes(r[0].owner));
  assert.strictEqual(r[0].ownerBy, 'チャットでメンションされた人');
});

test('メンションのない依頼：拾うルームの、セールス・管理者からの投稿だけ', () => {
  const c = Object.assign({}, ctx, { rules: g.routeRulesFrom([['チャットの依頼の言葉', 'お願いいたします'], ['チャットの依頼の言葉', 'お願いします']]) });
  const one = (o) => run([M(Object.assign({ threadId: 'z' + (++n), created: '2026-12-01 10:00' }, o))], c).length;
  assert.strictEqual(one({ space: 's1', sender: '森田 一郎', text: '媒体の追加もお願いします' }), 1, '決定報告のルームのセールスの依頼');
  assert.strictEqual(one({ space: 's2', sender: '森田 一郎', text: '【月次の報告】集計しました。ご確認お願いいたします!' }), 0, 'チームのルームのメンションなし');
  assert.strictEqual(one({ space: 's1', sender: '架空 次郎', text: 'ご確認お願いいたします' }), 0, 'メンバーでない人のメンションなし');
  assert.strictEqual(one({ space: 's2', sender: '架空 次郎', text: '@山川 花子 折り返しをお願いします' }), 1, 'メンションがあれば、だれからでも依頼');
});

test('チャットの依頼：会社が書いていなければ、代理店の名前を会社にする', () => {
  const g2 = require('./load')();
  const reqs = g2.buildChatRequests([
    { space: 'spaces/X', room: 'チーム', messageId: 'm1', threadId: 'th1', created: '2026-12-01 10:00', senderId: 'users/1', sender: '森田一郎',
      text: '@海野太郎 ハヤテクリエイティブの山田さんの件、対応お願いします', mentions: '海野太郎', reactions: '' },
  ], {
    members: [{ name: '海野太郎', role: 'CS' }, { name: '森田一郎', role: 'セールス' }], today: '2026-12-01',
    rules: { 'チャットの依頼の言葉': ['お願いします'] }, companies: [],
    agencyIndex: g2.buildAgencyIndex([['PS-0002', 'ハヤテクリエイティブ', '']])
  });
  assert.strictEqual(reqs[0].company, 'ハヤテクリエイティブ');
});

test('済んでいそうな依頼は残さない：完了の言い回し・お礼のリアクション・動きのないまま1営業日。共有だけの投稿は依頼にしない', () => {
  const r2 = g.routeRulesFrom([
    ['チャットの依頼の言葉', 'お願いします'], ['チャットの依頼の言葉', '？'],
    ['チャットの完了の言葉', 'しました'], ['チャットの完了の言葉', '済み'],
    ['チャットの完了にしない言葉', '承知しました'],
    ['チャットのお礼のリアクション', ':ari:'], ['チャットの対応中のリアクション', '🫡'], ['チャットの共有の言葉', '共有まで'],
  ]);
  const c = (today) => Object.assign({}, ctx, { rules: r2, today, chatDoneDays: 1, followDays: 2, holidays: [] });
  const req = M({ threadId: 'x1', created: '2026-12-01 10:00', sender: '森田 一郎', text: '@山川花子 サーバーの設定をお願いします' });
  // 「承知しました」は完了にしない。「設定しました」は完了
  const ack = M({ threadId: 'x1', created: '2026-12-01 10:05', sender: '山川 花子', text: '承知しました' });
  assert.strictEqual(run([req, ack], c('2026-12-01'))[0].state, '対応中');
  const did = M({ threadId: 'x1', created: '2026-12-01 11:00', sender: '山川 花子', text: 'サーバーを設定しました' });
  assert.strictEqual(run([req, ack, did], c('2026-12-01'))[0].state, '完了');
  // 返信にお礼のリアクションが付けば完了
  const working = M({ threadId: 'x1', created: '2026-12-01 10:30', sender: '山川 花子', text: '発行の連絡をしてます', reactions: ':ari:×1' });
  const th = run([req, working], c('2026-12-01'))[0];
  assert.strictEqual(th.state, '完了');
  assert.match(th.reason, /山川花子 の返信（2026-12-01 10:30）に :ari: のリアクション/);
  // 引き受けたまま1営業日動きがなければ完了（その日のうちは対応中）
  const taken = M({ threadId: 'x2', created: '2026-12-01 10:00', sender: '森田 一郎', text: '@山川花子 ホストの変更をお願いします', reactions: '🫡×1' });
  assert.strictEqual(run([taken], c('2026-12-01'))[0].state, '対応中');
  const quiet = run([taken], c('2026-12-02'))[0];
  assert.strictEqual(quiet.state, '完了');
  assert.match(quiet.reason, /1営業日動きがないので完了にした/);
  // だれも反応していない依頼は、日がたっても未着手のまま
  const untouched = M({ threadId: 'x3', created: '2026-12-01 10:00', sender: '森田 一郎', text: '@山川花子 稼働中の会社を教えてもらえますか？' });
  assert.strictEqual(run([untouched], c('2026-12-03'))[0].state, '未着手');
  // 頼んだ本人（CS）の続きの投稿は、対応した返信に数えない
  const csReq = M({ threadId: 'x4', created: '2026-12-01 10:00', sender: '海野 太郎', text: '@山川花子 確認をお願いします' });
  const csMore = M({ threadId: 'x4', created: '2026-12-01 10:01', sender: '海野 太郎', text: '急ぎではありません' });
  assert.strictEqual(run([csReq, csMore], c('2026-12-01'))[0].state, '未着手');
  // 共有だけの投稿は依頼にしない
  const share = M({ threadId: 'x5', created: '2026-12-01 10:00', sender: '海野 太郎', text: '@山川花子 ご共有まで：日付の間違いですかね？' });
  assert.strictEqual(run([share], c('2026-12-01')).length, 0);
});
