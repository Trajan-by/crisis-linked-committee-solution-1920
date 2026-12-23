/* 发布前静态检查：语法、package 发布文件与 exports、JSON/YAML/SVG 格式、静态引用与 CSS */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let failed = 0;

function pass(msg) { console.log('  ✔ ' + msg); }
function fail(msg) { failed++; console.log('  ✘ ' + msg); }
function section(name) { console.log('\n' + name); }

function walk(dir, out, filter) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'data' || name === 'dist' || name === 'shots' || name === 'node') continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, out, filter);
    else if (!filter || filter(full)) out.push(full);
  }
  return out;
}

function rel(p) { return path.relative(ROOT, p).replace(/\\/g, '/'); }

/* ---------------- 1. 语法检查 ---------------- */
section('1/6 语法检查（node --check）');
const jsFiles = [
  path.join(ROOT, 'server.js'),
  ...fs.readdirSync(path.join(ROOT, 'public')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'public', f)),
  ...walk(path.join(ROOT, 'tools'), [], (f) => f.endsWith('.js')),
  ...walk(path.join(ROOT, 'test'), [], (f) => f.endsWith('.js')),
];
let syntaxOk = 0;
for (const f of jsFiles) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status === 0) syntaxOk++;
  else fail('语法错误：' + rel(f) + '\n' + (r.stderr || '').trim());
}
if (syntaxOk === jsFiles.length) pass(`${jsFiles.length} 个 JS 文件语法正确`);

/* ---------------- 2. package.json 与发布目标 ---------------- */
section('2/6 package.json 与发布文件 / exports 目标');
let pkg = null;
try {
  pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  pass('package.json 是有效 JSON');
} catch (e) {
  fail('package.json 无法解析：' + e.message);
}
if (pkg) {
  const required = ['name', 'version', 'description', 'license'];
  for (const k of required) {
    if (typeof pkg[k] === 'string' && pkg[k].trim()) pass(`字段 ${k} = ${pkg[k]}`);
    else fail(`缺少必填字段 ${k}`);
  }
  if (/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(pkg.version || '')) pass('version 符合 SemVer');
  else fail('version 不是 SemVer：' + pkg.version);

  const exists = (p) => fs.existsSync(path.join(ROOT, p));
  if (pkg.main) { if (exists(pkg.main)) pass('main 目标存在：' + pkg.main); else fail('main 目标不存在：' + pkg.main); }

  const files = Array.isArray(pkg.files) ? pkg.files : [];
  if (!files.length) fail('package.json 缺少 files 数组');
  let bad = 0;
  for (const f of files) {
    const target = f.replace(/\/$/, '');
    if (!exists(target)) { fail('files 条目不存在：' + f); bad++; }
  }
  if (files.length && !bad) pass(`files 中 ${files.length} 个发布条目全部存在`);

  const exportsField = pkg.exports || {};
  const exportTargets = [];
  for (const [key, val] of Object.entries(exportsField)) {
    if (typeof val === 'string') exportTargets.push([key, val]);
    else if (val && typeof val === 'object') for (const [cond, t] of Object.entries(val)) if (typeof t === 'string') exportTargets.push([`${key} (${cond})`, t]);
  }
  if (!exportTargets.length) fail('package.json 未声明 exports 目标');
  else {
    let ebad = 0;
    for (const [key, target] of exportTargets) {
      if (target.startsWith('./') && exists(target)) pass(`exports[${key}] = ${target}`);
      else { fail(`exports[${key}] 目标不存在：${target}`); ebad++; }
    }
    if (!ebad) pass(`exports 中 ${exportTargets.length} 个目标全部存在`);
  }

  if (pkg.bin) {
    const bins = typeof pkg.bin === 'string' ? { [pkg.name]: pkg.bin } : pkg.bin;
    for (const [name, target] of Object.entries(bins)) {
      if (exists(target)) pass(`bin[${name}] = ${target}`);
      else fail(`bin[${name}] 目标不存在：${target}`);
    }
  }
  for (const s of ['test', 'check']) {
    if (pkg.scripts && pkg.scripts[s]) pass(`scripts.${s} = ${pkg.scripts[s]}`);
    else fail(`缺少 scripts.${s}`);
  }
}

/* ---------------- 3. JSON 文件 ---------------- */
section('3/6 JSON 文件有效性');
const jsonFiles = walk(ROOT, [], (f) => f.endsWith('.json'));
let jsonOk = 0;
for (const f of jsonFiles) {
  try { JSON.parse(fs.readFileSync(f, 'utf8')); jsonOk++; }
  catch (e) { fail('JSON 无效：' + rel(f) + ' — ' + e.message); }
}
if (jsonOk === jsonFiles.length) pass(`${jsonFiles.length} 个 JSON 文件有效`);

/* ---------------- 4. YAML 文件 ---------------- */
section('4/6 YAML 文件有效性');
function structuralYamlProblems(text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  let blockIndent = null;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (/\t/.test(raw)) problems.push(`第 ${i + 1} 行含 Tab 缩进`);
    if (/^\s*$/.test(raw) || /^\s*#/.test(raw)) continue;
    const indent = raw.match(/^ */)[0].length;
    if (blockIndent !== null) {
      if (indent > blockIndent) continue;
      blockIndent = null;
    }
    if (indent % 2 !== 0) problems.push(`第 ${i + 1} 行缩进不是 2 的倍数`);
    const t = raw.slice(indent);
    if (/:\s*[|>][-+]?\s*$/.test(t)) { blockIndent = indent; continue; }
    const looksSeq = /^-(\s|$)/.test(t);
    const looksMap = /^[A-Za-z0-9_."'\/-][^:]*:(\s|$)/.test(t);
    if (!looksSeq && !looksMap) problems.push(`第 ${i + 1} 行结构无法识别: ${t.slice(0, 60)}`);
    const dq = (t.match(/"/g) || []).length;
    if (dq % 2) problems.push(`第 ${i + 1} 行双引号不成对`);
    if (/\[/.test(t) && !/\]/.test(t)) problems.push(`第 ${i + 1} 行方括号未闭合`);
  }
  return problems;
}

const yamlFiles = walk(ROOT, [], (f) => /\.ya?ml$/i.test(f));
if (!yamlFiles.length) pass('本仓库当前没有 YAML 文件（跳过）');
else {
  const pyCode = 'import sys,yaml\nfor f in sys.argv[1:]:\n    yaml.safe_load(open(f, encoding="utf-8"))\nprint("PY_YAML_OK")';
  const py = ['python', 'python3'].map((exe) => spawnSync(exe, ['-c', pyCode, ...yamlFiles], { encoding: 'utf8' }));
  const pyOk = py.find((r) => r.status === 0 && /PY_YAML_OK/.test(r.stdout));
  const pyAvailable = pyOk || py.find((r) => r.stdout && /PY_YAML_OK/.test(r.stdout));
  let bad = 0;
  for (const f of yamlFiles) {
    const problems = structuralYamlProblems(fs.readFileSync(f, 'utf8'));
    if (problems.length) { fail('YAML 结构异常：' + rel(f) + '\n    ' + problems.join('\n    ')); bad++; }
  }
  if (pyOk) {
    if (!bad) pass(`${yamlFiles.length} 个 YAML 文件经 PyYAML safe_load 校验通过`);
  } else {
    if (!bad) pass(`${yamlFiles.length} 个 YAML 文件通过结构检查（本机无 PyYAML，跳过完整解析）`);
  }
}

/* ---------------- 5. SVG / XML 文件 ---------------- */
section('5/6 SVG / XML 文件有效性');
function xmlProblems(text) {
  const problems = [];
  const stack = [];
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let m;
  let last = 0;
  while ((m = re.exec(text))) {
    if (/<!\[CDATA\[|<!--/.test(text.slice(last, m.index))) { /* 简单跳过 */ }
    last = re.lastIndex;
    const isClose = m[1] === '/';
    const name = m[2];
    const selfClose = m[4] === '/';
    if (/^[!?]/.test(name)) continue;
    if (isClose) {
      if (!stack.length || stack[stack.length - 1] !== name) problems.push(`闭合标签 </${name}> 不匹配`);
      else stack.pop();
    } else if (!selfClose) stack.push(name);
  }
  const declCount = (text.match(/<\?xml/g) || []).length;
  if (declCount > 1) problems.push('出现多个 XML 声明');
  if (stack.length) problems.push('标签未闭合：' + stack.join(', '));
  return problems;
}
const xmlFiles = walk(ROOT, [], (f) => /\.(svg|xml)$/i.test(f));
if (!xmlFiles.length) pass('本仓库当前没有 SVG/XML 文件（跳过）');
else {
  let bad = 0;
  for (const f of xmlFiles) {
    const problems = xmlProblems(fs.readFileSync(f, 'utf8'));
    if (problems.length) { fail('XML/SVG 无效：' + rel(f) + '\n    ' + problems.join('\n    ')); bad++; }
  }
  if (!bad) pass(`${xmlFiles.length} 个 SVG/XML 文件标签结构正确`);
}

/* ---------------- 6. 静态引用与 CSS ---------------- */
section('6/6 静态引用、命令/表单/视图与 CSS');
for (const script of ['check-refs.js', 'check-css.js']) {
  const r = spawnSync(process.execPath, [path.join(__dirname, script)], { encoding: 'utf8' });
  if (r.status === 0) {
    const last = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || '通过';
    pass(script + '：' + last);
  } else {
    fail(script + ' 未通过\n' + ((r.stdout || '') + (r.stderr || '')).trim());
  }
}
const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const refs = [...indexHtml.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:)?\/\//.test(u) && !u.startsWith('data:'));
let refBad = 0;
for (const u of refs) {
  if (!fs.existsSync(path.join(ROOT, 'public', u.replace(/^\//, '')))) { fail('index.html 引用的资源不存在：' + u); refBad++; }
}
if (!refBad) pass(`index.html 引用的 ${refs.length} 个本地资源全部存在`);

/* ---------------- 结果 ---------------- */
console.log('');
if (failed) {
  console.error(`检查未通过：${failed} 项失败`);
  process.exit(1);
}
console.log('检查全部通过');
