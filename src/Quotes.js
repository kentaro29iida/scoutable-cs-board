/**
 * ヨミの左の2列と右端の1列。新しく導入を検討している会社の、見積もりの前後。
 *   見積依頼・未提出：お客様・代理店から見積もりを頼まれたが、こちらからまだ見積もりを出していない
 *   見積・検討中：見積もりを出し、導入を検討している
 *   失注・見送り：見積もりのあと失注した（Zoho で失注、お断りのメール、動きがないまま日数が過ぎた）。「失注を残す日数」のあいだ残す
 *
 * 材料（メールを正とし、Zoho は補い）
 *   メール：件名・本文・添付の名前に「見積もりの言葉」（設定_振り分け）があるメール。
 *     「見積もりメールを拾い始める日」（設定_全般）から読む。ふだんのメールの取り込みとは別に、見積もりのメールだけを探す
 *     依頼：お客様・代理店からのメールで、件名か本文に「見積もり依頼の言葉」がある
 *     提出：こちら（CS・セールス・社内）からのメールで、添付の名前に見積もりの言葉がある、本文に「見積もり提出の言葉」がある、
 *           または件名に見積もりの言葉がある新しいメール（返信ではない）。代理店が見積書を添付して送ってきたものも提出とみなす
 *   Zoho 商談：ステージが「Zohoで見積とみなすステージ」（設定_全般）のもの。Zoho は入力が遅いので補いに使う
 * 外すもの
 *   いま契約中の会社（追加・延長の見積もりはヨミに入れない。新しく導入を検討している会社だけ）。
 *   ただし、いま契約中の会社からの見積もりの依頼で、まだ出していないものは「見積依頼・未提出」に「既存」の印つきで出す
 *   （出し忘れを防ぐため。見積もりを出したら消える）
 *   トライアル中の会社（ヨミのほかの列に出ている）、見積もり（依頼）のあとに受注シートに受注が入った会社
 * 失注・見送りにするもの
 *   Zoho で失注になった会社（最後のメールより後に失注）
 *   お客様・代理店から、見積もり（依頼）のあとに「見送りの言葉」（設定_振り分け）があるメールが来た会社
 *   最後の動き（メール・Zoho の更新）から「見積で失注とみなす日数」（設定_全般）を過ぎた会社
 *   見積書を作った知らせ（件名に「見積の知らせの件名」。例：【新規見積もり】）だけで、その会社とのメール・Zoho の動きが
 *   「見積の知らせだけで見送りとみなす日数」（設定_全般）ない会社（反応なし）
 */

var QUOTE_STATUS = {
  REQUESTED: '見積依頼・未提出',
  SENT: '見積・検討中',
  LOST: '失注・見送り'
};

var QUOTE_MAIL_HEADER = [
  'メッセージID (message_id)', 'スレッドID (thread_id)', '日時 (date)', '送信元 (from_email)', '送信元の名前 (from_name)',
  '送信元の区分 (from_kind)', '外部のドメイン (external_domains)', '件名 (subject)', '添付の名前 (attachment_names)',
  '抜粋 (snippet)', '除外の理由 (excluded)', 'Message-ID (rfc_message_id)'
];

var QUOTE_HEADER = [
  '照合キー (company_key)', '会社 (company)', '代理店 (agency)', '出どころ (source)', '見積の日 (quote_date)',
  '最後の動き (last_date)', '担当 (owner)', '件名 (subject)', 'スレッドID (thread_id)', 'Message-ID (rfc_message_id)',
  'Zohoのステージ (zoho_stage)', 'Zohoの完了予定日 (zoho_close)', '根拠 (reason)', 'ドメイン (domain)',
  '状態 (status)', '依頼の日 (request_date)', '提出の目安 (due)', '遅れ (late)', '失注の日 (lost_date)', '失注の理由 (lost_reason)',
  '既存のお客様 (existing)'
];

/**
 * 見積もりのメールを、スレッドごとの「依頼」と「提出」にまとめる（純粋関数）。
 * @param {Array<Object>} msgs データ_見積メールの行 {threadId, date, fromName, fromKind, externalDomains, subject,
 *   attachmentNames, snippet, excluded, rfc}
 * @param {Object} ctx {words: 見積もりの言葉, requestWords: 見積もり依頼の言葉, sentWords: 見積もり提出の言葉,
 *   companies: buildCompanyDictionary の結果, knownDomains: ドメイン → 会社名, agencyByDomain: ドメイン → {id, name},
 *   ignoreDomains: 会社のドメインにしないもの（フリーメール・フォームのサービス）, routeCompany: スレッドID → 振り分けで決まった会社名,
 *   notCompanyWords: 会社名にしない言葉（自社名など）, memberNames: メールアドレス → 設定_メンバーの氏名,
 *   mediaKeys: 媒体名の照合キー（ビズリーチなど、会社名にもある媒体名を会社にしない）, isAgency: 会社名が代理店か,
 *   refuseWords: 見送りの言葉}
 * @return {Array<Object>} スレッドごと {threadId, company, key, agency, domain, quoteDate（最初の提出）, lastQuoteDate（最後の提出）,
 *   requestDate（最後の依頼）, refuseDate・refuseText（最後のお断り）,
 *   lastDate, subject, owner, rfc, requestRfc}。依頼も提出もないスレッドは出さない
 */
function quoteThreadsFromMails(msgs, ctx) {
  var by = {}, order = [];
  msgs.forEach(function (m) {
    if (m.excluded) return;
    if (!by[m.threadId]) { by[m.threadId] = []; order.push(m.threadId); }
    by[m.threadId].push(m);
  });
  var words = ctx.words || [];
  var ours = function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL; };
  var isReply = function (s) { return /^(re|fw|fwd|返信|転送)\s*[:：]/i.test(cleanText(s)); };
  var out = [];
  order.forEach(function (id) {
    var list = by[id].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var domains = {};
    list.forEach(function (m) { String(m.externalDomains || '').split(/[、,\s]+/).forEach(function (d) { if (d) domains[d] = true; }); });
    var agency = null, customer = [];
    Object.keys(domains).forEach(function (d) {
      if ((ctx.agencyByDomain || {})[d]) { if (!agency) agency = ctx.agencyByDomain[d]; }
      else if (!addressIn_('x@' + d, ctx.ignoreDomains || [])) customer.push(d);
    });
    var attached = function (m) { return !!firstHit_(m.attachmentNames || '', words); };
    var fromAgency = function (m) {
      return m.fromKind === SENDER_KIND.EXTERNAL && String(m.externalDomains || '').split(/[、,\s]+/).some(function (d) { return (ctx.agencyByDomain || {})[d]; });
    };
    var sent = list.filter(function (m) {
      if (ours(m)) return attached(m) || !!firstHit_(m.snippet || '', ctx.sentWords || []) || (!!firstHit_(m.subject, words) && !isReply(m.subject));
      return fromAgency(m) && attached(m); // 代理店が見積書を作って送ってきた
    });
    // 依頼：本文（自分の書いた部分）か、返信ではない件名に依頼の言葉（「Re: 見積依頼の件」のお礼などは依頼にしない）
    var requests = list.filter(function (m) {
      if (m.fromKind !== SENDER_KIND.EXTERNAL || attached(m)) return false;
      return !!firstHit_(m.snippet || '', ctx.requestWords || []) || (!isReply(m.subject) && !!firstHit_(m.subject, ctx.requestWords || []));
    });
    // お断り：お客様・代理店からのメールの本文（自分の書いた部分）に見送りの言葉
    var refusals = list.filter(function (m) {
      return m.fromKind === SENDER_KIND.EXTERNAL && !!firstHit_(m.snippet || '', ctx.refuseWords || []);
    });
    if (!sent.length && !requests.length) return;
    // 社内だけのやり取りは、こちらが見積書を添付したもの（見積もりツールの「【新規見積もり】○○様」の通知など）だけ拾う
    if (!agency && !customer.length && !sent.some(function (m) { return ours(m) && attached(m); })) return;

    var own = ctx.notCompanyWords || [];
    var okName = function (n) {
      var k = nameKey(n);
      return k.length >= 2 && !firstHit_(n, own) && !(ctx.mediaKeys || {})[k];
    };
    var company = null, foundBy = '';
    var routed = (ctx.routeCompany || {})[id];
    if (routed) { company = { name: routed }; foundBy = '振り分け'; }
    // お客様のドメインから（人が決めたドメイン・ドメインの名前）。文中の名前より確か（本文には媒体名や他社名も出るため）
    for (var i = 0; !company && i < customer.length; i++) {
      var kd = (ctx.knownDomains || {})[customer[i]];
      if (kd) { company = { name: kd }; foundBy = 'ドメイン'; break; }
      var byName = companyByDomainName(customer[i], ctx.companies || []);
      if (byName && okName(byName.company.name)) { company = { name: byName.company.name }; foundBy = 'ドメイン'; }
    }
    if (!company) {
      var text = list.map(function (m) { return m.subject + ' ' + (m.snippet || '') + ' ' + (m.attachmentNames || ''); }).join(' ');
      var found = findCompanyInText(text, (ctx.companies || []).filter(function (d) { return okName(d.name); }));
      if (found) { company = { name: found.name }; foundBy = '社名'; }
    }
    if (!company) {
      // 辞書にない新しい会社：件名・添付の名前の法人格つきの名前（「【新規見積もり】ミナト株式会社様」「お見積書_ミナト株式会社御中.pdf」）
      var hint = companyHints(list.map(function (m) { return m.subject + ' ' + (m.attachmentNames || ''); }).join(' ')).filter(function (h) {
        return okName(h.name);
      })[0];
      if (hint) { company = { name: hint.name }; foundBy = '件名'; }
    }
    // 代理店そのものあての見積もり（月次の受注報告など）は、導入を検討している会社ではない
    if (company && ctx.isAgency && ctx.isAgency(company.name)) return;
    var firstSent = sent[0], lastSent = sent[sent.length - 1], lastReq = requests[requests.length - 1];
    var mine = sent.filter(ours)[0];
    // 会社が読めないものは、お客様のドメインがあるときだけ拾う（あとでほかのスレッドから覚えたドメインで会社を補う）
    if (!company && !customer.length) return;
    out.push({
      by: foundBy, domains: customer,
      threadId: id, company: company ? company.name : '', key: company ? nameKey(company.name) : '',
      agency: agency ? agency.name : '', domain: customer[0] || '',
      quoteDate: firstSent ? String(firstSent.date).slice(0, 10) : '',
      lastQuoteDate: lastSent ? String(lastSent.date).slice(0, 10) : '',
      requestDate: lastReq ? String(lastReq.date).slice(0, 10) : '',
      lastDate: String(list[list.length - 1].date).slice(0, 10),
      subject: (firstSent || lastReq).subject,
      // 担当は設定_メンバーの氏名（見積もりツールの通知は送信元の名前が空なので、アドレスから引く）
      owner: mine ? ((ctx.memberNames || {})[String(mine.fromEmail || '').toLowerCase()] || mine.fromName || '') : '',
      rfc: (firstSent || lastReq).rfc || '', requestRfc: lastReq ? (lastReq.rfc || '') : '',
      refuseDate: refusals.length ? String(refusals[refusals.length - 1].date).slice(0, 10) : '',
      refuseText: refusals.length ? firstHit_(refusals[refusals.length - 1].snippet, ctx.refuseWords || []) : ''
    });
  });
  // ドメインと会社の対応を覚え、会社が読めなかったスレッドを補う（お客様のドメインが1つだけのスレッドから）
  var learned = {};
  out.forEach(function (t) { if (t.company && t.domains.length === 1 && !learned[t.domains[0]]) learned[t.domains[0]] = t.company; });
  out.forEach(function (t) {
    if (t.company) return;
    var d = t.domains.filter(function (x) { return learned[x]; })[0];
    if (d) { t.company = learned[d]; t.key = nameKey(t.company); t.by = 'ほかの見積もりのメールのドメイン'; }
  });
  return out;
}

/**
 * 見積依頼・未提出と、見積・検討中の会社を決める（純粋関数）。
 * @param {Array<Object>} threads quoteThreadsFromMails の結果
 * @param {Array<Array>} deals データ_Zoho商談の行
 * @param {Object} ctx {today, expireDays: 見積で失注とみなす日数, quoteStages: Zohoで見積とみなすステージ,
 *   lostStages: Zohoで失注とみなすステージ, currentKeys: いま契約中の会社, yomiKeys: ヨミ（トライアル）にいる会社,
 *   orderDates: 会社 → 受注シートの受注日の一覧, submitDays: 見積の提出の目安（営業日）, holidays, toYmd,
 *   refusals: 会社 → {date, text}（ふだんのメールで届いたお断り）, keepLostDays: 失注を残す日数,
 *   noticeWords: 見積の知らせの件名, noticeDays: 見積の知らせだけで見送りとみなす日数,
 *   activity: 会社 → ふだんのメールでいちばん新しいやり取りの日時（データ_振り分け）}
 * @return {{rows:Array<Array>, counts:Object}} rows は QUOTE_HEADER の並び
 */
function buildQuotes(threads, deals, ctx) {
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };
  var toYmd = ctx.toYmd || function (v) { return String(v || '').slice(0, 10); };
  var by = {};
  var entry = function (key, company) {
    if (!by[key]) by[key] = { key: key, company: company, agency: '', sources: [], quoteDate: '', requestDate: '', lastDate: '',
                             lastQuote: '', owner: '', subject: '', threadId: '', rfc: '', zohoStage: '', zohoClose: '', zohoUpdated: '', domain: '',
                             reqSubject: '', reqThread: '', reqRfc: '', refuseDate: '', refuseText: '', onlyNotice: true };
    return by[key];
  };
  threads.forEach(function (t) {
    var c = entry(t.key || 'domain:' + (t.domain || t.threadId), t.company);
    if (c.sources.indexOf('メール') < 0) c.sources.push('メール');
    // 見積書を作った知らせ（【新規見積もり】など）だけのスレッドか。先方とのやり取りや依頼があれば、知らせだけではない
    if (t.requestDate || !firstHit_(t.subject, ctx.noticeWords || [])) c.onlyNotice = false;
    if (t.quoteDate && (!c.quoteDate || t.quoteDate < c.quoteDate)) {
      c.quoteDate = t.quoteDate; c.subject = t.subject; c.threadId = t.threadId; c.rfc = t.rfc;
      if (t.owner) c.owner = t.owner;
    }
    if (t.lastQuoteDate > c.lastQuote) c.lastQuote = t.lastQuoteDate;
    if (t.requestDate && t.requestDate > c.requestDate) {
      c.requestDate = t.requestDate; c.reqSubject = t.subject; c.reqThread = t.threadId; c.reqRfc = t.requestRfc;
    }
    if (!c.owner && t.owner) c.owner = t.owner;
    if (t.lastDate > c.lastDate) c.lastDate = t.lastDate;
    if (t.agency) c.agency = t.agency;
    if (t.domain && !c.domain) c.domain = t.domain;
    if (t.refuseDate > c.refuseDate) { c.refuseDate = t.refuseDate; c.refuseText = t.refuseText; }
  });

  // Zoho：会社ごとにいちばん新しい商談。失注は会社ごとの最後の日
  var latest = {}, lostAt = {}, lostStage = {};
  deals.forEach(function (r) {
    var key = String(r[D('company_key')] || '');
    if (!key) return;
    var up = toYmd(r[D('updated')]);
    if (!latest[key] || up > latest[key].up) latest[key] = { up: up, r: r };
    if ((ctx.lostStages || []).indexOf(r[D('stage')]) >= 0 && up > (lostAt[key] || '')) { lostAt[key] = up; lostStage[key] = r[D('stage')]; }
  });
  Object.keys(latest).forEach(function (key) {
    var r = latest[key].r;
    if ((ctx.quoteStages || []).indexOf(r[D('stage')]) < 0) return;
    var c = entry(key, r[D('company')]);
    c.sources.push('Zoho');
    c.onlyNotice = false;
    c.zohoStage = r[D('stage')]; c.zohoClose = toYmd(r[D('close_date')]); c.zohoUpdated = latest[key].up;
    if (!c.owner) c.owner = cleanText(r[D('owner')]).replace(/\s+/g, '');
  });

  var counts = { requested: 0, sent: 0, current: 0, ordered: 0, lost: 0, refused: 0, expired: 0, noReply: 0, yomi: 0, lostOld: 0,
                 currentRequested: 0 };
  var expireDays = ctx.expireDays || 90, keepLost = ctx.keepLostDays || 90, noticeDays = ctx.noticeDays || 0;
  var rows = [];
  Object.keys(by).forEach(function (k) {
    var c = by[k];
    var key = c.key.indexOf('domain:') === 0 ? '' : c.key;
    // 提出したか：いちばん新しい依頼の日以降にメールで見積もりを出した、または Zoho が見積のステージで更新された
    var sentDate = c.quoteDate || c.zohoUpdated;
    var requested = !!c.requestDate && !(c.lastQuote >= c.requestDate) && !(c.zohoStage && c.zohoUpdated >= c.requestDate);
    var since = requested ? c.requestDate : (c.quoteDate || c.zohoUpdated);
    var last = [c.lastDate, c.zohoUpdated].sort().pop();
    // いま契約中の会社：まだ出していない依頼だけ「既存」の印で出す。出したもの・失注は出さない
    var existing = !!(key && (ctx.currentKeys || {})[key]);
    if (existing && !requested) { counts.current++; return; }
    if (key && (ctx.yomiKeys || {})[key]) { counts.yomi++; return; }
    if (key && ((ctx.orderDates || {})[key] || []).some(function (d) { return d && d >= since; })) { counts.ordered++; return; }

    // 失注：Zoho の失注・お断りのメール・動きがないまま日数が過ぎた（いちばん早く当てはまったもの）
    var mailRefuse = (ctx.refusals || {})[key];
    var refuseDate = c.refuseDate, refuseText = c.refuseText;
    if (key && mailRefuse && mailRefuse.date > refuseDate) { refuseDate = mailRefuse.date; refuseText = mailRefuse.text; }
    var lostDate = '', lostReason = '', lostKind = '';
    var latestAsk = [c.lastQuote, c.requestDate, c.quoteDate, c.zohoUpdated].sort().pop();
    // 知らせだけの会社は、ふだんのメールのやり取りも動きに数える
    var moved = [last, String((ctx.activity || {})[key] || '').slice(0, 10)].sort().pop();
    if (existing) {
      // 既存のお客様の依頼は、失注にはしない（見積もりを出すまで出し続ける）
    } else if (key && lostAt[key] && lostAt[key] >= (c.lastDate || since)) {
      lostDate = lostAt[key]; lostReason = 'Zoho で「' + lostStage[key] + '」'; lostKind = 'lost';
    } else if (refuseDate && refuseDate >= latestAsk) {
      lostDate = refuseDate; lostReason = 'お断りのメール（「' + refuseText + '」）'; lostKind = 'refused';
    } else if (c.onlyNotice && noticeDays && moved && daysBetween(moved, ctx.today) > noticeDays) {
      lostDate = addDays_(moved, noticeDays);
      lostReason = '反応なし（見積書を作った知らせだけで、' + noticeDays + '日やり取りがない。最後の動き ' + moved + '）'; lostKind = 'noReply';
    } else if (last && daysBetween(last, ctx.today) > expireDays) {
      lostDate = addDays_(last, expireDays); lostReason = expireDays + '日動きがない（最後の動き ' + last + '）'; lostKind = 'expired';
    }
    if (lostDate) {
      if (daysBetween(lostDate, ctx.today) > keepLost) { counts.lostOld++; return; }
      counts[lostKind]++;
      rows.push([key, c.company, c.agency, c.sources.join('・'), sentDate, last, c.owner, c.subject || c.reqSubject,
        c.threadId || c.reqThread, c.rfc || c.reqRfc, c.zohoStage, c.zohoClose, '失注：' + lostReason, c.domain,
        QUOTE_STATUS.LOST, c.requestDate, '', '', lostDate, lostReason, '']);
      return;
    }

    var status = requested ? QUOTE_STATUS.REQUESTED : QUOTE_STATUS.SENT;
    var due = '', late = '';
    if (requested) {
      due = addBusinessDays(c.requestDate, ctx.submitDays || 2, ctx.holidays || []);
      if (ctx.today > due) late = '提出の目安 ' + due + ' を過ぎている';
      counts.requested++;
      if (existing) counts.currentRequested++;
    } else {
      counts.sent++;
    }
    var reason = requested
      ? '見積もりの依頼のメール ' + c.requestDate + '（' + c.reqSubject + '）のあと、見積もりを出したメールがない' +
        (c.quoteDate ? '（前の見積もり ' + c.quoteDate + '）' : '')
      : (c.quoteDate ? '見積もりのメール ' + c.quoteDate + '（' + c.subject + '）' : '') +
        (c.zohoStage ? (c.quoteDate ? '。' : '') + 'Zoho の商談が「' + c.zohoStage + '」（更新 ' + c.zohoUpdated + '）' : '');
    rows.push([key, c.company, c.agency, c.sources.join('・'), requested ? '' : sentDate, last, c.owner,
      requested ? c.reqSubject : c.subject, requested ? c.reqThread : c.threadId, requested ? c.reqRfc : c.rfc,
      c.zohoStage, c.zohoClose, reason, c.domain, status, c.requestDate, due, late, '', '', existing ? '既存' : '']);
  });
  rows.sort(function (a, b) { return String(b[15] || b[4]).localeCompare(String(a[15] || a[4])); });
  return { rows: rows, counts: counts };
}

/** 会社ごとの、ふだんのメールでいちばん新しいやり取りの日時（データ_振り分けの最後のメール）。 */
function companyActivity_() {
  var out = {};
  if (!hasTab_(SHEETS.ROUTES)) return out;
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) {
    var key = nameKey(r[R('company')] || ''), d = normalizeDateTime(r[R('last_date')]);
    if (key && d > (out[key] || '')) out[key] = d;
  });
  return out;
}

/**
 * ふだんのメール（データ_メール）から、お客様・代理店のお断りを会社ごとに集める（いちばん新しいもの）。
 * 会社はデータ_振り分けで決まった会社。
 * @return {Object<string,{date:string, text:string}>} 照合キー → お断り
 */
function refusalsFromMails(words, routeCompany) {
  var out = {};
  if (!words.length || !hasTab_(SHEETS.MAILS)) return out;
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  displayRows_(SHEETS.MAILS, MAIL_HEADER.length).forEach(function (r) {
    if (r[M('excluded')] || r[M('from_kind')] !== SENDER_KIND.EXTERNAL) return;
    var hit = firstHit_(r[M('excerpt')], words);
    var company = routeCompany[r[M('thread_id')]];
    if (!hit || !company) return;
    var key = nameKey(company), date = String(normalizeDateTime(r[M('date')])).slice(0, 10);
    if (!out[key] || date > out[key].date) out[key] = { date: date, text: hit };
  });
  return out;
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
 * 見積もりのメールを読む（件名・本文・添付の名前に見積もりの言葉があるもの）。読んだことのあるメールは読み直さない。
 * 本文は、引用と署名を除いた自分の書いた部分の抜粋だけを残す（依頼・提出の言葉を見るため）。
 *
 * メニューから押した人のアカウントの Gmail を読む（cs-board@ が受け取る前の過去分は、グループに入っている人のアカウントで押す）。
 * 個人宛てのメールを入れないよう、CS・セールスのグループ宛てのメールだけを読む。
 * どのアカウントで読んでも同じメールは Message-ID が同じなので、それで重複を除く。
 * 1回の上限の時間を過ぎたら、そこまでを残して次の回に続ける。
 */
function importQuoteMails() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var start = requireDateSetting_(settings, '見積もりメールを拾い始める日', tz);
    var words = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES))['見積もりの言葉'] || [];
    if (!words.length) return '見積もり：設定_振り分けに「見積もりの言葉」がありません';
    var ctx = mailContext_(settings);
    var groups = ctx.csGroups.concat(ctx.salesGroups);
    if (!groups.length) return '見積もり：設定_全般に CS・セールスのグループアドレスがありません';
    var q = '(' + words.map(function (w) { return w + ' OR filename:' + w; }).join(' OR ') + ') ' +
      '{' + groups.map(function (g) { return 'to:' + g + ' cc:' + g + ' list:' + g; }).join(' ') + '} after:' +
      start.replace(/-/g, '/') + ' -in:chats';

    var knownId = {}, knownRfc = {};
    if (hasTab_(SHEETS.QUOTE_MAILS)) {
      var Q = function (k) { return headerIndex(QUOTE_MAIL_HEADER, k); };
      readTable_(SHEETS.QUOTE_MAILS).forEach(function (r) {
        knownId[String(r[Q('message_id')])] = true;
        var rfc = String(r[Q('rfc_message_id')] || '').trim();
        if (rfc) knownRfc[rfc] = true;
      });
    }
    var ids = [], token = null;
    do {
      var res = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: token });
      (res.messages || []).forEach(function (m) { if (!knownId[m.id]) ids.push(m.id); });
      token = res.nextPageToken;
    } while (token);
    var me = '';
    try { me = Session.getActiveUser().getEmail(); } catch (e) { /* 取れなくても続ける */ }
    var total = Object.keys(knownId).length;
    if (!ids.length) return '見積もりのメール：新しいものはありません（' + total + '件を読み取り済み）' + (me ? '。読んだ Gmail：' + me : '');

    var rules = exclusionRules_();
    var began = Date.now(), rows = [], rest = 0, same = 0, notGroup = 0;
    for (var i = 0; i < ids.length; i++) {
      if (Date.now() - began > MAIL_TIME_BUDGET_MS) { rest = ids.length - i; break; }
      var msg = getMessageWithRetry_(ids[i]);
      if (!msg) { rest = ids.length - i; break; } // 1分あたりの上限。次の回に続ける
      var headers = (msg.payload && msg.payload.headers) || [];
      var rfcId = header_(headers, 'Message-ID').trim();
      if (rfcId && knownRfc[rfcId]) { same++; continue; } // ほかのアカウントで読んだもの
      if (!groupsOf_(headers, ctx).length) { notGroup++; continue; } // グループ宛てではない（個人宛て）
      var from = resolveSender(parseAddressList(header_(headers, 'From'))[0] || { email: '', name: '', domain: '' },
        header_(headers, 'X-Original-Sender'), header_(headers, 'Reply-To'), ctx);
      var rcpt = parseAddressList(header_(headers, 'To')).concat(parseAddressList(header_(headers, 'Cc')));
      var subject = cleanText(header_(headers, 'Subject'));
      var external = {};
      [from].concat(rcpt).forEach(function (a) {
        if (a.domain && senderKind(a.email, ctx) === SENDER_KIND.EXTERNAL) external[a.domain] = true;
      });
      var excluded = exclusionReason({ from: from.email, subject: subject }, rules);
      rows.push([
        msg.id, msg.threadId, Utilities.formatDate(new Date(Number(msg.internalDate)), tz, 'yyyy-MM-dd HH:mm'),
        from.email, from.name, senderKind(from.email, ctx), Object.keys(external).join('、'), subject,
        attachmentNames_(msg.payload), excluded ? '' : makeExcerpt(bodyOf_(msg.payload).text, 300),
        excluded, rfcId
      ]);
      if (rfcId) knownRfc[rfcId] = true;
    }
    appendDataRows_(SHEETS.QUOTE_MAILS, QUOTE_MAIL_HEADER, rows);
    var msgText = '見積もりのメール ' + rows.length + '件を新しく読み取り（' + start + ' から。計 ' + (total + rows.length) + '件' +
      (same ? '。ほかのアカウントで読み取り済み ' + same + '件' : '') + (notGroup ? '。グループ宛てではないので読まない ' + notGroup + '件' : '') + '）' +
      (me ? '。読んだ Gmail：' + me : '') + (rest ? '。残り ' + rest + '件は次の回に読む' : '');
    log_('見積もりのメールの読み取り', 'OK', rows.length, msgText);
    return msgText;
  });
}

/** 見積依頼・未提出と見積・検討中の会社をまとめ、データ_見積に書き出す。 */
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
      return { threadId: r[Q('thread_id')], date: normalizeDateTime(r[Q('date')]), fromName: r[Q('from_name')], fromEmail: r[Q('from_email')],
               fromKind: r[Q('from_kind')],
               externalDomains: r[Q('external_domains')], subject: r[Q('subject')], attachmentNames: r[Q('attachment_names')],
               snippet: r[Q('snippet')], excluded: r[Q('excluded')], rfc: r[Q('rfc_message_id')] };
    });
    var routeCompany = {};
    if (hasTab_(SHEETS.ROUTES)) {
      var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
      displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) { if (r[R('company')]) routeCompany[r[R('thread_id')]] = r[R('company')]; });
    }
    // 媒体名（設定_媒体の書き方とそろえた名前）。会社名の辞書に同じ名前の会社があっても、見積もりの会社にはしない
    var mediaKeys = {};
    if (hasTab_(SHEETS.MEDIA)) readTable_(SHEETS.MEDIA).forEach(function (r) { [r[0], r[1]].forEach(function (v) { var k = nameKey(v); if (k) mediaKeys[k] = true; }); });
    // 代理店（設定_代理店）。名前の前の方が同じなら代理店とみなす（「株式会社ベネッセ i-キャリア」→「ベネッセ」）
    var agencyKeys = Object.keys(getAgencyIndex()).filter(function (k) { return k.length >= 3; });
    var isAgency = function (name) {
      var k = nameKey(name);
      return k.length >= 3 && agencyKeys.some(function (a) { return a === k || a.indexOf(k) === 0 || k.indexOf(a) === 0; });
    };
    var memberNames = {};
    activeMembers_().forEach(function (m) { if (m.email) memberNames[m.email] = m.name; });
    var ignore = [].concat(rules['フリーメール'] || [], rules['CSへ（送信元）'] || [], rules['セールスへ（送信元）'] || [], rules['対応不要（送信元）'] || [])
      .map(function (a) { return String(a).indexOf('@') >= 0 ? String(a).split('@')[1] : a; });
    var threads = quoteThreadsFromMails(msgs, {
      words: rules['見積もりの言葉'] || [], requestWords: rules['見積もり依頼の言葉'] || [], sentWords: rules['見積もり提出の言葉'] || [],
      companies: companyDictionary_(), knownDomains: knownDomains_(), agencyByDomain: agencyByDomain_(),
      ignoreDomains: ignore, routeCompany: routeCompany, notCompanyWords: rules['会社名にしない言葉'] || [],
      memberNames: memberNames, mediaKeys: mediaKeys, isAgency: isAgency, refuseWords: rules['見送りの言葉'] || []
    });
    // ふだんのメール（データ_メール）で届いたお断り。見積もりの言葉がない返信でも拾うため
    var refusals = refusalsFromMails(rules['見送りの言葉'] || [], routeCompany);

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
    var holidays = String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
      .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
    var res = buildQuotes(threads, hasTab_(SHEETS.ZOHO_DEALS) ? readTable_(SHEETS.ZOHO_DEALS) : [], {
      today: today, expireDays: Number(settings['見積で失注とみなす日数'] || 90),
      quoteStages: list('Zohoで見積とみなすステージ'), lostStages: list('Zohoで失注とみなすステージ'),
      currentKeys: currentKeys, yomiKeys: yomiKeys, orderDates: orderDates, toYmd: toYmd,
      submitDays: Number(settings['見積の提出の目安（営業日）'] || 2), holidays: holidays,
      refusals: refusals, keepLostDays: Number(settings['失注を残す日数'] || 90),
      noticeWords: rules['見積の知らせの件名'] || [], noticeDays: Number(settings['見積の知らせだけで見送りとみなす日数'] || 0),
      activity: companyActivity_()
    });
    replaceDataTab_(SHEETS.QUOTES, QUOTE_HEADER, res.rows);
    var c = res.counts;
    var msg = '見積依頼・未提出 ' + c.requested + '社（うち既存のお客様 ' + c.currentRequested + '）、見積・検討中 ' + c.sent + '社、失注・見送り ' +
      (c.lost + c.refused + c.expired + c.noReply) +
      '社（Zoho で失注 ' + c.lost + '、お断りのメール ' + c.refused + '、反応なし ' + c.noReply + '、動きがなく失注扱い ' + c.expired + '）。' +
      'ほかの列に移ったもの：契約中 ' + c.current + '、トライアル中 ' + c.yomi + '、受注済み ' + c.ordered +
      (c.lostOld ? '。失注から日がたって消したもの ' + c.lostOld : '');
    log_('見積・検討中', 'OK', c.requested + c.sent, msg);
    return msg;
  });
}
