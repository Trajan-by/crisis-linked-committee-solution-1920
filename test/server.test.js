/* 服务端端到端测试：核心议事流程、文件机制、持久化、边界与安全头 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const H = require('./helpers.js');

test('服务端 API 端到端', async (t) => {
  let s = await H.startServer();
  t.after(async () => { await H.stopServer(s); H.cleanup(s); });

  let snap;

  await t.test('健康检查与初始快照', async () => {
    const h = await H.getJson(s, '/api/health');
    assert.equal(h.httpStatus, 200);
    assert.equal(h.body.ok, true);
    assert.equal(typeof h.body.rev, 'number');

    snap = await H.getSnapshot(s);
    assert.equal(snap.committee.name, '1920年希土战争历史联动委员会');
    assert.deepEqual(Object.keys(snap.parliaments).sort(), ['fr', 'uk']);
    assert.equal(snap.parliaments.uk.status, 'closed');
    assert.ok(snap.parliaments.uk.members.length > 0);
    assert.ok(snap.parliaments.uk.totalWeight > 0);
    assert.ok(Array.isArray(snap.docs));
  });

  await t.test('宣布开会、点名与流程推进', async () => {
    let r = await H.postCmd(s, 'parl.open', { venue: 'uk' });
    assert.equal(r.ok, true);
    assert.equal(r.snapshot.parliaments.uk.status, 'in_session');

    r = await H.postCmd(s, 'roster.presentAll', { venue: 'uk', present: true, voting: true });
    assert.equal(r.ok, true);
    const uk = r.snapshot.parliaments.uk;
    assert.equal(uk.members.filter((m) => m.present).length, uk.members.length);
    assert.ok(uk.members.every((m) => uk.mustVote.includes(m.userId)),
      '「出席并投票」应把所有出席议员加入必须投票名单');

    r = await H.postCmd(s, 'parl.step', { venue: 'uk', step: 'agenda' });
    assert.equal(r.ok, true);
    assert.equal(r.snapshot.parliaments.uk.step, 'agenda');
  });

  await t.test('动议 → 表决 → 辩论，且通过后不立刻计时', async () => {
    let r = await H.postCmd(s, 'motion.propose', {
      venue: 'uk', type: 'moderated_debate', title: '近东政策',
      detail: { topic: '政府对希土冲突的立场', totalMin: 10, perMin: 2 }
    });
    assert.equal(r.ok, true);
    const mid = r.result.motionId;

    r = await H.postCmd(s, 'motion.accept', { venue: 'uk', id: mid, force: true });
    assert.equal(r.ok, true);

    r = await H.postCmd(s, 'motion.openvote', { venue: 'uk', id: mid, method: 'voice' });
    assert.equal(r.ok, true);
    const vid = r.result.voteId;

    r = await H.postCmd(s, 'vote.manual', {
      venue: 'uk', voteId: vid, 'for': 7, against: 0, abstain: 0,
      wfor: 587, wagainst: 0, wabstain: 0
    });
    assert.equal(r.ok, true);

    r = await H.postCmd(s, 'vote.close', { venue: 'uk', voteId: vid });
    assert.equal(r.ok, true);
    assert.ok(r.snapshot.parliaments.uk.debate, '动议通过后应建立辩论');
    assert.equal(r.snapshot.parliaments.uk.timer, null, '未排发言顺序前不应计时');
  });

  await t.test('发言名单：点名第一位才起表，单人计时 120 秒', async () => {
    let r = await H.postCmd(s, 'parl.speakers.addAll', { venue: 'uk' });
    assert.equal(r.ok, true);
    const speakers = r.snapshot.parliaments.uk.speakers || [];
    assert.ok(speakers.length > 0);
    assert.equal(r.snapshot.parliaments.uk.timer, null);

    r = await H.postCmd(s, 'parl.speakers.pick', { venue: 'uk', id: speakers[0].id, perMin: 2 });
    assert.equal(r.ok, true);
    const st = r.snapshot.parliaments.uk.speakerTimer;
    assert.ok(st);
    assert.equal(st.perSec, 120);
    assert.ok(r.snapshot.parliaments.uk.timer);
  });

  await t.test('议案与修正案：待定修正案时禁止终表', async () => {
    let r = await H.postCmd(s, 'bill.submit', {
      venue: 'uk', title: '近东拨款追加案', kind: 'government',
      preamble: '为应对小亚细亚局势，议会兹议决如下。',
      clauses: ['第一条　追加近东驻军拨款三百万镑。', '第二条　授权陆军部征用商船。']
    });
    assert.equal(r.ok, true);
    const bid = r.result.billId;
    assert.ok(bid);

    r = await H.postCmd(s, 'bill.distribute', { venue: 'uk', id: bid });
    assert.equal(r.ok, true);
    r = await H.postCmd(s, 'bill.stage', { venue: 'uk', id: bid, stage: 'consultation' });
    assert.equal(r.ok, true);

    r = await H.postCmd(s, 'bill.amend', { venue: 'uk', id: bid, target: '第 1 条', text: '改为五百万镑。' });
    const am1 = r.result.amendId;
    r = await H.postCmd(s, 'bill.amend', { venue: 'uk', id: bid, target: '第 2 条', text: '并授权征用铁路。' });
    const am2 = r.result.amendId;

    r = await H.postCmd(s, 'bill.amend.consent', { venue: 'uk', id: bid, amendId: am1 });
    assert.equal(r.ok, true);
    r = await H.postCmd(s, 'bill.amend.pending', { venue: 'uk', id: bid, amendId: am2 });
    assert.equal(r.ok, true);

    r = await H.postCmd(s, 'bill.stage', { venue: 'uk', id: bid, stage: 'final' });
    assert.equal(r.ok, false, '存在待定修正案时禁止进入终表（第 48/54 条）');

    r = await H.postCmd(s, 'bill.amend.vote', { venue: 'uk', id: bid, amendId: am2 });
    assert.equal(r.ok, true);
    const open = (await H.getSnapshot(s)).parliaments.uk.votes.filter((v) => v.status === 'open').pop();
    assert.ok(open);
    r = await H.postCmd(s, 'vote.manual', {
      venue: 'uk', voteId: open.id, 'for': 7, against: 0, abstain: 0,
      wfor: 587, wagainst: 0, wabstain: 0
    });
    assert.equal(r.ok, true);
    r = await H.postCmd(s, 'vote.close', { venue: 'uk', voteId: open.id });
    assert.equal(r.ok, true);
    const bill = r.snapshot.parliaments.uk.bills.find((b) => b.id === bid);
    assert.equal((bill.pending || []).length, 0);

    r = await H.postCmd(s, 'bill.stage', { venue: 'uk', id: bid, stage: 'final' });
    assert.equal(r.ok, true);
  });

  await t.test('会议文件：提交 → 核准 → 分发 → 归档，未分发不得归档', async () => {
    let r = await H.postCmd(s, 'doc.submit', {
      kind: 'statement', venue: 'uk', title: '政府声明（测试）', body: '测试正文。'
    });
    assert.equal(r.ok, true);
    const id = r.result.docId;

    r = await H.postCmd(s, 'doc.archive', { venue: 'uk', id });
    assert.equal(r.ok, false, '未核准/未分发的文件不得归档（第 130 条）');

    r = await H.postCmd(s, 'doc.review', { id, decision: 'forward' });
    assert.equal(r.ok, true);
    r = await H.postCmd(s, 'doc.distribute', { id });
    assert.equal(r.ok, true);
    r = await H.postCmd(s, 'doc.archive', { id });
    assert.equal(r.ok, true);
    const d = r.snapshot.docs.find((x) => x.id === id);
    assert.equal(d.status, 'archived');

    r = await H.postCmd(s, 'doc.archive', { id });
    assert.equal(r.ok, true);
    assert.equal(r.result.duplicate, true, '重复归档应幂等');
  });

  await t.test('内阁会议：决议须阁员同意 + 阁首批准', async () => {
    let r = await H.postCmd(s, 'cab.open', { venue: 'gr', agenda: ['战局评估', '补给安排'] });
    assert.equal(r.ok, true);
    assert.equal(r.snapshot.cabinets.gr.status, 'meeting');

    r = await H.postCmd(s, 'cab.item.add', { venue: 'gr', title: '收缩防线', kind: 'cross', background: '补给线过长' });
    assert.equal(r.ok, true);

    r = await H.postCmd(s, 'cab.res', { venue: 'gr', title: '第 1 号决议', text: '自士麦那撤出两个师。' });
    assert.equal(r.ok, true);
    const rid = r.snapshot.cabinets.gr.meeting.resolutions[0].id;

    r = await H.postCmd(s, 'cab.res.approve', { venue: 'gr', id: rid });
    assert.equal(r.ok, true);
    r = await H.postCmd(s, 'cab.res.head', { venue: 'gr', id: rid, approve: true });
    assert.equal(r.ok, true);
    const res = (await H.getSnapshot(s)).cabinets.gr.meeting.resolutions[0];
    assert.equal(res.status, 'agreed');
    assert.equal(res.headApproved, true);
  });

  await t.test('撤销：出错不污染状态，撤销可回退上一步', async () => {
    const before = await H.getSnapshot(s);
    const r1 = await H.postCmd(s, 'motion.propose', { venue: 'uk', type: 'not_a_real_motion', title: '无效动议' });
    assert.equal(r1.ok, false);
    const mid = await H.getSnapshot(s);
    assert.equal(mid.rev, before.rev, '失败的命令不应改变 rev');

    const r2 = await H.postCmd(s, 'parl.step', { venue: 'uk', step: 'business' });
    assert.equal(r2.ok, true);
    const r3 = await H.postCmd(s, 'sys.undo', {});
    assert.equal(r3.ok, true);
    assert.equal(r3.snapshot.parliaments.uk.step, before.parliaments.uk.step);
  });

  await t.test('错误处理、安全头与路径穿越', async () => {
    let r = await H.postCmd(s, 'no.such.command', {});
    assert.equal(r.httpStatus, 400);
    assert.equal(r.ok, false);

    const bad = await fetch(s.base + '/api/cmd', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json'
    });
    assert.equal(bad.status, 400);

    const notFound = await fetch(s.base + '/api/nope');
    assert.equal(notFound.status, 404);

    const page = await fetch(s.base + '/');
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok(page.headers.get('content-security-policy'));
    assert.ok(page.headers.get('referrer-policy'));

    const json = await fetch(s.base + '/api/snapshot');
    assert.equal(json.headers.get('x-content-type-options'), 'nosniff');

    const traversal = await fetch(s.base + '/..%2f..%2fpackage.json');
    assert.ok([403, 404].includes(traversal.status), '路径穿越应被拦截，实际 ' + traversal.status);

    const huge = await fetch(s.base + '/api/cmd', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: '{"cmd":"x","args":{"pad":"' + 'a'.repeat(4 * 1024 * 1024 + 16) + '"}}'
    });
    assert.equal(huge.status, 413);
  });

  await t.test('并发读取快照一致', async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => H.getSnapshot(s)));
    assert.ok(results.every((x) => x && x.rev > 0 && x.parliaments && x.cabinets));
    const revs = results.map((x) => x.rev);
    assert.ok(revs.every((v) => v === revs[0]), '并发空闲读取 rev 应一致');
  });
});

test('状态持久化：重启后恢复会议状态', async (t) => {
  const dataDir = H.makeDataDir();
  let s = await H.startServer({ dataDir });
  t.after(async () => {
    await H.stopServer(s);
    try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { /* ignore */ }
  });

  let r = await H.postCmd(s, 'parl.open', { venue: 'uk' });
  assert.equal(r.ok, true);
  r = await H.postCmd(s, 'roster.presentAll', { venue: 'uk', present: true, voting: true });
  assert.equal(r.ok, true);
  const rev = r.snapshot.rev;
  const presentBefore = r.snapshot.parliaments.uk.members.filter((m) => m.present).length;

  await H.waitForState(s, rev);
  await H.stopServer(s);

  s = await H.startServer({ dataDir });
  const snap = await H.getSnapshot(s);
  assert.equal(snap.parliaments.uk.status, 'in_session');
  assert.equal(snap.parliaments.uk.members.filter((m) => m.present).length, presentBefore);
  assert.ok(snap.rev >= rev);

  const statePath = path.join(dataDir, 'state.json');
  assert.ok(fs.existsSync(statePath));
});
