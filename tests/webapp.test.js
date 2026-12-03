// 画面のサーバー側：「完了」を押してもやることのタブを作り直さず、押した分だけを読み直すこと。
// 架空の会社・架空のメンバーだけで、Apps Script のまね（gasmock）の上で動かす。
const test = require('node:test');
const assert = require('node:assert');
const load = require('./load');
const gasMock = require('./gasmock');

function ymd(offsetDays) {
  const d = new Date(Date.now() + 9 * 3600 * 1000 + (offsetDays || 0) * 86400000);
  return d.toISOString().slice(0, 10);
}

function setup() {
  const g = load();
  const row = (header, o) => header.map((h) => {
    const k = /\(([^)]+)\)/.exec(h)[1];
    return k in o ? o[k] : '';
  });
  const today = ymd(-1); // 前の日のメール（押した時刻より前になるように）
  const tabs = {
    設定_全般: [['項目 (key)', '値 (value)', '説明 (note)'], ['タイムゾーン', 'Asia/Tokyo'], ['追いかけまでの営業日数', '2'],
      ['受注シートID', 'orders-id'], ['受注シートのタブ名', 'orders']],
    設定_メンバー: [['メール', '名前', '立場', '有効', '終了日'],
      ['cs1@ourco.example', '山川花子', 'CS', true, ''], ['sales1@ourco.example', '森田一郎', 'セールス', true, '']],
    設定_振り分け: [['種類', '言葉'], ['完了の候補', 'ありがとうございました']],
    データ_やること: [g.TODO_HEADER,
      row(g.TODO_HEADER, { thread_id: 'a', route: 'CS', state: '先方待ち', owner: '山川花子', company: 'ミナト株式会社', subject: '手順のご案内',
        since: today + ' 09:00', follow_on: ymd(3), reason: 'こちらが返信', last_date: today + ' 09:00', manual: 'FALSE' }),
      row(g.TODO_HEADER, { thread_id: 'b', route: '要確認', state: '未着手', owner: '', company: 'カワベ株式会社', subject: 'ご相談',
        since: today + ' 10:00', reason: '先方から連絡', last_date: today + ' 10:00', manual: 'FALSE' })],
    入力_状態: [g.MANUAL_HEADER],
    データ_振り分け: [g.ROUTE_HEADER,
      row(g.ROUTE_HEADER, { thread_id: 'b', last_date: today + ' 10:00', subject: 'ご相談', route: '要確認', reason: '決められない', company: 'カワベ株式会社' })],
    データ_決定報告の照合: [g.DECISION_MATCH_HEADER,
      row(g.DECISION_MATCH_HEADER, { posted: today + ' 11:00', company: '株式会社ソラ', result: '食い違い', order_row: '12',
        notes: '開始日：決定報告 2026-12-10／受注シート 2026-12-09', message_id: 'spaces/x/messages/1' })],
    データ_受注シートへの反映: [g.ORDERS_CHECK_HEADER,
      row(g.ORDERS_CHECK_HEADER, { type: '受注シートにあるのに請求シートにない', company: '株式会社ウミ', date: today, detail: '請求シートにない',
        order_row: '20', key: 'orders:nobill|ウミ|2027-01-01' })],
    入力_要確認の対応: [['日時 (at)', '種類 (kind)', 'キー (key)', '対応 (action)', 'だれ (by)', 'メモ (note)']],
    データ_自動の記録: [g.AUTO_LOG_HEADER,
      row(g.AUTO_LOG_HEADER, { no: '1', at: today + ' 09:01', thread_id: 'a', company: 'ミナト株式会社', subject: '手順のご案内',
        before: '未着手', after: '先方待ち', reason: 'こちらが返信' })],
    データ_契約: [g.CONTRACT_HEADER],
    設定_代理店: [['管理番号', '名前', '別名', 'メールのドメイン']],
    データ_メール: [g.MAIL_HEADER,
      row(g.MAIL_HEADER, { message_id: 'mb1', thread_id: 'b', date: today + ' 10:00', from_email: 'x@kawabe.example', from_kind: '外部',
        subject: 'ご相談', excerpt: '教えてください', rfc_message_id: '<b1@kawabe.example>' })],
  };
  const mock = gasMock(tabs, 'cs1@ourco.example');
  Object.assign(g, mock.globals);
  // どの部分を読み直したかを数える
  const calls = { todos: 0, reviews: 0 };
  const readTodos = g.readTodosForBoard_, sources = g.reviewSources_;
  g.readTodosForBoard_ = function () { calls.todos++; return readTodos.apply(null, arguments); };
  g.reviewSources_ = function () { calls.reviews++; return sources.apply(null, arguments); };
  return { g, mock, calls };
}

const ids = (list) => list.map((t) => t.threadId).sort();

test('「完了」：やることのタブは書き直さず、入力_状態に1行足すだけ。画面にはすぐ重ねて出る', () => {
  const { g, mock, calls } = setup();
  const d1 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.deepStrictEqual(ids(d1.board.waiting), ['a']);
  assert.strictEqual(d1.canContacts, false); // 設定「接点の画面を見られる立場」が空なら、接点のメニューはだれにも出さない
  assert.strictEqual(d1.reviews.length, 3);
  assert.deepStrictEqual(calls, { todos: 1, reviews: 1 });

  const r = g.resolveWaitingFromWeb('a', '先方待ち');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.before, '先方待ち');
  assert.strictEqual(mock.sheets['データ_やること'].writes, 0);
  assert.strictEqual(mock.sheets['入力_状態'].data.length, 2);

  // 同じ印で頼めば「変わりなし」、印が変われば作り直す。読み直すのは入力_状態だけ
  assert.strictEqual(g.getBoardData(d1.version).same, false);
  const d2 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.deepStrictEqual(ids(d2.board.waiting), []);
  assert.deepStrictEqual(calls, { todos: 1, reviews: 1 });
  assert.strictEqual(g.getBoardData(d2.version).same, true);

  // 画面の状態は「完了」なので、もう一度「先方待ちのつもり」で押すと止める。元に戻すと、また出る
  assert.strictEqual(g.resolveWaitingFromWeb('a', '先方待ち').ok, false);
  assert.strictEqual(g.setTodoStateFromWeb('a', '先方待ち', '完了').ok, true);
  const d3 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.deepStrictEqual(ids(d3.board.waiting), ['a']);
});

test('要確認の「完了」・自動の変更を元に戻す：1行足すだけで、もとのタブは読み直さない', () => {
  const { g, mock, calls } = setup();
  const d1 = JSON.parse(JSON.stringify(g.getBoardData('')));
  const dec = d1.reviews.filter((x) => x.kind === '決定報告と受注シート')[0];
  assert.strictEqual(g.resolveReviewFromWeb(dec.key, '確認済み', '').ok, true);
  const d2 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.strictEqual(d2.reviews.length, 2);
  assert.strictEqual(d2.reviewsHidden, 1);
  assert.strictEqual(calls.reviews, 1);

  assert.strictEqual(g.undoFromWeb('1').ok, true);
  assert.match(String(mock.sheets['データ_自動の記録'].data[1][8]), /山川花子/);
  const d3 = JSON.parse(JSON.stringify(g.getBoardData('')));
  // 先方待ち → 未着手 に戻したので、帯から一覧へ移る
  assert.deepStrictEqual(ids(d3.board.waiting), []);
  assert.ok(d3.board.groups.some((gr) => gr.items.some((t) => t.threadId === 'a' && t.state === '未着手')));
  assert.strictEqual(mock.sheets['データ_やること'].writes, 0);
});

test('要確認：設定で出さないことにした種類は帯に出さず、件数だけ返す。残すものには「何をするまで／なぜ要るか」が付く', () => {
  const { g, mock } = setup();
  const row = (header, o) => header.map((h) => { const k = /\(([^)]+)\)/.exec(h)[1]; return k in o ? o[k] : ''; });
  const today = ymd(-1);
  mock.sheets['データ_決定報告の照合'].data.push(
    row(g.DECISION_MATCH_HEADER, { posted: today, company: '株式会社クモ', result: '決定報告に報告がない（受注シートだけ）', order_row: '30' }),
    row(g.DECISION_MATCH_HEADER, { posted: today, company: '株式会社ホシ', result: '決定報告に報告がない（受注シートだけ）', order_row: '31' }),
    row(g.DECISION_MATCH_HEADER, { posted: today, company: '株式会社ツキ', result: '1件の報告に受注シートが複数行', order_row: '32' }));
  // 設定がなければ、これまでどおり全部出す
  const d1 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.strictEqual(d1.reviews.length, 6);
  assert.deepStrictEqual(d1.reviewsQuiet, {});
  const nobill = d1.reviews.filter((x) => x.title === '受注シートにあるのに請求シートにない')[0];
  assert.strictEqual(nobill.todo, '請求シートに登録するまで');
  assert.match(nobill.need, /請求されない/);

  // 設定を足すと（設定は5分覚えているので、覚えを捨ててから）、その種類は出ない。件数は返す
  mock.sheets['設定_全般'].data.push(['要確認に出さない種類', '決定報告に報告がない、1件の報告に受注シートが複数行']);
  Object.keys(mock.cache).forEach((k) => { delete mock.cache[k]; });
  const d2 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.strictEqual(d2.reviews.length, 3);
  assert.deepStrictEqual(d2.reviewsQuiet, { '決定報告に報告がない': 2, '1件の報告に受注シートが複数行': 1 });
});

test('データのタブを同じ中身で書き直そうとしたら、書かずに済ませる', () => {
  const { g, mock } = setup();
  const header = ['a (a)', 'b (b)'];
  g.replaceTextTab_('データ_ためし', header, [['1', 'x']]);
  const v1 = mock.props['BOARD_VERSION'];
  const writes = mock.sheets['データ_ためし'].writes;
  g.replaceTextTab_('データ_ためし', header, [['1', 'x']]);
  assert.strictEqual(mock.sheets['データ_ためし'].writes, writes);
  assert.strictEqual(mock.props['BOARD_VERSION'], v1);
  g.replaceTextTab_('データ_ためし', header, [['1', 'y']]);
  assert.ok(mock.sheets['データ_ためし'].writes > writes);
});

test('離れた行は、間が狭いものどうしでまとめて読む', () => {
  const g = load();
  const b = JSON.parse(JSON.stringify(g.rowBlocks_([3, 10, 40, 300, 320, 900], 60)));
  assert.deepStrictEqual(b.map((x) => [x.first, x.last]), [[3, 40], [300, 320], [900, 900]]);
});

test('「直す」（行き先）：やることは、そのスレッドの1行だけ直す。対応不要にしたら画面に出さない', () => {
  const { g, mock } = setup();
  const r1 = g.fixRouteFromWeb('b', { route: 'CS' });
  assert.strictEqual(r1.ok, true, r1.message);
  assert.strictEqual(mock.sheets['データ_やること'].writes, 1); // 1行の書き換えだけ（作り直しなら消してから書く）
  const d1 = JSON.parse(JSON.stringify(g.getBoardData('')));
  const b = d1.board.groups.flatMap((gr) => gr.items).filter((t) => t.threadId === 'b')[0];
  assert.strictEqual(b.route, 'CS');
  assert.strictEqual(d1.reviews.filter((x) => x.kind === 'メールの振り分け').length, 0);

  assert.strictEqual(g.fixRouteFromWeb('b', { route: '対応不要' }).ok, true);
  const d2 = JSON.parse(JSON.stringify(g.getBoardData('')));
  assert.strictEqual(d2.board.groups.flatMap((gr) => gr.items).filter((t) => t.threadId === 'b').length, 0);
});

test('詳細：2回目からは、シートを読まずに覚えた中身を返す。押した状態は重ねて出す。定期実行のあとは1回目から読まない', () => {
  const { g } = setup();
  let reads = 0;
  const rw = g.rowsWhere_;
  g.rowsWhere_ = function () { reads++; return rw.apply(null, arguments); };
  const d1 = JSON.parse(JSON.stringify(g.getTodoDetail('b')));
  assert.strictEqual(d1.ok, true);
  assert.strictEqual(d1.mails.length, 1);
  assert.match(d1.gmail, /rfc822msgid/);
  assert.ok(reads > 0);
  reads = 0;
  const d2 = JSON.parse(JSON.stringify(g.getTodoDetail('b')));
  assert.strictEqual(reads, 0);
  assert.strictEqual(d2.state, '未着手');
  // 完了を押したら、覚えた中身のまま状態だけ変わる
  assert.strictEqual(g.setTodoStateFromWeb('b', '完了', '未着手').ok, true);
  reads = 0;
  const d3 = JSON.parse(JSON.stringify(g.getTodoDetail('b')));
  assert.strictEqual(d3.state, '完了');
  assert.ok(d3.history.some((h) => h.value === '完了'));
  assert.strictEqual(reads, 0);

  // 定期実行のあと（画面のデータを先に作るとき）に、出ているスレッドの詳細も作っておく
  const t = setup();
  let reads2 = 0;
  const rw2 = t.g.rowsWhere_;
  t.g.rowsWhere_ = function () { reads2++; return rw2.apply(null, arguments); };
  t.g.warmWebCaches_();
  reads2 = 0;
  const w = JSON.parse(JSON.stringify(t.g.getTodoDetail('b')));
  assert.strictEqual(w.ok, true);
  assert.strictEqual(w.mails.length, 1);
  assert.strictEqual(reads2, 0);
});

test('ページを開くと、最初のデータがページに入って届く。データの中の「<」は script を壊さない形にする', () => {
  const { g, mock } = setup();
  // 件名に「</script>」が入っていても、ページが壊れないこと
  mock.sheets['データ_やること'].data[2][5] = '</script><b>ご相談';
  const html = g.doGet().getContent();
  const m = /<script>window\.BOOT_DATA = (.*?);<\/script>/s.exec(html);
  assert.ok(m, 'ページに最初のデータが入っている');
  assert.ok(m[1].indexOf('<') < 0);
  const d = JSON.parse(m[1]);
  assert.strictEqual(d.me.name, '山川花子');
  assert.strictEqual(d.same, false);
  const all = d.board.groups.flatMap((gr) => gr.items);
  assert.ok(all.some((t) => t.threadId === 'b' && t.subject === '</script><b>ご相談'));
  // 見る権限のない人には、データを入れない
  const other = setup();
  Object.assign(other.g, gasMock({ 設定_全般: [['項目 (key)', '値 (value)']], 設定_メンバー: [['メール', '名前', '立場', '有効', '終了日']] }, 'x@else.example').globals);
  const denied = other.g.doGet().getContent();
  assert.ok(denied.indexOf('BOOT_DATA') < 0);
  assert.match(denied, /見る権限がありません/);
});
