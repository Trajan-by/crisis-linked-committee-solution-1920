/* 给关键输入加长度上限，防止单个超大文本撑爆状态与快照 */
const fs = require('fs');
let s = fs.readFileSync('server.js', 'utf8');
const miss = [];
function rep(a, b, l) { if (s.indexOf(a) < 0) { miss.push(l); return; } s = s.split(a).join(b); }

/* 1. 常量与校验函数 */
if (s.indexOf('function checkLen') < 0) {
  rep("CMD['bill.submit'] = (st, u, a) => {",
`const LIMITS = { title: 200, clause: 2000, clauses: 500, person: 60, preamble: 4000, body: 20000 };

function checkLen(v, max, label) {
  if (v == null) return;
  if (String(v).length > max) err(label + '超过 ' + max + ' 字上限（当前 ' + String(v).length + ' 字）');
}

CMD['bill.submit'] = (st, u, a) => {`, 'limits');
}

/* 2. 议案提交校验 */
const inSubmit = s.indexOf("CMD['bill.submit'] = (st, u, a) => {");
if (inSubmit > 0) {
  const guard = `
  checkLen(a.title, LIMITS.title, '议案名称');
  checkLen(a.preamble, LIMITS.preamble, '序言');
  if (Array.isArray(a.clauses)) {
    if (a.clauses.length > LIMITS.clauses) err('条文数量超过 ' + LIMITS.clauses + ' 条上限（当前 ' + a.clauses.length + ' 条）');
    a.clauses.forEach(function (c, i) { checkLen(c, LIMITS.clause, '第 ' + (i + 1) + ' 条'); });
  }
`;
  const after = s.indexOf('\n', s.indexOf('{', inSubmit)) + 1;
  if (s.slice(after, after + 200).indexOf('checkLen(a.title') < 0) {
    s = s.slice(0, after) + guard + s.slice(after);
  }
}

/* 3. 议案编辑校验 */
const inEdit = s.indexOf("CMD['bill.edit'] = (st, u, a) => {");
if (inEdit > 0) {
  const after = s.indexOf('\n', s.indexOf('{', inEdit)) + 1;
  if (s.slice(after, after + 200).indexOf('checkLen(a.title') < 0) {
    s = s.slice(0, after) + `
  checkLen(a.title, LIMITS.title, '议案名称');
  checkLen(a.preamble, LIMITS.preamble, '序言');
  if (Array.isArray(a.clauses)) {
    if (a.clauses.length > LIMITS.clauses) err('条文数量超过 ' + LIMITS.clauses + ' 条上限');
    a.clauses.forEach(function (c, i) { checkLen(c, LIMITS.clause, '第 ' + (i + 1) + ' 条'); });
  }
` + s.slice(after);
  }
}

/* 4. 名册姓名校验 */
const inRosterAdd = s.indexOf("CMD['roster.add'] = (st, u, a) => {");
if (inRosterAdd > 0) {
  const after = s.indexOf('\n', s.indexOf('{', inRosterAdd)) + 1;
  if (s.slice(after, after + 120).indexOf('checkLen(a.name') < 0) {
    s = s.slice(0, after) + `
  checkLen(a.name, LIMITS.person, '姓名');
  checkLen(a.title, LIMITS.person, '席位名称');
` + s.slice(after);
  }
}

fs.writeFileSync('server.js', s, 'utf8');
console.log('未匹配：' + (miss.length ? miss.join('|') : '无'));
