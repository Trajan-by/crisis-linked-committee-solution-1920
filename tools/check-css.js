/* 检查 JS 中出现的 class 是否都在 style.css 中有样式 */
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'public');
const cssFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.css'));
const css = cssFiles.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
const classes = new Set();
for (const f of files) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  [...src.matchAll(/class="([^"+$]*?)"/g)].forEach((m) => {
    /* 跳过带引号拼接/表达式的片段，它们是模板占位，不是真实 class 名 */
    if (/['`?()]/.test(m[1])) return;
    m[1].split(/\s+/).filter(Boolean).forEach((c) => {
      if (/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(c)) classes.add(c);
    });
  });
}

const missing = [...classes].filter((c) => {
  const re = new RegExp('\\.' + c.replace(/[-]/g, '\\-') + '(?![a-zA-Z0-9_-])');
  return !re.test(css);
});
console.log('提取 class ' + classes.size + ' 个');
console.log('CSS 中缺少样式：', missing.length ? missing.sort() : '无');
if (missing.length) process.exitCode = 1;
