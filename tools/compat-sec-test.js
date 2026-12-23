/* 兼容性 / 安全 / 性能 / 高强度 四合一测试 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const STATE = path.join(__dirname, '..', 'data', 'state.json');

function raw(opt, body) {
  return new Promise((res, rej) => {
    const t0 = process.hrtime.bigint();
    const r = http.request({ host: '127.0.0.1', port: 8741, agent, ...opt }, (x) => {
      const cs = []; x.on('data', (c) => cs.push(c));
      x.on('end', () => res({
        status: x.statusCode, headers: x.headers,
        body: Buffer.concat(cs).toString('utf8'),
        ms: Number(process.hrtime.bigint() - t0) / 1e6
      }));
    });
    r.on('error', (e) => res({ status: 0, headers: {}, body: '', ms: Number(process.hrtime.bigint() - t0) / 1e6, err: e.code || e.message }));
    if (body) { try { r.write(body); } catch (e) { } }
    r.end();
  });
}
const get = (p, h) => raw({ method: 'GET', path: p, headers: h || {} });
const post = (p, body, h) => raw({ method: 'POST', path: p, headers: { 'Content-Type': 'application/json', ...(h || {}) } }, body);
const R = [];
const ok = (n, c, d) => R.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' [' + d + ']' : ''));
const stateSize = () => { try { return fs.statSync(STATE).size; } catch (e) { return 0; } };

(async () => {
  /* ================= 兼容性 ================= */
  R.push('【兼容性】');
  let r = await get('/');
  ok('普通 GET 首页', r.status === 200 && /^<!doctype/i.test(r.body.trim()), 'status=' + r.status);

  r = await raw({ method: 'HEAD', path: '/' });
  ok('HEAD 请求不返回正文', r.status === 200 && r.body.length === 0, 'status=' + r.status + ' body=' + r.body.length);

  r = await get('/app.js', { 'Accept-Encoding': 'identity' });
  ok('不支持 gzip 的客户端', r.status === 200 && !r.headers['content-encoding'], 'enc=' + (r.headers['content-encoding'] || 'none'));

  r = await get('/style.css', { 'Accept-Encoding': 'gzip' });
  ok('gzip 客户端拿到压缩体', r.headers['content-encoding'] === 'gzip', 'enc=' + r.headers['content-encoding']);

  const etag = r.headers.etag;
  r = await get('/style.css', { 'Accept-Encoding': 'gzip', 'If-None-Match': etag });
  ok('ETag 命中返回 304', r.status === 304, 'status=' + r.status);

  r = await get('/', { 'User-Agent': 'Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko' });
  ok('IE11 用户代理可访问', r.status === 200, 'status=' + r.status);

  r = await get('/index.html', { Connection: 'keep-alive' });
  ok('keep-alive 连接正常', r.status === 200, 'status=' + r.status);

  /* ================= 安全 ================= */
  R.push('');
  R.push('【安全】');
  const attacks = [
    ['目录穿越 /../server.js', '/../server.js'],
    ['目录穿越 /public/../server.js', '/public/../server.js'],
    ['编码穿越 /%2e%2e/server.js', '/%2e%2e/server.js'],
    ['编码穿越 /%2e%2e%2fserver.js', '/%2e%2e%2fserver.js'],
    ['读取数据 /data/state.json', '/data/state.json'],
    ['读取数据 /public/../../data/state.json', '/public/../../data/state.json'],
    ['绝对路径 /C:/Windows/win.ini', '/C:/Windows/win.ini']
  ];
  for (const [name, p] of attacks) {
    const x = await get(p);
    const leaked = x.status === 200 && (x.body.indexOf('"seats"') >= 0 || x.body.indexOf('[extensions]') >= 0 || x.body.indexOf('require(') >= 0);
    ok(name + ' 被拦截', x.status !== 200 && !leaked, 'status=' + x.status + ' 长度=' + x.body.length);
  }

  /* 原型链污染 */
  const evil = JSON.stringify({ cmd: 'parl.open', args: { venue: 'uk', __proto__: { polluted: 1 }, constructor: { prototype: { polluted2: 1 } } } });
  r = await post('/api/cmd', evil);
  const afterPost = await get('/api/snapshot');
  ok('原型链污染无效', ({}).polluted === undefined && afterPost.status === 200, 'status=' + r.status);

  /* 超大请求体 */
  const big = JSON.stringify({ cmd: 'parl.open', args: { venue: 'uk', pad: 'x'.repeat(5 * 1024 * 1024) } });
  r = await post('/api/cmd', big);
  ok('5MB 请求体被拒绝', r.status >= 400, 'status=' + r.status);

  /* 畸形 JSON */
  r = await post('/api/cmd', '{"cmd": broken}');
  ok('畸形 JSON 返回 4xx', r.status >= 400, 'status=' + r.status);

  /* 未知指令 */
  r = await post('/api/cmd', JSON.stringify({ cmd: 'no.such.cmd', args: {} }));
  ok('未知指令返回错误而非崩溃', r.status === 400 || r.status === 200, 'status=' + r.status);

  /* XSS 载荷存进去，检查快照原样保存（前端负责转义） */
  const xss = '<img src=x onerror=alert(1)>';
  r = await post('/api/cmd', JSON.stringify({ cmd: 'bill.submit', args: { venue: 'uk', title: xss, clauses: ['第一条 ' + xss] } }));
  const snapX = await get('/api/snapshot');
  ok('恶意字符串不被执行（存原文）', snapX.status === 200 && snapX.body.indexOf('onerror') >= 0, '快照含原始载荷');

  /* 安全响应头 */
  r = await get('/');
  const h = r.headers;
  ok('防嗅探头 X-Content-Type-Options', !!h['x-content-type-options'], h['x-content-type-options'] || '缺失');
  ok('防点击劫持 X-Frame-Options 或 CSP', !!(h['x-frame-options'] || h['content-security-policy']),
    h['x-frame-options'] || h['content-security-policy'] || '缺失');

  /* ================= 性能 ================= */
  R.push('');
  R.push('【性能】');
  await post('/api/cmd', JSON.stringify({ cmd: 'parl.open', args: { venue: 'uk' } }));

  const lat = [];
  for (let i = 0; i < 200; i++) { const x = await get('/api/snapshot'); lat.push(x.ms); }
  lat.sort((a, b) => a - b);
  ok('快照 p95 < 10ms', lat[Math.floor(lat.length * 0.95)] < 10, 'p95=' + lat[Math.floor(lat.length * 0.95)].toFixed(1) + 'ms');

  const statics = [];
  await Promise.all(Array.from({ length: 40 }, async (_, k) => {
    const files = ['/app.js', '/style.css', '/views-console.js', '/rules-text.js', '/core-rules.js'];
    const x = await get(files[k % files.length], { 'Accept-Encoding': 'gzip' });
    statics.push({ ms: x.ms, status: x.status });
  }));
  ok('40 并发静态资源全部 200', statics.every((x) => x.status === 200), statics.filter((x) => x.status !== 200).length + ' 个失败');

  /* ================= 高强度 ================= */
  R.push('');
  R.push('【高强度】30 秒混合负载');
  const size0 = stateSize();
  const t0 = Date.now();
  let ncmd = 0, npoll = 0, nstatic = 0, errs = 0;
  const latAll = [];
  const workers = [];
  for (let k = 0; k < 8; k++) workers.push((async () => {
    while (Date.now() - t0 < 30000) {
      try {
        const x = await get('/api/snapshot'); npoll++; latAll.push(x.ms); if (x.status !== 200) errs++;
      } catch (e) { errs++; }
    }
  })());
  for (let k = 0; k < 4; k++) workers.push((async () => {
    while (Date.now() - t0 < 30000) {
      try {
        const steps = ['rollcall', 'agenda'];
        const x = await post('/api/cmd', JSON.stringify({ cmd: 'parl.step', args: { venue: 'uk', step: steps[ncmd % 2] } }));
        ncmd++; if (x.status >= 500) errs++;
      } catch (e) { errs++; }
    }
  })());
  for (let k = 0; k < 2; k++) workers.push((async () => {
    while (Date.now() - t0 < 30000) {
      try {
        const x = await get('/app.js', { 'Accept-Encoding': 'gzip' });
        nstatic++; if (x.status !== 200) errs++;
      } catch (e) { errs++; }
    }
  })());
  await Promise.all(workers);
  const dur = (Date.now() - t0) / 1000;
  latAll.sort((a, b) => a - b);
  const size1 = stateSize();
  R.push('  时长 ' + dur.toFixed(1) + ' s｜轮询 ' + npoll + '｜命令 ' + ncmd + '｜静态 ' + nstatic + '｜错误 ' + errs);
  R.push('  轮询 p50 ' + latAll[Math.floor(latAll.length * 0.5)].toFixed(1) + ' ms，p95 ' +
    latAll[Math.floor(latAll.length * 0.95)].toFixed(1) + ' ms，max ' + latAll[latAll.length - 1].toFixed(1) + ' ms');
  R.push('  总 RPS ' + ((npoll + ncmd + nstatic) / dur).toFixed(0) + '｜状态文件 ' + (size0 / 1024).toFixed(1) + ' → ' + (size1 / 1024).toFixed(1) + ' KB');
  ok('高强度下零错误', errs === 0, errs + ' 个错误');
  const health = await get('/api/health');
  ok('高强度后服务仍存活', health.status === 200, health.body.slice(0, 60));

  console.log(R.join('\n'));
  const fail = R.filter((x) => x.indexOf('FAIL') === 0).length;
  console.log('---\n合计 ' + R.filter((x) => x.indexOf('PASS') === 0 || x.indexOf('FAIL') === 0).length + ' 项，失败 ' + fail);
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
