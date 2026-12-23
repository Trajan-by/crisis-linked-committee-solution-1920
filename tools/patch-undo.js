/* 一次性补丁：撤销按钮 / Ctrl+Z / 计时提示音 / 快照带存档列表 / 设置页存档卡片 */
const fs = require('fs');
const miss = [];
function ed(f, pairs) {
  let s = fs.readFileSync(f, 'utf8');
  pairs.forEach((p) => {
    const [a, b, l] = p;
    if (s.indexOf(a) < 0) { miss.push(f + '::' + l); return; }
    s = s.split(a).join(b);
  });
  fs.writeFileSync(f, s, 'utf8');
}

/* ---------- 1. server：快照带存档列表 ---------- */
ed('server.js', [
  ['    seats: ST.seats.map(', '    saves: listJson(SAVE_DIR),\n    backups: listJson(BACKUP_DIR),\n    seats: ST.seats.map(', 'snapshot lists'],
]);

/* ---------- 2. app.js ---------- */
ed('public/app.js', [
  ["      '<a class=\"btn small\" href=\"#/display\" target=\"_blank\">投影</a>' +",
    "      '<button class=\"btn small\" data-act=\"undo\">撤销</button>' +\n      '<a class=\"btn small\" href=\"#/display\" target=\"_blank\">投影</a>' +", 'undo btn'],
  ["      } else if (act === 'mode') {",
    "      } else if (act === 'undo') {\n        send('sys.undo', { venue: local.venue || 'uk' }, { label: '撤销' });\n      } else if (act === 'mode') {", 'undo act'],
  ["      if (parseRoute().page === 'display') { location.hash = '#/console'; return; }",
    "      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {\n        e.preventDefault();\n        send('sys.undo', { venue: local.venue || 'uk' }, { label: '撤销' });\n        return;\n      }\n      if (parseRoute().page === 'display') { location.hash = '#/console'; return; }", 'ctrl z'],
]);

/* 提示音 */
let a = fs.readFileSync('public/app.js', 'utf8');
if (a.indexOf('function beep') < 0) {
  a = a.replace('  /* ==================================================== 启动 ==== */', `  /* ---------------- 计时提示音 ---------------- */
  var AC = null, BEEPED = {};
  function ensureAudio() {
    if (AC) return;
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
  }
  function beep(freq, times, gap) {
    if (!AC) return;
    try { if (AC.state === 'suspended') AC.resume(); } catch (e) { }
    var n = times || 1;
    for (var i = 0; i < n; i++) {
      var t = AC.currentTime + i * (gap || 0.28);
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sine'; o.frequency.value = freq || 880;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g); g.connect(AC.destination);
      o.start(t); o.stop(t + 0.2);
    }
  }

  /* ==================================================== 启动 ==== */`);

  a = a.replace(`      $$('[data-until]').forEach(function (el) {
        var t = new Date(el.dataset.until).getTime();
        var left = (t - Date.now()) / 1000;
        el.textContent = left > 0 ? dur(left) : '0:00';
        if (left <= 0) el.classList.add('over');
      });`, `      $$('[data-until]').forEach(function (el) {
        var t = new Date(el.dataset.until).getTime();
        var left = (t - Date.now()) / 1000;
        el.textContent = left > 0 ? dur(left) : '0:00';
        if (left <= 0) el.classList.add('over');
        var k = el.dataset.until;
        if (left > 0 && left <= 30 && !BEEPED[k + ':30']) { BEEPED[k + ':30'] = 1; beep(880, 1); }
        if (left <= 0 && !BEEPED[k + ':0']) { BEEPED[k + ':0'] = 1; beep(440, 2, 0.22); }
      });`);

  a = a.replace('  function boot() {\n    applyTheme();',
    "  function boot() {\n    applyTheme();\n    document.addEventListener('click', function () { ensureAudio(); }, { once: true });");
  fs.writeFileSync('public/app.js', a, 'utf8');
}

/* ---------- 3. 设置页：存档与备份 ---------- */
let v = fs.readFileSync('public/views-system.js', 'utf8');
if (v.indexOf('sys.save') < 0) {
  const anchor = "  V.rules = function () {";
  const card = `  /* 存档与备份 */
  function saveCard(s) {
    var saves = s.saves || [], backups = s.backups || [];
    var body = '<div class="btnrow">' +
      '<button class="btn small primary" data-act="form" data-form="sys.save" data-ctx="{}">新建存档</button>' +
      '<button class="btn small" data-act="cmd" data-cmd="sys.undo" data-args="{}">撤销上一次操作</button>' +
      '</div>';
    body += '<div class="kv"><div><span>存档</span><b>' + saves.length + '</b></div>' +
      '<div><span>自动备份</span><b>' + backups.length + '</b></div></div>';
    if (saves.length) {
      body += '<div class="plan"><div class="plan-h"><span>存档</span><b>' + saves.length + '</b></div>' +
        saves.map(function (n) {
          return '<div class="plan-i"><span class="pi-n"></span><span class="pi-name">' + esc(n.replace(/\\.json$/, '')) + '</span>' +
            '<span class="pi-t"></span><span class="pi-ops">' +
            '<button class="btn mini" data-act="cmd" data-cmd="sys.load" data-args=\\'' +
            JSON.stringify({ kind: 'save', name: n }) + '\\'>读取</button></span></div>';
        }).join('') + '</div>';
    }
    if (backups.length) {
      body += '<div class="plan mt6"><div class="plan-h"><span>自动备份</span><b>' + backups.length + '</b></div>' +
        backups.slice(0, 8).map(function (n) {
          return '<div class="plan-i"><span class="pi-n"></span><span class="pi-name">' + esc(n.replace(/\\.json$/, '')) + '</span>' +
            '<span class="pi-t"></span><span class="pi-ops">' +
            '<button class="btn mini" data-act="cmd" data-cmd="sys.load" data-args=\\'' +
            JSON.stringify({ kind: 'backup', name: n }) + '\\'>恢复</button></span></div>';
        }).join('') + '</div>';
    }
    return card('存档与备份', body);
  }

  V.rules = function () {`;
  if (v.indexOf(anchor) < 0) { miss.push('views-system anchor'); }
  else { v = v.replace(anchor, card); fs.writeFileSync('public/views-system.js', v, 'utf8'); }
}

/* 把 isDh 判据放宽：sys.* 允许主持人 */
console.log('未匹配：' + (miss.length ? miss.join(' | ') : '无'));
