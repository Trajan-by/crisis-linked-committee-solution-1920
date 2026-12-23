/* 从 public/rules-text.js 导出可独立阅读的《议事规则》文本 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'rules-text.js'), 'utf8');
const sb = {};
sb.window = sb;
sb.globalThis = sb;
vm.createContext(sb);
new vm.Script(src).runInContext(sb);
const R = sb.RULES;

const lines = [];
lines.push('# ' + String(R.title || '议事规则').replace(/\n/g, ' '));
lines.push('');
if (R.subtitle) { lines.push('> ' + R.subtitle); lines.push(''); }
lines.push('');

let n = 0;
(R.chapters || []).forEach((c) => {
  lines.push('## ' + (c.label || ('第' + c.no + '章')));
  lines.push('');
  (c.sections || []).forEach((sec) => {
    if (sec.label) { lines.push('### ' + sec.label); lines.push(''); }
    (sec.articles || []).forEach((a) => {
      n++;
      lines.push('**' + (a.label || ('第' + a.no + '条')) + '　' + (a.name || '') + '**');
      lines.push('');
      String(a.text || '').split('\n').forEach((t) => { lines.push(t); lines.push(''); });
    });
  });
});

const out = path.join(__dirname, '..', 'docs', '议事规则.md');
fs.writeFileSync(out, lines.join('\n'), 'utf8');
console.log('已导出：' + out + '（' + n + ' 条）');
