/* 静态检查：命令、表单、视图名称是否都有实现（防止点击后无响应） */
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..');
const pub = path.join(dir, 'public');

const server = fs.readFileSync(path.join(dir, 'server.js'), 'utf8');
const cmds = new Set([...server.matchAll(/CMD\['([a-zA-Z.]+)'\]/g)].map((m) => m[1]));

const files = fs.readdirSync(pub).filter((f) => f.endsWith('.js'));
const forms = new Set();
const views = new Set();
const usedForms = new Set();
const usedCmds = new Set();

for (const f of files) {
  const src = fs.readFileSync(path.join(pub, f), 'utf8');
  [...src.matchAll(/(?:F|FORMS)\['([a-zA-Z._]+)'\]\s*=/g)].forEach((m) => forms.add(m[1]));
  [...src.matchAll(/V\s*(?:\.([A-Za-z_]+)|\[\s*'([A-Za-z_]+)'\s*\])\s*=/g)]
    .forEach((m) => views.add(m[1] || m[2]));
  [...src.matchAll(/data-form="([a-zA-Z._]+)"/g)].forEach((m) => usedForms.add(m[1]));
  [...src.matchAll(/data-cmd="([a-zA-Z._]+)"/g)].forEach((m) => usedCmds.add(m[1]));
  [...src.matchAll(/cmd:\s*'([a-zA-Z._]+)'/g)].forEach((m) => usedCmds.add(m[1]));
  [...src.matchAll(/btn\([^,]+,\s*'([a-zA-Z._]+)'/g)].forEach((m) => usedCmds.add(m[1]));
  [...src.matchAll(/cmd="([a-zA-Z._]+)"/g)].forEach((m) => usedCmds.add(m[1]));
}

const app = fs.readFileSync(path.join(pub, 'app.js'), 'utf8');
const tabKeys = new Set();
const block = app.slice(app.indexOf('var TABS'), app.indexOf('function parseRoute'));
[...block.matchAll(/\['([a-zA-Z_]+)',\s*'/g)].forEach((m) => tabKeys.add(m[1]));

const missForms = [...usedForms].filter((x) => !forms.has(x));
const missCmds = [...usedCmds].filter((x) => !cmds.has(x));
const missViews = [...tabKeys].filter((x) => !views.has(x));

console.log('命令定义 ' + cmds.size + '，被引用 ' + usedCmds.size);
console.log('缺失命令：', missCmds.length ? missCmds : '无');
console.log('表单定义 ' + forms.size + '，被引用 ' + usedForms.size);
console.log('缺失表单：', missForms.length ? missForms : '无');
console.log('视图定义：', [...views].sort().join(', '));
console.log('标签页：', [...tabKeys].join(', '));
console.log('缺失视图：', missViews.length ? missViews : '无');
const unused = [...cmds].filter((c) => !usedCmds.has(c));
console.log('界面未引用的命令（信息流转等可选模块）：', unused.length + ' 个');
if (missCmds.length || missForms.length || missViews.length) process.exitCode = 1;
