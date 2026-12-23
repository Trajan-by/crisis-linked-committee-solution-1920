/* =========================================================================
 * views-console.js —— 主持台（模联标准件）与投影大屏
 * ========================================================================= */
(function () {
  'use strict';
  var A = window.APP, C = window.CORE, V = window.VIEWS, F = window.APP.FORMS;
  var esc = A.esc, btn = A.btn, chip = A.chip, badge = A.badge, card = A.card, num = A.num;

  function st() { return A.S(); }
  function curVenue() { return A.local.venue || 'uk'; }
  function cmds(cmd, args) {
    return ' data-act="cmd" data-cmd="' + cmd + '" data-args="' + A.A(args) + '"';
  }
  function b(label, cmd, args, cls) {
    return '<button class="btn ' + (cls || '') + '"' + cmds(cmd, args) + '>' + label + '</button>';
  }

  /* ==================================================== 主持台 ==== */
  V.console = function () {
    var s = st(), vid = curVenue(), v = A.venue(vid);
    var p = s.parliaments[vid];

    var sw = '<div class="bar-btns vswitch">' + C.VENUES.map(function (x) {
      var live = s.parliaments[x.id]
        ? (s.parliaments[x.id].status === 'in_session' || s.parliaments[x.id].status === 'voting')
        : s.cabinets[x.id].status === 'meeting';
      return '<button class="seg' + (x.id === vid ? ' on' : '') + '" data-act="venue" data-id="' + x.id + '">' +
        esc(x.country) + (live ? '<em></em>' : '') + '</button>';
    }).join('') + '</div>';

    var govMode = (A.local.mode === 'gov') || !p;
    return '<div class="ws">' + (govMode ? cabConsole(s, vid) : overview(s, vid, p)) + '</div>';
  };


  /* ------------------------------------------------ 概览（不重复工作面） ---- */
  function overview(s, vid, p) {
    var present = (p.members || []).filter(function (m) { return m.present; }).length;
    var must = (p.mustVote || []).length;
    var quorum = Math.ceil((p.registered || 0) * (p.quorumRatio || 2 / 3));
    var step = p.step || 'rollcall';
    var stepIdx = C.STEPS.map(function (x) { return x.id; }).indexOf(step);
    var pend = (p.speakers || []).filter(function (x) { return !x.done; }).length;
    var motions = (p.motionsQueued || []).length;
    var openV = (p.votes || []).filter(function (x) { return x.status === 'open'; }).length;
    var drafts = (p.bills || []).filter(function (b) { return ['submitted', 'distributed'].indexOf(b.stage) >= 0; }).length;
    var statusText = p.status === 'in_session' || p.status === 'voting' ? '开会中'
      : p.status === 'suspended' ? '暂停' : p.status === 'adjourned' ? '延会' : '未开会';

    var h = '<div class="toolbar">' +
      '<span class="tb-state">' + statusText + '</span>' +
      '<span class="tb-i">出席 <b>' + present + '</b>/' + p.registered + '</span>' +
      '<span class="tb-i">出席并投票 <b>' + must + '</b></span>' +
      '<span class="tb-i">法定 <b class="' + (present >= quorum ? 'ok' : 'bad') + '">' + quorum + '</b></span>' +
      '<span class="tb-i">总票权 <b>' + num(p.totalWeight) + '</b></span>' +
      '<span class="grow"></span>' +
      (p.status === 'closed' || p.status === 'adjourned'
        ? '<button class="btn small primary" data-act="cmd" data-cmd="parl.open" data-args="' + A.A({ venue: vid }) + '">宣布开会</button>'
        : p.status === 'suspended'
          ? '<button class="btn small primary" data-act="cmd" data-cmd="parl.resume" data-args="' + A.A({ venue: vid }) + '">复会</button>'
          : '<button class="btn small" data-act="cmd" data-cmd="parl.suspend" data-args="' + A.A({ venue: vid, note: '暂停' }) + '">暂停</button>' +
            '<button class="btn small" data-act="cmd" data-cmd="parl.adjourn" data-args="' + A.A({ venue: vid }) + '">延会</button>') +
      '<button class="btn small" data-act="cmd" data-cmd="roster.presentAll" data-args="' +
      A.A({ venue: vid, present: true, voting: true }) + '">全部出席并投票</button>' +
      '<button class="btn small" data-act="cmd" data-cmd="parl.step" data-args="' +
      A.A({ venue: vid, step: C.STEPS[(stepIdx + 1) % C.STEPS.length].id }) + '">下一步骤</button>' +
      '</div>';

    h += '<div class="bar-btns stepbar">' + C.STEPS.map(function (x, i) {
      return '<button class="seg' + (i === stepIdx ? ' on' : '') + (i < stepIdx ? ' past' : '') + '" ' +
        'data-act="cmd" data-cmd="parl.step" data-args="' + A.A({ venue: vid, step: x.id }) + '">' +
        '<span class="seg-n">' + (i + 1) + '</span>' + x.name + '</button>';
    }).join('') + '</div>';

    /* 待办四宫格：点击直达对应面板 */
    var todo = [
      ['待处理动议', motions, '#/pmotion', motions ? 'primary' : ''],
      ['进行中的表决', openV, '#/pvote', openV ? 'primary' : ''],
      ['待发言', pend, '#/pspeakers', pend ? 'primary' : ''],
      ['待处理草案', drafts, '#/pdraft', drafts ? 'primary' : '']
    ];
    h += '<div class="todo">' + todo.map(function (t) {
      return '<a class="todo-c' + (t[1] ? ' on' : '') + '" href="' + t[2] + '">' +
        '<b>' + t[1] + '</b><span>' + t[0] + '</span></a>';
    }).join('') + '</div>';

    /* 快捷入口 */
    h += '<div class="grid12">';
    h += '<div class="span6">' + card('议程 ' + (p.agenda || []).filter(function (a) { return a.done; }).length + '/' + (p.agenda || []).length,
      (p.agenda || []).length ? '<ol class="agenda tight">' + p.agenda.map(function (a, i) {
        return '<li class="' + (a.done ? 'done' : '') + '">' +
          '<button class="agck' + (a.done ? ' on' : '') + '" data-act="cmd" data-cmd="parl.agenda.done" ' +
          'data-args="' + A.A({ venue: vid, id: a.id }) + '">' + (a.done ? '✓' : '') + '</button>' +
          '<span class="ag-n">' + (i + 1) + '</span><span class="ag-t">' + esc(a.text) + '</span></li>';
      }).join('') + '</ol>' : '<div class="none">尚未公布议程</div>',
      A.btnForm('调整', 'parl.agenda', { venue: vid }, 'mini')) + '</div>';

    var log = (p.speakerLog || []).slice().reverse().slice(0, 10);
    h += '<div class="span6">' + card('最近记录',
      log.length ? '<div class="timeline">' + log.map(function (x) {
        return '<div class="tl-item"><span class="tl-t">' + A.hhmm(x.at) + '</span><span class="tl-x">' + esc(x.text) + '</span></div>';
      }).join('') + '</div>' : '<div class="none">无</div>') + '</div>';
    h += '</div>';

    /* 快捷操作 */
    h += '<div class="quickbar">' +
      '<button class="btn small" data-act="form" data-form="motion.new" data-ctx="' + A.A({ venue: vid }) + '">＋ 提出动议</button>' +
      '<button class="btn small" data-act="form" data-form="debate.plan" data-ctx="' + A.A({ venue: vid }) + '">开始辩论</button>' +
      '<button class="btn small" data-act="form" data-form="q.ask" data-ctx="' + A.A({ venue: vid }) + '">口头质询</button>' +
      '<button class="btn small" data-act="go" data-href="' + vid + '/cabinet">内阁</button>' +
      '<button class="btn small" data-act="go" data-href="' + vid + '/documents">会议文件</button>' +
      '<button class="btn small" data-act="go" data-href="roster">名册</button>' +
      '</div>';

    return h;
  }

  /* ------------------------------------------------ 议会主持台 ---- */
  function parlConsole(s, vid, p) {
    var present = (p.members || []).filter(function (m) { return m.present; }).length;
    var must = (p.mustVote || []).length;
    var quorum = Math.ceil((p.registered || 0) * (p.quorumRatio || 2 / 3));
    var step = p.step || 'rollcall';
    var steps = C.STEPS;
    var stepIdx = steps.map(function (x) { return x.id; }).indexOf(step);
    var statusText = p.status === 'in_session' || p.status === 'voting' ? '开会中'
      : p.status === 'suspended' ? '暂停' : p.status === 'adjourned' ? '延会' : '未开会';

    var h = '';

    /* 状态条 */
    h += '<div class="toolbar">' +
      '<span class="tb-state">' + statusText + '</span>' +
      '<span class="tb-i">出席 <b>' + present + '</b>/' + p.registered + '</span>' +
      '<span class="tb-i">出席并投票 <b>' + must + '</b></span>' +
      '<span class="tb-i">法定 <b class="' + (present >= quorum ? 'ok' : 'bad') + '">' + quorum + '</b></span>' +
      '<span class="tb-i">总票权 <b>' + num(p.totalWeight) + '</b></span>' +
      '<span class="tb-i">' + esc(p.note || '') + '</span>' +
      '<span class="grow"></span>' +
      (p.status === 'closed' || p.status === 'adjourned'
        ? b('宣布开会', 'parl.open', { venue: vid }, 'primary')
        : p.status === 'suspended'
          ? b('复会', 'parl.resume', { venue: vid }, 'primary')
          : b('暂停', 'parl.suspend', { venue: vid, note: '暂停' }) + b('延会', 'parl.adjourn', { venue: vid })) +
      A.btnForm('议程', 'parl.agenda', { venue: vid }) +
      '</div>';

    /* 流程 */
    h += '<div class="bar-btns stepbar">' + steps.map(function (x, i) {
      return '<button class="seg' + (i === stepIdx ? ' on' : '') + (i < stepIdx ? ' past' : '') + '"' +
        cmds('parl.step', { venue: vid, step: x.id }) + '>' +
        '<span class="seg-n">' + (i + 1) + '</span>' + x.name + '</button>';
    }).join('') + '</div>';

    /* 三栏 */

    h += '<div class="cols">';

    /* 左：计时 + 议程 */
    h += '<div class="col">' + timerPanel(s, vid, p) + agendaPanel(s, vid, p) + '</div>';

    /* 中：发言名单 + 磋商/辩论 */
    h += '<div class="col">' + speakerPanel(s, vid, p) + debatePanel(s, vid, p) + '</div>';

    /* 右：点名 + 动议 + 表决 */
    h += '<div class="col">' + rollcallPanel(s, vid, p) + motionPanel(s, vid, p) + votePanel(s, vid, p) + '</div>';

    h += '</div>';
    return h;
  }

  /* ---- 计时器 ---- */
  function timerPanel(s, vid, p) {
    var t = p.timer;
    var running = t && t.running;
    return card('计时',
      '<div class="timer' + (running ? ' on' : '') + '">' +
      '<div class="tm-label">' + esc(t ? t.label : '—') + '</div>' +
      '<div class="tm-v"' + (t && running ? ' data-until="' + esc(t.endsAt) + '"' : '') + '>' +
      (t ? (running ? '--:--' : fmt(t.leftSec)) : '--:--') + '</div>' +
      '</div>' +
      '<div class="presets">' + C.TIMER_PRESETS.map(function (m) {
        var lbl = m < 1 ? Math.round(m * 60) + '秒' : m + '分';
        return '<button class="chipbtn"' + cmds('parl.timer', {
          venue: vid, seconds: Math.round(m * 60), label: fmtLabel(m), action: 'start'
        }) + '>' + lbl + '</button>';
      }).join('') + '</div>' +
      '<div class="btnrow">' +
      b(running ? '暂停' : '继续', 'parl.timer', { venue: vid, action: running ? 'pause' : 'resume' }) +
      b('清除', 'parl.timer', { venue: vid, action: 'clear' }, 'ghost') +
      '</div>');
  }
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), q = sec % 60;
    return m + ':' + String(q).padStart(2, '0');
  }
  function fmtLabel(m) {
    return (m < 1 ? Math.round(m * 60) + ' 秒' : m + ' 分钟');
  }

  /* ---- 议程 ---- */
  function agendaPanel(s, vid, p) {
    var items = p.agenda || [];
    var done = items.filter(function (a) { return a.done; }).length;
    return card('议程 ' + done + '/' + items.length,
      items.length
        ? '<ol class="agenda tight">' + items.map(function (a, i) {
          return '<li class="' + (a.done ? 'done' : '') + '">' +
            '<button class="agck' + (a.done ? ' on' : '') + '"' + cmds('parl.agenda.done', { venue: vid, id: a.id }) + '>' + (a.done ? '✓' : '') + '</button>' +
            '<span class="ag-n">' + (i + 1) + '</span><span class="ag-t">' + esc(a.text) + '</span></li>';
        }).join('') + '</ol>'
        : '<div class="none">无</div>');
  }

  /* ---- 发言名单 ---- */
  function speakerPanel(s, vid, p) {
    var list = p.speakers || [];
    var pending = list.filter(function (x) { return !x.done; });
    var done = list.filter(function (x) { return x.done; });
    var present = (p.members || []).filter(function (m) { return m.present; });
    /* 政府官员（内阁大臣、非内阁主官）可列席发言，但无表决权 */
    var officials = (s.seats || []).filter(function (x) {
      return x.venue === vid && x.chamber !== 'parliament' && !x.mp;
    }).map(function (x) { return { person: x.person, title: x.title, weight: 0, official: true, present: true }; });
    var speakable = present.concat(officials);
    var inList = {};
    list.forEach(function (x) { inList[x.name] = 1; });
    var d = p.debate;
    var perSec = d && d.perSec ? d.perSec : 120;
    var need = d && d.totalSec ? Math.max(1, Math.floor(d.totalSec / perSec)) : 0;

    var body = '';

    /* 当前辩论/磋商信息 */
    if (d) {
      body += '<div class="dbrief">' +
        '<div class="dbr-t">' + esc(d.topic) + '</div>' +
        '<div class="dbr-m">' +
        (d.kind === 'caucus' ? (d.form === 'open' ? '自由磋商' : '有主持核心磋商') : (d.form === 'open' ? '自由辩论' : '主持辩论')) +
        '　总时长 ' + fmt(d.totalSec) + (d.form === 'moderated' ? '　单人 ' + fmt(perSec) : '') +
        (need ? '　<b>应安排 ' + need + ' 人次</b>' : '') +
        '</div>' +
        '<div class="dbr-s' + (d.startedAt ? ' on' : '') + '">' +
        (d.startedAt ? '进行中 · 剩余 <b data-until="' + esc(d.endsAt) + '">--:--</b>'
          : '待开始 · 点到第一位发言人时开始计时') +
        '</div></div>';
    }
    if (p.speakersClosed) body += '<div class="flagline">发言名单已结束</div>';

    /* 计划表：已排好的顺序 */
    if (list.length) {
      body += '<div class="plan">' +
        '<div class="plan-h"><span>发言顺序</span><b>' + pending.length + ' 待发言</b>' +
        '<span class="dim">每人 ' + fmt(perSec) + ' · 已排 ' + fmt(pending.length * perSec) + '</span></div>' +
        list.map(function (x, i) {
          var isNext = pending.length && pending[0].id === x.id;
          return '<div class="plan-i' + (isNext ? ' next' : '') + (x.done ? ' done' : '') + '">' +
            '<span class="pi-n">' + (x.done ? '✓' : (pending.findIndex(function (y) { return y.id === x.id; }) + 1)) + '</span>' +
            '<span class="pi-name">' + esc(x.name) + '</span>' +
            '<span class="pi-t">' + fmt(perSec) + '</span>' +
            '<span class="pi-ops">' +
            (x.done ? '' :
              '<button class="pi-b" data-act="cmd" data-cmd="parl.speakers.pick" data-args="' +
              A.A({ venue: vid, id: x.id, perMin: perSec / 60 }) + '" title="点名发言">▶</button>' +
              '<button class="pi-b" data-act="cmd" data-cmd="parl.speakers.move" data-args="' +
              A.A({ venue: vid, id: x.id, dir: 'up' }) + '" title="上移">↑</button>' +
              '<button class="pi-b" data-act="cmd" data-cmd="parl.speakers.move" data-args="' +
              A.A({ venue: vid, id: x.id, dir: 'down' }) + '" title="下移">↓</button>' +
              '<button class="pi-b" data-act="cmd" data-cmd="parl.speakers.remove" data-args="' +
              A.A({ venue: vid, id: x.id }) + '" title="移除">×</button>') +
            '</span></div>';
        }).join('') + '</div>';
    }

    /* 操作 */
    body += '<div class="spk-top"><div class="spk-cur">' + (pending.length
      ? '<span class="dim">下一位</span> <b>' + esc(pending[0].name) + '</b>'
      : '<span class="dim">' + (d ? '尚未安排发言顺序' : '名单为空') + '</span>') + '</div>' +
      '<div class="btnrow">' +
      (pending.length
        ? b(d && !d.startedAt ? '点到 ' + pending[0].name.slice(0, 4) + ' · 开始计时' : '下一位 · ' + fmt(perSec),
            'parl.speakers.next', { venue: vid, perMin: perSec / 60 }, 'primary small')
        : '') +
      (d && d.startedAt ? b('＋1 分', 'parl.debate.extend', { venue: vid, extraMin: 1 }, 'small') : '') +
      (d ? b('结束', 'parl.debate.end', { venue: vid }, 'small ghost') : '') +
      (list.length ? b('清空', 'parl.speakers.clear', { venue: vid }, 'small ghost') : '') +
      '</div></div>';

    /* 勾选出席代表生成顺序 */
    var picked = A.local.pick || {};
    var pickedNames = speakable.filter(function (m) { return picked[m.person]; }).map(function (m) { return m.person; });
    var pickedCount = pickedNames.length;
    var allOn = speakable.length > 0 && pickedCount === speakable.length;
    var presentNames = speakable.map(function (m) { return m.person; }).join('|');
    body += '<div class="picklist">' + (speakable.length
      ? speakable.map(function (m) {
        var on = !!picked[m.person];
        var already = !!inList[m.person];
        return '<button class="pick' + (on ? ' on' : '') + (already ? ' done' : '') + '" data-act="pick" ' +
          'data-name="' + esc(m.person) + '"' + (already ? ' disabled' : '') + '>' +
          (on ? (pickedNames.indexOf(m.person) + 1) + '. ' : '') + esc(m.person) +
          (m.official ? '<em class="offi">官</em>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="btnrow mt6">' +
      '<button class="btn mini" data-act="pickall" data-on="' + (allOn ? '1' : '0') + '" data-names="' + esc(presentNames) + '">' +
      (allOn ? '取消全选' : '全选') + '</button>' +
      '<button class="btn mini primary" data-act="pickadd" data-venue="' + vid + '">按勾选顺序生成（' + pickedCount + '）</button>' +
      '<button class="btn mini" data-act="cmd" data-cmd="parl.speakers.addAll" data-args="' + A.A({ venue: vid }) + '">按点名顺序全员加入</button>' +
      (d ? '<button class="btn mini" data-act="cmd" data-cmd="parl.speakers.proposer" data-args="' + A.A({ venue: vid, pos: 'first' }) + '">提案人置首</button>' +
        '<button class="btn mini" data-act="cmd" data-cmd="parl.speakers.proposer" data-args="' + A.A({ venue: vid, pos: 'last' }) + '">提案人置尾</button>' : '') +
      A.btnForm('手动添加', 'parl.speakers.add', { venue: vid }, 'mini') +
      '</div>'
      : '<div class="none">暂无出席议员</div>');

    if (done.length) body += '<div class="dim small mt6">已发言：' + done.map(function (x) { return esc(x.name); }).join('、') + '</div>';

    return card('发言名单 ' + pending.length, body);
  }

  /* ---- 辩论 / 磋商 ---- */
  function debatePanel(s, vid, p) {
    var d = p.debate;
    if (!d) {
      return card('辩论 / 磋商',
        '<div class="btnrow">' +
        A.btnForm('开始辩论', 'debate.plan', { venue: vid }, 'small') +
        A.btnForm('提出动议', 'motion.new', { venue: vid }, 'small primary') +
        '</div>');
    }
    var label = d.kind === 'caucus' ? (d.form === 'open' ? '自由磋商' : '有主持核心磋商')
      : (d.form === 'open' ? '自由辩论' : '主持辩论');
    var cur = d.speaker ? A.byId(s.roster, d.speaker) : null;
    return card(label,
      '<div class="db-t">' + esc(d.topic) + '</div>' +
      '<div class="kvgrid">' +
      '<div><span>' + (d.startedAt ? '剩余' : '状态') + '</span><b' +
      (d.startedAt ? ' data-until="' + esc(d.endsAt) + '"' : '') + '>' +
      (d.startedAt ? '--:--' : '待开始') + '</b></div>' +
      (d.form === 'moderated' ? '<div><span>单人</span><b>' + fmt(d.perSec) + '</b></div>' : '') +
      '<div><span>发言</span><b>' + (cur ? esc(cur.name) : '—') + '</b></div>' +
      '</div>' +
      '<div class="btnrow">' +
      (d.form === 'moderated' ? b('指定下一位', 'parl.debate.next', { venue: vid }, 'small primary') : '') +
      b('+1 分', 'parl.debate.extend', { venue: vid, extraMin: 1 }, 'small') +
      b('+5 分', 'parl.debate.extend', { venue: vid, extraMin: 5 }, 'small') +
      b('结束', 'parl.debate.end', { venue: vid }, 'small ghost') +
      '</div>' +
      ((d.log || []).length ? '<div class="log-list">' + d.log.slice().reverse().slice(0, 6).map(function (l) {
        return '<div class="lg-i"><span>' + A.hhmm(l.at) + '</span>' + esc(l.text) + '</div>';
      }).join('') + '</div>' : ''));
  }

  /* ---- 点名 ---- */
  function rollcallPanel(s, vid, p) {
    var mem = p.members || [];
    var must = {};
    (p.mustVote || []).forEach(function (id) { must[id] = 1; });
    return card('点名 ' + mem.filter(function (m) { return m.present; }).length + '/' + mem.length,
      '<div class="btnrow mb6">' +
      b('全部出席并投票', 'roster.presentAll', { venue: vid, present: true, voting: true }, 'small') +
      b('全部缺席', 'roster.presentAll', { venue: vid, present: false }, 'small ghost') +
      '</div>' +
      '<div class="rc-list2">' + mem.map(function (m) {
        var st2 = !m.present ? 0 : (must[m.userId] ? 2 : 1);
        return '<div class="rc-i"><span class="rc-name">' + esc(m.person) + '<i>' + num(m.weight) + '</i></span>' +
          '<span class="rc-seg">' +
          ['缺席', '出席', '出席并投票'].map(function (t, i) {
            return '<button class="seg tiny' + (st2 === i ? ' on' : '') + '"' +
              cmds('parl.attend.set', { venue: vid, userId: m.userId, present: i > 0, voting: i === 2 }) + '>' + t + '</button>';
          }).join('') +
          '</span></div>';
      }).join('') + '</div>');
  }

  /* ---- 动议队列 ---- */


  /* 动议操作区：已在表决时只保留内联收票，避免重复按钮 */
  function mqActions(p, vid, m) {
    var open = (p.votes || []).some(function (v) {
      return v.status === 'open' && v.subject && v.subject.id === m.id;
    });
    if (open) return '<div class="mq-a"></div>';
    return '<div class="mq-a">' +
      
          b('受理', 'motion.accept', { venue: vid, id: m.id }, 'mini') +
        b('代附议', 'motion.accept', { venue: vid, id: m.id, force: true }, 'mini ghost') +
          b('表决', 'motion.openvote', { venue: vid, id: m.id, method: 'voice' }, 'mini primary') +
      '</div>';
  }

  /* 动议卡内联表决：把「看票数 / 收票」搬进动议卡片，免去切换面板 */
  function inlineVote(p, vid, m) {
    var v = (p.votes || []).filter(function (x) {
      return x.status === 'open' && x.subject && x.subject.id === m.id;
    })[0];
    if (!v) return '';
    var t = v.tally || { head: {}, weight: {} };
    var w = v.basis === 'weight';
    var f = w ? t.weight['for'] : t.head['for'];
    var a = w ? t.weight.against : t.head.against;
    var ab = w ? t.weight.abstain : t.head.abstain;
    return '<div class="mq-vote">' +
      '<span class="mqv-i c-for">赞成 ' + num(f || 0) + '</span>' +
      '<span class="mqv-i c-against">反对 ' + num(a || 0) + '</span>' +
      '<span class="mqv-i">弃权 ' + num(ab || 0) + '</span>' +
      '<span class="grow"></span>' +
      b('关闭表决', 'vote.close', { venue: vid, voteId: v.id }, 'mini primary') +
      '</div>';
  }

  function motionPanel(s, vid, p) {
    /* 队列 = 待处理 + 正在表决（后者已离开队列但仍需在动议卡上收票） */
    var q0 = p.motionsQueued || [];
    var voting = (p.votes || []).filter(function (v) {
      return v.status === 'open' && v.subject && v.subject.type === 'motion';
    }).map(function (v) {
      return (p.motions || []).filter(function (m) { return m.id === v.subject.id; })[0];
    }).filter(Boolean).filter(function (m) {
      return !q0.some(function (x) { return x.id === m.id; });
    });
    var q = q0.concat(voting);
    return card('动议 ' + q.length,
      (q.length ? '<div class="mq">' + q.map(function (m, i) {
        var t = C.MOTION_ALL.filter(function (x) { return x.id === m.type; })[0] || { name: m.type };
        var cat = C.MOTION_CATS[m.cat] || {};
        return '<div class="mq-item">' +
          '<span class="mq-no">' + (i + 1) + '</span>' +
          '<div class="mq-b"><div class="mq-t">' + esc(t.name) +
          (m.title && m.title !== t.name ? ' · ' + esc(m.title) : '') + '</div>' +
          '<div class="mq-m">' + esc(m.proposerName) + ' · ' + chip(cat.name || '', cat.color || 'slate') + '</div></div>' +
          inlineVote(p, vid, m) +
          mqActions(p, vid, m) + '</div></div>';
      }).join('') + '</div>' : '<div class="none">无</div>') +
      '<div class="btnrow mt6">' + A.btnForm('＋ 动议', 'motion.new', { venue: vid }, 'small') + '</div>');
  }

  /* ---- 表决 ---- */
  function votePanel(s, vid, p) {
    var open = (p.votes || []).filter(function (v) { return v.status === 'open'; });
    var recent = (p.votes || []).filter(function (v) { return v.status === 'closed'; }).slice(-2).reverse();
    return card('表决 ' + open.length,
      (open.length ? open.map(function (v) {
        return '<div class="lv">' + A.voteWidget(s, vid, p, v, true, null) + '</div>';
      }).join('') : '<div class="none">无</div>') +
      (recent.length ? '<div class="recent">' + recent.map(function (v) {
        var r = v.result || {};
        return '<div class="rec-i"><span class="' + (r.passed ? 'ok' : 'bad') + '">' + (r.passed ? '通过' : '未通过') + '</span>' +
          '<b>' + esc(v.subject.title) + '</b><i>' + num(r.threshold) + '</i></div>';
      }).join('') + '</div>' : ''));
  }

  /* ------------------------------------------------ 内阁主持台 ---- */
  function cabConsole(s, vid) {
    var c = s.cabinets[vid], v = A.venue(vid);
    var meeting = c.status === 'meeting', m = c.meeting;
    var seats = (s.seats || []).filter(function (x) { return x.venue === vid && x.chamber === 'cabinet'; });

    var h = '<div class="toolbar">' +
      '<span class="tb-state">' + (meeting ? '内阁会议中' : '日常办公') + '</span>' +
      '<span class="tb-i">阁首 <b>' + esc((A.byId(s.roster, c.head) || {}).person || '—') + '</b></span>' +
      '<span class="tb-i">阁员 <b>' + seats.length + '</b></span>' +
      '<span class="grow"></span>' +
      (meeting
        ? b('结束会议', 'cab.close', { venue: vid }, 'ghost') +
        b('有主持', 'cab.mode', { venue: vid, mode: 'moderated' }) +
        b('自由辩论', 'cab.mode', { venue: vid, mode: 'open' })
        : A.btnForm('召集内阁会议', 'cab.open', { venue: vid }, 'primary')) +
      '</div>';

    if (!meeting) {
      return h + card('内阁分工', '<div class="grid3">' + seats.map(function (x) {
        return '<div class="seat-card"><div class="sc-t">' + esc(x.title) + '</div><div class="sc-p">' + esc(x.person) + '</div></div>';
      }).join('') + '</div>');
    }

    var items = m.items || [], res = m.resolutions || [], apps = c.appointments || [];

    h += '<div class="cols">';
    h += '<div class="col">' +
      card('议程', (m.agenda || []).length ? '<ol class="agenda tight">' + m.agenda.map(function (a, i) {
        return '<li><span class="ag-n">' + (i + 1) + '</span><span class="ag-t">' + esc(a.text) + '</span></li>';
      }).join('') + '</ol>' : '<div class="none">无</div>') +
      card('待议事项 ' + items.length,
        (items.length ? items.map(function (it) {
          var ds = (m.discussions || []).filter(function (d) { return d.itemId === it.id; });
          return '<div class="item"><div class="it-h"><span class="it-no">' + it.no + '</span><b>' + esc(it.title) + '</b>' +
            (it.kind === 'cross' ? chip('跨部门', 'amber') : chip('单部门', 'sky')) + '</div>' +
            (it.background ? '<div class="it-b">' + esc(it.background) + '</div>' : '') +
            (ds.length ? '<div class="it-d">' + ds.slice(-3).map(function (d) {
              return '<div class="sp"><b>' + esc(d.name) + '</b><span>' + esc(d.text) + '</span></div>';
            }).join('') + '</div>' : '') +
            '<div class="composer small" data-composer="item:' + it.id + '" data-cmd="cab.speak" data-args="' +
            A.A({ venue: vid, itemId: it.id }) + '"><textarea rows="2"></textarea>' +
            '<button class="btn mini primary" data-send>记录</button></div></div>';
        }).join('') : '<div class="none">无</div>') +
        '<div class="btnrow mt6">' + A.btnForm('＋ 议题', 'cab.item', { venue: vid }, 'small') + '</div>') +
      '</div>';

    h += '<div class="col">' +
      card('决议 ' + res.length,
        (res.length ? res.map(function (r) {
          var stt = { draft: ['草拟', 'slate'], approving: ['征询', 'amber'], agreed: ['通过', 'emerald'], rejected: ['否决', 'rose'] }[r.status] || [r.status, 'slate'];
          return '<div class="res compact"><div class="res-h"><b>' + esc(r.title) + '</b>' + badge(stt[0], stt[1]) + '</div>' +
            (r.text ? '<div class="res-b">' + esc(r.text) + '</div>' : '') +
            '<div class="res-m">同意 ' + (r.approvals || []).length + (r.headApproved ? ' · <span class="ok">阁首已批准</span>' : '') + '</div>' +
            '<div class="btnrow">' + b('同意', 'cab.res.approve', { venue: vid, id: r.id }, 'mini') +
            b('批准', 'cab.res.head', { venue: vid, id: r.id, approve: true }, 'mini primary') +
            b('否决', 'cab.res.head', { venue: vid, id: r.id, approve: false }, 'mini ghost') + '</div></div>';
        }).join('') : '<div class="none">无</div>') +
        '<div class="btnrow mt6">' + A.btnForm('＋ 决议', 'cab.res', { venue: vid }, 'small') + '</div>') +
      card('大臣任免 ' + apps.length,
        (apps.length ? apps.slice().reverse().map(function (ap) { return apptRow(s, vid, c, ap); }).join('') : '<div class="none">无</div>') +
        ((vid === 'gr' || vid === 'tr') ? '<div class="btnrow mt6">' + A.btnForm('＋ 提请任免', 'cab.appoint', { venue: vid }, 'small') + '</div>' : '')) +
      '</div>';
    h += '</div>';
    return h;
  }

  function apptRow(s, vid, c, ap) {
    var seats = (s.seats || []).filter(function (x) { return x.venue === vid && x.chamber === 'cabinet'; });
    var N = seats.length, needA = Math.ceil(N * 2 / 3);
    var yes = Object.keys(ap.votes || {}).filter(function (k) { return ap.votes[k] === 'yes'; }).length;
    var stt = { open: ['表决中', 'amber'], passed: ['通过', 'emerald'], failed: ['未通过', 'rose'] }[ap.status] || [ap.status, 'slate'];
    return '<div class="appt"><div class="ap-h"><b>' + (ap.kind === 'dismiss' ? '免 ' : '任 ') + esc(ap.person) + '</b>' +
      '<span class="dim">' + esc(ap.role) + '</span>' + badge(stt[0], stt[1]) +
      '<span class="dim">' + yes + '/' + needA + ' · 在任 ' + N + '</span></div>' +
      (ap.status === 'open' ? '<div class="ap-v">' + seats.map(function (x) {
        var val = (ap.votes || {})[x.userId];
        return '<div class="apv-row"><span>' + esc(x.person) + '</span>' +
          ['yes', 'no'].map(function (k) {
            return '<button class="apv ' + k + (val === k ? ' on' : '') + '"' +
              cmds('cab.appoint.vote', { venue: vid, id: ap.id, memberId: x.userId, choice: k }) + '>' +
              (k === 'yes' ? '同意' : '反对') + '</button>';
          }).join('') + '</div>';
      }).join('') + '</div><div class="btnrow end">' + b('计票', 'cab.appoint.close', { venue: vid, id: ap.id }, 'mini primary') + '</div>' : '') +
      (ap.result ? '<div class="ap-r">同意 ' + ap.result.yes + '　2/3 方案 ' + (ap.result.passA ? '达成' : '未达成') +
        '　阁首+过半 ' + (ap.result.passB ? '达成' : '未达成') + '</div>' : '') + '</div>';
  }

  /* ================================================== 投影大屏 ==== */
  V.display = function () {
    var s = st(), vid = curVenue(), v = A.venue(vid);
    var p = s.parliaments[vid], c = s.cabinets[vid];

    var head = '<div class="dis-head"><div class="dh-l">' + esc(v.name) + '</div>' +
      '<div class="dh-c">' + esc(A.dlabel(s.clock.date)) + '　第 ' + s.clock.sessionNo + ' 会期 · 第 ' + s.clock.round + ' 回合</div></div>';

    if (!p) {
      return '<div class="display">' + head + '<div class="dis-big">' + (c.status === 'meeting' ? '内阁会议中' : '日常办公') + '</div></div>';
    }

    var present = (p.members || []).filter(function (m) { return m.present; }).length;
    var must = (p.mustVote || []).length;
    var step = (C.STEPS.filter(function (x) { return x.id === (p.step || 'rollcall'); })[0] || {}).name || '';
    var open = (p.votes || []).filter(function (x) { return x.status === 'open'; });
    var pend = (p.speakers || []).filter(function (x) { return !x.done; });
    var t = p.timer;

    var body = '<div class="dis-stats">' +
      '<div><i>流程</i><b>' + esc(step) + '</b></div>' +
      '<div><i>出席</i><b>' + present + '/' + p.registered + '</b></div>' +
      '<div><i>出席并投票</i><b>' + must + '</b></div>' +
      '<div><i>议题</i><b>' + esc(p.debate ? p.debate.topic : (p.agenda && p.agenda.length ? p.agenda[0].text : '—')) + '</b></div>' +
      '</div>';

    if (t && t.running) {
      body += '<div class="dis-timer"><div class="dt-l">' + esc(t.label) + '</div><div class="dt-v" data-until="' + esc(t.endsAt) + '">--:--</div></div>';
    } else if (p.debate) {
      body += '<div class="dis-timer"><div class="dt-l">' + esc(p.debate.topic) + '</div>' +
        '<div class="dt-v" data-until="' + esc(p.debate.endsAt) + '">--:--</div></div>';
    }

    if (pend.length) {
      body += '<div class="dis-list"><div class="dl-h">发言名单</div><ol>' +
        pend.slice(0, 8).map(function (x) { return '<li>' + esc(x.name) + '</li>'; }).join('') + '</ol></div>';
    }
    if (open.length) {
      body += '<div class="dis-vote"><div class="dv-h">表决中</div>' + open.map(function (vt) {
        var tt = A.voteTally(p, vt), r = C.evaluateVote(vt.cond, tt);
        return '<div class="dv-item"><div class="dvi-t">' + esc(vt.subject.title) + '</div>' +
          '<div class="dvi-n"><b class="c-for">' + num(tt.head['for']) + '</b> / <b class="c-against">' + num(tt.head.against) + '</b> / ' + tt.head.abstain +
          '　<span class="dim">门槛 ' + r.threshold + '</span></div></div>';
      }).join('') + '</div>';
    }
    return '<div class="display">' + head + body + '</div>';
  };

  /* ==================================================== 表单 ==== */
  /* 供分面板路由复用 */
  window.APP.panels = {
    timerPanel: timerPanel, agendaPanel: agendaPanel, speakerPanel: speakerPanel,
    debatePanel: debatePanel, rollcallPanel: rollcallPanel, motionPanel: motionPanel,
    votePanel: votePanel, cabConsole: cabConsole, curVenue: curVenue
  };

  F['parl.speakers.add'] = function (ctx) {
    return {
      title: '加入发言名单',
      fields: [{ k: 'name', label: '发言人', type: 'text', required: true, wide: true, hint: '多人用顿号或逗号分隔' }],
      onSubmit: function (v) { return { cmd: 'parl.speakers.add', args: { venue: ctx.venue, name: v.name } }; }
    };
  };

  F['parl.yield'] = function (ctx) {
    var s = st(), p = s.parliaments[ctx.venue];
    var pend = (p.speakers || []).filter(function (x) { return !x.done; });
    return {
      title: '请下一位发言 · 让渡',
      fields: [
        { k: 'perMin', label: '发言时长（分钟）', type: 'number', value: 2, min: 0.5, step: 0.5, required: true },
        { k: 'yieldTo', label: '让渡给', type: 'select', value: 'chair',
          opts: C.YIELDS.map(function (y) { return { v: y.id, label: y.name }; }) },
        { k: 'toName', label: '受让渡代表', type: 'select', opts: [{ v: '', label: '不指定' }].concat(
          pend.slice(1).map(function (x) { return { v: x.name, label: x.name }; })) }
      ],
      okText: '开始发言',
      onSubmit: function (v) {
        return { cmd: 'parl.speakers.next', args: { venue: ctx.venue, perMin: v.perMin, yieldTo: v.yieldTo, toName: v.toName } };
      }
    };
  };

  F['cab.appoint'] = function (ctx) {
    return {
      title: '提请任免',
      fields: [
        { k: 'kind', label: '性质', type: 'select', value: 'appoint', opts: [{ v: 'appoint', label: '任命' }, { v: 'dismiss', label: '免职' }] },
        { k: 'person', label: '人选', type: 'text', required: true, wide: true },
        { k: 'role', label: '职务', type: 'text', required: true },
        { k: 'note', label: '说明', type: 'textarea', rows: 2, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'cab.appoint', args: { venue: ctx.venue, kind: v.kind, person: v.person, role: v.role, note: v.note } };
      }
    };
  };
})();
