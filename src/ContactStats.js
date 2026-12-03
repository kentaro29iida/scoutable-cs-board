/**
 * CS ごとの、お客様との接点の件数（週ごと）。
 * データ_メール・データ_振り分け・データ_チャットから数えて、CSボードの「データ_接点」に書く（1時間おき）。
 * 画面（接点）はこのタブを読む。読むだけで、メールやチャットには何も書かない。
 *
 * 数え方（1週間は月曜から日曜）：
 *   送ったメール   CS のメンバーが、お客様・代理店あて（社外の宛先あり）に送ったメール。
 *                  CS のグループアドレスから送ったものは、本文の名乗り（設定_振り分け「CSの署名」）→ スレッドの担当 の順で人を決める
 *   うちお知らせ   そのうち、行き先が「対応不要」のスレッドのもの（一斉のお知らせ・控え）
 *   届いたメール   担当がその人のスレッドに、社外の人から届いたメール
 *   スレッド・会社 送った・届いたメールの、スレッドの数と会社の数（会社がわからないスレッドは相手のドメインで数える）
 *   社内チャット   設定_チャットのルームへの投稿の数（お客様とのやり取りではなく、社内の連携の数）
 */

var CONTACT_HEADER = [
  '週の始まり (week_start)', '人 (person)', '送ったメール (sent)', 'うちお知らせ・控え (sent_notice)',
  '届いたメール (received)', 'スレッド (threads)', '会社 (companies)', '社内チャットの投稿 (chat_posts)'
];
/** CS のグループアドレスから送られ、だれが書いたかわからないメールをまとめる行の名前。 */
var CONTACT_UNKNOWN = '（担当がわからない）';

/** その日を含む週の月曜日（'yyyy-mm-dd'）。 */
function weekStartOf(ymd) {
  return addDays_(ymd, -((weekday_(ymd) + 6) % 7));
}

/** その日か、そのあとの最初の月曜日。 */
function mondayOnOrAfter(ymd) {
  return weekStartOf(addDays_(ymd, 6));
}

/**
 * 週ごと・人ごとの接点の件数を数える（純粋関数）。
 * @param {Array<Object>} mails 除外していないメール {date, threadId, fromEmail, fromKind, externalDomains, excerpt}
 * @param {Object<string,{owner:string, company:string, route:string}>} threads スレッドID → 振り分け
 * @param {Array<Object>} chats チャットの投稿 {created, sender}
 * @param {Object} ctx {members: 全員 [{email, name, role, until}], signatureWords: 「CSの署名」,
 *   from: この週（月曜）から数える, chatFrom: チャットはこの週から数える（なければ from）, today}
 * @return {Array<{week, person, sent, sentNotice, received, threads, companies, chat}>} 週の古い順・メンバーの並び順
 */
function buildContactStats(mails, threads, chats, ctx) {
  var cs = (ctx.members || []).filter(function (m) { return m.role === 'CS'; });
  var byEmail = {}, isCs = {};
  (ctx.members || []).forEach(function (m) { byEmail[String(m.email).toLowerCase()] = m; });
  cs.forEach(function (m) { isCs[m.name] = true; });
  var from = ctx.from, chatFrom = ctx.chatFrom || ctx.from;
  var lastWeek = weekStartOf(ctx.today);
  var cells = {};
  var cell = function (week, person) {
    var k = week + '|' + person;
    return cells[k] || (cells[k] = { week: week, person: person, sent: 0, sentNotice: 0, received: 0, chat: 0, threadSet: {}, companySet: {} });
  };
  var touch = function (c, m, th) {
    c.threadSet[m.threadId] = true;
    var key = nameKey((th && th.company) || '');
    if (!key) key = '@' + String(m.externalDomains || '').split(/[、,\s]+/)[0].toLowerCase();
    if (key !== '@') c.companySet[key] = true;
  };

  (mails || []).forEach(function (m) {
    var day = String(m.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    var week = weekStartOf(day);
    if (week < from || week > lastWeek) return;
    var th = (threads || {})[m.threadId] || null;
    var ours = m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
    if (ours) {
      if (!String(m.externalDomains || '').trim()) return; // 社内だけのメモ・転送は接点にしない
      var mem = byEmail[String(m.fromEmail || '').toLowerCase()];
      var person = '';
      if (mem) {
        if (mem.role !== 'CS') return; // セールス・管理者が自分のアドレスで送ったものは数えない
        person = mem.name;
      } else if (m.fromKind === SENDER_KIND.CS) {
        // CS のグループアドレスから：本文の名乗り → スレッドの担当
        person = csNameFromText(m.excerpt, ctx.signatureWords, cs) || (th && isCs[th.owner] ? th.owner : '') || CONTACT_UNKNOWN;
      } else {
        return;
      }
      var c = cell(week, person);
      c.sent++;
      if (th && th.route === ROUTE.NONE) c.sentNotice++;
      touch(c, m, th);
    } else if (m.fromKind === SENDER_KIND.EXTERNAL) {
      if (!th || th.route === ROUTE.NONE) return;
      var who = isCs[th.owner] ? th.owner : (th.route === ROUTE.CS && !th.owner ? CONTACT_UNKNOWN : '');
      if (!who) return; // セールスのスレッドは数えない
      var r = cell(week, who);
      r.received++;
      touch(r, m, th);
    }
  });

  var csByChatName = {};
  cs.forEach(function (m) { csByChatName[String(m.name).replace(/\s+/g, '')] = m.name; });
  (chats || []).forEach(function (p) {
    var day = String(p.created || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    var week = weekStartOf(day);
    if (week < from || week < chatFrom || week > lastWeek) return;
    var name = csByChatName[String(p.sender || '').replace(/\s+/g, '')];
    if (name) cell(week, name).chat++;
  });

  // 週 × CS のメンバーは、0件でも1行ずつ出す。「担当がわからない」と、担当の終了日を過ぎた人は、件数があった週だけ
  var out = [];
  for (var w = from; w <= lastWeek; w = addDays_(w, 7)) {
    cs.concat([{ name: CONTACT_UNKNOWN }]).forEach(function (m) {
      var person = m.name, c = cells[w + '|' + person];
      if (!c && (person === CONTACT_UNKNOWN || (m.until && m.until < w))) return;
      c = c || { sent: 0, sentNotice: 0, received: 0, chat: 0, threadSet: {}, companySet: {} };
      out.push({ week: w, person: person, sent: c.sent, sentNotice: c.sentNotice, received: c.received,
                 threads: Object.keys(c.threadSet).length, companies: Object.keys(c.companySet).length, chat: c.chat });
    });
  }
  return out;
}

/**
 * 数え直した行と、前回までの行を合わせる（純粋関数）。
 * メールは保管のタブへ、チャットは読む日数の外へ出ていくので、古い週は数え直すと減ってしまう。
 *   - from より前の週は、前回の行をそのまま残す
 *   - chatFrom より前の週のチャットの数は、前回の値を使う（その週の行が前回になければ 0 のまま）
 * @param {Array<Object>} prev 前回の行 {week, person, ..., chat}
 * @param {Array<Object>} fresh buildContactStats の結果
 * @param {string} from メールを数え直した最初の週
 * @param {string} chatFrom チャットを数え直した最初の週
 */
function mergeContactRows(prev, fresh, from, chatFrom) {
  var old = {};
  (prev || []).forEach(function (r) { old[r.week + '|' + r.person] = r; });
  var kept = (prev || []).filter(function (r) { return r.week < from; });
  var merged = (fresh || []).map(function (r) {
    if (r.week >= chatFrom) return r;
    var o = old[r.week + '|' + r.person];
    return Object.assign({}, r, { chat: o ? Number(o.chat) || 0 : r.chat });
  });
  return kept.concat(merged).sort(function (a, b) { return String(a.week).localeCompare(String(b.week)); });
}

/** データ_接点を数え直して書く。 */
function buildContactsTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    // 取り込み開始日のあとの最初の月曜から数える（その前の週は、週の途中からしかメールがない）。
    // メールは「保管に移す日数」より新しい分がタブに残っているので、それより古い週は数え直さない（設定が空なら保管に移していない）
    var mailStart = requireDateSetting_(settings, 'メールの取り込み開始日', tz);
    var from = mondayOnOrAfter(mailStart);
    var keepDays = Number(settings['メールを保管に移す日数'] || 0);
    if (keepDays > 7 && weekStartOf(addDays_(today, -(keepDays - 7))) > from) from = weekStartOf(addDays_(today, -(keepDays - 7)));
    // チャットは「チャットを読む日数」の分だけタブにある（Chat.js の読み始めと同じ数え方）
    var chatDays = Number(settings['チャットを読む日数'] || 14);
    var chatFrom = mondayOnOrAfter(addDays_(today, -chatDays + 1));

    var M = function (k) { return headerIndex(MAIL_HEADER, k); };
    var mails = [];
    displayRows_(SHEETS.MAILS, MAIL_HEADER.length).forEach(function (r) {
      if (r[M('excluded')]) return;
      mails.push({ date: normalizeDateTime(r[M('date')]), threadId: r[M('thread_id')], fromEmail: r[M('from_email')],
                   fromKind: r[M('from_kind')], externalDomains: r[M('external_domains')], excerpt: r[M('excerpt')] });
    });
    var R = function (k) { return headerIndex(ROUTE_HEADER, k); };
    var threads = {};
    displayRows_(SHEETS.ROUTES, ROUTE_HEADER.length).forEach(function (r) {
      threads[r[R('thread_id')]] = { owner: r[R('owner')], company: r[R('company')], route: r[R('route')] };
    });
    var chats = chatMsgsFromTab_().map(function (c) { return { created: c.created, sender: c.sender }; });
    var rules = routeRulesFrom(readTable_(SHEETS.ROUTE_RULES));
    var fresh = buildContactStats(mails, threads, chats, {
      members: activeMembers_(), signatureWords: rules['CSの署名'] || [], from: from, chatFrom: chatFrom, today: today });

    var rows = mergeContactRows(contactRows_(), fresh, from, chatFrom);
    replaceTextTab_(SHEETS.CONTACTS, CONTACT_HEADER, rows.map(function (r) {
      return [r.week, r.person, String(r.sent), String(r.sentNotice), String(r.received), String(r.threads), String(r.companies), String(r.chat)];
    }));
    var weeks = {};
    rows.forEach(function (r) { weeks[r.week] = true; });
    var msg = '接点の件数 ' + Object.keys(weeks).length + '週分を数えた（' + from + ' の週から数え直し）';
    log_('接点の件数', 'OK', rows.length, msg);
    return msg;
  });
}

/** データ_接点の行（タブがなければ空）。 */
function contactRows_() {
  if (!hasTab_(SHEETS.CONTACTS)) return [];
  var C = function (k) { return headerIndex(CONTACT_HEADER, k); };
  return displayRows_(SHEETS.CONTACTS, CONTACT_HEADER.length).map(function (r) {
    return { week: normalizeDateCell(r[C('week_start')]), person: r[C('person')], sent: Number(r[C('sent')]) || 0,
             sentNotice: Number(r[C('sent_notice')]) || 0, received: Number(r[C('received')]) || 0,
             threads: Number(r[C('threads')]) || 0, companies: Number(r[C('companies')]) || 0, chat: Number(r[C('chat_posts')]) || 0 };
  }).filter(function (r) { return r.week && r.person; });
}

/**
 * 画面に出す形にする（純粋関数）。直近 weeksShown 週を、古い順に並べる。
 * @param {Array<Object>} rows データ_接点の行
 * @param {string[]} order 人の並び順（CS のメンバーの名前。ここにいない人は後ろに足す）
 * @param {number} weeksShown 出す週の数
 * @param {string} today
 * @return {{weeks:Array<{start, end, current}>, people:Array<{name, cells:Object<string,Object>}>}}
 */
function contactView(rows, order, weeksShown, today) {
  var thisWeek = weekStartOf(today), set = {};
  (rows || []).forEach(function (r) { if (r.week <= thisWeek) set[r.week] = true; });
  var weeks = Object.keys(set).sort().slice(-Math.max(1, weeksShown || 8));
  var names = (order || []).slice();
  (rows || []).forEach(function (r) { if (weeks.indexOf(r.week) >= 0 && names.indexOf(r.person) < 0) names.push(r.person); });
  // 「担当がわからない」はいちばん下
  names.sort(function (a, b) { return (a === CONTACT_UNKNOWN ? 1 : 0) - (b === CONTACT_UNKNOWN ? 1 : 0); });
  var people = names.map(function (n) {
    var cells = {};
    (rows || []).forEach(function (r) {
      if (r.person !== n || weeks.indexOf(r.week) < 0) return;
      cells[r.week] = { sent: r.sent, notice: r.sentNotice, received: r.received, threads: r.threads, companies: r.companies, chat: r.chat };
    });
    return { name: n, cells: cells };
  }).filter(function (p) { return Object.keys(p.cells).length; }); // 出す週に行がない人（担当の終了日を過ぎた人など）は出さない
  return {
    weeks: weeks.map(function (w) { return { start: w, end: addDays_(w, 6), current: w === thisWeek }; }),
    people: people
  };
}
