/* 把整个项目打成单文件 HTML：状态机在浏览器内运行，数据存 localStorage */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT = path.join(OUT_DIR, '1920主持台.html');

const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const safeJs = (s) => String(s).replace(/<\/script/gi, '<\\/script');

let css = read('style.css') + '\n' + read('ui-polish.css') + '\n' + read('font-gongwen.css');
let rulesText = read('rules-text.js');
let coreRules = read('core-rules.js');
let seedReal = read('seed-real.js');
let appJs = read('app.js');
const views = ['views-console.js', 'views-parliament.js', 'views-cabinet.js', 'views-system.js', 'views-panels.js']
  .map(read).join('\n;\n');

/* ---------- 处理 server.js ---------- */
let srv = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
srv = srv.replace(/^#!.*\n/, '');
srv = srv.replace(/^require\('\.\/public\/seed-real\.js'\);\s*$/m, '');
// 去掉服务器启动与监听部分（保留全部处理器）
/* 保留完整 server.js：http/listen 由垫片吞掉 */

/* ---------- 浏览器端垫片 ---------- */
const prelude = `
(function () {
  'use strict';
  /* ---- 存储：localStorage 扮演 data/state.json ---- */
  var LS_KEY = 'dsh-committee-state';
  var mem = {};
  try { var _old = localStorage.getItem('dsh-committee-state'); if (_old && !localStorage.getItem('dsh:data/state.json')) { localStorage.setItem('dsh:data/state.json', _old); } } catch (e) {}
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }

  var LS_PREFIX = 'dsh:';
  function keyOf(p) { return LS_PREFIX + String(p).split(String.fromCharCode(92)).join('/'); }
  function lsKeys() {
    var out = [];
    try { for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) {}
    return out;
  }
  var VFS = {
    readFileSync: function (p) { try { return localStorage.getItem(keyOf(p)) || ''; } catch (e) { return mem[keyOf(p)] || ''; } },
    writeFileSync: function (p, data) { try { localStorage.setItem(keyOf(p), String(data)); } catch (e) { mem[keyOf(p)] = String(data); } },
    existsSync: function (p) { try { return localStorage.getItem(keyOf(p)) !== null; } catch (e) { return !!(mem[keyOf(p)]); } },
    mkdirSync: function () {},
    readdirSync: function (dir) {
      var pre = keyOf(dir); if (pre.slice(-1) === '/') { pre = pre.slice(0, -1); } pre = pre + '/';
      return lsKeys().filter(function (k) { return k.indexOf(pre) === 0 && k.indexOf('/', pre.length) < 0; })
        .map(function (k) { return k.slice(pre.length); });
    },
    unlinkSync: function (p) { try { localStorage.removeItem(keyOf(p)); } catch (e) {} },
    statSync: function (p) { return { size: (this.existsSync(p) ? (this.readFileSync(p) || '').length : 0), mtimeMs: 0 }; },
    promises: { readFile: function () { return Promise.resolve(''); }, writeFile: function () { return Promise.resolve(); }, mkdir: function () { return Promise.resolve(); } }
  };
  var PATHS = { join: function () { return Array.prototype.join.call(arguments, '/'); }, resolve: function () { return Array.prototype.join.call(arguments, '/'); }, dirname: function () { return '.'; }, extname: function (p) { var i = String(p).lastIndexOf('.'); return i < 0 ? '' : p.slice(i); }, normalize: function (p) { return p; }, sep: '/' };
  var MODS = {};
  function requireShim(name) {
    if (MODS[name]) return MODS[name].exports;
    if (/core-rules/.test(name)) return window.CORE || {};
    if (name === 'fs') return VFS;
    if (name === 'path') return PATHS;
    if (name === 'http' || name === 'https') return { createServer: function () { return { listen: function () {}, on: function () {} }; } };
    if (name === 'zlib') return { gzipSync: function (b) { return b; } };
    if (name === 'crypto') return {
      randomUUID: function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); },
      randomBytes: function (n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return { toString: function () { return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } }; },
      createHash: function () { return { update: function () { return this; }, digest: function () { return Math.random().toString(16).slice(2); } }; }
    };
    if (name === 'url') return { URL: URL, URLSearchParams: URLSearchParams };
    return {};
  }
  var PROC = { env: {}, argv: [], platform: 'browser', hrtime: { bigint: function () { return BigInt(Date.now()) * 1000000n; } }, uptime: function () { return 0; }, memoryUsage: function () { return {}; }, on: function () {}, exit: function () {}, cwd: function () { return '/'; } };

  window.require = requireShim;
  window.process = PROC;
  window.__dirname = '.';
  window.__filename = 'server.js';
  window.Buffer = window.Buffer || {
    from: function (s) { return s; }, byteLength: function (s) { return String(s).length; }, concat: function (a) { return a.join(''); }
  };
  window.setTimeout0 = setTimeout;
})();
`;

/* ---------- 引擎装载：把 server.js 当模块执行 ---------- */
const engineWrap = `
;(function () {
  var module = { exports: {} }, exports = module.exports;
  var require = window.require;
  var process = window.process;
  var Buffer = window.Buffer;
  var __dirname = '.', __filename = 'server.js';
  var setTimeout_ = window.setTimeout0;

__SRV__

  /* ---- 暴露引擎 ---- */
  var api = {};
  if (typeof CMD !== 'undefined') api.CMD = CMD;
  if (typeof ST !== 'undefined') api.ST = ST;
  if (typeof snapshot === 'function') api.snapshot = snapshot;
  if (typeof currentUser === 'function') api.currentUser = currentUser;
  if (typeof save === 'function') api.save = save;

  var reqStub = { headers: {}, cookies: {}, method: 'GET', url: '/' };

  api.state = function () { return (typeof ST !== 'undefined') ? ST : null; };
  api.snap = function () {
    try { return api.snapshot(reqStub); } catch (e) { return { seats: [], parliaments: {}, cabinets: {} }; }
  };
  if (typeof runCommand === 'function') api.runCommand = runCommand;
  api.run = function (cmd, args) {
    var out;
    try {
      var u = api.currentUser ? api.currentUser(reqStub) : null;
      var r;
      if (api.runCommand) {
        r = api.runCommand(u, cmd, args || {});
      } else {
        var fn = api.CMD && api.CMD[cmd];
        if (!fn) throw new Error('未知指令 ' + cmd);
        r = fn(api.state(), u, args || {});
      }
      out = { ok: true, result: r === undefined ? null : r, snapshot: api.snap() };
    } catch (e) {
      out = { ok: false, error: e && e.message ? e.message : String(e), snapshot: api.snap() };
    }
    return out;
  };

  window.__ENGINE = api;

  /* ---- 用本地引擎顶替 fetch ---- */
  function respond(obj) {
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(obj); }, text: function () { return Promise.resolve(JSON.stringify(obj)); } });
  }
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (url, opts) {
    var u = String(url);
    if (u.indexOf('/api/snapshot') === 0) return respond(api.snap());
    if (u.indexOf('/api/cmd') === 0) {
      var body = {};
      try { body = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
      return respond(api.run(body.cmd, body.args));
    }
    if (u.indexOf('/api/') === 0) return respond({ ok: false, error: '单文件版不支持该接口' });
    return realFetch ? realFetch(url, opts) : respond({});
  };
})();
`;

const coreRulesWrapped = '(function(){var module={exports:{}};var exports=module.exports;\n' + coreRules + '\n;window.CORE=module.exports;})();';
const engine = engineWrap.replace('__SRV__', srv);

/* ---------- 拼装 HTML ---------- */
const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>1920年希土战争历史联动委员会 · 主持台</title>
<script>
window.__ERRS=[];
window.addEventListener('error', function(e){
  window.__ERRS.push((e.message||'')+' @'+(e.lineno||''));
  var d=document.createElement('pre');
  d.style.cssText='position:fixed;left:0;top:0;right:0;z-index:99999;background:#fff;color:#c00;font:11px monospace;padding:6px;white-space:pre-wrap;max-height:40%;overflow:auto';
  d.textContent='ERR: '+(e.message||'')+' || '+((e.error&&e.error.stack)?e.error.stack.split('\n').slice(1,3).join(' <- '):'no-stack');
  if(document.body) document.body.appendChild(d); else window.__early=window.__early||[], window.__early.push(d.outerHTML);
});
</script>
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
<div id="page"></div>
<div id="modal-root" class="modal-root" style="display:none"></div>
<div id="toast-root" class="toast-root" hidden style="display:none"></div>

<script>${safeJs(prelude)}</script>
<script>${safeJs(rulesText)}</script>
<script>${safeJs(seedReal)}</script>
<script>${safeJs(coreRulesWrapped)}</script>
<script>${safeJs(engine)}</script>
<script>${safeJs(appJs)}</script>
<script>${safeJs(views)}</script>

<script>
(function () {
  /* 视图注册完成后启动 */
  var st = [];
  st.push('CORE=' + (window.CORE ? 'ok' : 'MISSING'));
  st.push('ENGINE=' + (window.__ENGINE ? 'ok' : 'MISSING'));
  st.push('ST=' + (window.__ENGINE && window.__ENGINE.state() ? 'ok' : 'null'));
  st.push('ERRS=' + ((window.__ERRS||[]).length));
  console.log('[probe] ' + st.join(' | '));
  if (!window.__ENGINE && document.body) {
    var d = document.createElement('pre');
    d.style.cssText='position:fixed;left:0;bottom:0;right:0;background:#ffe;color:#900;font:11px monospace;padding:6px;z-index:99998';
    d.textContent = st.join(' | ');
    document.body.appendChild(d);
  }
  if (window.APP && window.APP.boot) { try { window.APP.boot(); } catch (e) { console.error(e); } }
})();
</script>
</body>
</html>
`;

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');
console.log('生成：' + OUT + '  ' + (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0) + ' KB');
