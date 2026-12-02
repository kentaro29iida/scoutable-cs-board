// 古いメールを保管のタブへ移す。架空の会社・架空の文面だけで、Apps Script のまね（gasmock）の上で動かす。
const test = require('node:test');
const assert = require('node:assert');
const load = require('./load');
const gasMock = require('./gasmock');
const J = (x) => JSON.parse(JSON.stringify(x));

test('保管に移すのは、日がたっていて、やることが完了（またはやることにしていない）スレッドだけ', () => {
  const g = load();
  const threads = [
    { threadId: 'a', lastDate: '2026-08-01 10:00' }, // 完了 → 移す
    { threadId: 'b', lastDate: '2026-08-01 10:00' }, // 先方待ちのまま → 残す
    { threadId: 'c', lastDate: '2026-08-01 10:00' }, // やることにしていない（対応不要など） → 移す
    { threadId: 'd', lastDate: '2026-11-30 10:00' }, // 新しい → 残す
  ];
  const picked = J(g.pickArchiveThreads(threads, { a: '完了', b: '先方待ち', d: '完了' }, '2026-09-01'));
  assert.deepStrictEqual(Object.keys(picked).sort(), ['a', 'c']);
});

test('解約の停止日：書き残した分といまの分を、会社ごとに申請の日が新しいほうで合わせる', () => {
  const g = load();
  const saved = { minato: { stop: '2026-09-30', day: '2026-08-20', company: 'ミナト' }, sora: { stop: '2026-10-31', day: '2026-09-15', company: 'ソラ' } };
  const current = { minato: { stop: '2027-01-31', day: '2026-12-01', company: 'ミナト' } };
  const m = J(g.mergeCancelStops(saved, current));
  assert.strictEqual(m.minato.stop, '2027-01-31');
  assert.strictEqual(m.sora.stop, '2026-10-31');
});

function ymd(offsetDays) {
  return new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10);
}

test('保管に移して、続きのメールが来たら元に戻す。解約の停止日は書き残す', () => {
  const g = load();
  const row = (header, o) => header.map((h) => { const k = /\(([^)]+)\)/.exec(h)[1]; return k in o ? o[k] : ''; });
  const old = ymd(-200), recent = ymd(-2);
  const mail = (o) => row(g.MAIL_HEADER, Object.assign({ excluded: '', external_domains: 'minato.example', groups: 'cs@ourco.example' }, o));
  const thread = (o) => row(g.THREAD_HEADER, o);
  const tabs = {
    設定_全般: [['項目 (key)', '値 (value)'], ['タイムゾーン', 'Asia/Tokyo'], ['メールを保管に移す日数', '90']],
    設定_振り分け: [['種類', '言葉'], ['解約申請の件名', '【休止・解約申請】']],
    データ_メール: [g.MAIL_HEADER,
      mail({ message_id: 'm1', thread_id: 'old', date: old + ' 10:00', from_email: 'x@minato.example', from_kind: '外部', subject: '継続の件', excerpt: 'お願いします' }),
      mail({ message_id: 'm2', thread_id: 'old', date: old + ' 11:00', from_email: 'cs1@ourco.example', from_kind: 'CS', subject: 'Re: 継続の件', excerpt: '承知しました' }),
      mail({ message_id: 'm3', thread_id: 'cancel', date: old + ' 12:00', from_email: 'cs1@ourco.example', from_kind: 'CS', subject: 'Re: 【休止・解約申請】ミナト', excerpt: 'サーバー停止日は2026年12月31日となります' }),
      mail({ message_id: 'm4', thread_id: 'new', date: recent + ' 09:00', from_email: 'y@sora.example', from_kind: '外部', subject: 'ご相談', excerpt: '教えてください' })],
    データ_スレッド: [g.THREAD_HEADER,
      thread({ thread_id: 'old', subject: '継続の件', first_date: old + ' 10:00', last_date: old + ' 11:00', count: '2', starter_kind: '外部', last_kind: 'CS' }),
      thread({ thread_id: 'cancel', subject: '【休止・解約申請】ミナト', first_date: old + ' 12:00', last_date: old + ' 12:00', count: '1', starter_kind: 'CS', last_kind: 'CS' }),
      thread({ thread_id: 'new', subject: 'ご相談', first_date: recent + ' 09:00', last_date: recent + ' 09:00', count: '1', starter_kind: '外部', last_kind: '外部' })],
    データ_振り分け: [g.ROUTE_HEADER,
      row(g.ROUTE_HEADER, { thread_id: 'old', last_date: old + ' 11:00', subject: '継続の件', route: 'CS', company: 'ミナト株式会社' }),
      row(g.ROUTE_HEADER, { thread_id: 'cancel', last_date: old + ' 12:00', subject: '【休止・解約申請】ミナト', route: '対応不要', company: 'ミナト株式会社' }),
      row(g.ROUTE_HEADER, { thread_id: 'new', last_date: recent + ' 09:00', subject: 'ご相談', route: 'CS', company: 'ソラ株式会社' })],
    データ_やること: [g.TODO_HEADER,
      row(g.TODO_HEADER, { thread_id: 'old', route: 'CS', state: '完了', last_date: old + ' 11:00' }),
      row(g.TODO_HEADER, { thread_id: 'new', route: 'CS', state: '未着手', last_date: recent + ' 09:00' })],
  };
  const mock = gasMock(tabs, 'cs1@ourco.example');
  Object.assign(g, mock.globals);

  const msg = g.archiveOldMail();
  assert.match(msg, /スレッド 2件（メール 3件）/);
  const ids = (name, col) => mock.sheets[name].data.slice(1).map((r) => r[col]);
  assert.deepStrictEqual(ids('データ_メール', 0), ['m4']);
  assert.deepStrictEqual(ids('データ_スレッド', 0), ['new']);
  assert.deepStrictEqual(ids('データ_振り分け', 0), ['new']);
  assert.deepStrictEqual(ids('データ_やること', 0), ['new']);
  assert.deepStrictEqual(ids('データ_メール_保管', 0).sort(), ['m1', 'm2', 'm3']);
  // 解約の停止日は書き残してあり、契約のまとめからも読める
  assert.strictEqual(mock.sheets['データ_解約の停止日'].data[1][3], '2026-12-31');
  assert.strictEqual(J(g.allCancelStops(['【休止・解約申請】']))[mock.sheets['データ_解約の停止日'].data[1][0]].stop, '2026-12-31');

  // もう一度動かしても、重ねて移さない
  assert.match(g.archiveOldMail(), /終わったスレッドはありません/);

  // 保管したスレッドに続きのメールが来たら、メールとスレッドを元に戻す
  const reply = mail({ message_id: 'm5', thread_id: 'old', date: ymd(0) + ' 08:00', from_email: 'x@minato.example', from_kind: '外部', subject: 'Re: 継続の件', excerpt: 'また相談です' });
  g.appendDataRows_('データ_メール', g.MAIL_HEADER, [reply]);
  g.updateThreads_([reply]);
  assert.deepStrictEqual(ids('データ_メール', 0).sort(), ['m1', 'm2', 'm4', 'm5']);
  const restored = mock.sheets['データ_スレッド'].data.slice(1).filter((r) => r[0] === 'old')[0];
  assert.strictEqual(restored[g.THREAD_HEADER.indexOf('件数 (count)')], 3);
  assert.strictEqual(String(restored[g.THREAD_HEADER.indexOf('起点の区分 (starter_kind)')]), '外部');

  // 戻したスレッドを、日がたってまた移しても、保管のタブに重ならない
  mock.sheets['データ_スレッド'].data.forEach((r) => { if (r[0] === 'old') r[3] = old + ' 13:00'; });
  mock.sheets['データ_やること'].data.push(row(g.TODO_HEADER, { thread_id: 'old', route: 'CS', state: '完了' }));
  g.touchBoard_(); // 上でタブを直接書き換えたので、覚えた中身を捨てる
  g.archiveOldMail();
  assert.deepStrictEqual(ids('データ_メール_保管', 0).sort(), ['m1', 'm2', 'm3', 'm5']);
  assert.strictEqual(ids('データ_スレッド_保管', 0).filter((x) => x === 'old').length, 1);
});
