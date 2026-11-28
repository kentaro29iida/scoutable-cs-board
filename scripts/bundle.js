// src/*.js を1つのファイルにまとめる（Apps Script のエディタに貼り付ける用）。
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'src');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()
  // エディタの「実行」はいちばん上の関数を選ぶので、Main.js（runAll が先頭）を最初に置く
  .sort((a, b) => (a === 'Main.js' ? -1 : b === 'Main.js' ? 1 : 0));
const body = files.map((f) => `// ===== ${f} =====\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const out = path.join(__dirname, '..', 'dist', 'CSボード.gs');
fs.writeFileSync(out, '// 自動生成：npm run bundle（直接編集しない）\n' + body);
console.log('wrote', out, files.length, 'files');
