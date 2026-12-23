/* 单元测试：不依赖服务器，直接测规则引擎的纯函数 */
const path = require('path');
const CORE = require(path.join(__dirname, '..', 'public', 'core-rules.js'));

const R = [];
const ok = (n, c, d) => R.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' [' + d + ']' : ''));
const eq = (n, a, b) => ok(n, a === b, '期望 ' + JSON.stringify(b) + ' 实得 ' + JSON.stringify(a));

/* ---------- 1. 通过条件：多数 / 三分之二 / 一致同意 ---------- */
let r = CORE.evaluateVote({ basis: 'head', rule: 'majority' }, { head: { for: 6, against: 5, abstain: 0 }, weight: { for: 0, against: 0, abstain: 0 }, present: 11, totalWeight: 634 });
eq('多数通过：6 对 5', r.passed, true);
eq('多数门槛：floor(11/2)+1', r.threshold, 6);

r = CORE.evaluateVote({ basis: 'head', rule: 'majority' }, { head: { for: 5, against: 5, abstain: 1 }, present: 11, totalWeight: 634 });
eq('平票不通过', r.passed, false);

r = CORE.evaluateVote({ basis: 'weight', rule: 'majority' }, { head: { for: 1, against: 0, abstain: 0 }, weight: { for: 300, against: 200, abstain: 0 }, present: 11, totalWeight: 634 });
eq('票权未过半不通过（300 < 318）', r.passed, false);
r = CORE.evaluateVote({ basis: 'weight', rule: 'majority' }, { weight: { for: 320, against: 200, abstain: 0 }, head: { for: 1, against: 0, abstain: 0 }, present: 11, totalWeight: 634 });
eq('票权过半通过（320 ≥ 318）', r.passed, true);
eq('票权门槛：floor(634/2)+1', r.threshold, 318);

r = CORE.evaluateVote({ basis: 'weight', rule: 'two_thirds' }, { weight: { for: 400, against: 200, abstain: 0 }, head: { for: 1, against: 1, abstain: 0 }, present: 11, totalWeight: 634 });
eq('三分之二未达（400 < 423）', r.passed, false);
r = CORE.evaluateVote({ basis: 'weight', rule: 'two_thirds' }, { weight: { for: 430, against: 200, abstain: 0 }, head: { for: 1, against: 1, abstain: 0 }, present: 11, totalWeight: 634 });
eq('三分之二达到（430 ≥ 423）', r.passed, true);
r = CORE.evaluateVote({ basis: 'weight', rule: 'two_thirds' }, { weight: { for: 423, against: 211, abstain: 0 }, head: { for: 1, against: 1, abstain: 0 }, present: 11, totalWeight: 634 });
eq('三分之二恰好达门槛（423）', r.passed, true);
eq('三分之二门槛取整', r.threshold, Math.ceil(634 * 2 / 3));

/* ---------- 2. 附议比例（第三十九条 20%） ---------- */
r = CORE.evaluateVote({ basis: 'present', rule: 'pct', pct: 20 }, { present: 11, head: { for: 3, against: 0, abstain: 0 }, weight: { for: 0, against: 0, abstain: 0 }, totalWeight: 634 });
eq('20% 门槛：ceil(11×0.2)=3', r.threshold, 3);
r = CORE.evaluateVote({ basis: 'present', rule: 'pct', pct: 20 }, { present: 11, head: { for: 2, against: 0, abstain: 0 }, weight: { for: 0, against: 0, abstain: 0 }, totalWeight: 634 });
eq('20% 未达不通过', r.passed, false);

/* ---------- 3. 小数票权的取整行为 ---------- */
r = CORE.evaluateVote({ basis: 'weight', rule: 'majority' }, { weight: { for: 318, against: 317, abstain: 0 }, head: { for: 1, against: 1, abstain: 0 }, present: 11, totalWeight: 635.5 });
eq('小数总票仓门槛为整数', r.threshold, Math.floor(635.5 / 2) + 1);
eq('小数总票仓门槛值', r.threshold, 318);

/* ---------- 4. 结构完整性 ---------- */
ok('动议类型非空', CORE.MOTION_ALL.length >= 10, CORE.MOTION_ALL.length + ' 种');
const orders = CORE.MOTION_ALL.map((m) => m.order);
ok('每条动议都有排序权重', orders.every((x) => typeof x === 'number'), '最小 ' + Math.min.apply(null, orders) + ' 最大 ' + Math.max.apply(null, orders));
ok('六步流程', CORE.STEPS.length === 6, CORE.STEPS.map((s) => s.name).join('/'));
ok('四会场', CORE.VENUES.length === 4, CORE.VENUES.map((v) => v.country).join('/'));
ok('文件类型齐全', Object.keys(CORE.DOC_KINDS).length >= 6, Object.keys(CORE.DOC_KINDS).length + ' 类');
ok('让渡选项', CORE.YIELDS.length === 3, CORE.YIELDS.map((y) => y.name).join('/'));
ok('问题类型', CORE.POINT_TYPES && Object.keys(CORE.POINT_TYPES).length >= 3, Object.keys(CORE.POINT_TYPES || {}).join('/'));

/* ---------- 5. 真实席位与票仓（数据单元） ---------- */
require(path.join(__dirname, '..', 'public', 'seed-real.js'));
const SEED = globalThis.SEED_REAL;
ok('席位总数 64', SEED.seats.length === 64, SEED.seats.length + ' 席');
const byVenue = {};
SEED.seats.forEach((s) => { byVenue[s.venue] = (byVenue[s.venue] || 0) + 1; });
eq('英国 16 席', byVenue.uk, 16);
eq('法国 18 席', byVenue.fr, 18);
eq('希腊 16 席', byVenue.gr, 16);
eq('土耳其 14 席', byVenue.tr, 14);
const sum = (v) => (SEED.parties[v] || []).reduce((a, b) => a + b.seats, 0);
eq('英国票仓 634', sum('uk'), 634);
eq('法国票仓 613', sum('fr'), 613);
ok('希腊含非内阁主官', SEED.seats.filter((s) => s.venue === 'gr' && s.chamber === 'office').length === 7);

console.log(R.join('\n'));
const fail = R.filter((x) => x.indexOf('FAIL') === 0).length;
console.log('---\n单元测试 ' + R.length + ' 项，失败 ' + fail);
process.exit(fail ? 1 : 0);
