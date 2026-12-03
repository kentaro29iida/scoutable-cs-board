/**
 * メールの読み替え（純粋関数）。要件定義 §4.4・§17.1・§18.1。
 * Gmail から取ったヘッダーと本文を、CSボードで扱う形（送信元の区分・除外の理由・最新部分の抜粋）にする。
 * 振り分け（CS／セールス／要確認）は手順6、状態の自動更新は手順7で足す。
 */

var SENDER_KIND = {
  CS: 'CS',
  SALES: 'セールス',
  INTERNAL: '社内',
  EXTERNAL: '外部',
  AUTO: '自動'
};

/**
 * 「名前 <a@b.jp>, c@d.jp」を [{name, email, domain}] にする。
 * かっこの中のカンマ（"山田, 太郎" <x@y>）では区切らない。
 */
function parseAddressList(s) {
  var t = String(s == null ? '' : s);
  var parts = [], cur = '', quote = false, angle = 0;
  for (var i = 0; i < t.length; i++) {
    var ch = t.charAt(i);
    if (ch === '"') quote = !quote;
    if (ch === '<') angle++;
    if (ch === '>') angle = Math.max(0, angle - 1);
    if (ch === ',' && !quote && !angle) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts.map(function (p) {
    p = p.trim();
    if (!p) return null;
    var m = p.match(/^(.*)<([^<>]+)>\s*$/);
    var email = (m ? m[2] : p).trim().toLowerCase();
    if (email.indexOf('@') < 0) return null;
    var name = m ? m[1].trim().replace(/^"(.*)"$/, '$1').trim() : '';
    return { name: name, email: email, domain: email.split('@')[1] };
  }).filter(function (x) { return x; });
}

/**
 * 本当の送信元を決める。Google グループ経由のメールは、送信元が「'山田' via グループ名 <group@…>」に
 * 書き換えられるので、X-Original-Sender（なければ Reply-To）を使う。
 * @param {{name,email,domain}} from From ヘッダーを分解したもの
 * @param {string} originalSender X-Original-Sender ヘッダー
 * @param {string} replyTo Reply-To ヘッダー
 * @param {{csGroups:string[], salesGroups:string[]}} ctx
 */
function resolveSender(from, originalSender, replyTo, ctx) {
  var groups = ctx.csGroups.concat(ctx.salesGroups);
  if (!from || groups.indexOf(from.email) < 0) return from;
  var orig = parseAddressList(originalSender)[0];
  if (orig && orig.email !== from.email) {
    return { name: from.name.replace(/^'?(.*?)'?\s+via\s+.*$/i, '$1'), email: orig.email, domain: orig.domain };
  }
  if (/\svia\s/i.test(from.name)) {
    var rt = parseAddressList(replyTo).filter(function (a) { return groups.indexOf(a.email) < 0; })[0];
    if (rt) return { name: from.name.replace(/^'?(.*?)'?\s+via\s+.*$/i, '$1'), email: rt.email, domain: rt.domain };
  }
  return from;
}

/**
 * 送信元の区分を決める。
 * @param {string} email
 * @param {{members:Object<string,string>, csGroups:string[], salesGroups:string[], internalDomains:string[]}} ctx
 *   members はメールアドレス → 立場（CS／セールス／管理者／見るだけ）
 */
function senderKind(email, ctx) {
  var e = String(email || '').toLowerCase();
  var domain = e.split('@')[1] || '';
  if (ctx.csGroups.indexOf(e) >= 0) return SENDER_KIND.CS;
  if (ctx.salesGroups.indexOf(e) >= 0) return SENDER_KIND.SALES;
  var role = ctx.members[e];
  if (role === 'CS') return SENDER_KIND.CS;
  if (role === 'セールス') return SENDER_KIND.SALES;
  if (ctx.internalDomains.indexOf(domain) >= 0) return SENDER_KIND.INTERNAL;
  var local = e.split('@')[0];
  if (/(^|[-_.+])(no-?reply|do-?not-?reply|noreply)([-_.+]|$)/i.test(local) ||
      /^(mailer-daemon|postmaster|bounce[s]?|notifications?)$/i.test(local)) {
    return SENDER_KIND.AUTO;
  }
  return SENDER_KIND.EXTERNAL;
}

/**
 * 設定_除外のルールに当てる。当たれば理由、当たらなければ ''。
 * rules は [{kind:'送信元'|'件名', value, condition, note}]。
 * 送信元はアドレスの完全一致か、ドメイン（サブドメインを含む）の一致。件名は含むかどうか。
 * 追加の条件は「件名に「○○」」の形だけ読む。
 */
function exclusionReason(msg, rules) {
  var from = String(msg.from || '').toLowerCase();
  var domain = from.split('@')[1] || '';
  var subject = cleanText(msg.subject);
  // 一斉送信への返信（Re:・Fwd:）はお客様の依頼のことがあるので、件名のルールは当てない
  var isReply = /^(re|fw|fwd|返信|転送)\s*[:：]/i.test(subject);
  for (var i = 0; i < rules.length; i++) {
    var r = rules[i];
    var v = cleanText(r.value).toLowerCase();
    if (!v) continue;
    var hit = false;
    if (r.kind === '送信元') {
      hit = v.indexOf('@') >= 0 ? from === v : (domain === v || domain.slice(-(v.length + 1)) === '.' + v);
    } else if (r.kind === '件名' && !isReply) {
      hit = subject.toLowerCase().indexOf(v) >= 0;
    }
    if (!hit) continue;
    var cond = cleanText(r.condition).match(/^件名に「(.+)」$/);
    if (cond && subject.indexOf(cond[1]) < 0) continue;
    return cleanText(r.note) || (r.kind + '：' + r.value);
  }
  return '';
}

/** HTML をざっと文字にする（本文が HTML しかないとき用）。 */
function htmlToText(html) {
  return String(html || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/** 引用（過去のやり取り）が始まる行の目印。 */
var QUOTE_START_RES_ = [
  /^>/,
  /^\d{4}年\d{1,2}月\d{1,2}日\s*[(（].[)）]\s*\d{1,2}:\d{2}/,   // 2026年11月27日(金) 17:29 名前 <a@b>:
  /<[^<>\s]+@[^<>\s]+>\s*[》)）]?\s*[:：]\s*$/,               // 《"名前" <a@b>》： ／ 名前 <a@b>:
  /^On .+wrote:\s*$/i,
  /^\d{4}年\d{1,2}月\d{1,2}日.*(書きました|wrote)\s*[:：]?\s*$/,
  /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}.*(のメッセージ|書きました|wrote)\s*[:：]?\s*$/,
  /^-{2,}\s*Original Message\s*-{2,}/i,
  /^-{2,}\s*元のメッセージ\s*-{2,}/,
  /^-{2,}\s*Forwarded message\s*-{2,}/i,
  /^(From|差出人|送信者)\s*[:：]\s*.+/i,
  /^_{10,}\s*$/
];

/** 署名の区切り（「-- 」はいつでも署名の始まり）。 */
var SIGNATURE_DELIM_RE_ = /^--\s*$/;
/** 罫線。署名の前に引くことが多いが、本文の途中で囲みに使うこともある。 */
var RULE_LINE_RE_ = /^[-－━─=＝_＿*＊~〜]{6,}\s*$/;
/** 罫線のすぐ後にこれがあれば署名とみなす。 */
var SIGNATURE_HINT_RE_ = /(株式会社|有限会社|合同会社|法人|TEL|Tel|電話|E-?mail|Mail\s*[:：]|〒|https?:\/\/|カスタマーサクセス)/;

/**
 * 本文から最新の部分だけを取り出す（引用と署名を落とす）。
 * 「〇〇様」で始まる宛名の行は残す（誰宛てかの手がかりになるため）。
 */
function latestText(body) {
  var lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/\s+$/, '');
    var t = line.trim();
    if (QUOTE_START_RES_.some(function (re) { return re.test(t); })) break;
    // 署名の区切りは、本文が少しでもあってから（先頭の罫線は飾りのことがある）
    if (out.join('').trim()) {
      if (SIGNATURE_DELIM_RE_.test(t)) break;
      if (RULE_LINE_RE_.test(t) && looksLikeSignature_(lines, i)) break;
    }
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * i 行目の罫線から下が署名らしいか。次の6行に会社名・電話・メールなどがあるか、
 * それが最後の罫線で、引用の始まりまでが8行以内（本文の終わり近く）なら署名とみなす。
 * 本文の途中で「-----」で囲んだ説明（送信元・件名など）は署名にしない。
 */
function looksLikeSignature_(lines, i) {
  var rest = [];
  for (var j = i + 1; j < lines.length; j++) {
    var t = lines[j].trim();
    if (QUOTE_START_RES_.some(function (re) { return re.test(t); })) break;
    rest.push(t);
  }
  if (rest.slice(0, 6).some(function (t) { return SIGNATURE_HINT_RE_.test(t); })) return true;
  // 下にまだ罫線があるなら、これは本文の途中の囲み。最後の罫線で、その下が短いときだけ署名とみなす
  if (rest.some(function (t) { return RULE_LINE_RE_.test(t); })) return false;
  return rest.filter(function (t) { return t; }).length <= 8;
}

/**
 * 日時の文字を 'yyyy-MM-dd HH:mm' にそろえる。シートが日付型にして
 * 「2026/11/28 16:13:00」のように返したものも、文字どうしで比べられる形に戻す。読めなければそのまま。
 */
function normalizeDateTime(s) {
  var m = String(s == null ? '' : s).trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (!m) return String(s == null ? '' : s).trim();
  var p2 = function (n) { return ('0' + n).slice(-2); };
  return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) + ' ' + p2(m[4] || 0) + ':' + p2(m[5] || 0);
}

/**
 * パスワードなどの秘密の値を伏せる。アカウント発行の通知メールには、お客様のパスワードが平文で入っている。
 * 「パスワード:xxxx」「PW：xxxx」「password=xxxx」などの値の部分を「（伏せました）」にする。
 */
var SECRET_LABEL_RE_ = /(パスワード|ﾊﾟｽﾜｰﾄﾞ|暗証番号|パスコード|認証コード|確認コード|password|passwd|pass\s*code|\bPW\b|\bPASS\b)(\s*[:：=＝]\s*)(\S+)/gi;
function maskSecrets(text) {
  return String(text == null ? '' : text).replace(SECRET_LABEL_RE_, function (_, label, sep) {
    return label + sep.trim() + '（伏せました）';
  });
}

/**
 * 抜粋：最新部分を1行にまとめ、秘密の値を伏せてから先頭 n 文字。
 * keepBelowRule が true なら、罫線の下を署名とみなさない（引用だけ落とす）。
 * フォームの通知は「-----」の下に会社名・電話の欄が並ぶので、署名とみなすと中身がすべて落ちてしまう。
 */
function makeExcerpt(body, n, keepBelowRule) {
  // 長い URL（クリック計測のリンクなど）は抜粋の枠を食うので「(URL)」にする
  var t = maskSecrets(cleanText((keepBelowRule ? ownText(body) : latestText(body)).replace(/\n+/g, ' ')))
    .replace(/[(（<]?\s*https?:\/\/\S{30,}\s*[)）>]?/g, '(URL)');
  return t.length > n ? t.slice(0, n).trim() + '…' : t;
}

/**
 * スレッドの一覧を作る。prior（これまでのスレッド）があれば、それに新しいメッセージだけを足す。
 * 毎回全メッセージを読み直さずに済むので、5分おきの取り込みでも軽い。
 * @param {Array<Object>} msgs {threadId, date('yyyy-MM-dd HH:mm'), fromEmail, fromKind,
 *   subject, groups, excluded, excerpt, externalDomains}
 * @param {Array<Object>=} prior buildThreads が前に返したスレッド（データ_スレッドから読み戻したもの）
 * @return {Array<Object>} 最後の日時の新しい順
 */
function buildThreads(msgs, prior) {
  var by = {};
  var toSet = function (str) {
    var o = {};
    String(str || '').split(/[、,\s]+/).forEach(function (x) { if (x) o[x] = true; });
    return o;
  };
  (prior || []).forEach(function (p) {
    by[p.threadId] = {
      threadId: p.threadId, subject: p.subject, firstDate: normalizeDateTime(p.firstDate), lastDate: normalizeDateTime(p.lastDate),
      count: Number(p.count) || 0, starterKind: p.starterKind, starter: p.starter, lastKind: p.lastKind || '',
      last: p.last || '', externalDomains: toSet(p.externalDomains), externalWrote: p.externalWrote === true ||
      String(p.externalWrote).toUpperCase() === 'TRUE', groups: toSet(p.groups), excludedAll: !!p.excludeReason,
      excludeReason: p.excludeReason || '', lastExcerpt: p.lastExcerpt || '',
      lastExternalDate: normalizeDateTime(p.lastExternalDate), lastMapDate: normalizeDateTime(p.lastMapDate),
      lastIncludedDate: p.excludeReason ? '' : normalizeDateTime(p.lastDate)
    };
  });
  msgs.map(function (m) { return Object.assign({}, m, { date: normalizeDateTime(m.date) }); })
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })
    .forEach(function (m) {
      var t = by[m.threadId];
      if (!t) {
        t = by[m.threadId] = {
          threadId: m.threadId, subject: m.subject, firstDate: m.date, lastDate: m.date, count: 0,
          starterKind: m.fromKind, starter: m.fromEmail, lastKind: '', last: '',
          externalDomains: {}, externalWrote: false, groups: {}, excludedAll: true, excludeReason: '',
          lastExcerpt: '', lastExternalDate: '', lastMapDate: '', lastIncludedDate: ''
        };
      }
      t.count++;
      if (m.date < t.firstDate) { t.firstDate = m.date; t.subject = m.subject; t.starterKind = m.fromKind; t.starter = m.fromEmail; }
      if (m.date > t.lastDate) t.lastDate = m.date;
      if (m.excluded) { if (!t.excludeReason) t.excludeReason = m.excluded; } else t.excludedAll = false;
      if (!m.excluded) {
        // 「最後の送信者」は除外していないメッセージのうち一番新しいもの
        if (m.date >= t.lastIncludedDate) {
          t.lastIncludedDate = m.date; t.lastKind = m.fromKind; t.last = m.fromEmail; t.lastExcerpt = m.excerpt;
        }
        if (m.fromKind === SENDER_KIND.EXTERNAL) {
          t.externalWrote = true;
          if (m.date > t.lastExternalDate) t.lastExternalDate = m.date;
        }
        if ((m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL) &&
            m.date > t.lastMapDate) {
          t.lastMapDate = m.date;
        }
      }
      String(m.externalDomains || '').split(/[、,\s]+/).forEach(function (d) { if (d) t.externalDomains[d] = true; });
      String(m.groups || '').split(/[、,\s]+/).forEach(function (g) { if (g) t.groups[g] = true; });
    });
  return Object.keys(by).map(function (k) {
    var t = by[k];
    t.externalDomains = Object.keys(t.externalDomains).join('、');
    t.groups = Object.keys(t.groups).join('、');
    t.excludeReason = t.excludedAll ? t.excludeReason : '';
    delete t.lastIncludedDate;
    return t;
  }).sort(function (a, b) { return String(b.lastDate).localeCompare(String(a.lastDate)); });
}

// ---- 会社名の手がかり（署名・フォームの「会社名」欄・「○○の△△です」など） ----

/** 本文のうち、引用より上（署名を含む）。会社名の手がかりは署名に多いので、署名は落とさない。 */
function ownText(body) {
  var lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var t = lines[i].trim();
    if (QUOTE_START_RES_.some(function (re) { return re.test(t); })) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

var HINT_FORM_RE_ = '(?:株式会社|有限会社|合同会社|合資会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|社会福祉法人|医療法人社団|医療法人財団|医療法人|学校法人|\\(株\\)|\\(有\\))';
var HINT_NAME_CH_ = '[^\\s¶、。,:;「」『』【】()\\[\\]<>|/"\'*＊※!?・─━—–=＝~〜_-]';
/** 英字だけの名前（「RITA」）と、そのうしろに空白をはさんで続く英字の言葉（「 Partners」）。続きは3語まで。 */
var HINT_LATIN_RE_ = /^[A-Za-z][A-Za-z0-9&.]*$/;
var HINT_LATIN_MORE_RE_ = /^((?: [A-Za-z][A-Za-z0-9&.]*){1,3})(?= ?(?:様|さま|御中|殿)|[)\]】」』]| ?¶|$)/;
/** 会社名に見えても会社名ではない言葉（文の決まり文句）。 */
var HINT_NOT_NAME_RE_ = /^(会社名|弊社|貴社|御社|当社|同社|各社|関連会社|親会社|子会社|グループ会社)$/;

/** 名前の後ろについた「様」「の」などを落とす。落とした結果と、「の」より前だけの2つを返す。 */
function hintVariants_(name) {
  var n = String(name || '').split(/様|さま|御中|殿|宛|経由|向け|サーバー|でございます|です|と申します/)[0];
  var short = n.split(/[のがはをにへでと]/)[0];
  // 短い方（「の」より前）を先に。長い方は「木下の介護」のような名前のときのため
  return short && short !== n ? [short, n] : [n];
}

/**
 * 文から会社名の手がかりを出す（出てきた順、重なりなし）。
 *  - フォームの「会社名」欄
 *  - 法人格つきの名前（「株式会社ミナト」「ミナト株式会社」「(株)ミナト」）
 *  - 「ミナト商事の山田です」「ミナト商事 山田でございます」（名乗り）
 *  - カタカナ・英字3文字以上の名前のすぐ後の「様」（「ミナトロジ様」）。人の名前と取り違えにくいものだけ
 * 自社名・代理店などを外すのは、使う側（振り分け）で行う。
 * @param {string} text
 * @return {Array<{name:string, by:string}>}
 */
function companyHints(text) {
  var t = cleanText(String(text || '').replace(/\r\n?/g, '\n').replace(/\n/g, ' ¶ '));
  var found = [], seen = {};
  var add = function (name, by, at) {
    hintVariants_(name).forEach(function (n, i) {
      n = n.replace(/^[\s　]+|[\s　]+$/g, '');
      var key = nameKey(n);
      if (key.length < 2 || key.length > 30 || seen[key]) return;
      if (!/[一-龥ぁ-んァ-ヶA-Za-z]/.test(key) || HINT_NOT_NAME_RE_.test(stripLegalForms(n))) return;
      if (i > 0) by += '（長い形）';
      seen[key] = true;
      found.push({ name: n, by: by, at: at + i * 0.1 });
    });
  };
  var m, re;
  // フォームの「会社名」欄（同じ行か、次の行に値がある形。英語のフォームの company も）
  re = /(?:^|[\s¶])(?:会社名|企業名|貴社名|御社名|法人名|company|company name)\s*[:：]?\s*(?:¶\s*)*([^¶]{2,40}?)(?=\s{2,}|\s¶|¶|\sご利用|\s部署|\sお名前|\sメール|\s電話|$)/gi;
  while ((m = re.exec(t))) {
    // 引用の印（>）や、かっこ以降（「株式会社ミナト(代理店経由)」）は落とす
    var v = m[1].replace(/^[>\s]+/, '').split(/[(（]/)[0].trim();
    if (v) add(v, 'フォームの会社名', m.index);
  }
  // 後ろに法人格（「ミナト株式会社」）を先に探し、その法人格の位置を覚える。
  // 「ミナト株式会社 山田様」の「株式会社 山田」を、前に法人格のある名前として拾わないため
  var used = {}, joined = [];
  re = new RegExp('(' + HINT_NAME_CH_ + '{1,25})\\s?(' + HINT_FORM_RE_ + ')', 'g');
  while ((m = re.exec(t))) {
    var name = m[1];
    if (new RegExp('^' + HINT_FORM_RE_ + '$').test(name)) continue;
    used[m.index + m[0].length - m[2].length] = true;
    add(m[0].replace(/\s/g, ''), '法人格つき', m.index);
  }
  re = new RegExp(HINT_FORM_RE_ + '\\s?(' + HINT_NAME_CH_ + '{1,25})', 'g');
  while ((m = re.exec(t))) {
    if (used[m.index]) continue;
    // 「株式会社RITA Partners様」：英字の言葉が空白をはさんで続く社名。うしろが「様」「御中」や行の終わりのときだけ
    // 1つの名前にする（「株式会社ミナト 山田様」の人の名前や、「株式会社ABC OfferBox のご利用」の媒体名を巻き込まないため）
    var more = HINT_LATIN_RE_.test(m[1]) ? t.slice(re.lastIndex).match(HINT_LATIN_MORE_RE_) : null;
    if (more) {
      add(m[0].replace(/\s/g, '') + more[1], '法人格つき', m.index);
      joined.push([re.lastIndex, re.lastIndex + more[1].length]);
      continue;
    }
    add(m[0].replace(/\s/g, ''), '法人格つき', m.index);
  }
  re = new RegExp('(?:^|[\\s。、¶])(' + HINT_NAME_CH_ + '{2,20})(?:の|\\s)([一-龥]{1,4})(?:です|でございます|と申します)', 'g');
  while ((m = re.exec(t))) {
    if (/(部|課|室|チーム|センター|担当|事業部|本部)$/.test(m[1])) continue;
    add(m[1], '名乗り', m.index);
  }
  re = /(?:^|[\s。、¶「])([ァ-ヶーA-Za-z0-9&＆]{3,20})(?:様|さま)/g;
  while ((m = re.exec(t))) {
    // 「株式会社RITA Partners様」の「Partners」は、上で社名の一部として拾ってあるので、別の名前にしない
    var at = m.index;
    if (joined.some(function (j) { return at >= j[0] && at < j[1]; })) continue;
    add(m[1], '様つき', m.index);
  }
  return found.sort(function (a, b) { return a.at - b.at; }).map(function (h) { return { name: h.name, by: h.by }; });
}

/**
 * メール本文から会社名の手がかりを出す。自分の書いた部分（引用より上、署名を含む）を先に、
 * 引用・転送の部分（転送されたお客様のメールの署名など）をその後に並べる。最大 max 件。
 */
function bodyCompanyHints(body, max) {
  var text = String(body || '').replace(/\r\n?/g, '\n');
  var own = ownText(text);
  var seen = {}, out = [];
  [own, text.slice(own.length)].forEach(function (part) {
    companyHints(part).forEach(function (h) {
      var k = nameKey(h.name);
      if (!seen[k]) { seen[k] = true; out.push(h.name); }
    });
  });
  return out.slice(0, max || 8);
}

/** 本文のうち、自分の書いた部分の終わり（署名のあたり）。CS がグループのアドレスから送ったときの担当の判定に使う。 */
function signatureText(body, n) {
  var own = cleanText(ownText(body));
  return own.slice(-(n || 160));
}
