/* 从上一版构建中恢复 views-panels.js（本次误删导致语法错误） */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist', 'selftest.html');
const OUT = path.join(__dirname, '..', 'public', 'views-panels.js');

const html = fs.readFileSync(DIST, 'utf8');
const re = /<script>([\s\S]*?)<\/script>/g;
let m, block = null;
while ((m = re.exec(html))) {
  if (m[1].indexOf('V.pspeakers') >= 0 && m[1].indexOf('V.pdraft') >= 0) { block = m[1]; break; }
}
if (!block) { console.log('未找到旧版块'); process.exit(1); }

const start = block.indexOf('/* =========================================================================\n * views-panels.js');
let src = start >= 0 ? block.slice(start) : block;

/* 截断到下一个文件的开头 */
const next = src.indexOf('* views-system.js');
const alt = src.indexOf('* views-cabinet.js');
const cutAt = [next, alt].filter((x) => x > 0).sort((a, b) => a - b)[0];
if (cutAt) {
  const c = src.lastIndexOf('/* ===', cutAt);
  if (c > 0) src = src.slice(0, c);
}

fs.writeFileSync(OUT, src, 'utf8');
console.log('views-panels.js 已恢复 ' + (src.length / 1024).toFixed(1) + ' KB');
