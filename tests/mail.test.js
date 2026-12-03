// メールの読み替え（§4.4・§17.1）。架空のアドレス・架空の文面だけで確かめる。
const test = require('node:test');
const assert = require('node:assert');
const g = require('./load')();
const J = (x) => JSON.parse(JSON.stringify(x));

test('宛先の分解：名前つき、引用符の中のカンマ、大文字', () => {
  assert.deepStrictEqual(J(g.parseAddressList('"山田, 太郎" <Taro@Example.co.jp>, hanako@sample.jp')), [
    { name: '山田, 太郎', email: 'taro@example.co.jp', domain: 'example.co.jp' },
    { name: '', email: 'hanako@sample.jp', domain: 'sample.jp' },
  ]);
  assert.deepStrictEqual(J(g.parseAddressList('')), []);
});

const ctx = {
  members: { 'cs1@ourco.jp': 'CS', 'sales1@ourco.jp': 'セールス', 'admin@ourco.jp': '管理者' },
  csGroups: ['cs-team@ourco.jp'],
  salesGroups: ['sales-team@ourco.jp'],
  internalDomains: ['ourco.jp'],
};

test('送信元の区分', () => {
  assert.strictEqual(g.senderKind('cs1@ourco.jp', ctx), 'CS');
  assert.strictEqual(g.senderKind('cs-team@ourco.jp', ctx), 'CS');
  assert.strictEqual(g.senderKind('sales1@ourco.jp', ctx), 'セールス');
  assert.strictEqual(g.senderKind('admin@ourco.jp', ctx), '社内');
  assert.strictEqual(g.senderKind('someone@ourco.jp', ctx), '社内');
  assert.strictEqual(g.senderKind('no-reply@service.example', ctx), '自動');
  assert.strictEqual(g.senderKind('mail-noreply@service.example', ctx), '自動');
  assert.strictEqual(g.senderKind('drive-shares-dm-noreply@service.example', ctx), '自動');
  assert.strictEqual(g.senderKind('noreplyman@client.example', ctx), '外部', '名前の一部に noreply を含むだけなら外部');
  assert.strictEqual(g.senderKind('tanaka@client.example', ctx), '外部');
});

const rules = [
  { kind: '送信元', value: 'forms-noreply@example.com', condition: '', note: 'フォームの控え' },
  { kind: '送信元', value: 'lp.example', condition: '件名に「資料」', note: 'LPの資料DL通知' },
  { kind: '送信元', value: 'news.example', condition: '', note: '一斉配信' },
  { kind: '件名', value: 'リリース情報', condition: '', note: '一斉送信' },
];

test('除外ルール：アドレス・ドメイン（サブドメイン含む）・件名・追加の条件', () => {
  assert.strictEqual(g.exclusionReason({ from: 'forms-noreply@example.com', subject: 'x' }, rules), 'フォームの控え');
  assert.strictEqual(g.exclusionReason({ from: 'info@mail.news.example', subject: 'x' }, rules), '一斉配信');
  assert.strictEqual(g.exclusionReason({ from: 'a@lp.example', subject: '資料ダウンロードのお知らせ' }, rules), 'LPの資料DL通知');
  assert.strictEqual(g.exclusionReason({ from: 'a@lp.example', subject: 'トライアルのお申込み' }, rules), '', '資料でなければ取り込む');
  assert.strictEqual(g.exclusionReason({ from: 'a@client.example', subject: '【リリース情報】新機能' }, rules), '一斉送信');
  assert.strictEqual(g.exclusionReason({ from: 'a@notnews.example', subject: 'ご相談' }, rules), '', 'ドメインの一部一致はしない');
});

test('最新部分の取り出し：引用・署名を落とす', () => {
  const body = [
    '架空商事 採用ご担当者様', '', 'お世話になっております。', '送信が止まっているようです。', '',
    '--', 'カスタマーサクセスチーム 架空', '',
    '2026年11月27日(金) 10:00 Tanaka <t@client.example>:', '> 前回の内容',
  ].join('\n');
  assert.strictEqual(g.latestText(body), '架空商事 採用ご担当者様\n\nお世話になっております。\n送信が止まっているようです。');
  assert.strictEqual(g.latestText('了解しました。\nOn Fri, Nov 27, 2026 at 10:00 AM X <x@y.example> wrote:\n> old'), '了解しました。');
  assert.strictEqual(g.latestText('ご確認ください。\n-----Original Message-----\nFrom: x'), 'ご確認ください。');
  assert.strictEqual(g.latestText('━━━━━━━━\n本文です\n━━━━━━━━\n署名'), '━━━━━━━━\n本文です', '先頭の罫線は飾りとして残す');
});

test('抜粋：1行にして先頭 n 文字', () => {
  assert.strictEqual(g.makeExcerpt('あいう\nえお\n> 引用', 4), 'あいう…');
  assert.strictEqual(g.makeExcerpt('短い', 10), '短い');
  // フォームの通知：罫線の下に会社名・電話の欄が並ぶ。ふつうは署名とみなして落とすが、自動の通知（keepBelowRule）では残す
  const form = 'New response\n--------------------------\n\nform1 of サンプルLP.\n\ncompany\n\n株式会社ミナト商事\n\nName\n\n架空 太郎\n\n' +
    'TEL\n\n03-0000-0000\n\nCheckbox\n\nその他\n\nMessage\n\n突然のご連絡失礼いたします。\n> 引用';
  assert.strictEqual(g.makeExcerpt(form, 400), 'New response');
  assert.strictEqual(g.makeExcerpt(form, 400, true),
    'New response -------------------------- form1 of サンプルLP. company 株式会社ミナト商事 Name 架空 太郎 TEL 03-0000-0000 Checkbox その他 Message 突然のご連絡失礼いたします。');
  assert.strictEqual(g.htmlToText('<div>一行目<br>二行目</div><blockquote>引用</blockquote>&amp;'), '一行目\n二行目\n\n&');
});

test('スレッドのまとめ：起点・最後・外部が書いたか・除外', () => {
  const m = (o) => Object.assign({ threadId: 't1', excluded: '', externalDomains: '', groups: '', excerpt: '' }, o);
  const threads = J(g.buildThreads([
    m({ date: '2026-11-28 10:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', subject: '継続のご確認', groups: 'cs-team@ourco.jp', externalDomains: 'client.example', excerpt: 'ご確認ください' }),
    m({ date: '2026-11-28 15:00', fromEmail: 'tanaka@client.example', fromKind: '外部', subject: 'Re: 継続のご確認', externalDomains: 'client.example', excerpt: '継続します' }),
    m({ threadId: 't2', date: '2026-11-28 09:00', fromEmail: 'info@news.example', fromKind: '外部', subject: 'お知らせ', excluded: '一斉配信' }),
  ]));
  assert.strictEqual(threads.length, 2);
  const t1 = threads.find((t) => t.threadId === 't1');
  assert.strictEqual(t1.count, 2);
  assert.strictEqual(t1.starterKind, 'CS');
  assert.strictEqual(t1.lastKind, '外部');
  assert.strictEqual(t1.externalWrote, true);
  assert.strictEqual(t1.lastExcerpt, '継続します');
  assert.strictEqual(t1.lastExternalDate, '2026-11-28 15:00');
  assert.strictEqual(t1.lastMapDate, '2026-11-28 10:00');
  assert.strictEqual(t1.groups, 'cs-team@ourco.jp');
  const t2 = threads.find((t) => t.threadId === 't2');
  assert.strictEqual(t2.excludeReason, '一斉配信');
  assert.strictEqual(t2.externalWrote, false);
});

test('グループ経由の送信元は、本当の送信元に直す', () => {
  const via = { name: "'山田 太郎' via 架空チーム", email: 'sales-team@ourco.jp', domain: 'ourco.jp' };
  assert.deepStrictEqual(J(g.resolveSender(via, 'taro@client.example', '', ctx)),
    { name: '山田 太郎', email: 'taro@client.example', domain: 'client.example' });
  assert.deepStrictEqual(J(g.resolveSender(via, '', 'sales-team@ourco.jp, taro@client.example', ctx)).email, 'taro@client.example');
  const own = { name: '架空CS', email: 'cs-team@ourco.jp', domain: 'ourco.jp' };
  assert.deepStrictEqual(J(g.resolveSender(own, 'cs-team@ourco.jp', '', ctx)), own, 'CS がグループのアドレスで送ったものはそのまま');
  const direct = { name: '田中', email: 't@client.example', domain: 'client.example' };
  assert.deepStrictEqual(J(g.resolveSender(direct, '', '', ctx)), direct);
});

test('一斉送信への返信は、件名のルールで除外しない', () => {
  assert.strictEqual(g.exclusionReason({ from: 'a@client.example', subject: 'Re: ※リリース情報※新機能' }, rules), '');
  assert.strictEqual(g.exclusionReason({ from: 'info@mail.news.example', subject: 'Re: お知らせ' }, rules), '一斉配信', '送信元のルールは当てる');
});

test('引用の始まり：日本語の日時つき、《》つき', () => {
  assert.strictEqual(g.latestText('承知しました。\n\n2026年11月27日(金) 17:29 架空 太郎 <t@client.example>:\n\n> 前回'), '承知しました。');
  assert.strictEqual(g.latestText('お願いします。\n\n《"架空CS" <cs-team@ourco.jp>》：\n\n前回の本文'), 'お願いします。');
  assert.strictEqual(g.latestText('了解です。\n\n2026年11月27日(金) 14:53 \'架空\' via 架空チーム <cs-team@ourco.jp\n>:\n> 前回'), '了解です。');
  assert.strictEqual(g.latestText('本文\n-*-*-*-*-*-*-*-*-\n架空商事\n架空 太郎'), '本文', '-*-*- の罫線で署名を落とす');
});

test('スレッドの足し込み：前の結果に新しいメッセージだけを足しても、全件から作り直したのと同じになる', () => {
  const m = (o) => Object.assign({ excluded: '', externalDomains: '', groups: '', excerpt: '' }, o);
  const all = [
    m({ threadId: 't1', date: '2026-11-30 09:00', fromEmail: 'cs-team@ourco.jp', fromKind: 'CS', subject: '継続のご確認', groups: 'cs-team@ourco.jp', excerpt: '確認' }),
    m({ threadId: 't2', date: '2026-11-30 09:30', fromEmail: 'info@news.example', fromKind: '外部', subject: 'お知らせ', excluded: '一斉配信' }),
    m({ threadId: 't1', date: '2026-11-30 12:00', fromEmail: 'tanaka@client.example', fromKind: '外部', subject: 'Re: 継続のご確認', externalDomains: 'client.example', excerpt: '継続します' }),
    m({ threadId: 't2', date: '2026-11-30 13:00', fromEmail: 'sato@client.example', fromKind: '外部', subject: 'Re: お知らせ', externalDomains: 'client.example', excerpt: '質問です' }),
    m({ threadId: 't1', date: '2026-11-30 15:00', fromEmail: 'cs1@ourco.jp', fromKind: 'CS', subject: 'Re: 継続のご確認', externalDomains: 'client.example', excerpt: 'ありがとうございます' }),
  ];
  const once = J(g.buildThreads(all));
  // 1回目は前半だけ、2回目は（シートから読み戻した形＝文字の値で）残りを足す
  const first = J(g.buildThreads(all.slice(0, 2))).map((t) => Object.assign(t, { count: String(t.count), externalWrote: String(t.externalWrote).toUpperCase() }));
  const twice = J(g.buildThreads(all.slice(2), first));
  assert.deepStrictEqual(twice, once);
  const t2 = once.find((t) => t.threadId === 't2');
  assert.strictEqual(t2.excludeReason, '', '一斉配信に外部が返信したら、スレッドは除外しない');
  assert.strictEqual(t2.lastKind, '外部');
});

test('署名：本文の途中の罫線の囲みは残し、会社名や電話が続く罫線から下を落とす', () => {
  const body = [
    '架空様', '', 'アカウントを発行しました。以下のメールが届いているかご確認ください。',
    '-----------------------------------------', '送信元：no-reply@service.example', '件名：アカウント発行のお知らせ',
    '-----------------------------------------', '', 'また、募集要件については別途ご案内します。', '', 'よろしくお願いいたします。',
    '', '＊---------------------------------------------------------＊', '株式会社架空', '架空チーム 架空 太郎',
  ].join('\n');
  const t = g.latestText(body);
  assert.match(t, /送信元：no-reply/);
  assert.match(t, /募集要件については別途/);
  assert.doesNotMatch(t, /架空チーム/);
});

test('日時の書き方をそろえる', () => {
  assert.strictEqual(g.normalizeDateTime('2026/11/28 16:13:00'), '2026-11-28 16:13');
  assert.strictEqual(g.normalizeDateTime('2026-11-28 16:13'), '2026-11-28 16:13');
  assert.strictEqual(g.normalizeDateTime('2026/1/5 9:05'), '2026-01-05 09:05');
  assert.strictEqual(g.normalizeDateTime(''), '');
});

test('前の版のスレッド一覧（日付型にされて「2026/11/28 16:13:00」になった日時）にも正しく足せる', () => {
  const prior = [{ threadId: 't1', subject: '件名', firstDate: '2026/11/28 16:13:00', lastDate: '2026/11/28 16:13:00',
    count: '1', starterKind: 'CS', starter: 'cs-team@ourco.jp', lastKind: 'CS', last: 'cs-team@ourco.jp',
    externalDomains: '', externalWrote: 'FALSE', groups: 'cs-team@ourco.jp', excludeReason: '',
    lastExternalDate: '', lastMapDate: '2026/11/28 16:13:00', lastExcerpt: '前' }];
  const out = J(g.buildThreads([{ threadId: 't1', date: '2026-11-30 09:00', fromEmail: 'tanaka@client.example',
    fromKind: '外部', subject: 'Re: 件名', excluded: '', externalDomains: 'client.example', groups: '', excerpt: '返信' }], prior));
  assert.strictEqual(out[0].lastDate, '2026-11-30 09:00');
  assert.strictEqual(out[0].firstDate, '2026-11-28 16:13');
  assert.strictEqual(out[0].lastKind, '外部');
  assert.strictEqual(out[0].lastExcerpt, '返信');
  assert.strictEqual(out[0].count, 2);
});

test('抜粋ではパスワードなどを伏せる（アカウント発行の通知）', () => {
  const body = '架空商事 架空 様\nアカウントを発行致しました。\nメールアドレス：taro@client.example\nパスワード：aB3&xY9*z\n※送信専用です。';
  const ex = g.makeExcerpt(body, 300);
  assert.doesNotMatch(ex, /aB3&xY9\*z/);
  assert.match(ex, /パスワード:（伏せました）/);
  assert.match(ex, /taro@client\.example/, 'メールアドレスは残す');
  assert.strictEqual(g.maskSecrets('PW: hunter2 / password=abc'), 'PW:（伏せました） / password=（伏せました）');
  assert.strictEqual(g.maskSecrets('パスワードの再設定をお願いします'), 'パスワードの再設定をお願いします', '値がなければそのまま');
});

test('抜粋では長い URL を「(URL)」にする', () => {
  const ex = g.makeExcerpt('フォームに ログイン ( https://url.example/ls/click?upn=abcdefghijklmnopqrstuvwxyz0123456789 ) お名前 架空', 200);
  assert.strictEqual(ex, 'フォームに ログイン (URL) お名前 架空');
  assert.strictEqual(g.makeExcerpt('詳しくは https://ex.jp/a を', 200), '詳しくは https://ex.jp/a を', '短い URL は残す');
});

test('決定報告：投稿の全体が取り消し線か', () => {
  assert.strictEqual(g.isStruckThrough('~【正規受注】架空商事~'), true);
  assert.strictEqual(g.isStruckThrough('~【正規受注】~\n~架空商事~'), true);
  assert.strictEqual(g.isStruckThrough('【正規受注】架空商事 ~開始 12/1~ → 開始 12/3'), false, '一部だけの取り消し線は訂正の書き込み');
  assert.strictEqual(g.isStruckThrough('【正規受注】架空商事'), false);
});
