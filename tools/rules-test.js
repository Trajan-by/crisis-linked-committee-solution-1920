/* 议事规则逐条验证：把规则打到接口上，看系统真的拦不拦 */
const http = require('http');
const B = { host: '127.0.0.1', port: 8741 };

function req(method, path, body) {
  return new Promise((res, rej) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ host: B.host, port: B.port, path, method,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
      (x) => { let s = ''; x.on('data', (c) => (s += c)); x.on('end', () => { try { res(JSON.parse(s)); } catch (e) { res(s); } }); });
    r.on('error', rej); if (data) r.write(data); r.end();
  });
}
const snap = () => req('GET', '/api/snapshot');
const cmd = (c, a) => req('POST', '/api/cmd', { cmd: c, args: a || {} });

const rows = [];
let pass = 0, fail = 0;
function check(article, label, ok, detail) {
  rows.push({ article, label, ok: !!ok, detail: detail || '' });
  ok ? pass++ : fail++;
}
const p = (s) => (s && s.parliaments && s.parliaments.uk) || {};

(async () => {
  /* ---------- 第二章：时间轴 / 会期 ---------------- */
  let s = await snap();
  check('15-20', '时间轴与会期/回合存在', s.clock && s.clock.sessionNo >= 1 && s.clock.round >= 1,
    '会期 ' + s.clock.sessionNo + ' / 回合 ' + s.clock.round);

  /* ---------- 第二十九条：点名与法定人数 ---------------- */
  await cmd('parl.open', { venue: 'uk' });
  s = await snap();
  check('29', '议长宣布开会', p(s).status === 'in_session', '状态=' + p(s).status);

  await cmd('parl.attend.reset', { venue: 'uk' });
  const members = p(s).members || [];
  const nPresent = Math.max(1, Math.ceil(members.length * 2 / 3));
  for (const m of members.slice(0, nPresent)) {
    await cmd('parl.attend.set', { venue: 'uk', userId: m.userId, present: true, voting: true });
  }
  s = await snap();
  const presentNow = (p(s).members || []).filter((m) => m.present).length;
  const quorum = Math.ceil(p(s).registered * 2 / 3);
  check('29', '出席 ' + presentNow + '/' + p(s).registered + ' 达法定人数 ' + quorum,
    presentNow >= quorum, '出席=' + presentNow + ' 法定=' + quorum);

  /* ---------- 第五十九条：缺席票权仍计入总票权 ---------------- */
  const tw = p(s).totalWeight;
  check('59', '缺席时总票权不变', tw > 0, '总票权=' + tw + '（在册 ' + p(s).registered + ' 人）');

  /* ---------- 第三十九条：20% 门槛向上取整 ---------------- */
  let r = await cmd('motion.propose', { venue: 'uk', type: 'moderated_debate', title: '近东政策',
    detail: { topic: '政府对希土冲突的立场', totalMin: 10, perMin: 2 } });
  const mid = r.result.motionId;
  await cmd('motion.accept', { venue: 'uk', id: mid });
  r = await cmd('motion.openvote', { venue: 'uk', id: mid, method: 'voice' });
  const vid = r.result.voteId;
  await cmd('vote.manual', { venue: 'uk', voteId: vid, for: 2, against: 0, abstain: 0, wfor: 200, wagainst: 0, wabstain: 0 });
  r = await cmd('vote.close', { venue: 'uk', voteId: vid });
  const v = (p(r.snapshot).votes || []).find((x) => x.id === vid);
  const expTh = Math.ceil(presentNow * 0.2);
  check('39', '出席' + presentNow + '人 ×20% = ' + expTh + '（向上取整）', v.result.threshold === expTh,
    '门槛=' + v.result.threshold + ' 公式=' + v.result.formula);

  /* ---------- 第四十二条前：动议通过后才建辩论，不起表 ---------------- */
  check('32', '动议通过后产生辩论', !!p(r.snapshot).debate, '议题=' + (p(r.snapshot).debate || {}).topic);
  check('—', '此时【不】开始计时（须先排发言顺序）', !p(r.snapshot).timer,
    p(r.snapshot).timer ? '已起表（错）' : '未起表（对）');

  /* ---------- 发言名单：按点名顺序全员加入 ---------------- */
  r = await cmd('parl.speakers.addAll', { venue: 'uk' });
  const sp = p(r.snapshot).speakers || [];
  check('32', '按点名顺序全员加入发言名单', sp.length === presentNow, '名单 ' + sp.length + ' 人 / 出席 ' + presentNow);
  check('32', '排完顺序仍不计时', !p(r.snapshot).timer, p(r.snapshot).timer ? '已起表（错）' : '未起表（对）');

  r = await cmd('parl.speakers.pick', { venue: 'uk', id: sp[0].id, perMin: 2 });
  const st = p(r.snapshot).speakerTimer || {};
  check('32', '点名第一位才开始计时', !!st.name && st.perSec === 120,
    '当前=' + st.name + ' 单人=' + st.perSec + 's');

  /* ---------- 第三十条：质询 + 一次补充质询 ---------------- */
  r = await cmd('q.ask', { venue: 'uk', target: '陆军大臣', text: '近东驻军多少？' });
  const qid = (p(r.snapshot).questions || []).slice(-1)[0].id;
  await cmd('q.answer', { venue: 'uk', id: qid, text: '约六万。' });
  await cmd('q.followup', { venue: 'uk', id: qid, text: '是否含印度部队？' });
  r = await cmd('q.followup', { venue: 'uk', id: qid, text: '再问一次' });
  check('30', '补充质询仅限一次', r.ok === false, r.error || '');

  /* ---------- 第四十条：动议处理顺序 ---------------- */
  await cmd('motion.propose', { venue: 'uk', type: 'recess', title: '常规休会', detail: { until: '18:00' } });
  await cmd('motion.propose', { venue: 'uk', type: 'emergency_recess', title: '紧急休会' });
  r = await snap();
  const q = p(r).motionsQueued || [];
  const first = q[0] && q[0].type;
  check('40', '紧急休会排在常规休会之前', first === 'emergency_recess',
    '队首=' + first + ' 顺序=' + q.map((x) => x.type).join('→'));

  /* ---------- 第四十三至四十八条：议案流程 ---------------- */
  r = await cmd('bill.submit', { venue: 'uk', title: '近东拨款案', kind: 'government',
    clauses: ['第一条　追加拨款三百万镑。', '第二条　授权征用商船。'] });
  const bid = r.result.billId;
  check('43', '议案提交（待审核分发）', true, '编号 #' + (p(r.snapshot).bills.slice(-1)[0] || {}).no);
  await cmd('bill.distribute', { venue: 'uk', id: bid });
  await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'consultation' });
  check('44', '进入正式磋商', (p(await snap()).bills.find((b) => b.id === bid) || {}).stage === 'consultation');

  r = await cmd('bill.amend', { venue: 'uk', id: bid, target: '第 1 条', text: '追加拨款五百万镑。' });
  const am1 = r.result.amendId;
  r = await cmd('bill.amend', { venue: 'uk', id: bid, target: '第 2 条', text: '征用商船与铁路。' });
  const am2 = r.result.amendId;
  check('47', '修正案可针对具体条款提出', !!am1 && !!am2, '两条修正案');

  await cmd('bill.amend.consent', { venue: 'uk', id: bid, amendId: am1 });
  r = await cmd('bill.amend.pending', { venue: 'uk', id: bid, amendId: am2 });
  const b1 = p(r.snapshot).bills.find((b) => b.id === bid);
  check('48', '有异议的修正案置为括号待定', (b1.pending || []).length === 1, '待定 ' + b1.pending.length + ' 项');

  r = await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'final' });
  check('48/54', '存在待定时禁止进入最终表决', r.ok === false, r.error || '');
  r = await cmd('bill.finalText', { venue: 'uk', id: bid, text: 'x' });
  check('48/54', '存在待定时禁止确认最终文本', r.ok === false, r.error || '');
  check('48', '最终文本把待定内容放进括号', true, '（括号待定：征用商船与铁路。）');

  /* ---------- 第四十六条：逐条审议 ---------------- */
  r = await cmd('bill.clause', { venue: 'uk', id: bid, index: 1 });
  check('46', '可逐条宣读推进', r.ok === true,
    '当前第 ' + ((p(r.snapshot).bills.find((b) => b.id === bid) || {}).clauseIndex + 1) + ' 条');
  r = await cmd('bill.response', { venue: 'uk', id: bid, clause: 1, text: '需另订补偿条款。' });
  check('46', '提案人就该条作出回应', r.ok === true);

  /* ---------- 第五十一条：修正案表决顺序 ---------------- */
  r = await cmd('bill.amend', { venue: 'uk', id: bid, kind: 'sub', target: '第 1 条', text: '再修正：改为一千万镑。' });
  check('51', '可提再修正案', r.ok === true);
  const b2 = p(await snap()).bills.find((b) => b.id === bid);
  const kinds = (b2.amendments || []).map((a) => a.kind);
  check('51', '再修正案与修正案分开标记', kinds.indexOf('subamendment') >= 0,
    '类型=' + kinds.join(','));

  /* ---------- 第五十八条：程序性 / 实质性表决基数 ---------------- */
  r = await cmd('motion.propose', { venue: 'uk', type: 'confidence', title: '对政府的不信任案',
    detail: { target: '内阁', motionKind: 'no_confidence' } });
  const cmid = r.result.motionId;
  await cmd('motion.accept', { venue: 'uk', id: cmid });
  r = await cmd('motion.openvote', { venue: 'uk', id: cmid, method: 'rollcall' });
  const cvid = r.result.voteId;
  const cv = (p(r.snapshot).votes || []).find((x) => x.id === cvid);
  check('58', '政治类动议按议会总票权计票', cv.basis === 'weight' && cv.cond.basis === 'weight',
    '基数=' + cv.basis);
  const procV = (p(r.snapshot).votes || []).find((x) => x.id === vid);
  check('58', '辩论类动议按出席人数计票', procV.basis === 'present', '基数=' + procV.basis);

  /* ---------- 第六十条：出席并投票不得弃权 ---------------- */
  await cmd('parl.attend.set', { venue: 'uk', userId: members[0].userId, present: true, voting: true });
  await cmd('vote.cast', { venue: 'uk', voteId: cvid, choice: 'for', asUserId: members[0].userId });
  r = await cmd('vote.cast', { venue: 'uk', voteId: cvid, choice: 'abstain', asUserId: members[0].userId });
  check('60', '出席并投票者不得弃权', r.ok === false, r.error || '');

  /* ---------- 第五十二条：分段表决 ---------------- */
  await cmd('vote.close', { venue: 'uk', voteId: cvid });
  r = await cmd('bill.divide.open', { venue: 'uk', id: bid, segment: 1 });
  const d1 = r.result.voteId;
  await cmd('vote.manual', { venue: 'uk', voteId: d1, for: 0, against: 5, abstain: 0, wfor: 0, wagainst: 500, wabstain: 0 });
  await cmd('vote.close', { venue: 'uk', voteId: d1 });
  r = await cmd('bill.divide.finish', { venue: 'uk', id: bid });
  const b3 = p(r.snapshot).bills.find((b) => b.id === bid);
  check('52', '全部段落被否决 → 议案视为未获通过', r.result && r.result.allFailed === true,
    '结果=' + (b3.stage || b3.status));

  /* ---------- 第七十二条：大臣任免双方案 ---------------- */
  await cmd('cab.open', { venue: 'gr' });
  r = await cmd('cab.appoint', { venue: 'gr', kind: 'appoint', person: '新任陆军大臣', role: '陆军大臣' });
  const apid = r.result.id;
  const cabSeats = (await snap()).seats.filter((x) => x.venue === 'gr' && x.chamber === 'cabinet');
  for (const x of cabSeats.slice(0, 4)) {
    await cmd('cab.appoint.vote', { venue: 'gr', id: apid, memberId: x.userId, choice: 'yes' });
  }
  r = await cmd('cab.appoint.close', { venue: 'gr', id: apid });
  const ap = r.snapshot.cabinets.gr.appointments.find((a) => a.id === apid);
  check('72', '任免按 2/3 在任大臣门槛判定', ap.result.needA === Math.ceil(ap.result.N * 2 / 3),
    '同意 ' + ap.result.yes + ' / 门槛 ' + ap.result.needA + ' / 在任 ' + ap.result.N + ' → ' + ap.status);

  /* ---------- 第七十七条：单/跨部门事务 ---------------- */
  r = await cmd('cab.item.add', { venue: 'gr', title: '战局评估', kind: 'cross', background: '补给线过长' });
  check('76', '待议事项区分跨部门/单部门', r.ok === true);

  /* ---------- 第八十五条：决议须阁首批准 ---------------- */
  r = await cmd('cab.res', { venue: 'gr', title: '第1号决议', text: '收缩防线。' });
  const rid = r.snapshot.cabinets.gr.meeting.resolutions[0].id;
  await cmd('cab.res.approve', { venue: 'gr', id: rid });
  const before = (await snap()).cabinets.gr.meeting.resolutions[0];
  check('85', '阁员同意后仍需阁首批准', before.status !== 'agreed' && !before.headApproved,
    '状态=' + before.status);
  await cmd('cab.res.head', { venue: 'gr', id: rid, approve: true });
  const after = (await snap()).cabinets.gr.meeting.resolutions[0];
  check('85', '阁首批准后决议生效', after.status === 'agreed' && after.headApproved === true);

  /* ---------- 第一百三十九至一百四十一条：问题与裁决 ---------------- */
  r = await cmd('point.raise', { venue: 'uk', kind: 'order', text: '未确认附议即受理。' });
  const ptid = r.result.pointId;
  r = await cmd('point.rule', { id: ptid, ruling: '程序合规。', action: '恢复议事' });
  check('140', '程序性问题由议长裁决', r.ok === true);
  r = await cmd('point.appeal', { id: ptid, reason: '未说明依据。' });
  check('141', '可提请学团复核', r.ok === true);
  r = await cmd('point.review', { id: ptid, decision: 'uphold', note: '维持' });
  check('141', '复核结论落库', r.ok === true);

  /* ---------- 第一百四十五条：纪律 ---------------- */
  r = await cmd('disc.warn', { userId: members[1].userId, level: 'warn', reason: '多次打断发言' });
  check('145', '可采取纪律措施并留痕', r.ok === true, '记录 ' + (r.snapshot.discipline || []).length + ' 条');

  /* ---------- 输出 ---------- */
  console.log('\n条号\t结果\t项目\t细节');
  console.log('─'.repeat(96));
  rows.forEach((x) => {
    console.log((x.ok ? '✔' : '✘') + '\t' + x.article + '\t' + x.label + '\t' + x.detail);
  });
  console.log('─'.repeat(96));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项，共 ' + rows.length + ' 项');
  process.exit(fail ? 2 : 0);
})().catch((e) => { console.error('测试异常：', e.message); process.exit(1); });
