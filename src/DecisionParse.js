/**
 * 手順8：決定報告の投稿を受注に分解する（純粋関数）。要件定義 §17.3・§18.3。
 *
 *   【スカウタブル(for人事) 正規受注】　※再販
 *   会社名：架空商事株式会社
 *   媒体：OfferBox
 *   月額：21,000円
 *   経由：架空代理店
 *   山川用：2026年11月30日～2027年2月28日　※自動更新無し
 *
 * 見出しで受注の種類を、項目名の別名（設定_項目名の別名）で項目を読む。1つの投稿に見出しが2つあれば2件の受注。
 * 見出しの言葉と種類の対応は設定_見出しから渡す（コードに書かない）。
 */

/** 見出しの行（【…受注…】）。 */
var DECISION_HEADING_RE_ = /【[^】]*受注[^】]*】/;

/**
 * 見出しの言葉から受注の種類を決める。設定_見出しの上から順に当て、最後に当たったものを採る
 * （「正規受注」のあとに「単価UP」、「けいぞく受注」のあとに「ついか受注」のように、詳しいものを下に書く）。
 * @param {string} heading 見出しの行（】の後ろの「※再販」なども含む）
 * @param {Array<{pattern:string, type:string}>} headingRules
 */
function decisionKind(heading, headingRules) {
  var t = cleanText(heading).replace(/\s+/g, '').toLowerCase();
  var hit = '';
  headingRules.forEach(function (r) {
    if (t.indexOf(cleanText(r.pattern).replace(/\s+/g, '').toLowerCase()) >= 0) hit = r.type;
  });
  return hit;
}

/** 「2026年11月3日」を「2026/11/3」にして、期間の読み取り（findPeriods）が読める形にする。 */
function normalizeJapaneseDates_(text) {
  return cleanText(text)
    .replace(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1/$2/$3')
    .replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1/$2')
    .replace(/[(（]\s*[月火水木金土日](?:曜日?)?\s*[)）]/g, '');
}

/**
 * 1行を「項目名：値」に分ける。項目名は別名表で決める。当たらなければ null。
 * @param {Array<{field:string, alias:string}>} aliases 長い別名から順に並べたもの
 */
function decisionField_(line, aliases) {
  var t = cleanText(line).replace(/^[▪■●・\-\s]+/, '');
  for (var i = 0; i < aliases.length; i++) {
    var a = aliases[i].alias;
    if (t.indexOf(a) !== 0) continue;
    var rest = t.slice(a.length);
    var m = rest.match(/^\s*[:：]\s*(.*)$/);
    if (m) return { field: aliases[i].field, alias: a, value: m[1].trim() };
  }
  return null;
}

/** 金額（「21,000円」「1.4万円」）を数にする。読めなければ ''。 */
function amountOf_(s) {
  var t = cleanText(s).replace(/,/g, '');
  var m = t.match(/(\d+(?:\.\d+)?)\s*万/);
  if (m) return Math.round(Number(m[1]) * 10000);
  m = t.match(/(\d{3,})/);
  return m ? Number(m[1]) : '';
}

/**
 * 決定報告の投稿を受注に分ける。
 * @param {string} text 投稿の本文
 * @param {string} postedYmd 投稿日（年のない期間の年を補う）
 * @param {Object} ctx {headingRules:[{pattern,type}], aliases:[{field,alias}]}
 * @return {Array<Object>} {kind, heading, company, operator, agency, media, amount, start, end, autoRenew, onbo, resale, internal}
 */
function parseDecisionPost(text, postedYmd, ctx) {
  var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  var aliases = ctx.aliases.slice().sort(function (a, b) { return b.alias.length - a.alias.length; });
  var blocks = [], cur = null;
  lines.forEach(function (line) {
    if (DECISION_HEADING_RE_.test(line)) {
      cur = { heading: cleanText(line), lines: [] };
      blocks.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    }
  });
  var refYear = Number(String(postedYmd).slice(0, 4));
  return blocks.map(function (b) {
    var o = { kind: decisionKind(b.heading, ctx.headingRules), heading: b.heading, company: '', operator: '', agency: '',
              media: '', amount: '', start: '', end: '', autoRenew: '', onbo: '',
              resale: /再販/.test(b.heading), internal: /内部利用/.test(b.heading) };
    var periodText = [];
    b.lines.forEach(function (line) {
      var f = decisionField_(line, aliases);
      if (!f) {
        // 項目名のない行（「山川用」なしで期間だけ書いた行など）も、期間の手がかりにする
        if (/\d{1,4}[\/年]\d{1,2}/.test(line)) periodText.push(line);
        return;
      }
      var v = f.value;
      if (f.field === '会社') {
        if (!o.company) o.company = v;
      } else if (f.field === '利用企業') {
        // 「エンド：○○」か「利用形態：内部利用（エンド：○○）」のときだけ、○○を利用企業として読む。
        // 「利用形態：エンド利用、…」は内部利用ではない（会社名のまま）
        var end = f.alias === 'エンド' ? [null, v] : v.match(/エンド\s*[:：]\s*([^)）、,]+)/);
        if (end && end[1].trim()) { o.operator = o.operator || o.company; o.company = end[1].trim(); o.internal = true; }
        else if (/内部利用/.test(v)) o.internal = true;
      } else if (f.field === '代理店') {
        if (!o.agency) o.agency = v;
      } else if (f.field === '媒体') {
        o.media = v;
      } else if (f.field === '金額') {
        if (o.amount === '') o.amount = amountOf_(v);
      } else if (f.field === '期間') {
        periodText.push(v);
      } else if (f.field === 'オンボ') {
        o.onbo = v;
      }
      // 「利用期間：11/18～12/17（1ヶ月）、自動更新無し、オンボ無」のように1行に入っていることもある
      if (/オンボ\s*(無|なし|不要)/.test(v) && !o.onbo) o.onbo = 'なし';
    });
    var joined = normalizeJapaneseDates_(periodText.join(' '));
    var ps = findPeriods(joined, refYear);
    if (ps.length) { o.start = earliestStart(ps); o.end = latestEnd(ps); }
    // 「→2ヶ月延長　2027/2/21まで」：「〜まで」の日付が後なら、そこまでの延長として読む（始まりは前の終わりの翌日）
    var until = joined.match(/((?:\d{4}\/)?\d{1,2}\/\d{1,2})\s*まで/);
    if (until && o.end) {
      var u = readDate_(until[1], Number(o.end.slice(0, 4)));
      var uYmd = u ? formatYmd(u.y, u.m, u.d) : '';
      if (u && u.noYear && uYmd < o.end) uYmd = formatYmd(u.y + 1, u.m, u.d);
      if (uYmd > o.end) { o.start = addDays_(o.end, 1); o.end = uYmd; }
    }
    // 年のない日付を投稿の年で補って、投稿よりずっと前になったら翌年のこと（11月の投稿の「1/8〜」）
    if (o.start && daysBetween(o.start, postedYmd) > 90 && !/\d{4}\//.test(joined)) {
      o.start = formatYmd(Number(o.start.slice(0, 4)) + 1, Number(o.start.slice(5, 7)), Number(o.start.slice(8, 10)));
      if (o.end) o.end = formatYmd(Number(o.end.slice(0, 4)) + 1, Number(o.end.slice(5, 7)), Number(o.end.slice(8, 10)));
    }
    var renew = autoRenewOf(b.lines.join(' '));
    o.autoRenew = renew === null ? '' : (renew ? 'あり' : 'なし');
    // 運用者が書かれていて会社名がないときは、運用者を会社とする（内部利用のエンドが別に書かれていれば上で置き換わる）
    o.company = parseCompanyCell(o.company).company || cleanText(o.company);
    o.operator = o.operator ? (parseCompanyCell(o.operator).company || cleanText(o.operator)) : '';
    return o;
  });
}

/**
 * 同じ会社・同じ種類の受注が短い間に2回報告されたら、後のものだけを残す（訂正の再投稿、「前回の決定報告」の貼り直し）。
 * @param {Array<Object>} decisions 投稿の古い順
 * @param {number} days 何日以内の再報告を同じ受注とみなすか
 * @return {Array<Object>} 各受注に superseded（後の投稿で置き換わった）を付けたもの
 */
function markReposts(decisions, days) {
  return decisions.map(function (d, i) {
    var k = nameKey(d.company);
    var later = decisions.slice(i + 1).filter(function (x) {
      // 同じ投稿の中の2件目（1つの投稿で2つの受注）は再報告ではない
      if (x.messageId && x.messageId === d.messageId) return false;
      return x.kind === d.kind && nameKey(x.company) === k && k &&
        daysBetween(String(d.posted).slice(0, 10), String(x.posted).slice(0, 10)) <= days;
    })[0];
    return Object.assign({}, d, { superseded: later ? later.posted : '' });
  });
}

/**
 * あとの投稿（スレッドの返信を含む）で取り消された受注に印をつける。
 * 例：「先ほどトライアル受注上げた株式会社キャパ様ですが、…トライアル無しになりました。Orders削除をお願いいたします」
 * @param {Array<Object>} decisions
 * @param {Array<{posted:string, text:string}>} posts すべての投稿
 * @param {string[]} cancelWords 取り消しの言葉（設定_全般）
 * @param {number} days 投稿から何日以内の取り消しを見るか
 */
function markCancellations(decisions, posts, cancelWords, days) {
  return decisions.map(function (d) {
    var k = nameKey(d.company);
    var day = String(d.posted).slice(0, 10);
    var hit = k && posts.filter(function (p) {
      if (String(p.posted) <= String(d.posted)) return false;
      if (daysBetween(day, String(p.posted).slice(0, 10)) > days) return false;
      if (DECISION_HEADING_RE_.test(p.text)) return false; // 新しい受注報告は取り消しではない
      return nameKey(p.text).indexOf(k) >= 0 && firstHit_(p.text, cancelWords);
    })[0];
    return Object.assign({}, d, { cancelled: hit ? hit.posted : '' });
  });
}

/**
 * 決定報告の受注と受注シートを照合する（§18.2）。受注シートを正とし、ずれは「確認してください」として出す。
 * 日付の差が小さい組から順に結び付ける。
 * @param {Array<Object>} decisions markReposts・markCancellations を通したもの
 * @param {Array<Object>} orders データ_受注の行 {row, date, kind, company, key, start, end, autoRenew(true/false)}
 * @param {{before:number, after:number}} win 投稿日から何日前〜何日後の受注シートの行を同じ受注とみなすか
 * @param {{today:string, applyDays:number, holidays:string[]}=} wait 記入を待つ日数（投稿から applyDays 営業日までは記入漏れにしない）
 * @param {{dateSlack:number, ignore:string[]}=} tol 食い違いにしない違い。dateSlack：開始日・終了日のずれがこの日数までなら見逃す。
 *   ignore：食い違いにしない項目（「新規か継続か」など。契約の期間や請求に響かないもの）。見逃した違いは minor（参考）に残す
 * @return {{rows:Array<Object>, sheetOnly:Array<Object>, extraRows:Array<Object>}} rows の各行に notes（食い違い）と minor（参考）
 */
function matchDecisions(decisions, orders, win, wait, tol) {
  tol = tol || {};
  var slack = Number(tol.dateSlack || 0), ignore = tol.ignore || [];
  var live = decisions.filter(function (d) { return d.kind && d.kind !== '取り込まない' && !d.superseded && !d.cancelled; });
  var keysOf = function (d) { return [nameKey(d.company), nameKey(d.operator)].filter(function (k) { return k; }); };
  var pairs = [];
  live.forEach(function (d, i) {
    var day = String(d.posted).slice(0, 10), keys = keysOf(d);
    orders.forEach(function (o) {
      var diff = daysBetween(day, o.date);
      if (diff < -win.before || diff > win.after) return;
      var exact = keys.indexOf(o.key) >= 0;
      var loose = !exact && keys.some(function (k) {
        return k.length >= 3 && o.key.length >= 3 && (o.key.indexOf(k) >= 0 || k.indexOf(o.key) >= 0);
      });
      // 同じ会社の受注が複数あるときは、期間が合う組を先に結び付ける
      var periodGap = (d.start && o.start && d.start !== o.start ? 0.5 : 0) + (d.end && o.end && d.end !== o.end ? 0.5 : 0);
      if (exact || loose) pairs.push({ i: i, o: o, score: Math.abs(diff) + (exact ? 0 : 100) + periodGap });
    });
  });
  pairs.sort(function (a, b) { return a.score - b.score || a.i - b.i; });
  var byDecision = {}, usedRow = {};
  pairs.forEach(function (p) {
    if (byDecision[p.i] || usedRow[p.o.row]) return;
    byDecision[p.i] = p.o; usedRow[p.o.row] = true;
  });

  var rows = decisions.map(function (d) {
    var r = Object.assign({}, d, { orderRow: '', notes: [], minor: [] });
    var note = function (field, text, small) { (small || ignore.indexOf(field) >= 0 ? r.minor : r.notes).push(field + '：' + text); };
    if (!d.kind || d.kind === '取り込まない') { r.result = '対象外'; return r; }
    if (d.superseded) { r.result = '再報告で置き換わった（' + d.superseded + '）'; return r; }
    if (d.cancelled) { r.result = '取り消し（' + d.cancelled + ' の投稿）'; return r; }
    var o = byDecision[live.indexOf(d)];
    if (!o) {
      // 同じ会社・同じ期間の別の報告（訂正の投稿・「ついか」の報告など）が受注シートの行と合っていれば、同じ受注
      var twin = d.start && d.end && live.filter(function (x, j) {
        return x !== d && byDecision[j] && x.start === d.start && x.end === d.end &&
          keysOf(x).some(function (k) { return keysOf(d).indexOf(k) >= 0; });
      })[0];
      if (twin) {
        r.orderRow = byDecision[live.indexOf(twin)].row;
        r.result = '同じ受注の別の報告と合っている（' + twin.posted + ' の報告）';
        return r;
      }
      var due = wait && wait.today ? addBusinessDays(String(d.posted).slice(0, 10), wait.applyDays || 2, wait.holidays || []) : '';
      if (due && wait.today < due) { r.result = '受注シートへの記入待ち（' + due + ' まで）'; return r; }
      r.result = '記入漏れの候補（決定報告にあり、受注シートにない）';
      return r;
    }
    r.orderRow = o.row;
    var near = function (x, y) { return Math.abs(daysBetween(x, y)) <= slack; };
    if (d.start && o.start && d.start !== o.start) note('開始日', '決定報告 ' + d.start + '／受注シート ' + o.start, near(d.start, o.start));
    if (d.end && o.end && d.end !== o.end) note('終了日', '決定報告 ' + d.end + '／受注シート ' + o.end, near(d.end, o.end));
    var chatNew = d.kind === '本契約', chatCont = d.kind === '延長' || d.kind === '延長の候補';
    if (o.kind !== 'トライアル' && ((chatNew && o.kind === '延長') || (chatCont && o.kind === '本契約'))) {
      note('新規か継続か', '決定報告 ' + d.kind + '／受注シート ' + o.kind);
    }
    // 自動更新か期間契約か（受注シートの「自動更新」を正とする）。決定報告に書いてあるときだけ比べる
    if (d.autoRenew && typeof o.autoRenew === 'boolean' && (d.autoRenew === 'あり') !== o.autoRenew) {
      note('自動更新', '決定報告 ' + d.autoRenew + '／受注シート ' + (o.autoRenew ? 'あり' : 'なし'));
    }
    if ((d.kind === 'トライアル') !== (o.kind === 'トライアル')) note('トライアルか', '決定報告 ' + d.kind + '／受注シート ' + o.kind);
    r.result = r.notes.length ? '食い違い' : '一致';
    return r;
  });

  var days = live.map(function (d) { return String(d.posted).slice(0, 10); }).sort();
  var first = days[0], last = days[days.length - 1];
  var inRange = !days.length ? [] : orders.filter(function (o) { return !usedRow[o.row] && o.date >= first && o.date <= last; });
  // 結び付いた報告と同じ会社の残りの行は「1件の報告に受注シートが複数行」（けいぞく＋ついか、期間の分割など）
  // （同じ会社でも、報告から日が離れた受注は別の受注なので「報告がない」のほう）
  var reportedDays = {};
  live.forEach(function (d, i) {
    if (byDecision[i]) keysOf(d).forEach(function (k) { (reportedDays[k] = reportedDays[k] || []).push(String(d.posted).slice(0, 10)); });
  });
  var isExtra = function (o) {
    return (reportedDays[o.key] || []).some(function (day) {
      var diff = daysBetween(day, o.date);
      return diff >= -win.before && diff <= win.after;
    });
  };
  return {
    rows: rows,
    extraRows: inRange.filter(isExtra),
    sheetOnly: inRange.filter(function (o) { return !isExtra(o); })
  };
}
