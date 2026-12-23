/* 第三轮覆盖：会议文件流程、小数票权门槛、搜索边界、并发一致性 */
const http = require('http');
function req(m, p, b) {
  return new Promise((res, rej) => {
    const d = b ? JSON.stringify(b) : null;
    const r = http.request({ host: '127.0.0.1', port: 8741, path: p, method: m,
      headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} },
      (x) => { let s = ''; x.on('data', (c) => (s += c)); x.on('end', () => { try { res(JSON.parse(s)); } catch (e) { res(s); } }); });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
const cmd = (c, a) => req('POST', '/api/cmd', { cmd: c, args: a || {} });
const snap = () => req('GET', '/api/snapshot');
const R = [];
const ok = (n, c, d) => R.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' [' + d + ']' : ''));

(async () => {
  await cmd('parl.open', { venue: 'uk' });
  await cmd('roster.presentAll', { venue: 'uk', present: true, voting: true });

  /* A. 会议文件流程 */
  let r = await cmd('doc.submit', { venue: 'uk', kind: 'resolution', title: '测试决议文件', body: '正文' });
  ok('新建会议文件', r.ok === true, r.error || '');
  const did = r.result && (r.result.docId || r.result.id);
  r = await cmd('doc.review', { venue: 'uk', id: did, decision: 'forward' });
  ok('核准文件', r.ok === true, r.error || '');
  r = await cmd('doc.distribute', { venue: 'uk', id: did });
  ok('分发文件', r.ok === true, r.error || '');
  const r2 = await cmd('doc.submit', { venue: 'uk', kind: 'note', title: '未分发文件', body: 'x' });
  const did2 = r2.result && (r2.result.docId || r2.result.id);
  const arcEarly = await cmd('doc.archive', { venue: 'uk', id: did2 });
  ok('未分发不得直接归档', arcEarly.ok === false, arcEarly.error || '');
  r = await cmd('doc.archive', { venue: 'uk', id: did });
  ok('归档文件', r.ok === true, r.error || '');
  const s1 = await snap();
  const doc = (s1.docs || []).find((x) => x.id === did);
  ok('文件状态为已归档', !!doc && doc.status === 'archived', doc ? doc.status : '不存在');
  r = await cmd('doc.distribute', { venue: 'uk', id: 'nonexistent' });
  ok('对不存在文件分发应报错', r.ok === false, r.error || '');

  /* B. 小数票权门槛 */
  r = await cmd('parl.weights', { venue: 'uk', total: 635.5, chair: { for: 0, against: 0, abstain: 0 } });
  ok('设置小数总票仓', r.ok === true, r.error || '');
  r = await cmd('motion.propose', { venue: 'uk', type: 'confidence', title: '小数门槛', detail: { motionKind: 'no_confidence' } });
  const mid = r.result.motionId;
  await cmd('motion.accept', { venue: 'uk', id: mid, force: true });
  r = await cmd('motion.openvote', { venue: 'uk', id: mid, method: 'voice' });
  const vid = r.result.voteId;
  await cmd('vote.manual', { venue: 'uk', voteId: vid, for: 5, against: 0, abstain: 0, wfor: 100, wagainst: 0, wabstain: 0 });
  r = await cmd('vote.close', { venue: 'uk', voteId: vid });
  const v = r.snapshot.parliaments.uk.votes.find((x) => x.id === vid);
  const th = v.result.threshold;
  ok('小数票仓下门槛为整数', typeof th === 'number' && th === Math.floor(th), 'threshold=' + th + ' total=' + v.tally.totalWeight);
  ok('门槛算对', th === Math.floor(635.5 / 2) + 1, '期望 ' + (Math.floor(635.5 / 2) + 1) + ' 实得 ' + th);

  /* C. 搜索边界（用 DOM 垫片渲染规则页） */
  const path = require('path');
  const node = (t) => ({ tagName: t || 'div', innerHTML: '', textContent: '', value: '', dataset: {}, style: {}, children: [], scrollTop: 0, hidden: true, classList: { add() { }, remove() { }, contains() { return false; }, toggle() { } }, appendChild(c) { return c; }, remove() { }, addEventListener() { }, querySelector() { return node(); }, querySelectorAll() { return []; }, closest() { return null; }, focus() { }, setAttribute() { } });
  global.window = global; global.self = global; global.addEventListener = () => { };
  const app = node(); app.id = 'app'; const page = node(); page.id = 'page';
  global.document = { readyState: 'complete', body: node(), documentElement: { setAttribute() { } }, querySelector(s) { if (s === '#app') return app; if (s === '#page') return page; if (s === '.main') return null; return node(); }, querySelectorAll() { return []; }, getElementById() { return node(); }, createElement(t) { return node(t); }, addEventListener() { }, removeEventListener() { } };
  global.localStorage = { getItem() { return null; }, setItem() { } };
  global.location = { hash: '#/rules', href: 'x' }; global.navigator = {}; global.scrollY = 0; global.scrollTo = () => { };
  global.URL = { createObjectURL() { return 'x'; }, revokeObjectURL() { } }; global.Blob = function () { }; global.setInterval = () => 0;
  const S2 = await snap();
  global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(S2) });
  const base = path.join(__dirname, '..', 'public');
  ['seed-real.js', 'rules-text.js', 'core-rules.js', 'app.js', 'views-console.js', 'views-parliament.js', 'views-cabinet.js', 'views-system.js', 'views-panels.js'].forEach((f) => require(path.join(base, f)));
  await new Promise((res) => setTimeout(res, 250));
  const cases = [
    ['空关键词', { q: '' }],
    ['特殊字符', { q: '%_[]()' }],
    ['超长词', { q: '动'.repeat(200) }],
    ['英文', { q: 'MOTION' }]
  ];
  for (const [name, ctx] of cases) {
    let out;
    try { out = global.VIEWS.rules(ctx); } catch (e) { out = 'ERR ' + e.message; }
    ok('规则页搜索：' + name, typeof out === 'string' && out.indexOf('ERR') !== 0,
      typeof out === 'string' ? '长度 ' + out.length : '非字符串');
  }

  /* D. 并发一致性：10 次快照与 5 条命令交错 */
  const revs = [];
  await Promise.all([
    ...Array.from({ length: 10 }, () => snap().then((s) => revs.push(s.rev))),
    ...Array.from({ length: 5 }, (_, i) => cmd('parl.step', { venue: 'uk', step: ['rollcall', 'agenda', 'question', 'business', 'vote'][i] }))
  ]);
  const s3 = await snap();
  ok('并发后服务仍可用', !!s3.parliaments.uk, 'rev=' + s3.rev);
  ok('rev 单调不回退', s3.rev >= Math.max.apply(null, revs), 'max=' + Math.max.apply(null, revs) + ' now=' + s3.rev);

  console.log(R.join('\n'));
  const fail = R.filter((x) => x.indexOf('FAIL') === 0).length;
  console.log('---\n合计 ' + R.length + ' 项，失败 ' + fail);
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
