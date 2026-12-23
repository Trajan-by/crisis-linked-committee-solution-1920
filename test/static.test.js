/* 静态资源、离线可用性与窄屏/侧栏模式检查 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const H = require('./helpers.js');

test('静态页面与资源', async (t) => {
  const s = await H.startServer();
  t.after(async () => { await H.stopServer(s); H.cleanup(s); });

  const res = await fetch(s.base + '/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/html/);
  const html = await res.text();

  assert.match(html, /<meta[^>]+name="viewport"[^>]+width=device-width/);
  assert.match(html, /<title>[^<]*主持台[^<]*<\/title>/);
  assert.match(html, /lang="zh-CN"/);

  // 离线可用：不引用任何外部 http(s) 资源
  const external = [...html.matchAll(/(?:src|href)="(https?:)?\/\/[^"]+"/g)].map((m) => m[0]);
  assert.deepEqual(external, [], '页面不应引用外部网络资源');

  // 本地引用全部可以取到
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => u.startsWith('/'));
  assert.ok(refs.length >= 8);
  for (const u of refs) {
    const r = await fetch(s.base + u);
    assert.equal(r.status, 200, '资源不可用：' + u);
  }
});

test('关键 CSS：防遮挡修复与窄屏/侧栏折叠规则存在', async (t) => {
  const s = await H.startServer();
  t.after(async () => { await H.stopServer(s); H.cleanup(s); });

  const css = (await (await fetch(s.base + '/style.css')).text())
    + '\n' + (await (await fetch(s.base + '/ui-polish.css')).text());
  const app = await (await fetch(s.base + '/app.js')).text();

  // 曾导致所有按钮不可点的回归：hidden 必须真正隐藏
  assert.match(css, /\[hidden\][^}]*display:\s*none\s*!important/);
  assert.match(css, /\.modal-root\[hidden\][^}]*pointer-events:\s*none/);

  // 窄屏与窄条模式的媒体查询
  const media = css.match(/@media\s*\([^)]*max-width[^)]*\)/g) || [];
  assert.ok(media.length >= 2, '应至少有两处窄屏媒体查询');

  // 侧栏折叠：样式 + 交互入口都在
  assert.match(css, /\.rail\.collapsed/);
  assert.match(app, /data-act="rail"/);
  assert.match(app, /rail/);
  assert.match(app, /collapsed/);
});
