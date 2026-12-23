/* 基准 + 负载：顺序延迟、并发吞吐、写并发、大状态退化 */
const http = require('http');
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });

function once(m, p, b) {
  return new Promise((res, rej) => {
    const d = b ? JSON.stringify(b) : null;
    const t0 = process.hrtime.bigint();
    const r = http.request({ host: '127.0.0.1', port: 8741, path: p, method: m, agent,
      headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d), 'Accept-Encoding': 'gzip' } : { 'Accept-Encoding': 'gzip' } },
      (x) => { const cs = []; x.on('data', (c) => cs.push(c)); x.on('end', () => {
        res({ ms: Number(process.hrtime.bigint() - t0) / 1e6, status: x.statusCode, bytes: Buffer.concat(cs).length, body: null });
      }); });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
const snap = () => once('GET', '/api/snapshot');
const cmd = (c, a) => once('POST', '/api/cmd', { cmd: c, args: a || {} });
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1);

(async () => {
  const out = [];
  out.push('【基准】顺序请求');

  /* 预热 */
  for (let i = 0; i < 20; i++) await snap();

  /* 快照延迟 */
  const sl = [];
  for (let i = 0; i < 300; i++) { const r = await snap(); sl.push(r.ms); }
  const bytes = (await snap()).bytes;
  out.push('  快照 300 次：p50 ' + fmt(pct(sl, 0.5)) + ' / p95 ' + fmt(pct(sl, 0.95)) + ' / p99 ' + fmt(pct(sl, 0.99)) + ' ms，平均 ' + fmt(sl.reduce((a, b) => a + b, 0) / sl.length) + ' ms');
  out.push('  快照体积（gzip）：' + fmt(bytes / 1024) + ' KB');

  /* 命令延迟 */
  await cmd('parl.open', { venue: 'uk' });
  const cl = [];
  for (let i = 0; i < 100; i++) { const r = await cmd('parl.step', { venue: 'uk', step: 'agenda' }); cl.push(r.ms); }
  out.push('  命令 100 次：p50 ' + fmt(pct(cl, 0.5)) + ' / p95 ' + fmt(pct(cl, 0.95)) + ' ms');

  /* 单文件引擎基准（纯计算，无网络） */
  try {
    const path = require('path');
    require(path.join(__dirname, '..', 'public', 'seed-real.js'));
    const CORE = require(path.join(__dirname, '..', 'public', 'core-rules.js'));
    const vm = require('vm'), fs = require('fs');
    let src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8').replace(/^#!.*\n/, '').replace(/^require\('\.\/public\/seed-real\.js'\);\s*$/m, '');
    src += "\n;globalThis.__E={CMD:CMD,ST:ST,snapshot:snapshot,currentUser:currentUser,runCommand:runCommand};";
    const P = { join: (...a) => a.join('/'), dirname: () => '.', extname: () => '.js', normalize: (x) => x, resolve: (...a) => a.join('/'), sep: '/' };
    const sb = {
      require: (m) => (/core-rules/.test(m) ? CORE : (m === 'path' ? P : (m === 'http' ? { createServer: () => ({ listen() { }, on() { } }) } : {}))),
      process: { env: {}, argv: [], platform: 'win32', hrtime: { bigint: () => 0n }, on: () => { }, exit: () => { }, cwd: () => '/' },
      console, setTimeout, setInterval: () => 0, clearInterval: () => { }, Buffer,
      __dirname: '.', __filename: 'server.js', module: { exports: {} }, exports: {},
      fs: { readFileSync: () => '', writeFileSync: () => { }, existsSync: () => false, mkdirSync: () => { }, readdirSync: () => [], statSync: () => ({ size: 0, mtimeMs: 0 }) },
      crypto: { randomUUID: () => 'x', randomBytes: () => ({ toString: () => 'x' }), createHash: () => ({ update() { return this; }, digest: () => 'x' }) },
      URL, URLSearchParams, TextEncoder, TextDecoder
    };
    sb.global = sb; sb.globalThis = sb;
    vm.createContext(sb); new vm.Script(src).runInContext(sb, { timeout: 10000 });
    const E = sb.__E;
    const reqStub = { headers: {}, cookies: {} };
    const u = E.currentUser(reqStub);
    const t0 = process.hrtime.bigint();
    const N = 2000;
    for (let i = 0; i < N; i++) E.snapshot(reqStub);
    const per = Number(process.hrtime.bigint() - t0) / 1e6 / N;
    out.push('  [引擎] snapshot() × ' + N + '：每次 ' + fmt(per) + ' ms（' + fmt(1000 / per) + ' 次/秒，纯内存）');
    const t1 = process.hrtime.bigint();
    for (let i = 0; i < 500; i++) { try { E.runCommand(u, 'parl.step', { venue: 'uk', step: 'agenda' }); } catch (e) { } }
    out.push('  [引擎] 指令 × 500：每次 ' + fmt(Number(process.hrtime.bigint() - t1) / 1e6 / 500) + ' ms');
  } catch (e) {
    out.push('  [引擎] 跳过：' + e.message);
  }

  /* 并发负载 */
  out.push('');
  out.push('【负载】并发快照轮询');
  out.push('  并发数    请求数    RPS     p50      p95      错误');
  for (const conc of [1, 5, 10, 20, 40]) {
    const durMs = 2000;
    const lats = []; let errs = 0, count = 0;
    const t0 = Date.now();
    await Promise.all(Array.from({ length: conc }, async () => {
      while (Date.now() - t0 < durMs) {
        try { const r = await snap(); lats.push(r.ms); count++; if (r.status !== 200) errs++; }
        catch (e) { errs++; }
      }
    }));
    const rps = count / (durMs / 1000);
    out.push('  ' + String(conc).padEnd(9) + String(count).padEnd(9) + fmt(rps).padEnd(8) +
      fmt(pct(lats, 0.5)).padEnd(9) + fmt(pct(lats, 0.95)).padEnd(9) + errs);
  }

  /* 写并发 */
  out.push('');
  out.push('【负载】并发写入（20 客户端各 30 条命令）');
  const wl = []; let werr = 0;
  await Promise.all(Array.from({ length: 20 }, async (_, k) => {
    for (let i = 0; i < 30; i++) {
      try {
        const r = await cmd('parl.step', { venue: 'uk', step: ['rollcall', 'agenda'][(k + i) % 2] });
        wl.push(r.ms); if (r.status !== 200) werr++;
      } catch (e) { werr++; }
    }
  }));
  out.push('  共 ' + wl.length + ' 条命令，错误 ' + werr + '，p50 ' + fmt(pct(wl, 0.5)) + ' ms / p95 ' + fmt(pct(wl, 0.95)) + ' ms');

  /* 大状态退化 */
  out.push('');
  out.push('【退化】大状态下快照延迟');
  for (const n of [50, 200]) {
    for (let i = 0; i < n; i++) await cmd('motion.propose', { venue: 'uk', type: 'recess', title: '压测' + i, detail: { until: '18:00' } });
    const l2 = [];
    for (let i = 0; i < 60; i++) { const r = await snap(); l2.push(r.ms); }
    const b = (await snap()).bytes;
    out.push('  动议 ' + n + ' 条：p95 ' + fmt(pct(l2, 0.95)) + ' ms，快照 ' + fmt(b / 1024) + ' KB');
  }

  console.log(out.join('\n'));
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
