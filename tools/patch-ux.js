/* 使用体验优化：连点防抖、点名乐观更新、撤销中文提示 */
const fs = require('fs');
const miss = [];
let a = fs.readFileSync('public/app.js', 'utf8');

/* ---------- 1. 连点防抖：同一指令 400ms 内不重复发送 ---------- */
if (a.indexOf('__recentCmd') < 0) {
  const anchor = '  function send(cmd, args, opt) {';
  if (a.indexOf(anchor) < 0) miss.push('send anchor');
  else {
    a = a.replace(anchor, `  var __recentCmd = {};
  function send(cmd, args, opt) {
    var __k = cmd + '|' + JSON.stringify(args || {});
    var __now = Date.now();
    if (__recentCmd[__k] && __now - __recentCmd[__k] < 400) return Promise.resolve(null);
    __recentCmd[__k] = __now;`);
  }
}

/* ---------- 2. 点名乐观更新：先变色，再发请求 ---------- */
if (a.indexOf('__optimisticAttend') < 0) {
  const anchor2 = "      if (act === 'cmd') {";
  if (a.indexOf(anchor2) < 0) miss.push('cmd branch');
  else {
    a = a.replace(anchor2, `      if (act === 'cmd') {
        /* __optimisticAttend：点名三态先本地生效，点击即时反馈 */
        if (el.dataset.cmd === 'parl.attend.set') {
          var oa = {};
          try { oa = JSON.parse(el.dataset.args || '{}'); } catch (x) { }
          var pp0 = S.parliaments && S.parliaments[oa.venue];
          if (pp0 && pp0.members) {
            pp0.members.forEach(function (mm) {
              if (mm.userId !== oa.userId) return;
              mm.present = !!oa.present;
              if (oa.voting) {
                pp0.mustVote = pp0.mustVote || [];
                if (pp0.mustVote.indexOf(mm.userId) < 0) pp0.mustVote.push(mm.userId);
              } else if (pp0.mustVote) {
                pp0.mustVote = pp0.mustVote.filter(function (u) { return u !== mm.userId; });
              }
            });
            render();
          }
        }`);
  }
}

/* ---------- 3. 撤销提示：显示中文动作名 ---------- */
if (a.indexOf('__undoLabel') < 0) {
  const anchor3 = "  function toast(text, kind) {";
  if (a.indexOf(anchor3) < 0) miss.push('toast anchor');
  else {
    a = a.replace(anchor3, `  var __undoLabel = {
    'parl.open': '宣布开会', 'parl.suspend': '暂停', 'parl.adjourn': '延会', 'parl.resume': '复会',
    'parl.step': '推进流程', 'parl.attend.set': '点名', 'roster.presentAll': '全体出席',
    'motion.propose': '提出动议', 'motion.accept': '受理动议', 'motion.openvote': '开启表决',
    'vote.close': '关闭表决', 'vote.cast': '投票', 'parl.speakers.next': '下一位发言',
    'parl.speakers.pick': '点名发言', 'parl.speakers.add': '加入发言名单',
    'parl.speakers.addAll': '按点名顺序加入', 'bill.submit': '提交议案', 'bill.edit': '修改条文',
    'bill.stage': '推进议案', 'bill.amend': '提出修正案', 'cab.open': '召集内阁',
    'cab.res': '形成决议', 'cab.res.head': '批准决议', 'roster.add': '新增席位'
  };
  function undoName(c) { return __undoLabel[c] || c; }

  function toast(text, kind) {`);
  }
}

fs.writeFileSync('public/app.js', a, 'utf8');
console.log('未匹配：' + (miss.length ? miss.join(' | ') : '无'));
