/* 功能实例：一场完整会议的端到端演练，输出会议记录并断言结果 */
const http = require('http');
function req(m, p, b) {
  return new Promise((res, rej) => {
    const d = b ? JSON.stringify(b) : null;
    const r = http.request({ host: '127.0.0.1', port: 8741, path: p, method: m,
      headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} },
      (x) => { let s = ''; x.on('data', (c) => (s += c)); x.on('end', () => { try { res(JSON.parse(s)); } catch (e) { res(s); } }); });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
const cmd = (c, a) => req('POST', '/api/cmd', { cmd: c, args: a || {} });
const snap = () => req('GET', '/api/snapshot');

const log = [];
const say = (t) => { log.push(t); };
let fails = 0;
const must = (cond, label) => { if (!cond) { fails++; say('  ✗ ' + label); } else { say('  ✓ ' + label); } };

(async () => {
  /* ── 1. 开会与点名 ───────────────────────────── */
  say('一、开会与点名（英国下院）');
  let r = await cmd('parl.open', { venue: 'uk' });
  must(r.ok, '议长宣布开会');
  r = await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });
  const p0 = r.snapshot.parliaments.uk;
  say('  出席 ' + p0.members.filter((m) => m.present).length + '/' + p0.registered +
    '，法定 ' + Math.ceil(p0.registered * 2 / 3) + '，总票权 ' + p0.totalWeight);

  /* ── 2. 议程 ───────────────────────────── */
  say('二、议程');
  const ag = (await snap()).parliaments.uk.agenda || [];
  for (const a of ag) await cmd('parl.agenda.done', { venue: 'uk', id: a.id });
  say('  公布议程 ' + ag.length + ' 项，全部勾选');
  must(ag.length > 0, '议程非空');

  /* ── 3. 质询 ───────────────────────────── */
  say('三、口头质询');
  r = await cmd('q.ask', { venue: 'uk', target: '陆军大臣', text: '近东驻军规模？' });
  const qid = r.snapshot.parliaments.uk.questions.slice(-1)[0].id;
  await cmd('q.answer', { venue: 'uk', id: qid, text: '约六万人。' });
  await cmd('q.followup', { venue: 'uk', id: qid, text: '是否含印度部队？' });
  r = await cmd('q.followup', { venue: 'uk', id: qid, text: '再追一次' });
  must(r.ok === false, '补充质询仅一次（第三十条）');

  /* ── 4. 动议：主持辩论 ───────────────────────────── */
  say('四、动议与表决');
  r = await cmd('motion.propose', { venue: 'uk', type: 'moderated_debate', title: '近东政策',
    detail: { topic: '政府对希土冲突的立场', totalMin: 10, perMin: 2 } });
  const mid = r.result.motionId;
  await cmd('motion.accept', { venue: 'uk', id: mid, force: true });
  r = await cmd('motion.openvote', { venue: 'uk', id: mid, method: 'voice' });
  const v1 = r.result.voteId;
  await cmd('vote.manual', { venue: 'uk', voteId: v1, for: 7, against: 0, abstain: 0, wfor: 587, wagainst: 0, wabstain: 0 });
  r = await cmd('vote.close', { venue: 'uk', voteId: v1 });
  must(r.snapshot.parliaments.uk.debate, '动议通过，建立辩论');
  must(!r.snapshot.parliaments.uk.timer, '此时不计时（须先排发言顺序）');

  /* ── 5. 发言顺序与计时 ───────────────────────────── */
  say('五、发言顺序与计时');
  r = await cmd('parl.speakers.addAll', { venue: 'uk' });
  const sp = r.snapshot.parliaments.uk.speakers || [];
  say('  按点名顺序加入 ' + sp.length + ' 人');
  must(!r.snapshot.parliaments.uk.timer, '排完顺序仍不计时');
  r = await cmd('parl.speakers.pick', { venue: 'uk', id: sp[0].id, perMin: 2 });
  const st = r.snapshot.parliaments.uk.speakerTimer;
  must(st && st.perSec === 120, '点名第一位，单人计时 120 秒');
  must(!!r.snapshot.parliaments.uk.timer, '整场计时同时启动');
  r = await cmd('parl.speakers.next', { venue: 'uk', perMin: 2 });
  must(r.ok, '第二位接续发言');

  /* ── 6. 议案全流程 ───────────────────────────── */
  say('六、议案与文件审议');
  r = await cmd('bill.submit', { venue: 'uk', title: '近东拨款追加案', kind: 'government',
    preamble: '为应对小亚细亚局势，议会兹议决如下。',
    clauses: ['第一条　追加近东驻军拨款三百万镑。', '第二条　授权陆军部征用商船。'] });
  const bid = r.result.billId;
  await cmd('bill.distribute', { venue: 'uk', id: bid });
  await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'consultation' });
  say('  提交 → 审核分发 → 正式磋商');

  r = await cmd('bill.amend', { venue: 'uk', id: bid, target: '第 1 条', text: '改为五百万镑。' });
  const am1 = r.result.amendId;
  r = await cmd('bill.amend', { venue: 'uk', id: bid, target: '第 2 条', text: '并授权征用铁路。' });
  const am2 = r.result.amendId;
  await cmd('bill.amend.consent', { venue: 'uk', id: bid, amendId: am1 });
  await cmd('bill.amend.pending', { venue: 'uk', id: bid, amendId: am2 });
  say('  两条修正案：一条无异议纳入，一条置括号待定');

  r = await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'final' });
  must(r.ok === false, '存在待定时禁止终表（第四十八条）');
  await cmd('bill.amend.vote', { venue: 'uk', id: bid, amendId: am2 });
  const open = (await snap()).parliaments.uk.votes.filter((v) => v.status === 'open').pop();
  await cmd('vote.manual', { venue: 'uk', voteId: open.id, for: 7, against: 0, abstain: 0, wfor: 587, wagainst: 0, wabstain: 0 });
  r = await cmd('vote.close', { venue: 'uk', voteId: open.id });
  must(r.ok && (r.snapshot.parliaments.uk.bills.find((b) => b.id === bid).pending || []).length === 0,
    '修正案表决后出清待定');
  r = await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'final' });
  must(r.ok, '可进入最终表决（第五十四条）');

  /* ── 7. 内阁会议（希腊） ───────────────────────────── */
  say('七、内阁会议（希腊）');
  r = await cmd('cab.open', { venue: 'gr', agenda: ['战局评估', '补给安排'] });
  must(r.ok && r.snapshot.cabinets.gr.status === 'meeting', '内阁会议召集成功');
  await cmd('cab.item.add', { venue: 'gr', title: '收缩防线', kind: 'cross', background: '补给线过长' });
  r = await cmd('cab.res', { venue: 'gr', title: '第1号决议', text: '自士麦那撤出两个师。' });
  const rid = r.snapshot.cabinets.gr.meeting.resolutions[0].id;
  await cmd('cab.res.approve', { venue: 'gr', id: rid });
  await cmd('cab.res.head', { venue: 'gr', id: rid, approve: true });
  const res = (await snap()).cabinets.gr.meeting.resolutions[0];
  must(res.status === 'agreed' && res.headApproved, '阁员同意 + 阁首批准后生效（第八十五条）');

  /* ── 8. 结算 ───────────────────────────── */
  const s = await snap();
  const uk = s.parliaments.uk;
  say('');
  say('会议记录');
  say('  英国：出席 ' + uk.members.filter((m) => m.present).length + '/' + uk.registered +
    '，动议 ' + (uk.motions || []).length + '，表决 ' + (uk.votes || []).length +
    '，议案 ' + (uk.bills || []).length + '，已发言 ' + (uk.speakers || []).filter((x) => x.done).length + ' 人');
  say('  希腊：会议状态 ' + s.cabinets.gr.status + '，决议 ' + s.cabinets.gr.meeting.resolutions.length + ' 项');
  say('');
  console.log(log.join('\n'));
  console.log(fails ? ('\n实例演练失败 ' + fails + ' 项') : '\n实例演练全部通过');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
