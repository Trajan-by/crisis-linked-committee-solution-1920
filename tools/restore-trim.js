/* 从旧构建中恢复 views-parliament.js，再按大括号精确删除两个死视图 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist', 'selftest.html');
const OUT = path.join(__dirname, '..', 'public', 'views-parliament.js');

const html = fs.readFileSync(DIST, 'utf8');

/* 找到包含 V.floor 的那个 <script> 块 */
const re = /<script>([\s\S]*?)<\/script>/g;
let m, block = null;
while ((m = re.exec(html))) {
  if (m[1].indexOf('V.floor') >= 0 && m[1].indexOf("F['q.ask']") >= 0) { block = m[1]; break; }
}
if (!block) { console.log('未找到旧版脚本块'); process.exit(1); }

/* 该块开头可能是多个文件拼在一起，定位 views-parliament 的起始注释 */
const marker = block.indexOf('/* =========================================================================\n * views-parliament.js');
let src = marker >= 0 ? block.slice(marker) : block;

/* 若末尾粘了下一个文件的代码，按顺序截断到 views-cabinet 开头 */
const nextFile = src.indexOf('* views-cabinet.js');
if (nextFile > 0) {
  const cut = src.lastIndexOf('/* ===', nextFile);
  if (cut > 0) src = src.slice(0, cut);
}

fs.writeFileSync(OUT, src, 'utf8');
console.log('已恢复 views-parliament.js：' + (src.length / 1024).toFixed(1) + ' KB');

/* ---------- 按大括号精确删除死视图 ---------- */
function removeFn(text, name) {
  const key = 'V.' + name + ' = function';
  const i = text.indexOf(key);
  if (i < 0) return { text, removed: 0 };
  const braceStart = text.indexOf('{', i);
  let depth = 0, j = braceStart;
  for (; j < text.length; j++) {
    const c = text[j];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { j++; break; } }
  }
  /* 吃掉尾部分号 */
  if (text[j] === ';') j++;
  /* 连带前面的缩进与后面的空行 */
  let s = i;
  while (s > 0 && (text[s - 1] === ' ' || text[s - 1] === '\t')) s--;
  const removed = j - s;
  return { text: text.slice(0, s) + text.slice(j), removed };
}

let t = fs.readFileSync(OUT, 'utf8');
const before = t.length;
const a = removeFn(t, 'motions'); t = a.text;
const b = removeFn(t, 'votes'); t = b.text;
fs.writeFileSync(OUT, t, 'utf8');
console.log('精确删除 V.motions ' + (a.removed / 1024).toFixed(1) + ' KB，V.votes ' + (b.removed / 1024).toFixed(1) + ' KB');
console.log('views-parliament: ' + (before / 1024).toFixed(1) + ' → ' + (t.length / 1024).toFixed(1) + ' KB');

/* ---------- 更新渲染清单 ---------- */
const smoke = path.join(__dirname, 'render-smoke.js');
let sm = fs.readFileSync(smoke, 'utf8');
const beforeSm = sm;
sm = sm.replace(/'motions',\s*/g, '').replace(/'votes',\s*/g, '');
if (sm !== beforeSm) { fs.writeFileSync(smoke, sm, 'utf8'); console.log('渲染清单已去掉 motions/votes'); }
