/* 浏览器端自测：给单文件版注入测试探针，跑完把结果写进 #testout */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'dist', '1920主持台.html');
const OUT = path.join(__dirname, '..', 'dist', 'selftest.html');

const stub = `<script>
/* 音频探针：统计 beep 调用 */
window.__BEEPS = 0;
(function () {
  function Stub() {
    this.state = 'running'; this.currentTime = 0; this.destination = {};
    this.resume = function () { };
    this.createGain = function () {
      return { gain: { setValueAtTime: function () { }, exponentialRampToValueAtTime: function () { } }, connect: function () { } };
    };
    this.createOscillator = function () {
      window.__BEEPS++;
      return { type: '', frequency: { value: 0 }, connect: function () { }, start: function () { }, stop: function () { } };
    };
  }
  window.AudioContext = Stub;
  window.webkitAudioContext = Stub;
})();
</script>`;

const test = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var R = [];
    function ok(name, cond, extra) { R.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' [' + extra + ']' : '')); }
    try {
      var E = window.__ENGINE;
      ok('引擎存在', !!E);
      ok('规则数据存在', !!window.CORE && !!window.CORE.MOTION_ALL);
      if (!E) throw new Error('no engine');

      var r = E.run('parl.open', { venue: 'uk' });
      ok('宣布开会', r.ok && r.snapshot.parliaments.uk.status === 'in_session', r.snapshot.parliaments.uk.status);

      r = E.run('roster.presentAll', { venue: 'uk', present: true, voting: true });
      var p1 = r.snapshot.parliaments.uk.members.filter(function (m) { return m.present; }).length;
      ok('全体出席', p1 > 0, 'present=' + p1);

      r = E.run('sys.undo', { venue: 'uk' });
      var p2 = r.snapshot.parliaments.uk.members.filter(function (m) { return m.present; }).length;
      ok('撤销回退出席', r.ok && p2 === 0, 'present=' + p2);

      r = E.run('sys.undo', { venue: 'uk' });
      ok('再撤销回退开会', r.ok && r.snapshot.parliaments.uk.status === 'closed', r.snapshot.parliaments.uk.status);

      r = E.run('sys.save', { venue: 'uk', name: '自测存档' });
      ok('新建存档', r.ok && r.result && r.result.saved === '自测存档', JSON.stringify(r.result));

      r = E.run('sys.points', {});
      ok('列出存档', r.ok && (r.result.saves || []).indexOf('自测存档.json') >= 0, JSON.stringify(r.result.saves));

      E.run('parl.open', { venue: 'uk' });
      r = E.run('sys.load', { venue: 'uk', kind: 'save', name: '自测存档.json' });
      ok('读取存档', r.ok && r.snapshot.parliaments.uk.status === 'closed', r.snapshot.parliaments.uk.status);

      E.run('parl.open', { venue: 'uk' });
      r = E.run('motion.propose', { venue: 'uk', type: 'recess', title: '自测动议', detail: { until: '18:00' } });
      ok('提出动议', r.ok, r.error || '');

      /* 计时提示音：放一个 25 秒后到期的计时元素，下一秒应触发一次 30 秒提示 */
      E.run('parl.timer', { venue: 'uk', seconds: 25 });
      var tmr = E.snap().parliaments.uk.timer;
      ok('计时已设置', !!tmr, tmr ? JSON.stringify({ s: tmr.seconds, r: tmr.running, e: tmr.endsAt }) : 'null');
      location.hash = '#/pvote'; setTimeout(function(){ location.hash = '#/pspeakers'; }, 100);
      var before = window.__BEEPS || 0;
      if (window.__tick) { window.__tick(); window.__tick(); }
      setTimeout(function () {
        var after30 = (window.__BEEPS || 0) - before;
        ok('tick 在跑', (window.__TICKS||0) > 0, 'ticks=' + (window.__TICKS||0));
        ok('AudioContext', !!window.__AC_OK, window.__AC_ERR || 'ok');
        ok('30 秒提示音触发', after30 >= 1, 'beeps+' + after30);

        /* 归零提示：放一个已到期的计时元素 */
        E.run('parl.timer', { venue: 'uk', seconds: 1 });
        location.hash = '#/pvote'; setTimeout(function(){ location.hash = '#/pspeakers'; }, 100);
        var b2 = window.__BEEPS || 0;
        if (window.__tick) { window.__tick(); window.__tick(); }
        setTimeout(function () {
          var after0 = (window.__BEEPS || 0) - b2;
          ok('归零双响', after0 >= 2, 'beeps+' + after0);
          finish(R);
        }, 1600);
      }, 1600);
    } catch (e) {
      R.push('FAIL 异常 ' + e.message);
      finish(R);
    }
    function finish(list) {
      var out = document.createElement('pre');
      out.id = 'testout';
      out.textContent = list.join('\\n');
      document.body.appendChild(out);
      var pass = list.filter(function (x) { return x.indexOf('PASS') === 0; }).length;
      var fail = list.filter(function (x) { return x.indexOf('FAIL') === 0; }).length;
      out.textContent += '\\n---\\n合计 ' + list.length + ' 项，通过 ' + pass + '，失败 ' + fail;
    }
  }, 1200);
});
</script>`;

let html = fs.readFileSync(SRC, 'utf8');
html = html.replace('<body>', '<body>\n' + stub);
html = html.replace('</body>', test + '\n</body>');
fs.writeFileSync(OUT, html, 'utf8');
console.log('selftest.html 已生成 ' + (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0) + ' KB');
