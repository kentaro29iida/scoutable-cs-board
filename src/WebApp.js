/**
 * 手順9：CSボードの画面（Webアプリ）。要件定義 §20・§24。
 *
 * - 公開範囲は map-on.co.jp の中だけ（appsscript.json の webapp.access = DOMAIN）。インターネットには公開しない。
 * - 画面を開いた人が設定_メンバーにいなければ、何も表示しない。
 * - Webアプリは cs-board@ の権限で動き、画面に出す項目だけを返す。シートそのものは見る人に共有しない。
 * - 操作（完了にする・元に戻すなど）は、設定_メンバーの立場で分ける（canOperate）。
 */

/** 画面を開いた人。設定_メンバーにいなければ allowed = false。 */
function currentViewer_() {
  var email = '';
  try { email = String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { /* 取れなければ見せない */ }
  var m = email ? activeMembers_().filter(function (x) { return x.email === email; })[0] : null;
  return { email: email, name: m ? m.name : '', role: m ? m.role : '', allowed: !!m };
}

function doGet() {
  var me = currentViewer_();
  if (!me.allowed) {
    return HtmlService.createHtmlOutput(
      '<meta charset="utf-8"><div style="font-family:sans-serif;padding:32px;color:#1B1C1E">' +
      '<h1 style="font-size:18px">CSボードを見る権限がありません</h1>' +
      '<p style="font-size:14px;color:#5B5E66">スカウト事業部のメンバーとして登録されたアカウントで開いてください。' +
      '登録が必要なときは管理者に連絡してください。</p></div>').setTitle('CSボード');
  }
  return HtmlService.createHtmlOutput(WEB_INDEX_HTML_)
    .setTitle('CSボード')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 画面に出すデータ（google.script.run から呼ぶ）。 */
function getBoardData() {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = getGeneralSettings();
  var tz = boardTimeZone_(settings);
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));

  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var todos = displayRows_(SHEETS.TODOS, TODO_HEADER.length).map(function (r) {
    return { threadId: r[T('thread_id')], route: r[T('route')], state: r[T('state')], owner: r[T('owner')],
             company: r[T('company')], subject: r[T('subject')], since: normalizeDateTime(r[T('since')]),
             followOn: r[T('follow_on')], reason: r[T('reason')], lastDate: normalizeDateTime(r[T('last_date')]),
             excerpt: r[T('excerpt')], manual: String(r[T('manual')]).toUpperCase() === 'TRUE' };
  });
  var board = buildBoardList(todos, today, rules);
  board.groups.forEach(function (g) {
    g.items.forEach(function (t) { t.canOperate = canOperate(me.role, t.route); });
  });
  board.waiting.forEach(function (t) { t.canOperate = canOperate(me.role, t.route); });

  // 要確認：振り分けで決められなかったスレッドと、決定報告と受注シートの食い違い・記入漏れの候補
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var since14 = Utilities.formatDate(new Date(now.getTime() - 14 * 86400000), tz, 'yyyy-MM-dd');
  var reviews = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length)
    .filter(function (r) { return r[R('route')] === ROUTE.CHECK && normalizeDateTime(r[R('last_date')]) >= since14; })
    .map(function (r) {
      return { kind: 'メールの振り分け', threadId: r[R('thread_id')], company: r[R('company')], title: r[R('subject')],
               detail: r[R('reason')], date: normalizeDateTime(r[R('last_date')]) };
    });
  var DM = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
  var since30 = Utilities.formatDate(new Date(now.getTime() - 30 * 86400000), tz, 'yyyy-MM-dd');
  displayRows_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length).forEach(function (r) {
    var result = r[DM('result')], posted = normalizeDateTime(r[DM('posted')]);
    if (posted < since30) return;
    if (!/^食い違い|^記入漏れの候補|^決定報告に報告がない/.test(result)) return;
    reviews.push({ kind: '決定報告と受注シート', company: r[DM('company')], title: result.replace(/（.*$/, ''),
                   detail: r[DM('notes')] || result, date: posted });
  });
  reviews.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

  // 最近自動で動いたもの（新しい順に20件）
  var L = function (k) { return headerIndex(AUTO_LOG_HEADER, k); };
  var autoLog = displayRows_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER.length).map(function (r) {
    return { no: r[L('no')], at: normalizeDateTime(r[L('at')]), company: r[L('company')], subject: r[L('subject')],
             before: r[L('before')], after: r[L('after')], reason: r[L('reason')], undone: r[L('undone')] };
  }).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)) || Number(b.no) - Number(a.no); }).slice(0, 20);

  var st = PropertiesService.getScriptProperties().getProperty('STATUS_mail');
  return {
    me: { name: me.name, role: me.role, email: me.email },
    today: today,
    board: board,
    reviews: reviews,
    autoLog: autoLog,
    canUndo: me.role === '管理者' || me.role === 'CS',
    // 担当を直すときの選択肢（名前と立場だけ）
    members: activeMembers_().filter(function (m) { return ['CS', 'セールス', '管理者'].indexOf(m.role) >= 0 && m.name; })
      .map(function (m) { return { name: m.name, role: m.role }; }),
    lastMail: st ? JSON.parse(st).at : '',
    generatedAt: Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss')
  };
}

/**
 * 画面から状態を変える（完了にする、など）。人の操作として入力_状態に残す。
 * 画面を開いたあとにだれかが先に変えていたら、上書きせずに知らせる。
 * @param {string} threadId
 * @param {string} state 新しい状態（TODO_STATE のどれか）
 * @param {string} expected 画面に出ていた状態
 */
function setTodoStateFromWeb(threadId, state, expected) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  // 画面からはどの状態にもできる（「元に戻す」で前の状態に戻すため）
  var allowed = Object.keys(TODO_STATE).map(function (k) { return TODO_STATE[k]; });
  if (allowed.indexOf(state) < 0) throw new Error('この状態にはできません：' + state);
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var row = displayRows_(SHEETS.TODOS, TODO_HEADER.length).filter(function (r) { return r[T('thread_id')] === threadId; })[0];
  if (!row) return { ok: false, message: 'このやることは見つかりませんでした。画面を読み直してください' };
  if (!canOperate(me.role, row[T('route')])) return { ok: false, message: 'このやることを変える権限がありません' };
  if (expected && row[T('state')] !== expected) {
    var who = latestManualStates_()[threadId];
    return { ok: false, message: (who && who.by ? who.by + ' さん' : 'ほかの人か自動の更新') + 'が先に「' + row[T('state')] + '」にしています' };
  }
  var tz = boardTimeZone_();
  var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  withLock_(function () {
    appendDataRows_(SHEETS.MANUAL_STATES, MANUAL_HEADER, [[at, threadId, state, me.name || me.email, '画面から']]);
  });
  buildTodoTab();
  return { ok: true, message: '「' + state + '」にしました', before: row[T('state')] };
}

/** 画面の「最近自動で動いたもの」から元に戻す。CS と管理者だけ。 */
function undoFromWeb(no) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (me.role !== '管理者' && me.role !== 'CS') return { ok: false, message: '元に戻す権限がありません' };
  var msg = undoAutoChange(no, me.name || me.email);
  buildTodoTab();
  return { ok: true, message: msg };
}

// ---- 1件の詳細と「直す」 ----

/** 元のメールを、開いた人の Gmail で探すリンク（Message-ID で探すので、受信箱が違っても同じメールが出る）。 */
function gmailLink_(rfcMessageId, email) {
  var id = String(rfcMessageId || '').replace(/^<|>$/g, '').trim();
  if (!id) return '';
  return 'https://mail.google.com/mail/' + (email ? '?authuser=' + encodeURIComponent(email) : '') +
    '#search/' + encodeURIComponent('rfc822msgid:' + id);
}

/**
 * 1件の詳細（画面の右に開く）。なぜこの行き先・会社・担当・状態なのかと、スレッドのメール。
 * @param {string} threadId
 */
function getTodoDetail(threadId) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var r = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).filter(function (x) { return x[R('thread_id')] === threadId; })[0];
  if (!r) return { ok: false, message: 'このスレッドは見つかりませんでした。画面を読み直してください' };
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var todo = displayRows_(SHEETS.TODOS, TODO_HEADER.length).filter(function (x) { return x[T('thread_id')] === threadId; })[0];

  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var mails = displayRows_(SHEETS.MAILS, MAIL_HEADER.length)
    .filter(function (x) { return x[M('thread_id')] === threadId && !x[M('excluded')]; })
    .map(function (x) {
      return { date: normalizeDateTime(x[M('date')]), fromName: x[M('from_name')], fromEmail: x[M('from_email')],
               fromKind: x[M('from_kind')], subject: x[M('subject')], excerpt: x[M('excerpt')],
               attachments: x[M('attachments')], rfcId: x[M('rfc_message_id')] };
    })
    .sort(function (a, b) { return b.date.localeCompare(a.date); });
  var withId = mails.filter(function (m) { return m.rfcId; })[0];

  // 会社を覚えさせられるドメイン：先方のドメインから、フリーメールと代理店を除いたもの
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var th = displayRows_(SHEETS.THREADS, THREAD_HEADER.length).filter(function (x) { return x[TH('thread_id')] === threadId; })[0];
  var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
  var agencyDomains = agencyByDomain_();
  var domains = String(th ? th[TH('external_domains')] : '').split(/[、,\s]+/).filter(function (d) {
    return d && !agencyDomains[d] && !addressIn_('x@' + d, rules['フリーメール'] || []);
  });
  var known = knownDomains_();

  var F = ROUTE_FIX_HEADER;
  var history = (hasTab_(SHEETS.ROUTE_FIXES) ? displayRows_(SHEETS.ROUTE_FIXES, F.length) : [])
    .filter(function (x) { return x[1] === threadId; })
    .map(function (x) { return { at: normalizeDateTime(x[0]), field: x[2], value: x[3], by: x[4] }; });
  displayRows_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length).forEach(function (x) {
    if (x[1] === threadId) history.push({ at: normalizeDateTime(x[0]), field: '状態', value: x[2], by: x[3] });
  });
  history.sort(function (a, b) { return b.at.localeCompare(a.at); });

  var route = r[R('route')];
  return {
    ok: true,
    threadId: threadId,
    subject: r[R('subject')],
    route: route, routeReason: r[R('reason')],
    company: r[R('company')], companyBy: r[R('company_by')], agency: r[R('agency')],
    owner: todo ? todo[T('owner')] : r[R('owner')],
    fixed: r[R('fixed')],
    state: todo ? todo[T('state')] : '', stateReason: todo ? todo[T('reason')] : '（やることにしていない行き先です）',
    followOn: todo ? todo[T('follow_on')] : '',
    domains: domains.map(function (d) { return { domain: d, company: known[d] || '' }; }),
    gmail: withId ? gmailLink_(withId.rfcId, me.email) : '',
    mails: mails.map(function (m) { delete m.rfcId; return m; }),
    history: history.slice(0, 20),
    canOperate: !!todo && canOperate(me.role, route),
    canFix: canFixRoute(me.role, route)
  };
}

/** 会社を直すときの候補（データ_契約・データ_ヨミ・データ_受注の会社名）。 */
function getCompanyNames() {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var seen = {}, out = [];
  [].concat(columnValues_(SHEETS.CONTRACTS, CONTRACT_HEADER, 'company'), columnValues_(SHEETS.YOMI, YOMI_HEADER, 'company'),
    columnValues_(SHEETS.ORDERS, ORDER_HEADER, 'company')).forEach(function (n) {
    n = String(n).trim();
    if (n && !seen[n]) { seen[n] = true; out.push(n); }
  });
  return out.sort();
}

/**
 * 画面の「直す」から、行き先・会社・担当を直す。入力_振り分けの修正に人の操作として残す。
 * 会社を直すときに learnDomain を渡すと、そのドメインからのメールを以後もその会社にする（入力_ドメインの会社）。
 * @param {string} threadId
 * @param {{route?:string, company?:string, owner?:string, learnDomain?:string}} changes 変えるものだけ
 */
function fixRouteFromWeb(threadId, changes) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  changes = changes || {};
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var sh = board_().getSheetByName(SHEETS.ROUTES);
  var rows = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length);
  var idx = -1;
  for (var i = 0; i < rows.length; i++) if (rows[i][R('thread_id')] === threadId) { idx = i; break; }
  if (idx < 0) return { ok: false, message: 'このスレッドは見つかりませんでした。画面を読み直してください' };
  var cur = rows[idx];
  if (!canFixRoute(me.role, cur[R('route')])) return { ok: false, message: 'この行を直す権限がありません' };

  var routes = Object.keys(ROUTE).map(function (k) { return ROUTE[k]; });
  var owners = activeMembers_().map(function (m) { return m.name; });
  var add = [], who = me.name || me.email;
  var tz = boardTimeZone_();
  var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
  var trim = function (v) { return String(v == null ? '' : v).trim(); };
  if (changes.route != null && trim(changes.route) !== cur[R('route')]) {
    if (routes.indexOf(trim(changes.route)) < 0) throw new Error('この行き先にはできません：' + changes.route);
    if (me.role === 'セールス' && trim(changes.route) !== ROUTE.SALES && trim(changes.route) !== ROUTE.CS && trim(changes.route) !== ROUTE.CHECK) {
      return { ok: false, message: 'セールスの方は、CS・セールス・要確認のどれかにだけ直せます' };
    }
    add.push([at, threadId, ROUTE_FIX_FIELD.ROUTE, trim(changes.route), who, '画面から']);
  }
  if (changes.company != null && trim(changes.company) && trim(changes.company) !== cur[R('company')]) {
    if (trim(changes.company).length > 100) throw new Error('会社名が長すぎます');
    add.push([at, threadId, ROUTE_FIX_FIELD.COMPANY, trim(changes.company), who, '画面から']);
  }
  if (changes.owner != null && trim(changes.owner) && trim(changes.owner) !== cur[R('owner')]) {
    if (owners.indexOf(trim(changes.owner)) < 0) throw new Error('設定_メンバーにいない人です：' + changes.owner);
    add.push([at, threadId, ROUTE_FIX_FIELD.OWNER, trim(changes.owner), who, '画面から']);
  }
  var learn = trim(changes.learnDomain).toLowerCase();
  if (learn) {
    if (!(trim(changes.company) || cur[R('company')])) return { ok: false, message: '覚えさせる会社名を入れてください' };
    var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
    var th = displayRows_(SHEETS.THREADS, THREAD_HEADER.length).filter(function (x) { return x[TH('thread_id')] === threadId; })[0];
    var doms = String(th ? th[TH('external_domains')] : '').split(/[、,\s]+/);
    if (doms.indexOf(learn) < 0) throw new Error('このスレッドのドメインではありません：' + learn);
  }
  if (!add.length && !learn) return { ok: false, message: '変わったところがありません' };

  withLock_(function () {
    if (add.length) appendDataRows_(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER, add);
    if (learn) {
      appendDataRows_(SHEETS.DOMAIN_COMPANIES, DOMAIN_COMPANY_HEADER,
        [[at, learn, trim(changes.company) || cur[R('company')], who, threadId]]);
    }
  });
  if (learn) {
    // 同じドメインのほかのスレッドも変わるので、振り分けを作り直す
    buildRouteTab();
  } else {
    // この1行だけに直しを当てる（自動の理由はそのまま）
    withLock_(function () {
      var x = {
        threadId: cur[R('thread_id')], lastDate: cur[R('last_date')], subject: cur[R('subject')], route: cur[R('route')],
        reason: cur[R('reason')], company: cur[R('company')], companyBy: cur[R('company_by')], agency: cur[R('agency')],
        owner: cur[R('owner')], lastKind: cur[R('last_kind')], externalWrote: cur[R('external_wrote')],
        excerpt: cur[R('excerpt')], groups: cur[R('groups')]
      };
      var fixed = applyRouteFix(x, routeFixes_()[threadId]);
      sh.getRange(idx + 2, 1, 1, ROUTE_HEADER.length).setNumberFormat('@').setValues(safeRows_([routeRow_(fixed)]));
    });
  }
  buildTodoTab();
  var parts = add.map(function (a) { return a[2] + 'を「' + a[3] + '」'; });
  if (learn) parts.push(learn + ' からのメールを「' + (trim(changes.company) || cur[R('company')]) + '」として覚える');
  return { ok: true, message: parts.join('、') + 'にしました' };
}
