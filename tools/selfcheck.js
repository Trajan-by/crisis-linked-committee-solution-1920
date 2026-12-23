/* 综合自检：视图渲染 + 主持台控件 + 真实点击链路 */
const http = require('http');

function req(o, bd) {
  return new Promise((res, rej) => {
    const r = http.request(Object.assign({ host: '127.0.0.1', port: 8741 }, o), (x) => {
      let s = '';
      x.on('data', (c) => (s += c));
      x.on('end', () => { try { res(JSON.parse(s)); } catch (e) { res(s); } });
    });
    r.on('error', rej);
    if (bd) r.write(bd);
    r.end();
  });
}
const getSnap = () => req({ path: '/api/snapshot', method: 'GET' });
const postCmd = (cmd, args) => {
  const b = JSON.stringify({ cmd, args });
  return req({ path: '/api/cmd', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }, b);
};

/* ---- 最小 DOM ---- */
function node(tag) {
  return {
    tagName: tag || 'div', innerHTML: '', textContent: '', value: '', dataset: {}, style: {},
    children: [], scrollTop: 0, hidden: true,
    classList: { add() { }, remove() { }, contains() { return false; }, toggle() { } },
    appendChild(c) { return c; }, remove() { }, addEventListener() { },
    querySelector() { return node(); }, querySelectorAll() { return []; },
    closest() { return null; }, focus() { }, setAttribute() { }
  };
}
const listeners = {};
const appNode = node('div'); appNode.id = 'app';
const pageNode = node('div'); pageNode.id = 'page';
const modalNode = node('div'); modalNode.id = 'modal-root';
const toastNode = node('div'); toastNode.id = 'toast-root';

global.window = global; global.self = global;
global.addEventListener = function () { };
global.document = {
  readyState: 'complete',
  body: node('body'),
  querySelector(sel) {
    if (sel === '#app') return appNode;
    if (sel === '#page') return pageNode;
    if (sel === '#modal-root') return modalNode;
    if (sel === '#toast-root') return toastNode;
    if (sel === '.main') return null;
    return node();
  },
  querySelectorAll() { return []; },
  getElementById() { return node(); },
  createElement(t) { return node(t); },
  addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
  removeEventListener() { }
};
global.location = { hash: '#/console', href: 'x' };
global.navigator = {}; global.scrollY = 0; global.scrollTo = function () { };
global.URL = { createObjectURL() { return 'blob:'; }, revokeObjectURL() { } };
global.Blob = function () { };
global.setInterval = function () { return 0; };

function decode(s) {
  return String(s || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
/* 按属性子串挑按钮，避免正则转义 */
function pick(html, needle) {
  const re = /<button\b[^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].indexOf(needle) < 0) continue;
    const attrs = {};
    const ar = /([a-zA-Z-]+)="([^"]*)"/g;
    let a;
    while ((a = ar.exec(m[0]))) attrs[a[1]] = decode(a[2]);
    const ds = {};
    Object.keys(attrs).forEach((k) => {
      if (k.indexOf('data-') === 0) ds[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = attrs[k];
    });
    return { dataset: ds, tag: m[0] };
  }
  return null;
}
function click(t) {
  (listeners.click || []).forEach((f) => f({
    target: { closest: (s) => (s === '[data-act]' ? t : null) }, preventDefault() { }
  }));
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const SNAP = await getSnap();
  global.fetch = (u, o) => {
    const p = String(u);
    if (p.indexOf('/api/cmd') >= 0) {
      const b = JSON.parse(o.body);
      return postCmd(b.cmd, b.args).then((r) => ({ ok: true, json: () => Promise.resolve(r) }));
    }
    return getSnap().then((s) => ({ ok: true, json: () => Promise.resolve(s) }));
  };

  const d = 'C:\\Users\\huboy\\DS Harness\\1920-committee-system\\public\\';
  ['rules-text.js', 'core-rules.js', 'app.js', 'views-console.js', 'views-parliament.js', 'views-cabinet.js', 'views-system.js', 'views-panels.js']
    .forEach((f) => require(d + f));
  await wait(300);

  const html = () => (appNode.innerHTML || '') + (pageNode.innerHTML || '');
  let bad = 0;
  const ok = (cond, label, extra) => {
    if (!cond) bad++;
    console.log((cond ? 'ok   ' : 'FAIL ') + label + (extra ? '  ' + extra : ''));
  };

  const h = html();
  ok(h.length > 2000, '首页渲染', h.length + ' 字节');
  ok(h.indexOf('venue-switch') >= 0, '顶栏会场切换');
  ok(h.indexOf('stepbar') >= 0, '流程步骤条');
  ok(h.indexOf('class="toolbar"') >= 0, '状态工具条');
  ok(h.indexOf('todo-c') >= 0, '待办四宫格');
  ok(h.indexOf('quickbar') >= 0, '快捷操作条');
  ok(h.indexOf('agenda') >= 0, '议程');
  ok(h.indexOf('parl.step') >= 0, '流程推进');
  ok(h.indexOf('roster.presentAll') >= 0, '一键点名');
  ok(h.indexOf('grid12') >= 0, '栅格布局');
  ok(h.indexOf('登录系统') < 0 && h.indexOf('席位登记') < 0, '无登录/席位登记入口');
  ok(h.indexOf('debate.plan') >= 0 || h.indexOf('parl.debate.start') >= 0, '辩论入口');

  /* 点击：开会 */
  let s = await getSnap();
  if (s.parliaments.uk.status !== 'in_session' && s.parliaments.uk.status !== 'voting') {
    const b = pick(h, 'data-cmd="parl.open"');
    if (b) { click(b); await wait(350); }
  }
  s = await getSnap();
  ok(s.parliaments.uk.status === 'in_session' || s.parliaments.uk.status === 'voting',
    '点击「宣布开会」', '状态=' + s.parliaments.uk.status);

  /* 点击：流程条 */
  const cur = (await getSnap()).parliaments.uk.step;
  const target = cur === 'business' ? 'agenda' : 'business';
  const b2 = pick(html(), 'data-cmd="parl.step"');
  const all = html();
  let chosen = null;
  const re = /<button\b[^>]*>/g;
  let mm;
  while ((mm = re.exec(all))) {
    if (mm[0].indexOf('data-cmd="parl.step"') >= 0 && mm[0].indexOf('&quot;step&quot;:&quot;' + target + '&quot;') >= 0) {
      chosen = pick(mm[0], 'data-cmd="parl.step"');
      break;
    }
  }
  ok(!!chosen, '找到流程按钮 ' + target);
  if (chosen) { click(chosen); await wait(350); }
  s = await getSnap();
  ok(s.parliaments.uk.step === target, '点击流程条', 'step=' + s.parliaments.uk.step);

  /* 发言名单：排顺序与起表入口 */
  const spkHtml = global.VIEWS.pspeakers({});
  ok(spkHtml.indexOf('parl.speakers') >= 0, '发言面板含名单操作');

  /* 点击：表单弹窗 */
  const b4 = pick(html(), 'data-form="motion.new"');
  if (b4) { click(b4); await wait(200); }
  const mh = modalNode.innerHTML || '';
  ok(mh.length > 200, '打开动议表单', mh.length + ' 字节');
  (listeners.click || []).forEach((f) => f({ target: { closest: (s2) => (s2 === '[data-close]' ? {} : null) }, preventDefault() { } }));
  await wait(80);
  ok(modalNode.style.display === 'none', '关闭弹窗', 'display=' + modalNode.style.display);

  console.log('\n' + (bad ? '失败 ' + bad + ' 项' : '全部通过'));
  process.exit(bad ? 2 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
