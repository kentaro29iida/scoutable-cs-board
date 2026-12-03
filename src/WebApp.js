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
  var m = email ? webMembers_().filter(function (x) { return x.email === email; })[0] : null;
  var role = m ? m.role : '';
  // 担当の終了日を過ぎた人（現場を離れた人）は、見られるが操作はできない
  if (m && m.until) {
    var today = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd');
    if (today > m.until) role = '見るだけ';
  }
  return { email: email, name: m ? m.name : '', role: role, allowed: !!m };
}

/** 設定_メンバー（5分だけ覚えておく。メンバーを変えたら、画面に効くまで最大5分）。 */
function webMembers_() {
  return webCache_('members', 300, activeMembers_);
}

/** 設定_全般（5分だけ覚えておく）。タイムゾーンもここで決まる。 */
function webSettings_() {
  var settings = webCache_('settings', 300, function () {
    var raw = getGeneralSettings(), out = {};
    // 日付の設定は文字にしてから覚える（覚えるときに日付型のままだと形が変わるため）
    Object.keys(raw).forEach(function (k) {
      var v = raw[k];
      out[k] = (v instanceof Date) ? Utilities.formatDate(v, boardTimeZone_(raw), 'yyyy-MM-dd') : v;
    });
    return out;
  });
  BOARD_TZ_ = String(settings['タイムゾーン'] || '').trim() || BOARD_TZ_;
  return settings;
}

/** 設定_振り分けの言葉（5分だけ覚えておく）。 */
function webRouteRules_() {
  return routeRulesFrom(webCache_('routeRules', 300, function () { return readTable_(SHEETS.ROUTE_RULES); }));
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
  return HtmlService.createHtmlOutput(pageWithFirstData_(WEB_INDEX_HTML_))
    .setTitle('CSボード')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * 最初に出す対応一覧のデータを、ページの中に入れて返す（開いた直後に画面がデータを取りに行く1往復を省く）。
 * 作れなかったときは、そのままのページを返す（画面が今までどおり読みに行く）。
 * 「<」は \u003c に直す（データの中の文字で script の終わりとみなされないように）。
 */
function pageWithFirstData_(html) {
  try {
    var json = JSON.stringify(getBoardData(''))
      .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    var tag = '<script>window.BOOT_DATA = ' + json + ';<\/script>';
    // 置き換える文字に「$」があっても、そのまま入るように関数で渡す
    return String(html).replace('<!--BOOT_DATA-->', function () { return tag; });
  } catch (e) {
    return html;
  }
}

/**
 * 画面に出すデータ（google.script.run から1分ごとに呼ぶ）。
 * 画面が持っている印（clientVersion）がいまの印と同じなら、データは読まずに最終読み込みの時刻だけ返す。
 * 印が変わっていれば作り直し、全員で使い回す（印が変われば作り直す）。作り直しも、変わったタブの部分だけを読む（boardPayload_）。
 * @param {string=} clientVersion 前回受け取った version
 */
function getBoardData(clientVersion) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  // スクリプトのプロパティ（更新の印・自動実行の状態）は1回だけ読んで使い回す
  var props = PropertiesService.getScriptProperties().getProperties();
  var version = (props[BOARD_VERSION_KEY_] || '0') + '|' + today;
  var head = { version: version, today: today, freshness: dataFreshness_(settings, now, tz, props),
               generatedAt: Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss') };
  if (clientVersion && clientVersion === version) return Object.assign({ same: true }, head);

  var payload = webCache_('board|' + version, 21600, function () { return boardPayload_(settings, tz, now, today, props); });
  // 立場で変わるのは、押せるかどうかだけ（データは全員で同じものを使い回す。押したときの確かめはサーバーでする）
  return Object.assign(payload, head, {
    same: false, me: { name: me.name, role: me.role, email: me.email },
    canUndo: me.role === '管理者' || me.role === 'CS', canResolve: canResolveReview_(me.role),
    canContacts: canSeeContacts(me.role, settings),
    // やることを手で足せるか（足せる立場で、設定に経路があるとき）と、選べる経路
    canAdd: canAddTodo(me.role) && handChannels(settings).length > 0, addChannels: handChannels(settings)
  });
}

/**
 * 接点の画面（CS ごとの件数）を見られる立場か。設定_全般「接点の画面を見られる立場」に書いた立場だけ（「管理者、CS」のように書く）。
 * 設定が空なら、だれにも出さない。
 */
function canSeeContacts(role, settings) {
  var roles = String((settings || {})['接点の画面を見られる立場'] || '').split(/[、,]/)
    .map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  return !!role && roles.indexOf(role) >= 0;
}

/**
 * 接点の画面のデータ（google.script.run から呼ぶ）。データ_接点を読むだけ。印が同じならデータは読まない。
 * 見られる立場でなければ返さない。
 * @param {string=} clientVersion
 */
function getContactData(clientVersion) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  if (!canSeeContacts(me.role, settings)) throw new Error('接点の画面を見る権限がありません');
  var tz = boardTimeZone_(settings);
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var weeksShown = Number(settings['接点の画面に出す週の数'] || 8);
  var version = tabsVersion(PropertiesService.getScriptProperties().getProperties(), [SHEETS.CONTACTS]) + '|' + today + '|' + weeksShown;
  if (clientVersion && clientVersion === version) return { same: true, version: version };
  var payload = webCache_('contacts|' + version, 21600, function () {
    var order = webMembers_().filter(function (m) { return m.role === 'CS'; }).map(function (m) { return m.name; });
    return contactView(contactRows_(), order, weeksShown, today);
  });
  // メールを数え始めた週（取り込み開始日のあとの最初の月曜）。画面の注記に使う
  var mailStart = normalizeDateCell(settings['メールの取り込み開始日'], tz);
  return Object.assign(payload, { same: false, version: version, today: today,
    mailStart: mailStart, firstWeek: mailStart ? mondayOnOrAfter(mailStart) : '' });
}

/** 設定_全般の休業日（'yyyy-MM-dd' の並び）。 */
function boardHolidays_(settings, tz) {
  return String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
    .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; });
}

/** データ_やることを、画面に出す形で読む。 */
function readTodosForBoard_() {
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  // 画面で行き先を対応不要・申込受付に直した行は、次に作り直すまでタブに残るので、ここで除く
  return displayRows_(SHEETS.TODOS, TODO_HEADER.length).filter(function (r) {
    return r[T('route')] !== ROUTE.NONE && r[T('route')] !== ROUTE.APPLY;
  }).map(function (r) {
    return { threadId: r[T('thread_id')], route: r[T('route')], state: r[T('state')], owner: r[T('owner')],
             company: r[T('company')], subject: r[T('subject')], since: normalizeDateTime(r[T('since')]),
             followOn: r[T('follow_on')], reason: r[T('reason')], lastDate: normalizeDateTime(r[T('last_date')]),
             excerpt: String(r[T('excerpt')]).slice(0, 120), manual: String(r[T('manual')]).toUpperCase() === 'TRUE',
             due: r[T('due')] || '' };
  });
}

/** やることに、データ_やることを作り直したあとに画面で押した状態を重ねたもの（押した結果をすぐ出すため）。 */
function boardTodos_(settings, tz, today, props) {
  var part = boardPart_(props);
  return applyManualStates(
    part('todos', [SHEETS.TODOS], readTodosForBoard_),
    part('manual', [SHEETS.MANUAL_STATES], function () { return hasTab_(SHEETS.MANUAL_STATES) ? latestManualStates_() : {}; }),
    { followDays: Number(settings['追いかけまでの営業日数'] || 2), holidays: boardHolidays_(settings, tz), today: today });
}

/**
 * 画面のデータの部分ごとの覚え先。部分が使うタブの印が変わったときだけ、その部分を読み直す。
 * （「完了」を押したあとは、入力_状態だけを読み直せば済む）
 */
function boardPart_(props) {
  return function (name, sheets, fn, extra) {
    return webCache_('bp|' + name + '|' + tabsVersion(props, sheets) + (extra ? '|' + extra : ''), 21600, fn);
  };
}

/** 画面のデータの本体（立場によらず同じなので、全員で使い回す）。 */
function boardPayload_(settings, tz, now, today, props) {
  props = props || PropertiesService.getScriptProperties().getProperties();
  var part = boardPart_(props);
  var rules = webRouteRules_();
  var todos = boardTodos_(settings, tz, today, props);
  var board = buildBoardList(todos, today, rules);

  // 要確認：もとになるタブ（振り分け・照合・受注シートへの反映）と、人の対応（入力_要確認の対応）を分けて覚える
  var since14 = Utilities.formatDate(new Date(now.getTime() - 14 * 86400000), tz, 'yyyy-MM-dd');
  var since30 = Utilities.formatDate(new Date(now.getTime() - 30 * 86400000), tz, 'yyyy-MM-dd');
  // 契約や請求に響かない種類は帯に出さない（設定_全般「要確認に出さない種類」。件数だけ出す）
  var skipTypes = String(settings['要確認に出さない種類'] || '').split(/[、,]/)
    .map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  var src = part('reviews', [SHEETS.ROUTES, SHEETS.DECISION_MATCH, SHEETS.ORDERS_CHECK],
    function () { return reviewSources_(since14, since30, skipTypes); }, today + '|' + skipTypes.join('、'));
  var done = part('reviewDone', [SHEETS.REVIEW_DONE], function () {
    var rows = hasTab_(SHEETS.REVIEW_DONE) ? displayRows_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length) : [];
    return { resolved: resolvedReviewKeys(rows), assignees: reviewAssignees(rows) };
  });
  var picked = pickReviews(src, done.resolved);

  // 種別ごとに並べ、CS の担当を振る（担当の終了日を過ぎた人は除く）
  var csNames = availableCs_(today);
  var companyOwner = {}, coAt = {};
  todos.forEach(function (t) {
    var k = nameKey(t.company);
    if (k && t.route === ROUTE.CS && t.owner && (!coAt[k] || t.lastDate >= coAt[k])) { companyOwner[k] = t.owner; coAt[k] = t.lastDate; }
  });
  var reviews = assignReviewers(sortReviews(picked.reviews), csNames, companyOwner, done.assignees);

  // 最近自動で動いたもの（新しい記録300行から、1スレッド1件にまとめて新しい順に20件）
  var autoLog = part('autoLog', [SHEETS.AUTO_LOG], function () {
    var L = function (k) { return headerIndex(AUTO_LOG_HEADER, k); };
    return groupAutoLog(tailRows_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER.length, 300).map(function (r) {
      return { no: r[L('no')], at: normalizeDateTime(r[L('at')]), threadId: r[L('thread_id')], company: r[L('company')],
               subject: r[L('subject')], before: r[L('before')], after: r[L('after')], reason: r[L('reason')], undone: r[L('undone')] };
    }), 20);
  });

  // 自動更新の会社には「自更」の印（解約の申し出は1か月前まで、などを見落とさないため）
  var autoKeys = part('autoKeys', [SHEETS.CONTRACTS], autoRenewKeys_);
  var markAuto = function (x) { if (x.company && autoKeys[nameKey(x.company)]) x.auto = true; };
  board.groups.forEach(function (g) { g.items.forEach(markAuto); });
  board.waiting.forEach(markAuto);
  reviews.forEach(markAuto);

  return {
    board: board,
    reviews: reviews,
    autoLog: autoLog,
    reviewsHidden: picked.hidden,
    // 設定で帯に出さないことにした種類と、その件数
    reviewsQuiet: src.quiet || {},
    // 受注シートの URL（行の番号は画面で付ける。行ごとに調べると遅いので1回だけ）
    ordersUrl: ordersSheetLink_(settings, ''),
    // 担当を直すときの選択肢（名前と立場だけ）
    members: webMembers_().filter(function (m) {
      return ['CS', 'セールス', '管理者'].indexOf(m.role) >= 0 && m.name && (!m.until || today <= m.until);
    })
      .map(function (m) { return { name: m.name, role: m.role }; })
  };
}

/**
 * 要確認のもと（人の対応を当てる前）：振り分けで決められなかったスレッド（直近14日）、決定報告と受注シートのずれ（直近30日）、
 * 受注シートへの反映漏れ。
 * @param {string} since14
 * @param {string} since30
 * @param {string[]=} skipTypes 帯に出さない種類（「決定報告に報告がない」など）。件数だけ quiet に入れる
 * @return {{mail:Array<Object>, decisions:Array<Object>, orders:Array<Object>, quiet:Object<string,number>}}
 */
function reviewSources_(since14, since30, skipTypes) {
  var quiet = {};
  var skip = function (type) {
    if ((skipTypes || []).indexOf(type) < 0) return false;
    quiet[type] = (quiet[type] || 0) + 1;
    return true;
  };
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var mail = rowsWhere_(SHEETS.ROUTES, ROUTE_HEADER.length, R('route'), ROUTE.CHECK)
    .map(function (x) { return x.values; })
    .filter(function (r) { return normalizeDateTime(r[R('last_date')]) >= since14; })
    .map(function (r) {
      return { kind: 'メールの振り分け', key: 'thread:' + r[R('thread_id')], threadId: r[R('thread_id')], company: r[R('company')],
               title: r[R('subject')], detail: r[R('reason')], date: normalizeDateTime(r[R('last_date')]),
               todo: reviewTodo('メールの振り分け', ''), need: reviewNeed('メールの振り分け', ''), owner: r[R('owner')] };
    });
  var decisions = [];
  if (hasTab_(SHEETS.DECISION_MATCH)) {
    var DM = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
    displayRows_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length).forEach(function (r) {
      var result = r[DM('result')], posted = normalizeDateTime(r[DM('posted')]);
      if (posted < since30) return;
      if (!/^食い違い|^記入漏れの候補|^決定報告に報告がない|^1件の報告に受注シートが複数行/.test(result)) return;
      if (skip(result.replace(/（.*$/, ''))) return;
      var x = decisionMatchRow_(r);
      x.kind = '決定報告と受注シート';
      x.title = result.replace(/（.*$/, '');
      x.detail = r[DM('notes')] || result.replace(/^[^（]*（?|）$/g, '');
      x.date = posted;
      x.todo = reviewTodo(x.kind, result);
      x.need = reviewNeed(x.kind, result);
      decisions.push(x);
    });
  }
  var orders = [];
  if (hasTab_(SHEETS.ORDERS_CHECK)) {
    var OC = function (k) { return headerIndex(ORDERS_CHECK_HEADER, k); };
    displayRows_(SHEETS.ORDERS_CHECK, ORDERS_CHECK_HEADER.length).forEach(function (r) {
      var orderRow = r[OC('order_row')];
      if (skip(r[OC('type')])) return;
      orders.push({ kind: '受注シートへの反映', key: r[OC('key')], threadId: r[OC('thread_id')], company: r[OC('company')],
                    title: r[OC('type')], detail: r[OC('detail')], date: r[OC('date')], orderRow: orderRow,
                    // メールもチャットもないもの（請求シートとのずれ）は、押すと受注シートのその行を開く
                    link: !r[OC('thread_id')] && orderRow ? 'row' : '',
                    todo: reviewTodo('受注シートへの反映', r[OC('type')], r[OC('detail')]),
                    need: reviewNeed('受注シートへの反映', r[OC('type')]) });
    });
  }
  return { mail: mail, decisions: decisions, orders: orders, quiet: quiet };
}

/** 契約の型が自動更新の会社（照合キー → true）。 */
function autoRenewKeys_() {
  var out = {};
  if (!hasTab_(SHEETS.CONTRACTS)) return out;
  var K = function (k) { return headerIndex(CONTRACT_HEADER, k); };
  readTable_(SHEETS.CONTRACTS).forEach(function (r) {
    if (r[K('contract_type')] === CONTRACT_TYPE.AUTO && r[K('stage')] !== CONTRACT_STAGE.CHECK) out[String(r[K('company_key')])] = true;
  });
  return out;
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
  var hit = rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0];
  if (!hit) return { ok: false, message: 'このやることは見つかりませんでした。画面を読み直してください' };
  var row = hit.values;
  if (!canOperate(me.role, row[T('route')])) return { ok: false, message: 'このやることを変える権限がありません' };
  // いまの状態：データ_やることに、作り直したあとに押された分を重ねたもの（画面に出ているのと同じ）
  var eff = todoStateNow_(threadId, row);
  var cur = eff.state;
  if (expected && cur !== expected) {
    return { ok: false, message: (eff.by ? eff.by + ' さん' : 'ほかの人か自動の更新') + 'が先に「' + cur + '」にしています' };
  }
  // 入力_状態に1行足すだけ（やることのタブは作り直さない。画面には重ねて出し、次の自動の更新でタブにも入る）
  var at = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd HH:mm');
  appendOneRow(SHEETS.MANUAL_STATES, MANUAL_HEADER, [at, threadId, state, me.name || me.email, '画面から']);
  return { ok: true, message: '「' + state + '」にしました', before: cur };
}

/**
 * やること1件のいまの状態（データ_やることの行に、そのあと画面で押した分を重ねる）。
 * @param {string} threadId
 * @param {Array<string>} row データ_やることの行（見えている文字）
 * @return {{state:string, reason:string, followOn:string, by:string}} by：重ねた人の操作をした人（なければ ''）
 */
function todoStateNow_(threadId, row) {
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var mine = latestManualFor_(threadId);
  var manual = {};
  if (mine) manual[threadId] = mine;
  var t = applyManualStates([{
    threadId: threadId, state: row[T('state')], owner: row[T('owner')], since: normalizeDateTime(row[T('since')]),
    followOn: row[T('follow_on')], reason: row[T('reason')], lastDate: normalizeDateTime(row[T('last_date')])
  }], manual, { followDays: Number(settings['追いかけまでの営業日数'] || 2), holidays: boardHolidays_(settings, tz),
                today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') })[0];
  return { state: t.state, reason: t.reason, followOn: t.followOn || '', by: t.manual && mine ? mine.by : '' };
}

/** 入力_状態から、そのスレッドのいちばん新しい人の操作（なければ null）。そのスレッドの行だけを読む。 */
function latestManualFor_(threadId) {
  var out = null;
  rowsWhere_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length, 1, threadId).forEach(function (h) {
    var x = h.values, at = normalizeDateTime(x[0]);
    if (!out || at >= out.at) out = { at: at, state: x[2], by: x[3] };
  });
  return out;
}

/** 画面の「最近自動で動いたもの」から元に戻す。CS と管理者だけ。 */
function undoFromWeb(no) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (me.role !== '管理者' && me.role !== 'CS') return { ok: false, message: '元に戻す権限がありません' };
  // やることのタブは作り直さない（戻した状態は、画面に重ねて出す）
  return { ok: true, message: undoAutoChange(no, me.name || me.email) };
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
  if (String(threadId).indexOf(CHAT_TODO_PREFIX) === 0) return chatTodoDetail_(threadId, me);
  if (String(threadId).indexOf(HAND_TODO_PREFIX) === 0) return handTodoDetail_(threadId, me);
  var props = PropertiesService.getScriptProperties().getProperties();
  // 見る人によらない中身（振り分け・メール・直しの記録）は、もとのタブが変わるまで覚えておく。
  // 定期実行のあとに、画面に出ているスレッドの分は先に作っておく（warmDetails_）ので、ふだんはシートを読まずに返せる
  var key = 'dt|' + detailGeneration_(props) + '|' + threadId;
  var core = cacheGetJson_(key);
  if (!core) {
    core = detailCore_(threadId, singleDetailSource_());
    if (!core) return { ok: false, message: 'このスレッドは見つかりませんでした。画面を読み直してください' };
    cachePutJson_(key, core, 21600);
  }
  return finishDetail_(core, me, props);
}

/** 詳細の中身の更新の印（振り分け・やること・メール・スレッド・直しの記録・覚えたドメインのどれかが変われば変わる）。 */
function detailGeneration_(props) {
  return tabsVersion(props, [SHEETS.ROUTES, SHEETS.TODOS, SHEETS.MAILS, SHEETS.THREADS, SHEETS.ROUTE_FIXES, SHEETS.DOMAIN_COMPANIES]);
}

/** 1件ずつ読むときの読み先（そのスレッドの行だけを探して読む）。 */
function singleDetailSource_() {
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var one = function (sheet, width, col, id) { return hasTab_(sheet) ? (rowsWhere_(sheet, width, col, id)[0] || {}).values || null : null; };
  return {
    route: function (id) { return one(SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), id); },
    archivedRoute: function (id) { return one(ARCHIVE_SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), id); },
    todo: function (id) { return one(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), id); },
    mails: function (id, archived) {
      var sheet = archived ? ARCHIVE_SHEETS.MAILS : SHEETS.MAILS;
      return hasTab_(sheet) ? rowsWhere_(sheet, MAIL_HEADER.length, M('thread_id'), id).map(function (x) { return x.values; }) : [];
    },
    thread: function (id, archived) { return one(archived ? ARCHIVE_SHEETS.THREADS : SHEETS.THREADS, THREAD_HEADER.length, TH('thread_id'), id); },
    fixes: function (id) { return hasTab_(SHEETS.ROUTE_FIXES) ? rowsWhere_(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER.length, 1, id).map(function (x) { return x.values; }) : []; },
    rules: webRouteRules_(),
    agencyDomains: webCache_('agencyByDomain', 300, agencyByDomain_),
    known: webCache_('knownDomains|' + tabsVersion(PropertiesService.getScriptProperties().getProperties(), [SHEETS.DOMAIN_COMPANIES]),
      21600, knownDomains_)
  };
}

/**
 * 見る人によらない詳細の中身（覚えておく分）。スレッドが見つからなければ null。
 * @param {string} threadId
 * @param {Object} src 読み先（singleDetailSource_ か、まとめて読んだもの）
 */
function detailCore_(threadId, src) {
  var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
  var r = src.route(threadId);
  // 古くなって保管のタブへ移したスレッドは、保管のタブから読む（見るだけ。直すのは、続きのメールが来て戻ってから）
  var archived = false;
  if (!r && src.archivedRoute) { r = src.archivedRoute(threadId); archived = !!r; }
  if (!r) return null;
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var t = src.todo(threadId);
  var M = function (k) { return headerIndex(MAIL_HEADER, k); };
  var mails = src.mails(threadId, archived)
    .filter(function (x) { return !x[M('excluded')]; })
    .map(function (x) {
      return { date: normalizeDateTime(x[M('date')]), fromName: x[M('from_name')], fromEmail: x[M('from_email')],
               fromKind: x[M('from_kind')], subject: x[M('subject')], excerpt: x[M('excerpt')],
               attachments: x[M('attachments')], rfcId: x[M('rfc_message_id')] };
    })
    .sort(function (a, b) { return b.date.localeCompare(a.date); });
  // 会社を覚えさせられるドメイン：先方のドメインから、フリーメールと代理店を除いたもの
  var TH = function (k) { return headerIndex(THREAD_HEADER, k); };
  var th = src.thread(threadId, archived);
  var domains = String(th ? th[TH('external_domains')] : '').split(/[、,\s]+/).filter(function (d) {
    return d && !src.agencyDomains[d] && !addressIn_('x@' + d, src.rules['フリーメール'] || []);
  });
  return {
    threadId: threadId, archived: archived,
    subject: r[R('subject')], route: r[R('route')], routeReason: r[R('reason')],
    company: r[R('company')], companyBy: r[R('company_by')], agency: r[R('agency')],
    owner: t ? t[T('owner')] : r[R('owner')], fixed: r[R('fixed')], ownerBy: r[R('owner_by')],
    todo: t ? { threadId: threadId, state: t[T('state')], owner: t[T('owner')], since: normalizeDateTime(t[T('since')]),
                followOn: t[T('follow_on')], reason: t[T('reason')], lastDate: normalizeDateTime(t[T('last_date')]) } : null,
    domains: domains.map(function (d) { return { domain: d, company: src.known[d] || '' }; }),
    mails: mails,
    fixHistory: src.fixes(threadId).map(function (x) { return { at: normalizeDateTime(x[0]), field: x[2], value: x[3], by: x[4] }; })
  };
}

/** 入力_状態を、スレッドごとの新しい順の記録（20件まで）にする。 */
function manualHistory_() {
  var out = {};
  if (!hasTab_(SHEETS.MANUAL_STATES)) return out;
  displayRows_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length).forEach(function (x) {
    (out[x[1]] = out[x[1]] || []).push({ at: normalizeDateTime(x[0]), state: x[2], by: x[3] });
  });
  Object.keys(out).forEach(function (k) { out[k] = out[k].sort(function (a, b) { return b.at.localeCompare(a.at); }).slice(0, 20); });
  return out;
}

/** 詳細の中身に、見る人ごとのもの（押せるか・Gmail のリンク）と、画面で押した状態を足して返す。 */
function finishDetail_(core, me, props) {
  var part = boardPart_(props);
  var id = core.threadId;
  var manual = part('manual', [SHEETS.MANUAL_STATES], function () { return hasTab_(SHEETS.MANUAL_STATES) ? latestManualStates_() : {}; });
  var hist = part('manualHist', [SHEETS.MANUAL_STATES], manualHistory_)[id] || [];
  var eff = null;
  if (core.todo) {
    var settings = webSettings_();
    var tz = boardTimeZone_(settings);
    var m = {};
    if (manual[id]) m[id] = manual[id];
    eff = applyManualStates([core.todo], m, { followDays: Number(settings['追いかけまでの営業日数'] || 2),
      holidays: boardHolidays_(settings, tz), today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') })[0];
  }
  var history = core.fixHistory.concat(hist.map(function (h) { return { at: h.at, field: '状態', value: h.state, by: h.by }; }))
    .sort(function (a, b) { return b.at.localeCompare(a.at); });
  var withId = core.mails.filter(function (x) { return x.rfcId; })[0];
  return {
    ok: true,
    threadId: id,
    subject: core.subject,
    route: core.route, routeReason: core.routeReason + (core.archived ? '（古いスレッドなので保管のタブから表示しています）' : ''),
    company: core.company, companyBy: core.companyBy, agency: core.agency,
    owner: core.owner, fixed: core.fixed, ownerBy: core.ownerBy,
    state: eff ? eff.state : '', stateReason: eff ? eff.reason : '（やることにしていない行き先です）',
    followOn: eff ? eff.followOn || '' : '',
    domains: core.domains,
    gmail: withId ? gmailLink_(withId.rfcId, me.email) : '',
    mails: core.mails.map(function (x) { var o = Object.assign({}, x); delete o.rfcId; return o; }),
    history: history.slice(0, 20),
    canOperate: !!core.todo && canOperate(me.role, core.route),
    canFix: !core.archived && canFixRoute(me.role, core.route)
  };
}

/**
 * 画面に出ているスレッド（一覧・帯・要確認・自動の記録）の詳細の中身を、先に作って覚えておく（定期実行のあと）。
 * タブはまとめて1回だけ読む（同じ実行で振り分け・やることを作り直していれば、その読んだ中身を使い回す）。
 * 中身の印が前回と同じなら何もしない。
 */
function warmDetails_(payload, props) {
  var gen = detailGeneration_(props);
  var sp = PropertiesService.getScriptProperties();
  if (sp.getProperty('DETAIL_WARM') === gen) return;
  var want = {};
  // チャットの依頼と手で足したものは、開いたときに読む（メールのスレッドではないので、ここでは作らない）
  var add = function (id) {
    if (id && String(id).indexOf(CHAT_TODO_PREFIX) !== 0 && String(id).indexOf(HAND_TODO_PREFIX) !== 0) want[id] = true;
  };
  (payload.board.groups || []).forEach(function (g) { g.items.forEach(function (t) { add(t.threadId); }); });
  (payload.board.waiting || []).forEach(function (t) { add(t.threadId); });
  (payload.reviews || []).forEach(function (x) { add(x.threadId); });
  (payload.autoLog || []).forEach(function (x) { add(x.threadId); });
  var ids = Object.keys(want);
  if (!ids.length) { sp.setProperty('DETAIL_WARM', gen); return; }

  var byId = function (sheet, width, col) {
    var out = {};
    if (hasTab_(sheet)) displayRows_(sheet, width).forEach(function (r) { if (want[r[col]]) out[r[col]] = r; });
    return out;
  };
  var groupBy = function (sheet, width, col) {
    var out = {};
    if (hasTab_(sheet)) displayRows_(sheet, width).forEach(function (r) { if (want[r[col]]) (out[r[col]] = out[r[col]] || []).push(r); });
    return out;
  };
  var routes = byId(SHEETS.ROUTES, ROUTE_HEADER.length, headerIndex(ROUTE_HEADER, 'thread_id'));
  var todos = byId(SHEETS.TODOS, TODO_HEADER.length, headerIndex(TODO_HEADER, 'thread_id'));
  var threads = byId(SHEETS.THREADS, THREAD_HEADER.length, headerIndex(THREAD_HEADER, 'thread_id'));
  var mails = groupBy(SHEETS.MAILS, MAIL_HEADER.length, headerIndex(MAIL_HEADER, 'thread_id'));
  var fixes = groupBy(SHEETS.ROUTE_FIXES, ROUTE_FIX_HEADER.length, 1);
  var src = {
    route: function (id) { return routes[id] || null; },
    archivedRoute: null,
    todo: function (id) { return todos[id] || null; },
    mails: function (id) { return mails[id] || []; },
    thread: function (id) { return threads[id] || null; },
    fixes: function (id) { return fixes[id] || []; },
    rules: routeRulesFrom(readTable_(SHEETS.ROUTE_RULES)),
    agencyDomains: agencyByDomain_(),
    known: knownDomains_()
  };
  var batch = {};
  ids.forEach(function (id) {
    var core = detailCore_(id, src);
    if (!core) return;
    var json = JSON.stringify(core);
    var k = 'dt|' + gen + '|' + id;
    if (json.length <= CACHE_CHUNK_) batch[k] = json;
    else cachePutJson_(k, core, 21600);
  });
  try { if (Object.keys(batch).length) CacheService.getScriptCache().putAll(batch, 21600); } catch (e) { /* 覚えられなくても、開いたときに作る */ }
  sp.setProperty('DETAIL_WARM', gen);
}

/**
 * 振り分けを直した1件を、データ_やることの行にも当てる（行き先・会社・担当）。行がなければ false（作り直しが要る）。
 * 行き先を対応不要・申込受付にしたものは、画面のやることには出さない（readTodosForBoard_）。
 * @param {boolean} ownerFixed 担当を直したか（直していなければ、やることの担当はそのまま）
 */
function patchTodoRoute_(threadId, fixed, ownerFixed) {
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var hit = rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0];
  if (!hit) return false;
  var v = hit.values.slice();
  v[T('route')] = fixed.route;
  v[T('company')] = fixed.company;
  if (ownerFixed) v[T('owner')] = fixed.owner;
  board_().getSheetByName(SHEETS.TODOS).getRange(hit.rowNo, 1, 1, TODO_HEADER.length).setNumberFormat('@').setValues(safeRows_([v]));
  touchBoard_(SHEETS.TODOS);
  return true;
}

/** 会社を直すときの候補（データ_契約・データ_ヨミ・データ_受注の会社名）。 */
function getCompanyNames() {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  // 会社名の辞書と同じものを使う（受注・契約などを読み直すまで覚えている）
  return companyNames_().slice().sort();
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
  var hit = rowsWhere_(SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), threadId)[0];
  if (!hit) return { ok: false, message: 'このスレッドは見つかりませんでした。画面を読み直してください' };
  var cur = hit.values;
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
    var th = (rowsWhere_(SHEETS.THREADS, THREAD_HEADER.length, TH('thread_id'), threadId)[0] || {}).values;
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
  var todoPatched = false;
  if (learn) {
    // 同じドメインのほかのスレッドも変わるので、振り分けを作り直す
    buildRouteTab();
  } else {
    // この1行だけに直しを当てる（自動の理由はそのまま）。読んだあとに振り分けが作り直されていることもあるので、探し直す
    withLock_(function () {
      var now = rowsWhere_(SHEETS.ROUTES, ROUTE_HEADER.length, R('thread_id'), threadId)[0];
      if (!now) return;
      var v = now.values;
      var x = {
        threadId: v[R('thread_id')], lastDate: v[R('last_date')], subject: v[R('subject')], route: v[R('route')],
        reason: v[R('reason')], company: v[R('company')], companyBy: v[R('company_by')], agency: v[R('agency')],
        owner: v[R('owner')], lastKind: v[R('last_kind')], externalWrote: v[R('external_wrote')],
        excerpt: v[R('excerpt')], groups: v[R('groups')], ownerBy: v[R('owner_by')]
      };
      var fixed = applyRouteFix(x, routeFixes_()[threadId]);
      sh.getRange(now.rowNo, 1, 1, ROUTE_HEADER.length).setNumberFormat('@').setValues(safeRows_([routeRow_(fixed)]));
      touchBoard_(SHEETS.ROUTES);
      // やることも、このスレッドの1行だけ直す（全体は作り直さない。状態は次の自動の更新で決め直す）
      todoPatched = patchTodoRoute_(threadId, fixed, add.some(function (a) { return a[2] === ROUTE_FIX_FIELD.OWNER; }));
    });
  }
  // 同じドメインを覚えさせたとき（ほかのスレッドも変わる）と、やることがまだない行を直したときだけ、やることを作り直す
  if (!todoPatched) buildTodoTab();
  var parts = add.map(function (a) { return a[2] + 'を「' + a[3] + '」'; });
  if (learn) parts.push(learn + ' からのメールを「' + (trim(changes.company) || cur[R('company')]) + '」として覚える');
  return { ok: true, message: parts.join('、') + 'にしました' };
}

// ---- 要確認：決定報告と受注シートのずれ ----

var REVIEW_DONE_HEADER = ['日時 (at)', '種類 (kind)', 'キー (key)', '対応 (action)', 'だれ (by)', 'メモ (note)'];

/** 確認済みにできる人（見るだけの人はできない）。 */
function canResolveReview_(role) {
  return role === '管理者' || role === 'CS' || role === 'セールス';
}

/** 担当できる CS（設定_メンバーの立場が CS で、担当の終了日を過ぎていない人）。 */
function availableCs_(today) {
  return webMembers_().filter(function (m) { return m.role === 'CS' && m.name && (!m.until || today <= m.until); })
    .map(function (m) { return m.name; });
}

/** 入力_要確認の対応から、人が決めた担当。 */
function reviewAssignees_() {
  return reviewAssignees(hasTab_(SHEETS.REVIEW_DONE) ? displayRows_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length) : []);
}

/** 入力_要確認の対応から、確認済みのキー。 */
function resolvedReviewKeys_() {
  return resolvedReviewKeys(hasTab_(SHEETS.REVIEW_DONE) ? displayRows_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length) : []);
}

/** データ_決定報告の照合の1行を、画面に出す形にする。 */
function decisionMatchRow_(r) {
  var DM = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
  var x = {
    posted: normalizeDateTime(r[DM('posted')]), sender: r[DM('sender')], decisionKind: r[DM('kind')], company: r[DM('company')],
    operator: r[DM('operator')], agency: r[DM('agency')], media: r[DM('media')], amount: r[DM('amount')],
    start: r[DM('start')], end: r[DM('end')], autoRenew: r[DM('auto_renew')], onbo: r[DM('onbo')],
    result: r[DM('result')], orderRow: r[DM('order_row')], notes: r[DM('notes')], heading: r[DM('heading')],
    messageId: r[DM('message_id')]
  };
  x.key = decisionReviewKey(x);
  return x;
}

/** 受注シートのタブの gid（リンク用）。一度読んだら覚えておく。 */
function ordersSheetLink_(settings, row) {
  var id = String(settings['受注シートID'] || '').trim();
  if (!id) return '';
  var props = PropertiesService.getScriptProperties();
  var tab = String(settings['受注シートのタブ名'] || '');
  var cacheKey = 'ORDERS_GID_' + tab;
  var gid = props.getProperty(cacheKey);
  if (gid == null) {
    try {
      var sh = SpreadsheetApp.openById(id).getSheetByName(tab);
      gid = sh ? String(sh.getSheetId()) : '';
      props.setProperty(cacheKey, gid);
    } catch (e) { gid = ''; }
  }
  return 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(id) + '/edit' +
    (gid !== '' ? '#gid=' + gid + (row ? '&range=' + row + ':' + row : '') : '');
}

/** Google Chat の投稿（スレッド）を開くリンク。 */
function chatLink_(messageName, threadName) {
  var sp = /^spaces\/([^/]+)/.exec(String(threadName || messageName || ''));
  if (!sp) return '';
  var th = /\/threads\/([^/]+)$/.exec(String(threadName || ''));
  return 'https://chat.google.com/room/' + encodeURIComponent(sp[1]) + (th ? '/' + encodeURIComponent(th[1]) : '');
}

/**
 * 要確認（決定報告と受注シート）1件の詳細：決定報告の投稿の本文と、受注シートの行。
 * @param {string} key decisionReviewKey
 */
function getDecisionDetail(key) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  // キーの先頭はメッセージID、2つ目は受注シートの行。どちらかの列で探して、その行だけ読む
  var parts = String(key || '').split('|');
  var DMI = function (k) { return headerIndex(DECISION_MATCH_HEADER, k); };
  var cands = parts[0] ? rowsWhere_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length, DMI('message_id'), parts[0])
    : rowsWhere_(SHEETS.DECISION_MATCH, DECISION_MATCH_HEADER.length, DMI('order_row'), parts[1]);
  var x = cands.map(function (h) { return decisionMatchRow_(h.values); }).filter(function (y) { return y.key === key; })[0];
  if (!x) return { ok: false, message: 'この件はもうありません（照合し直して、ずれがなくなった可能性があります）。画面を読み直してください' };

  var post = null;
  if (x.messageId) {
    var C = function (k) { return headerIndex(CHAT_HEADER, k); };
    var p = (rowsWhere_(SHEETS.DECISIONS, CHAT_HEADER.length, C('message_id'), x.messageId)[0] || {}).values;
    if (p) post = { posted: normalizeDateTime(p[C('created')]), sender: p[C('sender')], text: p[C('text')],
                    link: chatLink_(p[C('message_id')], p[C('thread_id')]) };
  }
  var order = null;
  if (x.orderRow && hasTab_(SHEETS.ORDERS)) {
    var O = function (k) { return headerIndex(ORDER_HEADER, k); };
    var tz = boardTimeZone_(settings);
    var o = (rowsWhere_(SHEETS.ORDERS, ORDER_HEADER.length, O('row'), x.orderRow)[0] || {}).values;
    if (o) {
      var d = function (k) { return normalizeDateCell(o[O(k)], tz) || String(o[O(k)] || ''); };
      order = { row: x.orderRow, date: d('order_date'), kind: o[O('kind')], company: o[O('company')], operator: o[O('operator')],
                agency: o[O('agency')], media: o[O('media')], start: d('start'), end: d('end'), autoRenew: String(o[O('auto_renew')]),
                raw: o[O('raw_name')], flags: o[O('flags')], notes: o[O('notes')] };
    }
  }
  var history = rowsWhere_(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER.length, 2, key)
    .map(function (h) { var r = h.values; return { at: r[0], action: r[3], by: r[4], note: r[5] }; }).reverse();
  x.todo = reviewTodo('決定報告と受注シート', x.result);
  x.need = reviewNeed('決定報告と受注シート', x.result);
  var today = Utilities.formatDate(new Date(), boardTimeZone_(settings), 'yyyy-MM-dd');
  var csNames = availableCs_(today);
  var assigned = assignReviewers([x], csNames, {}, reviewAssignees_())[0];
  return {
    reviewer: assigned.reviewer, reviewerBy: assigned.reviewerBy, csNames: csNames,
    ok: true, item: x, post: post, order: order, history: history,
    sheetLink: ordersSheetLink_(settings, x.orderRow),
    canResolve: canResolveReview_(me.role)
  };
}

/**
 * 要確認を確認済みにする（action = '確認済み'）か、確認済みを戻す（action = '戻す'）。
 * 受注シートや決定報告には書かない。CSボードの入力_要確認の対応に名前つきで残すだけ。
 */
function resolveReviewFromWeb(key, action, note) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (!canResolveReview_(me.role)) return { ok: false, message: '確認済みにする権限がありません' };
  if (action !== '確認済み' && action !== '戻す' && action !== '担当') throw new Error('この対応はできません：' + action);
  var tzNow = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd');
  if (action === '担当' && availableCs_(tzNow).indexOf(String(note || '')) < 0) {
    return { ok: false, message: '担当にできるのは、設定_メンバーの CS（担当の終了日を過ぎていない人）だけです' };
  }
  if (!key || String(key).length > 2000) throw new Error('キーが正しくありません');
  var at = Utilities.formatDate(new Date(), boardTimeZone_(), 'yyyy-MM-dd HH:mm:ss');
  // 1行足すだけ（ロックを待たない。1時間おきの読み直しが動いていても待たせない）
  appendOneRow(SHEETS.REVIEW_DONE, REVIEW_DONE_HEADER,
    [at, /^thread:/.test(key) ? 'メールの振り分け' : /^orders:/.test(key) ? '受注シートへの反映' : '決定報告と受注シート', key, action, me.name || me.email,
      String(note || '').slice(0, 200)]);
  return { ok: true, message: action === '確認済み' ? '完了にしました（要確認から外れます）' :
    action === '担当' ? '担当を ' + note + ' さんにしました' : '要確認に戻しました' };
}

/** 帯の「完了」（先方待ち・社内待ち）：やることを完了にする。setTodoStateFromWeb と同じ確かめをする。 */
function resolveWaitingFromWeb(threadId, expected) {
  return setTodoStateFromWeb(threadId, TODO_STATE.DONE, expected);
}

/** 受注シートを直したあとに、受注シートを読み直して決定報告と照合し直す。 */
function rematchFromWeb() {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  if (!canResolveReview_(me.role)) return { ok: false, message: '照合し直す権限がありません' };
  importOrders();
  var msg = buildDecisionMatchTab();
  return { ok: true, message: '受注シートを読み直して照合しました。' + msg };
}

/**
 * データの最終読み込み（画面の上に出す）。定期実行の直近の結果から、読み取りまで済んだ時刻と、遅れていないかを出す。
 * 遅れ：決まった間隔の3回分（シートは2回分）を過ぎても読めていない、または直近が失敗。
 */
function dataFreshness_(settings, now, tz, allProps) {
  // allProps：getProperties() の結果（渡されなければここで1回だけ読む）
  var props = allProps || PropertiesService.getScriptProperties().getProperties();
  var mailMin = nearestAllowed_(settings['メールの取り込み間隔（分）'] || 5, MAIL_MINUTES_ALLOWED_);
  var decMin = nearestAllowed_(settings['決定報告の読み取り間隔（分）'] || 10, MAIL_MINUTES_ALLOWED_);
  var sheetHours = nearestAllowed_(settings['シートの読み直し間隔（時間）'] || 1, SHEET_HOURS_ALLOWED_);
  var decWindow = decisionWindowOpen_(settings, now);
  var items = [
    { key: 'mail', label: 'メール', limitMin: mailMin * 3 + 2, every: mailMin + '分おき' },
    { key: 'decisions', label: '決定報告', limitMin: decWindow ? decMin * 3 + 2 : sheetHours * 120 + 10, alt: 'sheets',
      every: '平日 ' + (settings['決定報告を細かく読む時間帯'] || '09:00-20:00') + ' は' + decMin + '分おき、ほかは' + sheetHours + '時間おき' },
    { key: 'chat', label: 'チャット', limitMin: decWindow ? decMin * 3 + 2 : sheetHours * 120 + 10,
      every: '平日 ' + (settings['決定報告を細かく読む時間帯'] || '09:00-20:00') + ' は' + decMin + '分おき、ほかは' + sheetHours + '時間おき' },
    { key: 'sheets', label: '受注・請求・Zoho', limitMin: sheetHours * 120 + 10, every: sheetHours + '時間おき' }
  ];
  var read = function (k) { try { return JSON.parse(props['STATUS_' + k] || 'null'); } catch (e) { return null; } };
  var parse = function (at) { return at ? Utilities.parseDate(at, tz, 'yyyy-MM-dd HH:mm') : null; };
  return items.map(function (it) {
    var st = read(it.key);
    var done = st ? (st.done || (st.ok ? st.at : '')) : '';
    // 時間外の決定報告は、シートの読み直しと一緒に読むので、新しい方を出す
    if (it.alt) {
      var alt = read(it.alt), altDone = alt ? (alt.done || (alt.ok ? alt.at : '')) : '';
      if (altDone > done) done = altDone;
    }
    var d = parse(done);
    var ageMin = d ? Math.round((now.getTime() - d.getTime()) / 60000) : null;
    return { label: it.label, every: it.every, done: done, ok: !st || st.ok !== false, stale: ageMin == null || ageMin > it.limitMin,
             result: st ? String(st.result || '').slice(0, 160) : 'まだ自動では読んでいません' };
  });
}

/** チャットの依頼の詳細（データ_チャットのスレッドの投稿と、Google Chat へのリンク）。 */
function chatTodoDetail_(threadId, me) {
  var key = String(threadId).slice(CHAT_TODO_PREFIX.length);
  var C = function (k) { return headerIndex(CHAT_MSG_HEADER, k); };
  var rows = rowsWhere_(SHEETS.CHAT_MSGS, CHAT_MSG_HEADER.length, C('thread_id'), key);
  if (!rows.length) rows = rowsWhere_(SHEETS.CHAT_MSGS, CHAT_MSG_HEADER.length, C('message_id'), key);
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var todo = (rowsWhere_(SHEETS.TODOS, TODO_HEADER.length, T('thread_id'), threadId)[0] || {}).values;
  // 状態は、やることのタブに、作り直したあとに画面で押した分を重ねたもの（一覧と同じ）
  var eff = todo ? todoStateNow_(threadId, todo) : null;
  if (!todo && !rows.length) return { ok: false, message: 'このチャットは見つかりませんでした。画面を読み直してください' };
  // やることになっていないチャット（要確認の「チャットの変更」から開いたときなど）も、投稿は見せる
  if (!todo) {
    todo = TODO_HEADER.map(function () { return ''; });
    todo[T('route')] = ROUTE.CS;
    todo[T('subject')] = '［' + rows[0].values[C('room')] + '］' + cleanText(rows[0].values[C('text')]).slice(0, 60);
    todo[T('reason')] = '（やることにしていないチャットです）';
  }
  var noTodo = !todo[T('state')];
  if (eff) { todo[T('state')] = eff.state; todo[T('reason')] = eff.reason; }
  var msgs = rows.map(function (h) { return h.values; }).map(function (v) {
    return { date: normalizeDateTime(v[C('created')]), fromName: v[C('sender')] || '（名前なし）', fromEmail: '', fromKind: 'チャット',
             subject: '', excerpt: v[C('text')], attachments: v[C('reactions')] ? 'リアクション ' + v[C('reactions')] : '' };
  }).sort(function (a, b) { return b.date.localeCompare(a.date); });
  var first = rows.length ? rows[0].values : null;
  var history = rowsWhere_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length, 1, threadId).map(function (h) {
    var x = h.values; return { at: normalizeDateTime(x[0]), field: '状態', value: x[2], by: x[3] };
  }).sort(function (a, b) { return b.at.localeCompare(a.at); });
  var route = todo[T('route')];
  return {
    ok: true, chat: true, threadId: threadId, subject: todo[T('subject')],
    route: route, routeReason: 'Google Chat の「' + (first ? first[C('room')] : '') + '」ルームの依頼',
    company: todo[T('company')], companyBy: todo[T('company')] ? 'チャットの本文' : '', agency: '',
    owner: todo[T('owner')], ownerBy: '', fixed: '',
    state: todo[T('state')], stateReason: todo[T('reason')], followOn: '',
    domains: [], gmail: '', chatLink: first ? chatLink_(first[C('message_id')], first[C('thread_id')]) : '',
    mails: msgs, history: history.slice(0, 20),
    canOperate: !noTodo && canOperate(me.role, route), canFix: false
  };
}

// ---- 手順10：ヨミと契約中 ----

/** データのタブを、見出しの key を名前にした入れ物の並びで読む（日付は 'yyyy-MM-dd'）。 */
function rowsAsObjects_(sheetName, header, tz) {
  if (!hasTab_(sheetName)) return [];
  var keys = header.map(function (h) { var m = /\(([^)]+)\)\s*$/.exec(h); return m ? m[1] : h; });
  return readTable_(sheetName).map(function (r) {
    var o = {};
    keys.forEach(function (k, i) {
      var v = r[i];
      o[k] = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : (v === true ? 'TRUE' : v === false ? '' : String(v == null ? '' : v));
    });
    return o;
  });
}

/**
 * ヨミと契約中の画面のデータ（google.script.run から呼ぶ）。印が同じならデータは読まない。
 * @param {string=} clientVersion
 */
function getPipelineData(clientVersion) {
  var me = currentViewer_();
  if (!me.allowed) throw new Error('見る権限がありません');
  var settings = webSettings_();
  var tz = boardTimeZone_(settings);
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var version = pipelineVersion_(PropertiesService.getScriptProperties().getProperties(), today);
  if (clientVersion && clientVersion === version) return { same: true, version: version };
  var payload = webCache_('pipe|' + version, 21600, function () { return pipelinePayload_(settings, tz); });
  return Object.assign(payload, { same: false, version: version, today: today });
}

/**
 * ヨミと契約中の画面の更新の印。使うタブ（やること・契約・ヨミ・見積）が変わったときだけ変わる
 * （「完了」を押したり、メールを取り込んだりしただけでは作り直さない）。
 */
function pipelineVersion_(props, today) {
  return tabsVersion(props, [SHEETS.TODOS, SHEETS.CONTRACTS, SHEETS.YOMI, SHEETS.QUOTES]) + '|' + today;
}

/** ヨミと契約中の画面のデータの本体（全員で使い回す）。 */
function pipelinePayload_(settings, tz) {
  // やることが残っている会社（完了以外）。契約中の「稼働中」は、この会社だけカードにする
  var T = function (k) { return headerIndex(TODO_HEADER, k); };
  var busy = {};
  displayRows_(SHEETS.TODOS, TODO_HEADER.length).forEach(function (r) {
    if (r[T('state')] !== TODO_STATE.DONE && r[T('company')]) busy[nameKey(r[T('company')])] = true;
  });
  var soonDays = Number(settings['満了が近いとみなす日数'] || 30);
  // 媒体の書き方をそろえる（設定_媒体）
  var aliases = {};
  if (hasTab_(SHEETS.MEDIA)) {
    readTable_(SHEETS.MEDIA).forEach(function (r) { if (r[0] && r[1]) aliases[mediaKey(r[0])] = String(r[1]).trim(); });
  }
  var withMedia = function (rows) { rows.forEach(function (r) { r.media = normalizeMediaList(r.media, aliases); }); return rows; };
  var contractRows = withMedia(rowsAsObjects_(SHEETS.CONTRACTS, CONTRACT_HEADER, tz));
  return {
    yomi: buildYomiColumns(withMedia(rowsAsObjects_(SHEETS.YOMI, YOMI_HEADER, tz)), rowsAsObjects_(SHEETS.QUOTES, QUOTE_HEADER, tz),
      Number(settings['見積で失注とみなす日数'] || 90), Number(settings['失注を残す日数'] || 90)),
    contracts: buildContractColumns(contractRows, busy, soonDays),
    past: buildPastColumns(contractRows),
    ordersUrl: ordersSheetLink_(settings, '')
  };
}

/**
 * 画面のデータを先に作って覚えておく（定期実行のあとに呼ぶ）。データが変わったあと最初に開いた人を待たせないため。
 * 覚えているものがあれば何もしない。
 */
function warmWebCaches_() {
  try {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var now = new Date();
    var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
    var props = PropertiesService.getScriptProperties().getProperties();
    var version = (props[BOARD_VERSION_KEY_] || '0') + '|' + today;
    var payload = webCache_('board|' + version, 21600, function () { return boardPayload_(settings, tz, now, today, props); });
    // 画面に出ているスレッドの詳細も先に作っておく（開いたときに待たせないため）
    try { warmDetails_(payload, props); } catch (e) { /* 先回りできなくても、開いたときに作る */ }
    var pv = pipelineVersion_(props, today);
    webCache_('pipe|' + pv, 21600, function () { return pipelinePayload_(settings, tz); });
  } catch (e) { /* 先回りできなくても、画面を開いたときに作る */ }
}
