/* =========================================================================
 * views-system.js —— 名册点名 / 议事规则 / 设置
 * ========================================================================= */
(function () {
  'use strict';
  var A = window.APP, C = window.CORE, V = window.VIEWS, F = window.APP.FORMS;
  var esc = A.esc, btn = A.btn, chip = A.chip, badge = A.badge, card = A.card, num = A.num;

  function st() { return A.S(); }
  var CHAMBER = { parliament: '议会', cabinet: '内阁', office: '机构' };

  /* ================================================ 名册与点名 ==== */
  V.roster = function (ctx) {
    var s = st();
    var vid = (ctx && ctx.venue) || A.local.venue || 'uk';
    var v = A.venue(vid);
    var p = s.parliaments[vid];
    var seats = (s.seats || []).filter(function (x) { return x.venue === vid; });
    var mem = {};
    var presentSet = {};
    if (p) {
      (p.members || []).forEach(function (m) { mem[m.userId] = m; presentSet[m.userId] = m.present; });
    }
    var present = Object.keys(presentSet).filter(function (k) { return presentSet[k]; }).length;
    var quorum = p ? Math.ceil((p.registered || 0) * (p.quorumRatio || 2 / 3)) : 0;

    var sw = '<div class="vswitch">' + C.VENUES.map(function (x) {
      return '<button class="vs' + (x.id === vid ? ' on' : '') + '" data-act="venue" data-id="' + x.id + '">' +
        x.flag + ' ' + esc(x.country) + '</button>';
    }).join('') + '</div>';

    var html = sw;

    if (p) {
      html += '<div class="stats">' +
        A.stat('应到 / 在册', '<b>' + seats.filter(function (x) { return x.chamber === 'parliament'; }).length + '</b> 人', '议会名册') +
        A.stat('出席', '<b class="' + (present >= quorum ? 'ok' : 'bad') + '">' + present + '</b> / ' + p.registered,
          '法定人数 ' + quorum + ' 人') +
        A.stat('议会总票权', num(p.totalWeight), '实质性表决基数') +
        A.stat('开会状态', ({ closed: '未开会', in_session: '开会中', suspended: '休会中', voting: '表决中', adjourned: '已延会' }[p.status] || p.status), '') +
        '</div>';
      html += '<div class="panel-row wrap">' +
        btn('全体出席并投票', 'roster.presentAll', { venue: vid, present: true, voting: true }, 'small primary') +
        btn('全体缺席', 'roster.presentAll', { venue: vid, present: false }, 'small ghost') +
        A.btnForm('＋ 添加议员', 'roster.add', { venue: vid, chamber: 'parliament' }, 'small') +
        A.btnForm('⇪ 粘贴导入名单', 'roster.import', { venue: vid, chamber: 'parliament' }, 'small') +
        '</div>';
    } else {
      var cab = s.cabinets[vid];
      var cabSeats = seats.filter(function (x) { return x.chamber === 'cabinet'; });
      html += '<div class="stats">' +
        A.stat('内阁成员', '<b>' + cabSeats.length + '</b> 人', '在任大臣') +
        A.stat('阁首', esc((A.byId(s.roster, cab.head) || {}).person || '—'), '') +
        A.stat('非内阁机构', '<b>' + seats.filter(function (x) { return x.chamber === 'office'; }).length + '</b> 人', '可列席内阁会议') +
        '</div>';
      html += '<div class="panel-row wrap">' +
        A.btnForm('＋ 添加内阁成员', 'roster.add', { venue: vid, chamber: 'cabinet' }, 'small primary') +
        A.btnForm('⇪ 粘贴导入名单', 'roster.import', { venue: vid, chamber: 'cabinet' }, 'small') +
        '</div>';
    }

    /* 名单表 */
    var rows = seats.slice().sort(function (a, b) {
      var o = { cabinet: 0, parliament: 1, office: 2 };
      return (o[a.chamber] - o[b.chamber]) || String(a.person).localeCompare(String(b.person), 'zh');
    });

    html += card('名册 <i class="cnt">' + rows.length + ' 人</i>',
      rows.length ? '<div class="table-wrap"><table class="tbl seats"><thead><tr>' +
        (p ? '<th style="width:64px">出席</th>' : '') +
        '<th>姓名</th><th>身份</th><th>院别</th><th>政党</th>' +
        (p ? '<th>票权</th>' : '') + '<th></th></tr></thead><tbody>' +
        rows.map(function (x) {
          var m = mem[x.userId];
          var party = (s.parties[vid] || []).filter(function (y) { return y.id === x.party; })[0];
          return '<tr class="' + (p && m && m.present ? 'present' : '') + '">' +
            (p ? '<td><span class="rc-seg">' + (function () {
              var mustV = (p.mustVote || []).indexOf(x.userId) >= 0;
              var stt = !(m && m.present) ? 0 : (mustV ? 2 : 1);
              return ['缺席', '出席', '投票'].map(function (t, i) {
                return '<button class="seg tiny' + (stt === i ? ' on' : '') + '" data-act="cmd" data-cmd="parl.attend.set" ' +
                  'data-args="' + A.A({ venue: vid, userId: x.userId, present: i > 0, voting: i === 2 }) + '">' + t + '</button>';
              }).join('');
            })() + '</span></td>' : '') +
            '<td><b>' + esc(x.person) + '</b></td>' +
            '<td>' + esc(x.title) + (x.lead ? ' ' + chip('阁首', 'amber') : '') + ' ' + (x.mp ? chip('议员', 'sky') : chip('官员', 'slate')) + '</td>' +
            '<td class="muted">' + esc(CHAMBER[x.chamber] || x.chamber) + '</td>' +
            '<td><span class="pdot" style="background:' + esc(party ? party.color : '#888') + '"></span>' +
            esc(party ? party.short : '—') + '</td>' +
            (p ? '<td><b>' + num(m ? m.weight : 0) + '</b></td>' : '') +
            '<td class="acts">' +
            '<button class="btn mini ghost" data-act="form" data-form="roster.edit" data-ctx="' + A.A({ id: x.id }) + '">改</button>' +
            '<button class="btn mini danger" data-act="cmd" data-cmd="roster.del" data-args="' + A.A({ id: x.id, venue: vid }) +
            '" data-confirm="从名册中移除该条目？">删</button>' +
            '</td></tr>';
        }).join('') + '</tbody></table></div>' : A.empty('无'),
      '');

    /* 政党席位 */
    var parties = s.parties[vid] || [];
    if (parties.length) {
      var total = parties.reduce(function (a, b) { return a + b.seats; }, 0);
      html += card('政党与席位',
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>政党</th><th>席位</th><th>占比</th><th></th></tr></thead><tbody>' +
        parties.map(function (pp) {
          return '<tr><td><span class="pdot" style="background:' + esc(pp.color) + '"></span><b>' + esc(pp.name) + '</b></td>' +
            '<td>' + pp.seats + '</td><td>' + A.bar(pp.seats / total * 100, pp.color) + '</td>' +
            '<td class="acts"><button class="btn mini" data-act="form" data-form="roster.party" data-ctx="' +
            A.A({ venue: vid, partyId: pp.id }) + '">改席位</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '');
    }
    return html;
  };

  /* ================================================== 规则 ==== */
  /* 存档与备份 */
  function saveCard(s) {
    var saves = s.saves || [], backups = s.backups || [];
    var body = '<div class="btnrow">' +
      '<button class="btn small primary" data-act="form" data-form="sys.save" data-ctx="{}">新建存档</button>' +
      '<button class="btn small" data-act="cmd" data-cmd="sys.undo" data-args="{}">撤销上一次操作</button>' +
      '</div>';
    body += '<div class="kv"><div><span>存档</span><b>' + saves.length + '</b></div>' +
      '<div><span>自动备份</span><b>' + backups.length + '</b></div></div>';
    var bkMap = { 'parl.open': '宣布开会', 'parl.adjourn': '延会', 'parl.suspend': '暂停' };
    function bkLabel(n) {
      var m = /^auto-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-(.+)\.json$/.exec(n);
      if (!m) return n.replace(/\.json$/, '');
      var cmd = String(m[7]).replace(/_/g, '.');
      var d = new Date();
      var today = String(d.getFullYear()) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
      var day = (m[1] + m[2] + m[3]) === today ? '今天' : (m[2] + '/' + m[3]);
      var label = bkMap[cmd] || cmd;
      if (!label || /^[.\-_]+$/.test(label)) label = '自动备份';
      return day + ' ' + m[4] + ':' + m[5] + ' · ' + label;
    }
    if (saves.length) {
      body += '<div class="plan"><div class="plan-h"><span>存档</span><b>' + saves.length + '</b></div>' +
        saves.map(function (n) {
          return '<div class="plan-i"><span class="pi-n"></span><span class="pi-name">' + esc(n.replace(/\.json$/, '')) + '</span>' +
            '<span class="pi-t"></span><span class="pi-ops">' +
            '<button class="btn mini" data-act="cmd" data-cmd="sys.load" data-args=\'' +
            JSON.stringify({ kind: 'save', name: n }) + '\'>读取</button></span></div>';
        }).join('') + '</div>';
    }
    if (backups.length) {
      body += '<div class="plan mt6"><div class="plan-h"><span>自动备份</span><b>' + backups.length +
        '</b><span class="dim">显示最近 6 份</span></div>' +
        backups.slice(0, 6).map(function (n, bi) {
          return '<div class="plan-i"><span class="pi-n">' + (bi + 1) + '</span><span class="pi-name">' + esc(bkLabel(n)) + '</span>' +
            '<span class="pi-t"></span><span class="pi-ops">' +
            '<button class="btn mini" data-act="cmd" data-cmd="sys.load" data-args=\'' +
            JSON.stringify({ kind: 'backup', name: n }) + '\'>恢复</button></span></div>';
        }).join('') + '</div>';
    }
    return card('存档与备份', body);
  }

  /* 新建存档表单（存档卡片使用） */
  F['sys.save'] = function (ctx) {
    return {
      title: '新建存档',
      fields: [
        { k: 'name', label: '存档名称', type: 'text', required: true, wide: true,
          value: '存档 ' + new Date().toLocaleString('zh-CN', { hour12: false }) }
      ],
      okText: '保存',
      onSubmit: function (v) {
        return { cmd: 'sys.save', args: { venue: (A.local && A.local.venue) || 'uk', name: v.name } };
      }
    };
  };

  V.rules = function () {
    var R = window.RULES;
    var q = A.local.ruleQ || '';
    var total = 0;
    var html = '<div class="rules-head">' +
      '<div><h2>' + esc(R.title.split('\n')[0]) + '</h2><p class="muted">' + esc(R.subtitle) + ' · 共 8 章 / 150 条</p></div>' +
      '<input class="f-input" id="ruleq" placeholder="搜索条款、关键词…" value="' + esc(q) + '">' +
      '</div>';

    html += '<div class="rules-wrap">';
    R.chapters.forEach(function (ch) {
      var arts = [];
      ch.sections.forEach(function (sec) {
        sec.articles.forEach(function (a) { arts.push({ sec: sec, a: a }); });
      });
      var hit = q ? arts.filter(function (x) {
        return (x.a.search || '').toLowerCase().indexOf(q.toLowerCase()) >= 0;
      }) : arts;
      if (!hit.length) return;
      total += hit.length;
      html += '<section class="chapter"><h3>' + esc(ch.label) + '</h3>';
      var lastSec = null;
      hit.forEach(function (x) {
        if (x.sec.label && x.sec.label !== lastSec) {
          html += '<h4 class="sect">' + esc(x.sec.label) + '</h4>';
          lastSec = x.sec.label;
        }
        html += '<article class="art" id="art-' + x.a.no + '">' +
          '<h5>' + esc(x.a.label) + (x.a.name ? '　' + esc(x.a.name) : '') + '</h5>' +
          '<div class="art-b">' + (x.a.text ? esc(x.a.text).replace(/\n/g, '<br>') : '') + '</div>' +
          (x.a.table ? '<table class="tbl sm"><thead><tr>' + x.a.table.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
            '</tr></thead><tbody>' + x.a.table.rows.map(function (r) {
              return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>';
            }).join('') + '</tbody></table>' : '') +
          '</article>';
      });
      html += '</section>';
    });
    if (q && !total) html += A.empty('没有匹配的条款');
    html += '</div>';

    setTimeout(function () {
      var el = document.getElementById('ruleq');
      if (el && !el._wired) {
        el._wired = true;
        el.addEventListener('input', function () {
          A.local.ruleQ = el.value;
          clearTimeout(el._t);
          el._t = setTimeout(function () { A.render(); }, 300);
        });
      }
    }, 0);
    return html;
  };

  /* ================================================== 设置 ==== */
  V.admin = function () {
    var s = st(), c = s.clock;
    var html = '';

    html += card('会议信息',
      '<div class="kv"><div><span>名称</span><b>' + esc(s.committee.name) + '</b></div>' +
      '<div><span>时间截点</span><b>' + esc(A.dlabel(s.committee.truncation)) + '</b></div>' +
      '<div><span>说明</span><b>' + esc(s.committee.announcement) + '</b></div></div>',
      A.btnForm('修改', 'admin.committee', {}, 'small'));

    html += card('时间轴与会期',
      '<div class="clockbig ' + (c.paused ? 'paused' : 'live') + '">' +
      '<div class="cb-d">' + esc(A.dlabel(c.date)) + '</div>' +
      '<div class="cb-l">第 ' + c.sessionNo + ' 会期 · 第 ' + c.round + ' 回合 · ' +
      (c.jump ? '时间跳跃至 ' + esc(c.jump.toLabel) : (c.paused ? '暂停' : '推进中')) + '</div></div>' +
      '<div class="btnrow wrap">' +
      (c.paused ? btn('恢复推进', 'clock.resume', {}, 'primary small') : btn('暂停时间轴', 'clock.pause', {}, 'small')) +
      A.btnForm('设置会内日期', 'clock.date', {}, 'small') +
      (c.jump ? btn('结束时间跳跃', 'clock.endjump', {}, 'danger small') : A.btnForm('发起时间跳跃', 'clock.jump', {}, 'small')) +
      A.btnForm('设置回合', 'clock.round', { round: c.round }, 'small') +
      A.btnForm('推进会期', 'clock.session', { sessionNo: c.sessionNo + 1 }, 'small') +
      '</div>');

    html += card('会议纪律 <i class="cnt">' + (s.discipline || []).length + '</i>',
      (s.discipline || []).length
        ? '<div class="feed">' + s.discipline.slice().reverse().map(function (d) {
          var lv = C.DISCIPLINE_LEVELS.filter(function (x) { return x.id === d.level; })[0] || { color: 'slate' };
          return '<div class="feed-item"><div class="fi-h">' + badge(d.levelName, lv.color) + ' <b>' + esc(d.userName) + '</b>　' + esc(d.reason) + '</div>' +
            '<div class="fi-m">' + esc(d.by) + ' · ' + A.mmdd(d.at) + '</div></div>';
        }).join('') + '</div>' : A.empty('无记录'),
      A.btnForm('＋ 记录纪律措施', 'admin.warn', {}, 'small'));

    html += card('数据与重置',
      '<div class="kv"><div><span>运行版本</span><b>' + esc(C.COMMITTEE.version) + '</b></div>' +
      '<div><span>状态版本</span><b>' + s.rev + '</b></div>' +
      '<div><span>名册人数</span><b>' + (s.rosters || s.seats || []).length + '</b></div></div>');

    html += card('运行日志 <i class="cnt">' + (s.log || []).length + '</i>',
      '<div class="timeline scroll">' + (s.log || []).slice().reverse().map(function (l) {
        return '<div class="tl-item"><span class="tl-t">' + A.hhmm(l.at) + '</span>' +
          '<span class="tl-x">' + esc(l.by) + '　' + esc(l.text) + '</span></div>';
      }).join('') + '</div>');
    return html;
  };

  /* ================================================== 表单 ==== */
  F['roster.add'] = function (ctx) {
    var s = st(), vid = ctx.venue;
    var parties = (s.parties[vid] || []).map(function (p) { return { v: p.id, label: p.name }; });
    return {
      title: '添加名册条目', subtitle: '姓名、政党、票权（留空按政党席位自动分配）',
      fields: [
        { k: 'name', label: '姓名', type: 'text', required: true, wide: true },
        { k: 'title', label: '身份 / 职务', type: 'text', placeholder: ctx.chamber === 'parliament' ? '议员' : '大臣' },
        { k: 'party', label: '政党', type: 'select', opts: [{ v: '', label: '无' }].concat(parties) },
        { k: 'weight', label: '固定票权（0 = 自动）', type: 'number', value: 0, min: 0 },
        { k: 'lead', label: '', type: 'checkbox', text: '本席为阁首（或党派领袖）' }
      ],
      onSubmit: function (v) {
        return { cmd: 'roster.add', args: {
          venue: vid, chamber: ctx.chamber, name: v.name, title: v.title,
          party: v.party || null, weight: Number(v.weight || 0), lead: v.lead
        } };
      }
    };
  };

  F['roster.import'] = function (ctx) {
    return {
      title: '粘贴导入名册', subtitle: '每行一人：姓名, 政党(可选), 票权(可选), 身份(可选)',
      size: 'wide',
      fields: [
        { k: 'text', label: '名单', type: 'textarea', rows: 12, required: true, wide: true,
          placeholder: '张三\n李四, uk_con\n王五, uk_lab, 0, 议员' },
      ],
      okText: '导入',
      onSubmit: function (v) { return { cmd: 'roster.import', args: { venue: ctx.venue, chamber: ctx.chamber, text: v.text } }; }
    };
  };

  F['roster.edit'] = function (ctx) {
    var s = st();
    var seat = A.byId(s.seats, ctx.id);
    if (!seat) return { title: '条目', fields: [], onSubmit: function () { return null; } };
    var parties = (s.parties[seat.venue] || []).map(function (p) { return { v: p.id, label: p.name }; });
    return {
      title: '修改名册条目',
      fields: [
        { k: 'person', label: '姓名', type: 'text', value: seat.person, required: true, wide: true },
        { k: 'title', label: '身份 / 职务', type: 'text', value: seat.title },
        { k: 'party', label: '政党', type: 'select', value: seat.party || '', opts: [{ v: '', label: '无' }].concat(parties) },
        { k: 'weight', label: '固定票权（0 = 自动）', type: 'number', value: seat.weight || 0, min: 0 },
        { k: 'lead', label: '', type: 'checkbox', text: '本席为阁首（或党派领袖）', value: !!seat.lead },
        { k: 'mp', label: '', type: 'checkbox', text: '具有议员身份（参与表决）', value: seat.mp !== false }
      ],
      onSubmit: function (v) {
        return { cmd: 'roster.seat', args: { id: seat.id, person: v.person, title: v.title, party: v.party, weight: Number(v.weight || 0), lead: v.lead } };
      }
    };
  };

  F['roster.party'] = function (ctx) {
    var s = st();
    var p = (s.parties[ctx.venue] || []).filter(function (x) { return x.id === ctx.partyId; })[0];
    return {
      title: '调整政党席位', subtitle: '议会总票权随之变化，实质性表决门槛按新基数重算（第二十七条、第五十九条）',
      fields: [{ k: 'seats', label: (p ? p.name : '政党') + ' 席位数', type: 'number', value: p ? p.seats : 0, min: 0, required: true }],
      onSubmit: function (v) { return { cmd: 'roster.party', args: { venue: ctx.venue, partyId: ctx.partyId, seats: Number(v.seats) } }; }
    };
  };

  F['admin.committee'] = function () {
    var s = st();
    return {
      title: '修改会议信息',
      fields: [
        { k: 'name', label: '委员会名称', type: 'text', value: s.committee.name, required: true, wide: true },
        { k: 'truncation', label: '时间截点', type: 'date', value: s.committee.truncation, required: true },
        { k: 'announcement', label: '会议公告', type: 'textarea', rows: 3, wide: true, value: s.committee.announcement }
      ],
      onSubmit: function (v) {
        return { cmd: 'committee.set', args: { name: v.name, truncation: v.truncation, announcement: v.announcement } };
      }
    };
  };

  F['admin.warn'] = function () {
    var s = st();
    return {
      title: '记录纪律措施', subtitle: '口头提醒、正式警告、暂停部分会内权利（第一百四十五条）',
      fields: [
        { k: 'userId', label: '对象', type: 'select', required: true,
          opts: (s.seats || []).map(function (x) { return { v: x.userId, label: x.person + '（' + x.title + '）' }; }) },
        { k: 'level', label: '措施', type: 'select', value: 'remind',
          opts: C.DISCIPLINE_LEVELS.map(function (x) { return { v: x.id, label: x.name }; }) },
        { k: 'reason', label: '事由', type: 'textarea', rows: 3, required: true, wide: true }
      ],
      onSubmit: function (v) { return { cmd: 'disc.warn', args: { userId: v.userId, level: v.level, reason: v.reason } }; }
    };
  };

  F['clock.date'] = function () {
    var s = st();
    return {
      title: '设置会内日期', subtitle: '各会场采用统一的时间轴（第十六条）',
      fields: [{ k: 'date', label: '会内日期', type: 'date', value: s.clock.date, required: true },
        { k: 'note', label: '说明', type: 'text', wide: true }],
      onSubmit: function (v) { return { cmd: 'clock.setdate', args: { date: v.date, note: v.note } }; }
    };
  };

  F['clock.jump'] = function () {
    var s = st();
    var d = new Date(s.clock.date);
    d.setMonth(d.getMonth() + 2);
    return {
      title: '发起时间跳跃', subtitle: '实施前须公布预定时间节点及长轴指令提交期限（第十六条、第十七条）',
      fields: [
        { k: 'toDate', label: '跳跃至（会内日期）', type: 'date', value: d.toISOString().slice(0, 10), required: true },
        { k: 'deadline', label: '长轴指令提交期限', type: 'text', placeholder: '如：本会期结束前' },
        { k: 'note', label: '跳跃说明', type: 'textarea', rows: 3, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'clock.jump', args: { toDate: v.toDate, deadline: v.deadline, note: v.note } };
      }
    };
  };

  F['clock.round'] = function (ctx) {
    return {
      title: '设置回合', subtitle: '各类常规行动及文件额度以回合为单位计算（第二十条）',
      fields: [{ k: 'round', label: '回合序号', type: 'number', value: ctx.round, min: 1, required: true }],
      onSubmit: function (v) { return { cmd: 'clock.round', args: { round: Number(v.round) } }; }
    };
  };

  F['clock.session'] = function (ctx) {
    return {
      title: '推进会期', subtitle: '会期指大会规定的各段会议时间，其开始与结束由学团宣布（第十九条）',
      fields: [{ k: 'sessionNo', label: '会期序号', type: 'number', value: ctx.sessionNo, min: 1, required: true }],
      onSubmit: function (v) { return { cmd: 'clock.session', args: { sessionNo: Number(v.sessionNo) } }; }
    };
  };

  /* 设置页追加存档卡片 */
  (function () {
    var orig = V.admin;
    V.admin = function () { return orig.apply(null, arguments) + saveCard(A.S()); };
  })();
})();
