/* 深挖测试：计时闭环、席位删除、议案撤回、内阁、撤销栈边界 */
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
const R = [];
const ok = (n, c, d) => R.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' [' + d + ']' : ''));

(async () => {
  await cmd('parl.open', { venue: 'uk' });
  await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });

  /* A. 计时到点后的状态闭环 */
  await cmd('parl.timer', { venue: 'uk', seconds: 10 });
  await new Promise((r) => setTimeout(r, 10600));
  let s = await snap();
  const t = s.parliaments.uk.timer;
  ok('计时到点后自动标记结束', !!t && t.running !== true && t.expired === true, t ? 'running=' + t.running + ' expired=' + t.expired : 'null');

  /* B. 删除席位后表决是否可用、票权是否一致 */
  s = await snap();
  const uk = s.parliaments.uk;
  const victim = uk.members[uk.members.length - 1];
  const twBefore = uk.totalWeight;
  let r = await cmd('roster.del', { venue: 'uk', userId: victim.userId, id: victim.seatId || victim.id });
  s = await snap();
  const uk2 = s.parliaments.uk;
  ok('删除席位后总票权不炸', typeof uk2.totalWeight === 'number' && !isNaN(uk2.totalWeight),
    twBefore + ' → ' + uk2.totalWeight);
  r = await cmd('motion.propose', { venue: 'uk', type: 'recess', title: '删除后动议', detail: { until: '18:00' } });
  ok('删除席位后仍可提动议', r.ok === true, r.error || '');

  /* C. 议案撤回后修正案与待定是否清理 */
  r = await cmd('bill.submit', { venue: 'uk', title: '撤回案', clauses: ['第一条 甲。', '第二条 乙。'] });
  const bid = r.result.billId;
  await cmd('bill.distribute', { venue: 'uk', id: bid });
  await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'consultation' });
  r = await cmd('bill.amend', { venue: 'uk', id: bid, target: '第 1 条', text: '改为丙。' });
  const am = r.result.amendId;
  await cmd('bill.amend.pending', { venue: 'uk', id: bid, amendId: am });
  await cmd('bill.withdraw', { venue: 'uk', id: bid });
  s = await snap();
  const b1 = (s.parliaments.uk.bills || []).find((x) => x.id === bid);
  ok('撤回后议案标记为撤回', !b1 || b1.status === 'withdrawn', b1 ? b1.status : '不存在');
  ok('撤回后不再占用待定', !b1 || (b1.pending || []).length === 0, b1 ? 'pending=' + (b1.pending || []).length : '-');

  /* D. 内阁：未收票即关闭任免、阁首缺席批准 */
  await cmd('cab.open', { venue: 'gr' });
  r = await cmd('cab.appoint', { venue: 'gr', kind: 'appoint', person: '测试大臣', role: '陆军大臣' });
  const apid = r.result.id;
  r = await cmd('cab.appoint.close', { venue: 'gr', id: apid });
  ok('零票关闭任免应被拒', r.ok === false, r.error || '');
  r = await cmd('cab.res', { venue: 'gr', title: '测试决议', text: '内容' });
  const rid = (r.snapshot.cabinets.gr.meeting.resolutions || [])[0].id;
  r = await cmd('cab.res.head', { venue: 'gr', id: rid, approve: true });
  s = await snap();
  const resv = s.cabinets.gr.meeting.resolutions.find((x) => x.id === rid);
  ok('未获阁员同意的决议不应因阁首批准而生效', resv.status !== 'agreed', '状态=' + resv.status);

  /* E. 撤销栈边界：连续撤销 40 次 */
  let undos = 0;
  for (let i = 0; i < 40; i++) {
    const u = await cmd('sys.undo', { venue: 'uk' });
    if (!u.ok) break;
    undos++;
  }
  ok('连续撤销不超过栈深', undos <= 30, '成功 ' + undos + ' 次');
  s = await snap();
  ok('撤销到底后状态仍可用', !!s.parliaments.uk, '席位 ' + s.seats.length);

  /* F. 撤销后继续操作，重做链应断裂而非错乱 */
  await cmd('parl.open', { venue: 'uk' });
  await cmd('parl.attend.reset', { venue: 'uk' });
  const u = await cmd('sys.undo', { venue: 'uk' });
  r = await cmd('parl.open', { venue: 'uk' });
  ok('撤销后可继续操作', r.ok === true, r.error || '');

  /* G. 重复读档同一存档 */
  await cmd('sys.save', { venue: 'uk', name: '重复读档' });
  const l1 = await cmd('sys.load', { venue: 'uk', kind: 'save', name: '重复读档.json' });
  const l2 = await cmd('sys.load', { venue: 'uk', kind: 'save', name: '重复读档.json' });
  ok('重复读同一存档', l1.ok && l2.ok, (l2.error || ''));

  console.log(R.join('\n'));
  const fail = R.filter((x) => x.indexOf('FAIL') === 0).length;
  console.log('---\n合计 ' + R.length + ' 项，失败 ' + fail);
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
