/**
 * 受注シート（orders）の1行を CSボードの形に読み替える（純粋関数）。
 * 要件定義 §9.2（会社名欄の型）、§18.5（9/1〜9/7 の古い形式）。
 */

var ORDER_MARKS_RE = /^[\u{1F338}\u{1F992}\u{1F35A}\s]+/u; // 🌸 🦒 🍚
var LEGAL_FORM_RE = /(株式会社|有限会社|合同会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|社会福祉法人|医療法人社団|医療法人財団|医療法人|学校法人|弁理士法人|税理士法人|\(株\))/;

/**
 * 会社名欄を分解する。
 * @param {string} raw 受注シート I 列の値
 * @param {function(string):?Object} findAgency 名前から代理店を引く関数（なければ null）
 * @param {function(string):boolean=} isMedia 言葉が媒体名かを答える関数（設定_媒体から。なければ見ない）。
 *   「株式会社Ｘ OfferBox」のように、英字の社名のうしろに書かれた媒体名を社名に含めないために使う
 * @return {{company:string, operator:string, agencyHint:string, subAgency:string,
 *           forAgent:boolean, added:boolean, selfUse:boolean, resale:boolean, notes:string[]}}
 */
function parseCompanyCell(raw, findAgency, isMedia) {
  findAgency = findAgency || function () { return null; };
  var out = { company: '', operator: '', agencyHint: '', subAgency: '',
              forAgent: false, added: false, selfUse: false, resale: false, successFee: false, notes: [] };
  // (株)(有) はかっことして扱わないよう、先に法人格の言葉に戻す
  var s = cleanText(raw).replace(/\(株\)/g, '株式会社').replace(/\(有\)/g, '有限会社');

  if (/\[for ?AG\]|\(for ?AGENT\)|forエージェント/i.test(s)) out.forAgent = true;
  s = s.replace(/\[for ?AG\]|\(for ?AGENT\)/gi, '').replace(ORDER_MARKS_RE, '').trim();
  // 先頭の角かっこはメモ（「[追加]」「[成果報酬]」「[Ｘへ15%]」など）。会社名には含めない
  for (var lead; (lead = s.match(/^\[([^\[\]]*)\]/));) {
    var memo = lead[1].trim();
    if (memo === '追加') out.added = true;
    else if (memo === '成果報酬') out.successFee = true;
    else if (memo) out.notes.push(memo);
    s = s.slice(lead[0].length).replace(ORDER_MARKS_RE, '').trim();
  }

  // かっこより前の部分（「株式会社Ｘ Ｙ(代理店:…)」の「株式会社Ｘ Ｙ」）。英字の社名がどこまでかを決めるのに使う
  var head = s.split('(')[0];

  // かっこの中身を取り出して意味ごとに振り分ける
  var groups = [];
  var take = function (_, inner) { groups.push(inner.trim()); return ' '; };
  // 「（無（直販））」のような二重のかっこは内側から順に外す
  for (var guard = 0; guard < 5 && /\([^()]*\)/.test(s); guard++) s = s.replace(/\(([^()]*)\)/g, take);
  // 閉じかっこが欠けた末尾の「(…」も拾う
  s = s.replace(/\(([^()]*)$/, take);

  groups.forEach(function (g) {
    if (/内部利用/.test(g)) {
      // 「内部利用：利用企業」「内部利用エンド：利用企業」「内部利用エンドユーザー：利用企業」「内部利用エンド利用企業」
      var m = g.match(/内部利用\s*(?:エンド(?:ユーザー)?\s*[:：]?|[:：])\s*(.+)$/);
      var before = g.split(/内部利用/)[0].replace(/[\/:：\s]+$/, '').trim();
      if (before) {
        var mm = before.match(/^(.+?)\s*[:：]\s*(.+)$/);
        if (mm) { out.agencyHint = mm[1].trim(); out.subAgency = mm[2].trim(); }
        else out.agencyHint = before;
      }
      if (m) {
        // 「運用会社（内部利用：利用企業）」：かっこの外が運用会社
        out.company = m[1].trim();
        out.operator = 'pending';
      } else {
        // 「利用企業（代理店/内部利用）」：かっこの外が利用企業、運用は代理店
        out.operator = before;
      }
    } else if (/^エンド(?:ユーザー)?\s*[:：]/.test(g)) {
      // 「運用会社 内部利用（エンド：利用企業）」
      out.company = g.replace(/^エンド(?:ユーザー)?\s*[:：]\s*/, '').trim();
      out.operator = 'pending';
    } else if (/^(経由|代理店)\s*[:：]/.test(g)) {
      out.agencyHint = g.replace(/^(経由|代理店)\s*[:：]\s*/, '').trim();
    } else if (/再販/.test(g)) {
      out.resale = true;
      out.agencyHint = g.split(/[\/:：]/)[0].trim();
    } else if (g === '自社採用') {
      out.selfUse = true;
    } else if (/[:：]/.test(g)) {
      var p = g.split(/[:：]/);
      out.agencyHint = p[0].trim();
      out.subAgency = p.slice(1).join(':').trim();
    } else if (findAgency(g)) {
      out.agencyHint = g;
    } else if (g) {
      out.notes.push(g);
    }
  });

  // かっこの外の「Ｘ 内部利用：Ｙ」（古い形式）。「Ｘ 内部利用エンドＹ」のように「：」がない書き方も読む
  var outside = s.match(/^(.*?)\s*内部利用\s*(?:エンド(?:ユーザー)?\s*[:：]?|[:：])\s*(.+)$/);
  if (outside) {
    out.operator = firstCompanyToken_(outside[1], null, isMedia);
    out.company = firstCompanyToken_(outside[2], null, isMedia);
    return finish_(out);
  }

  var base = firstCompanyToken_(s, head, isMedia);
  if (out.operator === 'pending') {
    out.operator = base;
    if (!out.company) out.company = base;
  } else {
    out.company = base;
  }
  return finish_(out);
}

/** 会社名の書き方をそろえる（重なった法人格、法人格のあとの空白、「/」「※」より後ろを落とす）。 */
function companyTextNorm_(s) {
  return cleanText(s).replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1')
    .split(/[\/／※]/)[0].trim();
}

/**
 * 「株式会社RITA Partners」のように、法人格のあとに英字の言葉が空白をはさんで続く社名を、1つの名前として返す。
 * どこまでが社名かを決められるときだけ返す（決められなければ ''）：
 *   - 文の終わりまで英字の言葉だけ（「株式会社RITA Partners」）
 *   - 英字の言葉のあとに「、」や媒体名が来る（「株式会社Ｘ Ｙ OfferBox, 3ヶ月」→「株式会社Ｘ Ｙ」）
 * 英字の言葉のあとに日本語のメモや日付が続くもの（「株式会社Ｘ Ｙ 月末基準」）は決められない。
 * @param {string} t そろえた文（companyTextNorm_ の結果）
 * @param {string} form 先頭の法人格
 * @param {function(string):boolean=} isMedia
 */
function spacedLatinName_(t, form, isMedia) {
  if (t.indexOf(form) !== 0) return '';
  var toks = t.slice(form.length).trim().split(' '), words = [], sure = false;
  for (var i = 0; i < toks.length; i++) {
    var w = toks[i].split(/[,、，]/)[0], cut = w !== toks[i];
    if (i && isMedia && (isMedia(w) || (i + 1 < toks.length && isMedia(w + toks[i + 1].split(/[,、，]/)[0])))) { sure = true; break; }
    if (!/^[A-Za-z][A-Za-z0-9&.]*$/.test(w)) break;
    if (words.length === 4) return ''; // 英字の言葉が長く続くのは社名ではなく英文
    words.push(w);
    if (cut || i === toks.length - 1) { sure = true; break; }
  }
  return sure && words.length ? form + words.join(' ') : '';
}

/**
 * 先頭の会社名だけを取り出す（後ろに続く媒体名やメモを落とす）。
 * @param {string} s かっこを除いた文
 * @param {?string} head かっこより前の部分（なければ s の全部で見る）
 * @param {function(string):boolean=} isMedia
 */
function firstCompanyToken_(s, head, isMedia) {
  var t = companyTextNorm_(s);
  if (!t) return '';
  var m = t.match(LEGAL_FORM_RE);
  if (m) {
    var idx = t.indexOf(m[0]);
    if (idx === 0) {
      // 「株式会社RITA Partners」「株式会社RITA Partners(代理店:…)」：英字の言葉が空白をはさんで続く社名
      var spaced = spacedLatinName_(head == null ? t : companyTextNorm_(head), m[0], isMedia);
      if (spaced) return spaced;
      // 「株式会社ＸＹＺ 媒体…」：法人格のあとの最初の空白まで
      var rest = t.slice(m[0].length).trim();
      return (m[0] + rest.split(' ')[0]).trim();
    }
    // 「ＸＹＺ株式会社 媒体…」：法人格まで
    return t.slice(0, idx + m[0].length).trim();
  }
  return t.split(' ')[0];
}

function finish_(out) {
  if (out.operator === 'pending') out.operator = '';
  out.company = cleanText(out.company)
    .replace(/(株式会社)+/g, '株式会社')
    .replace(/^(株式会社|有限会社|合同会社)\s+/, '$1')
    .split(/[\/／※]/)[0].replace(/\s*内部利用$/, '').trim();
  // 「株式会社Ｘ自社採用」：会社名のうしろに続けて書かれた「自社採用」は会社名に含めない
  var self = out.company.match(/^(.+?)\s*自社(?:採用|利用)$/);
  if (self && nameKey(self[1])) { out.company = self[1]; out.selfUse = true; }
  if (!nameKey(out.company)) out.company = ''; // 「株式会社」だけ、などは読めないものとして扱う
  out.operator = cleanText(out.operator);
  return out;
}

/** 受注の種類（D:延長, E:トライアル）。 */
function orderKind(extension, trial) {
  if (asBool_(trial)) return 'トライアル';
  if (asBool_(extension)) return '延長';
  return '本契約';
}

function asBool_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

/**
 * 代理店の索引を作る。rows は設定_代理店の [管理番号, 代理店名, 別名, ドメイン, ...]。
 * 戻り値は名前（正規化キー）→ {id, name} の対応。
 */
function buildAgencyIndex(rows) {
  var idx = {};
  rows.forEach(function (r) {
    var id = String(r[0] || '').trim(), name = String(r[1] || '').trim();
    if (!id || !name) return;
    var entry = { id: id, name: name };
    [name].concat(String(r[2] || '').split(/[、,]/)).forEach(function (a) {
      var k = nameKey(a);
      if (k && !idx[k]) idx[k] = entry;
    });
  });
  return idx;
}

/** 代理店名の記入から代理店を引く。直販は {id:'DIRECT'}。見つからなければ null。 */
function lookupAgency(index, text) {
  var t = cleanText(text);
  if (!t) return null;
  if (/直販|^無/.test(t)) return { id: 'DIRECT', name: '直販' };
  return index[nameKey(t)] || null;
}
