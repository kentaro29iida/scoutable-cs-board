/**
 * 手順7：やることの状態を自動で進め、「データ_やること」に書き出す。
 * 自動で変えたものはすべて「データ_自動の記録」に残し、「元に戻す」で戻せるようにする。
 * 人が変えた状態（画面の操作・元に戻す）は「入力_状態」に残す（CSボード自身のタブ）。
 */

var TODO_HEADER = [
  'スレッドID (thread_id)', '行き先 (route)', '状態 (state)', '担当 (owner)', '会社 (company)', '件名 (subject)',
  'いつから (since)', '追いかけの日 (follow_on)', '理由 (reason)', '最後 (last_date)', '最新の抜粋 (excerpt)',
  '人が決めた (manual)', '期限 (due)'
];

/** やること1件を、データ_やることの1行にする。期限は、手で足したものだけに入る（ほかは受けた日が期限）。 */
function todoRow(t) {
  return [t.threadId, t.route, t.state, t.owner, t.company, t.subject, t.since, t.followOn, t.reason, t.lastDate,
    t.excerpt, t.manual, t.due || ''];
}

var AUTO_LOG_HEADER = [
  '番号 (no)', '日時 (at)', 'スレッドID (thread_id)', '会社 (company)', '件名 (subject)', '変更前 (before)',
  '変更後 (after)', '理由 (reason)', '元に戻した (undone)'
];

var MANUAL_HEADER = ['日時 (at)', 'スレッドID (thread_id)', '状態 (state)', 'だれ (by)', 'メモ (note)'];

/** 入力_状態から、スレッドごとのいちばん新しい人の操作を読む。 */
function latestManualStates_() {
  var out = {};
  displayRows_(SHEETS.MANUAL_STATES, MANUAL_HEADER.length).forEach(function (r) {
    var at = normalizeDateTime(r[0]), id = r[1];
    if (!out[id] || at >= out[id].at) out[id] = { at: at, state: r[2], by: r[3] };
  });
  return out;
}

function buildTodoTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var now = new Date();
    var ctx = {
      rules: routeRulesFrom(readTable_(SHEETS.ROUTE_RULES)),
      members: activeMembers_(),
      followDays: Number(requireSetting_(settings, '追いかけまでの営業日数')),
      holidays: String(settings['休業日（土日以外）'] || '').split(/[、,\s]+/)
        .map(function (d) { return normalizeDateCell(d, tz); }).filter(function (d) { return d; }),
      today: Utilities.formatDate(now, tz, 'yyyy-MM-dd')
    };

    var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
    var routed = displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).map(function (r) {
      return { threadId: r[R('thread_id')], subject: r[R('subject')], route: r[R('route')], company: r[R('company')],
               owner: r[R('owner')], lastDate: normalizeDateTime(r[R('last_date')]), excerpt: r[R('excerpt')],
               fixed: r[R('fixed')] };
    });
    var M = function (k) { return headerIndex(MAIL_HEADER, k); };
    var byThread = {};
    displayRows_(SHEETS.MAILS, MAIL_HEADER.length).forEach(function (r) {
      if (r[M('excluded')]) return;
      (byThread[r[M('thread_id')]] = byThread[r[M('thread_id')]] || []).push({
        date: normalizeDateTime(r[M('date')]), fromEmail: r[M('from_email')], fromKind: r[M('from_kind')], excerpt: r[M('excerpt')],
        externalDomains: r[M('external_domains')], ownText: r[M('own_text')], subject: r[M('subject')],
        companyHints: r[M('company_hints')]
      });
    });
    Object.keys(byThread).forEach(function (k) { byThread[k].sort(function (a, b) { return a.date.localeCompare(b.date); }); });

    var T = function (k) { return headerIndex(TODO_HEADER, k); };
    var prev = {};
    displayRows_(SHEETS.TODOS, TODO_HEADER.length).forEach(function (r) { prev[r[T('thread_id')]] = { state: r[T('state')] }; });

    var manual = latestManualStates_();
    // 受注シートの受注日（会社ごと）。契約の返事待ち・LP のフォームは、そのあと受注が入っていれば完了にする
    // （受注のタブは1時間おきにしか変わらないので、変わるまで覚えておく。5分おきの更新のたびに約570行を読まない）
    ctx.orderDates = webCache_('orderDates|' + tabsVersion(PropertiesService.getScriptProperties().getProperties(), [SHEETS.ORDERS]), 21600, function () {
      var out = {};
      if (!hasTab_(SHEETS.ORDERS)) return out;
      var O = function (k) { return headerIndex(ORDER_HEADER, k); };
      readTable_(SHEETS.ORDERS).forEach(function (r) {
        var ok = String(r[O('company_key')] || ''), od = normalizeDateCell(r[O('order_date')], tz);
        if (ok && od) (out[ok] = out[ok] || []).push(od);
      });
      return out;
    });
    var res = buildTodos(routed, byThread, prev, manual, ctx);
    // Google Chat の依頼（設定_チャットのルーム）も、やることに混ぜる
    var chatMsgs = chatMsgsFromTab_();
    if (chatMsgs.length) {
      var requests = buildChatRequests(chatMsgs, {
        members: ctx.members, today: ctx.today, rules: ctx.rules, companies: companyDictionary_(), agencyIndex: getAgencyIndex(),
        since: normalizeDateCell(settings['チャットの依頼を拾い始める日'], tz), followDays: ctx.followDays, holidays: ctx.holidays,
        chatDoneDays: Number(settings['チャットの対応中を完了にする営業日数'] || 0),
        noMentionSpaces: chatSpaces_().reduce(function (o, sp) { if (sp.noMention) o[sp.space] = true; return o; }, {}) });
      var chat = buildChatTodos(requests, prev, manual);
      res.todos = res.todos.concat(chat.todos);
      res.changes = res.changes.concat(chat.changes);
    }
    // 画面から手で足したやること（入力_手で追加）も混ぜる
    var handRows = displayRows_(SHEETS.HAND_TODOS, HAND_HEADER.length);
    if (handRows.length) {
      var hand = buildHandTodos(handRows, prev, manual, { followDays: ctx.followDays, holidays: ctx.holidays, today: ctx.today,
        keepDays: Number(settings['メールを保管に移す日数'] || 0) });
      res.todos = res.todos.concat(hand.todos);
      res.changes = res.changes.concat(hand.changes);
    }
    replaceTextTab_(SHEETS.TODOS, TODO_HEADER, res.todos.map(todoRow));

    // 自動で変わったものを記録する（初めて見るスレッドの「未着手」などは、変化ではないので記録しない）
    var logged = res.changes.filter(function (c) { return c.before; });
    if (logged.length) {
      var at = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');
      var next = nextAutoLogNo_();
      appendDataRows_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER, logged.map(function (c, i) {
        return [String(next + i), at, c.threadId, c.company, c.subject, c.before, c.after, c.reason, ''];
      }));
    }

    var count = {};
    res.todos.forEach(function (t) { count[t.state] = (count[t.state] || 0) + 1; });
    var parts = Object.keys(TODO_STATE).map(function (k) { return TODO_STATE[k] + ' ' + (count[TODO_STATE[k]] || 0); });
    var msg = 'やること ' + res.todos.length + '件（' + parts.join('、') + '）。自動で状態を変えた ' + logged.length + '件' +
      (handRows.length ? '。手で足したのは、これまでに ' + handRows.length + '件（' + handChannelCounts(handRows) + '）' : '');
    log_('やることの更新', 'OK', res.todos.length, msg);
    return msg;
  });
}

/** データ_自動の記録の次の番号。 */
function nextAutoLogNo_() {
  var sh = board_().getSheetByName(SHEETS.AUTO_LOG);
  if (!sh || sh.getLastRow() < 2) return 1;
  var nums = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().map(function (r) { return Number(r[0]) || 0; });
  return Math.max.apply(null, nums.concat([0])) + 1;
}

/**
 * 自動の変更を元に戻す。入力_状態に「変更前の状態」を人の操作として書き、記録に「元に戻した」と残す。
 * そのあと新しいメールが来るまでは、変更前の状態のままになる。
 * @param {string|number} no データ_自動の記録の番号
 * @param {string=} by 元に戻した人（画面から呼ぶときはその人のメールアドレス）
 */
function undoAutoChange(no, by) {
  // 画面から押すことが多いので、ロックは取らない（1時間おきの読み直しが動いていても待たせない）。
  // 記録のタブは足すだけで行がずれないので、番号で行を探して、その行の「元に戻した」だけを書く
  var L = function (k) { return headerIndex(AUTO_LOG_HEADER, k); };
  var hit = rowsWhere_(SHEETS.AUTO_LOG, AUTO_LOG_HEADER.length, L('no'), String(no))[0];
  if (!hit) throw new Error('番号 ' + no + ' の記録が見つかりません');
  var row = hit.values;
  if (row[L('undone')]) return '番号 ' + no + ' はすでに元に戻しています';
  var before = row[L('before')];
  if (!before) throw new Error('番号 ' + no + ' には変更前の状態がないため、元に戻せません');

  var tz = boardTimeZone_();
  var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  var who = by || '';
  if (!who) { try { who = Session.getActiveUser().getEmail(); } catch (e) { /* 取れなくても戻す */ } }
  who = who || '不明';
  appendOneRow(SHEETS.MANUAL_STATES, MANUAL_HEADER, [at, row[L('thread_id')], before, who, '自動の記録 ' + no + ' を元に戻す']);
  board_().getSheetByName(SHEETS.AUTO_LOG).getRange(hit.rowNo, L('undone') + 1).setNumberFormat('@').setValue(at + ' ' + who);
  touchBoard_(SHEETS.AUTO_LOG);
  return '番号 ' + no + '（' + row[L('company')] + '）を「' + row[L('after')] + '」から「' + before + '」に戻しました';
}
