// タブを軽くするときの、消す行・列の数え方。
const test = require('node:test');
const assert = require('node:assert');
const load = require('./load');

const g = load();

test('処理ログ：新しいほうから残す行数を超えた分だけ、古いほうから消す', () => {
  assert.strictEqual(g.oldRowsToDrop(410, 300), 110);
  assert.strictEqual(g.oldRowsToDrop(300, 300), 0);
  assert.strictEqual(g.oldRowsToDrop(12, 300), 0);
});

test('処理ログ：残す行数が空や 0 なら消さない', () => {
  assert.strictEqual(g.oldRowsToDrop(410, ''), 0);
  assert.strictEqual(g.oldRowsToDrop(410, 0), 0);
  assert.strictEqual(g.oldRowsToDrop(410, undefined), 0);
});

test('自動の記録：先頭から続く古い日の行だけを数える', () => {
  const dates = ['2026-10-30 09:00', '2026-10-31 18:20', '2026-11-01 08:00', '2026-11-02 10:00'];
  assert.strictEqual(g.leadingOlderThan(dates, '2026-11-01'), 2);
  assert.strictEqual(g.leadingOlderThan(dates, '2026-10-30'), 0);
  assert.strictEqual(g.leadingOlderThan(dates, '2027-01-01'), 4);
});

test('自動の記録：順が乱れていたり日時が読めなかったりしたら、そこで止める（新しい行は消さない）', () => {
  assert.strictEqual(g.leadingOlderThan(['2026-10-30 09:00', '2026-12-01 09:00', '2026-10-31 09:00'], '2026-11-15'), 1);
  assert.strictEqual(g.leadingOlderThan(['2026-10-30 09:00', '', '2026-10-31 09:00'], '2026-11-15'), 1);
  assert.strictEqual(g.leadingOlderThan(['2026-10-30 09:00'], ''), 0);
  assert.strictEqual(g.leadingOlderThan([], '2026-11-15'), 0);
});

test('使っていない行と列：空きが多いタブだけ、少し残して消す', () => {
  // 1000行 × 26列のタブで、中身は 235行 × 13列
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.gridTrim({ maxRows: 1000, maxCols: 26, lastRow: 235, lastCol: 13 }, 30, 2))),
    { rows: 735, cols: 11 });
  // 空きが少ないタブは触らない（毎回消して毎回増やすことにしない）
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.gridTrim({ maxRows: 285, maxCols: 15, lastRow: 235, lastCol: 13 }, 30, 2))),
    { rows: 0, cols: 0 });
});

test('使っていない行と列：見出しだけ・空のタブでも、行と列を1つは残す', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.gridTrim({ maxRows: 1000, maxCols: 26, lastRow: 1, lastCol: 5 }, 30, 2))),
    { rows: 969, cols: 19 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.gridTrim({ maxRows: 1000, maxCols: 26, lastRow: 0, lastCol: 0 }, 30, 2))),
    { rows: 969, cols: 23 });
});

test('列の少ないタブを読むとき、ない列は空として埋める', () => {
  assert.deepStrictEqual(Array.from(g.padRow(['a', 'b'], 4)), ['a', 'b', '', '']);
  assert.deepStrictEqual(Array.from(g.padRow(['a', 'b', 'c'], 2)), ['a', 'b', 'c']);
});

// ---- Apps Script のまね（gasmock）の上で、タブを実際に軽くする ----
const gasMock = require('./gasmock');

function ymd(offsetDays) {
  return new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10);
}

function slimTabs(gg, extra) {
  const log = [['日時 (ts)', '処理 (job)', '結果 (level)', '件数 (count)', '内容 (message)']];
  for (let i = 1; i <= 8; i++) log.push(['2026-12-0' + i + ' 09:00', '振り分け', 'OK', String(i), '行' + i]);
  const auto = [gg.AUTO_LOG_HEADER,
    ['1', ymd(-40) + ' 10:00', 't1', 'ミナト株式会社', '件名1', '未着手', '先方待ち', '返信した', ''],
    ['2', ymd(-35) + ' 10:00', 't2', 'ソラ株式会社', '件名2', '先方待ち', '追いかけ', '2営業日たった', ''],
    ['3', ymd(-3) + ' 10:00', 't3', 'カゼ株式会社', '件名3', '未着手', '完了', 'お礼で終わった', '']];
  return Object.assign({
    設定_全般: [['項目 (key)', '値 (value)'], ['タイムゾーン', 'Asia/Tokyo'], ['処理ログに残す行数', '5'], ['自動の記録を残す日数', '30']],
    設定_メンバー: [['メール (email)', '名前 (name)'], ['cs1@ourco.example', '架空 一郎']],
    入力_状態: [gg.MANUAL_HEADER, ['2026-12-01 10:00', 't1', '完了', '架空 一郎', '画面から']],
    処理ログ: log,
    データ_自動の記録: auto,
    データ_やること: [gg.TODO_HEADER, gg.TODO_HEADER.map((h, i) => (i === 0 ? 't3' : ''))],
  }, extra || {});
}

test('タブを軽くする：古い処理ログと古い自動の記録を消し、使っていない行と列を消す。中身は残る', () => {
  const gg = load();
  const mock = gasMock(slimTabs(gg), 'cs1@ourco.example');
  Object.assign(gg, mock.globals);

  const msg = gg.slimBoard();
  assert.match(msg, /処理ログ 3行/);
  assert.match(msg, /自動の記録 2行（30日より前）/);

  // 処理ログ：新しい5行と、いま足した「タブを軽くする」の1行
  const log = mock.sheets['処理ログ'].data;
  assert.deepStrictEqual(log.slice(1, 6).map((r) => r[3]), ['4', '5', '6', '7', '8']);
  assert.strictEqual(log[6][1], 'タブを軽くする');
  // 自動の記録：30日より前の2行だけが消え、番号3は残る
  assert.deepStrictEqual(mock.sheets['データ_自動の記録'].data.map((r) => r[0]), ['番号 (no)', '3']);
  // 使っていない行と列が減り、中身はそのまま
  const todo = mock.sheets['データ_やること'];
  assert.strictEqual(todo.grid.rows, 2 + 30);
  assert.strictEqual(todo.grid.cols, gg.TODO_HEADER.length + 2);
  assert.deepStrictEqual(Array.from(todo.data[0]), Array.from(gg.TODO_HEADER));
  assert.strictEqual(todo.data[1][0], 't3');
  // 人が直すタブ・人の操作を残すタブには触らない
  assert.strictEqual(mock.sheets['設定_全般'].grid.rows, 1000);
  assert.strictEqual(mock.sheets['入力_状態'].grid.rows, 1000);
  assert.strictEqual(mock.sheets['入力_状態'].grid.cols, 26);
  assert.strictEqual(mock.sheets['入力_状態'].data.length, 2);
});

test('タブを軽くする：設定が空なら、処理ログと自動の記録は消さない', () => {
  const gg = load();
  const tabs = slimTabs(gg);
  tabs['設定_全般'] = [['項目 (key)', '値 (value)'], ['タイムゾーン', 'Asia/Tokyo']];
  const mock = gasMock(tabs, 'cs1@ourco.example');
  Object.assign(gg, mock.globals);

  const msg = gg.slimBoard();
  assert.match(msg, /処理ログはそのまま/);
  assert.match(msg, /自動の記録はそのまま/);
  assert.strictEqual(mock.sheets['データ_自動の記録'].data.length, 4);
  assert.strictEqual(mock.sheets['処理ログ'].data.filter((r) => r[1] === '振り分け').length, 8);
});

test('タブを軽くする：1日に1回だけ動く', () => {
  const gg = load();
  const mock = gasMock(slimTabs(gg), 'cs1@ourco.example');
  Object.assign(gg, mock.globals);
  assert.match(gg.slimBoardDaily(), /タブを軽くした/);
  assert.strictEqual(gg.slimBoardDaily(), '');
});

test('軽くしたあと：下に書き足すと行が増え、列の少ないタブも読める', () => {
  const gg = load();
  const mock = gasMock(slimTabs(gg), 'cs1@ourco.example');
  Object.assign(gg, mock.globals);
  gg.slimBoard();

  // 空きの行（30行）より多く足しても、足りない分は行を足してから書く
  const auto = mock.sheets['データ_自動の記録'];
  const before = auto.grid.rows;
  const add = [];
  for (let i = 0; i < 40; i++) add.push([String(10 + i), ymd(0) + ' 09:00', 'x' + i, '', '', '未着手', '完了', '理由', '']);
  gg.appendDataRows_('データ_自動の記録', gg.AUTO_LOG_HEADER, add);
  assert.strictEqual(auto.data.length, 2 + 40);
  assert.ok(auto.grid.rows >= auto.data.length && auto.grid.rows > before);

  // 見出しより列の少ないタブ（列を消したあとで、見出しに列が増えた場合）を読んでも、ない列は空で返る
  const todo = mock.sheets['データ_やること'];
  const rows = gg.displayRows_('データ_やること', todo.grid.cols + 3);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].length, todo.grid.cols + 3);
  assert.strictEqual(rows[0][0], 't3');
  assert.strictEqual(rows[0][rows[0].length - 1], '');
});

test('メールの行：宛先の列は空で書く（どこからも読まないので残さない）。列の並びと、外部のドメインは変えない', () => {
  const gg = load();
  const mock = gasMock(slimTabs(gg), 'cs1@ourco.example');
  Object.assign(gg, mock.globals);
  const ctx = { members: {}, csGroups: ['cs-team@ourco.example'], salesGroups: [], internalDomains: ['ourco.example'] };
  const msg = {
    id: 'm1', threadId: 't1', internalDate: String(Date.UTC(2026, 11, 3, 1, 0)),
    payload: { headers: [
      { name: 'From', value: '架空 一郎 <cs1@ourco.example>' },
      { name: 'To', value: '架空 花子 <hanako@kakuu-shoji.example>' },
      { name: 'Cc', value: 'taro@kakuu-shoji.example' },
      { name: 'Subject', value: 'ご連絡' }] },
  };
  const row = Array.from(gg.mailRow_(msg, ctx, [], 200, 'Asia/Tokyo'));
  const col = (k) => row[gg.headerIndex(gg.MAIL_HEADER, k)];
  assert.strictEqual(row.length, gg.MAIL_HEADER.length);
  assert.strictEqual(gg.MAIL_HEADER[6], '宛先 (to_cc)');
  assert.strictEqual(col('to_cc'), '');
  assert.strictEqual(col('external_domains'), 'kakuu-shoji.example');
  assert.strictEqual(col('from_email'), 'cs1@ourco.example');
  assert.strictEqual(col('subject'), 'ご連絡');
});
