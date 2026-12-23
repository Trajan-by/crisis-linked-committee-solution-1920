/* UI 合并：动议卡片内联表决（票数与收票按钮直接挂在动议上） */
const fs = require('fs');
const p = 'public/views-console.js';
let s = fs.readFileSync(p, 'utf8');

if (s.indexOf('function inlineVote') < 0) {
  const helper = `
  /* 动议卡内联表决：把「看票数 / 收票」搬进动议卡片，免去切换面板 */
  function inlineVote(p, vid, m) {
    var v = (p.votes || []).filter(function (x) {
      return x.status === 'open' && x.subject && x.subject.id === m.id;
    })[0];
    if (!v) return '';
    var t = v.tally || { head: {}, weight: {} };
    var w = v.basis === 'weight';
    var f = w ? t.weight['for'] : t.head['for'];
    var a = w ? t.weight.against : t.head.against;
    var ab = w ? t.weight.abstain : t.head.abstain;
    return '<div class="mq-vote">' +
      '<span class="mqv-i c-for">赞成 ' + num(f || 0) + '</span>' +
      '<span class="mqv-i c-against">反对 ' + num(a || 0) + '</span>' +
      '<span class="mqv-i">弃权 ' + num(ab || 0) + '</span>' +
      '<span class="grow"></span>' +
      b('关闭表决', 'vote.close', { venue: vid, voteId: v.id }, 'mini primary') +
      '</div>';
  }

`;
  const anchor = '  function motionPanel(s, vid, p) {';
  if (s.indexOf(anchor) < 0) { console.log('MISS motionPanel'); process.exit(1); }
  s = s.replace(anchor, helper + anchor);

  const hook = "          '<div class=\"mq-a\">' +";
  if (s.indexOf(hook) < 0) { console.log('MISS mq-a'); process.exit(1); }
  s = s.replace(hook, "          inlineVote(p, vid, m) +\n" + hook);
  fs.writeFileSync(p, s, 'utf8');
  console.log('动议卡已内联表决条');
} else {
  console.log('已存在');
}
