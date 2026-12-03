/**
 * 手順6：振り分けの結果を CSボードの「データ_振り分け」に書き出す。
 * あわせて、CS に結果を確かめてもらう「振り分けの確認」シート（別ファイル）を作り、集計する。
 */

var ROUTE_HEADER = [
  'スレッドID (thread_id)', '最後 (last_date)', '件名 (subject)', '行き先 (route)', '理由 (reason)',
  '会社 (company)', '会社の手がかり (company_by)', '代理店 (agency)', '担当 (owner)', '最後の区分 (last_kind)',
  '外部が書いた (external_wrote)', '最新の抜粋 (excerpt)', '届いたグループ (groups)', '人が直した (fixed)',
  '担当の手がかり (owner_by)'
];

var ROUTE_FIX_HEADER = ['日時 (at)', 'スレッドID (thread_id)', '項目 (field)', '値 (value)', 'だれ (by)', 'メモ (note)'];
var DOMAIN_COMPANY_HEADER = ['日時 (at)', 'ドメイン (domain)', '会社 (company)', 'だれ (by)', '元のスレッド (thread_id)'];

/** 入力_振り分けの修正（タブがなければ空）。 */
function routeFixes_() {
  return latestRouteFixes(hasTab_(SHEETS.ROUTE_FIXES) ? displayRows_(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER.length) : []);
}

/** 入力_ドメインの会社（タブがなければ空）。 */
function knownDomains_() {
  return knownDomainsFrom(hasTab_(SHEETS.DOMAIN_COMPANIES) ? displayRows_(SHEETS.DOMAIN_COMPANIES, DOMAIN_COMPANY_HEADER.length) : []);
}

/**
 * Zoho 商談の担当（会社の照合キー → 設定_メンバーの氏名）。同じ会社の商談が複数あれば、更新日が新しいもの。
 * Zoho は「山川 花子」のように空白入りなので、空白を除いて設定_メンバーの氏名と合わせる。
 */
function dealOwners_() {
  // Zoho 商談（約1,000行）は週1回しか変わらないので、商談のタブが変わるまで覚えておく（メンバーの変更は10分で効く）
  var props = PropertiesService.getScriptProperties().getProperties();
  return webCache_('dealOwners|' + tabsVersion(props, [SHEETS.ZOHO_DEALS]), 600, dealOwnersRead_);
}

function dealOwnersRead_() {
  if (!hasTab_(SHEETS.ZOHO_DEALS)) return {};
  var members = {};
  activeMembers_().forEach(function (m) { members[cleanText(m.name).replace(/\s+/g, '')] = m.name; });
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };
  var latest = {};
  readTable_(SHEETS.ZOHO_DEALS).forEach(function (r) {
    var key = nameKey(r[D('company')]), name = members[cleanText(r[D('owner')]).replace(/\s+/g, '')];
    var updated = String(r[D('updated')] instanceof Date ? r[D('updated')].getTime() : r[D('updated')]);
    if (key && name && (!latest[key] || updated >= latest[key].updated)) latest[key] = { name: name, updated: updated };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { out[k] = latest[k].name; });
  return out;
}

/** 会社名の辞書：契約・ヨミ・受注に加えて、Zoho の取引先と商談（見込み客）の会社名も使う。 */
var COMPANY_NAMES_KEY_ = 'companyNames';

/**
 * 辞書のもとの会社名（重なりなし）。5つのタブ（約3,000行）を読むので、6時間覚えておく。
 * 受注・請求・Zoho・契約・ヨミを書き直したとき（replaceDataTab_）に捨てて、次に使うときに作り直す。
 */
function companyNames_() {
  return webCache_(COMPANY_NAMES_KEY_, 21600, function () {
    var seen = {}, out = [];
    [].concat(
      columnValues_(SHEETS.CONTRACTS, CONTRACT_HEADER, 'company'),
      columnValues_(SHEETS.YOMI, YOMI_HEADER, 'company'),
      columnValues_(SHEETS.ORDERS, ORDER_HEADER, 'company'),
      columnValues_(SHEETS.ZOHO_ACCOUNTS, ZOHO_ACCOUNT_HEADER, 'company'),
      columnValues_(SHEETS.ZOHO_DEALS, ZOHO_DEAL_HEADER, 'company')
    ).forEach(function (n) { n = String(n).trim(); if (n && !seen[n]) { seen[n] = true; out.push(n); } });
    return out;
  });
}

function companyDictionary_(agencies) {
  return buildCompanyDictionary(companyNames_(), agencies || getAgencyIndex());
}

/** 振り分けの1件を、データ_振り分けの1行にする。 */
function routeRow_(x) {
  return [x.threadId, x.lastDate, x.subject, x.route, x.reason, x.company, x.companyBy, x.agency, x.owner,
    x.lastKind, x.externalWrote, x.excerpt, x.groups, x.fixed || '', x.ownerBy || ''];
}

/** 設定_代理店の「メールのドメイン」から、ドメイン → 代理店 の対応を作る。 */
function agencyByDomain_() {
  var out = {};
  readTable_(SHEETS.AGENCIES).forEach(function (r) {
    var id = String(r[0] || '').trim(), name = String(r[1] || '').trim();
    if (!id || !name) return;
    String(r[3] || '').split(/[、,\s]+/).forEach(function (d) {
      d = d.trim().toLowerCase();
      if (d && !out[d]) out[d] = { id: id, name: name };
    });
  });
  return out;
}

/** 有効なメンバー（設定_メンバー）。 */
function activeMembers_() {
  return readTable_(SHEETS.MEMBERS).filter(function (r) {
    return r[3] === true || String(r[3]).toUpperCase() === 'TRUE';
  }).map(function (r) {
    // 担当の終了日（退職・異動の日）。この日を過ぎたら、新しく担当を振らない
    var until = r[4] instanceof Date ? Utilities.formatDate(r[4], boardTimeZone_(), 'yyyy-MM-dd') : normalizeDateCell(r[4], boardTimeZone_());
    return { email: String(r[0]).trim().toLowerCase(), name: String(r[1] || '').trim(), role: String(r[2] || '').trim(),
             until: until || '', kana: String(r[5] || '').trim() };
  });
}

/** データのタブから、指定した見出しの列の値を集める（タブがなければ空）。 */
function columnValues_(sheetName, header, key) {
  if (!hasTab_(sheetName)) return [];
  var i = headerIndex(header, key);
  return readTable_(sheetName).map(function (r) { return String(r[i] || ''); }).filter(function (v) { return v; });
}

function buildRouteTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var list = function (key) {
      return String(settings[key] || '').split(/[,、\s]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(function (s) { return s; });
    };
    var agencies = getAgencyIndex();

    var ctx = {
      rules: routeRulesFrom(readTable_(SHEETS.ROUTE_RULES)),
      csGroups: list('CSのグループアドレス'),
      salesGroups: list('セールスのグループアドレス'),
      members: activeMembers_(),
      today: Utilities.formatDate(new Date(), boardTimeZone_(settings), 'yyyy-MM-dd'),
      agencyByDomain: agencyByDomain_(),
      companies: companyDictionary_(agencies),
      agencyIndex: agencies,
      dealOwners: dealOwners_(),
      knownDomains: knownDomains_()
    };

    var T = function (k) { return headerIndex(THREAD_HEADER, k); };
    var threadRows = displayRows_(SHEETS.THREADS, THREAD_HEADER.length);
    var threads = threadRows.map(function (r) {
      return {
        threadId: r[T('thread_id')], subject: r[T('subject')], lastDate: normalizeDateTime(r[T('last_date')]),
        starterKind: r[T('starter_kind')], lastKind: r[T('last_kind')], externalDomains: r[T('external_domains')],
        groups: r[T('groups')], excludeReason: r[T('excluded')], lastExcerpt: r[T('excerpt')]
      };
    });
    var M = function (k) { return headerIndex(MAIL_HEADER, k); };
    var msgs = displayRows_(SHEETS.MAILS, MAIL_HEADER.length).map(function (r) {
      return {
        threadId: r[M('thread_id')], date: normalizeDateTime(r[M('date')]), fromEmail: r[M('from_email')],
        fromName: r[M('from_name')], fromKind: r[M('from_kind')], subject: r[M('subject')],
        externalDomains: r[M('external_domains')], groups: r[M('groups')], excluded: r[M('excluded')], excerpt: r[M('excerpt')],
        companyHints: r[M('company_hints')], signature: r[M('signature')], ownText: r[M('own_text')]
      };
    });

    var fixes = routeFixes_();
    var routed = routeThreads(threads, msgs, ctx).map(function (x) { return applyRouteFix(x, fixes[x.threadId]); });
    var rows = routed.map(routeRow_);
    replaceTextTab_(SHEETS.ROUTES, ROUTE_HEADER, rows);

    var count = {};
    routed.forEach(function (x) { count[x.route] = (count[x.route] || 0) + 1; });
    var parts = Object.keys(ROUTE).map(function (k) { return ROUTE[k] + ' ' + (count[ROUTE[k]] || 0); });
    var msg = '振り分け ' + rows.length + 'スレッド（' + parts.join('、') + '）';
    var pitches = routed.filter(function (x) { return /^フォームからの営業メール/.test(x.reason); }).length;
    if (pitches) msg += '。うちフォームからの営業メール ' + pitches + '件は対応不要にした';
    log_('振り分け', 'OK', rows.length, msg);
    return msg;
  });
}

/** CSボードのタブを、見えている文字のまま読む（日時を日付型にしない）。 */
function displayRows_(sheetName, width) {
  // 1回の実行のあいだは、読んだ中身を覚えて使い回す（振り分け → やること → 受注シートへの反映 で、データ_メールを何度も読まないため）。
  // そのタブに書いたら touchBoard_ が捨てる
  var memoKey = sheetName + '|' + width;
  if (RUN_ROWS_[memoKey]) return RUN_ROWS_[memoKey].slice();
  var sh = board_().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, width).getDisplayValues().filter(function (r) { return r[0]; });
  RUN_ROWS_[memoKey] = rows;
  return rows.slice();
}

/** displayRows_ が1回の実行のあいだ覚えておく中身（タブ名|列の数 → 行）。 */
var RUN_ROWS_ = {};

/** そのタブについて覚えた中身を捨てる（書いたあと。名前がなければ全部）。 */
function forgetRunRows(sheetName) {
  Object.keys(RUN_ROWS_).forEach(function (k) {
    if (!sheetName || k.indexOf(sheetName + '|') === 0) delete RUN_ROWS_[k];
  });
}

// ---- 振り分けの確認（CS に結果を見てもらう） ----

var ROUTE_CHECK_KEY_ = 'ROUTE_CHECK_SHEET_ID';
var ROUTE_CHECK_HEADER_ = ['スレッドID', '最後', '件名', '会社', '最新の抜粋', 'ルールの行き先', 'ルールの理由',
  '合っている？', '正しい行き先（違うときだけ）', 'メモ'];

/**
 * 直近 days 日のスレッドの振り分け結果を、別のスプレッドシートに書き出す。
 * CS（設定_メンバーの立場が CS）と管理者を編集者にする。CSボード本体の権限は変えない。
 */
function createRouteCheckSheet(days) {
  var settings = getGeneralSettings();
  var tz = boardTimeZone_(settings);
  days = Number(days || settings['振り分けの確認の日数'] || 7);
  var since = Utilities.formatDate(new Date(Date.now() - days * 86400000), tz, 'yyyy-MM-dd HH:mm');
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var rows = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length)
    .filter(function (r) { return normalizeDateTime(r[R('last_date')]) >= since; })
    .map(function (r) {
      return [r[R('thread_id')], r[R('last_date')], r[R('subject')], r[R('company')], r[R('excerpt')],
        r[R('route')], r[R('reason')], '', '', ''];
    });
  if (!rows.length) return '直近 ' + days + '日のスレッドがありません';

  var title = 'CSボード 振り分けの確認 ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var ss = SpreadsheetApp.create(title);
  var sh = ss.getSheets()[0].setName('確認');
  sh.getRange(1, 1, 1, ROUTE_CHECK_HEADER_.length).setValues([ROUTE_CHECK_HEADER_]).setFontWeight('bold');
  sh.getRange(2, 1, rows.length, ROUTE_CHECK_HEADER_.length).setNumberFormat('@').setValues(safeRows_(rows));
  sh.setFrozenRows(1);
  sh.getRange(2, 8, rows.length, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['合っている', '違う'], true).build());
  sh.getRange(2, 9, rows.length, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(ROUTE).map(function (k) { return ROUTE[k]; }), true).build());
  sh.hideColumns(1);
  sh.setColumnWidth(3, 260); sh.setColumnWidth(5, 420); sh.setColumnWidth(7, 260);
  sh.getRange(2, 5, rows.length, 1).setWrap(true);

  var editors = activeMembers_().filter(function (m) { return m.role === 'CS' || m.role === '管理者'; })
    .map(function (m) { return m.email; });
  if (editors.length) ss.addEditors(editors);
  PropertiesService.getScriptProperties().setProperty(ROUTE_CHECK_KEY_, ss.getId());
  var msg = '振り分けの確認シートを作りました（' + rows.length + 'スレッド、直近' + days + '日）：' + ss.getUrl() +
    '　CS と管理者を編集者にしました';
  log_('振り分けの確認', 'OK', rows.length, msg);
  return msg;
}

/**
 * 振り分けの確認シートの印を集計する（一致率と、要確認に回った割合）。
 * @return {{labeled:number, agree:number, checkShare:number, mistakes:Object}} と表示用の文
 */
function summarizeRouteCheck_(rows) {
  var labeled = 0, agree = 0, check = 0, total = rows.length, mistakes = {};
  rows.forEach(function (r) {
    var rule = r[5], mark = r[7], right = r[8];
    if (rule === ROUTE.CHECK) check++;
    if (mark !== '合っている' && mark !== '違う') return;
    labeled++;
    if (mark === '合っている') { agree++; return; }
    var k = rule + ' → ' + (right || '（正しい行き先の記入なし）');
    mistakes[k] = (mistakes[k] || 0) + 1;
  });
  return { total: total, labeled: labeled, agree: agree, check: check, mistakes: mistakes };
}

function summarizeRouteCheck() {
  var id = PropertiesService.getScriptProperties().getProperty(ROUTE_CHECK_KEY_);
  if (!id) return 'まだ振り分けの確認シートを作っていません';
  var sh = SpreadsheetApp.openById(id).getSheetByName('確認');
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ROUTE_CHECK_HEADER_.length).getDisplayValues() : [];
  var s = summarizeRouteCheck_(rows);
  var pct = function (a, b) { return b ? Math.round(a * 1000 / b) / 10 + '%' : '—'; };
  var top = Object.keys(s.mistakes).sort(function (a, b) { return s.mistakes[b] - s.mistakes[a]; })
    .slice(0, 5).map(function (k) { return k + ' ' + s.mistakes[k] + '件'; });
  var msg = '振り分けの確認：' + s.labeled + '/' + s.total + 'スレッドに印。一致率 ' + pct(s.agree, s.labeled) +
    '、要確認に回った割合 ' + pct(s.check, s.total) + (top.length ? '。多い間違い：' + top.join('、') : '');
  log_('振り分けの確認', 'OK', s.labeled, msg);
  return msg;
}
