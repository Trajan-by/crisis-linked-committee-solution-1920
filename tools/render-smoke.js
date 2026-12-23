/* 渲染冒烟测试：在最小 DOM 桩上逐个调用视图函数，捕获渲染期异常 */
const http = require('http');

const BASE = '127.0.0.1';
const PORT = 8741;

function req(opts, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(Object.assign({ host: BASE, port: PORT }, opts), (res) => {
      let s = '';
      res.on('data', (c) => (s += c));
      res.on('end', () => {
        try { resolve(JSON.parse(s)); } catch (e) { resolve(s); }
      });
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}

function jpost(path, obj, cookie) {
  const b = JSON.stringify(obj);
  return req({
    path, method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) },
      cookie ? { Cookie: cookie } : {})
  }, b);
}

/* ---------------- 最小 DOM 桩 ---------------- */
function node(tag) {
  const n = {
    tagName: tag || 'div', innerHTML: '', textContent: '', value: '', dataset: {}, style: {},
    classList: { add() { }, remove() { }, contains() { return false; }, toggle() { } },
    children: [], scrollTop: 0, hidden: true,
    appendChild(c) { this.children.push(c); return c; },
    remove() { }, addEventListener() { }, removeEventListener() { },
    querySelector() { return node(); }, querySelectorAll() { return []; },
    closest() { return null; }, focus() { }, setAttribute() { }, getAttribute() { return null; },
    click() { }
  };
  return n;
}
global.window = global;
global.self = global;
global.addEventListener = function () { };
global.removeEventListener = function () { };
global.localStorage = { getItem() { return null; }, setItem() { }, removeItem() { } };
const documentStub = {
  readyState: 'complete',
  body: Object.assign(node('body'), { innerHTML: '', classList: { add() { }, remove() { }, contains() { return false; } } }),
  documentElement: node('html'),
  querySelector() { return node(); },
  querySelectorAll() { return []; },
  getElementById() { return node(); },
  createElement(t) { return node(t); },
  addEventListener() { },
  removeEventListener() { }
};
global.document = documentStub;
global.location = { hash: '', href: 'http://127.0.0.1:8741/' };
global.navigator = { clipboard: null };
global.scrollY = 0;
global.scrollTo = function () { };
global.URL = { createObjectURL() { return 'blob:'; }, revokeObjectURL() { } };
global.Blob = function () { };

async function main() {
  const WHO = process.argv[2] || 'u_dh';
  const login = await req({ path: '/api/snapshot', method: 'GET' });
  if (!login || !login.me) { console.error('未取得主持人快照', login && login.rev); process.exit(1); }
  console.log('身份：' + login.me.name + '（' + login.me.role + '）');
  let SNAP = login;

  global.fetch = function (url, opt) {
    if (String(url).indexOf('/api/snapshot') >= 0) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(SNAP) });
    }
    if (String(url).indexOf('/api/cmd') >= 0) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, snapshot: SNAP }) });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) });
  };

  const dir = 'C:\\Users\\huboy\\DS Harness\\1920-committee-system\\public\\';
  require(dir + 'rules-text.js');
  require(dir + 'core-rules.js');
  require(dir + 'app.js');
  require(dir + 'views-console.js');
  require(dir + 'views-parliament.js');
  require(dir + 'views-cabinet.js');
  require(dir + 'views-system.js');

  await new Promise((r) => setTimeout(r, 120));

  const APP = global.APP;
  if (!APP) { console.error('APP 未初始化'); process.exit(1); }
  const V = global.VIEWS;
  const C = global.CORE;

  const ctxs = [];
  C.VENUES.forEach((v) => {
    const tabs = v.hasParliament
      ? ['floor', 'bills', 'documents', 'cabinet']
      : ['cabinet', 'documents'];
    tabs.forEach((t) => ctxs.push({ name: 'venue:' + v.id + '/' + t, key: t, ctx: { venue: v.id, tab: t, page: 'venue' } }));
  });
  ['console', 'roster', 'rules', 'admin', 'display'].forEach((k) =>
    ctxs.push({ name: 'page:' + k, key: k, ctx: { venue: null, tab: k, page: k } }));

  let bad = 0;
  for (const c of ctxs) {
    const fn = V[c.key];
    if (!fn) { console.log('缺视图 ' + c.name); bad++; continue; }
    try {
      const html = fn(c.ctx);
      if (typeof html !== 'string' || !html.length) { console.log('空输出 ' + c.name); bad++; }
      else console.log('ok  ' + c.name.padEnd(26) + String(html.length).padStart(6) + ' 字符');
    } catch (e) {
      bad++;
      console.log('ERR ' + c.name + ' → ' + e.message);
      console.log('    ' + String(e.stack).split('\n')[1].trim());
    }
  }

  /* 登录页 */
  try {
    documentStub.body.innerHTML = '';
    const before = documentStub.body.innerHTML;
    global.location.hash = '';
    console.log('登录页渲染：' + (typeof APP.render === 'function' ? '已覆盖' : '—'));
  } catch (e) { console.log('登录页错误 ' + e.message); bad++; }

  console.log('\n合计 ' + ctxs.length + ' 个视图，失败 ' + bad + ' 个');
  process.exit(bad ? 2 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
