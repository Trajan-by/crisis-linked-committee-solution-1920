/* 生命周期与数据隔离：临时数据目录、清空即重置、退出清理 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const H = require('./helpers.js');

test('数据隔离与清空即重置', async (t) => {
  const dataDir = H.makeDataDir();
  t.after(async () => {
    try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { /* ignore */ }
  });
  assert.deepEqual(fs.readdirSync(dataDir), [], '新数据目录应为空');

  let s = await H.startServer({ dataDir });
  t.after(async () => { await H.stopServer(s); });

  // 启动日志应指向传入的数据目录，而不是仓库下的 data/
  assert.ok(s.output().includes(dataDir), '服务应使用 DATA_DIR 指定的目录');

  await H.postCmd(s, 'parl.open', { venue: 'uk' });
  const r = await H.postCmd(s, 'roster.presentAll', { venue: 'uk', present: true, voting: true });
  assert.equal(r.ok, true);
  await H.waitForState(s, r.snapshot.rev);
  assert.ok(fs.existsSync(path.join(dataDir, 'state.json')));

  await H.stopServer(s);

  // 删除数据文件 = 恢复出厂设置
  fs.rmSync(path.join(dataDir, 'state.json'), { force: true });
  s = await H.startServer({ dataDir });
  const snap = await H.getSnapshot(s);
  assert.equal(snap.parliaments.uk.status, 'closed');
  assert.equal(snap.rev < 50, true, '重置后 rev 应重新计数');
});

test('卸载清理：删除数据目录后不留残留', async (t) => {
  const dataDir = H.makeDataDir();
  let s = await H.startServer({ dataDir });
  t.after(async () => { await H.stopServer(s); });

  await H.postCmd(s, 'parl.open', { venue: 'uk' });
  await H.waitForState(s, 1);
  await H.stopServer(s);

  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  assert.equal(fs.existsSync(dataDir), false, '数据目录应可被完整删除');
});
