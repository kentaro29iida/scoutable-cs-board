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
    var isMedia = getMediaCheck();
    var out = [], skippedAgent = 0, skippedBlank = 0;

    values.forEach(function (r, i) {
      var rowNo = startRow + i;
      var date = r[1], raw = r[8];
      if (!date && !raw) return;
      // 会社名欄が空の行（末尾の 2099/12/31 の見本行など）は追うものがないので飛ばす
      if (!cleanText(raw)) { skippedBlank++; return; }
      var p = parseCompanyCell(raw, find, isMedia);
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
