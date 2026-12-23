/* =========================================================================
 * views-parliament.js —— 议事厅 / 动议 / 议案 / 表决与质询
 * ========================================================================= */
(function () {
  'use strict';
  var A = window.APP, C = window.CORE, V = window.VIEWS, F = window.APP.FORMS;
  var esc = A.esc, btn = A.btn, chip = A.chip, badge = A.badge, card = A.card, num = A.num;

  function st() { return A.S(); }

  /* -------------------------------------------------- 公共计算 ---- */
  function tallyOf(p, v) {
    var head = { for: 0, against: 0, abstain: 0 }, weight = { for: 0, against: 0, abstain: 0 }, cast = 0;
    (p.members || []).forEach(function (m) {
      var c = (v.ballots || {})[m.userId];
      if (!c) return;
      cast++;
      head[c] = (head[c] || 0) + 1;
      weight[c] = (weight[c] || 0) + m.weight;
    });
    weight.for = Math.round(weight.for * 100) / 100;
    weight.against = Math.round(weight.against * 100) / 100;
    weight.abstain = Math.round(weight.abstain * 100) / 100;
    return {
      head: head, weight: weight, cast: cast,
      present: (p.members || []).filter(function (m) { return m.present; }).length,
      registered: p.registered, totalWeight: p.totalWeight
    };
  }
  function judge(p, v) {
    var t = v.manual
      ? { head: v.manual.head, weight: v.manual.weight, cast: 0, present: t_present(p), registered: p.registered, totalWeight: p.totalWeight }
      : tallyOf(p, v);
    return { t: t, r: C.evaluateVote(v.cond, t) };
  }
  function t_present(p) { return (p.members || []).filter(function (m) { return m.present; }).length; }

  function myMember(p) {
    var m = A.me();
    if (!m) return null;
    return (p.members || []).filter(function (x) { return x.userId === m.id; })[0] || null;
  }

  var STATUS_LABEL = {
    closed: ['尚未开会', 'slate'], in_session: ['开会中', 'emerald'], suspended: ['休会中', 'amber'],
    voting: ['表决中', 'violet'], adjourned: ['已延会', 'slate']
  };
  var MOTION_STATUS = {
    pending: ['待议长处理', 'amber'], seconded: ['已附议', 'sky'], accepted: ['已受理', 'indigo'],
    voting: ['表决中', 'violet'], passed: ['通过', 'emerald'], failed: ['未通过', 'rose'],
    rejected: ['不予受理', 'slate'], withdrawn: ['已撤回', 'slate']
  };

  /* ================================================== 议事厅 ==== */
  V.floor = function (ctx) {
    var s = st(), vid = ctx.venue, p = s.parliaments[vid];
    if (!p) return A.empty('本会场不设议会');
    var chair = A.isChair(vid);
    var me = A.me();
    var mine = myMember(p);
    var present = (p.members || []).filter(function (m) { return m.present; }).length;
    var registered = p.registered || 0;
    var quorum = Math.ceil(registered * (p.quorumRatio || 2 / 3));
    var enough = present >= quorum;
    var sl = STATUS_LABEL[p.status] || [p.status, 'slate'];

    /* --- 指挥条 --- */
    var ctrl = '';
    if (chair) {
      ctrl = '<div class="btnrow">' +
        (p.status === 'closed' || p.status === 'adjourned'
          ? btn('宣布开会', 'parl.open', { venue: vid, note: '' }, 'primary')
          : p.status === 'in_session'
            ? btn('宣布休会', 'parl.suspend', { venue: vid, note: '例行休会' }) + btn('宣布延会', 'parl.adjourn', { venue: vid, note: '延会' }, 'ghost')
            : btn('宣布复会', 'parl.resume', { venue: vid, note: '复会' }, 'primary')) +
        A.btnForm('调整议程', 'parl.agenda', { venue: vid }) +
        btn('重新点名', 'parl.attend.reset', { venue: vid }, 'ghost', '清空本次点名记录？') +
        '</div>';
    }

    var html = '';

    /* --- 状态 --- */
    html += '<div class="stats">' +
      A.stat('会议状态', '<span class="b ' + sl[1] + '">' + sl[0] + '</span>', esc(p.note || '')) +
      A.stat('出席议员', present + ' <span class="of">/ ' + registered + '</span>',
        enough ? '<span class="ok">已达到法定人数</span>' : '<span class="bad">法定人数 ' + quorum + ' 人</span>',
        enough ? 'ok' : 'bad') +
      A.stat('议会总票权', num(p.totalWeight), '实质性表决以总票权为基数（第五十九条）') +
      A.stat('辩论', p.debate ? (p.debate.form === 'open' ? '自由辩论' : '主持辩论') : '无',
        p.debate ? esc(p.debate.topic) : '可动议开展辩论') +
      '</div>';

    html += '<div class="panel-row">' + ctrl + '</div>';

    /* --- 我的状态 --- */
    if (mine) {
      html += '<div class="mebar' + (mine.present ? ' on' : '') + '">' +
        (mine.present
          ? '<span>已出席 · 票权 <b>' + num(mine.weight) + '</b></span>'
          : '<span>未出席</span>' +
          btn('签到出席', 'parl.attend.self', { venue: vid }, 'primary')) +
        '</div>';
    }

    /* --- 点名 --- */
    var attBody = '<div class="attend-grid">' + (p.members || []).map(function (m) {
      var clickable = chair ? ' data-act="cmd" data-cmd="parl.attend.set" data-args="' +
        A.A({ venue: vid, userId: m.userId, present: !m.present }) + '"' : '';
      return '<div class="att' + (m.present ? ' on' : '') + '"' + clickable + '>' +
        '<div class="att-n">' + esc(m.person) + '</div>' +
        '<div class="att-t">' + esc(m.title) + '</div>' +
        '<div class="att-b"><span class="pdot" style="background:' + esc(m.partyColor) + '"></span>' +
        esc(m.partyShort) + ' · 票权 ' + num(m.weight) + '</div>' +
        (m.present ? '<i class="att-ok">出席</i>' : '<i class="att-no">缺席</i>') +
        '</div>';
    }).join('') + '</div>';
    html += card('点名与出席情况', attBody,
      '');

    /* --- 议程 --- */
    var agBody = (p.agenda || []).length ? '<ol class="agenda">' + p.agenda.map(function (a, i) {
      return '<li class="' + (a.done ? 'done' : '') + '">' +
        '<span class="ag-n">' + (i + 1) + '</span><span class="ag-t">' + esc(a.text) + '</span>' +
        (chair ? '<button class="mini ghost" data-act="cmd" data-cmd="parl.agenda.done" data-args="' +
          A.A({ venue: vid, id: a.id }) + '">' + (a.done ? '恢复' : '标记完成') + '</button>' : '') +
        '</li>';
    }).join('') + '</ol>' : A.empty('尚未公布议程');
    html += card('议程', agBody);

    /* --- 辩论 --- */
    html += card('辩论', debateHTML(s, vid, p, chair, mine),
      chair && !p.debate ? A.btnForm('直接开始辩论', 'debate.plan', { venue: vid }) : '');

    /* --- 插话 --- */
    if ((p.interjections || []).length) {
      html += card('插话申请', '<div class="feed">' + p.interjections.slice(-8).reverse().map(function (ij) {
        return '<div class="feed-item"><div class="fi-h"><b>' + esc(ij.name) + '</b>：' + esc(ij.text) + '</div>' +
          '<div class="fi-m">' + A.mmdd(ij.at) + ' · ' +
          ({ pending: '待议长许可', granted: '已许可', denied: '未获许可' }[ij.status] || ij.status) +
          (chair && ij.status === 'pending'
            ? ' ' + btn('许可', 'parl.interject.grant', { venue: vid, id: ij.id, approve: true }, 'mini primary') +
            btn('驳回', 'parl.interject.grant', { venue: vid, id: ij.id, approve: false }, 'mini ghost')
            : '') +
          '</div></div>';
      }).join('') + '</div>');
    }

    /* --- 议长记录 --- */
    html += card('议事记录', (p.speakerLog || []).length
      ? '<div class="timeline">' + p.speakerLog.slice().reverse().slice(0, 40).map(function (x) {
        return '<div class="tl-item"><span class="tl-t">' + A.hhmm(x.at) + '</span><span class="tl-x">' + esc(x.text) + '</span></div>';
      }).join('') + '</div>'
      : A.empty('暂无记录'));

    /* --- 问题与裁决 --- */
    html += pointsCard(s, vid, chair, mine);

    return html;
  };

  /* ---------------------------------------------- 问题与裁决 ---- */
  function pointsCard(s, vid, chair, mine) {
    var pts = (s.points || []).filter(function (x) { return !x.venue || x.venue === vid; }).slice().reverse();
    var body;
    if (!pts.length) {
      body = A.empty('无');
    } else {
      body = '<div class="points">' + pts.map(function (p) {
        var stt = { pending: ['待裁决', 'amber'], ruled: ['已裁决', 'emerald'], reviewed: ['已复核', 'sky'] }[p.status] || [p.status, 'slate'];
        var isOrder = p.kind === 'order';
        var acts = '';
        var okToRule = isOrder ? (chair || A.role() === 'dh') : A.isIpc();
        if (p.status === 'pending' && okToRule) {
          acts += '<button class="btn mini primary" data-act="form" data-form="point.rule" data-ctx="' + A.A({ id: p.id }) + '">作出裁决</button>';
        }
        if (p.status === 'ruled' && A.me() && p.by === A.me().id) {
          acts += '<button class="btn mini ghost" data-act="form" data-form="point.appeal" data-ctx="' + A.A({ id: p.id }) + '">提请复核</button>';
        }
        if (p.appeal && p.appeal.status === 'pending' && (A.role() === 'dh' || A.role() === 'staff')) {
          acts += '<button class="btn mini primary" data-act="form" data-form="point.review" data-ctx="' + A.A({ id: p.id }) + '">复核</button>';
        }
        return '<div class="pt"><div class="pt-h"><span class="pt-no">#' + p.no + '</span>' +
          chip(isOrder ? '程序性问题' : '实质性问题', isOrder ? 'sky' : 'violet') +
          badge(stt[0], stt[1]) +
          '<span class="muted">' + esc(p.byName) + ' · ' + A.mmdd(p.at) + '</span>' +
          (acts ? '<span class="pt-a">' + acts + '</span>' : '') + '</div>' +
          '<div class="pt-q">' + esc(p.text) + '</div>' +
          (p.ruling ? '<div class="pt-r"><span class="pr-by">裁决 · ' + esc(p.ruling.by) + '</span><div>' + esc(p.ruling.text) + '</div>' +
            (p.ruling.action ? '<div class="muted sm">处置：' + esc(p.ruling.action) + '</div>' : '') + '</div>' : '') +
          (p.appeal ? '<div class="pt-ap"><span class="pa-by">复核申请</span><div>' + esc(p.appeal.reason) + '</div>' +
            (p.appeal.status !== 'pending' ? '<div class="muted sm">结论：' + (p.appeal.status === 'uphold' ? '维持原裁决' : '变更原裁决') + '</div>'
              : '') + '</div>' : '') +
          '</div>';
      }).join('') + '</div>';
    }
    return card('问题与裁决 <i class="cnt">' + pts.length + '</i>', body,
      A.btnForm('程序性问题', 'point.raise', { kind: 'order', venue: vid }, 'small') +
      A.btnForm('实质性问题', 'point.raise', { kind: 'substance', venue: vid }, 'small'));
  }


  function debateHTML(s, vid, p, chair, mine) {
    var d = p.debate;
    if (!d) {
      return '<div class="empty-soft">无进行中的辩论</div>';
    }
    var cur = d.speaker ? A.byId(s.roster, d.speaker) : null;
    var html = '<div class="debate">' +
      '<div class="db-head"><div class="db-type">' + (d.form === 'open' ? '自由辩论' : '主持辩论') + '</div>' +
      '<div class="db-topic">' + esc(d.topic) + '</div></div>' +
      '<div class="db-clocks">' +
      '<div class="clock"><span class="cl">辩论剩余</span><b data-until="' + esc(d.endsAt) + '">--:--</b></div>' +
      (d.form === 'moderated' ? '<div class="clock"><span class="cl">单次发言</span><b>' + A.dur(d.perSec) + '</b></div>' : '') +
      '<div class="clock"><span class="cl">当前发言</span><b>' + (cur ? esc(cur.name) : '—') + '</b></div>' +
      '</div>';

    html += '<div class="db-actions">';
    if (chair) {
      html += btn('指定下一位', 'parl.debate.next', { venue: vid }, 'primary');
      html += btn('延长 5 分钟', 'parl.debate.extend', { venue: vid, extraMin: 5 });
      html += btn('终结辩论', 'parl.debate.end', { venue: vid }, 'ghost', '宣布终结当前辩论？');
    } else if (mine && mine.present) {
      html += btn('申请发言', 'parl.debate.request', { venue: vid }, 'primary');
      html += A.btnForm('申请插话', 'parl.interject', { venue: vid });
    }
    html += '</div>';

    if ((d.queue || []).length) {
      html += '<div class="queue"><span class="q-l">发言队列</span>' + d.queue.map(function (q) {
        return '<span class="q-i">' + esc(q.name) + '</span>';
      }).join('') + '</div>';
    }
    if ((d.log || []).length) {
      html += '<div class="db-log">' + d.log.slice().reverse().slice(0, 20).map(function (l) {
        return '<div class="tl-item"><span class="tl-t">' + A.hhmm(l.at) + '</span><span class="tl-x">' + esc(l.text) + '</span></div>';
      }).join('') + '</div>';
    }
    return html + '</div>';
  }

  /* ==================================================== 动议 ==== */


  function motionCard(s, vid, p, m, chair, mine) {
    var type = C.MOTION_ALL.filter(function (x) { return x.id === m.type; })[0] || { name: m.type, cond: {}, cat: 'procedural' };
    var cat = C.MOTION_CATS[m.cat] || { name: '', color: 'slate' };
    var stt = MOTION_STATUS[m.status] || [m.status, 'slate'];
    var live = judge(p, { cond: type.cond, ballots: {}, manual: null });
    var d = m.detail || {};
    var vote = m.voteId ? A.byId(p.votes, m.voteId) : null;

    var h = '<article class="card motion ' + (m.status) + '">' +
      '<header class="card-h"><h3>' + esc(type.name) +
      (m.title && m.title !== type.name ? '　<span class="mt">' + esc(m.title) + '</span>' : '') + '</h3>' +
      '<div class="card-a">' + chip(cat.name, cat.color) + badge(stt[0], stt[1]) +
      '<span class="mno">#' + m.no + '</span></div></header>' +
      '<div class="card-b">';

    h += '<div class="meta-row"><span>提案人 <b>' + esc(m.proposerName) + '</b></span>' +
      '<span>附议 <b>' + (m.seconds || []).length + '</b> 人' +
      ((m.seconds || []).length ? '（' + (m.seconds || []).map(function (id) {
        var u = A.byId(s.roster, id); return esc(u ? u.name : '');
      }).join('、') + '）' : '') + '</span>' +
      '<span>' + A.mmdd(m.at) + '</span></div>';

    var dks = Object.keys(d).filter(function (k) { return d[k] !== '' && d[k] != null; });
    if (dks.length) {
      h += '<div class="kv compact">' + dks.map(function (k) {
        var labels = {
          topic: '辩论事项', totalMin: '总时长(分)', perMin: '单次发言(分)', extraMin: '延长(分)',
          target: '对象', policy: '政策内容', billId: '关涉议案', decreeId: '法令', until: '休会至', text: '内容'
        };
        var val = d[k];
        if (k === 'billId') { var b = A.byId(p.bills, val); val = b ? b.title : val; }
        if (k === 'motionKind') val = val === 'confidence' ? '信任动议' : '不信任动议';
        return '<div><span>' + esc(labels[k] || k) + '</span><b>' + esc(val) + '</b></div>';
      }).join('') + '</div>';
    }

    /* 通过条件 */
    var condInfo = C.evaluateVote(type.cond, live.t);
    h += '<div class="cond">' + chip('通过条件', 'slate') + ' ' + esc(A.condText(type.cond)) +
      ' <span class="muted">· 按当前出席 ' + live.t.present + ' 人 / 在册 ' + live.t.registered +
      ' 人 / 总票权 ' + num(live.t.totalWeight) + ' 计算，门槛 ' +
      (type.cond.rule === 'unanimous' ? '无异议' : num(condInfo.threshold)) + '</span></div>';

    if (m.chairNote) h += '<div class="note-line">议长批注：' + esc(m.chairNote) + '</div>';

    /* 结果 */
    if (m.result) {
      h += '<div class="result ' + (m.result.passed ? 'pass' : 'fail') + '">' +
        (m.result.passed ? '✔ 通过' : '✘ 未通过') + '　' + esc(m.result.formula || '') +
        (m.result.note ? '　<span class="muted">' + esc(m.result.note) + '</span>' : '') + '</div>';
    }

    /* 表决中 */
    if (vote && vote.status === 'open') {
      h += voteWidget(s, vid, p, vote, chair, mine);
    }

    /* 操作 */
    var acts = [];
    if (['pending', 'seconded', 'accepted'].indexOf(m.status) >= 0) {
      if (mine && mine.proposer !== m.proposer && m.proposer !== (A.me() || {}).id &&
        (m.seconds || []).indexOf((A.me() || {}).id) < 0 && mine.present) {
        acts.push(btn('附议', 'motion.second', { venue: vid, id: m.id }, 'small'));
      }
      if (chair) {
        if (m.status === 'pending' || m.status === 'seconded' || m.status === 'accepted') {
          acts.push(btn('受理', 'motion.accept', { venue: vid, id: m.id }, 'small primary'));
      acts.push(btn('代附议', 'motion.accept', { venue: vid, id: m.id, force: true }, 'small'));
          acts.push(btn('裁定不予受理', 'motion.reject', { venue: vid, id: m.id, note: '不符合议事规则' }, 'small ghost'));
          if (type.cond.rule === 'unanimous' || type.cond.rule === 'unanimous_or_majority') {
            acts.push(btn('无异议通过', 'motion.consent', { venue: vid, id: m.id }, 'small'));
          }
          acts.push(btn('开始表决', 'motion.openvote', { venue: vid, id: m.id, method: 'voice' }, 'small primary'));
        }
      }
      if (A.me() && m.proposer === A.me().id) {
        acts.push(btn('撤回动议', 'motion.withdraw', { venue: vid, id: m.id }, 'small ghost'));
      }
    }
    if (acts.length) h += '<div class="btnrow end">' + acts.join('') + '</div>';

    return h + '</div></article>';
  }

  /* ================================================== 表决卡 ==== */
  function voteWidget(s, vid, p, v, chair, mine) {
    var j = judge(p, v);
    var t = j.t, r = j.r;
    var isWeight = v.basis === 'weight';
    var my = (v.ballots || {})[A.me() ? A.me().id : ''];
    var canVote = mine && mine.present && v.status === 'open';

    var h = '<div class="votebox' + (v.status === 'open' ? ' live' : '') + '">' +
      '<div class="vb-head">' +
      chip('计票依据：' + r.basisLabel, isWeight ? 'amber' : 'sky') +
      chip(v.manual ? '口头表决' : (v.method === 'division' ? '常规表决' : '口头表决'), 'slate') +
      '<span class="vb-res ' + (r.passed ? 'pass' : 'fail') + '">' +
      (v.status === 'open' ? (r.passed ? '当前通过' : '当前未达门槛') : (r.passed ? '已通过' : '未通过')) +
      '</span></div>';

    if (v.status === 'open' && canVote) {
      h += '<div class="ballots">' + [['for', '赞成', 'emerald'], ['against', '反对', 'rose'], ['abstain', '弃权', 'slate']].map(function (x) {
        return '<button class="ballot ' + x[2] + (my === x[0] ? ' on' : '') +
          '" data-act="cmd" data-cmd="vote.cast" data-args="' + A.A({ venue: vid, voteId: v.id, choice: x[0] }) + '">' +
          x[1] + '</button>';
      }).join('') + '</div>';
    }

    function row(label, fo, ag, ab, total) {
      var pctF = total ? (fo / total * 100) : 0, pctA = total ? (ag / total * 100) : 0;
      return '<div class="tally-row"><span class="tr-l">' + label + '</span>' +
        '<div class="tr-bars"><i class="f" style="width:' + pctF + '%"></i><i class="a" style="width:' + pctA + '%"></i></div>' +
        '<span class="tr-v"><b class="c-for">' + num(fo) + '</b> / <b class="c-against">' + num(ag) + '</b> / ' + num(ab) + '</span></div>';
    }
    var headTotal = t.head.for + t.head.against + t.head.abstain;
    var weightTotal = t.weight.for + t.weight.against + t.weight.abstain;
    h += '<div class="tallies">' +
      row('出席人数', t.head.for, t.head.against, t.head.abstain, headTotal) +
      row('所持票权', t.weight.for, t.weight.against, t.weight.abstain, weightTotal) +
      '</div>';

    h += '<div class="vb-foot">' + esc(r.formula) + '　<b>' + esc(r.note || '') + '</b>' +
      '　<span class="muted">已投票 ' + t.cast + ' 人</span></div>';

    /* 唱名 / 分区计票：由主持人逐人记录（第六十条） */
    if (v.status === 'open' && chair) {
      var pres = (p.members || []).filter(function (m) { return m.present; });
      h += '<details class="rollcall"><summary>唱名计票（逐人记录，共 ' + pres.length + ' 位出席议员）</summary>' +
        '<div class="rc-list">' + pres.map(function (m) {
          var cur = (v.ballots || {})[m.userId];
          return '<div class="rc-row"><span class="rc-n">' + esc(m.person) +
            '<i>' + num(m.weight) + '</i></span>' +
            ['for', 'against', 'abstain'].map(function (k) {
              return '<button class="rc-b ' + k + (cur === k ? ' on' : '') + '" data-act="cmd" data-cmd="vote.cast" ' +
                'data-args="' + A.A({ venue: vid, voteId: v.id, choice: k, asUserId: m.userId }) + '">' +
                ({ for: '赞成', against: '反对', abstain: '弃权' })[k] + '</button>';
            }).join('') + '</div>';
        }).join('') + '</div></details>';
    }

    if (v.status === 'open' && chair) {
      h += '<div class="btnrow end">' +
        btn('结束表决并宣布结果', 'vote.close', { venue: vid, voteId: v.id }, 'primary') +
        A.btnForm('录入口头表决结果', 'vote.manual', { venue: vid, voteId: v.id }) +
        '</div>';
    }
    return h + '</div>';
  }
  window.APP.voteWidget = voteWidget;
  window.APP.voteTally = tallyOf;

  /* ==================================================== 议案 ==== */
  var STAGES = [
    ['submitted', '已提交'], ['distributed', '已分发'], ['consultation', '正式磋商'],
    ['scrutiny', '正式审议'], ['final', '最终表决'], ['passed', '通过']
  ];

  V.bills = function (ctx) {
    var s = st(), vid = ctx.venue, p = s.parliaments[vid];
    if (!p) return A.empty('本会场不设议会');
    var chair = A.isChair(vid);
    var mine = myMember(p);
    var focusId = A.local.billFocus;
    var active = focusId ? A.byId(p.bills, focusId) : (p.activeBillId ? A.byId(p.bills, p.activeBillId) : null);

    var html = '<div class="panel-row">' +
      (p.status === 'in_session' ? A.btnForm('＋ 提交议案', 'bill.new', { venue: vid }, 'primary') : '') +
      '</div>';

    if (active) html += billDetail(s, vid, p, active, chair, mine);

    html += '<h2 class="sec-h">全部议案 <i>' + p.bills.length + '</i></h2>';
    if (!p.bills.length) html += A.empty('尚无议案');
    else {
      html += '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>编号</th><th>名称</th><th>类型</th><th>提案人</th><th>修正案</th><th>阶段</th><th>状态</th><th></th>' +
        '</tr></thead><tbody>' + p.bills.slice().reverse().map(function (b) {
          var stg = (STAGES.filter(function (x) { return x[0] === b.stage; })[0] || [b.stage, b.stage])[1];
          var bst = {
            submitted: ['待分发', 'slate'], distributed: ['待提请审议', 'sky'], active: ['审议中', 'violet'],
            suspended: ['暂停审议', 'amber'], final: ['表决中', 'violet'], passed: ['已通过', 'emerald'],
            rejected: ['未通过', 'rose'], withdrawn: ['已撤回', 'slate'], assent_refused: ['未获批准', 'rose'],
            assent: ['已批准', 'emerald']
          }[b.status] || [b.status, 'slate'];
          return '<tr><td class="mono">' + b.no + '</td><td><b>' + esc(b.title) + '</b></td>' +
            '<td>' + (b.kind === 'government' ? '政府' : '私人议员') + '</td>' +
            '<td>' + esc(b.proposerName) + '</td><td>' + (b.amendments || []).length + '</td>' +
            '<td>' + esc(stg) + '</td><td>' + badge(bst[0], bst[1]) + '</td>' +
            '<td><button class="btn mini" data-act="billfocus" data-id="' + esc(b.id) + '">查看</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    return html;
  };

  function billDetail(s, vid, p, b, chair, mine) {
    var stgIdx = STAGES.map(function (x) { return x[0]; }).indexOf(b.stage);
    var h = '<article class="card bill">' +
      '<header class="card-h"><h3>' + esc(b.title) + '</h3><div class="card-a">' +
      chip(b.kind === 'government' ? '政府议案' : '私人议员议案', b.kind === 'government' ? 'amber' : 'sky') +
      badge('当前审议', 'violet') + '</div></header><div class="card-b">';

    h += '<div class="meta-row"><span>提案人 <b>' + esc(b.proposerName) + '</b></span>' +
      ((b.sponsors || []).length ? '<span>共同提案人 <b>' + esc((b.sponsors || []).join('、')) + '</b></span>' : '') +
      '<span>' + A.mmdd(b.at) + '</span></div>';

    /* 阶段条 */
    h += '<div class="stepper">' + STAGES.map(function (x, i) {
      return '<div class="step' + (i < stgIdx ? ' done' : '') + (i === stgIdx ? ' now' : '') + '">' +
        '<i></i><span>' + x[1] + '</span></div>';
    }).join('') + '</div>';

    if (b.preamble) h += '<div class="preamble">' + esc(b.preamble) + '</div>';

    /* 条文 */
    h += '<ol class="clauses">' + (b.clauses || []).map(function (c) {
      var ams = (b.amendments || []).filter(function (a) { return a.status !== 'failed' && a.target && String(a.target).indexOf(String(c.no)) >= 0; });
      return '<li><div class="cl-t">' + esc(c.text) + '</div>' +
        (ams.length ? '<div class="cl-am">' + ams.map(function (a) {
          return '<div class="am ' + a.status + '">修正：' + esc(a.text) +
            ' <i>' + ({ accepted: '已纳入', passed: '表决通过', pending: '待定内容', objected: '有异议', voting: '表决中' }[a.status] || a.status) + '</i></div>';
        }).join('') + '</div>' : '') + '</li>';
    }).join('') + '</ol>';

    /* 修正案 */
    var ams = b.amendments || [];
    if (ams.length) {
      var ordered = amendOrder(b);
      h += '<h4 class="sub-h">修正案与再修正案 <i>' + ams.length + '</i>' +
        (ordered.next ? '　<span class="dim sm">按第五十一条，下一项应表决：<b>' + esc(ordered.next.target) + '</b></span>' : '') +
        '</h4><div class="amlist">' +
        ordered.list.map(function (x) {
          var a = x.a;
          var stt = {
            accepted: ['无异议纳入', 'emerald'], passed: ['表决通过', 'emerald'],
            pending: ['置于括号待定', 'amber'], objected: ['有异议', 'rose'],
            failed: ['未通过', 'rose'], voting: ['表决中', 'violet']
          }[a.status] || [a.status, 'slate'];
          var acts = '';
          if (chair && a.status === 'objected') {
            acts = btn('无异议纳入', 'bill.amend.consent', { venue: vid, id: b.id, amendId: a.id }, 'mini') +
              btn('列为待定', 'bill.amend.pending', { venue: vid, id: b.id, amendId: a.id }, 'mini ghost') +
              btn('付诸表决', 'bill.amend.vote', { venue: vid, id: b.id, amendId: a.id }, 'mini primary');
          }
          return '<div class="am-row"><span class="am-seq">' + x.seq + '</span>' +
            '<span class="am-k">' + (a.kind === 'subamendment' ? '再修正案' : '修正案') + '</span>' +
            '<span class="am-target">' + esc(a.target) + '</span>' +
            '<span class="am-text">' + esc(a.text) + '</span>' +
            '<span class="am-by">' + esc(a.proposerName) + '</span>' +
            badge(stt[0], stt[1]) + '<span class="am-acts">' + acts + '</span></div>' +
            (x.void ? '<div class="am-void">依第五十一条（三），该项因前项通过而失去效力，不再付诸表决。</div>' : '');
        }).join('') + '</div>';
    }

    /* 待定内容 */
    if ((b.pending || []).length) {
      h += '<div class="pending-box">尚有 ' + b.pending.length + ' 项修正案待处理</div>';
    }

    /* 表决投票 */
    if (b.finalVote) {
      var v = A.byId(p.votes, b.finalVote);
      if (v) h += voteWidget(s, vid, p, v, chair, mine);
    }

    /* 批准 */
    if (b.assent) h += '<div class="result ' + (b.assent.result === 'refused' ? 'fail' : 'pass') + '">批准程序（IPC 模拟）：' +
      (b.assent.result === 'refused' ? '不予批准' : '已批准') + '　' + esc(b.assent.note || '') + '</div>';

    /* 操作 */
    var acts = [];
    if (chair) {
      if (b.stage === 'submitted') acts.push(btn('经审核后分发', 'bill.distribute', { venue: vid, id: b.id }, 'small primary'));
      if (b.stage === 'distributed') acts.push(btn('进入正式磋商', 'bill.stage', { venue: vid, id: b.id, stage: 'consultation' }, 'small primary'));
      if (b.stage === 'consultation') acts.push(btn('结束磋商 → 正式审议', 'bill.stage', { venue: vid, id: b.id, stage: 'scrutiny' }, 'small primary'));
      if (b.stage === 'scrutiny') acts.push(btn('确认文本 → 最终表决', 'bill.stage', { venue: vid, id: b.id, stage: 'final' }, 'small primary'));
    }
    if (mine && mine.present && ['consultation', 'scrutiny'].indexOf(b.stage) >= 0) {
      acts.push(A.btnForm('＋ 提出修正案', 'bill.amend', { venue: vid, id: b.id }));
    }
    if (A.isIpc() && b.status === 'passed' && !b.assent) {
      acts.push(A.btnForm('模拟批准程序', 'bill.assent', { venue: vid, id: b.id }));
    }
    if ((A.me() && b.proposer === A.me().id) || chair) {
      if (['submitted', 'distributed', 'consultation', 'scrutiny'].indexOf(b.stage) >= 0)
        acts.push(btn('撤回议案', 'bill.withdraw', { venue: vid, id: b.id }, 'small ghost', '确定撤回该议案？'));
    }
    if (acts.length) h += '<div class="btnrow end">' + acts.join('') + '</div>';

    return h + '</div></article>';
  }

  /* 第五十一条：修正案的表决顺序
     （一）再修正案先于其所针对的修正案；
     （二）针对同一事项的多项修正案，依提出的先后顺序；
     （三）一项修正案的通过必然导致另一项失去效力时，后一修正案不再付诸表决；
     （四）全部修正案须先于议案整体付诸表决。 */
  function amendOrder(b) {
    var ams = (b.amendments || []).filter(function (a) {
      return ['objected', 'voting', 'failed', 'passed', 'accepted'].indexOf(a.status) >= 0;
    });
    var sorted = ams.slice().sort(function (x, y) {
      var xs = x.kind === 'subamendment' ? 0 : 1;
      var ys = y.kind === 'subamendment' ? 0 : 1;
      if (xs !== ys) return xs - ys;
      return String(x.at).localeCompare(String(y.at));
    });
    var list = [];
    var next = null;
    var passedTargets = {};
    sorted.forEach(function (a) {
      var voided = false;
      /* 同一事项若已有修正案通过，则后续同事项修正案失去效力 */
      if (a.status !== 'passed' && a.status !== 'accepted' && passedTargets[a.target]) voided = true;
      if (a.status === 'passed' || a.status === 'accepted') passedTargets[a.target] = true;
      list.push({ a: a, void: voided, seq: list.length + 1 });
      if (!next && !voided && a.status === 'objected') next = a;
    });
    return { list: list, next: next };
  }

  /* ============================================ 表决与质询 ==== */

  function questionCard(s, vid, p, q, chair) {
    var me = A.me();
    var h = '<article class="card q"><div class="card-b">' +
      '<div class="q-head"><span class="q-no">质询 #' + q.no + '</span>' +
      '<span class="q-from">' + esc(q.fromName) + ' → <b>' + esc(q.target) + '</b></span>' +
      '<span class="muted">' + A.mmdd(q.at) + '</span></div>' +
      '<div class="q-text">' + esc(q.text) + '</div>';
    if (q.answer) {
      h += '<div class="q-ans"><span class="qa-by">答复 · ' + esc(q.answer.by) + '</span>' +
        '<div>' + esc(q.answer.text) + '</div>' +
        (q.answer.restricted ? '<div class="muted">涉及保密事项，限制答复内容：' + esc(q.answer.reason || '') + '</div>' : '') + '</div>';
    } else {
      h += '<div class="q-wait">待答复' +
        (chair || A.isCabinetMember(vid) ? ' ' + A.btnForm('作出答复', 'q.answer', { venue: vid, id: q.id }) : '') + '</div>';
    }
    if (q.followup) {
      h += '<div class="q-fu"><span class="qa-by">补充质询</span><div>' + esc(q.followup.text) + '</div></div>';
      if (q.followupAnswer) {
        h += '<div class="q-ans"><span class="qa-by">答复 · ' + esc(q.followupAnswer.by) + '</span><div>' + esc(q.followupAnswer.text) + '</div></div>';
      } else if (chair || A.isCabinetMember(vid)) {
        h += '<div class="q-wait">' + A.btnForm('答复补充质询', 'q.followupAnswer', { venue: vid, id: q.id }) + '</div>';
      }
    } else if (q.answer && me && q.from === me.id) {
      h += '<div class="q-wait">' + A.btnForm('提出补充质询（限一次）', 'q.followup', { venue: vid, id: q.id }) + '</div>';
    }
    return h + '</div></article>';
  }

  /* =========================================== 参考资料 ==== */
  function orderRef() {
    var order = [
      '紧急休会', '信任与不信任动议', '废止行政法令动议', '政策批准动议',
      '提请审议、恢复审议、修正案、分段表决及毋庸辩论', '终结辩论、暂停审议',
      '主持辩论、自由辩论及延长辩论', '常规休会'
    ];
    return '<details class="ref"><summary>动议处理顺序与通过条件（第三十九、四十条）</summary><div class="ref-b">' +
      '<div class="ref-col"><h4>多项动议同时提出时的处理顺序</h4><ol class="ord">' +
      order.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="ref-col"><h4>动议通过条件</h4><table class="tbl sm"><thead><tr><th>动议事项</th><th>通过条件</th></tr></thead><tbody>' +
      C.MOTION_TABLE.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
      '</tbody></table></div></div></details>';
  }

  /* ==================================================== 表单 ==== */
  F['parl.agenda'] = function (ctx) {
    var s = st(), p = s.parliaments[ctx.venue];
    return {
      title: '调整议程', subtitle: '议会会议依次进行点名、议程公布、口头质询及主要事务审议（第二十八条）',
      size: 'wide',
      fields: [{
        k: 'items', label: '议程项目（每行一项）', type: 'textarea', rows: 8, wide: true,
        value: (p.agenda || []).map(function (a) { return a.text; }).join('\n')
      }],
      onSubmit: function (v) {
        return { cmd: 'parl.agenda.set', args: { venue: ctx.venue, items: String(v.items).split('\n').filter(function (x) { return x.trim(); }) } };
      }
    };
  };

  F['parl.debate.start'] = function (ctx) {
    return {
      title: '开始辩论', subtitle: '第三十二条',
      fields: [
        { k: 'form', label: '辩论形式', type: 'select', value: 'moderated', rebuild: true, opts: [
          { v: 'moderated', label: '主持辩论（议长依次指定议员发言）' }, { v: 'open', label: '自由辩论（议员自行申请发言）' }] },
        { k: 'topic', label: '辩论事项', type: 'text', required: true, wide: true },
        { k: 'totalMin', label: '辩论总时长（分钟）', type: 'number', value: 10, min: 1 },
        { k: 'perMin', label: '单次发言时长（分钟）', type: 'number', value: 2, min: 1, showIf: function (v) { return v.form === 'moderated'; } }
      ],
      onSubmit: function (v) {
        return { cmd: 'parl.debate.start', args: { venue: ctx.venue, form: v.form, topic: v.topic, totalMin: v.totalMin, perMin: v.perMin } };
      }
    };
  };

  F['parl.interject'] = function (ctx) {
    return {
      title: '申请插话', subtitle: '就正在进行的发言作简短质疑或补充，须经议长许可（第三十四条）',
      fields: [{ k: 'text', label: '插话内容', type: 'textarea', rows: 3, required: true, wide: true }],
      onSubmit: function (v) { return { cmd: 'parl.interject.request', args: { venue: ctx.venue, text: v.text } }; }
    };
  };

  F['vote.manual'] = function (ctx) {
    return {
      title: '录入口头表决结果', subtitle: '口头表决结果无法确定时须进行常规表决；实质性表决须清点各方所持票权（第六十条）',
      fields: [
        { k: 'for', label: '赞成人数', type: 'number', value: 0, min: 0 },
        { k: 'against', label: '反对人数', type: 'number', value: 0, min: 0 },
        { k: 'abstain', label: '弃权人数', type: 'number', value: 0, min: 0 },
        { k: 'wfor', label: '赞成票权', type: 'number', value: 0, min: 0 },
        { k: 'wagainst', label: '反对票权', type: 'number', value: 0, min: 0 },
        { k: 'wabstain', label: '弃权票权', type: 'number', value: 0, min: 0 }
      ],
      onSubmit: function (v) {
        return { cmd: 'vote.manual', args: { venue: ctx.venue, voteId: ctx.voteId, for: v.for, against: v.against, abstain: v.abstain, wfor: v.wfor, wagainst: v.wagainst, wabstain: v.wabstain } };
      }
    };
  };

  F['bill.amend'] = function (ctx) {
    var s = st(), p = s.parliaments[ctx.venue], b = A.byId(p.bills, ctx.id);
    return {
      title: '提出修正案', subtitle: '对议案文本提出的修改、删减或增补意见为修正案（第四十七条）',
      fields: [
        { k: 'kind', label: '类型', type: 'select', value: 'amendment', opts: [
          { v: 'amendment', label: '修正案' }, { v: 'sub', label: '再修正案' }] },
        { k: 'target', label: '修正位置', type: 'text', required: true, placeholder: '如：第 2 条' },
        { k: 'text', label: '修正内容', type: 'textarea', rows: 4, required: true, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'bill.amend', args: { venue: ctx.venue, id: ctx.id, kind: v.kind, target: v.target, text: v.text } };
      }
    };
  };

  F['bill.assent'] = function (ctx) {
    var s = st(), p = s.parliaments[ctx.venue], b = A.byId(p.bills, ctx.id);
    return {
      title: '模拟批准程序', subtitle: '未设置代表席位的议院、国家元首及其他有关机构所履行的批准程序由 IPC 模拟（第五十六条）',
      fields: [
        { k: 'result', label: '结果', type: 'select', value: 'granted', opts: [
          { v: 'granted', label: '予以批准' }, { v: 'refused', label: '不予批准' }] },
        { k: 'note', label: '说明', type: 'textarea', rows: 3, wide: true }
      ],
      onSubmit: function (v) { return { cmd: 'bill.assent', args: { venue: ctx.venue, id: ctx.id, result: v.result, note: v.note } }; }
    };
  };

  F['q.ask'] = function (ctx) {
    var s = st(), vid = ctx.venue;
    var cab = s.cabinets[vid];
    var targets = [{ v: '内阁', label: '内阁（整体）' }];
    (s.seats || []).filter(function (x) { return x.venue === vid && x.chamber === 'cabinet'; })
      .forEach(function (x) { targets.push({ v: x.title + ' ' + x.person, label: x.title + ' · ' + x.person }); });
    return {
      title: '提出口头质询', subtitle: '议员可向阁首及各部门大臣提出与其职权相关的问题（第三十条）',
      fields: [
        { k: 'target', label: '质询对象', type: 'select', opts: targets },
        { k: 'text', label: '质询内容', type: 'textarea', rows: 4, required: true, wide: true }
      ],
      onSubmit: function (v) { return { cmd: 'q.ask', args: { venue: vid, target: v.target, text: v.text } }; }
    };
  };

  F['q.answer'] = function (ctx) {
    return {
      title: '作出答复', subtitle: '被质询者须作出答复；涉及保密事项时，可说明理由并限制答复内容（第三十条）',
      fields: [
        { k: 'text', label: '答复内容', type: 'textarea', rows: 4, required: true, wide: true },
        { k: 'restricted', label: '', type: 'checkbox', text: '涉及保密事项，限制答复内容' },
        { k: 'reason', label: '保密理由', type: 'text', wide: true, showIf: function (v) { return !!v.restricted; } }
      ],
      onSubmit: function (v) {
        return { cmd: 'q.answer', args: { venue: ctx.venue, id: ctx.id, text: v.text, restricted: v.restricted, reason: v.reason } };
      }
    };
  };

  F['q.followup'] = function (ctx) {
    return {
      title: '补充质询', subtitle: '质询者可就答复提出一次补充质询（第三十条）',
      fields: [{ k: 'text', label: '补充质询内容', type: 'textarea', rows: 3, required: true, wide: true }],
      onSubmit: function (v) { return { cmd: 'q.followup', args: { venue: ctx.venue, id: ctx.id, text: v.text } }; }
    };
  };

  F['q.followupAnswer'] = function (ctx) {
    return {
      title: '答复补充质询',
      fields: [{ k: 'text', label: '答复内容', type: 'textarea', rows: 3, required: true, wide: true }],
      onSubmit: function (v) { return { cmd: 'q.followupAnswer', args: { venue: ctx.venue, id: ctx.id, text: v.text } }; }
    };
  };

  /* ---- 问题与裁决 ---- */
  F['point.raise'] = function (ctx) {
    return {
      title: ctx.kind === 'order' ? '提出程序性问题' : '提出实质性问题',
      subtitle: ctx.kind === 'order'
        ? 'Point of Order：针对议事程序、规则适用及会场秩序提出的问题（第一百三十九条）'
        : 'Point of Substance：针对历史事实、角色职权、行动权限及推演结果提出的问题（第一百三十九条）',
      fields: [
        { k: 'text', label: '问题内容', type: 'textarea', rows: 4, required: true, wide: true },
      ],
      onSubmit: function (v) {
        return { cmd: 'point.raise', args: { kind: ctx.kind, venue: ctx.venue, text: v.text } };
      }
    };
  };

  F['point.rule'] = function (ctx) {
    var s = st(), p = A.byId(s.points, ctx.id);
    return {
      title: '作出裁决',
      subtitle: p ? (p.kind === 'order' ? '程序性问题由会议主持人或驻场学团裁决（第一百四十条）' : '实质性问题由驻场学团转交 IPC 裁决') : '',
      fields: [
        { k: 'ruling', label: '裁决内容', type: 'textarea', rows: 4, required: true, wide: true },
        { k: 'action', label: '处置措施', type: 'text', wide: true, placeholder: '如：恢复原议事程序 / 要求代表修正发言' }
      ],
      onSubmit: function (v) { return { cmd: 'point.rule', args: { id: ctx.id, ruling: v.ruling, action: v.action } }; }
    };
  };

  F['point.appeal'] = function (ctx) {
    return {
      title: '提请学团复核',
      subtitle: '代表对裁决存在异议时，可提请学团复核并说明异议事项及理由；复核期间原裁决继续有效（第一百四十一条）',
      fields: [{ k: 'reason', label: '异议事项及理由', type: 'textarea', rows: 4, required: true, wide: true }],
      onSubmit: function (v) { return { cmd: 'point.appeal', args: { id: ctx.id, reason: v.reason } }; }
    };
  };

  F['point.review'] = function (ctx) {
    return {
      title: '复核裁决',
      fields: [
        { k: 'decision', label: '复核结论', type: 'select', value: 'uphold', opts: [
          { v: 'uphold', label: '维持原裁决' }, { v: 'revise', label: '变更原裁决' }] },
        { k: 'note', label: '说明', type: 'textarea', rows: 3, wide: true }
      ],
      onSubmit: function (v) { return { cmd: 'point.review', args: { id: ctx.id, decision: v.decision, note: v.note } }; }
    };
  };
})();

;
