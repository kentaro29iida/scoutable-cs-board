/**
 * 手順7：やること（メールのスレッドごと）の状態を自動で進める（純粋関数）。要件定義 §20.3。
 *
 *   こちらが返信し、契約に関わるお願い・質問がある   → 先方待ち（担当は返信した人）
 *     （見積・申込・継続・解約・請求など。設定_振り分けの「契約に関わる言葉（区分）」。contractHitOf）
 *   こちらが返信し、返事を待つだけのお願いがある     → 先方待ち（追いかけにはしない。日程調整など。
 *     設定_振り分けの「返事を待つだけの言葉（区分）」。waitOnlyHitOf）
 *   こちらが返信し、契約に関わらないお願いがある     → 完了（返事は待たない。返事が来たら、また対応中として出る）
 *   こちらが返信し、お願い・質問がない（承知・御礼）  → 完了
 *   「調査いたします」などと返信した                 → 社内待ち
 *   先方がお礼・承知だけで返した（依頼なし）         → 完了
 *   先方待ちのまま N 営業日たった                   → 追いかけ（対応一覧に戻す）
 *   先方待ち・追いかけ・LP のフォームのあと、申込・解約申請の知らせが届いた、受注シートに受注が入った → 完了
 *   先方から依頼が来た                             → 未着手（だれも返信していない）／対応中（前に返信した人がいる）
 *   フォームの通知（LP・お問い合わせ）に返信がなくても、同じ会社にこちらから別のメールを送っていれば → 完了
 *   お問い合わせフォーム（Tayori など。返信はフォームの画面）は、N 営業日たったら → 完了の候補
 *
 * 「こちら」は CS・セールス、または社内の人がお客様あて（外部のドメインが入っている）に送ったメール。
 * お客様とのやり取りがあるスレッドでは、社内だけに送ったメモ・転送は数えない。
 * 人が状態を変えたとき（画面の操作や「元に戻す」）は、そのあと新しいメールが来るまで人の決めた状態を優先する。
 * ルールの言葉（完了の候補・社内待ち・依頼の言葉・先方へのお願いの言葉）は設定_振り分けから渡す。
 */

var TODO_STATE = {
  NEW: '未着手',
  DOING: '対応中',
  WAIT_CLIENT: '先方待ち',
  WAIT_INTERNAL: '社内待ち',
  FOLLOW: '追いかけ',
  DONE_CANDIDATE: '完了の候補',
  DONE: '完了'
};

/** 'yyyy-MM-dd' の曜日（0=日曜）。 */
function weekday_(ymd) {
  var p = ymd.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

/** 営業日か（土日と、休業日の一覧にある日は休み）。 */
function isBusinessDay(ymd, holidays) {
  var w = weekday_(ymd);
  return w !== 0 && w !== 6 && (holidays || []).indexOf(ymd) < 0;
}

/** ymd から n 営業日後の日（ymd の翌日から数える）。 */
function addBusinessDays(ymd, n, holidays) {
  var d = ymd, count = 0;
  while (count < n) {
    d = addDays_(d, 1);
    if (isBusinessDay(d, holidays)) count++;
  }
  return d;
}

/**
 * 先方のメールが、お礼・承知だけで終わっているか（依頼や質問を含まないか）。
 * @param {string} text 抜粋
 * @param {string[]} closeWords 完了の候補の言葉（ありがとうございました、承知しました など）
 * @param {string[]} requestWords 依頼の言葉（？、ください、いただけ、でしょうか など）
 * @return {string} 当たった完了の言葉（依頼を含むか、どれにも当たらなければ ''）
 */
function closingWordOf(text, closeWords, requestWords) {
  var close = firstHit_(text, closeWords);
  if (!close) return '';
  return firstHit_(text, requestWords) ? '' : close;
}

/**
 * こちらのメールに、先方へのお願い・質問があるか。決まり文句（「ご不明な点がございましたらご連絡ください」など）は除いて見る。
 * 自分の書いた部分（own_text）があればそれを、なければ抜粋を見る。抜粋が途中で切れていて当たらなければ、
 * 最後のほうにお願いがあるかもしれないので、お願いありとみなす（先方待ちのまま）。
 * @return {string} 当たったお願いの言葉。お願いがなければ ''
 */
function askWordOf(m, askWords, notAskWords) {
  var text = String(m.ownText || m.excerpt || '');
  (notAskWords || []).forEach(function (w) { if (w) text = text.split(w).join(' '); });
  var hit = firstHit_(text, askWords || []);
  if (hit) return hit;
  if (!m.ownText && /…$/.test(String(m.excerpt || ''))) return '（抜粋が途中で切れている）';
  return '';
}

/**
 * こちらのメールが、契約に関わる連絡か。返事を待って追いかけるのは、契約に関わるお願いだけ
 * （ほかのお願いは待たない。返事が来たら、また出る）。
 * 設定_振り分けの「契約に関わる言葉（見積・申込）」「契約に関わる言葉（継続・解約）」のように、
 * 種類の名前の（ ）に区分の呼び名を書く（呼び名は画面の「〇〇の返事をもらうまで」に出る）。区分ごと行を消せば、その区分は待たなくなる。
 * お礼や控えの言い回し（「継続利用開始となります」など。「契約に関わらない言い回し」）は除いてから見る。
 * 「契約に関わる言葉…」が1つも設定されていなければ、どのお願いも待つ（前の動き。all = true）。
 * @param {Object} m こちらのメッセージ {ownText, excerpt}
 * @param {Object<string,string[]>} R routeRulesFrom の結果
 * @param {string} ask 当たったお願いの言葉
 * @return {?{word:string, label:string, all:boolean}} 契約に関わらなければ null
 */
function contractHitOf(m, R, ask) {
  var kinds = Object.keys(R || {}).filter(function (k) { return k.indexOf('契約に関わる言葉') === 0; });
  if (!kinds.length) return { word: ask || '', label: '', all: true };
  var text = String(m.ownText || m.excerpt || '');
  (R['契約に関わらない言い回し'] || []).forEach(function (w) { if (w) text = text.split(w).join(' '); });
  for (var i = 0; i < kinds.length; i++) {
    var hit = firstHit_(text, R[kinds[i]]);
    if (hit) return { word: hit, label: (/（(.+)）\s*$/.exec(kinds[i]) || [])[1] || '', all: false };
  }
  return null;
}

/**
 * こちらのメールが、返事を待つだけの連絡か（日程調整のお願いなど）。契約には関わらないが、返事が来るまで先方待ちに出す。
 * 日数がたっても追いかけにはしない。
 * 設定_振り分けの「返事を待つだけの言葉（日程調整）」のように、種類の名前の（ ）に区分の呼び名を書く。行を消せば待たなくなる。
 * @param {Object} m こちらのメッセージ {ownText, excerpt}
 * @param {Object<string,string[]>} R routeRulesFrom の結果
 * @return {?{word:string, label:string}} 当たらなければ null
 */
function waitOnlyHitOf(m, R) {
  var kinds = Object.keys(R || {}).filter(function (k) { return k.indexOf('返事を待つだけの言葉') === 0; });
  var text = String(m.ownText || m.excerpt || '');
  for (var i = 0; i < kinds.length; i++) {
    var hit = firstHit_(text, R[kinds[i]]);
    if (hit) return { word: hit, label: (/（(.+)）\s*$/.exec(kinds[i]) || [])[1] || '' };
  }
  return null;
}

/**
 * スレッドのメッセージから、ルールで決まる状態を出す。
 * @param {Array<Object>} list スレッドのメッセージ（除外したものを除く、古い順）{date, fromEmail, fromKind, excerpt, ownText, externalDomains}
 * @param {Object} ctx {rules, members, followDays, holidays, today('yyyy-MM-dd'),
 *   oursSentAfter: function(日時):?{date, subject}（同じ会社にこちらから送ったメールのうち、その日時より後のもの）}
 * @return {{state:string, owner:string, since:string, reason:string, followOn:string, waitOnly:(boolean|undefined)}}
 *   waitOnly：返事を待つだけの先方待ち（追いかけにしない。followOn は ''）
 */
function ruleState(list, ctx) {
  var R = ctx.rules;
  var hasExt = function (m) { return !!String(m.externalDomains || '').trim(); };
  // こちら：CS とセールス、または社内の人がお客様あてに送ったもの。社内のほかの人からの連絡（管理者からの不達の知らせなど）は依頼として扱う
  var isMap = function (m) {
    return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || (m.fromKind === SENDER_KIND.INTERNAL && hasExt(m));
  };
  // お客様とのやり取りがあるスレッドでは、こちらが社内だけに送ったメモ・転送（「CS 向けに転送します」）は数えない
  if (list.some(hasExt)) list = list.filter(function (m) { return !(isMap(m) && !hasExt(m)); });
  var last = list[list.length - 1];
  if (!last) return { state: TODO_STATE.NEW, owner: '', since: '', reason: 'メッセージなし', followOn: '' };
  var ownerOf = function (m) {
    var mem = ctx.members.filter(function (x) { return x.email === String(m.fromEmail).toLowerCase(); })[0];
    if (mem) return mem.name;
    return csNameFromText(m.excerpt, R['CSの署名'], ctx.members.filter(function (x) { return x.role === 'CS'; }));
  };
  var lastMap = list.filter(isMap).pop();
  var owner = lastMap ? ownerOf(lastMap) : '';
  var day = String(last.date).slice(0, 10);

  if (isMap(last)) {
    var internalWord = firstHit_(last.excerpt, R['社内待ち']);
    if (internalWord) {
      return { state: TODO_STATE.WAIT_INTERNAL, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが「' + internalWord + '」と返信（' + last.date + '）' };
    }
    var ask = askWordOf(last, R['先方へのお願いの言葉'], R['お願いにしない言葉']);
    if (!ask) {
      return { state: TODO_STATE.DONE, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが返信し、先方へのお願いや質問がない（' + last.date + '）' };
    }
    // 返事を待って追いかけるのは、契約に関わるお願いだけ。ほかのお願いは待たない（返事が来たら、また対応中として出る）
    var contract = contractHitOf(last, R, ask);
    if (!contract) {
      // 日程調整のお願いなど：返事が来るまで先方待ちに出すが、追いかけにはしない
      var waitOnly = waitOnlyHitOf(last, R);
      if (waitOnly) {
        return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: '', waitOnly: true,
                 reason: (waitOnly.label ? '「' + waitOnly.label + '」' : 'お願い') + 'の返事待ち（「' + waitOnly.word + '」。' +
                   last.date + ' に連絡）。追いかけにはしない' };
      }
      return { state: TODO_STATE.DONE, owner: owner, since: last.date, followOn: '',
               reason: 'こちらが連絡（お願いは「' + ask + '」。' + last.date + '）。契約に関わらないので、返事は待たない' };
    }
    var followOn = addBusinessDays(day, ctx.followDays, ctx.holidays);
    if (contract.all) {
      // 「契約に関わる言葉」の設定がないとき：どのお願いも待つ（前の動き）
      if (ctx.today >= followOn) {
        return { state: TODO_STATE.FOLLOW, owner: owner, since: last.date, followOn: followOn,
                 reason: last.date + ' に返信（「' + ask + '」）してから ' + ctx.followDays + '営業日、先方の返信がない' };
      }
      return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: followOn,
               reason: 'こちらが返信（「' + ask + '」。' + last.date + '）。' + followOn + ' まで返信がなければ追いかけ' };
    }
    var what = '契約に関わる連絡（' + (contract.label ? contract.label + '：' : '') + '「' + contract.word + '」）';
    if (ctx.today >= followOn) {
      return { state: TODO_STATE.FOLLOW, owner: owner, since: last.date, followOn: followOn,
               reason: what + 'に、' + ctx.followDays + '営業日返事がない（' + last.date + ' に連絡）' };
    }
    return { state: TODO_STATE.WAIT_CLIENT, owner: owner, since: last.date, followOn: followOn,
             reason: what + 'の返事待ち（' + last.date + ' に連絡）。' + followOn + ' まで返事がなければ追いかけ' };
  }

  // 最後が先方
  var close = closingWordOf(last.excerpt, R['完了の候補'], R['依頼の言葉']);
  if (close) {
    return { state: TODO_STATE.DONE, owner: owner, since: last.date, followOn: '',
             reason: '先方が「' + close + '」で返信し、依頼や質問がない（' + last.date + '）' };
  }
  // フォームの通知（LP・お問い合わせ）：返信は別のメールやフォームの画面でするので、スレッドには返信がない
  var csForm = addressIn_(last.fromEmail, R['CSへ（送信元）']);
  var salesForm = addressIn_(last.fromEmail, R['セールスへ（送信元）']);
  if ((csForm || salesForm) && !lastMap) {
    var other = ctx.oursSentAfter ? ctx.oursSentAfter(last.date) : null;
    if (other) {
      return { state: TODO_STATE.DONE, owner: other.owner || owner, since: other.date, followOn: '',
               reason: 'フォームの通知のあと、同じ会社に別のメールで連絡済み（' + other.date + '「' + String(other.subject).slice(0, 40) + '」）' };
    }
    if (csForm) {
      var formDue = addBusinessDays(day, ctx.followDays, ctx.holidays);
      if (ctx.today >= formDue) {
        return { state: TODO_STATE.DONE_CANDIDATE, owner: owner, since: last.date, followOn: '',
                 reason: 'お問い合わせフォームの問い合わせ（返信はフォームの画面）から ' + ctx.followDays + '営業日たった。返信済みなら完了に' };
      }
      return { state: TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
               reason: 'お問い合わせフォームの問い合わせ（' + last.date + '）。返信はフォームの画面で' };
    }
  }
  if (salesForm && !lastMap) {
    return { state: TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
             reason: 'フォームから申込・問い合わせ（' + last.date + '）。お客様への連絡がまだ' };
  }
  var from = last.fromKind === SENDER_KIND.INTERNAL ? '社内から連絡' : '先方から連絡';
  return { state: lastMap ? TODO_STATE.DOING : TODO_STATE.NEW, owner: owner, since: last.date, followOn: '',
           reason: from + '（' + last.date + '）' + (lastMap ? '。前に ' + (owner || 'こちら') + ' が返信している' : '') };
}

/** 別のスレッドで、その日時より後のいちばん早いやり取り（なければ null）。 */
function laterTalk_(talks, threadId, since) {
  return (talks || []).filter(function (x) { return x.threadId !== threadId && String(x.date) > String(since); })
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })[0] || null;
}

/**
 * 人が決めた状態（画面の操作・元に戻す）を当てる。人が決めたあとに新しいメールが来ていなければ、人の状態を使う。
 * 人が「先方待ち」にしたものも、決めた日から追いかけの日数が過ぎたら「追いかけ」に戻す（ctx があるとき）。
 * @param {Object} rule ruleState の結果
 * @param {?{state:string, at:string, by:string}} manual いちばん新しい人の操作
 * @param {string} lastMessageDate スレッドの最後のメッセージの日時
 * @param {Object=} ctx ruleState の ctx（followDays, holidays, today）
 */
function effectiveState(rule, manual, lastMessageDate, ctx) {
  if (manual && manual.state && String(manual.at) >= String(lastMessageDate)) {
    var who = manual.by || '人';
    if (manual.state === TODO_STATE.WAIT_CLIENT && ctx) {
      var followOn = addBusinessDays(String(manual.at).slice(0, 10), ctx.followDays, ctx.holidays);
      if (ctx.today >= followOn) {
        return { state: TODO_STATE.FOLLOW, owner: rule.owner, since: manual.at, followOn: followOn,
                 reason: who + ' が「先方待ち」にしてから ' + ctx.followDays + '営業日、先方の返信がない' };
      }
      return { state: manual.state, owner: rule.owner, since: manual.at, followOn: followOn, manual: true,
               reason: who + ' が「先方待ち」にした（' + manual.at + '）。' + followOn + ' まで返信がなければ追いかけ' };
    }
    return { state: manual.state, owner: rule.owner, since: manual.at, followOn: '',
             reason: who + ' が「' + manual.state + '」にした（' + manual.at + '）', manual: true };
  }
  return rule;
}

/**
 * データ_やることの行に、そのあとに人が画面で決めた状態を重ねる（タブを作り直さずに、押した結果をすぐ画面に出すため）。
 * 次にやることを作り直したときと同じ結果になる（effectiveState と同じ決まり）。人が決めたあとに新しいメールが来ていれば、重ねない。
 * @param {Array<Object>} todos {threadId, state, owner, since, followOn, reason, lastDate, manual}
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {Object} ctx {followDays, holidays, today}
 * @return {Array<Object>} 重ねたあとの行（元の行は変えない）
 */
function applyManualStates(todos, manual, ctx) {
  return todos.map(function (t) {
    var m = manual[t.threadId];
    if (!m) return t;
    var rule = { state: t.state, owner: t.owner, since: t.since, followOn: t.followOn, reason: t.reason };
    var chat = String(t.threadId).indexOf(CHAT_TODO_PREFIX) === 0;
    var eff = chat ? effectiveState(rule, m, t.lastDate) : effectiveState(rule, m, t.lastDate, ctx);
    if (eff === rule) return t;
    return Object.assign({}, t, { state: eff.state, since: eff.since, followOn: eff.followOn || '', reason: eff.reason, manual: !!eff.manual });
  });
}

/**
 * やることの一覧を作り、前回から自動で変わったものを記録用に返す。
 * @param {Array<Object>} routed データ_振り分けの行 {threadId, subject, route, company, owner, lastDate, excerpt, fixed}
 * @param {Object<string,Array<Object>>} msgsByThread スレッドID → メッセージ（古い順、除外なし）。
 *   companyHints（会社名の手がかり。「、」区切り）があれば、日程の予約の通知がどの会社のものかを見るのに使う
 * @param {Object<string,Object>} prev 前回のやること（スレッドID → {state}）
 * @param {Object<string,Object>} manual スレッドID → いちばん新しい人の操作 {state, at, by}
 * @param {Object} ctx ruleState の ctx と同じ（oursSentAfter はここで作る）。
 *   orderDates: 会社の照合キー → 受注シートの受注日の一覧（あれば、契約の返事待ち・LP のフォームを受注で決着にする）
 * @return {{todos:Array<Object>, changes:Array<Object>}}
 */
function buildTodos(routed, msgsByThread, prev, manual, ctx) {
  var skip = [ROUTE.NONE, ROUTE.APPLY]; // 申込はヨミ・契約中で扱い、対応不要はやることにしない
  var todos = [], changes = [];
  // 会社ごとに、こちらからお客様あてに送ったメール（フォームの通知に別のメールで返したかを見るため）
  var sentByCompany = {};
  routed.forEach(function (r) {
    var key = nameKey(r.company || '');
    if (!key) return;
    (msgsByThread[r.threadId] || []).forEach(function (m) {
      var ours = m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
      if (ours && String(m.externalDomains || '').trim()) {
        (sentByCompany[key] = sentByCompany[key] || []).push({ date: m.date, subject: m.subject || r.subject, owner: '' });
      }
    });
  });
  // 会社と行き先ごとに、お客様とのやり取り（先方から・こちらからお客様あて）があったメール
  var talkByCompanyRoute = {};
  routed.forEach(function (r) {
    var key = nameKey(r.company || '');
    if (!key || skip.indexOf(r.route) >= 0) return;
    (msgsByThread[r.threadId] || []).forEach(function (m) {
      var ours = m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
      if (m.fromKind === SENDER_KIND.EXTERNAL || (ours && String(m.externalDomains || '').trim())) {
        (talkByCompanyRoute[key + '|' + r.route] = talkByCompanyRoute[key + '|' + r.route] || [])
          .push({ threadId: r.threadId, date: m.date, subject: m.subject || r.subject, fromUs: ours });
      }
    });
  });
  // 会社ごとの、申込・解約申請の知らせ（申込受付のスレッドと、「解約申請の件名」のスレッド）。契約の返事待ちは、これが来たら決着
  var settledByCompany = {};
  routed.forEach(function (r) {
    var key = nameKey(r.company || '');
    if (!key || !r.lastDate) return;
    var kind = r.route === ROUTE.APPLY ? '申込' : firstHit_(r.subject, (ctx.rules || {})['解約申請の件名'] || []) ? '休止・解約の申請' : '';
    if (kind) (settledByCompany[key] = settledByCompany[key] || []).push({ threadId: r.threadId, date: r.lastDate, subject: r.subject, kind: kind });
  });
  // 会社ごとの、日程の予約の通知（予約ツールからの知らせ。設定_振り分けの「日程の予約の通知（送信元）」）。
  // 日程調整の返事待ちは、お客様が予約ツールで予約すると返信が来ないので、この通知が届いたら決着にする
  // どの会社の予約かは、通知の文面の会社名（会社名の手がかり。法人格のない書き方や代理店の名前も含む）と、振り分けの会社で見る
  var bookedByCompany = {};
  var bookingFrom = (ctx.rules || {})['日程の予約の通知（送信元）'] || [];
  if (bookingFrom.length) {
    routed.forEach(function (r) {
      (msgsByThread[r.threadId] || []).forEach(function (m) {
        if (!addressIn_(m.fromEmail, bookingFrom)) return;
        var keys = {};
        [r.company].concat(String(m.companyHints || '').split('、')).forEach(function (n) { var k = nameKey(n || ''); if (k) keys[k] = true; });
        Object.keys(keys).forEach(function (k) {
          (bookedByCompany[k] = bookedByCompany[k] || []).push({ threadId: r.threadId, date: m.date, subject: m.subject || r.subject });
        });
      });
    });
  }
  routed.forEach(function (r) {
    if (skip.indexOf(r.route) >= 0) return;
    var list = msgsByThread[r.threadId] || [];
    var key = nameKey(r.company || '');
    var rule = ruleState(list, Object.assign({}, ctx, {
      oursSentAfter: function (date) {
        return ((key && sentByCompany[key]) || []).filter(function (x) { return x.date > date; })
          .sort(function (a, b) { return a.date.localeCompare(b.date); })[0] || null;
      }
    }));
    // 先方待ち・追いかけでも、同じ会社と同じ行き先（CS 同士・セールス同士）の別のスレッドで、あとからやり取りがあれば完了
    // （見積書の送り直し、別のスレッドでの先方の返事など。話はそちらで続いている）
    // 契約の返事待ちと、LP のフォームの申込・問い合わせは、そのあと受注シートに受注（トライアルを含む）が入っていれば決着
    // 返事を待つだけの先方待ち（日程調整など）は、受注や申込では決着にしない（日程は別の話）。予約の通知が届いたら決着
    var waitOnly = !!rule.waitOnly;
    if (key && waitOnly) {
      var booked = laterTalk_(bookedByCompany[key], r.threadId, rule.since);
      if (booked) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: booked.date, followOn: '',
                 reason: 'そのあと日程の予約の通知が届いた（' + booked.date + '「' + String(booked.subject).slice(0, 40) + '」）' };
      }
    }
    var waitingReply = !waitOnly && (rule.state === TODO_STATE.WAIT_CLIENT || rule.state === TODO_STATE.FOLLOW);
    if (key && (waitingReply || /^フォームから申込・問い合わせ/.test(rule.reason))) {
      var sinceDay = String(rule.since).slice(0, 10);
      var ordered = ((ctx.orderDates || {})[key] || []).filter(function (d) { return d && d >= sinceDay; }).sort()[0];
      if (ordered) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: rule.since, followOn: '',
                 reason: 'そのあと受注シートに受注が入った（' + ordered + '）' };
      }
    }
    if (key && (rule.state === TODO_STATE.WAIT_CLIENT || rule.state === TODO_STATE.FOLLOW)) {
      var settled = waitOnly ? null : laterTalk_(settledByCompany[key], r.threadId, rule.since);
      var later = laterTalk_(talkByCompanyRoute[key + '|' + r.route], r.threadId, rule.since);
      if (settled) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: settled.date, followOn: '',
                 reason: 'そのあと' + settled.kind + 'が届いた（' + settled.date + '「' + String(settled.subject).slice(0, 40) + '」）' };
      } else if (later) {
        rule = { state: TODO_STATE.DONE, owner: rule.owner, since: later.date, followOn: '',
                 reason: 'あとから同じ会社と別のスレッドでやり取りがあった（' + later.date + (later.fromUs ? ' こちらから' : ' 先方から') +
                   '「' + String(later.subject).slice(0, 40) + '」）' };
      }
    }
    var eff = effectiveState(rule, manual[r.threadId], r.lastDate, ctx);
    // 担当を人が直していれば、それを使う
    var ownerFixed = /担当/.test(r.fixed || '');
    var before = prev[r.threadId] ? prev[r.threadId].state : '';
    var todo = {
      threadId: r.threadId, route: r.route, state: eff.state, owner: ownerFixed ? r.owner : (eff.owner || r.owner || ''),
      company: r.company, subject: r.subject, since: eff.since, followOn: eff.followOn || '',
      reason: eff.reason, lastDate: r.lastDate, excerpt: r.excerpt, manual: !!eff.manual
    };
    todos.push(todo);
    // 人が決めた状態のままなら、自動の変更ではないので記録しない
    if (!eff.manual && before !== eff.state) {
      changes.push({ threadId: r.threadId, company: r.company, subject: r.subject, before: before, after: eff.state, reason: eff.reason });
    }
  });
  var order = [TODO_STATE.FOLLOW, TODO_STATE.NEW, TODO_STATE.DOING, TODO_STATE.DONE_CANDIDATE,
               TODO_STATE.WAIT_INTERNAL, TODO_STATE.WAIT_CLIENT, TODO_STATE.DONE];
  todos.sort(function (a, b) {
    return order.indexOf(a.state) - order.indexOf(b.state) || String(b.lastDate).localeCompare(String(a.lastDate));
  });
  return { todos: todos, changes: changes };
}
