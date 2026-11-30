// GAS と同じく、src の全ファイルを1つの共通スコープで読み込む。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load() {
  const ctx = vm.createContext({ console });
  const dir = path.join(__dirname, '..', 'src');
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  // 画面の HTML も、貼り付け用ファイルと同じく文字列の変数として読む
  const webDir = path.join(dir, 'web');
  if (fs.existsSync(webDir)) {
    for (const f of fs.readdirSync(webDir).filter((f) => f.endsWith('.html'))) {
      ctx['WEB_' + f.replace(/\.html$/, '').toUpperCase() + '_HTML_'] = fs.readFileSync(path.join(webDir, f), 'utf8');
    }
  }
  return ctx;
};
