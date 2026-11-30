/**
 * 手順8：決定報告を受注に分け、受注シートと照合して「データ_決定報告の照合」に書き出す（§18.2）。
 * 受注シートを正とし、ずれは「確認してください」として出す。
 */

var DECISION_MATCH_HEADER = [
  '投稿日時 (posted)', '投稿者 (sender)', '種類 (kind)', '会社 (company)', '運用会社 (operator)', '代理店 (agency)',
  '媒体 (media)', '金額 (amount)', '開始 (start)', '終了 (end)', '自動更新 (auto_renew)', 'オンボ (onbo)',
  '結果 (result)', '受注シートの行 (order_row)', '食い違いの中身 (notes)', '見出し (heading)', 'メッセージID (message_id)'
];

function buildDecisionMatchTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var C = function (k) { return headerIndex(CHAT_HEADER, k); };
    var posts = displayRows_(SHEETS.DECISIONS, CHAT_HEADER.length).map(function (r) {
      return { id: r[C('message_id')], posted: normalizeDateTime(r[C('created')]), sender: r[C('sender')],
               reply: String(r[C('is_reply')]).toUpperCase() === 'TRUE', struck: String(r[C('struck')]).toUpperCase() === 'TRUE',
               text: r[C('text')] };
    }).sort(function (a, b) { return a.posted.localeCompare(b.posted); });

    var ctx = {
      headingRules: readTable_(SHEETS.HEADINGS).map(function (r) { return { pattern: String(r[0]), type: String(r[1] || '') }; }),
      aliases: readTable_(SHEETS.FIELD_ALIASES).map(function (r) { return { field: String(r[0]).trim(), alias: cleanText(r[1]) }; })
        .filter(function (a) { return a.field && a.alias; })
    };
    var decisions = [];
    posts.forEach(function (p) {
      if (p.reply || p.struck) return; // スレッドの返信は依頼・訂正の連絡、取り消し線は訂正の印
      parseDecisionPost(p.text, p.posted.slice(0, 10), ctx).forEach(function (d) {
        decisions.push(Object.assign(d, { posted: p.posted, sender: p.sender, messageId: p.id }));
      });
    });
    decisions = markReposts(decisions, Number(settings['決定報告の再報告とみなす日数'] || 1));
    decisions = markCancellations(decisions, posts, requireList_(settings, '決定報告の取り消しの言葉'), 14);

    var O = function (k) { return headerIndex(ORDER_HEADER, k); };
    var toYmd = function (v) { return normalizeDateCell(v, tz); };
    var orders = (hasTab_(SHEETS.ORDERS) ? readTable_(SHEETS.ORDERS) : []).map(function (r) {
      return { row: r[O('row')], date: toYmd(r[O('order_date')]), kind: r[O('kind')], company: r[O('company')],
               key: String(r[O('company_key')]), start: toYmd(r[O('start')]), end: toYmd(r[O('end')]) };
    });
    var win = Number(settings['決定報告と受注シートを結び付ける日数'] || 3);
    var res = matchDecisions(decisions, orders, { before: win, after: win });

    var rows = res.rows.map(function (r) {
      return [r.posted, r.sender, r.kind, r.company, r.operator, r.agency, r.media, r.amount, r.start, r.end,
        r.autoRenew, r.onbo, r.result, r.orderRow, r.notes.join('、'), r.heading, r.messageId];
    });
    res.sheetOnly.forEach(function (o) {
      rows.push([o.date, '', o.kind, o.company, '', '', '', '', o.start, o.end, '', '',
        '決定報告に報告がない（受注シートだけ）', o.row, '', '', '']);
    });
    res.extraRows.forEach(function (o) {
      rows.push([o.date, '', o.kind, o.company, '', '', '', '', o.start, o.end, '', '',
        '1件の報告に受注シートが複数行', o.row, '', '', '']);
    });
    replaceTextTab_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER, rows);

    var count = {};
    res.rows.forEach(function (r) { var k = r.result.replace(/（.*$/, ''); count[k] = (count[k] || 0) + 1; });
    var msg = '決定報告の受注 ' + res.rows.length + '件を照合（' + Object.keys(count).map(function (k) { return k + ' ' + count[k]; }).join('、') +
      '）。受注シートだけ ' + res.sheetOnly.length + '件、1件の報告に複数行 ' + res.extraRows.length + '件';
    log_('決定報告の照合', 'OK', res.rows.length, msg);
    return msg;
  });
}
