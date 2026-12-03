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
               key: String(r[O('company_key')]), start: toYmd(r[O('start')]), end: toYmd(r[O('end')]),
               autoRenew: String(r[O('auto_renew')]).toUpperCase() === 'TRUE' };
    });
    var win = Number(settings['決定報告と受注シートを結び付ける日数'] || 3);
    var holidays0 = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
      .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
    var res = matchDecisions(decisions, orders, { before: win, after: win }, {
      today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), holidays: holidays0,
      applyDays: Number(settings['申込から受注シートに載るまでの営業日数'] || 2)
    }, {
      // 契約の期間や請求に響かない違いは、食い違いにしない（中身は「（参考）」として残す）
      dateSlack: settingNumberOr_(settings['決定報告の日付のずれを見逃す日数'], 0),
      ignore: String(settings['決定報告の照合で食い違いにしない項目'] || '').split(/[、,]/)
        .map(function (x) { return x.trim(); }).filter(function (x) { return x; })
    });

    var rows = res.rows.map(function (r) {
      var notes = r.notes.concat(r.minor.length ? ['（参考）' + r.minor.join('、')] : []);
      return [r.posted, r.sender, r.kind, r.company, r.operator, r.agency, r.media, r.amount, r.start, r.end,
        r.autoRenew, r.onbo, r.result, r.orderRow, notes.join('、'), r.heading, r.messageId];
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

// ---- 受注シート（orders）への反映漏れ ----

var ORDERS_CHECK_HEADER = [
  '種類 (type)', '会社 (company)', '日付 (date)', '中身 (detail)', 'スレッドID (thread_id)', '受注シートの行 (order_row)', 'キー (key)'
];

/**
 * 受注シート（orders）への反映漏れを確かめ、「データ_受注シートへの反映」に書く。
 * 休止・解約申請と申込のメール、チャットの変更の連絡、請求シートとのずれ。
 */
/** 振り分けたスレッド（最初の日つき）と、CS が送ったメール。解約の停止日を読むのに使う。 */
function threadsAndCsMails() {
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var firstDate = {};
  displayRows_(SHEETS.THREADS, THREAD_HEADER.length).forEach(function (r) { firstDate[r[TH('thread_id')]] = normalizeDateTime(r[TH('first_date')]); });
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var threads = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).map(function (r) {
    return { threadId: r[R('thread_id')], subject: r[R('subject')], route: r[R('route')], company: r[R('company')],
             lastDate: normalizeDateTime(r[R('last_date')]), firstDate: firstDate[r[R('thread_id')]] || '' };
  });
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var csMails = displayRows_(SHEETS.MAILS, MAIL_HEADER.length).filter(function (r) {
    return !r[M('excluded')] && r[M('from_kind')] === SENDER_KIND.CS;
  }).map(function (r) { return { threadId: r[M('thread_id')], date: normalizeDateTime(r[M('date')]), excerpt: r[M('excerpt')] }; });
  return { threads: threads, csMails: csMails };
}

function buildOrdersCheckTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
    var mail = threadsAndCsMails();
    var threads = mail.threads, csMails = mail.csMails;
    var O = function (k) { return headerIndex(ORDER_HEADER, k); };
    var orders = (hasTab_(SHEETS.ORDERS) ? readTable_(SHEETS.ORDERS) : []).map(function (r) {
      return { row: r[O('row')], date: normalizeDateCell(r[O('order_date')], tz), key: String(r[O('company_key')] || ''),
               company: r[O('company')], start: normalizeDateCell(r[O('start')], tz), end: normalizeDateCell(r[O('end')], tz),
               autoRenew: r[O('auto_renew')] === true || String(r[O('auto_renew')]).toUpperCase() === 'TRUE' };
    });
    // 請求シートの行（契約中の印が外れた行も。会社名欄に書かれた期間を見るため）
    var B = function (k) { return headerIndex(BILLING_HEADER, k); };
    var billing = (hasTab_(SHEETS.BILLING) ? readTable_(SHEETS.BILLING) : []).map(function (r) {
      return { id: String(r[B('billing_id')] || ''), mark: String(r[B('active_mark')] || ''), key: String(r[B('company_key')] || ''),
               end: normalizeDateCell(r[B('end')], tz), raw: String(r[B('raw')] || '') };
    });
    var holidays = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
      .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
    var res = checkOrdersReflection({ threads: threads, csMails: csMails, orders: orders, billing: billing }, {
      cancelWords: rules['解約申請の件名'] || [], applyWords: rules['受注シートに載るはずの申込'] || [],
      applyDays: Number(settings['申込から受注シートに載るまでの営業日数'] || 2),
      today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), holidays: holidays
    });
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    // チャットの変更の連絡（設定_チャットのルーム）と、受注シート・請求シートのずれ
    res = res.concat(checkChatChanges(chatMsgsFromTab_(), orders, billing, {
      changeWords: rules['チャットの変更の言葉'] || [], companies: companyDictionary_(),
      since: normalizeDateCell(settings['チャットの依頼を拾い始める日'], tz), today: today,
      applyDays: Number(settings['申込から受注シートに載るまでの営業日数'] || 2), holidays: holidays
    }));
    res = res.concat(checkOrdersBilling(orders, billing, {
      today: today, gapDays: Number(settings['満了日のずれを挙げる日数'] || 7),
      waitDays: settingNumberOr_(settings['請求シートに載るのを待つ日数'], 7)
    }));
    replaceTextTab_(SHEETS.ORDERS_CHECK, ORDERS_CHECK_HEADER, res.map(function (x) {
      return [x.type, x.company, x.date, x.detail, x.threadId, x.orderRow, x.key];
    }));
    var count = {};
    res.forEach(function (x) { count[x.type] = (count[x.type] || 0) + 1; });
    var msg = '受注シートへの反映：' + (res.length ? Object.keys(count).map(function (k) { return k + ' ' + count[k] + '件'; }).join('、') : '漏れなし');
    log_('受注シートへの反映', res.length ? '確認' : 'OK', res.length, msg);
    return msg;
  });
}

/** 設定の数（空なら既定。0 も使える）。 */
function settingNumberOr_(v, dflt) {
  var n = Number(v);
  return v === '' || v === null || v === undefined || isNaN(n) ? dflt : n;
}
