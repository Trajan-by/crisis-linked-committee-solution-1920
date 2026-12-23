/* 修复单文件垫片：补回 requireShim（上次替换时被误删） */
const fs = require('fs');
const p = 'tools/build-single.js';
let b = fs.readFileSync(p, 'utf8');

if (b.indexOf('function requireShim') < 0) {
  const block = `  var MODS = {};
  function requireShim(name) {
    if (MODS[name]) return MODS[name].exports;
    if (/core-rules/.test(name)) return window.CORE || {};
    if (name === 'fs') return VFS;
    if (name === 'path') return PATHS;
    if (name === 'http' || name === 'https') return { createServer: function () { return { listen: function () {}, on: function () {} }; } };
    if (name === 'zlib') return { gzipSync: function (b2) { return b2; } };
    if (name === 'os') return { networkInterfaces: function () { return {}; }, platform: function () { return 'browser'; }, hostname: function () { return 'local'; } };
    if (name === 'crypto') return {
      randomUUID: function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); },
      randomBytes: function (n) {
        var a = new Uint8Array(n);
        (window.crypto || {}).getRandomValues && window.crypto.getRandomValues(a);
        return { toString: function () { return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } };
      },
      createHash: function () { return { update: function () { return this; }, digest: function () { return Math.random().toString(16).slice(2); } }; }
    };
    if (name === 'url') return { URL: URL, URLSearchParams: URLSearchParams };
    return {};
  }
  var PROC = {
    env: {}, argv: [], platform: 'browser', pid: 1,
    hrtime: { bigint: function () { return BigInt(Date.now()) * 1000000n; } },
    uptime: function () { return 0; }, memoryUsage: function () { return {}; },
    on: function () {}, exit: function () {}, cwd: function () { return '/'; },
    stdout: { write: function () {} }, stderr: { write: function () {} },
    nextTick: function (fn) { setTimeout(fn, 0); }
  };
  window.require = requireShim;
  window.process = PROC;
  window.__dirname = '.';
  window.__filename = 'server.js';
  window.Buffer = window.Buffer || {
    from: function (s) { return s; }, byteLength: function (s) { return String(s).length; },
    concat: function (a) { return a.join(''); }, isBuffer: function () { return false; }
  };
  window.setTimeout0 = setTimeout;

  var PATHS = `;
  b = b.replace('  var PATHS = ', block);
  fs.writeFileSync(p, b, 'utf8');
  console.log('已补回 requireShim');
} else {
  console.log('requireShim 已存在');
}

/* PATHS 变量名重复保护 */
if ((b.match(/var PATHS =/g) || []).length > 1) {
  b = b.replace('  var PATHS = \n  var PATHS =', '  var PATHS = ');
  fs.writeFileSync(p, b, 'utf8');
  console.log('已去重 PATHS');
}
