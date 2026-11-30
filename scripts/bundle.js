// src/*.js を1つのファイルにまとめる（Apps Script のエディタに貼り付ける用）。
// src/web/*.html は、文字列の変数（例：Index.html → WEB_INDEX_HTML_）として最後に足す。
// これで貼り付けるファイルは1つのまま、Webアプリの画面も一緒に入る。
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'src');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()
  // エディタの「実行」はいちばん上の関数を選ぶので、Main.js（runAll が先頭）を最初に置く
  .sort((a, b) => (a === 'Main.js' ? -1 : b === 'Main.js' ? 1 : 0));
let body = files.map((f) => `// ===== ${f} =====\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const webDir = path.join(dir, 'web');
const pages = fs.existsSync(webDir) ? fs.readdirSync(webDir).filter((f) => f.endsWith('.html')).sort() : [];
pages.forEach((f) => {
  const name = 'WEB_' + f.replace(/\.html$/, '').toUpperCase() + '_HTML_';
  body += `\n// ===== web/${f} =====\nvar ${name} = ${JSON.stringify(fs.readFileSync(path.join(webDir, f), 'utf8'))};\n`;
});
const out = path.join(__dirname, '..', 'dist', 'CSボード.gs');
fs.writeFileSync(out, '// 自動生成：npm run bundle（直接編集しない）\n' + body);
console.log('wrote', out, files.length, 'files', pages.length, 'pages');
