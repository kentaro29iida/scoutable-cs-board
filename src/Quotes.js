/**
 * ヨミのいちばん左の列「見積・検討中」。セールス・代理店が見積もりを出し、導入を検討している会社。
 *
 * 材料（メールを正とし、Zoho は補い）
 *   メール：件名か添付の名前に「見積もりの言葉」（設定_振り分け）があるスレッド。
 *     「見積もりメールを拾い始める日」（設定_全般）から読む。ふだんのメールの取り込みとは別に、見積もりのメールだけを探す
 *   Zoho 商談：ステージが「Zohoで見積とみなすステージ」（設定_全般）のもの。Zoho は入力が遅いので補いに使う
 * 外すもの
 *   いま契約中の会社（追加・延長の見積もりはヨミに入れない。新しく導入を検討している会社だけ）
 *   トライアル・本契約が受注シートに入った会社（見積もりのあとの受注）。トライアル中ならヨミのほかの列に出ている
 *   Zoho で失注になった会社（最後のメールより後に失注）
 *   最後の動き（メール・Zoho の更新）から「見積で失注とみなす日数」（設定_全般）を過ぎた会社
 */

var QUOTE_MAIL_HEADER = [
  'メッセージID (message_id)', 'スレッドID (thread_id)', '日時 (date)', '送信元 (from_email)', '送信元の名前 (from_name)',
  '送信元の区分 (from_kind)', '外部のドメイン (external_domains)', '件名 (subject)', '添付の名前 (attachment_names)',
  '抜粋 (snippet)', '除外の理由 (excluded)', 'Message-ID (rfc_message_id)'
];

var QUOTE_HEADER = [
  '照合キー (company_key)', '会社 (company)', '代理店 (agency)', '出どころ (source)', '見積の日 (quote_date)',
  '最後の動き (last_date)', '担当 (owner)', '件名 (subject)', 'スレッドID (thread_id)', 'Message-ID (rfc_message_id)',
  'Zohoのステージ (zoho_stage)', 'Zohoの完了予定日 (zoho_close)', '根拠 (reason)', 'ドメイン (domain)'
];

/**
 * 見積もりのメールを、スレッドごとの「見積もりを出した会社」にまとめる（純粋関数）。
 * @param {Array<Object>} msgs データ_見積メールの行 {threadId, date, fromName, fromKind, externalDomains, subject,
 *   attachmentNames, snippet, excluded, rfc}
 * @param {Object} ctx {words: 見積もりの言葉, companies: buildCompanyDictionary の結果, knownDomains: ドメイン → 会社名,
 *   agencyByDomain: ドメイン → {id, name}, ignoreDomains: 会社のドメインにしないもの（フリーメール・フォームのサービス）,
 *   routeCompany: スレッドID → 振り分けで決まった会社名}
 * @return {Array<Object>} {threadId, company, key, agency, quoteDate, lastDate, subject, owner, rfc, domain, ours}
 */
function quoteThreadsFromMails(msgs, ctx) {
  var by = {}, order = [];
  msgs.forEach(function (m) {
    if (m.excluded) return;
    if (!by[m.threadId]) { by[m.threadId] = []; order.push(m.threadId); }
    by[m.threadId].push(m);
  });
  var ours = function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL; };
  var out = [];
  order.forEach(function (id) {
    var list = by[id].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var hits = list.filter(function (m) { return firstHit_(m.subject + ' ' + (m.attachmentNames || ''), ctx.words || []); });
    if (!hits.length) return;
    var domains = {};
    list.forEach(function (m) { String(m.externalDomains || '').split(/[、,\s]+/).forEach(function (d) { if (d) domains[d] = true; }); });
    var agency = null, customer = [];
    Object.keys(domains).forEach(function (d) {
      if ((ctx.agencyByDomain || {})[d]) { if (!agency) agency = ctx.agencyByDomain[d]; }
      else if (!addressIn_('x@' + d, ctx.ignoreDomains || [])) customer.push(d);
    });
    if (!agency && !customer.length) return; // 社内だけのやり取り

    var company = null;
    var routed = (ctx.routeCompany || {})[id];
    if (routed) company = { name: routed };
    if (!company) {
      var text = list.map(function (m) { return m.subject + ' ' + (m.snippet || '') + ' ' + (m.attachmentNames || ''); }).join(' ');
      var found = findCompanyInText(text, ctx.companies || []);
      if (found) company = { name: found.name };
    }
    for (var i = 0; !company && i < customer.length; i++) {
      var kd = (ctx.knownDomains || {})[customer[i]];
      if (kd) company = { name: kd };
      var byName = !company && companyByDomainName(customer[i], ctx.companies || []);
      if (byName) company = { name: byName.company.name };
    }
    var sentByUs = hits.some(ours);
    // 会社が読めず、こちらから送ってもいないもの（取引先からの見積もり依頼・営業メールなど）は拾わない
    if (!company && !sentByUs) return;
    var first = hits[0];
    var mine = hits.filter(ours)[0];
    out.push({
      threadId: id, company: company ? company.name : '', key: company ? nameKey(company.name) : '',
      agency: agency ? agency.name : '', quoteDate: String(first.date).slice(0, 10),
      lastDate: String(list[list.length - 1].date).slice(0, 10), subject: first.subject,
      owner: mine ? (mine.fromName || '') : '', rfc: first.rfc || '', domain: customer[0] || '', ours: sentByUs
    });
  });
  return out;
}

/**
 * 見積・検討中の会社を決める（純粋関数）。
 * @param {Array<Object>} threads quoteThreadsFromMails の結果
 * @param {Array<Array>} deals データ_Zoho商談の行
 * @param {Object} ctx {today, expireDays: 見積で失注とみなす日数, quoteStages: Zohoで見積とみなすステージ,
 *   lostStages: Zohoで失注とみなすステージ, currentKeys: いま契約中の会社, yomiKeys: ヨミ（トライアル）にいる会社,
 *   orderDates: 会社 → 受注シートの受注日の一覧, toYmd}
 * @return {{rows:Array<Array>, counts:Object}} rows は QUOTE_HEADER の並び
 */
function buildQuotes(threads, deals, ctx) {
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };
  var toYmd = ctx.toYmd || function (v) { return String(v || '').slice(0, 10); };
  var by = {};
  var entry = function (key, company) {
    if (!by[key]) by[key] = { key: key, company: company, agency: '', sources: [], quoteDate: '', lastDate: '', owner: '', subject: '',
                             threadId: '', rfc: '', zohoStage: '', zohoClose: '', zohoUpdated: '', domain: '' };
    return by[key];
  };
  threads.forEach(function (t) {
    var c = entry(t.key || 'domain:' + (t.domain || t.threadId), t.company);
    if (c.sources.indexOf('メール') < 0) c.sources.push('メール');
    if (!c.quoteDate || t.quoteDate < c.quoteDate) {
      c.quoteDate = t.quoteDate; c.subject = t.subject; c.threadId = t.threadId; c.rfc = t.rfc;
      if (t.owner) c.owner = t.owner;
    }
    if (!c.owner && t.owner) c.owner = t.owner;
    if (t.lastDate > c.lastDate) c.lastDate = t.lastDate;
    if (t.agency) c.agency = t.agency;
    if (t.domain && !c.domain) c.domain = t.domain;
  });

  // Zoho：会社ごとにいちばん新しい商談。失注は会社ごとの最後の日
  var latest = {}, lostAt = {};
  deals.forEach(function (r) {
    var key = String(r[D('company_key')] || '');
    if (!key) return;
    var up = toYmd(r[D('updated')]);
    if (!latest[key] || up > latest[key].up) latest[key] = { up: up, r: r };
    if ((ctx.lostStages || []).indexOf(r[D('stage')]) >= 0 && up > (lostAt[key] || '')) lostAt[key] = up;
  });
  Object.keys(latest).forEach(function (key) {
    var r = latest[key].r;
    if ((ctx.quoteStages || []).indexOf(r[D('stage')]) < 0) return;
    var c = entry(key, r[D('company')]);
    c.sources.push('Zoho');
    c.zohoStage = r[D('stage')]; c.zohoClose = toYmd(r[D('close_date')]); c.zohoUpdated = latest[key].up;
    if (!c.quoteDate) c.quoteDate = latest[key].up;
    if (!c.owner) c.owner = cleanText(r[D('owner')]).replace(/\s+/g, '');
  });

  var counts = { shown: 0, current: 0, ordered: 0, lost: 0, expired: 0, yomi: 0 };
  var rows = [];
  Object.keys(by).forEach(function (k) {
    var c = by[k];
    var key = c.key.indexOf('domain:') === 0 ? '' : c.key;
    var last = c.lastDate > c.zohoUpdated ? c.lastDate : c.zohoUpdated;
    if (key && (ctx.currentKeys || {})[key]) { counts.current++; return; }
    if (key && (ctx.yomiKeys || {})[key]) { counts.yomi++; return; }
    if (key && ((ctx.orderDates || {})[key] || []).some(function (d) { return d && d >= c.quoteDate; })) { counts.ordered++; return; }
    if (key && lostAt[key] && lostAt[key] >= (c.lastDate || c.quoteDate)) { counts.lost++; return; }
    if (last && daysBetween(last, ctx.today) > (ctx.expireDays || 90)) { counts.expired++; return; }
    counts.shown++;
    var reason = (c.sources.indexOf('メール') >= 0 ? '見積もりのメール ' + c.quoteDate + '（' + c.subject + '）' : '') +
      (c.zohoStage ? (c.sources.indexOf('メール') >= 0 ? '。' : '') + 'Zoho の商談が「' + c.zohoStage + '」（更新 ' + c.zohoUpdated + '）' : '');
    rows.push([key, c.company, c.agency, c.sources.join('・'), c.quoteDate, last, c.owner, c.subject, c.threadId, c.rfc,
      c.zohoStage, c.zohoClose, reason, c.domain]);
  });
  rows.sort(function (a, b) { return String(b[4]).localeCompare(String(a[4])); });
  return { rows: rows, counts: counts };
}

/** Gmail のメッセージの添付の名前（「、」区切り）。 */
function attachmentNames_(payload) {
  var names = [];
  (function walk(p) {
    if (!p) return;
    if (p.filename) names.push(p.filename);
    (p.parts || []).forEach(walk);
  })(payload);
  return names.join('、');
}

/**
 * 見積もりのメールを読む（件名か添付の名前に見積もりの言葉があるもの）。読んだことのあるメールは読み直さない。
 * 1回の上限の時間を過ぎたら、そこまでを残して次の回に続ける。
 */
function importQuoteMails() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var start = requireDateSetting_(settings, '見積もりメールを拾い始める日', tz);
    var words = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES))['見積もりの言葉'] || [];
    if (!words.length) return '見積もり：設定_振り分けに「見積もりの言葉」がありません';
    var q = '(' + words.map(function (w) { return 'subject:' + w + ' OR filename:' + w; }).join(' OR ') + ') after:' +
      start.replace(/-/g, '/') + ' -in:chats';

    var known = {};
    if (hasTab_(SHEETS.QUOTE_MAILS)) {
      readTable_(SHEETS.QUOTE_MAILS).forEach(function (r) { known[String(r[0])] = true; });
    }
    var ids = [], token = null;
    do {
      var res = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: token });
      (res.messages || []).forEach(function (m) { if (!known[m.id]) ids.push(m.id); });
      token = res.nextPageToken;
    } while (token);
    if (!ids.length) return '見積もりのメール：新しいものはありません（' + Object.keys(known).length + '件を読み取り済み）';

    var ctx = mailContext_(settings);
    var rules = exclusionRules_();
    var began = Date.now(), rows = [], rest = 0;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - began > MAIL_TIME_BUDGET_MS) { rest = ids.length - i; break; }
      var msg = getMessageWithRetry_(ids[i]);
      if (!msg) { rest = ids.length - i; break; } // 1分あたりの上限。次の回に続ける
      var headers = (msg.payload && msg.payload.headers) || [];
      var from = resolveSender(parseAddressList(header_(headers, 'From'))[0] || { email: '', name: '', domain: '' },
        header_(headers, 'X-Original-Sender'), header_(headers, 'Reply-To'), ctx);
      var rcpt = parseAddressList(header_(headers, 'To')).concat(parseAddressList(header_(headers, 'Cc')));
      var subject = cleanText(header_(headers, 'Subject'));
      var external = {};
      [from].concat(rcpt).forEach(function (a) {
        if (a.domain && senderKind(a.email, ctx) === SENDER_KIND.EXTERNAL) external[a.domain] = true;
      });
      rows.push([
        msg.id, msg.threadId, Utilities.formatDate(new Date(Number(msg.internalDate)), tz, 'yyyy-MM-dd HH:mm'),
        from.email, from.name, senderKind(from.email, ctx), Object.keys(external).join('、'), subject,
        attachmentNames_(msg.payload), cleanText(htmlToText(msg.snippet || '')).slice(0, 200),
        exclusionReason({ from: from.email, subject: subject }, rules), header_(headers, 'Message-ID')
      ]);
    }
    appendDataRows_(SHEETS.QUOTE_MAILS, QUOTE_MAIL_HEADER, rows);
    var msgText = '見積もりのメール ' + rows.length + '件を新しく読み取り（' + start + ' から。計 ' + (Object.keys(known).length + rows.length) + '件）' +
      (rest ? '。残り ' + rest + '件は次の回に読む' : '');
    log_('見積もりのメールの読み取り', 'OK', rows.length, msgText);
    return msgText;
  });
}

/** 見積・検討中の会社をまとめ、データ_見積に書き出す。 */
function buildQuoteTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var toYmd = function (v) { return normalizeDateCell(v, tz); };
    var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
    var list = function (key) { return String(settings[key] || '').split(/[、,]/).map(function (s) { return s.trim(); }).filter(function (s) { return s; }); };

    var Q = function (k) { return headerIndex(QUOTE_MAIL_HEADER, k); };
    var msgs = (hasTab_(SHEETS.QUOTE_MAILS) ? displayRows_(SHEETS.QUOTE_MAILS, QUOTE_MAIL_HEADER.length) : []).map(function (r) {
      return { threadId: r[Q('thread_id')], date: normalizeDateTime(r[Q('date')]), fromName: r[Q('from_name')], fromKind: r[Q('from_kind')],
               externalDomains: r[Q('external_domains')], subject: r[Q('subject')], attachmentNames: r[Q('attachment_names')],
               snippet: r[Q('snippet')], excluded: r[Q('excluded')], rfc: r[Q('rfc_message_id')] };
    });
    var routeCompany = {};
    if (hasTab_(SHEETS.ROUTES)) {
      var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
      displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) { if (r[R('company')]) routeCompany[r[R('thread_id')]] = r[R('company')]; });
    }
    var ignore = [].concat(rules['フリーメール'] || [], rules['CSへ（送信元）'] || [], rules['セールスへ（送信元）'] || [], rules['対応不要（送信元）'] || [])
      .map(function (a) { return String(a).indexOf('@') >= 0 ? String(a).split('@')[1] : a; });
    var threads = quoteThreadsFromMails(msgs, {
      words: rules['見積もりの言葉'] || [], companies: companyDictionary_(), knownDomains: knownDomains_(),
      agencyByDomain: agencyByDomain_(), ignoreDomains: ignore, routeCompany: routeCompany
    });

    var currentKeys = {};
    if (hasTab_(SHEETS.CONTRACTS)) {
      var K = function (k) { return headerIndex(CONTRACT_HEADER, k); };
      readTable_(SHEETS.CONTRACTS).forEach(function (r) {
        if (r[K('stage')] !== CONTRACT_STAGE.CHECK) currentKeys[String(r[K('company_key')])] = true;
      });
    }
    var yomiKeys = {};
    if (hasTab_(SHEETS.YOMI)) readTable_(SHEETS.YOMI).forEach(function (r) { yomiKeys[String(r[0])] = true; });
    var orderDates = {};
    if (hasTab_(SHEETS.ORDERS)) {
      var O = function (k) { return headerIndex(ORDER_HEADER, k); };
      readTable_(SHEETS.ORDERS).forEach(function (r) {
        var key = String(r[O('company_key')] || '');
        if (key) (orderDates[key] = orderDates[key] || []).push(toYmd(r[O('order_date')]));
      });
    }
    var res = buildQuotes(threads, hasTab_(SHEETS.ZOHO_DEALS) ? readTable_(SHEETS.ZOHO_DEALS) : [], {
      today: today, expireDays: Number(settings['見積で失注とみなす日数'] || 90),
      quoteStages: list('Zohoで見積とみなすステージ'), lostStages: list('Zohoで失注とみなすステージ'),
      currentKeys: currentKeys, yomiKeys: yomiKeys, orderDates: orderDates, toYmd: toYmd
    });
    replaceDataTab_(SHEETS.QUOTES, QUOTE_HEADER, res.rows);
    var c = res.counts;
    var msg = '見積・検討中 ' + c.shown + '社（外したもの：契約中 ' + c.current + '、トライアル中 ' + c.yomi + '、受注済み ' + c.ordered +
      '、Zoho で失注 ' + c.lost + '、動きがなく失注扱い ' + c.expired + '）';
    log_('見積・検討中', 'OK', c.shown, msg);
    return msg;
  });
}
