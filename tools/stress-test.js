/* 延长压力测试：长时间轮询 + 高频命令 + 并发 + 大文本，观察性能漂移与状态完整性 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const STATE = path.join(__dirname, '..', 'data', 'state.json');
const agent = new http.Agent({ keepAlive: true, maxSockets: 32 });

function req(m, p, b) {
  return new Promise((res, rej) => {
    const d = b ? JSON.stringify(b) : null;
    const t0 = process.hrtime.bigint();
    const r = http.request({ host: '127.0.0.1', port: 8741, path: p, method: m, agent,
      headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} },
      (x) => { const cs = []; x.on('data', (c) => cs.push(c));
        x.on('end', () => {
          const ms = Number(process.hrtime.bigint() - t0) / 1e6;
          const buf = Buffer.concat(cs);
          let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) {}
          res({ ok: !!(j && j.ok), error: (j && j.error) || '', json: j, ms, bytes: buf.length });
        }); });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
const cmd = (c, a) => req('POST', '/api/cmd', { cmd: c, args: a || {} });
const snap = () => req('GET', '/api/snapshot');
const pct = (arr, p) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const stateSize = () => { try { return fs.statSync(STATE).size; } catch (e) { return 0; } };

(async () => {
  await cmd('parl.open', { venue: 'uk' });
  await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });
  const report = [];
  const lat = [];
  let errors = 0;
  const errSamples = [];

  /* ---------- 阶段一：连续轮询 600 次（模拟 20 分钟常开） ---------- */
  const t0 = Date.now();
  let sizeStart = stateSize();
  for (let i = 0; i < 600; i++) {
    const s = await snap();
    lat.push(s.ms);
    if (!s.json) { errors++; if (errSamples.length < 5) errSamples.push('snapshot 无响应'); }
  }
  const pollMs = Date.now() - t0;
  report.push('阶段一 轮询 600 次：耗时 ' + (pollMs / 1000).toFixed(1) + ' s');
  report.push('  延迟 p50 ' + pct(lat, 0.5).toFixed(1) + ' ms / p95 ' + pct(lat, 0.95).toFixed(1) +
    ' ms / max ' + Math.max.apply(null, lat).toFixed(1) + ' ms');
  const first50 = lat.slice(0, 50).reduce((a, b) => a + b, 0) / 50;
  const last50 = lat.slice(-50).reduce((a, b) => a + b, 0) / 50;
  report.push('  延迟漂移：前 50 次 ' + first50.toFixed(2) + ' ms → 后 50 次 ' + last50.toFixed(2) +
    ' ms（' + (first50 ? ((last50 - first50) / first50 * 100).toFixed(0) : '0') + '%）');

  /* ---------- 阶段二：混合命令 200 轮 ---------- */
  const types = ['moderated_debate', 'recess', 'emergency_recess', 'close_speakers', 'suspend_meeting'];
  let okCmd = 0, failCmd = 0;
  for (let i = 0; i < 200; i++) {
    const t = types[i % types.length];
    const r = await cmd('motion.propose', { venue: 'uk', type: t, title: '压测动议 ' + i,
      detail: { topic: 'T' + i, totalMin: 5, perMin: 1, until: '18:00' } });
    r.ok ? okCmd++ : failCmd++;
    if (r.ok && i % 3 === 0) {
      const id = r.json.result.motionId;
      await cmd('motion.accept', { venue: 'uk', id, force: true });
      const v = await cmd('motion.openvote', { venue: 'uk', id, method: 'voice' });
      if (v.ok && v.json.result && v.json.result.voteId) {
        await cmd('vote.manual', { venue: 'uk', voteId: v.json.result.voteId, for: 5, against: 2, abstain: 0, wfor: 300, wagainst: 100, wabstain: 0 });
        const c = await cmd('vote.close', { venue: 'uk', voteId: v.json.result.voteId });
        if (!c.ok) { errors++; if (errSamples.length < 5) errSamples.push('close: ' + c.error); }
      }
    }
  }
  report.push('阶段二 提出动议 200 次：成功 ' + okCmd + '，失败 ' + failCmd);

  /* ---------- 阶段三：并发 30 个请求 ---------- */
  const par = await Promise.all(Array.from({ length: 30 }, () => snap()));
  const parLat = par.map((x) => x.ms);
  const bad = par.filter((x) => !x.json).length;
  report.push('阶段三 并发 30：max ' + Math.max.apply(null, parLat).toFixed(1) + ' ms，失败 ' + bad);
  if (bad) { errors += bad; errSamples.push('并发失败 ' + bad); }

  /* ---------- 阶段四：大文本议案（200 条） ---------- */
  const clauses = Array.from({ length: 200 }, (_, i) => '第' + (i + 1) + '条　关于近东事务的第 ' + (i + 1) + ' 项安排。');
  const t4 = Date.now();
  const big = await cmd('bill.submit', { venue: 'uk', title: '压测大议案', clauses });
  const bigMs = Date.now() - t4;
  report.push('阶段四 提交 200 条议案：' + (big.ok ? '成功' : '失败 ' + big.error) + '，耗时 ' + bigMs + ' ms');
  if (big.ok) {
    const bid = big.json.result.billId;
    const after = await snap();
    const bill = (after.json.parliaments.uk.bills || []).find((b) => b.id === bid);
    report.push('  落地条数 ' + (bill ? bill.clauses.length : 0) + '，快照体积 ' + (after.bytes / 1024).toFixed(1) + ' KB');
    await cmd('bill.withdraw', { venue: 'uk', id: bid }).catch(() => {});
  }

  /* ---------- 阶段五：状态一致性 ---------- */
  const fin = (await snap()).json;
  const ids = new Set(); let dup = 0;
  (fin.parliaments.uk.motions || []).forEach((m) => { if (ids.has(m.id)) dup++; ids.add(m.id); });
  const vids = new Set(); let vdup = 0;
  (fin.parliaments.uk.votes || []).forEach((v) => { if (vids.has(v.id)) vdup++; vids.add(v.id); });
  const openVotes = (fin.parliaments.uk.votes || []).filter((v) => v.status === 'open').length;
  report.push('阶段五 一致性：动议 ' + (fin.parliaments.uk.motions || []).length + ' 条（重复 ID ' + dup + '）' +
    '，表决 ' + (fin.parliaments.uk.votes || []).length + ' 条（重复 ID ' + vdup + '，未收票 ' + openVotes + '）');

  /* ---------- 汇总 ---------- */
  const sizeEnd = stateSize();
  report.push('');
  report.push('状态文件：' + (sizeStart / 1024).toFixed(1) + ' KB → ' + (sizeEnd / 1024).toFixed(1) + ' KB（增长 ' +
    ((sizeEnd - sizeStart) / 1024).toFixed(1) + ' KB）');
  report.push('累计错误：' + errors);
  if (errSamples.length) report.push('错误样例：' + errSamples.join(' / '));
  console.log(report.join('\n'));
  process.exit(errors ? 2 : 0);
})().catch((e) => { console.error('压测异常：', e.message); process.exit(1); });
