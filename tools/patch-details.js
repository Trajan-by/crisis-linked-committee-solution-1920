/* 细节调整：统一「结束表决」措辞、批量行加前缀、数值对齐 */
const fs = require('fs');
let p = fs.readFileSync('public/views-panels.js', 'utf8');
let n = 0;

const a1 = `"关闭表决</button>' +`;
const b1 = `"结束表决</button>' +`;
if (p.indexOf(a1) >= 0) { p = p.split(a1).join(b1); n++; }

const a2 = `<div class="btnrow mt6">' +
        '<button class="btn mini" data-act="cmd" data-cmd="vote.castAll"`;
const b2 = `<div class="btnrow mt6">' +
        '<span class="muted sm">批量记录：</span>' +
        '<button class="btn mini" data-act="cmd" data-cmd="vote.castAll"`;
if (p.indexOf(a2) >= 0) { p = p.split(a2).join(b2); n++; }

fs.writeFileSync('public/views-panels.js', p, 'utf8');
console.log('细节修改 ' + n + ' 处');
