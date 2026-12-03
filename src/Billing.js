/**
 * 手順3：請求シート（顧客管理）を読み、CSボードの「データ_請求」に書き出す。読み取りのみ。
 * 1行が1契約（ID は B-00001 の形）。会社名欄の1行目が会社名、続く行に媒体と期間が書かれる。
 */

var BILLING_HEADER = [
  '行 (row)', '請求ID (billing_id)', '契約中の印 (active_mark)', '会社 (company)', '照合キー (company_key)',
  '運用会社 (operator)', '代理店番号 (agency_id)', '代理店 (agency)', '代理店の記入 (agency_raw)',
  '始まり (start)', '満了日 (end)', '満了日の出どころ (end_source)', '契約満了日の欄 (end_cell)',
  '本文から読んだ満了日 (end_text)', '正規利用締結日 (signed)', '会社名欄 (raw)', '確認が要る (flags)'
];

/** 請求シートの見出しから使う列を探す。見つからない列があれば止める。 */
function billingColumns_(header) {
  var cols = {
    id: findColumn(header, /^ID$/),
    active: findColumn(header, /^契約中/),
    agency: findColumn(header, /^代理店/),
    name: findColumn(header, /^会社名/),
    end: findColumn(header, /^契約満了日/),
    signed: findColumn(header, /締結日/)
  };
  Object.keys(cols).forEach(function (k) {
    if (cols[k] < 0) throw new Error('請求シートの見出しに「' + k + '」の列が見つかりません');
  });
  return cols;
}

/**
 * 請求シートの1行を読み替える（純粋関数）。
 * @param {function(string):boolean=} isMedia 言葉が媒体名かを答える関数（会社名のうしろの媒体名を社名に含めない）
 * @return {?Array} BILLING_HEADER の並び。ID のない行は null。
 */
function billingRecord(r, rowNo, cols, find, tz, gapDays, isMedia) {
  var id = cleanText(r[cols.id]);
  if (!/^B-\d+/.test(id)) return null;
  var raw = String(r[cols.name] || '');
  var firstLine = raw.split(/\r?\n/)[0];
  var p = parseCompanyCell(firstLine, find, isMedia);
  var agencyRaw = cleanText(r[cols.agency]);
  var agency = find(agencyRaw) || (p.agencyHint && find(p.agencyHint)) || null;

  var periods = findPeriods(raw);
  var endText = latestEnd(periods);
  var endCell = normalizeDateCell(r[cols.end], tz);
  // 欄と本文の遅い方を採る（本文に後から足した期間があることが多い。違いは確認に出す）
  var end = endText > endCell ? endText : endCell;
  var source = !end ? '' : (end === endCell ? '契約満了日の欄' : '会社名欄の期間');

  var flags = [];
  var mark = cleanText(r[cols.active]);
  if (!p.company) flags.push('会社名が読めない');
  if (!agency) flags.push(agencyRaw ? '代理店が特定できない（記入：' + agencyRaw + '）' : '代理店の記入がない');
  if (mark === '✔' && !end) flags.push('契約中なのに満了日が読めない');
  if (endCell && endText && Math.abs(daysBetween(endCell, endText)) > gapDays) {
    flags.push('満了日が欄と本文で違う（欄 ' + endCell + '・本文 ' + endText + '）');
  }

  return [
    rowNo, id, mark, p.company, nameKey(p.company), p.operator,
    agency ? agency.id : '', agency ? agency.name : '', agencyRaw,
    earliestStart(periods), end, source, endCell, endText,
    normalizeDateCell(r[cols.signed], tz), cleanText(raw), flags.join('、')
  ];
}

function importBilling() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var id = requireSetting_(settings, '請求シートID');
    var tab = String(settings['請求シートのタブ名'] || '請求シート').trim();
    var tz = boardTimeZone_(settings);
    var gapDays = Number(requireSetting_(settings, '満了日のずれを挙げる日数'));

    var src = SpreadsheetApp.openById(id).getSheetByName(tab);
    if (!src) throw new Error('請求シートにタブ「' + tab + '」がありません');
    // 見出しで使う列を探し、そこまでの列だけを読む（右側の月ごとの請求額は読まない）
    var cols = billingColumns_(src.getRange(1, 1, 1, src.getLastColumn()).getValues()[0]);
    var width = Math.max.apply(null, Object.keys(cols).map(function (k) { return cols[k]; })) + 1;
    var values = src.getRange(1, 1, src.getLastRow(), width).getValues();

    var agencies = getAgencyIndex();
    var find = function (t) { return lookupAgency(agencies, t); };
    var isMedia = getMediaCheck();
    var out = [];
    for (var i = 1; i < values.length; i++) {
      var rec = billingRecord(values[i], i + 1, cols, find, tz, gapDays, isMedia);
      if (rec) out.push(rec);
    }

    replaceDataTab_(SHEETS.BILLING, BILLING_HEADER, out);
    var active = out.filter(function (r) { return r[2] === '✔'; }).length;
    var flagged = out.filter(function (r) { return r[16]; }).length;
    var msg = '請求 ' + out.length + '件を読み取り（契約中の印 ' + active + '件、確認が要る ' + flagged + '件）';
    log_('請求シートの読み取り', flagged ? '確認' : 'OK', out.length, msg);
    return msg;
  });
}
