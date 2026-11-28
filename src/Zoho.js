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

/**
 * フォルダの中で、見出しが colsFn に合ういちばん新しい CSV を探す（取引先・商談の見分けは見出しで行う）。
 * @return {?{file:File, rows:Array<Array<string>>, cols:Object, updated:Date}}
 */
function latestZohoCsv_(folderId, colsFn) {
  // CSV を新しい順に並べ、見出しが合う最初の1つだけを読む（古い CSV がたまっても重くならない）
  var list = [];
  var it = DriveApp.getFolderById(folderId).getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (/\.csv$/i.test(f.getName()) || f.getMimeType() === 'text/csv') list.push({ file: f, updated: f.getLastUpdated() });
  }
  list.sort(function (a, b) { return b.updated.getTime() - a.updated.getTime(); });
  for (var i = 0; i < list.length; i++) {
    var rows = Utilities.parseCsv(list[i].file.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
    var cols = rows.length ? colsFn(rows[0]) : null;
    if (cols) return { file: list[i].file, rows: rows, cols: cols, updated: list[i].updated };
  }
  return null;
}

function importZohoAccounts() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var folderId = requireSetting_(settings, 'Zoho取込フォルダID');
    var found = latestZohoCsv_(folderId, zohoAccountColumns_);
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

// ---- 商談（手順4で使う） ----

var ZOHO_DEAL_HEADER = [
  'データID (record_id)', '会社 (company)', '照合キー (company_key)', 'ステージ (stage)',
  '完了予定日 (close_date)', '更新日 (updated)', '担当 (owner)', 'トライアル開始 (trial_start)',
  'トライアル終了 (trial_end)', 'オンボ日 (onbo)', '前回連絡 (last_contact)', '商談名 (deal_name)'
];

function zohoDealColumns_(header) {
  var cols = {
    recordId: findColumn(header, /^データID$/),
    name: findColumn(header, /^商談名$/),
    account: findColumn(header, /^取引先名$/),
    stage: findColumn(header, /^ステージ$/),
    close: findColumn(header, /^完了予定日$/),
    owner: findColumn(header, /^商談の担当者$/),
    updated: findColumn(header, /^更新日時$/),
    next: findColumn(header, /^次のステップ$/)
  };
  return (cols.stage >= 0 && cols.account >= 0 && cols.updated >= 0) ? cols : null;
}

/**
 * Zoho 商談の1行を読み替える（純粋関数）。
 * 「次のステップ」は日付だけを抜き出し、本文は返さない（§19.4）。
 */
function zohoDealRecord(r, cols) {
  var get = function (k) { return cols[k] >= 0 ? r[cols[k]] : ''; };
  var company = parseCompanyCell(get('account')).company;
  var updated = normalizeDateCell(String(get('updated')).split(/[ T]/)[0]);
  var ref = updated || normalizeDateCell(get('close'));
  // 次のステップを優先し、なければ商談名の「Tr9/19-9/25」から
  var a = extractSchedule(get('next'), ref);
  var b = extractSchedule(get('name'), ref);
  return [
    cleanText(get('recordId')), company, nameKey(company), cleanText(get('stage')),
    normalizeDateCell(get('close')), updated, cleanText(get('owner')),
    a.trialStart || b.trialStart, a.trialEnd || b.trialEnd, a.onbo || b.onbo, a.lastContact,
    cleanText(get('name'))
  ];
}

function importZohoDeals() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var folderId = requireSetting_(settings, 'Zoho取込フォルダID');
    var found = latestZohoCsv_(folderId, zohoDealColumns_);
    if (!found) {
      var none = 'Zoho取込フォルダに商談の CSV がありません（見出しに「ステージ」「取引先名」「更新日時」がある CSV を置いてください）';
      log_('Zoho商談の読み取り', '確認', 0, none);
      return none;
    }
    var out = found.rows.slice(1).filter(function (r) { return r.join('').trim(); })
      .map(function (r) { return zohoDealRecord(r, found.cols); });
    replaceDataTab_(SHEETS.ZOHO_DEALS, ZOHO_DEAL_HEADER, out);
    var msg = 'Zoho商談 ' + out.length + '件を読み取り（' + found.file.getName() + '）';
    log_('Zoho商談の読み取り', 'OK', out.length, msg);
    return msg;
  });
}
