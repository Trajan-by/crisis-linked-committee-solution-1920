/* 删除界面多余内容与备注 */
const fs = require('fs');
let app = fs.readFileSync('public/app.js', 'utf8');
const miss = [];

/* 1. 顶栏去掉「主持人」标签（无功能，只是装饰） */
const meChip = `      '<span class="me-chip">主持人</span>' +`;
if (app.indexOf(meChip) >= 0) app = app.split(meChip).join('');
else miss.push('me-chip');

/* 2. 左栏去掉「投影」分段标题（其下就一项「投影大屏」，标题重复） */
const railSec = `    out.push('<div class="rail-sec">投影</div>');`;
if (app.indexOf(railSec) >= 0) app = app.split(railSec).join('');
else miss.push('rail-sec 投影');

/* 3. 面板状态条右侧重复的流程名（流程条已显示，不再重复） */
const dupStep = `      '<span class="tb-i dim">' + (C.STEPS[stepIdx] || {}).name + '</span>' +
`;
if (app.indexOf(dupStep) >= 0) { /* 在 panels 里，不在 app */ }
let pan = fs.readFileSync('public/views-panels.js', 'utf8');
if (pan.indexOf(dupStep.trim()) >= 0) {
  pan = pan.split(dupStep.trim() + '\n').join('');
  if (pan.indexOf(dupStep.trim()) >= 0) pan = pan.split(dupStep.trim()).join('');
} else miss.push('dup step');

/* 4. 空态备注简化 */
let con = fs.readFileSync('public/views-console.js', 'utf8');
const oldEmpty = "<div class=\"none\">本会场尚无出席议员，请先到「点名」勾选</div>";
if (con.indexOf(oldEmpty) >= 0) con = con.split(oldEmpty).join("<div class=\"none\">暂无出席议员</div>");
else miss.push('empty text');

fs.writeFileSync('public/app.js', app, 'utf8');
fs.writeFileSync('public/views-panels.js', pan, 'utf8');
fs.writeFileSync('public/views-console.js', con, 'utf8');
console.log('未匹配：' + (miss.length ? miss.join(' | ') : '无'));
