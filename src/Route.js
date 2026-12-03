/**
 * 手順6：スレッドの振り分けと、会社・担当の読み取り（純粋関数）。要件定義 §16.2・§17.2・§4.4。
 *
 * 行き先：
 *   CS / セールス     … 対応一覧のそれぞれの列へ
 *   申込受付          … 申込のメール（代理店の【利用申込書送付】、社内の【新規申込】など）
 *   要確認            … どちらか決められない、CS とセールスの話題が混ざっている、会社が特定できない
 *   対応不要          … 自動の通知（アカウント発行の控えなど）、社内だけのやり取り、フォームから届いた営業メール
 * こちら（MAP）から送ったまま先方の返事がないスレッドは、始めた側（CS／セールス）に置き、
 * 理由に「先方の返信待ち」と書く（状態の自動更新は手順7）。
 *
 * ルールの言葉はすべて設定_振り分けから渡す（コードに書かない）。
 */

var ROUTE = {
  CS: 'CS',
  SALES: 'セールス',
  APPLY: '申込受付',
  CHECK: '要確認',
  NONE: '対応不要'
};

/**
 * 設定_振り分けの行（[種類, 言葉, メモ]）を、種類ごとの言葉の一覧にする。
 * @return {Object<string,string[]>}
 */
function routeRulesFrom(rows) {
  var out = {};
  rows.forEach(function (r) {
    var kind = String(r[0] || '').trim(), word = cleanText(r[1]);
    if (kind && word) (out[kind] = out[kind] || []).push(word);
  });
  return out;
}

/** text に words のどれかが入っていれば、その言葉を返す。 */
function firstHit_(text, words) {
  var t = cleanText(text).toLowerCase();
  for (var i = 0; i < (words || []).length; i++) {
    if (t.indexOf(words[i].toLowerCase()) >= 0) return words[i];
  }
  return '';
}

/** アドレスが一覧（アドレスそのもの、またはドメイン）に当たるか。 */
function addressIn_(email, list) {
  var e = String(email || '').toLowerCase(), d = e.split('@')[1] || '';
  return (list || []).some(function (v) {
    v = String(v).toLowerCase();
    return v.indexOf('@') >= 0 ? e === v : (d === v || d.slice(-(v.length + 1)) === '.' + v);
  });
}

/**
 * CS の返信の本文から担当者の名字を読む（「カスタマーサクセスチームの山川でございます」「…チーム海野です」）。
 * @param {string} text 抜粋
 * @param {string[]} signatureWords 設定_振り分けの「CSの署名」
 * @param {Array<{name:string, role:string}>} members
 * @return {string} メンバーの氏名（見つからなければ ''）
 */
function csNameFromText(text, signatureWords, members) {
  var t = cleanText(text);
  var named = nameBeforeSelfIntro_(t, members);
  for (var i = 0; i < (signatureWords || []).length; i++) {
    var idx = t.indexOf(signatureWords[i]);
    if (idx < 0) continue;
    var after = t.slice(idx + signatureWords[i].length).replace(/^\s*の?\s*/, '');
    var hit = members.filter(function (m) {
      var family = surnameOf_(m.name);
      return family && after.indexOf(family) === 0;
    })[0];
    if (hit) return hit.name;
  }
  // 署名の言葉がなくても、名字のすぐ後に「です」「でございます」と名乗っていればその人
  return named;
}

/** 名字のすぐ後に「です」「でございます」「と申します」と名乗っているメンバー（1人に決まるときだけ）。 */
function nameBeforeSelfIntro_(t, members) {
  var hit = (members || []).filter(function (m) {
    var family = surnameOf_(m.name);
    return family && new RegExp(family + '\\s?(?:です|でございます|と申します)').test(t);
  });
  return hit.length === 1 ? hit[0].name : '';
}

/**
 * 先方のメールの宛名にあるメンバー（書き出しの20文字の「○○様」「○○さま」）。1人に決まるときだけ。
 * @return {?{name:string, role:string}}
 */
function addresseeOf_(text, members) {
  var head = cleanText(text).slice(0, 20);
  var hit = (members || []).filter(function (m) {
    var family = surnameOf_(m.name);
    return family && new RegExp(family + '\\s?(?:様|さま)').test(head);
  });
  return hit.length === 1 ? hit[0] : null;
}

/** 氏名から名字を取る（設定_メンバーは「山川花子」のように空白なしで書かれている）。 */
function surnameOf_(name) {
  var n = cleanText(name).replace(/\s+/g, '');
  // 漢字2文字の名字が多い。3文字の名字は名前の側がかなで始まる・漢字1字などで区別できないので、
  // 前方一致で「長い名字から」試せるよう、2文字を基本にする
  return n.slice(0, 2);
}

/**
 * 会社名の辞書を作る。代理店の名前は外す（署名に代理店名が出るため）。
 * @param {Array<string>} names 会社名（データ_契約・データ_ヨミ・データ_受注から）
 * @param {Object} agencyIndex buildAgencyIndex の結果
 * @return {Array<{key:string, name:string, full:string}>} キーの長い順。full は法人格つきの表記
 */
function buildCompanyDictionary(names, agencyIndex) {
  var seen = {};
  names.forEach(function (n) {
    var k = nameKey(n);
    if (k.length < 2 || agencyIndex[k] || seen[k]) return;
    seen[k] = cleanText(n).replace(/\s+/g, '');
  });
  // full は法人格つきの表記のときだけ使う（法人格のない短い名前「hash」などが URL などの文字に当たらないように）
  return Object.keys(seen).map(function (k) {
    var hasForm = nameKey(seen[k]) !== seen[k].replace(/[\s・.,、。'"「」『』]/g, '').toLowerCase();
    return { key: k, name: seen[k], full: hasForm ? seen[k] : '' };
  })
    .sort(function (a, b) { return b.key.length - a.key.length; });
}

/** 会社名と取り違えやすいので、法人格や「様」がついていないと会社名とみなさない長さ。 */
var COMPANY_LOOSE_MIN_ = 5;

/**
 * 文中に出てくる会社名のうち、いちばん長いもの。次のどれかで出てきたときだけ会社名とみなす。
 *  - 法人格つきの表記のまま（「株式会社ミナト」「ミナト株式会社」）
 *  - 名前のすぐ後に「様」（「ミナト様」）
 *  - 5文字以上の名前（短い名前は「いつも」「サクセス」のように普通の言葉と取り違えるため）
 */
function findCompanyInText(text, dict) {
  var raw = cleanText(text).replace(/\s+/g, '');
  var keyText = nameKey(text);
  if (!keyText) return null;
  for (var i = 0; i < dict.length; i++) {
    var d = dict[i];
    if (d.full && raw.indexOf(d.full) >= 0) return d;
    if (keyText.indexOf(d.key + '様') >= 0) return d;
    if (d.key.length >= COMPANY_LOOSE_MIN_ && keyText.indexOf(d.key) >= 0) return d;
  }
  return null;
}

/**
 * スレッドを振り分ける。
 * @param {Array<Object>} threads buildThreads の結果（除外されたスレッドは振り分けない）
 * @param {Array<Object>} msgs データ_メールの各行 {threadId, date, fromEmail, fromName, fromKind, subject,
 *   toCc, externalDomains, groups, excluded, excerpt, ownText}
 * @param {Object} ctx {
 *   rules: routeRulesFrom の結果,
 *   csGroups, salesGroups: string[],
 *   members: Array<{email, name, role}>,
 *   agencyByDomain: Object<string,{id,name}>,
 *   companies: buildCompanyDictionary の結果 }
 * @return {Array<Object>} {threadId, lastDate, subject, route, reason, company, companyBy, agency, owner,
 *   lastKind, externalWrote, excerpt, groups}
 */
/**
 * フォームの通知（LP・お問い合わせ）が、問い合わせではなく営業メール（売り込み・協賛や相互リンクの持ちかけ）か。
 * フォームの文面（自分の書いた部分、なければ抜粋）に「営業メールの言葉」があり、「営業メールにしない言葉」
 * （利用を検討中のチェック・取り扱いたいという相談など）がなければ、当たった言葉を返す。
 *   - こちらがそのスレッドで返信していれば、営業メールにしない（やり取りが始まっている）
 *   - 1つのスレッドにフォームの通知が複数あれば、すべてが営業メールのときだけ
 * @param {Array<Object>} list スレッドのメッセージ {fromEmail, fromKind, ownText, excerpt}
 * @param {Object} R 振り分けのルール（routeRulesFrom の結果）
 * @return {string} 当たった「営業メールの言葉」（営業メールでなければ ''）
 */
function salesPitchWord(list, R) {
  var words = R['営業メールの言葉'] || [];
  if (!words.length) return '';
  var ours = (list || []).some(function (m) {
    return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES || m.fromKind === SENDER_KIND.INTERNAL;
  });
  if (ours) return '';
  var senders = (R['CSへ（送信元）'] || []).concat(R['セールスへ（送信元）'] || []);
  var forms = (list || []).filter(function (m) { return addressIn_(m.fromEmail, senders); });
  var hit = '';
  for (var i = 0; i < forms.length; i++) {
    var text = forms[i].ownText || forms[i].excerpt || '';
    if (firstHit_(text, R['営業メールにしない言葉'])) return '';
    var w = firstHit_(text, words);
    if (!w) return '';
    hit = hit || w;
  }
  return hit;
}

/** こちら（CS・セールス・社内）が送ったあとに、外部の人が返信しているか。 */
function customerRepliedToUs_(list) {
  var ours = false;
  for (var i = 0; i < list.length; i++) {
    var k = list[i].fromKind;
    if (k === SENDER_KIND.CS || k === SENDER_KIND.SALES || k === SENDER_KIND.INTERNAL) ours = true;
    else if (ours && k === SENDER_KIND.EXTERNAL) return true;
  }
  return false;
}

function routeThreads(threads, msgs, ctx) {
  var R = ctx.rules;
  var byThread = {};
  msgs.forEach(function (m) { if (!m.excluded) (byThread[m.threadId] = byThread[m.threadId] || []).push(m); });
  var memberByEmail = {};
  ctx.members.forEach(function (m) { memberByEmail[String(m.email).toLowerCase()] = m; });
  // 担当の終了日を過ぎた人には、新しく担当を振らない（返信した人の見分けには使う）
  var gone = {};
  ctx.members.forEach(function (m) { if (m.until && ctx.today && ctx.today > m.until) gone[m.name] = true; });
  var free = R['フリーメール'] || [];
  // フォームや通知のサービス（設定_振り分けの「〜（送信元）」）のドメインは、会社のドメインにしない
  var serviceSenders = [].concat(R['CSへ（送信元）'] || [], R['セールスへ（送信元）'] || [], R['対応不要（送信元）'] || [])
    .map(function (a) { return String(a).indexOf('@') >= 0 ? String(a).split('@')[1] : a; });

  // 自社のドメイン（設定_メンバーのメールアドレスから）
  var ourDomains = {};
  ctx.members.forEach(function (m) { var d = String(m.email).split('@')[1]; if (d) ourDomains[d.toLowerCase()] = true; });

  // 1回目：文中の会社名とドメインから会社を特定し、ドメインと会社の対応を覚える
  var learned = {};
  var found = threads.filter(function (t) { return !t.excludeReason; }).map(function (t) {
    var list = (byThread[t.threadId] || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var text = [t.subject].concat(list.map(function (m) { return m.excerpt; })).join(' ');
    var company = findCompanyInText(text, ctx.companies);
    var companyBy = company ? '社名' : '';
    if (!company) {
      var guess = companyFromHints(t.subject, list, ctx);
      if (guess) { company = guess.company; companyBy = guess.by; }
    }
    var domains = String(t.externalDomains || '').split(/[、,\s]+/).filter(function (d) { return d; });
    var agency = null, customerDomains = [];
    domains.forEach(function (d) {
      if (ctx.agencyByDomain[d]) { if (!agency) agency = ctx.agencyByDomain[d]; }
      else if (!addressIn_('x@' + d, free) && !addressIn_('x@' + d, serviceSenders)) customerDomains.push(d);
    });
    // 人が「このドメインはこの会社」と決めたものは、文中の社名より先に使う
    var known = ctx.knownDomains || {};
    var kd = customerDomains.filter(function (d) { return known[d]; })[0];
    if (kd) return { t: t, list: list, company: { name: known[kd] }, companyBy: '人が決めたドメイン（' + kd + '）', agency: agency, customerDomains: customerDomains };
    if (company && customerDomains.length === 1) learned[customerDomains[0]] = company;
    // フォームの通知などで、本文にお客様のメールアドレスと会社名があるなら、そのドメインも覚える
    if (company) {
      var mentioned = mentionedDomains_(text).filter(function (d) {
        return !ctx.agencyByDomain[d] && !addressIn_('x@' + d, free) && !addressIn_('x@' + d, serviceSenders) && !ourDomains[d];
      });
      if (mentioned.length === 1 && !learned[mentioned[0]]) learned[mentioned[0]] = company;
    }
    var mentionedAll = mentionedDomains_(text).filter(function (d) {
      return !ctx.agencyByDomain[d] && !addressIn_('x@' + d, free) && !addressIn_('x@' + d, serviceSenders) && !ourDomains[d];
    });
    return { t: t, list: list, company: company, companyBy: companyBy, agency: agency, customerDomains: customerDomains,
             mentioned: mentionedAll };
  });

  var out = found.map(function (f) {
    var t = f.t, list = f.list;
    if (!f.company) {
      var d = f.customerDomains.filter(function (x) { return learned[x]; })[0];
      if (d) { f.company = learned[d]; f.companyBy = 'ドメイン（' + d + '）'; }
    }
    // 先方のドメインがないとき（社内からの不達の知らせなど）は、本文に出てくるアドレスのドメインを使う
    var candDomains = f.customerDomains.length ? f.customerDomains : f.mentioned;
    if (!f.company) {
      var ld = candDomains.filter(function (x) { return learned[x] || (ctx.knownDomains || {})[x]; })[0];
      if (ld) {
        f.company = (ctx.knownDomains || {})[ld] ? { name: ctx.knownDomains[ld] } : learned[ld];
        f.companyBy = 'ドメイン（' + ld + '）';
      }
    }
    if (!f.company && !f.customerDomains.length) {
      // 抜粋の終わりで切れたアドレス（「a@kakuu-shoji…」）は、人が決めたドメイン・覚えたドメインの先頭と合えば使う
      var cut = cutDomainPrefixes_([t.subject].concat(list.map(function (m) { return m.excerpt; })).join(' '));
      var all = Object.keys(ctx.knownDomains || {}).concat(Object.keys(learned));
      for (var ci = 0; ci < cut.length && !f.company; ci++) {
        var full = all.filter(function (d) { return d.indexOf(cut[ci]) === 0; });
        if (full.length === 1) {
          f.company = (ctx.knownDomains || {})[full[0]] ? { name: ctx.knownDomains[full[0]] } : learned[full[0]];
          f.companyBy = 'ドメイン（' + full[0] + '・抜粋で途中まで）';
        }
      }
    }
    if (!f.company) {
      // ドメインの名前が会社名の英字・カタカナの読みと同じ（例：kakuu-shoji.example と カクウショウジ）
      for (var di = 0; di < candDomains.length && !f.company; di++) {
        var byName = companyByDomainName(candDomains[di], ctx.companies);
        if (byName) { f.company = byName.company; f.companyBy = 'ドメインの名前（' + candDomains[di] + '・' + byName.how + '）'; }
      }
    }
    if (!f.company) {
      // 相手が代理店（文中・送り主の表示名の代理店名、終わりの1文字の書き間違いも。なければドメイン）なら、代理店の名前を会社にする。
      // 同じドメインを使うグループ会社があるので、文中の名前を先に見る
      var agText = [t.subject].concat(list.map(function (m) { return (m.fromName || '') + ' ' + m.excerpt; })).join(' ');
      var ag = agencyInText(agText, ctx.agencyIndex) || f.agency;
      if (ag && ag.id !== 'DIRECT') { f.company = { name: ag.name }; f.companyBy = '代理店（' + ag.name + '）'; }
    }
    var external = list.filter(function (m) { return m.fromKind === SENDER_KIND.EXTERNAL; });
    var lastExternal = external[external.length - 1];
    var kwText = t.subject + ' ' + (lastExternal ? lastExternal.excerpt : (list[list.length - 1] || {}).excerpt || '');
    var route, reason;

    var apply = firstHit_(t.subject, R['申込']);
    // フォームの控え・お知らせ・社内の集計など、件名で先方に返信しないとわかるもの
    // ただし、こちらから送ったお知らせに先方が返信してきたら、ふつうのやり取りとして扱う
    var noReply = firstHit_(t.subject, R['対応不要（件名）']);
    if (noReply && customerRepliedToUs_(list)) noReply = '';
    var csSender = list.filter(function (m) { return addressIn_(m.fromEmail, R['CSへ（送信元）']); })[0];
    var salesSender = list.filter(function (m) { return addressIn_(m.fromEmail, R['セールスへ（送信元）']); })[0];
    var onlyRecord = list.length && list.every(function (m) {
      return m.fromKind === SENDER_KIND.AUTO || addressIn_(m.fromEmail, R['対応不要（送信元）']);
    });

    // フォームから届いた営業メール（売り込みなど）は、やることにしない
    var pitch = (csSender || salesSender) ? salesPitchWord(list, R) : '';

    if (noReply) {
      route = ROUTE.NONE; reason = '件名に「' + noReply + '」（先方に返信しないもの。記録として残す）';
    } else if (apply) {
      route = ROUTE.APPLY; reason = '件名に「' + apply + '」';
    } else if (pitch) {
      route = ROUTE.NONE; reason = 'フォームからの営業メール（「' + pitch + '」）。問い合わせではないので、やることにしない';
    } else if (csSender) {
      route = ROUTE.CS; reason = '送信元 ' + csSender.fromEmail + '（お問い合わせフォーム）';
    } else if (salesSender) {
      route = ROUTE.SALES; reason = '送信元 ' + salesSender.fromEmail + '（LP などからの問い合わせの通知）';
    } else if (onlyRecord) {
      route = ROUTE.NONE; reason = '自動の通知だけ（記録として残す）';
    } else if (!lastExternal) {
      var cs0 = firstHit_(kwText, R['CSへ']), sales0 = firstHit_(kwText, R['セールスへ']);
      if (!f.customerDomains.length && !f.agency) {
        // 社内だけのやり取り。CS への依頼の言葉があるときだけ CS に回す
        if (cs0) { route = ROUTE.CS; reason = '社内から CS への連絡（「' + cs0 + '」）'; }
        else if (sales0) { route = ROUTE.SALES; reason = '社内の連絡（「' + sales0 + '」）'; }
        else { route = ROUTE.NONE; reason = '社内だけのやり取り'; }
      } else {
        // 最後に送った側（CS が引き継いで返信したなら CS）に置く
        var lastMap = list.filter(function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; }).pop();
        route = !lastMap ? ROUTE.CHECK : lastMap.fromKind === SENDER_KIND.CS ? ROUTE.CS : ROUTE.SALES;
        reason = route === ROUTE.CHECK ? 'こちらから送ったが、送った人が CS かセールスかわからない' : 'こちらから送って、先方の返信待ち';
      }
    } else {
      var cs = firstHit_(kwText, R['CSへ']), sales = firstHit_(kwText, R['セールスへ']);
      var base = '', baseWhy = '';
      if (t.starterKind === SENDER_KIND.CS) { base = ROUTE.CS; baseWhy = 'CS が始めたスレッド'; }
      else if (t.starterKind === SENDER_KIND.SALES) { base = ROUTE.SALES; baseWhy = 'セールスが始めたスレッド'; }
      else {
        var g = String(t.groups || '');
        var toCs = ctx.csGroups.some(function (x) { return g.indexOf(x) >= 0; });
        var toSales = ctx.salesGroups.some(function (x) { return g.indexOf(x) >= 0; });
        if (toCs && !toSales) { base = ROUTE.CS; baseWhy = 'CS 宛てに届いた'; }
        else if (toSales && !toCs) { base = ROUTE.SALES; baseWhy = 'セールス宛てに届いた'; }
        // 両方に届いたものは、途中でこちらから返信した側（いちばん新しい返信）を手がかりにする
        var replier = list.filter(function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; }).pop();
        if (!base && replier) {
          base = replier.fromKind === SENDER_KIND.CS ? ROUTE.CS : ROUTE.SALES;
          baseWhy = (base === ROUTE.CS ? 'CS' : 'セールス') + 'が返信しているスレッド';
        }
      }
      if (cs && sales) {
        // 混ざっていても、こちらの誰かがもう返信していれば、最後に返信した人の側（CS／セールス）で受け持つ
        var mixedBy = list.filter(function (m) { return m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES; }).pop();
        var mixed = 'CS の話題（「' + cs + '」）とセールスの話題（「' + sales + '」）が混ざっている';
        if (mixedBy) {
          route = mixedBy.fromKind === SENDER_KIND.CS ? ROUTE.CS : ROUTE.SALES;
          reason = mixed + '。最後に返信した' + (route === ROUTE.CS ? ' CS ' : 'セールス') + 'へ';
        } else { route = ROUTE.CHECK; reason = mixed; }
      }
      else if (cs) { route = ROUTE.CS; reason = '「' + cs + '」' + (base && base !== ROUTE.CS ? '（' + baseWhy + '。言葉で CS へ）' : ''); }
      else if (sales) { route = ROUTE.SALES; reason = '「' + sales + '」' + (base && base !== ROUTE.SALES ? '（' + baseWhy + '。言葉でセールスへ）' : ''); }
      else if (base) { route = base; reason = baseWhy; }
      else { route = ROUTE.CHECK; reason = 'CS かセールスか決められない'; }
      if (!f.company) {
        // フリーメールからで会社がわからないものは、誰の話か決められないので要確認。
        // 会社のドメインからなら、まだ取引のない見込み客のこともあるので、行き先はそのままにする
        var fromFree = external.some(function (m) { return addressIn_(m.fromEmail, free); });
        if (fromFree && route !== ROUTE.CHECK) {
          route = ROUTE.CHECK; reason = 'フリーメールからで会社が特定できない（ルールでは ' + reason + '）';
        } else {
          reason += '（会社は特定できていない）';
        }
      }
    }

    // 担当：CS なら最後に返信した CS の人、セールスなら最後に送ったセールスの人
    var owner = '', ownerBy = '';
    var side = route === ROUTE.CS ? 'CS' : (route === ROUTE.SALES || route === ROUTE.APPLY) ? 'SALES' : '';
    for (var i = list.length - 1; i >= 0 && !owner; i--) {
      var who = replierOf_(list[i]);
      if (who && who.side === side && !gone[who.name]) { owner = who.name; ownerBy = 'このスレッドで返信した人'; }
    }
    // 返信した人がいなければ、先方のメールの宛名（書き出しの「○○様」）
    for (i = list.length - 1; i >= 0 && !owner && side; i--) {
      if (list[i].fromKind !== SENDER_KIND.EXTERNAL) continue;
      var to = addresseeOf_(list[i].excerpt, ctx.members);
      if (to && !gone[to.name] && (side === 'CS' ? to.role === 'CS' : to.role === 'セールス')) { owner = to.name; ownerBy = '先方のメールの宛名'; }
    }

    // 会社がわからず代理店だけわかるものは、代理店の名前を出す（代理店そのものとのやり取りのことが多い）
    if (!f.company && f.agency) { f.company = { name: f.agency.name }; f.companyBy = '代理店（エンドの会社は未特定）'; }

    return {
      threadId: t.threadId, lastDate: t.lastDate, subject: t.subject, route: route, reason: reason,
      company: f.company ? f.company.name : '', companyBy: f.companyBy, agency: f.agency ? f.agency.name : '',
      owner: owner, ownerBy: ownerBy, side: side, lastKind: t.lastKind, externalWrote: !!lastExternal, excerpt: t.lastExcerpt,
      groups: t.groups
    };
  });

  // 担当が決まらないものは、同じ会社のほかのやり取りで最後に返信した人（CS なら CS、セールスならセールス）、
  // それもなければ（セールスの行は）Zoho 商談の担当にする
  var history = {};
  found.forEach(function (f) {
    if (!f.company) return;
    var key = nameKey(f.company.name);
    f.list.forEach(function (m) {
      var who = replierOf_(m);
      if (!who || gone[who.name]) return;
      var h = history[key + '|' + who.side];
      if (!h || String(m.date) >= h.date) history[key + '|' + who.side] = { name: who.name, date: String(m.date) };
    });
  });
  var deals = ctx.dealOwners || {};
  out.forEach(function (o) {
    if (o.owner || !o.side || !o.company || o.companyBy.indexOf('代理店') === 0) return;
    var key = nameKey(o.company);
    var h = history[key + '|' + o.side];
    if (h) { o.owner = h.name; o.ownerBy = '同じ会社のほかのやり取りで返信した人（' + h.date.slice(0, 10) + '）'; return; }
    if (o.side === 'SALES' && deals[key] && !gone[deals[key]]) { o.owner = deals[key]; o.ownerBy = 'Zoho 商談の担当'; }
  });
  // CS の行で、それでも担当が決まらないものは、担当できる CS に順番に割り振る（同じスレッドはいつも同じ人）
  var csNames = ctx.members.filter(function (m) { return m.role === 'CS' && m.name && !gone[m.name]; })
    .map(function (m) { return m.name; }).sort();
  out.forEach(function (o) {
    if (o.owner || o.side !== 'CS' || !csNames.length) return;
    o.owner = csNames[stableHash_(o.threadId) % csNames.length]; o.ownerBy = '順番に割り振り';
  });
  out.forEach(function (o) { delete o.side; });
  return out;

  /** メッセージを送った CS・セールスの人（設定_メンバー）。CS はグループのアドレスから送るので署名で見分ける。 */
  function replierOf_(m) {
    var mem = memberByEmail[String(m.fromEmail).toLowerCase()];
    if (m.fromKind === SENDER_KIND.CS) {
      var name = (mem && mem.role === 'CS') ? mem.name
        : csNameFromText(m.excerpt + ' ' + (m.signature || ''), R['CSの署名'], ctx.members.filter(function (x) { return x.role === 'CS'; }));
      return name ? { side: 'CS', name: name } : null;
    }
    if (m.fromKind === SENDER_KIND.SALES && mem) return { side: 'SALES', name: mem.name };
    return null;
  }
}

// ---- ドメインから会社を決める ----

/** 文中のメールアドレスのドメイン（小文字、重なりなし）。 */
function mentionedDomains_(text) {
  var seen = {}, out = [];
  String(text || '').replace(/[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g, function (all, d) {
    d = d.toLowerCase();
    if (!seen[d]) { seen[d] = true; out.push(d); }
    return all;
  });
  return out;
}

/** 抜粋の終わり（「…」の前）で切れたアドレスのドメインの部分。6文字以上のものだけ。 */
function cutDomainPrefixes_(text) {
  var out = [];
  String(text || '').replace(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]{6,})…/g, function (all, d) { out.push(d.toLowerCase()); return all; });
  return out;
}

/** ドメインのうち、会社の名前にあたる部分（例：mail.kakuu-shoji.co.jp → kakuushoji）。 */
function domainLabel_(domain) {
  var parts = String(domain || '').toLowerCase().split('.');
  // 末尾の co.jp・com などを外し、残りのいちばん右（www・mail などなら、その左）
  while (parts.length > 1 && /^(jp|com|net|org|co|or|ne|ac|go|ed|lg|gr|biz|info|inc|tokyo|osaka|io|ai|tech|work|group|asia|example)$/.test(parts[parts.length - 1])) parts.pop();
  var label = parts[parts.length - 1] || '';
  if (/^(www|mail|mx|smtp)$/.test(label) && parts.length > 1) label = parts[parts.length - 2];
  return label.replace(/[^a-z0-9]/g, '');
}

var KANA_ROMAJI_ = {
  'キャ': 'kya', 'キュ': 'kyu', 'キョ': 'kyo', 'シャ': 'sha', 'シュ': 'shu', 'ショ': 'sho', 'チャ': 'cha', 'チュ': 'chu', 'チョ': 'cho',
  'ニャ': 'nya', 'ニュ': 'nyu', 'ニョ': 'nyo', 'ヒャ': 'hya', 'ヒュ': 'hyu', 'ヒョ': 'hyo', 'ミャ': 'mya', 'ミュ': 'myu', 'ミョ': 'myo',
  'リャ': 'rya', 'リュ': 'ryu', 'リョ': 'ryo', 'ギャ': 'gya', 'ギュ': 'gyu', 'ギョ': 'gyo', 'ジャ': 'ja', 'ジュ': 'ju', 'ジョ': 'jo',
  'ビャ': 'bya', 'ビュ': 'byu', 'ビョ': 'byo', 'ピャ': 'pya', 'ピュ': 'pyu', 'ピョ': 'pyo', 'ティ': 'ti', 'ディ': 'di', 'ファ': 'fa',
  'フィ': 'fi', 'フェ': 'fe', 'フォ': 'fo', 'ウィ': 'wi', 'ウェ': 'we', 'ウォ': 'wo', 'ヴァ': 'va', 'ヴィ': 'vi', 'ヴェ': 've', 'ヴォ': 'vo',
  'シェ': 'she', 'ジェ': 'je', 'チェ': 'che', 'デュ': 'dyu', 'トゥ': 'tu',
  'ア': 'a', 'イ': 'i', 'ウ': 'u', 'エ': 'e', 'オ': 'o', 'カ': 'ka', 'キ': 'ki', 'ク': 'ku', 'ケ': 'ke', 'コ': 'ko',
  'サ': 'sa', 'シ': 'shi', 'ス': 'su', 'セ': 'se', 'ソ': 'so', 'タ': 'ta', 'チ': 'chi', 'ツ': 'tsu', 'テ': 'te', 'ト': 'to',
  'ナ': 'na', 'ニ': 'ni', 'ヌ': 'nu', 'ネ': 'ne', 'ノ': 'no', 'ハ': 'ha', 'ヒ': 'hi', 'フ': 'fu', 'ヘ': 'he', 'ホ': 'ho',
  'マ': 'ma', 'ミ': 'mi', 'ム': 'mu', 'メ': 'me', 'モ': 'mo', 'ヤ': 'ya', 'ユ': 'yu', 'ヨ': 'yo',
  'ラ': 'ra', 'リ': 'ri', 'ル': 'ru', 'レ': 're', 'ロ': 'ro', 'ワ': 'wa', 'ヲ': 'o', 'ン': 'n',
  'ガ': 'ga', 'ギ': 'gi', 'グ': 'gu', 'ゲ': 'ge', 'ゴ': 'go', 'ザ': 'za', 'ジ': 'ji', 'ズ': 'zu', 'ゼ': 'ze', 'ゾ': 'zo',
  'ダ': 'da', 'ヂ': 'ji', 'ヅ': 'zu', 'デ': 'de', 'ド': 'do', 'バ': 'ba', 'ビ': 'bi', 'ブ': 'bu', 'ベ': 'be', 'ボ': 'bo',
  'パ': 'pa', 'ピ': 'pi', 'プ': 'pu', 'ペ': 'pe', 'ポ': 'po', 'ヴ': 'vu', 'ァ': 'a', 'ィ': 'i', 'ゥ': 'u', 'ェ': 'e', 'ォ': 'o'
};

/** カタカナと英字の名前をローマ字にする（ッは次の子音を重ね、ーは落とす）。ほかの文字（漢字など）があれば ''。 */
function kanaToRomaji_(name) {
  var s = String(name || ''), out = '', i = 0;
  while (i < s.length) {
    var two = s.substr(i, 2), one = s.charAt(i);
    if (KANA_ROMAJI_[two]) { out += KANA_ROMAJI_[two]; i += 2; continue; }
    if (one === 'ッ') { var nx = KANA_ROMAJI_[s.substr(i + 1, 2)] || KANA_ROMAJI_[s.charAt(i + 1)] || ''; out += nx.charAt(0); i++; continue; }
    if (one === 'ー') { i++; continue; }
    if (KANA_ROMAJI_[one]) { out += KANA_ROMAJI_[one]; i++; continue; }
    if (/[a-z0-9]/.test(one)) { out += one; i++; continue; }
    return '';
  }
  return out;
}

/**
 * 読みの比べ方：ローマ字の書き方の違い（c/k、l/r、v/b、shi/si、chi/ti、tsu/tu、fu/hu、ji/zi など）を寄せ、
 * 母音を落として子音の並びだけにする（例：「kakuureal」と「kakuuriaru」→ どちらも「kkrr」）。
 */
function soundKey_(s) {
  return String(s || '').toLowerCase()
    .replace(/ph/g, 'h').replace(/sh/g, 's').replace(/ch/g, 't').replace(/ts/g, 't').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/q/g, 'k').replace(/x/g, 'ks').replace(/l/g, 'r').replace(/v/g, 'b').replace(/f/g, 'h').replace(/j/g, 'z')
    .replace(/([^aeiouy])\1+/g, '$1').replace(/[aeiouy]/g, '');
}

/**
 * ドメインの名前に合う会社（辞書から）。英字の名前が同じなら「英字」、カタカナの読みの子音の並びが同じなら「読み（推定）」。
 * 読みでの一致は取り違えを避けるため、ドメインの名前が6文字以上・子音が4つ以上で、合う会社が1社だけのときにする。
 * @param {string} domain
 * @param {Array<{key:string}>} dict buildCompanyDictionary の結果
 * @return {?{company:Object, how:string}}
 */
function companyByDomainName(domain, dict) {
  var label = domainLabel_(domain);
  if (label.length < 3) return null;
  var latin = (dict || []).filter(function (d) {
    var k = String(d.key);
    return /^[a-z0-9]{3,}$/.test(k) && k === label;
  });
  if (latin.length === 1) return { company: latin[0], how: '英字' };
  var lk = soundKey_(label);
  if (label.length < 6 || lk.length < 4) return null;
  var byKana = (dict || []).filter(function (d) {
    var r = kanaToRomaji_(String(d.key));
    return r && soundKey_(r) === lk;
  });
  return byKana.length === 1 ? { company: byKana[0], how: '読み（推定）' } : null;
}

// ---- 署名などの手がかりから会社を決める ----

/**
 * 会社名の辞書で決められなかったスレッドの会社を、手がかり（companyHints）から決める。
 *  1. 手がかりの名前が辞書の会社と同じ（法人格・空白を除いて一致）なら、その会社
 *  2. 辞書にない会社（見込み客など）：先方が書いたメールの手がかり → 件名 → こちらが送ったメールの宛名、の順に、
 *     自社名（設定_振り分けの「会社名にしない言葉」）と代理店を除いた最初の名前
 *     こちらが送ったメールからは、法人格つきの名前だけを使う（「○○の△△です」はこちらの名乗りなので）
 * @param {string} subject
 * @param {Array<Object>} list スレッドのメッセージ（古い順）{fromKind, companyHints}
 * @param {Object} ctx routeThreads の ctx（companies, rules, agencyIndex）
 * @return {?{company:{name:string}, by:string}}
 */
function companyFromHints(subject, list, ctx) {
  var stop = {};
  (ctx.rules['会社名にしない言葉'] || []).forEach(function (w) { stop[nameKey(w)] = true; });
  var agencies = ctx.agencyIndex || {};
  var byKey = {};
  (ctx.companies || []).forEach(function (d) { byKey[d.key] = d; });
  var hasForm = function (n) { return nameKey(n) !== cleanText(n).replace(/[\s・.,、。'"「」『』]/g, '').toLowerCase(); };
  var groups = [];
  // 先方の新しいメールから。送り主の表示名（「ミナト商事株式会社 山田」）を本文の手がかりより先に
  list.slice().reverse().forEach(function (m) {
    if (m.fromKind !== SENDER_KIND.EXTERNAL) return;
    var fromName = companyHints(m.fromName || '').map(function (h) { return h.name; });
    groups.push({ from: 'ext', names: fromName.concat(String(m.companyHints || '').split('、')) });
  });
  // フォームの通知（LP・お問い合わせ。送信元は noreply など自動）の「会社名」欄
  list.slice().reverse().forEach(function (m) {
    if (m.fromKind === SENDER_KIND.AUTO) groups.push({ from: 'auto', names: String(m.companyHints || '').split('、') });
  });
  groups.push({ from: 'subject', names: companyHints(subject).map(function (h) { return h.name; }) });
  // こちらから送ったメール（宛名・引用されたお客様の署名）。辞書の会社と同じ名前なら法人格がなくても使う
  list.slice().reverse().forEach(function (m) {
    if (m.fromKind === SENDER_KIND.CS || m.fromKind === SENDER_KIND.SALES) {
      groups.push({ from: 'ours', names: String(m.companyHints || '').split('、') });
    }
  });
  var stopKeys = Object.keys(stop);
  // 自社名で始まる名前（「株式会社（自社名）の山川」「（自社名）海野」）も使わない。短すぎる言葉は前方一致にしない
  var stopped = function (k) {
    return stopKeys.some(function (w) { return k === w || (w.length >= 3 && k.indexOf(w) === 0); });
  };
  var usable = function (n) { var k = nameKey(n); return k.length >= 2 && !stopped(k) && !agencies[k]; };
  // 後ろについた人の名前（「株式会社ミナトの山田」）を落とす
  var trimPerson = function (n) { return String(n).replace(/の[一-龥]{1,4}$/, ''); };
  // 辞書にない会社として出すのは、法人格つきの名前か、カタカナ・英字3文字以上の名前だけ
  // （漢字だけの短い言葉は「参加者」のように会社名でないことが多い）
  var looksLikeCompany = function (n) {
    // ひらがなの入った名前（文の一部を拾ったもの）は使わない
    if (/[ぁ-ん]/.test(stripLegalForms(n))) return false;
    return hasForm(n) || /^[ァ-ヶーA-Za-z0-9&＆・ ]{3,}$/.test(cleanText(n));
  };
  // 1. 辞書の会社と同じ名前
  for (var i = 0; i < groups.length; i++) {
    for (var j = 0; j < groups[i].names.length; j++) {
      var n = groups[i].names[j];
      var hit = n && usable(n) && (byKey[nameKey(n)] || byKey[nameKey(trimPerson(n))]);
      if (hit) return { company: hit, by: '署名など（' + n + '）' };
    }
  }
  // 2. 辞書にない会社。こちらから送ったメールの名前は法人格つきだけ。
  //    フォームの通知（LP・お問い合わせ）のいちばん初めの名前は「会社名」欄なので、法人格がなくても使う（「ミナト電力サービス」など）
  for (i = 0; i < groups.length; i++) {
    for (j = 0; j < groups[i].names.length; j++) {
      n = groups[i].names[j];
      n = n ? trimPerson(n) : n;
      if (!n || !usable(n)) continue;
      if (groups[i].from === 'ours' && !hasForm(n)) continue;
      var formField = groups[i].from === 'auto' && j === 0 && !/[ぁ-ん]/.test(stripLegalForms(n)) && nameKey(n).length >= 3;
      if (formField || looksLikeCompany(n)) return { company: { name: n }, by: '署名など・未登録の会社（' + n + '）' };
    }
  }
  return null;
}

/**
 * 文中の代理店の名前（設定_代理店の名前と別名）。終わりの1文字が違う書き間違いも、7文字以上なら当てる。
 * 英字だけの名前は、ほかの英単語の一部に当たらないよう、単語として出てきたときだけ。
 * @param {string} text
 * @param {Object<string,{id,name}>} agencyIndex buildAgencyIndex の結果
 * @return {?{id:string, name:string}}
 */
function agencyInText(text, agencyIndex) {
  var raw = cleanText(text).toLowerCase();
  var keyText = nameKey(text);
  if (!keyText) return null;
  var keys = Object.keys(agencyIndex || {}).filter(function (k) { return k.length >= 4; })
    .sort(function (a, b) { return b.length - a.length; });
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (/^[a-z0-9&]+$/.test(k)) {
      if (new RegExp('(^|[^a-z0-9])' + k.replace(/&/g, '\\&') + '([^a-z0-9]|$)').test(raw)) return agencyIndex[k];
    } else if (keyText.indexOf(k) >= 0 || (k.length >= 7 && keyText.indexOf(k.slice(0, -1)) >= 0)) {
      return agencyIndex[k];
    }
  }
  return null;
}

// ---- 人の直し（画面の「直す」から。入力_振り分けの修正・入力_ドメインの会社） ----

/** 人が直せる項目。入力_振り分けの修正の「項目」列の言葉。 */
var ROUTE_FIX_FIELD = { ROUTE: '行き先', COMPANY: '会社', OWNER: '担当' };

/**
 * 入力_振り分けの修正の行から、スレッドごと・項目ごとにいちばん新しい直しを選ぶ。
 * @param {Array<Array>} rows [日時, スレッドID, 項目, 値, だれ, メモ]
 * @return {Object<string, Object<string, {value:string, by:string, at:string}>>} スレッドID → 項目 → 直し
 */
function latestRouteFixes(rows) {
  var out = {};
  rows.forEach(function (r) {
    var at = normalizeDateTime(r[0]), id = String(r[1] || ''), field = String(r[2] || '').trim();
    if (!id || !field) return;
    var byField = out[id] = out[id] || {};
    if (!byField[field] || at >= byField[field].at) byField[field] = { value: String(r[3] == null ? '' : r[3]).trim(), by: String(r[4] || ''), at: at };
  });
  return out;
}

/**
 * 入力_ドメインの会社の行から、ドメイン → 会社 を作る（新しい行が勝つ。会社が空なら覚えたのを消す）。
 * @param {Array<Array>} rows [日時, ドメイン, 会社, だれ, 元のスレッド]
 */
function knownDomainsFrom(rows) {
  var latest = {};
  rows.forEach(function (r) {
    var at = normalizeDateTime(r[0]), d = String(r[1] || '').trim().toLowerCase();
    if (d && (!latest[d] || at >= latest[d].at)) latest[d] = { at: at, company: String(r[2] || '').trim() };
  });
  var out = {};
  Object.keys(latest).forEach(function (d) { if (latest[d].company) out[d] = latest[d].company; });
  return out;
}

/**
 * 振り分けの1件に人の直しを当てる。行き先・会社・担当を上書きし、fixed に「何をだれが直したか」を入れる。
 * 理由（reason）は自動の理由のまま残す（同じ直しを何度当てても同じ結果になる）。
 * @param {Object} r routeThreads の1件
 * @param {?Object<string,{value,by,at}>} fix latestRouteFixes の1スレッド分
 */
function applyRouteFix(r, fix) {
  var out = Object.assign({}, r, { fixed: '' });
  if (!fix) return out;
  var notes = [];
  var f = fix[ROUTE_FIX_FIELD.ROUTE];
  if (f && f.value) { out.route = f.value; notes.push('行き先（' + f.by + '）'); }
  f = fix[ROUTE_FIX_FIELD.COMPANY];
  if (f && f.value) { out.company = f.value; out.companyBy = '人が決めた'; notes.push('会社（' + f.by + '）'); }
  f = fix[ROUTE_FIX_FIELD.OWNER];
  if (f && f.value) { out.owner = f.value; out.ownerBy = '人が決めた'; notes.push('担当（' + f.by + '）'); }
  out.fixed = notes.join('、');
  return out;
}

/**
 * 直してよいか（§24.2）。CS・管理者はすべて、セールスはセールスと要確認の行だけ。
 * @param {string} role
 * @param {string} route
 */
function canFixRoute(role, route) {
  if (role === '管理者' || role === 'CS') return true;
  if (role === 'セールス') return route === ROUTE.SALES || route === ROUTE.CHECK;
  return false;
}
