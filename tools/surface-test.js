/* 覆盖尚未测过的界面与流程：唱名表决、让渡、时间轴、多会场隔离、投影/规则页渲染、名册导入 */
const http = require('http');
const path = require('path');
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
  let s = await snap();
  const mem = s.parliaments.uk.members;

  /* A. 唱名表决：逐人投票，pass 计弃权 */
  let r = await cmd('motion.propose', { venue: 'uk', type: 'confidence', title: '唱名测试', detail: { motionKind: 'no_confidence' } });
  const mid = r.result.motionId;
  await cmd('motion.accept', { venue: 'uk', id: mid, force: true });
  r = await cmd('motion.openvote', { venue: 'uk', id: mid, method: 'rollcall' });
  const vid = r.result.voteId;
  let castOk = 0;
  for (let i = 0; i < mem.length; i++) {
    const choice = i === 0 ? 'pass' : (i % 2 === 0 ? 'for' : 'against');
    const x = await cmd('vote.cast', { venue: 'uk', voteId: vid, choice, asUserId: mem[i].userId });
    if (x.ok) castOk++;
  }
  ok('唱名逐人投票全部成功', castOk === mem.length, castOk + '/' + mem.length);
  r = await cmd('vote.close', { venue: 'uk', voteId: vid });
  const v = r.snapshot.parliaments.uk.votes.find((x) => x.id === vid);
  ok('pass 计入弃权', (v.tally.head.abstain || 0) >= 1, 'abstain=' + v.tally.head.abstain);
  ok('唱名合计等于出席人数',
    (v.tally.head.for + v.tally.head.against + v.tally.head.abstain) === mem.length,
    JSON.stringify(v.tally.head));

  /* B. 让渡 */
  r = await cmd('parl.debate.start', { venue: 'uk', form: 'moderated', topic: '让渡测试', totalMin: 5, perMin: 1 });
  r = await cmd('parl.speakers.addAll', { venue: 'uk' });
  const sp = r.snapshot.parliaments.uk.speakers.filter((x) => !x.done);
  if (sp.length >= 2) {
    await cmd('parl.speakers.pick', { venue: 'uk', id: sp[0].id, perMin: 1 });
    const y = await cmd('parl.speakers.next', { venue: 'uk', perMin: 1, yieldTo: 'delegate', yieldName: sp[1].name });
    ok('点名并发言可指定让渡对象', y.ok === true, y.error || '');
    const st2 = y.snapshot.parliaments.uk.speakerTimer;
    ok('让渡对象已记录', st2 && st2.yieldTo === 'delegate', st2 ? st2.yieldTo + '/' + (st2.yieldName || '') : 'null');
  } else {
    ok('让渡（样本不足跳过）', true);
  }

  /* C. 时间轴 */
  s = await snap();
  const d0 = s.clock.date, round0 = s.clock.round;
  r = await cmd('clock.round', { venue: 'uk' });
  s = await snap();
  ok('推进回合', s.clock.round === round0 + 1, round0 + '→' + s.clock.round);
  r = await cmd('clock.jump', { venue: 'uk', toDate: '1920-08-13', note: '测试跳跃' });
  s = await snap();
  ok('时间跳跃生效', s.clock.date !== d0 || !!s.clock.jump, 'date=' + s.clock.date + ' jump=' + JSON.stringify(s.clock.jump));
  const bad = await cmd('clock.jump', { venue: 'uk', toDate: 'bad-date' });
  ok('非法跳跃被拒', bad.ok === false, bad.error || '');

  /* D. 多会场隔离：英法并行计时 */
  await cmd('parl.open', { venue: 'fr' });
  await cmd('parl.timer', { venue: 'uk', seconds: 60 });
  await cmd('parl.timer', { venue: 'fr', seconds: 30 });
  s = await snap();
  const tuk = s.parliaments.uk.timer, tfr = s.parliaments.fr.timer;
  ok('两会场计时互不干扰', tuk && tfr && tuk.seconds === 60 && tfr.seconds === 30,
    'uk=' + (tuk && tuk.seconds) + ' fr=' + (tfr && tfr.seconds));
  await cmd('parl.timer', { venue: 'uk', action: 'clear' });
  s = await snap();
  ok('清一侧计时不影响另一侧', !s.parliaments.uk.timer && !!s.parliaments.fr.timer);

  /* E. 界面渲染（DOM 垫片） */
  const shim = (fn) => {
    const node = (t) => ({ tagName: t || 'div', innerHTML: '', textContent: '', value: '', dataset: {}, style: {}, children: [], scrollTop: 0, hidden: true, classList: { add() { }, remove() { }, contains() { return false; }, toggle() { } }, appendChild(c) { return c; }, remove() { }, addEventListener() { }, querySelector() { return node(); }, querySelectorAll() { return []; }, closest() { return null; }, focus() { }, setAttribute() { } });
    global.window = global; global.self = global; global.addEventListener = () => { };
    const app = node(); app.id = 'app'; const page = node(); page.id = 'page';
    global.document = { readyState: 'complete', body: node(), documentElement: { setAttribute() { } }, querySelector(s) { if (s === '#app') return app; if (s === '#page') return page; if (s === '.main') return null; return node(); }, querySelectorAll() { return []; }, getElementById() { return node(); }, createElement(t) { return node(t); }, addEventListener() { }, removeEventListener() { } };
    global.localStorage = { getItem() { return null; }, setItem() { } };
    global.location = { hash: '#/display', href: 'x' }; global.navigator = {}; global.scrollY = 0; global.scrollTo = () => { };
    global.URL = { createObjectURL() { return 'x'; }, revokeObjectURL() { } }; global.Blob = function () { }; global.setInterval = () => 0;
    const base = path.join(__dirname, '..', 'public');
    return snap().then((S2) => {
      global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(S2) });
      ['seed-real.js', 'rules-text.js', 'core-rules.js', 'app.js', 'views-console.js', 'views-parliament.js', 'views-cabinet.js', 'views-system.js', 'views-panels.js'].forEach((f) => require(path.join(base, f)));
      return new Promise((res) => setTimeout(() => res(fn()), 250));
    });
  };
  const displayHtml = await shim(() => { try { return global.VIEWS.display({}); } catch (e) { return 'ERR ' + e.message; } });
  ok('投影页渲染', typeof displayHtml === 'string' && displayHtml.length > 50 && displayHtml.indexOf('ERR') !== 0,
    typeof displayHtml === 'string' ? '长度 ' + displayHtml.length : '非字符串');
  const rulesHtml = await shim(() => { try { return global.VIEWS.rules({ q: '动议' }); } catch (e) { return 'ERR ' + e.message; } });
  ok('规则页搜索渲染', typeof rulesHtml === 'string' && rulesHtml.indexOf('ERR') !== 0,
    typeof rulesHtml === 'string' ? '长度 ' + rulesHtml.length : '非字符串');

  /* F. 名册粘贴导入边界 */
  const imp = await cmd('roster.import', { venue: 'uk', text: '\n\n  测试甲\t议员\t工党\n测试乙\t议员\n\n测试甲\t议员\t工党\n' });
  ok('粘贴导入空行/重复不崩', imp.ok === true, imp.error || '');

  console.log(R.join('\n'));
  const fail = R.filter((x) => x.indexOf('FAIL') === 0).length;
  console.log('---\n合计 ' + R.length + ' 项，失败 ' + fail);
})().catch((e) => { console.error('异常：', e.message); process.exit(1); });
