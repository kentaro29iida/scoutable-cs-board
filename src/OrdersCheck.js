/**
 * 受注シート（orders）への反映漏れを見つける（純粋関数）。
 * 決定報告・Gフォーム・メールの申込は、最後はすべて orders に書かれ、請求まで orders で管理する。
 * そこで、入口に来たものが orders に反映されたかを確かめ、反映されていないものを要確認に出す。
 *
 *   解約が反映されていない：休止・解約申請のあと、CS が先方に「停止日」を返信したのに、
 *     その会社の orders の稼働終了予定日（T列）がまだ停止日より後。orders にない会社（昔からのお客様）は請求シートを見て、
 *     契約中の印（✔）が外れていれば（△ 終了予定・- 終了）反映済みとして出さない
 *   申込が受注シートにない：申込のメール（設定_振り分けの「受注シートに載るはずの申込」）から決まった営業日数たっても、
 *     orders にその会社の行がない。同じ会社からそのあと休止・解約申請が来ていれば出さない
 *   チャットの変更が受注シートに反映されていない：チャットで「変更」などの言葉と期間が書かれた連絡のあと、
 *     orders（なければ請求シート）の終了日がその期間の終わりになっていない
 *   請求シートとのずれ：今の契約（orders の終了日が今日以降）で、その受注の期間が請求シートにない。
 *     請求シートは1社に複数の行・複数の期間（媒体ごと、先の月の分）があるので、会社のいちばん遅い満了日ではなく、
 *     同じ終わりの日の期間が書いてあるかで比べる
 */

var ORDERS_CHECK_TYPE = {
  CANCEL: '解約が受注シートに反映されていない',
  APPLY: '申込が受注シートにない',
  CHANGE: 'チャットの変更が受注シートに反映されていない',
  NO_BILLING: '受注シートにあるのに請求シートにない',
  BILL_LATER: '請求の満了日が受注シートより後',
  BILL_EARLIER: '請求の満了日が受注シートより前'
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

/** その会社のスレッドで、day 以降に CS が送ったメールに書かれた停止日（古い順ではない）。 */
function stopsAfter_(key, day, csMails, companyOf) {
  var stops = [];
  csMails.forEach(function (m) {
    if (nameKey(companyOf[m.threadId] || '') !== key || String(m.date).slice(0, 10) < day) return;
    stopDatesInText(m.excerpt).forEach(function (d) { if (stops.indexOf(d) < 0) stops.push(d); });
  });
  return stops;
}

/**
 * 休止・解約申請のあと CS が返信した停止日を、会社ごとにまとめる（自動更新の会社がいつ終わるかを知るため）。
 * @param {Array<Object>} threads データ_振り分けの行 {threadId, subject, company, firstDate, lastDate}
 * @param {Array<Object>} csMails CS が送ったメール {threadId, date, excerpt}
 * @param {string[]} cancelWords 解約申請の件名の言葉
 * @return {Object<string,{stop:string, day:string, company:string, threadId:string}>} 照合キー → いちばん新しい申請の停止日
 */
function cancelStops(threads, csMails, cancelWords) {
  var companyOf = {};
  threads.forEach(function (t) { companyOf[t.threadId] = t.company; });
  var out = {};
  threads.forEach(function (t) {
    var key = nameKey(t.company || '');
    var day = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (!key || !day || !firstHit_(t.subject, cancelWords || [])) return;
    var stops = stopsAfter_(key, day, csMails, companyOf);
    if (!stops.length) return;
    if (!out[key] || day > out[key].day) out[key] = { stop: stops.sort().pop(), day: day, company: t.company, threadId: t.threadId };
  });
  return out;
}

/**
 * 請求シートの行を、会社の照合キーから引けるようにする。
 * 照合キーが同じ行がなければ、会社名欄にその会社の名前が書いてある行（代理店の名義の行の中に利用企業が書かれている、など）を返す。
 * @param {Array<Object>} rows データ_請求の行 {id, mark: 契約中の印, key, end: 満了日, raw: 会社名欄}
 * @return {function(string):Array<Object>}
 */
function billingRowsBy(rows) {
  var byKey = {}, texts = null, memo = {};
  (rows || []).forEach(function (b) { if (b.key) (byKey[b.key] = byKey[b.key] || []).push(b); });
  return function (key) {
    if (!key) return [];
    if (memo[key]) return memo[key];
    var out = byKey[key] || [];
    if (!out.length && key.length >= 4) {
      texts = texts || (rows || []).map(function (b) { return nameKey(b.raw || ''); });
      out = (rows || []).filter(function (b, i) { return texts[i].indexOf(key) >= 0; });
    }
    return (memo[key] = out);
  };
}

/** 請求シートの1行に書いてある、期間の終わりの日すべて（会社名欄の期間と、満了日の欄）。 */
function billingEndsOf_(b) {
  var ends = findPeriods(b.raw || '').map(function (p) { return p.end; }).filter(function (e) { return e; });
  if (b.end && ends.indexOf(b.end) < 0) ends.push(b.end);
  return ends;
}

/** 請求シートの行の ID を「、」でつなぐ。 */
function billingIds_(rows) {
  return rows.map(function (b) { return b.id; }).filter(function (x) { return x; }).join('、');
}

/** いちばん遅い満了日（なければ ''）。 */
function billingMaxEnd_(rows) {
  return rows.reduce(function (acc, b) { return b.end && b.end > acc ? b.end : acc; }, '');
}

/**
 * 受注シートへの反映漏れを出す。
 * @param {Object} input {
 *   threads: データ_振り分けの行 {threadId, subject, route, company, lastDate, firstDate},
 *   csMails: CS が送ったメール {threadId, date, excerpt}（会社はスレッドの会社を使う）,
 *   orders: データ_受注の行 {row, date, key, company, end},
 *   billing: データ_請求の行 {id, mark, key, end, raw}（orders にない会社の解約が、請求シートに反映されたかを見るため） }
 * @param {Object} ctx {cancelWords: 解約申請の件名の言葉, applyWords: 受注シートに載るはずの申込の件名の言葉,
 *   applyDays: 申込から受注シートに載るまでの営業日数, today, holidays}
 * @return {Array<Object>} {type, key, company, date, detail, threadId, orderRow}
 */
function checkOrdersReflection(input, ctx) {
  var ordersByKey = {};
  (input.orders || []).forEach(function (o) {
    if (o.key) (ordersByKey[o.key] = ordersByKey[o.key] || []).push(o);
  });
  var companyOf = {}, cancelDay = {};
  (input.threads || []).forEach(function (t) {
    companyOf[t.threadId] = t.company;
    var k = nameKey(t.company || ''), d = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (k && d && firstHit_(t.subject, ctx.cancelWords || []) && (!cancelDay[k] || d > cancelDay[k])) cancelDay[k] = d;
  });
  var billOf = billingRowsBy(input.billing);
  var out = [];

  (input.threads || []).forEach(function (t) {
    var key = nameKey(t.company || '');
    var day = String(t.firstDate || t.lastDate || '').slice(0, 10);
    if (!key || !day) return;

    // 1. 休止・解約申請 → CS が返信した停止日と、orders の稼働終了予定日
    if (firstHit_(t.subject, ctx.cancelWords || [])) {
      var stops = stopsAfter_(key, day, input.csMails || [], companyOf);
      if (!stops.length) return; // まだ停止日が決まっていない（CS のやることとして一覧に出ている）
      var stop = stops.sort().pop();
      var rows = ordersByKey[key] || [];
      if (!rows.length) {
        // orders を使い始める前からのお客様は、請求シートで管理されている。請求シートで止まっていれば反映済み
        var brs = billOf(key);
        var active = brs.filter(function (b) { return b.mark === '✔'; });
        if (brs.length && !active.length) return; // 契約中の印が外れている（△ 終了予定・- 終了）
        // 契約中の印のまま：満了日が停止日より後・満了日がない・自動更新（満了日のあとも続く）なら、止め忘れ
        var open = active.filter(function (b) { return !b.end || b.end > stop || billingRenewOf(b.raw) === true; });
        if (active.length && !open.length) return;
        var e = billingMaxEnd_(open);
        var bill = !brs.length ? '請求シートにもない'
          : '請求シート ' + billingIds_(open) + (!e ? ' に満了日の記載なし' : ' の満了日 ' + e + (e > stop ? '（停止日より後）' : '（自動更新のまま）'));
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
      if (cancelDay[key] && cancelDay[key] >= day) return; // そのあと休止・解約申請が来ている（書く申込ではない。解約のほうで確かめる）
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

/**
 * チャットの本文から、変更後の期間を読む（「変更後」と書いてあればそのあとだけ）。期間が複数なら、いちばん早い始まりと遅い終わり。
 * 「2026年11月30日~2027年2月28日」のような書き方も読む。
 * @return {?{start:string, end:string}}
 */
function changedPeriodInText(text, refYear) {
  var t = normalizeJapaneseDates_(cleanText(text));
  var i = t.indexOf('変更後');
  if (i >= 0) t = t.slice(i);
  var ps = findPeriods(t, refYear).filter(function (p) { return p.end; });
  if (!ps.length) return null;
  var start = ps.map(function (p) { return p.start; }).filter(Boolean).sort()[0] || '';
  var end = ps.map(function (p) { return p.end; }).sort().pop();
  return { start: start, end: end };
}

/**
 * チャットの変更の連絡が、受注シート（なければ請求シート）に反映されたか。
 * @param {Array<Object>} msgs データ_チャットの行 {room, messageId, threadId, created, text}
 * @param {Array<Object>} orders データ_受注の行 {row, key, start, end}
 * @param {Array<Object>} billing データ_請求の行 {id, mark, key, end, raw}
 * @param {Object} ctx {changeWords, companies, since, today, applyDays, holidays}
 */
function checkChatChanges(msgs, orders, billing, ctx) {
  var billOf = billingRowsBy(billing);
  var byKey = {};
  orders.forEach(function (o) { if (o.key) (byKey[o.key] = byKey[o.key] || []).push(o); });
  var threadText = {};
  msgs.forEach(function (m) { var k = m.threadId || m.messageId; threadText[k] = (threadText[k] || '') + ' ' + m.text; });
  var near = function (a, b) { return a && b && Math.abs(daysBetween(a, b)) <= 1; };
  var seen = {}, out = [];
  msgs.forEach(function (m) {
    var text = String(m.text || ''), day = String(m.created || '').slice(0, 10);
    if (!day || (ctx.since && day < ctx.since)) return;
    if (DECISION_HEADING_RE_.test(text) || !firstHit_(text, ctx.changeWords || [])) return;
    var p = changedPeriodInText(text, Number(day.slice(0, 4)));
    if (!p) return;
    var co = findCompanyInText(text, ctx.companies || []) || findCompanyInText(threadText[m.threadId || m.messageId], ctx.companies || []);
    if (!co) return;
    if (ctx.today < addBusinessDays(day, ctx.applyDays || 2, ctx.holidays || [])) return; // まだ記入を待つ
    var key = nameKey(co.name);
    var rows = byKey[key] || [];
    if (rows.some(function (o) { return near(o.end, p.end); })) return;
    // 受注シートに書かない変更（請求シートだけ直すもの）：請求シートのこの会社の行に、変更後の終わりの日が書いてある
    if (billOf(key).some(function (b) { return billingEndsOf_(b).some(function (e) { return near(e, p.end); }); })) return;
    var id = 'orders:change|' + key + '|' + p.end;
    if (seen[id]) return;
    seen[id] = true;
    var latest = rows.filter(function (o) { return o.end; }).sort(function (a, b) { return String(a.end).localeCompare(String(b.end)); }).pop();
    out.push({ type: ORDERS_CHECK_TYPE.CHANGE, key: id, company: co.name, date: day,
               detail: 'チャット（' + (m.room || '') + ' ' + String(m.created).slice(5, 16) + '）の期間 ' + (p.start ? p.start : '') + '〜' + p.end +
                 '／受注シート ' + (latest ? (latest.start || '') + '〜' + latest.end + '（' + latest.row + '行目）' : 'に行がない'),
               threadId: CHAT_TODO_PREFIX + (m.threadId || m.messageId), orderRow: latest ? latest.row : '' });
  });
  return out;
}

/**
 * 受注シートと請求シートのずれ（今の契約だけ。orders の終了日が今日以降）。
 * その受注と同じ終わりの日の期間が請求シートのその会社の行に書いてあれば、反映済みとする
 * （請求シートには、ほかの媒体の長い契約や先の月の分も書いてあるので、会社でいちばん遅い満了日とは比べない）。
 * @param {Array<Object>} orders データ_受注の行 {row, key, company, start, end, autoRenew}
 * @param {Array<Object>} billing データ_請求の行 {id, mark: 契約中の印, key, end: 満了日, raw: 会社名欄}
 * @param {Object} ctx {today, gapDays: 満了日のずれを挙げる日数, waitDays: 始まる前の受注を請求シートに載るまで待つ日数}
 */
function checkOrdersBilling(orders, billing, ctx) {
  // 0 も使える（0 = 開始日になるまで待つ）
  var waitDays = ctx.waitDays === 0 || ctx.waitDays ? ctx.waitDays : 7;
  var gap = ctx.gapDays || 7;
  var billOf = billingRowsBy(billing);
  var latestByKey = {};
  orders.forEach(function (o) {
    if (!o.key || !o.end) return;
    if (!latestByKey[o.key] || o.end > latestByKey[o.key].end) latestByKey[o.key] = o;
  });
  var out = [];
  Object.keys(latestByKey).forEach(function (key) {
    var o = latestByKey[key];
    if (o.end < ctx.today) return;
    var rows = billOf(key);
    // 同じ終わりの日の期間が請求シートにある → 反映済み
    if (rows.some(function (b) { return billingEndsOf_(b).some(function (e) { return Math.abs(daysBetween(o.end, e)) <= gap; }); })) return;
    var where = '受注シート ' + (o.start || '') + '〜' + o.end + '（' + o.row + '行目）';
    var notYet = o.start && o.start > addDays_(ctx.today, waitDays); // まだ先の受注は、請求シートに載るのを待つ
    var active = rows.filter(function (b) { return b.mark === '✔'; });
    if (!active.length) {
      if (notYet) return;
      out.push({ type: ORDERS_CHECK_TYPE.NO_BILLING, key: 'orders:nobill|' + key + '|' + o.end, company: o.company, date: o.start || '',
                 detail: where + '。' + (rows.length ? '請求シートのこの会社の行（' + billingIds_(rows) + '）に契約中の印がない' : '請求シートにこの会社がない'),
                 threadId: '', orderRow: o.row });
      return;
    }
    var billingEnd = billingMaxEnd_(active), ids = billingIds_(active);
    if (!billingEnd) return;
    var diff = daysBetween(o.end, billingEnd);
    if (diff > gap && !o.autoRenew) {
      out.push({ type: ORDERS_CHECK_TYPE.BILL_LATER, key: 'orders:billlater|' + key + '|' + o.end + '|' + billingEnd, company: o.company,
                 date: o.end, detail: where + '／請求シート ' + ids + ' の満了日 ' + billingEnd +
                   '（同じ期間が請求シートにない。請求が長く続くか、継続の受注が受注シートにない）', threadId: '', orderRow: o.row });
    } else if (diff < -gap) {
      // 次の期間（継続）がまだ始まっていなければ、請求シートに載るのを待つ
      if (notYet) return;
      // 請求シートが自動更新なら、満了日が古いままでも請求は続く
      if (active.some(function (b) { return billingRenewOf(b.raw) === true; })) return;
      out.push({ type: ORDERS_CHECK_TYPE.BILL_EARLIER, key: 'orders:billearly|' + key + '|' + o.end + '|' + billingEnd, company: o.company,
                 date: billingEnd, detail: where + '／請求シート ' + ids + ' の満了日 ' + billingEnd + '（請求の更新漏れ）', threadId: '', orderRow: o.row });
    }
  });
  return out;
}
