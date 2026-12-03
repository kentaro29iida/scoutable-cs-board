// CS ごとの接点の件数（週ごと）。架空の人・架空の会社・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const load = require('./load');
const gasMock = require('./gasmock');
const g = load();
const J = (x) => JSON.parse(JSON.stringify(x));

const members = [
  { email: 'cs1@ourco.example', name: '山川花子', role: 'CS' },
  { email: 'cs2@ourco.example', name: '海野太郎', role: 'CS' },
  { email: 'sales1@ourco.example', name: '森田一郎', role: 'セールス' },
];
const threads = {
  t1: { owner: '山川花子', company: '株式会社ミナト商事', route: 'CS' },
  t2: { owner: '海野太郎', company: 'カワベ株式会社', route: 'CS' },
  t3: { owner: '', company: 'ツキ株式会社', route: 'CS' },
  t4: { owner: '', company: '', route: '対応不要' },
  t5: { owner: '森田一郎', company: '株式会社ソラ', route: 'セールス' },
};
// 2026-12-03 は木曜。その週は 11/30（月）から
const ctx = { members, signatureWords: ['カスタマーサクセス'], from: '2026-11-23', chatFrom: '2026-11-30', today: '2026-12-03' };
const own = (o) => Object.assign({ fromEmail: 'cs1@ourco.example', fromKind: 'CS', externalDomains: 'minato.example', excerpt: 'ご案内します' }, o);
const group = (o) => Object.assign({ fromEmail: 'cs@ourco.example', fromKind: 'CS', externalDomains: 'minato.example', excerpt: 'ご案内します' }, o);
const ext = (o) => Object.assign({ fromEmail: 'x@minato.example', fromKind: '外部', externalDomains: 'minato.example', excerpt: 'お願いします' }, o);
const pick = (rows, week, person) => rows.filter((r) => r.week === week && r.person === person)[0];

test('週は月曜から。取り込み開始日が週の途中なら、次の月曜から数える', () => {
  assert.strictEqual(g.weekStartOf('2026-12-03'), '2026-11-30');
  assert.strictEqual(g.weekStartOf('2026-12-06'), '2026-11-30'); // 日曜はその週の終わり
  assert.strictEqual(g.weekStartOf('2026-11-30'), '2026-11-30');
  assert.strictEqual(g.mondayOnOrAfter('2026-11-30'), '2026-11-30');
  assert.strictEqual(g.mondayOnOrAfter('2026-12-01'), '2026-12-07');
});

test('送ったメール：自分のアドレスはその人。グループのアドレスは 名乗り → スレッドの担当 → わからない', () => {
  const rows = J(g.buildContactStats([
    own({ threadId: 't1', date: '2026-12-01 10:00' }),
    group({ threadId: 't2', date: '2026-12-01 11:00', excerpt: 'お世話になっております。カスタマーサクセスの海野です。', externalDomains: 'kawabe.example' }),
    group({ threadId: 't1', date: '2026-12-02 09:00' }), // 名乗りなし → スレッドの担当（山川）
    group({ threadId: 't3', date: '2026-12-02 10:00', externalDomains: 'tsuki.example' }), // 担当もなし → わからない
  ], threads, [], ctx));
  assert.deepStrictEqual(pick(rows, '2026-11-30', '山川花子'), { week: '2026-11-30', person: '山川花子', sent: 2, sentNotice: 0, received: 0, threads: 1, companies: 1, chat: 0 });
  assert.strictEqual(pick(rows, '2026-11-30', '海野太郎').sent, 1);
  assert.strictEqual(pick(rows, '2026-11-30', g.CONTACT_UNKNOWN).sent, 1);
  // 何もなかった週も、CS のメンバーは 0 で1行ずつ。「わからない」は、あった週だけ
  assert.deepStrictEqual(rows.map((r) => r.week + ' ' + r.person), [
    '2026-11-23 山川花子', '2026-11-23 海野太郎', '2026-11-30 山川花子', '2026-11-30 海野太郎', '2026-11-30 ' + g.CONTACT_UNKNOWN]);
  assert.strictEqual(pick(rows, '2026-11-23', '山川花子').sent, 0);
});

test('担当の終了日を過ぎた人は、件数があった週だけ行を出す', () => {
  const left = members.concat([{ email: 'cs3@ourco.example', name: '谷口次郎', role: 'CS', until: '2026-11-25' }]);
  const rows = J(g.buildContactStats([
    ext({ threadId: 't6', date: '2026-12-01 09:00' }), // 離れた人が担当のままのスレッドに届いた
  ], Object.assign({ t6: { owner: '谷口次郎', company: 'ホシ株式会社', route: 'CS' } }, threads), [], Object.assign({}, ctx, { members: left, from: '2026-11-23' })));
  assert.strictEqual(pick(rows, '2026-11-23', '谷口次郎').sent, 0);      // 終了日のある週は 0 でも出す
  assert.strictEqual(pick(rows, '2026-11-30', '谷口次郎').received, 1);  // 件数があれば出す
  const none = J(g.buildContactStats([], threads, [], Object.assign({}, ctx, { members: left, from: '2026-11-23' })));
  assert.strictEqual(pick(none, '2026-11-30', '谷口次郎'), undefined);
});

test('数えないもの：セールスが送ったメール、社内だけあてのメール、自動のメール、数え始めより前の週', () => {
  const rows = J(g.buildContactStats([
    own({ threadId: 't5', date: '2026-12-01 10:00', fromEmail: 'sales1@ourco.example', fromKind: 'セールス' }),
    own({ threadId: 't1', date: '2026-12-01 11:00', externalDomains: '' }),
    { threadId: 't1', date: '2026-12-01 12:00', fromEmail: 'noreply@tool.example', fromKind: '自動', externalDomains: 'tool.example', excerpt: '通知' },
    own({ threadId: 't1', date: '2026-11-20 10:00' }),
    own({ threadId: 't1', date: '', fromEmail: 'cs1@ourco.example' }),
  ], threads, [], ctx));
  assert.strictEqual(rows.reduce((a, r) => a + r.sent + r.received, 0), 0);
});

test('お知らせ・控え（行き先が対応不要）は、送った数に入れたうえで内訳も数える。会社がわからなければ相手のドメインで数える', () => {
  const rows = J(g.buildContactStats([
    own({ threadId: 't1', date: '2026-12-01 10:00' }),
    own({ threadId: 't4', date: '2026-12-01 10:30', externalDomains: 'sora.example、umi.example' }),
    own({ threadId: 't4', date: '2026-12-01 10:40', externalDomains: 'sora.example' }),
  ], threads, [], ctx));
  const r = pick(rows, '2026-11-30', '山川花子');
  assert.strictEqual(r.sent, 3);
  assert.strictEqual(r.sentNotice, 2);
  assert.strictEqual(r.threads, 2);
  assert.strictEqual(r.companies, 2); // ミナト商事 と sora.example
});

test('届いたメール：担当のスレッドに社外から届いた分。セールスのスレッドと対応不要は数えない。担当なしの CS のスレッドは「わからない」', () => {
  const rows = J(g.buildContactStats([
    ext({ threadId: 't1', date: '2026-12-01 09:00' }),
    ext({ threadId: 't1', date: '2026-12-02 09:00' }),
    ext({ threadId: 't5', date: '2026-12-01 09:00', externalDomains: 'sora.example' }),
    ext({ threadId: 't4', date: '2026-12-01 09:00', externalDomains: 'sora.example' }),
    ext({ threadId: 't3', date: '2026-12-01 09:00', externalDomains: 'tsuki.example' }),
    ext({ threadId: 'none', date: '2026-12-01 09:00' }), // 振り分けにないスレッド
  ], threads, [], ctx));
  assert.strictEqual(pick(rows, '2026-11-30', '山川花子').received, 2);
  assert.strictEqual(pick(rows, '2026-11-30', '山川花子').threads, 1);
  assert.strictEqual(pick(rows, '2026-11-30', '海野太郎').received, 0);
  assert.strictEqual(pick(rows, '2026-11-30', g.CONTACT_UNKNOWN).received, 1);
  assert.strictEqual(rows.reduce((a, r) => a + r.received, 0), 3);
});

test('社内チャット：CS のメンバーの投稿を名前で数える（名前の空白は無視）。チャットを読んでいる週だけ', () => {
  const rows = J(g.buildContactStats([], threads, [
    { created: '2026-12-01 10:00', sender: '山川 花子' },
    { created: '2026-12-02 10:00', sender: '山川花子' },
    { created: '2026-12-02 11:00', sender: '森田 一郎' },   // セールスは数えない
    { created: '2026-11-25 11:00', sender: '海野 太郎' },   // チャットを読み始めた週より前
  ], ctx));
  assert.strictEqual(pick(rows, '2026-11-30', '山川花子').chat, 2);
  assert.strictEqual(rows.reduce((a, r) => a + r.chat, 0), 2);
});

test('前回の行と合わせる：数え直さない古い週はそのまま残す。チャットを読めない週のチャットの数は前回の値', () => {
  const prev = [
    { week: '2026-11-16', person: '山川花子', sent: 9, sentNotice: 1, received: 4, threads: 5, companies: 4, chat: 7 },
    { week: '2026-11-23', person: '山川花子', sent: 1, sentNotice: 0, received: 1, threads: 1, companies: 1, chat: 5 },
    { week: '2026-11-30', person: '山川花子', sent: 1, sentNotice: 0, received: 0, threads: 1, companies: 1, chat: 9 },
  ];
  const fresh = [
    { week: '2026-11-23', person: '山川花子', sent: 3, sentNotice: 0, received: 2, threads: 2, companies: 2, chat: 0 },
    { week: '2026-11-23', person: '海野太郎', sent: 1, sentNotice: 0, received: 0, threads: 1, companies: 1, chat: 0 },
    { week: '2026-11-30', person: '山川花子', sent: 4, sentNotice: 0, received: 1, threads: 3, companies: 3, chat: 2 },
  ];
  const m = J(g.mergeContactRows(prev, fresh, '2026-11-23', '2026-11-30'));
  assert.deepStrictEqual(m.map((r) => [r.week, r.person, r.sent, r.chat]), [
    ['2026-11-16', '山川花子', 9, 7],  // 古い週：前回のまま
    ['2026-11-23', '山川花子', 3, 5],  // メールは数え直し、チャットは前回の値
    ['2026-11-23', '海野太郎', 1, 0],  // 前回にない行は 0 のまま
    ['2026-11-30', '山川花子', 4, 2],  // 今週：どちらも数え直し
  ]);
});

test('画面に出す形：直近の週だけを古い順に。今週に印。「わからない」はいちばん下。出す週に行がない人は出さない', () => {
  const row = (week, person, sent) => ({ week, person, sent, sentNotice: 0, received: 0, threads: sent, companies: sent, chat: 0 });
  const rows = [
    row('2026-11-16', '山川花子', 1), row('2026-11-16', '谷口次郎', 2),
    row('2026-11-23', '山川花子', 3), row('2026-11-23', g.CONTACT_UNKNOWN, 1), row('2026-11-23', '海野太郎', 0),
    row('2026-11-30', '山川花子', 5), row('2026-11-30', '海野太郎', 2),
    row('2026-12-07', '山川花子', 99), // 先の週（時計のずれ）は出さない
  ];
  const v = J(g.contactView(rows, ['山川花子', '海野太郎'], 2, '2026-12-03'));
  assert.deepStrictEqual(v.weeks, [
    { start: '2026-11-23', end: '2026-11-29', current: false }, { start: '2026-11-30', end: '2026-12-06', current: true }]);
  assert.deepStrictEqual(v.people.map((p) => p.name), ['山川花子', '海野太郎', g.CONTACT_UNKNOWN]); // 谷口は出す週に行がない
  // 並び順にいても、出す週に行がない人は出さない
  assert.deepStrictEqual(J(g.contactView(rows, ['山川花子', '海野太郎', '月岡三郎'], 2, '2026-12-03')).people.map((p) => p.name),
    ['山川花子', '海野太郎', g.CONTACT_UNKNOWN]);
  assert.strictEqual(v.people[0].cells['2026-11-30'].sent, 5);
  assert.strictEqual(v.people[2].cells['2026-11-30'], undefined);
  const all = J(g.contactView(rows, ['山川花子', '海野太郎'], 8, '2026-12-03'));
  assert.deepStrictEqual(all.people.map((p) => p.name), ['山川花子', '海野太郎', '谷口次郎', g.CONTACT_UNKNOWN]);
  assert.strictEqual(all.weeks.length, 3);
});

function ymd(offsetDays) {
  return new Date(Date.now() + 9 * 3600 * 1000 + (offsetDays || 0) * 86400000).toISOString().slice(0, 10);
}

function setup(email) {
  const gg = load();
  const row = (header, o) => header.map((h) => { const k = /\(([^)]+)\)/.exec(h)[1]; return k in o ? o[k] : ''; });
  const today = ymd(0);
  const start = gg.weekStartOf(ymd(-21)); // 3週前の月曜から取り込んでいる
  const mail = (o) => row(gg.MAIL_HEADER, Object.assign({ excluded: '', external_domains: 'minato.example', excerpt: 'ご案内します' }, o));
  const tabs = {
    設定_全般: [['項目 (key)', '値 (value)'], ['タイムゾーン', 'Asia/Tokyo'], ['メールを保管に移す日数', '90'],
      ['メールの取り込み開始日', start], ['チャットを読む日数', '14'], ['接点の画面を見られる立場', '管理者'], ['接点の画面に出す週の数', '8']],
    設定_メンバー: [['メール', '名前', '立場', '有効', '終了日'],
      ['cs1@ourco.example', '山川花子', 'CS', true, ''], ['cs2@ourco.example', '海野太郎', 'CS', true, ''],
      ['sales1@ourco.example', '森田一郎', 'セールス', true, ''], ['boss@ourco.example', '大空まもる', '管理者', true, '']],
    設定_振り分け: [['種類', '言葉'], ['CSの署名', 'カスタマーサクセス']],
    データ_メール: [gg.MAIL_HEADER,
      mail({ message_id: 'm1', thread_id: 't1', date: today + ' 09:00', from_email: 'cs1@ourco.example', from_kind: 'CS' }),
      mail({ message_id: 'm2', thread_id: 't1', date: today + ' 09:30', from_email: 'x@minato.example', from_kind: '外部', excerpt: 'ありがとうございます' }),
      mail({ message_id: 'm3', thread_id: 't2', date: today + ' 10:00', from_email: 'cs@ourco.example', from_kind: 'CS',
        excerpt: 'カスタマーサクセスの海野です。', external_domains: 'kawabe.example' }),
      mail({ message_id: 'm4', thread_id: 't1', date: today + ' 11:00', from_email: 'cs1@ourco.example', from_kind: 'CS', excluded: '広告' })],
    データ_振り分け: [gg.ROUTE_HEADER,
      row(gg.ROUTE_HEADER, { thread_id: 't1', last_date: today + ' 09:30', route: 'CS', owner: '山川花子', company: '株式会社ミナト商事' }),
      row(gg.ROUTE_HEADER, { thread_id: 't2', last_date: today + ' 10:00', route: 'CS', owner: '海野太郎', company: 'カワベ株式会社' })],
    データ_チャット: [gg.CHAT_MSG_HEADER,
      row(gg.CHAT_MSG_HEADER, { room: 'CS依頼', space: 's1', route: 'CS', message_id: 'c1', thread_id: 'ct1', created: today + ' 12:00',
        sender: '山川 花子', text: '対応しました' })],
  };
  const mock = gasMock(tabs, email);
  Object.assign(gg, mock.globals);
  return { g: gg, mock, today, start };
}

test('データ_接点を書く：取り込み開始の週から今週まで。除外したメールは数えない。同じ中身なら書き直さない', () => {
  const { g: gg, mock, today } = setup('boss@ourco.example');
  const msg = gg.buildContactsTab();
  assert.match(msg, /^接点の件数 4週分を数えた/);
  const data = J(mock.sheets['データ_接点'].data);
  assert.deepStrictEqual(data[0], J(gg.CONTACT_HEADER));
  assert.strictEqual(data.length, 1 + 4 * 2); // 4週 × CS 2人
  const week = gg.weekStartOf(today);
  const mine = data.filter((r) => r[0] === week && r[1] === '山川花子')[0];
  assert.deepStrictEqual(mine.slice(2), ['1', '0', '1', '1', '1', '1']); // 送った1・届いた1・スレッド1・会社1・チャット1
  const other = data.filter((r) => r[0] === week && r[1] === '海野太郎')[0];
  assert.deepStrictEqual(other.slice(2), ['1', '0', '0', '1', '1', '0']);
  // 2回目：前回の行と合わせても同じ中身
  const version = mock.props.BOARD_VERSION;
  gg.buildContactsTab();
  assert.strictEqual(mock.props.BOARD_VERSION, version);
});

test('接点の画面：設定「接点の画面を見られる立場」の人だけ。ほかの立場には出さず、呼ばれても返さない', () => {
  const boss = setup('boss@ourco.example');
  boss.g.buildContactsTab();
  const d = J(boss.g.getContactData(''));
  assert.strictEqual(d.same, false);
  assert.strictEqual(d.weeks.length, 4);
  assert.strictEqual(d.weeks[3].current, true);
  assert.deepStrictEqual(d.people.map((p) => p.name), ['山川花子', '海野太郎']);
  assert.strictEqual(d.people[0].cells[d.weeks[3].start].sent, 1);
  assert.strictEqual(d.mailStart, boss.start);
  assert.strictEqual(d.firstWeek, boss.start); // 取り込み開始が月曜なら、その週から
  // 印が同じなら、データは返さない
  assert.deepStrictEqual(J(boss.g.getContactData(d.version)), { same: true, version: d.version });

  const cs = setup('cs1@ourco.example');
  cs.g.buildContactsTab();
  assert.throws(() => cs.g.getContactData(''), /接点の画面を見る権限がありません/);
  const stranger = setup('someone@else.example');
  assert.throws(() => stranger.g.getContactData(''), /見る権限がありません/);

  assert.strictEqual(boss.g.canSeeContacts('管理者', { '接点の画面を見られる立場': '管理者、CS' }), true);
  assert.strictEqual(boss.g.canSeeContacts('CS', { '接点の画面を見られる立場': '管理者、CS' }), true);
  assert.strictEqual(boss.g.canSeeContacts('セールス', { '接点の画面を見られる立場': '管理者、CS' }), false);
  assert.strictEqual(boss.g.canSeeContacts('管理者', {}), false); // 設定が空なら、だれにも出さない
  assert.strictEqual(boss.g.canSeeContacts('', { '接点の画面を見られる立場': '管理者' }), false);
});
