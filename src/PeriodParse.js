/**
 * 契約期間の読み取り（純粋関数）。
 * 請求シートの会社名欄・Zoho 取引先の「契約内容」に自由に書かれた期間を拾う。要件定義 §19.2。
 *
 * 拾える書き方の例：
 *   2026/12/1～2027/5/31、26/10/8~27/10/2、26/9/29~12/27（終わりの年の省略）、
 *   2026/11/13〜2026/12/12、26/4/16~27/1/15、2026/09/04～2026/10/3
 */

var RANGE_SEP_ = '\\s*[～〜~\\-−–]\\s*';
var DATE_PART_ = '(\\d{2,4}/\\d{1,2}/\\d{1,2}|\\d{1,2}/\\d{1,2})';
// 始まり ～ (終わりの日付 | Nヶ月 | なし)
var PERIOD_RE_ = new RegExp('(?<!\\d)(?<!\\d/)' + DATE_PART_ + RANGE_SEP_ +
  '(?:' + DATE_PART_ + '|(\\d{1,2})\\s*[ヶかカケヵ]月|)', 'g');

/** 'yyyy-mm-dd' にそろえる。 */
function formatYmd(y, m, d) {
  return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
}

/**
 * 1つの日付を読む。年がなければ refYear を使う（refYear もなければ読めない）。
 * 2桁の年は 2000 年代とみなす。
 * @return {?{y:number,m:number,d:number,noYear:boolean}}
 */
function readDate_(s, refYear) {
  var p = String(s).split('/').map(Number);
  var y, m, d, noYear = false;
  if (p.length === 3) { y = p[0]; m = p[1]; d = p[2]; if (y < 100) y += 2000; }
  else if (p.length === 2) { y = refYear || 0; m = p[0]; d = p[1]; noYear = true; }
  else return null;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  if (y && !(y >= 2000 && y < 2100)) return null;
  return { y: y, m: m, d: d, noYear: noYear };
}

/** 始まりの日から N か月の最終日（2026/3/9 から3か月 → 2026/6/8）。 */
function addMonthsEnd_(a, n) {
  var dt = new Date(Date.UTC(a.y, a.m - 1 + n, a.d - 1));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * 文中の期間をすべて拾う。
 * @param {string} text
 * @param {number=} refYear 年が1つも書かれていないときに使う年（Zoho の請求開始月など）
 * @return {Array<{start:string,end:string}>} 'yyyy-mm-dd'。終わりが書かれていなければ end は ''。
 */
function findPeriods(text, refYear) {
  // ①②… は NFKC で数字になり日付とくっつくので、先に空白にする
  var t = cleanText(String(text == null ? '' : text).replace(/[\u2460-\u2473\u3251-\u325F]/g, ' '));
  var out = [], m;
  PERIOD_RE_.lastIndex = 0;
  while ((m = PERIOD_RE_.exec(t)) !== null) {
    var a = readDate_(m[1], null);
    var b = m[2] ? readDate_(m[2], null) : null;
    if (!a) continue;
    // 「2027/4/292027/5/29」：終わりの日のすぐうしろに、間をあけずにもう1つ日付が続くのは、
    // 取り消し線で消した日付のあとに書き直した日付（セルの値では取り消し線が消えてつながる）。書き直したほうを採る。
    // 「2027/1/72027/2/6」のように日が1桁だと、次の年の頭の数字まで日として読んでしまうので、それも分け直す。
    // うしろの日付に「〜」が続くときは、次の期間の始まりなので直さない
    if (m[2] && /^\d{4}\//.test(m[2])) {
      var rest = t.slice(PERIOD_RE_.lastIndex), again = /^(\d{4}\/\d{1,2}\/\d{1,2})(?!\d)(?!\s*[～〜~\-−–])/;
      var fix = rest.match(again), carry = 0;
      if (!fix && /\/\d\d$/.test(m[2])) { fix = (m[2].slice(-1) + rest).match(again); carry = fix ? 1 : 0; }
      var fixed = fix ? readDate_(fix[1], null) : null;
      if (fixed) { b = fixed; PERIOD_RE_.lastIndex += fix[1].length - carry; }
    }
    // 年の補い：片方にだけ年があればそちらから、どちらにもなければ refYear から
    if (a.noYear) {
      if (b && !b.noYear) {
        a.y = (a.m > b.m) ? b.y - 1 : b.y;
        // 「5/12~27/7/11 14ヶ月」のように後ろに月数があれば、それに合う年を選ぶ
        var dur = t.slice(PERIOD_RE_.lastIndex).match(/^\s*(\d{1,2})\s*[ヶかカケヵ]月/);
        if (dur) {
          var n = Number(dur[1]), best = a.y, bestGap = 99;
          [b.y, b.y - 1, b.y - 2].forEach(function (y) {
            var gap = Math.abs((b.y - y) * 12 + (b.m - a.m) - n);
            if (gap < bestGap) { bestGap = gap; best = y; }
          });
          a.y = best;
        }
      }
      else if (refYear) a.y = refYear;
      else continue;
    }
    var start = formatYmd(a.y, a.m, a.d), end = '';
    if (b) {
      if (b.noYear) b.y = (b.m < a.m || (b.m === a.m && b.d < a.d)) ? a.y + 1 : a.y;
      end = formatYmd(b.y, b.m, b.d);
      if (end < start) continue;
    } else if (m[3]) {
      end = addMonthsEnd_(a, Number(m[3]));
    } else if (!/[～〜~]\s*$/.test(m[0])) {
      continue; // 「1/2-3」のような区切りではないハイフン
    }
    out.push({ start: start, end: end });
  }
  return out;
}

/** いちばん遅い終わりの日。なければ ''。 */
function latestEnd(periods) {
  return periods.reduce(function (acc, p) { return p.end > acc ? p.end : acc; }, '');
}

/** いちばん早い始まりの日。なければ ''。 */
function earliestStart(periods) {
  return periods.reduce(function (acc, p) { return !acc || p.start < acc ? p.start : acc; }, '');
}

/**
 * 自動更新の記載。最後に書かれたものを採る（延長のたびに書き足されるため）。
 * @return {?boolean} あり=true、なし=false、記載なし=null
 */
function autoRenewOf(text) {
  var t = cleanText(text), last = null, m;
  var re = /自動更新\s*(あり|有り|有|なし|無し|無)/g;
  while ((m = re.exec(t)) !== null) last = /^(あり|有り|有)$/.test(m[1]);
  return last;
}

/**
 * 単独の日付セルを 'yyyy-mm-dd' にする（請求シートの「契約満了日」など）。
 * Date でも文字列（2027/3/31、27/3/31、2027-03-31）でも受ける。読めなければ ''。
 */
function normalizeDateCell(v, tz) {
  if (v === '' || v == null) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    if (typeof Utilities !== 'undefined') return Utilities.formatDate(v, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
    return formatYmd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  }
  var s = cleanText(v).replace(/-/g, '/');
  var d = readDate_(s.split(/\s/)[0], null);
  return d ? formatYmd(d.y, d.m, d.d) : '';
}

/** 'yyyy-mm-dd' 同士の日数の差（b - a）。 */
function daysBetween(a, b) {
  var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
