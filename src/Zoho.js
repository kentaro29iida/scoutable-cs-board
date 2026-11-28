/**
 * 手順3：Zoho の取引先 CSV を読み、CSボードの「データ_Zoho取引先」に書き出す。
 * CSV は設定_全般の「Zoho取込フォルダID」のフォルダに置いてもらう（§19.5）。Zoho には書き込まない。
 * 取り込む列は §19.4 のとおり。氏名・電話などはそもそも取引先の CSV に含めない。
 */

var ZOHO_ACCOUNT_HEADER = [
  '取引先番号 (account_no)', 'データID (record_id)', '会社 (company)', '照合キー (company_key)',
  'RPAステータス (rpa_status)', '代理店番号 (agency_id)', '代理店 (agency)', '経由の記入 (via_raw)',
  '利用媒体 (media)', '請求開始月 (billing_start)', '始まり (start)', '満了日 (end)',
  '自動更新 (auto_renew)', '期間の数 (period_count)', '契約内容 (contract_text)', '確認が要る (flags)'
];

/** 見出しで列を探す。取引先の CSV かどうかの判定にも使う。 */
function zohoAccountColumns_(header) {
  var cols = {
    recordId: findColumn(header, /^データID$/),
    no: findColumn(header, /^取引先番号$/),
    name: findColumn(header, /^取引先名$/),
    status: findColumn(header, /^RPAステータス$/),
    via: findColumn(header, /^経由$/),
    contract: findColumn(header, /^契約内容$/),
    media: findColumn(header, /^利用媒体$/),
    billingStart: findColumn(header, /^請求開始月$/)
  };
  var ok = cols.no >= 0 && cols.name >= 0 && cols.contract >= 0 && cols.status >= 0;
  return ok ? cols : null;
}

/** Zoho 取引先の1行を読み替える（純粋関数）。 */
function zohoAccountRecord(r, cols, find) {
  var get = function (k) { return cols[k] >= 0 ? r[cols[k]] : ''; };
  var p = parseCompanyCell(get('name'), find);
  var viaRaw = cleanText(get('via'));
  var agency = find(viaRaw) || (p.agencyHint && find(p.agencyHint)) || null;
  var billingStart = normalizeDateCell(get('billingStart'));
  var refYear = billingStart ? Number(billingStart.slice(0, 4)) : null;
  var text = String(get('contract') || '');
  var periods = findPeriods(text, refYear);
  var end = latestEnd(periods);
  var renew = autoRenewOf(text);
  var status = cleanText(get('status'));

  var flags = [];
  if (!p.company) flags.push('会社名が読めない');
  if (viaRaw && !agency) flags.push('代理店が特定できない（記入：' + viaRaw + '）');
  if (status === '稼働中' && !periods.length) flags.push('契約内容から期間が読めない');
  else if (status === '稼働中' && !end) flags.push('契約内容に終わりの日がない');

  return [
    cleanText(get('no')), cleanText(get('recordId')), p.company, nameKey(p.company), status,
    agency ? agency.id : (viaRaw ? '' : 'DIRECT'), agency ? agency.name : (viaRaw ? '' : '直販'), viaRaw,
    cleanText(get('media')), billingStart, earliestStart(periods), end,
    renew === null ? '' : (renew ? 'あり' : 'なし'), periods.length, cleanText(text), flags.join('、')
  ];
}

/** フォルダの中で、いちばん新しい取引先の CSV を探す。 */
function latestZohoAccountCsv_(folderId) {
  var files = DriveApp.getFolderById(folderId).getFiles();
  var best = null;
  while (files.hasNext()) {
    var f = files.next();
    var name = f.getName();
    if (!/\.csv$/i.test(name) && f.getMimeType() !== 'text/csv') continue;
    if (best && f.getLastUpdated() <= best.updated) continue;
    var rows = Utilities.parseCsv(f.getBlob().getDataAsString('UTF-8').replace(/^﻿/, ''));
    var cols = rows.length ? zohoAccountColumns_(rows[0]) : null;
    if (cols) best = { file: f, rows: rows, cols: cols, updated: f.getLastUpdated() };
  }
  return best;
}

function importZohoAccounts() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var folderId = requireSetting_(settings, 'Zoho取込フォルダID');
    var found = latestZohoAccountCsv_(folderId);
    if (!found) {
      var none = 'Zoho取込フォルダに取引先の CSV がありません（見出しに「取引先番号」「契約内容」がある CSV を置いてください）';
      log_('Zoho取引先の読み取り', '確認', 0, none);
      return none;
    }
    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var out = found.rows.slice(1).filter(function (r) { return r.join('').trim(); })
      .map(function (r) { return zohoAccountRecord(r, found.cols, find); });

    replaceDataTab_(SHEETS.ZOHO_ACCOUNTS, ZOHO_ACCOUNT_HEADER, out);
    var flagged = out.filter(function (r) { return r[15]; }).length;
    var msg = 'Zoho取引先 ' + out.length + '件を読み取り（' + found.file.getName() + '、確認が要る ' + flagged + '件）';
    log_('Zoho取引先の読み取り', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}
