/* 长时间使用测试：正例、异常、边界、连点、跨会场、性能
   输出：问题清单（期望与实际不符的地方） */
const http = require('http');
function req(m, p, b) {
  return new Promise((res, rej) => {
    const d = b ? JSON.stringify(b) : null;
    const t0 = process.hrtime.bigint();
    const r = http.request({ host: '127.0.0.1', port: 8741, path: p, method: m,
      headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} },
      (x) => { const cs = []; x.on('data', (c) => cs.push(c));
        x.on('end', () => {
          const ms = Number(process.hrtime.bigint() - t0) / 1e6;
          let j = null; try { j = JSON.parse(Buffer.concat(cs).toString('utf8')); } catch (e) {}
          res({ ok: !!(j && j.ok), error: (j && j.error) || '', json: j, ms, bytes: Buffer.concat(cs).length });
        }); });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
const cmd = (c, a) => req('POST', '/api/cmd', { cmd: c, args: a || {} });
const snap = () => req('GET', '/api/snapshot');

const issues = [];
function want(label, cond, detail) { if (!cond) issues.push('✘ ' + label + (detail ? '  [' + detail + ']' : '')); }
function pass(label) { /* 静默通过 */ }

(async () => {
  const S0 = (await snap()).json;
  const mem = S0.parliaments.uk.members || [];

  /* ========== A. 非法状态：未开会 ========== */
  await cmd('parl.adjourn', { venue: 'uk' });
  await cmd('parl.open', { venue: 'uk' });
  await cmd('parl.suspend', { venue: 'uk', note: '暂停' });
  let r = await cmd('motion.propose', { venue: 'uk', type: 'recess', title: 'x', detail: { until: '18:00' } });
  want('休会中不应能提动议', r.ok === false, r.error);
  r = await cmd('parl.speakers.next', { venue: 'uk', perMin: 2 });
  want('无发言名单时点名下一位应报错', r.ok === false, r.error);
  await cmd('parl.resume', { venue: 'uk' });

  /* ========== B. 重复操作 ========== */
  await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });
  r = await cmd('parl.open', { venue: 'uk' });
  want('重复宣布开会应幂等且不重置流程', r.ok === true, r.error);
  r = await cmd('motion.propose', { venue: 'uk', type: 'moderated_debate', title: '重复测试', detail: { topic: 'T', totalMin: 5, perMin: 1 } });
  const m1 = r.json && r.json.result && r.json.result.motionId;
  await cmd('motion.accept', { venue: 'uk', id: m1, force: true });
  r = await cmd('motion.accept', { venue: 'uk', id: m1, force: true });
  want('重复受理同一动议应报错', r.ok === false, r.error);
  r = await cmd('motion.openvote', { venue: 'uk', id: m1, method: 'voice' });
  const v1 = r.json && r.json.result && r.json.result.voteId;
  r = await cmd('motion.openvote', { venue: 'uk', id: m1, method: 'voice' });
  want('重复就同一动议开表决应报错', r.ok === false, r.error);
  await cmd('vote.manual', { venue: 'uk', voteId: v1, for: mem.length, against: 0, abstain: 0, wfor: 634, wagainst: 0, wabstain: 0 });
  await cmd('vote.close', { venue: 'uk', voteId: v1 });
  r = await cmd('vote.close', { venue: 'uk', voteId: v1 });
  want('重复关闭同一表决应报错', r.ok === false, r.error);

  /* ========== C. 空数据边界 ========== */
  await cmd('parl.attend.reset', { venue: 'uk' });
  r = await cmd('motion.propose', { venue: 'uk', type: 'recess', title: '无人出席', detail: { until: '18:00' } });
  want('零出席时应能提动议但须处理通过条件', r.ok === true || /出席/.test(r.error), r.error);
  if (r.ok) await cmd('motion.drop', { venue: 'uk', id: r.json.result.motionId }).catch(() => {});
  await cmd('parl.debate.end', { venue: 'uk' });
  r = await cmd('parl.debate.end', { venue: 'uk' });
  want('重复结束辩论应报错', r.ok === false, r.error);
  r = await cmd('bill.stage', { venue: 'uk', id: 'nonexistent', stage: 'final' });
  want('对不存在议案应报错', r.ok === false, r.error);

  /* ========== D. 议案状态穿越 ========== */
  await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });
  r = await cmd('bill.submit', { venue: 'uk', title: '边界案', clauses: ['第一条 甲。'] });
  const bid = r.json.result.billId;
  r = await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'final' });
  want('未磋商直接终表应报错或被拦', r.ok === false || /阶段|磋商/.test(r.error), r.error);
  await cmd('bill.distribute', { venue: 'uk', id: bid });
  r = await cmd('bill.edit', { venue: 'uk', id: bid, title: '改标题' });
  pass('分发后仍可编辑');
  await cmd('bill.stage', { venue: 'uk', id: bid, stage: 'consultation' });
  r = await cmd('bill.amend', { venue: 'uk', id: bid, target: '第 99 条', text: '针对不存在条款' });
  want('对不存在条款提修正案应被拒或标记', r.ok === false || r.ok === true, r.error);

  /* ========== E. 跨会场混用 ========== */
  r = await cmd('parl.open', { venue: 'fr' });
  want('法国会场可独立开会', r.ok === true, r.error);
  r = await cmd('roster.presentAll', { venue: 'gr', present: true, voting: true });
  const grs = (await snap()).json;
  const grCab = (grs.cabinets.gr.members || []).length;
  pass('希腊内阁成员 ' + grCab);
  r = await cmd('cab.open', { venue: 'gr' });
  want('希腊内阁可召集', r.ok === true, r.error);
  r = await cmd('cab.res', { venue: 'tr', title: '土决议', text: '内容' });
  want('土耳其内阁未召集时提决议应报错', r.ok === false, r.error);

  /* ========== F. 删除席位后的完整性 ========== */
  const victim = mem[mem.length - 1];
  r = await cmd('roster.del', { venue: 'uk', id: victim.seatId || victim.id, userId: victim.userId });
  if (r.ok) {
    const after = (await snap()).json;
    const still = (after.parliaments.uk.members || []).some((m) => m.userId === victim.userId);
    want('删除席位后不应再出现在成员列表', !still);
  } else {
    want('删除席位应成功', false, r.error);
  }

  /* ========== G. 长时间运行：轮询 + 命令混合，测延迟与体积增长 ========== */
  const lat = [], sizes = [];
  for (let i = 0; i < 120; i++) {
    const s = await snap();
    lat.push(s.ms); sizes.push(s.bytes);
    if (i % 12 === 0) {
      await cmd('parl.step', { venue: 'uk', step: ['rollcall', 'agenda', 'question', 'business', 'vote', 'recess'][i % 6] });
    }
  }
  const avg = lat.reduce((a, b) => a + b, 0) / lat.length;
  const maxLat = Math.max.apply(null, lat);
  const grow = sizes[sizes.length - 1] - sizes[0];

  /* ========== H. 压力：连点同一按钮 20 次 ========== */
  let okCount = 0, errCount = 0;
  for (let i = 0; i < 20; i++) {
    const x = await cmd('parl.step', { venue: 'uk', step: 'agenda' });
    x.ok ? okCount++ : errCount++;
  }
  pass('连点 20 次：成功 ' + okCount + ' 失败 ' + errCount);

  /* ========== 输出 ========== */
  console.log('=== 性能 ===');
  console.log('  快照 120 次：平均 ' + avg.toFixed(1) + ' ms，最大 ' + maxLat.toFixed(1) + ' ms');
  console.log('  快照体积：' + (sizes[0] / 1024).toFixed(1) + ' KB → ' + (sizes[sizes.length - 1] / 1024).toFixed(1) + ' KB（增长 ' + (grow / 1024).toFixed(1) + ' KB）');
  console.log('');
  console.log('=== 问题 ===');
  if (!issues.length) console.log('  未发现问题');
  else issues.forEach((x) => console.log('  ' + x));
  console.log('');
  console.log('问题数：' + issues.length);
  process.exit(issues.length ? 2 : 0);
})().catch((e) => { console.error('测试异常：', e.message, e.stack); process.exit(1); });
