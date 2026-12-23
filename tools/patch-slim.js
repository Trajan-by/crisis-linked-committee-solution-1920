/* 快照瘦身：已终结议案只发摘要，表决与日志只发最近若干条
   目的：即便状态里有大量长文本，轮询负载也保持恒定 */
const fs = require('fs');
let s = fs.readFileSync('server.js', 'utf8');
const miss = [];
function rep(a, b, l) { if (s.indexOf(a) < 0) { miss.push(l); return; } s = s.split(a).join(b); }

if (s.indexOf('function slimBill') < 0) {
  rep('function snapshot(req, forcedUser) {',
`const ACTIVE_BILL_STAGES = ['submitted', 'distributed', 'consultation', 'scrutiny', 'final'];

function slimBill(b) {
  var active = ACTIVE_BILL_STAGES.indexOf(b.stage) >= 0 || b.id === (b._activeId || '');
  var out = {
    id: b.id, no: b.no, drNo: b.drNo || '', title: String(b.title || '').slice(0, 120),
    kind: b.kind, stage: b.stage, status: b.status,
    proposerName: b.proposerName, sponsors: b.sponsors || [], signatories: b.signatories || [],
    clauseCount: (b.clauses || []).length,
    pendingCount: (b.pending || []).length,
    amendmentCount: (b.amendments || []).length,
    finalVote: b.finalVote || null, finalizedAt: b.finalizedAt || null
  };
  if (active) {
    out.preamble = b.preamble || '';
    out.clauses = b.clauses || [];
    out.amendments = b.amendments || [];
    out.pending = b.pending || [];
    out.clauseIndex = b.clauseIndex || 0;
    out.finalText = b.finalText || '';
  } else {
    out.slim = true;
  }
  return out;
}

function snapshot(req, forcedUser) {`, 'slim helpers');
}

/* 在 return base 之前做瘦身 */
if (s.indexOf('__slimApplied') < 0) {
  rep('  return base;',
`  /* __slimApplied：大文本防护，快照只带必要内容 */
  Object.keys(base.parliaments || {}).forEach(function (k) {
    var pp = base.parliaments[k];
    if (!pp) return;
    if (Array.isArray(pp.bills)) {
      var act = st0ActiveId(k);
      pp.bills = pp.bills.map(function (b) {
        if (b && act && b.id === act) b._activeId = act;
        return slimBill(b);
      });
    }
    if (Array.isArray(pp.votes)) {
      var open = pp.votes.filter(function (v) { return v.status === 'open'; });
      var closed = pp.votes.filter(function (v) { return v.status !== 'open'; }).slice(-30);
      pp.votes = closed.concat(open);
    }
    if (Array.isArray(pp.speakerLog)) pp.speakerLog = pp.speakerLog.slice(-60);
  });
  if (Array.isArray(base.docs) && base.docs.length > 60) base.docs = base.docs.slice(-60);
  return base;`, 'slim apply');
}

/* 当前进行中的议案 id（服务端内部） */
if (s.indexOf('function st0ActiveId') < 0) {
  rep('function slimBill(b) {',
`function st0ActiveId(venue) {
  try {
    var p = ST.parliaments[venue];
    return (p && p.activeBillId) || null;
  } catch (e) { return null; }
}

function slimBill(b) {`, 'activeId helper');
}

fs.writeFileSync('server.js', s, 'utf8');
console.log('未匹配：' + (miss.length ? miss.join('|') : '无'));
