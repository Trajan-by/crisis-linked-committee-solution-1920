/* 大文本压力测试：超大字段、超长条文、超限请求、深度嵌套、特殊字符、并发大文本 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const agent = new http.Agent({ keepAlive: true, maxSockets: 32 });
const STATE = path.join(__dirname, '..', 'data', 'state.json');

function req(m, p, b) {
  return new Promise((res) => {
    const t0 = process.hrtime.bigint();
    const d = b === undefined ? null : (typeof b === 'string' ? b : JSON.stringify(b));
    const r = http.request({ host: '127.0.0.1', port: 8741, path: p, method: m, agent,
      headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} },
      (x) => { const cs = []; x.on('data', (c) => cs.push(c));
        x.on('end', () => {
          const body = Buffer.concat(cs).toString('utf8');
          let j = null; try { j = JSON.parse(body); } catch (e) { }
          res({ status: x.statusCode, json: j, bytes: Buffer.concat(cs).length, body,
            ms: Number(process.hrtime.bigint() - t0) / 1e6, err: null });
        }); });
    r.on('error', (e) => res({ status: 0, err: e.code || e.message, ms: Number(process.hrtime.bigint() - t0) / 1e6 }));
    if (d) { try { r.write(d); } catch (e) { } }
    r.end();
  });
}
const cmd = (c, a) => req('POST', '/api/cmd', { cmd: c, args: a || {} });
const snap = () => req('GET', '/api/snapshot');
const stateSize = () => { try { return fs.statSync(STATE).size; } catch (e) { return 0; } };
const R = [];
const ok = (n, c, d) => R.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' [' + d + ']' : ''));

(async () => {
  await cmd('parl.open', { venue: 'uk' });
  await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });
  const base = stateSize();
  R.push('起始状态 ' + (base / 1024).toFixed(1) + ' KB，快照 ' + ((await snap()).bytes / 1024).toFixed(1) + ' KB');

  /* A. 1MB 单字段 */
  let r = await cmd('bill.submit', { venue: 'uk', title: 'A'.repeat(1024 * 1024), clauses: ['第一条 测试'] });
  let s = await snap();
  ok('1MB 标题不导致崩溃', r.status === 200 || r.status === 400 || r.status === 413,
    'status=' + r.status + ' 快照 ' + (s.bytes / 1024).toFixed(0) + ' KB');

  /* B. 4000 条条文（约 400KB） */
  const clauses = Array.from({ length: 4000 }, (_, i) => '第' + (i + 1) + '条　这是用于压力测试的长条文内容，重复填充以接近真实上限。');
  const t0 = Date.now();
  r = await cmd('bill.submit', { venue: 'uk', title: '巨型议案', clauses });
  const submitMs = Date.now() - t0;
  const bids = r.json && r.json.result && r.json.result.billId;
  s = await snap();
  ok('4000 条条文被上限拦截（400）', r.status === 400, '耗时 ' + submitMs + ' ms，快照 ' + (s.bytes / 1024).toFixed(0) + ' KB');
  const r499 = await cmd('bill.submit', { venue: 'uk', title: '合规大案', clauses: Array.from({ length: 499 }, (_, i) => '第' + (i + 1) + '条　合规长度条文。') });
  ok('499 条条文可正常提交', r499.status === 200, 'status=' + r499.status);
  const t1 = Date.now();
  const s2 = await snap();
  ok('大状态后快照仍响应', s2.status === 200, (Date.now() - t1) + ' ms，' + (s2.bytes / 1024).toFixed(0) + ' KB');

  /* C. 超过 4MB 的请求体 */
  const big = JSON.stringify({ cmd: 'parl.timer', args: { venue: 'uk', seconds: 10, pad: 'x'.repeat(5 * 1024 * 1024) } });
  r = await req('POST', '/api/cmd', big);
  ok('5MB 请求体被拒（413 或断连）', r.status === 413 || r.status === 0, 'status=' + r.status + (r.err ? ' ' + r.err : ''));

  /* D. 深度嵌套 JSON */
  let deep = '{"cmd":"parl.timer","args":{"venue":"uk","seconds":10,"x":';
  deep += '['.repeat(2000) + ']'.repeat(2000) + '}}';
  r = await req('POST', '/api/cmd', deep);
  ok('2000 层嵌套不崩溃', r.status === 200 || r.status === 400, 'status=' + r.status + (r.err ? ' ' + r.err : ''));
  const alive1 = await req('GET', '/api/health');
  ok('嵌套攻击后服务存活', alive1.status === 200, 'health=' + alive1.status);

  /* E. 特殊字符：控制符、零宽、emoji、换行注入 */
  const weird = '张\u0000三\u200b\u200d😀\n\t"' + '<script>alert(1)</script>' + '\\u0000';
  r = await cmd('roster.add', { venue: 'uk', chamber: 'office', name: weird, title: '测试' });
  s = await snap();
  ok('特殊字符写入不崩溃', r.status === 200, 'status=' + r.status);
  ok('快照 JSON 仍可解析', !!s.json, 'status=' + s.status);

  /* F. 并发大文本：20 个客户端各提交 200 条条文 */
  const before = stateSize();
  const lats = []; let errs = 0;
  await Promise.all(Array.from({ length: 20 }, async (_, k) => {
    const cl = Array.from({ length: 200 }, (_, i) => '并发' + k + '-' + i + '：压力测试条文内容，用于制造大量文本。');
    const x = await cmd('bill.submit', { venue: 'uk', title: '并发大案' + k, clauses: cl });
    lats.push(x.ms);
    if (x.status !== 200) errs++;
  }));
  const after = stateSize();
  lats.sort((a, b) => a - b);
  ok('20 个并发大文本全部成功', errs === 0, errs + ' 个失败，p50 ' + lats[10].toFixed(0) + ' ms / max ' + lats[lats.length - 1].toFixed(0) + ' ms');
  R.push('  状态文件 ' + (before / 1024).toFixed(0) + ' → ' + (after / 1024).toFixed(0) + ' KB');

  /* G. 攻击后渲染与可用性 */
  const s3 = await snap();
  ok('攻击后快照可返回', s3.status === 200, (s3.bytes / 1024).toFixed(0) + ' KB，' + s3.ms.toFixed(0) + ' ms');
  const t2 = Date.now();
  const list = await cmd('bill.submit', { venue: 'uk', title: '收尾测试', clauses: ['第一条 收尾'] });
  ok('攻击后仍可正常写入', list.status === 200, (Date.now() - t2) + ' ms');

  console.log(R.join('\n'));
  const fail = R.filter((x) => x.indexOf('FAIL') === 0).length;
  console.log('---\n合计 ' + R.filter((x) => x.indexOf('PASS') === 0 || x.indexOf('FAIL') === 0).length + ' 项，失败 ' + fail);
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
