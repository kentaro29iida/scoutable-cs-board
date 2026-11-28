/**
 * 会社名・代理店名の照合用の正規化（純粋関数。GAS と Node のテストの両方で動く）。
 * 要件定義 §9.1。
 */

/** NFKC で直らない異体字・記号の置き換え表。必要に応じて足す。 */
var VARIANT_CHARS = {
  '⻄': '西', // ⻄ CJK部首補助（NFKC で直らない）
  '⺟': '母', // ⺟
  '‧': '・', // ‧ ハイフネーションポイント
  '・': '・',
  '･': '・'
};

/** 法人格。照合キーと表示用の短い社名の両方で外す。 */
var LEGAL_FORMS = [
  '株式会社', '有限会社', '合同会社', '合資会社', '合名会社',
  '一般社団法人', '一般財団法人', '公益社団法人', '公益財団法人',
  '社会福祉法人', '社会医療法人財団', '社会医療法人', '医療法人社団', '医療法人財団', '医療法人',
  '学校法人', '弁理士法人', '税理士法人', '生活協同組合連合会', '生活協同組合',
  '(株)', '(有)', '(合)'
];

function replaceVariants_(s) {
  return String(s == null ? '' : s).replace(/[⻄⺟‧・･]/g, function (c) {
    return VARIANT_CHARS[c] || c;
  });
}

/** NFKC と異体字の置き換えをしてから前後の空白を落とす。表示にも使える形。 */
function cleanText(s) {
  return replaceVariants_(String(s == null ? '' : s).normalize('NFKC')).replace(/\s+/g, ' ').trim();
}

/** 法人格を外す。表示用（空白は残す）。 */
function stripLegalForms(s) {
  var t = cleanText(s);
  LEGAL_FORMS.forEach(function (f) {
    t = t.split(f).join(' ');
  });
  return t.replace(/\s+/g, ' ').trim();
}

/** 照合キー：法人格・空白・中黒・記号を外して英字を小文字にする。 */
function nameKey(s) {
  return stripLegalForms(s)
    .replace(/[\s・.,、。'"「」『』]/g, '')
    .toLowerCase();
}

/**
 * 見出し行から列の位置を探す（0 始まり。なければ -1）。
 * 既存シートの列は動くことがあるので、位置ではなく見出しの言葉で探す。
 */
function findColumn(header, pattern) {
  for (var i = 0; i < header.length; i++) {
    if (pattern.test(cleanText(header[i]))) return i;
  }
  return -1;
}
