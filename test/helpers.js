/* 测试辅助：启动/停止临时服务，使用独立的 DATA_DIR，不触碰用户会议数据 */
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function makeDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'crisis-committee-'));
}

async function startServer(opts = {}) {
  const port = opts.port || (await freePort());
  const dataDir = opts.dataDir || makeDataDir();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      STATE_FILE: path.join(dataDir, 'state.json')
    }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
  let output = '';
  child.stdout.on('data', (c) => { output += c; });
  child.stderr.on('data', (c) => { output += c; });
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('服务进程提前退出：\n' + output);
    try {
      const r = await fetch(base + '/api/health', { signal: AbortSignal.timeout(1000) });
      if (r.ok) return { child, port, base, dataDir, output: () => output };
    } catch (e) { /* 继续等待 */ }
    await sleep(100);
  }
  await stopServer({ child });
  throw new Error('服务启动超时：\n' + output);
}

async function stopServer(s) {
  const child = s && s.child;
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch (e) { /* ignore */ }
      resolve();
    }, 3000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    try { child.kill(); } catch (e) { clearTimeout(timer); resolve(); }
  });
}

function cleanup(s) {
  if (s && s.dataDir) fs.rmSync(s.dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function postCmd(s, cmd, args) {
  const r = await fetch(s.base + '/api/cmd', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd, args: args || {} })
  });
  const body = await r.json();
  return Object.assign({ httpStatus: r.status }, body);
}

async function getJson(s, p) {
  const r = await fetch(s.base + p);
  return { httpStatus: r.status, headers: r.headers, body: await r.json() };
}

async function getSnapshot(s) {
  const r = await getJson(s, '/api/snapshot');
  return r.body;
}

async function waitForState(s, minRev, timeoutMs = 6000) {
  const file = path.join(s.dataDir, 'state.json');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const st = JSON.parse(fs.readFileSync(file, 'utf8'));
      if ((st.rev || 0) >= (minRev || 0)) return st;
    } catch (e) { /* 尚未写入 */ }
    await sleep(100);
  }
  throw new Error('state.json 未在超时内写入');
}

module.exports = {
  ROOT, sleep, freePort, makeDataDir, startServer, stopServer, cleanup,
  postCmd, getJson, getSnapshot, waitForState
};
