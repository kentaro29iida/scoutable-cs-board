/**
 * 手順9：対応一覧（今日のやること）に出す形を作る（純粋関数）。要件定義 §20.2・§7.2。
 *
 *   緊急度 S：設定_振り分けの「緊急度S」の言葉（エラー・送れない・解約 など）が先方のメールにある
 *   緊急度 A：先方（お客様・代理店）からの依頼の既定
 *   緊急度 B：社内からの連絡、追いかけ
 *   緊急度 C：完了の候補（完了にしてよいかの確認だけ）
 *   期限：依頼は受けた日（即日回答）、追いかけは追いかけの日、完了の候補は返信の日。手で足したものは、足すときに決めた日
 * 先方待ち・社内待ちは一覧に入れず、上の帯にまとめる。
 */

var BOARD_SHOWN_STATES_ = ['未着手', '対応中', '追いかけ', '完了の候補'];
var BOARD_WAITING_STATES_ = ['先方待ち', '社内待ち'];
var URGENCY_ORDER_ = { S: 0, A: 1, B: 2, C: 3 };

/** 'yyyy-MM-dd HH:mm' → 'M/D HH:mm'（時刻がなければ 'M/D'）。 */
function mdTime_(s) {
  var m = /^\d{4}-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || ''));
  return m ? Number(m[1]) + '/' + Number(m[2]) + (m[3] ? ' ' + m[3] : '') : '';
}

/**
 * やること1件に、緊急度・期限と、「何をするまで残るか」（todo）・「なぜ要るか」（need）をつける。
 * todo は「〇〇するまで」の形（それが済めば一覧から消える）。need は、放っておけない理由。
 * 判定の理由（t.reason。Status.js・ChatRequest.js が書く決まった言い回し）から作る。
 * @param {Object} t データ_やることの1件 {threadId, route, state, owner, company, subject, since, followOn, reason, excerpt}
 * @param {Object<string,string[]>} rules routeRulesFrom の結果（「緊急度S」の言葉を使う）
 */
function decorateTodo(t, rules) {
  var day = String(t.since || '').slice(0, 10);
  var reason = String(t.reason || '');
  var when = mdTime_(t.since);
  var fromInternal = /社内から連絡/.test(reason);
  var fromChat = String(t.threadId || '').indexOf('chat:') === 0;
  var fromHand = String(t.threadId || '').indexOf(HAND_TODO_PREFIX) === 0;
  var hot = firstHit_(t.subject + ' ' + t.excerpt, rules['緊急度S']);
  var about = hot ? '「' + hot + '」の件' : '';
  var cm = /契約に関わる連絡（(?:([^「」]+?)：)?「(.+?)」）/.exec(reason); // [1] 区分の呼び名、[2] 当たった言葉
  var manual = /^(.+?) が「(.+?)」にし/.exec(reason); // 人が画面で決めた状態
  var at = when ? '（' + when + '）' : '';
  var urgency, todo, need, due;
  if (t.state === '追いかけ') {
    urgency = 'B'; due = t.followOn || day;
    if (cm) {
      todo = (cm[1] ? '「' + cm[1] + '」の' : '契約に関わる') + '返事をもらうまで';
      need = '契約に関わる連絡（「' + cm[2] + '」）に、' + (when ? when + ' から' : '') + '返事がありません。もう一度連絡する';
    } else {
      todo = '先方の返事をもらうまで';
      need = (manual ? manual[1] + ' さんが先方待ちにしてから' : when + ' に連絡してから') + '返事がありません（もう一度連絡する）';
    }
  } else if (t.state === '完了の候補') {
    urgency = 'C'; due = day;
    if (fromChat) {
      todo = '依頼が済んだか確かめるまで';
      need = '引き受けたあと、完了の報告がないまま日がたっています。済んでいれば「完了」を押す';
    } else {
      todo = 'フォームの画面で返信済みか確かめるまで';
      need = 'お問い合わせフォームの返信はメールに残らないので、自動では完了にできません。返信済みなら「完了」を押す';
    }
  } else {
    urgency = hot ? 'S' : (fromInternal ? 'B' : 'A');
    // 手で足したものは、足すときに決めた期限。ほかは受けた日
    due = t.due || day;
    var doing = t.state === '対応中';
    if (manual) {
      todo = (about || 'この件') + 'を済ませて「完了」を押すまで';
      need = manual[1] + ' さんが「' + manual[2] + '」にしました' + at + '。済むまで残しています';
    } else if (fromHand) {
      var hm = /^(.+?) が手で追加（(.+?)。/.exec(reason) || [];
      // 「Slack で受けた依頼」「電話で受けた依頼」（英字で終わる経路は、あとに空白を入れる）
      todo = (about || (hm[2] ? hm[2] + (/[A-Za-z0-9]$/.test(hm[2]) ? ' ' : '') + 'で受けた依頼' : '手で足した依頼')) + 'を済ませて「完了」を押すまで';
      need = (hm[1] ? hm[1] + ' さんが' : '') + '手で足しました' + at + '。自動では完了にならないので、済んだら「完了」を押す';
    } else if (fromChat) {
      var requester = (/^(.+?) から(?:の)?依頼/.exec(reason) || [])[1] || '';
      var ask = requester ? requester + ' さんの依頼' : 'チャットの依頼';
      if (doing) {
        todo = ask + 'を済ませて、チャットで報告するまで';
        need = reason.replace(/^.+? からの依頼。/, '').replace(/（だれかが引き受けた）/, '（引き受け済み）')
          .replace(/（\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?）/, function (x) { return '（' + mdTime_(x.slice(1, -1)) + '）'; }) +
          '。完了の報告がまだありません（「対応しました」と返信するか「完了」を押す）';
      } else {
        todo = ask + 'に対応するまで';
        need = 'チャットで頼まれていて、まだだれも反応していません' + at;
      }
    } else if (/^お問い合わせフォームの問い合わせ/.test(reason)) {
      todo = 'お問い合わせフォームの画面で返信するまで';
      need = 'お客様がフォームから問い合わせています' + at;
    } else if (/^フォームから申込・問い合わせ/.test(reason)) {
      todo = '申込・問い合わせのお客様に連絡するまで';
      need = 'フォームから届いていて、まだこちらから連絡していません' + at;
    } else if (fromInternal) {
      todo = (about || '社内からの連絡') + 'に対応するまで';
      need = '社内から連絡が来ています' + at;
    } else if (doing) {
      todo = (about ? about + 'の続き' : '先方の追加の連絡') + 'に返信するまで';
      need = 'こちらの返信のあと、先方からまた連絡が来ています' + at;
    } else {
      todo = (about || '先方のメール') + 'に返信するまで';
      need = '先方が返事を待っています（' + (when ? when + ' に受信、' : '') + 'まだ返信していません）';
    }
  }
  return Object.assign({}, t, { urgency: urgency, todo: todo, need: need, due: due, hot: !!hot });
}

/** 帯（先方待ち・社内待ち）の1件に、なぜ待っているかをつける。 */
function waitingNeed_(t) {
  var reason = String(t.reason || '');
  var cm = /契約に関わる連絡（(?:([^「」]+?)：)?「(.+?)」）/.exec(reason);
  if (t.state === '社内待ち') return '社内の確認・調査が済むまで（済んだら先方へ返信する）';
  if (cm) return '契約に関わる（' + (cm[1] || '「' + cm[2] + '」') + '）ので、返事を待つ';
  // 返事を待つだけの先方待ち（日程調整など）。追いかけにはしない
  var wo = /^(?:「(.+?)」|お願い)の返事待ち（.*追いかけにはしない/.exec(reason);
  if (wo) return (wo[1] ? '「' + wo[1] + '」の' : '') + '返事か予約を待つ（追いかけにはしない。済んでいれば「完了」を押す）';
  var manual = /^(.+?) が「先方待ち」にした/.exec(reason);
  return manual ? manual[1] + ' さんが先方待ちにした' : '';
}

/**
 * 対応一覧のまとまり（期限切れ／今日／明日以降）と、帯（先方待ち・社内待ち）を作る。
 * @param {Array<Object>} todos データ_やることの行
 * @param {string} today 'yyyy-MM-dd'
 * @param {Object} rules
 * @return {{groups:Array<{name:string, items:Array}>, waiting:Array, counts:Object}}
 */
function buildBoardList(todos, today, rules) {
  var shown = todos.filter(function (t) { return BOARD_SHOWN_STATES_.indexOf(t.state) >= 0; })
    .map(function (t) { return decorateTodo(t, rules); });
  var byUrg = function (a, b) {
    return URGENCY_ORDER_[a.urgency] - URGENCY_ORDER_[b.urgency] || String(a.due).localeCompare(String(b.due)) ||
      String(a.since).localeCompare(String(b.since));
  };
  var over = shown.filter(function (t) { return t.due < today; }).sort(byUrg);
  var now = shown.filter(function (t) { return t.due === today; }).sort(byUrg);
  var later = shown.filter(function (t) { return t.due > today; }).sort(byUrg);
  var waiting = todos.filter(function (t) { return BOARD_WAITING_STATES_.indexOf(t.state) >= 0; })
    .map(function (t) { return Object.assign({}, t, { need: waitingNeed_(t) }); })
    .sort(function (a, b) { return String(a.followOn || '9').localeCompare(String(b.followOn || '9')); });
  return {
    groups: [
      { name: '期限切れ', overdue: true, items: over },
      { name: '今日', overdue: false, items: now },
      { name: '明日以降', overdue: false, items: later }
    ],
    waiting: waiting,
    counts: { overdue: over.length, today: now.length, later: later.length, waiting: waiting.length }
  };
}

/**
 * 画面を開いた人が何をできるか（§24.2）。設定_メンバーの立場で決める。
 * @param {string} role CS／セールス／管理者／見るだけ
 * @param {string} route やることの行き先（CS／セールス／要確認）
 */
function canOperate(role, route) {
  if (role === '管理者' || role === 'CS') return true;
  if (role === 'セールス') return route === 'セールス';
  return false;
}

// ---- 要確認（帯）の1件ごとの「すること」と、確認済みにするためのキー ----

/**
 * 要確認の結果から、「何をするまで残るか」を出す（やることの一覧と同じ書き方）。
 * @param {string} kind 'メールの振り分け'・'決定報告と受注シート'・'受注シートへの反映'
 * @param {string} result データ_決定報告の照合の結果、または受注シートへの反映の種類（メールのときは空）
 * @param {string=} detail 中身（解約で、受注シートにない会社かどうかを見分ける）
 */
function reviewTodo(kind, result, detail) {
  if (kind === 'メールの振り分け') return 'CS かセールスか（対応不要か）を決めるまで';
  result = String(result || '');
  if (/^解約が受注シートに反映されていない/.test(result)) {
    return /受注シートにこの会社の行がない/.test(String(detail || '')) ? '請求シートを停止日で止めるまで' : '受注シートの終了日（T列）を停止日に直すまで';
  }
  if (/^申込が受注シートにない/.test(result)) return '受注シートに申込を書くまで（書かない申込なら完了）';
  if (/^チャットの変更が受注シートに反映されていない/.test(result)) return '受注シートの期間を、チャットの連絡のとおりに直すまで';
  if (/^請求の満了日が受注シートより後/.test(result)) return 'どちらの終了日が正しいか確かめて、違う方を直すまで';
  if (/^受注シートにあるのに請求シートにない/.test(result)) return '請求シートに登録するまで';
  if (/^請求の満了日が受注シートより前/.test(result)) return '請求シートの満了日を延ばすまで';
  if (/^記入漏れの候補/.test(result)) return '受注シートに書くまで（受注でなければ完了）';
  if (/^決定報告に報告がない/.test(result)) return '決定報告が要る受注か確かめるまで';
  if (/^食い違い/.test(result)) return 'どちらが正しいか確かめて、違う方を直すまで';
  if (/^1件の報告に受注シートが複数行/.test(result)) return '受注シートの行が重なっていないか確かめるまで';
  return '中身を確かめるまで';
}

/**
 * 要確認の1件が、なぜ要るか（放っておくと何が起きるか）。
 * @param {string} kind
 * @param {string} result
 */
function reviewNeed(kind, result) {
  if (kind === 'メールの振り分け') return '決めないと、だれのやることにも出ない';
  result = String(result || '');
  if (/^解約が受注シートに反映されていない/.test(result)) return '止めないと、停止日のあとも請求が続く';
  if (/^申込が受注シートにない/.test(result)) return '書かないと、請求と満了の管理から漏れる';
  if (/^チャットの変更が受注シートに反映されていない/.test(result)) return '直さないと、変更前の期間のまま請求と満了の管理が進む';
  if (/^請求の満了日が受注シートより後/.test(result)) return '同じ契約なのに終了日が違う。請求が長く続くか、継続の受注の書き漏れ';
  if (/^受注シートにあるのに請求シートにない/.test(result)) return '登録しないと、請求されない';
  if (/^請求の満了日が受注シートより前/.test(result)) return '延ばさないと、継続した分が請求されない';
  if (/^記入漏れの候補/.test(result)) return '決定報告があるのに受注シートにない。書かないと請求されない';
  if (/^決定報告に報告がない/.test(result)) return '受注シートが正なので、契約と請求には響かない（報告の漏れ）';
  if (/^食い違い/.test(result)) return '期間や契約の型が違うと、請求と満了の管理がずれる';
  if (/^1件の報告に受注シートが複数行/.test(result)) return '同じ受注を2行書いていると、二重の請求になる';
  return '';
}

/**
 * 決定報告と受注シートのずれ1件を見分けるキー（確認済みにしたものを、次の照合のあとも隠すため）。
 * 中身（食い違いの項目）が変われば別のキーになり、もう一度出る。
 * @param {{messageId:string, orderRow:string, company:string, result:string, notes:string}} r
 */
function decisionReviewKey(r) {
  return [r.messageId || '', r.orderRow || '', r.company || '', String(r.result || '').replace(/（.*$/, ''), r.notes || ''].join('|');
}

/**
 * 入力_要確認の対応から、キーごとのいちばん新しい対応を選び、確認済みのキーを返す。
 * @param {Array<Array>} rows [日時, 種類, キー, 対応（確認済み／戻す）, だれ, メモ]
 * @return {Object<string,{at:string, by:string}>}
 */
function resolvedReviewKeys(rows) {
  var latest = {};
  rows.forEach(function (r) {
    var at = String(r[0] || ''), key = String(r[2] || '');
    if (key && (!latest[key] || at >= latest[key].at)) latest[key] = { at: at, action: String(r[3] || ''), by: String(r[4] || '') };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { if (latest[k].action === '確認済み') out[k] = { at: latest[k].at, by: latest[k].by }; });
  return out;
}

/**
 * 要確認のもとから、人が「完了」にしたものを除いて並べる。
 * - メールの振り分け：完了にしたあとに新しいメールが来て、まだ要確認なら、また出す
 * - 決定報告・受注シートへの反映：完了にしたキーは出さない（中身が変わればキーが変わって、また出る）
 * - 決定報告の「記入漏れの候補」と同じ会社の「申込が受注シートにない」は、同じこと（受注シートに書く）なので1件にする
 * @param {{mail:Array, decisions:Array, orders:Array}} src
 * @param {Object<string,{at:string}>} resolved 完了にしたキー → いつ
 * @return {{reviews:Array<Object>, hidden:number}}
 */
function pickReviews(src, resolved) {
  var hidden = 0, out = [];
  (src.mail || []).forEach(function (x) {
    var done = resolved[x.key];
    if (done && String(done.at) >= String(x.date)) { hidden++; return; }
    out.push(x);
  });
  var missingCo = {};
  (src.decisions || []).forEach(function (x) {
    if (resolved[x.key]) { hidden++; return; }
    if (/^記入漏れの候補/.test(x.title) && x.company) missingCo[nameKey(x.company)] = true;
    out.push(x);
  });
  (src.orders || []).forEach(function (x) {
    if (resolved[x.key]) { hidden++; return; }
    if (/^申込が受注シートにない/.test(x.title) && missingCo[nameKey(x.company)]) return;
    out.push(x);
  });
  return { reviews: out, hidden: hidden };
}

/**
 * 「最近自動で動いたもの」を、スレッドごとに1件（1案件1カセット）にまとめる。
 * いちばん新しい変更を見出しにし、それまでの状態の移り変わりを chain に入れる。
 * @param {Array<Object>} entries データ_自動の記録の行 {no, at, threadId, company, subject, before, after, reason, undone}
 * @param {number} limit 出すスレッドの数
 * @return {Array<Object>} 新しい順。{no, at, threadId, company, subject, before, after, reason, undone, count, chain}
 */
function groupAutoLog(entries, limit) {
  var byThread = {}, order = [];
  entries.forEach(function (e) {
    var k = e.threadId || ('no:' + e.no);
    if (!byThread[k]) { byThread[k] = []; order.push(k); }
    byThread[k].push(e);
  });
  var cards = order.map(function (k) {
    var list = byThread[k].slice().sort(function (a, b) {
      return String(a.at).localeCompare(String(b.at)) || Number(a.no) - Number(b.no);
    });
    var last = list[list.length - 1];
    var chain = [];
    list.forEach(function (e) {
      [e.before, e.after].forEach(function (s) { if (s && chain[chain.length - 1] !== s) chain.push(s); });
    });
    return Object.assign({}, last, {
      company: list.map(function (e) { return e.company; }).filter(Boolean).pop() || '',
      count: list.length, chain: chain.slice(-5)
    });
  });
  cards.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)) || Number(b.no) - Number(a.no); });
  return cards.slice(0, limit);
}

// ---- 要確認の並び（種別ごと）と、CS の担当の振り方 ----

/** 要確認の種別の並び。 */
var REVIEW_TYPE_ORDER = ['メールの振り分け', '解約が受注シートに反映されていない', '申込が受注シートにない',
  'チャットの変更が受注シートに反映されていない', '請求の満了日が受注シートより後', '受注シートにあるのに請求シートにない',
  '請求の満了日が受注シートより前', '記入漏れの候補', '食い違い', '決定報告に報告がない', '1件の報告に受注シートが複数行'];

/** 要確認1件の種別。 */
function reviewType(x) {
  return x.kind === 'メールの振り分け' ? 'メールの振り分け' : String(x.title || '');
}

/** 要確認を種別ごと（REVIEW_TYPE_ORDER の順）に、種別の中は新しい順に並べる。 */
function sortReviews(list) {
  var rank = function (x) { var i = REVIEW_TYPE_ORDER.indexOf(reviewType(x)); return i < 0 ? REVIEW_TYPE_ORDER.length : i; };
  return list.slice().sort(function (a, b) {
    return rank(a) - rank(b) || String(b.date).localeCompare(String(a.date));
  });
}

/** 文字から決まった数を出す（同じ件はいつも同じ人に振るため）。 */
function stableHash_(s) {
  var h = 0, t = String(s || '');
  for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * 要確認に CS の担当を振る。順に：人が決めた担当 → そのスレッドの担当 → その会社の CS 担当 → 順番に割り振り。
 * どれも、担当できる CS（担当の終了日を過ぎていない人）だけ。
 * @param {Array<Object>} reviews {key, threadId, company, owner}
 * @param {string[]} csNames 担当できる CS の氏名
 * @param {Object<string,string>} companyOwner 会社の照合キー → CS の担当
 * @param {Object<string,string>} manual 要確認のキー → 人が決めた担当
 * @return {Array<Object>} reviewer, reviewerBy をつけたもの
 */
function assignReviewers(reviews, csNames, companyOwner, manual) {
  var ok = function (n) { return n && csNames.indexOf(n) >= 0; };
  var names = csNames.slice().sort();
  return reviews.map(function (x) {
    var key = x.key || x.threadId || '';
    var r = { reviewer: '', reviewerBy: '' };
    var co = companyOwner[nameKey(x.company || '')];
    if (ok(manual[key])) r = { reviewer: manual[key], reviewerBy: '人が決めた' };
    else if (ok(x.owner)) r = { reviewer: x.owner, reviewerBy: 'このスレッドの担当' };
    else if (ok(co)) r = { reviewer: co, reviewerBy: 'この会社の CS 担当' };
    else if (names.length) r = { reviewer: names[stableHash_(key) % names.length], reviewerBy: '順番に割り振り' };
    return Object.assign({}, x, r);
  });
}

/**
 * 入力_要確認の対応から、キーごとのいちばん新しい「担当」の指定。
 * @param {Array<Array>} rows [日時, 種類, キー, 対応, だれ, メモ]（対応が「担当」のときメモが担当の氏名）
 */
function reviewAssignees(rows) {
  var latest = {};
  rows.forEach(function (r) {
    if (String(r[3]) !== '担当') return;
    var at = String(r[0] || ''), key = String(r[2] || '');
    if (key && (!latest[key] || at >= latest[key].at)) latest[key] = { at: at, name: String(r[5] || '') };
  });
  var out = {};
  Object.keys(latest).forEach(function (k) { out[k] = latest[k].name; });
  return out;
}

// ---- 手順10：ヨミと契約中の画面（段階ごとの列にカードを並べる） ----

/** 'yyyy-mm-dd' → 'm/d'。 */
function md_(d) {
  var m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(d || ''));
  return m ? Number(m[1]) + '/' + Number(m[2]) : '';
}

/** カードを日付の早い順に並べる（注意のあるカードも順番は変えない）。契約中の列で使う。 */
function sortByDate_(cards) {
  return cards.sort(function (a, b) {
    return String(a.date || '9999').localeCompare(String(b.date || '9999')) || String(a.company).localeCompare(String(b.company));
  });
}

/** カードを「注意あり → 日付の早い順」に並べる。 */
function sortCards_(cards) {
  return cards.sort(function (a, b) {
    return (a.flag ? 0 : 1) - (b.flag ? 0 : 1) || String(a.date || '9999').localeCompare(String(b.date || '9999')) ||
      String(a.company).localeCompare(String(b.company));
  });
}

/**
 * ヨミの列とカード。横に広がりすぎないよう5列にまとめる。まとめた列のカードには段階の印（依頼・見積・申込・オンボ調整・オンボ）を付ける。
 *   見積（依頼・検討中） → 申込・オンボ → トライアル中 → 本契約判断中 → 失注・見送り
 * @param {Array<Object>} rows データ_ヨミの行（見出しの key の名前つき）
 * @param {Array<Object>=} quotes データ_見積の行（見出しの key の名前つき）
 * @param {number=} expireDays 見積で失注とみなす日数（列の説明に出す）
 * @param {number=} keepLostDays 失注を残す日数（列の説明に出す）
 * @return {Array<{name:string, cards:Array}>}
 */
function buildYomiColumns(rows, quotes, expireDays, keepLostDays) {
  var qcol = { name: '見積（依頼・検討中）', cards: [], hidden: 0,
               note: '「依頼」はお客様・代理店から頼まれ、まだ出していない見積もり（「既存」は今のお客様）。「見積」は出して検討中' +
                 '（契約中の会社は除く。' + (expireDays || 90) + '日動きがなければ失注として外す）' };
  var apply = { name: '申込・オンボ', cards: [], hidden: 0, note: '申込受付 → オンボの日程調整 → オンボ済み（トライアル開始前）' };
  var trial = { name: 'トライアル中', cards: [], hidden: 0 };
  var deciding = { name: YOMI_STAGE.DECIDING, cards: [], hidden: 0 };
  var qlost = { name: QUOTE_STATUS.LOST, cards: [], hidden: 0,
                note: '見積もりのあと、Zoho で失注・お断りのメール・反応なし・' + (expireDays || 90) + '日動きなし。' + (keepLostDays || 90) + '日たつと消える' };
  var reqCards = [], sentCards = [];
  (quotes || []).forEach(function (q) {
    if (q.status === QUOTE_STATUS.LOST) {
      qlost.cards.push({
        key: q.company_key, company: q.company || '（会社未特定）' + (q.domain ? q.domain : ''), agency: q.agency || '直販',
        media: '', type: '失注', line: '失注 ' + md_(q.lost_date) + (q.quote_date ? '・見積 ' + md_(q.quote_date) : ''), flag: '',
        reason: q.reason, date: q.lost_date, owner: q.owner, source: q.source, subject: q.subject, threadId: q.thread_id,
        rfc: q.rfc_message_id, zohoStage: q.zoho_stage, lostReason: q.lost_reason, lastDate: q.last_date
      });
      return;
    }
    var requested = q.status === QUOTE_STATUS.REQUESTED;
    var parts = requested ? ['依頼 ' + md_(q.request_date), '提出の目安 ' + md_(q.due)] : ['見積 ' + md_(q.quote_date)];
    if (!requested && q.last_date && q.last_date !== q.quote_date) parts.push('最後の動き ' + md_(q.last_date));
    (requested ? reqCards : sentCards).push({
      key: q.company_key, company: q.company || '（会社未特定）' + (q.domain ? q.domain : ''), agency: q.agency || '直販',
      media: '', type: requested ? '依頼' : '見積', line: parts.join('・'), flag: q.late || '', reason: q.reason,
      date: requested ? q.request_date : q.quote_date, owner: q.owner, source: q.source, subject: q.subject,
      threadId: q.thread_id, rfc: q.rfc_message_id, zohoStage: q.zoho_stage, zohoClose: q.zoho_close, lastDate: q.last_date,
      requestDate: q.request_date, due: q.due, existing: q.existing === '既存'
    });
  });
  // 依頼（まだ出していない）が上：遅れているもの・古い依頼から。その下に見積（新しいものが上）
  reqCards.sort(function (a, b) { return (a.flag ? 0 : 1) - (b.flag ? 0 : 1) || String(a.date).localeCompare(String(b.date)); });
  sentCards.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(a.company).localeCompare(String(b.company)); });
  qcol.cards = reqCards.concat(sentCards);

  var applyOrder = [YOMI_STAGE.APPLIED, YOMI_STAGE.ONBO_PLAN, YOMI_STAGE.ONBO_DONE];
  var badge = {};
  badge[YOMI_STAGE.APPLIED] = '申込'; badge[YOMI_STAGE.ONBO_PLAN] = 'オンボ調整'; badge[YOMI_STAGE.ONBO_DONE] = 'オンボ';
  badge[YOMI_STAGE.TRIAL] = 'トライ'; badge[YOMI_STAGE.DECIDING] = '判断中';
  rows.forEach(function (r) {
    var col = applyOrder.indexOf(r.stage) >= 0 ? apply : r.stage === YOMI_STAGE.TRIAL ? trial : r.stage === YOMI_STAGE.DECIDING ? deciding : null;
    if (!col) return;
    var parts = [];
    if (r.order_date) parts.push('受注 ' + md_(r.order_date));
    if (r.onbo) parts.push('オンボ ' + md_(r.onbo));
    if (r.trial_start || r.trial_end) parts.push('トライアル ' + md_(r.trial_start) + '〜' + md_(r.trial_end));
    if (r.last_contact) parts.push('前回連絡 ' + md_(r.last_contact));
    var flag = r.stuck ? '止まっている（最後の動き ' + (md_(r.last_event) || '不明') + '）' : '';
    col.cards.push({
      key: r.company_key, company: r.company, agency: r.agency || '直販', media: r.media, type: badge[r.stage], stage: r.stage,
      line: parts.join('・') || '日付の記入なし', flag: flag, reason: r.reason,
      date: r.trial_end || r.onbo || r.trial_start || r.order_date || '', orderRow: r.order_row
    });
  });
  sortCards_(apply.cards);
  // 申込・オンボは、段階の順（申込 → オンボ調整 → オンボ）にまとめる
  apply.cards.sort(function (a, b) { return applyOrder.indexOf(a.stage) - applyOrder.indexOf(b.stage); });
  sortCards_(trial.cards);
  sortCards_(deciding.cards);
  qlost.cards.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  return [qcol, apply, trial, deciding, qlost];
}

/**
 * 契約中の列とカード。急ぐものから：満了まで → 新しいお客様の開始準備（本契約）→ 既存のお客様の開始準備（延長）→ 稼働中。
 * どの列も日付の近い順（注意のあるカードも順番は変えず、⚠ で示す）。
 * 過去クライアントは入れない（別の画面。buildPastColumns）。
 * 稼働中は、いまやることが残っている会社だけ（ほかは件数だけ）。
 * @param {Array<Object>} rows データ_契約の行（見出しの key の名前つき）
 * @param {Object<string,boolean>} busyKeys やることが残っている会社の照合キー
 * @param {number} soonDays 満了が近いとみなす日数
 * @return {Array<{name:string, cards:Array, hidden:number, note:string}>}
 */
function buildContractColumns(rows, busyKeys, soonDays) {
  var expiring = CONTRACT_STAGE.EXPIRING.replace('{n}', soonDays);
  // 列の並び：0 満了まで、1 開始準備・本契約、2 開始準備・延長、3 稼働中
  var cols = [
    { name: expiring, cards: [], hidden: 0, note: '期間契約は延長するかの確認。自更は解約で終わるものだけ' },
    { name: '開始準備・本契約', cards: [], hidden: 0, note: '新しいお客様。サーバー・アカウント・オンボの準備' },
    { name: '開始準備・延長', cards: [], hidden: 0, note: '既存のお客様の次の期間' },
    { name: '稼働中', cards: [], hidden: 0, note: 'やることが残っている会社だけ' }
  ];
  rows.forEach(function (r) {
    var i, type, line, date;
    var auto = r.contract_type === CONTRACT_TYPE.AUTO;
    if (r.stage === CONTRACT_STAGE.PREPARING) {
      i = r.next_kind === '延長' ? 2 : 1;
      type = r.next_kind === '延長' ? '延長' : '本契約';
      line = '開始 ' + md_(r.next_start); date = r.next_start;
    } else if (r.stage === expiring) {
      i = 0;
      type = r.cancel_stop ? '解約' : '満了';
      line = (r.cancel_stop ? '解約で終了 ' : '満了 ') + md_(r.end) + '（残り ' + r.days_left + '日）'; date = r.end;
    } else if (r.stage === CONTRACT_STAGE.CHECK) {
      return; // 過去クライアントは別の画面（buildPastColumns）
    } else {
      i = 3; type = '稼働';
      line = r.cancel_stop ? '解約で終了 ' + md_(r.end)
        : auto && r.next_renewal ? '次の更新 ' + md_(r.next_renewal) + '（申し出 ' + md_(r.notice_by) + 'まで）'
        : auto ? '期間の定めなし（毎月更新）'
        : r.end ? '満了 ' + md_(r.end) : '満了日なし';
      date = auto && r.next_renewal ? r.next_renewal : r.end;
      if (!busyKeys[r.company_key]) { cols[3].hidden++; return; }
    }
    cols[i].cards.push(contractCard_(r, type, line, date));
  });
  cols.forEach(function (c) { sortByDate_(c.cards); });
  return cols;
}

/** 契約中・過去クライアントのカード。auto は自動更新の会社（画面で「自更」の印を付ける）。 */
function contractCard_(r, type, line, date) {
  return {
    key: r.company_key, company: r.company, agency: r.agency || '直販', media: r.media, type: type, line: line,
    flag: r.flags || '', reason: r.stage_reason, date: date || '', sources: r.sources, billingIds: r.billing_ids,
    zohoStatus: r.zoho_status, orderEnd: r.order_end, billingEnd: r.billing_end, zohoEnd: r.zoho_end, end: r.end,
    zohoNote: r.zoho_note || '', contractType: r.contract_type || CONTRACT_TYPE.UNKNOWN,
    auto: r.contract_type === CONTRACT_TYPE.AUTO, nextRenewal: r.next_renewal || '', noticeBy: r.notice_by || '',
    earliestEnd: r.earliest_end || '', cancelStop: r.cancel_stop || ''
  };
}

/**
 * 媒体の書き方をそろえる（設定_媒体の対応表）。「offerbox;doda_campus」「OfferBox、dodaキャンパス」→「OfferBox・dodaキャンパス」。
 * 大文字・小文字、空白の違いは気にしない。対応表にない書き方はそのまま出す。
 * @param {string} text
 * @param {Object<string,string>} aliases 書き方の照合の形（mediaKey）→ 画面に出す名前
 */
function normalizeMediaList(text, aliases) {
  var seen = {}, out = [];
  String(text || '').split(/[;、,，・\/]/).forEach(function (m) {
    m = cleanText(m);
    if (!m) return;
    var name = aliases[mediaKey(m)] || m;
    if (!seen[name]) { seen[name] = true; out.push(name); }
  });
  return out.join('・');
}

/** 媒体の書き方の照合の形（NFKC・小文字・空白なし）。 */
function mediaKey(s) {
  return cleanText(s).toLowerCase().replace(/\s+/g, '');
}

/**
 * 過去クライアントの列とカード。過去とみなした理由ごとに3つの列（満了日を過ぎた・読めない・Zoho にだけある）。
 * 満了日を過ぎたものは新しい順（最近終わった会社が上）。
 * @param {Array<Object>} rows データ_契約の行（見出しの key の名前つき）
 */
function buildPastColumns(rows) {
  var cols = [
    { name: '満了日を過ぎている', cards: [], hidden: 0, note: '期間契約の満了・自更の解約など。続いていないか確かめる' },
    { name: '満了日が読めない', cards: [], hidden: 0, note: '受注シートにも請求シートにも満了日がない' },
    { name: 'Zoho にだけある', cards: [], hidden: 0, note: '受注シートにも請求シートにもない' }
  ];
  rows.forEach(function (r) {
    if (r.stage !== CONTRACT_STAGE.CHECK) return;
    var i = /^Zoho/.test(r.stage_reason || '') ? 2 : (r.bucket === CONTRACT_BUCKET.UNKNOWN || !r.end) ? 1 : 0;
    var line = i === 0 ? (r.cancel_stop ? '解約で終了 ' : '満了 ') + md_(r.end) + (r.end ? '（' + r.end.slice(0, 4) + '年）' : '')
      : (r.stage_reason || r.bucket);
    var card = contractCard_(r, '過去', line, r.end || '');
    card.flag = '';
    cols[i].cards.push(card);
  });
  cols[0].cards.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  cols[1].cards.sort(function (a, b) { return String(a.company).localeCompare(String(b.company)); });
  cols[2].cards.sort(function (a, b) { return String(a.company).localeCompare(String(b.company)); });
  return cols;
}
