/**
 * トライアルの日程の読み取り（純粋関数）。要件定義 §19.4・§20.4。
 * Zoho 商談の「次のステップ」・商談名、受注シートの「トライアルの情報」から、日付だけを抜き出す。
 * 本文そのものは CSボードに残さない（§19.4：次のステップは原則取り込まない）。
 *
 * 拾う書き方の例：
 *   TR11/6～11/12、11/26～12/2、トライアル・09月17日（木）～10月16日（金）、Tr7/6-7/12
 *   オンボ11/5、10/14トライアルオンボ、1/7オンボ、※1/7：オンボーディング予定
 *   8/16トライアル終了、前回連絡11/27、1/8~利用開始、開始希望日：2026/11/05、12/4（金）～
 */

var SCHED_DATE_ = '((?:\\d{2,4}/)?\\d{1,2}/\\d{1,2})';

/** 年のない日付は、基準日にいちばん近い年にする（90日より先は選びにくくする）。年つきはそのまま。 */
function resolveNear_(s, refYmd) {
  var p = s.split('/').map(Number);
  if (p.length === 3) {
    var y = p[0] < 100 ? p[0] + 2000 : p[0];
    return validYmd_(y, p[1], p[2]);
  }
  var ry = Number(refYmd.slice(0, 4)), best = '', bestGap = Infinity;
  [ry - 1, ry, ry + 1].forEach(function (y) {
    var c = validYmd_(y, p[0], p[1]);
    if (!c) return;
    // 商談のメモは過去の出来事が多いので、90日より先の候補は選びにくくする
    var diff = daysBetween(refYmd, c);
    var gap = diff > 90 ? diff * 3 : Math.abs(diff);
    if (gap < bestGap) { bestGap = gap; best = c; }
  });
  return best;
}

function validYmd_(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y < 2100)) return '';
  return formatYmd(y, m, d);
}

/** 終わりの日を始まりより後になるように合わせる（年をまたぐ 12/28～1/3 など）。 */
function after_(endS, startYmd) {
  var p = endS.split('/').map(Number);
  if (p.length === 3) return resolveNear_(endS, startYmd);
  var y = Number(startYmd.slice(0, 4));
  var e = validYmd_(y, p[0], p[1]);
  if (e && e < startYmd) e = validYmd_(y + 1, p[0], p[1]);
  return e;
}

/** 比べやすい形にそろえる（全角・丸数字・「9月17日」・曜日のかっこ）。 */
function normalizeScheduleText_(text) {
  return cleanText(String(text == null ? '' : text).replace(/[①-⑳㉑-㉟]/g, ' '))
    .replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1/$2')
    .replace(/\(\s*[月火水木金土日](?:曜日?)?\s*\)/g, '');
}

function lastMatch_(t, re) {
  var m, last = null;
  re.lastIndex = 0;
  while ((m = re.exec(t)) !== null) last = m;
  return last;
}

/**
 * 日程を抜き出す。
 * @param {string} text 次のステップ・商談名・トライアルの情報など
 * @param {string} refYmd 年を補うときの基準日（商談の更新日や受注日）
 * @return {{trialStart:string, trialEnd:string, onbo:string, lastContact:string}}
 */
function extractSchedule(text, refYmd) {
  var t = normalizeScheduleText_(text);
  var out = { trialStart: '', trialEnd: '', onbo: '', lastContact: '' };
  if (!t || !refYmd) return out;
  var m;

  // 前回連絡（先に取り出して、ほかの日付と取り違えないよう消す）
  m = lastMatch_(t, new RegExp('前回連絡\\s*[:：]?\\s*' + SCHED_DATE_, 'g'));
  if (m) out.lastContact = resolveNear_(m[1], refYmd);
  t = t.replace(new RegExp('前回連絡\\s*[:：]?\\s*' + SCHED_DATE_, 'g'), ' ');

  // オンボ
  m = lastMatch_(t, new RegExp('(?:' + SCHED_DATE_ + '\\s*[:：]?\\s*(?:トライアル)?\\s*オンボ|オンボ(?:ーディング)?(?:予定|日)?\\s*[:：]?\\s*' + SCHED_DATE_ + ')', 'g'));
  if (m) out.onbo = resolveNear_(m[1] || m[2], refYmd);
  t = t.replace(new RegExp(SCHED_DATE_ + '\\s*[:：]?\\s*(?:トライアル)?\\s*オンボ(?:ーディング)?(?:予定)?|オンボ(?:ーディング)?(?:予定|日)?\\s*[:：]?\\s*' + SCHED_DATE_, 'g'), ' ');

  // 期間（最後に書かれたものを今のトライアルとみなす）
  m = lastMatch_(t, new RegExp('(?<![\\d/])' + SCHED_DATE_ + '\\s*(?:[～〜~\\-−–]|から)\\s*' + SCHED_DATE_ + '(?![\\d/])', 'g'));
  if (m) {
    var s = resolveNear_(m[1], refYmd);
    var e = s ? after_(m[2], s) : '';
    if (s && e && daysBetween(s, e) <= 62) { out.trialStart = s; out.trialEnd = e; }
  }

  // 「8/16トライアル終了」
  if (!out.trialEnd) {
    m = lastMatch_(t, new RegExp(SCHED_DATE_ + '\\s*(?:に)?\\s*(?:トライアル|TR)\\s*終了', 'gi'));
    if (m) out.trialEnd = resolveNear_(m[1], refYmd);
  }

  // 始まりだけ（「1/8~利用開始」「開始希望日：2026/11/05」「TR12/2から」「12/4～」）
  if (!out.trialStart) {
    m = t.match(new RegExp('(?:開始希望日|利用開始希望日|開始日|開始希望)\\s*[:：]?\\s*' + SCHED_DATE_)) ||
        t.match(new RegExp(SCHED_DATE_ + '\\s*[～〜~]?\\s*(?:から)?\\s*(?:の)?\\s*(?:利用)?開始')) ||
        t.match(new RegExp('(?:TR|トライアル)\\s*' + SCHED_DATE_ + '\\s*(?:から|[～〜~])', 'i')) ||
        t.match(new RegExp('(?<![\\d/])' + SCHED_DATE_ + '\\s*[～〜~](?!\\s*\\d)'));
    if (m) out.trialStart = resolveNear_(m[1], refYmd);
  }
  return out;
}
