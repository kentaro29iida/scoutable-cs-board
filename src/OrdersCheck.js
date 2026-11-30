/**
 * 受注シート（orders）への反映漏れを見つける（純粋関数）。
 * 決定報告・Gフォーム・メールの申込は、最後はすべて orders に書かれ、請求まで orders で管理する。
 * そこで、入口に来たものが orders に反映されたかを確かめ、反映されていないものを要確認に出す。
 *
 *   解約が反映されていない：休止・解約申請のあと、CS が先方に「停止日」を返信したのに、
 *     その会社の orders の稼働終了予定日（T列）がまだ停止日より後。orders にその会社がないときも出す
 *   申込が受注シートにない：申込のメール（設定_振り分けの「受注シートに載るはずの申込」）から決まった営業日数たっても、
 *     orders にその会社の行がない
 */

var ORDERS_CHECK_TYPE = {
  CANCEL: '解約が受注シートに反映されていない',
  APPLY: '申込が受注シートにない'
};

/**
 * CS の返信の本文から「停止日」の日付を読む（「サーバー停止日は2026年12月31日」「停止日> 媒体A:2026年12月31 媒体B:2027年1月18日」）。
 * 「停止日」のあと120文字の中の日付をすべて返す。
 * @return {string[]} 'yyyy-MM-dd'
 */
function stopDatesInText(text) {
  var t = cleanText(text), out = [];
  var re = /停止日/g, m;
  while ((m = re.exec(t))) {
    var tail = t.slice(m.index, m.index + 120);
    var dr = /(\d{4})\s*[年\/\-.]\s*(\d{1,2})\s*[月\/\-.]\s*(\d{1,2})/g, d;
    while ((d = dr.exec(tail))) {
      var ymd = formatYmd(Number(d[1]), Number(d[2]), Number(d[3]));
      if (out.indexOf(ymd) < 0) out.push(ymd);
    }
  }
  return out;
}

/**
 * 受注シートへの反映漏れを出す。
 * @param {Object} input {
 *   threads: データ_振り分けの行 {threadId, subject, route, company, lastDate, firstDate},
 *   csMails: CS が送ったメール {threadId, date, excerpt}（会社はスレッドの会社を使う）,
 *   orders: データ_受注の行 {row, date, key, company, end},
 *   contracts: 会社の照合キー → データ_契約の {billingIds, billingEnd}（orders にない会社の請求の状態を出すため） }
 * @param {Object} ctx {cancelWords: 解約申請の件名の言葉, applyWords: 受注シートに載るはずの申込の件名の言葉,
 *   applyDays: 申込から受注シートに載るまでの営業日数, today, holidays}
 * @return {Array<Object>} {type, key, company, date, detail, threadId, orderRow}
 */
function checkOrdersReflection(input, ctx) {
  var ordersByKey = {};
  (input.orders || []).forEach(function (o) {
    if (o.key) (ordersByKey[o.key] = ordersByKey[o.key] || []).push(o);
  });
  var companyOf = {};
  (input.threads || []).forEach(function (t) { companyOf[t.threadId] = t.company; });
  var out = [];

  (input.threads || []).forEach(function (t) {
    var key = nameKey(t.company || '');
    var day = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (!key || !day) return;

    // 1. 休止・解約申請 → CS が返信した停止日と、orders の稼働終了予定日
    if (firstHit_(t.subject, ctx.cancelWords || [])) {
      var stops = [];
      (input.csMails || []).forEach(function (m) {
        if (nameKey(companyOf[m.threadId] || '') !== key || String(m.date).slice(0, 10) < day) return;
        stopDatesInText(m.excerpt).forEach(function (d) { if (stops.indexOf(d) < 0) stops.push(d); });
      });
      if (!stops.length) return; // まだ停止日が決まっていない（CS のやることとして一覧に出ている）
      var stop = stops.sort().pop();
      var rows = ordersByKey[key] || [];
      if (!rows.length) {
        // orders を使い始める前からのお客様は、請求シートで管理されている。請求の状態も出す（請求の止め忘れを防ぐ）
        var c = (input.contracts || {})[key];
        var bill = !c || !c.billingIds ? '請求シートにもない'
          : '請求シート ' + c.billingIds + (c.billingEnd ? ' の満了日 ' + c.billingEnd + (c.billingEnd > stop ? '（停止日より後）' : '') : ' に満了日の記載なし');
        out.push({ type: ORDERS_CHECK_TYPE.CANCEL, key: 'orders:cancel|' + key + '|' + stop, company: t.company, date: day,
                   detail: '停止日 ' + stop + '。受注シートにこの会社の行がない。' + bill, threadId: t.threadId, orderRow: '' });
        return;
      }
      var latest = rows.filter(function (o) { return o.end; }).sort(function (a, b) { return String(a.end).localeCompare(String(b.end)); }).pop();
      if (!latest || latest.end > stop) {
        out.push({ type: ORDERS_CHECK_TYPE.CANCEL, key: 'orders:cancel|' + key + '|' + stop, company: t.company, date: day,
                   detail: '停止日 ' + stop + '／受注シートの稼働終了予定日 ' + (latest ? latest.end + '（' + latest.row + '行目）' : 'なし'),
                   threadId: t.threadId, orderRow: latest ? latest.row : '' });
      }
      return;
    }

    // 2. 申込 → orders に行があるか（申込の日の2週間前から）
    if (firstHit_(t.subject, ctx.applyWords || [])) {
      var due = addBusinessDays(day, ctx.applyDays || 2, ctx.holidays || []);
      if (ctx.today < due) return; // まだ記入を待つ
      var from = addDays_(day, -14);
      var found = (ordersByKey[key] || []).some(function (o) { return !o.date || o.date >= from; });
      if (!found) {
        out.push({ type: ORDERS_CHECK_TYPE.APPLY, key: 'orders:apply|' + key + '|' + day, company: t.company, date: day,
                   detail: day + ' に申込のメール。' + (ctx.applyDays || 2) + '営業日たっても受注シートにこの会社の行がない',
                   threadId: t.threadId, orderRow: '' });
      }
    }
  });
  return out;
}
