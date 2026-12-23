/* 按会议流程走查后的两处提效：唱名批量计票 + 键盘推进 */
const fs = require('fs');
const miss = [];

/* ---------- 1. 服务端：批量投票 ---------- */
let s = fs.readFileSync('server.js', 'utf8');
if (s.indexOf("CMD['vote.castAll']") < 0) {
  const anchor = "CMD['vote.cast'] = (st, u, a) => {";
  if (s.indexOf(anchor) < 0) miss.push('vote.cast anchor');
  else {
    s = s.replace(anchor, `/* 批量计票：一次记完整个会场的出席议员（唱名时省点击） */
CMD['vote.castAll'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可代为记录');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const v = (p.votes || []).find((x) => x.id === a.voteId);
  if (!v) err('无此表决');
  if (v.status !== 'open') err('表决已结束');
  const choice = ['for', 'against', 'abstain'].indexOf(a.choice) >= 0 ? a.choice : 'for';
  const d = deriveMembers(st, a.venue);
  let n = 0;
  d.members.forEach((m) => {
    if (!m.present) return;
    if (choice === 'abstain' && m.mustVote) return;
    v.ballots[m.userId] = choice;
    n++;
  });
  logEv(st, u, '批量记录 ' + n + ' 票：' + ({ for: '赞成', against: '反对', abstain: '弃权' }[choice]));
  return { cast: n };
};

CMD['vote.cast'] = (st, u, a) => {`);
  }
}
fs.writeFileSync('server.js', s, 'utf8');

/* ---------- 2. 前端：唱名区批量按钮 ---------- */
let par = fs.readFileSync('public/views-parliament.js', 'utf8');
if (par.indexOf('vote.castAll') < 0) {
  const anchor = "'<summary>唱名计票（逐人记录，共 ' + ";
  const idx = par.indexOf(anchor);
  if (idx < 0) miss.push('rollcall summary');
  else {
    /* 在唱名区块里追加批量按钮：找该 details 的结束位置较复杂，改为在投票控件尾部追加 */
    const tail = par.indexOf('export function voteWidget', 0);
    miss.push('rollcall tail 需人工');
  }
}
fs.writeFileSync('public/views-parliament.js', par, 'utf8');

/* ---------- 3. 键盘：空格下一位、Enter 关闭当前表决 ---------- */
let a2 = fs.readFileSync('public/app.js', 'utf8');
if (a2.indexOf('__hotkeys') < 0) {
  const k = a2.indexOf("if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {");
  if (k < 0) miss.push('keydown anchor');
  else {
    a2 = a2.slice(0, k) + `/* __hotkeys：空格=下一位发言，回车=关闭当前表决 */
      var tag = ((e.target && e.target.tagName) || '').toLowerCase();
      if (!/input|textarea|select/.test(tag) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var vv = local.venue || 'uk';
        if (e.key === ' ') {
          var pp = S.parliaments && S.parliaments[vv];
          var pend = pp && (pp.speakers || []).filter(function (x) { return !x.done; });
          if (pend && pend.length) {
            e.preventDefault();
            send('parl.speakers.next', { venue: vv, perMin: 2 }, { label: '下一位' });
            return;
          }
        }
        if (e.key === 'Enter') {
          var ov = (S.parliaments && S.parliaments[vv] ? S.parliaments[vv].votes : []).filter(function (x) { return x.status === 'open'; })[0];
          if (ov) {
            e.preventDefault();
            send('vote.close', { venue: vv, voteId: ov.id }, { label: '关闭表决' });
            return;
          }
        }
      }
      ` + a2.slice(k);
  }
}
fs.writeFileSync('public/app.js', a2, 'utf8');

console.log('未匹配：' + (miss.length ? miss.join(' | ') : '无'));
