// 自動生成：npm run bundle（直接編集しない）
// ===== Config.js =====
/**
 * 設定タブの読み取り。設定はコードに書かず、CSボードのスプレッドシートの「設定_」タブに置く（§11）。
 */

var SHEETS = {
  GENERAL: '設定_全般',
  MEMBERS: '設定_メンバー',
  AGENCIES: '設定_代理店',
  LOG: '処理ログ',
  ORDERS: 'データ_受注'
};

/** 設定_全般を {項目: 値} で返す。 */
function getGeneralSettings() {
  var rows = readTable_(SHEETS.GENERAL);
  var out = {};
  rows.forEach(function (r) {
    var key = String(r[0] || '').trim();
    if (key) out[key] = r[1];
  });
  return out;
}

/** 必須の設定値。空なら止める。 */
function requireSetting_(settings, key) {
  var v = settings[key];
  if (v === '' || v == null) throw new Error('設定_全般の「' + key + '」が空です');
  return String(v).trim();
}

/** 設定_代理店から代理店の索引を作る。 */
function getAgencyIndex() {
  return buildAgencyIndex(readTable_(SHEETS.AGENCIES));
}

// ===== Main.js =====
/**
 * スプレッドシートを開いたときにメニューを出す。手で動かす入口。
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('CSボード')
    .addItem('受注シートを読み取る', 'menuImportOrders')
    .addToUi();
}

function menuImportOrders() {
  var msg = importOrders();
  SpreadsheetApp.getUi().alert(msg);
}

// ===== Normalize.js =====
/**
 * 会社名・代理店名の照合用の正規化（純粋関数。GAS と Node のテストの両方で動く）。
 * 要件定義 §9.1。
 */

/** NFKC で直らない異体字・記号の置き換え表。必要に応じて足す。 */
var VARIANT_CHARS = {
  '⻄': '西', // ⻄ CJK部首補助（NFKC で直らない）
  '⺟': '母', // ⺟
  '‧': '・', // ‧ ハイフネーションポイント
  '・': '・',
  '･': '・'
};

/** 法人格。照合キーと表示用の短い社名の両方で外す。 */
var LEGAL_FORMS = [
  '株式会社', '有限会社', '合同会社', '合資会社', '合名会社',
  '一般社団法人', '一般財団法人', '公益社団法人', '公益財団法人',
  '社会福祉法人', '社会医療法人財団', '社会医療法人', '医療法人社団', '医療法人財団', '医療法人',
  '学校法人', '弁理士法人', '税理士法人', '生活協同組合連合会', '生活協同組合',
  '(株)', '(有)', '(合)'
];

function replaceVariants_(s) {
  return String(s == null ? '' : s).replace(/[⻄⺟‧・･]/g, function (c) {
    return VARIANT_CHARS[c] || c;
  });
}

/** NFKC と異体字の置き換えをしてから前後の空白を落とす。表示にも使える形。 */
function cleanText(s) {
  return replaceVariants_(String(s == null ? '' : s).normalize('NFKC')).replace(/\s+/g, ' ').trim();
}

/** 法人格を外す。表示用（空白は残す）。 */
function stripLegalForms(s) {
  var t = cleanText(s);
  LEGAL_FORMS.forEach(function (f) {
    t = t.split(f).join(' ');
  });
  return t.replace(/\s+/g, ' ').trim();
}

/** 照合キー：法人格・空白・中黒・記号を外して英字を小文字にする。 */
function nameKey(s) {
  return stripLegalForms(s)
    .replace(/[\s・.,、。'"「」『』]/g, '')
    .toLowerCase();
}

// ===== OrderParse.js =====
/**
 * 受注シート（orders）の1行を CSボードの形に読み替える（純粋関数）。
 * 要件定義 §9.2（会社名欄の型）、§18.5（9/1〜9/7 の古い形式）。
 */

var ORDER_MARKS_RE = /^[\u{1F338}\u{1F992}\u{1F35A}\s]+/u; // 🌸 🦒 🍚
var LEGAL_FORM_RE = /(株式会社|有限会社|合同会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|社会福祉法人|医療法人社団|医療法人財団|医療法人|学校法人|弁理士法人|税理士法人|\(株\))/;

/**
 * 会社名欄を分解する。
 * @param {string} raw 受注シート I 列の値
 * @param {function(string):?Object} findAgency 名前から代理店を引く関数（なければ null）
 * @return {{company:string, operator:string, agencyHint:string, subAgency:string,
 *           forAgent:boolean, added:boolean, selfUse:boolean, resale:boolean, notes:string[]}}
 */
function parseCompanyCell(raw, findAgency) {
  findAgency = findAgency || function () { return null; };
  var out = { company: '', operator: '', agencyHint: '', subAgency: '',
              forAgent: false, added: false, selfUse: false, resale: false, notes: [] };
  var s = cleanText(raw);

  if (/\[for ?AG\]|\(for ?AGENT\)|forエージェント/i.test(s)) out.forAgent = true;
  if (/^\[追加\]/.test(s)) out.added = true;
  s = s.replace(/\[for ?AG\]|\(for ?AGENT\)|^\[追加\]/gi, '').replace(ORDER_MARKS_RE, '').trim();

  // かっこの中身を取り出して意味ごとに振り分ける
  var groups = [];
  s = s.replace(/\(([^()]*)\)/g, function (_, inner) { groups.push(inner.trim()); return ' '; });
  // 閉じかっこが欠けた末尾の「(…」も拾う
  s = s.replace(/\(([^()]*)$/, function (_, inner) { groups.push(inner.trim()); return ' '; });

  groups.forEach(function (g) {
    if (/内部利用/.test(g)) {
      var m = g.match(/内部利用\s*[:：]\s*(.+)$/);
      var before = g.split(/内部利用/)[0].replace(/[\/:：\s]+$/, '').trim();
      if (before) {
        var mm = before.match(/^(.+?)\s*[:：]\s*(.+)$/);
        if (mm) { out.agencyHint = mm[1].trim(); out.subAgency = mm[2].trim(); }
        else out.agencyHint = before;
      }
      if (m) {
        // 「運用会社（内部利用：利用企業）」：かっこの外が運用会社
        out.company = m[1].trim();
        out.operator = 'pending';
      } else {
        // 「利用企業（代理店/内部利用）」：かっこの外が利用企業、運用は代理店
        out.operator = before;
      }
    } else if (/^(経由|代理店)\s*[:：]/.test(g)) {
      out.agencyHint = g.replace(/^(経由|代理店)\s*[:：]\s*/, '').trim();
    } else if (/再販/.test(g)) {
      out.resale = true;
      out.agencyHint = g.split(/[\/:：]/)[0].trim();
    } else if (g === '自社採用') {
      out.selfUse = true;
    } else if (/[:：]/.test(g)) {
      var p = g.split(/[:：]/);
      out.agencyHint = p[0].trim();
      out.subAgency = p.slice(1).join(':').trim();
    } else if (findAgency(g)) {
      out.agencyHint = g;
    } else if (g) {
      out.notes.push(g);
    }
  });

  // かっこの外の「Ｘ 内部利用：Ｙ」（古い形式）
  var outside = s.match(/^(.*?)\s*内部利用\s*[:：]\s*(.+)$/);
  if (outside) {
    out.operator = firstCompanyToken_(outside[1]);
    out.company = firstCompanyToken_(outside[2]);
    return finish_(out);
  }

  var base = firstCompanyToken_(s);
  if (out.operator === 'pending') {
    out.operator = base;
    if (!out.company) out.company = base;
  } else {
    out.company = base;
  }
  return finish_(out);
}

/** 先頭の会社名だけを取り出す（後ろに続く媒体名やメモを落とす）。 */
function firstCompanyToken_(s) {
  var t = cleanText(s).replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1')
    .split(/[\/／]/)[0].trim();
  if (!t) return '';
  var m = t.match(LEGAL_FORM_RE);
  if (m) {
    var idx = t.indexOf(m[0]);
    if (idx === 0) {
      // 「株式会社ＸＹＺ 媒体…」：法人格のあとの最初の空白まで
      var rest = t.slice(m[0].length).trim();
      return (m[0] + rest.split(' ')[0]).trim();
    }
    // 「ＸＹＺ株式会社 媒体…」：法人格まで
    return t.slice(0, idx + m[0].length).trim();
  }
  return t.split(' ')[0];
}

function finish_(out) {
  if (out.operator === 'pending') out.operator = '';
  out.company = cleanText(out.company)
    .replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1');
  out.operator = cleanText(out.operator);
  return out;
}

/** 受注の種類（D:延長, E:トライアル）。 */
function orderKind(extension, trial) {
  if (asBool_(trial)) return 'トライアル';
  if (asBool_(extension)) return '延長';
  return '本契約';
}

function asBool_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

/**
 * 代理店の索引を作る。rows は設定_代理店の [管理番号, 代理店名, 別名, ドメイン, ...]。
 * 戻り値は名前（正規化キー）→ {id, name} の対応。
 */
function buildAgencyIndex(rows) {
  var idx = {};
  rows.forEach(function (r) {
    var id = String(r[0] || '').trim(), name = String(r[1] || '').trim();
    if (!id || !name) return;
    var entry = { id: id, name: name };
    [name].concat(String(r[2] || '').split(/[、,]/)).forEach(function (a) {
      var k = nameKey(a);
      if (k && !idx[k]) idx[k] = entry;
    });
  });
  return idx;
}

/** 代理店名の記入から代理店を引く。直販は {id:'DIRECT'}。見つからなければ null。 */
function lookupAgency(index, text) {
  var t = cleanText(text);
  if (!t) return null;
  if (/直販|^無/.test(t)) return { id: 'DIRECT', name: '直販' };
  return index[nameKey(t)] || null;
}

// ===== Orders.js =====
/**
 * 手順2：受注シートを読み、CSボードの「データ_受注」に書き出す。
 * 受注シートの列（§1.3）：B 日付, C 請求記入済, D 延長, E トライアル, F CS対応済, G for AGENT,
 * H 🌸🦒, I 会社名, J 代理店, K 媒体, L 自動更新, M 単月売上, N 利用期間, O 長期割, P グロス,
 * Q オンボ希望, R 稼働開始日, S 利用期間, T 稼働終了予定日, X トライアルに必要な情報
 */

var ORDER_HEADER = [
  '行 (row)', '日付 (order_date)', '種類 (kind)', '会社 (company)', '照合キー (company_key)',
  '運用会社 (operator)', '代理店番号 (agency_id)', '代理店 (agency)', '代理店の記入 (agency_raw)',
  '媒体 (media)', '自動更新 (auto_renew)', '単月売上 (monthly)', '利用期間 (months)', '長期割 (discount)',
  'グロス (gross)', '稼働開始日 (start)', '稼働終了予定日 (end)', 'CS対応済 (cs_done)',
  'トライアルの情報 (trial_info)', '会社名の記入 (raw_name)', '確認が要る (flags)', 'メモ (notes)'
];

function importOrders() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var id = requireSetting_(settings, '受注シートID');
    var tab = requireSetting_(settings, '受注シートのタブ名');
    var startRow = Number(settings['受注シートの読み取り開始行'] || 6);

    var src = SpreadsheetApp.openById(id).getSheetByName(tab);
    if (!src) throw new Error('受注シートにタブ「' + tab + '」がありません');
    var last = src.getLastRow();
    var values = src.getRange(startRow, 1, Math.max(last - startRow + 1, 0), 24).getValues();

    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var out = [], skippedAgent = 0, skippedBlank = 0;

    values.forEach(function (r, i) {
      var rowNo = startRow + i;
      var date = r[1], raw = r[8];
      if (!date && !raw) return;
      // 会社名欄が空の行（末尾の 2099/12/31 の見本行など）は追うものがないので飛ばす
      if (!cleanText(raw)) { skippedBlank++; return; }
      var p = parseCompanyCell(raw, find);
      if (p.forAgent || String(r[6]).toUpperCase() === 'TRUE') { skippedAgent++; return; }

      var agencyRaw = cleanText(r[9]);
      var agency = find(agencyRaw) || (p.agencyHint && find(p.agencyHint)) || null;
      // 確認が要るもの（人が見て直す）と、ただのメモを分ける
      var flags = [], notes = [];
      if (!p.company) flags.push('会社名が読めない');
      if (!agency) flags.push(agencyRaw ? '代理店が特定できない（記入：' + agencyRaw + '）' : '代理店の記入がない');
      if (p.added) notes.push('追加');
      if (p.resale) notes.push('再販');
      if (p.selfUse) notes.push('自社採用');
      if (p.subAgency) notes.push('2次代理店：' + p.subAgency);

      out.push([
        rowNo, date, orderKind(r[3], r[4]), p.company, nameKey(p.company),
        p.operator, agency ? agency.id : '', agency ? agency.name : '', agencyRaw,
        r[10], r[11], r[12], r[13], r[14], r[15], r[17], r[19], r[5],
        r[23], cleanText(raw), flags.join('、'), notes.join('、')
      ]);
    });

    replaceDataTab_(SHEETS.ORDERS, ORDER_HEADER, out);
    var unknown = out.filter(function (r) { return r[20]; }).length;
    var msg = '受注 ' + out.length + '件を読み取り（for AGENT ' + skippedAgent + '件と会社名が空の行 ' +
      skippedBlank + '件は除外、確認が要る ' + unknown + '件）';
    log_('受注シートの読み取り', unknown ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}

// ===== Repo.js =====
/**
 * データの読み書きを1か所にまとめる（§12.2）。
 * 既存シート（受注・請求・経営管理）は openById で開いて読むだけ。書き込みは CSボード自身のシートだけ。
 */

function board_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/** CSボードのタブを、見出し行を除いて2次元配列で返す。 */
function readTable_(sheetName) {
  var sh = board_().getSheetByName(sheetName);
  if (!sh) throw new Error('タブ「' + sheetName + '」がありません');
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues()
    .filter(function (r) { return String(r[0]).trim() !== ''; });
}

/** 既存シートを読み取り専用で読む（書き込み用の関数は用意しない）。 */
function readExternalRange_(spreadsheetId, a1) {
  return SpreadsheetApp.openById(spreadsheetId).getRange(a1).getValues();
}

/** データ用のタブを丸ごと書き直す（スクリプトだけが書くタブ）。 */
function replaceDataTab_(sheetName, header, rows) {
  var ss = board_();
  var sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
  sh.setFrozenRows(1);
}

/** 処理ログに1行足す。 */
function log_(job, level, count, message) {
  var sh = board_().getSheetByName(SHEETS.LOG);
  if (!sh) return;
  sh.appendRow([Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), job, level, count, message]);
}

/** 同時に動かないようにロックして実行する。 */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) throw new Error('ほかの処理が動いているため中止しました');
  try { return fn(); } finally { lock.releaseLock(); }
}
