/* =========================================================================
 * views-cabinet.js —— 内阁会议 / 会议文件 / 席位
 * ========================================================================= */
(function () {
  'use strict';
  var A = window.APP, C = window.CORE, V = window.VIEWS, F = window.APP.FORMS;
  var esc = A.esc, btn = A.btn, chip = A.chip, badge = A.badge, card = A.card, num = A.num;

  function st() { return A.S(); }

  /* ================================================== 内阁会议 ==== */
  V.cabinet = function (ctx) {
    var s = st(), vid = ctx.venue, c = s.cabinets[vid];
    if (!c) return A.empty('无此内阁');
    var chair = A.isChair(vid);
    var me = A.me();
    var isHead = me && me.id === c.head;
    var meeting = c.meeting && c.status === 'meeting';
    var seats = (s.seats || []).filter(function (x) { return x.venue === vid; });
    var cabSeats = seats.filter(function (x) { return x.chamber === 'cabinet'; });
    var offSeats = seats.filter(function (x) { return x.chamber === 'office'; });
    var v = A.venue(vid);

    var html = '<div class="stats">' +
      A.stat('内阁状态', meeting ? '<span class="b amber">内阁会议中</span>' : '<span class="b slate">日常办公</span>',
        meeting ? '日常办公及常规指令提交暂行停止' : '各成员可自行开展部门事务') +
      A.stat('阁首', esc((A.byId(s.roster, c.head) || {}).name || '—'), esc(v.headTitle) + ' · 召集并主持内阁会议') +
      A.stat('内阁成员', cabSeats.length + ' 人', '非内阁主官 ' + offSeats.length + ' 人可列席') +
      A.stat('会议状态', meeting ? (c.meeting.mode === 'open' ? '自由辩论' : c.meeting.mode === 'moderated' ? '有主持磋商' : '未设定磋商形式') : '—',
        meeting ? '议题 ' + ((c.meeting.items || []).length) + ' · 决议 ' + ((c.meeting.resolutions || []).length) : '') +
      '</div>';

    if (meeting) {
      html += '<div class="panel-row wrap">' +
        (chair ? btn('宣布会议结束', 'cab.close', { venue: vid }, 'ghost', '宣布结束内阁会议，恢复日常办公？') : '') +
        (chair ? '<span class="sep"></span>' : '') +
        (chair ? btn('有主持磋商', 'cab.mode', { venue: vid, mode: 'moderated' }, 'small') : '') +
        (chair ? btn('自由辩论', 'cab.mode', { venue: vid, mode: 'open' }, 'small') : '') +
        '</div>';
    } else {
      html += '<div class="panel-row">' +
        (chair ? A.btnForm('召集内阁会议', 'cab.open', { venue: vid }, 'primary') : '') +
        '<span class="muted"></span></div>';
    }

    if (meeting) {
      html += card('会议议程', '<ol class="agenda">' + (c.meeting.agenda || []).map(function (a, i) {
        return '<li><span class="ag-n">' + (i + 1) + '</span><span class="ag-t">' + esc(a.text) + '</span></li>';
      }).join('') + '</ol>');

      var items = c.meeting.items || [];
      html += card('待议事项 <i class="cnt">' + items.length + '</i>',
        items.length ? '<div class="items">' + items.map(function (it) {
          var ds = (c.meeting.discussions || []).filter(function (d) { return d.itemId === it.id; });
          return '<div class="item">' +
            '<div class="it-h"><span class="it-no">议题 ' + it.no + '</span><b>' + esc(it.title) + '</b>' +
            (it.kind === 'cross' ? chip('跨部门', 'amber') : chip('单部门', 'sky')) +
            '<span class="muted">提出：' + esc(it.presenter) + '</span></div>' +
            (it.background ? '<div class="it-b">' + esc(it.background) + '</div>' : '') +
            (ds.length ? '<div class="it-d">' + ds.map(function (d) {
              return '<div class="sp"><b>' + esc(d.name) + '</b><span>' + esc(d.text) + '</span><i>' + A.hhmm(d.at) + '</i></div>';
            }).join('') + '</div>' : '') +
            '<div class="composer small" data-composer="item:' + it.id + '" data-cmd="cab.speak" data-args="' +
            A.A({ venue: vid, itemId: it.id }) + '"><textarea rows="2" placeholder="就该议题发言…"></textarea>' +
            '<button class="btn mini primary" data-send>发言</button></div>' +
            '</div>';
        }).join('') + '</div>' : A.empty('尚无待议事项'),
        A.btnForm('＋ 新增待议事项', 'cab.item', { venue: vid }));

      var res = c.meeting.resolutions || [];
      html += card('会议决议 <i class="cnt">' + res.length + '</i>',
        res.length ? res.map(function (r) {
          var stt = { draft: ['草拟中', 'slate'], approving: ['征询同意中', 'amber'], agreed: ['已通过', 'emerald'], rejected: ['已否决', 'rose'] }[r.status] || [r.status, 'slate'];
          return '<div class="res"><div class="res-h"><b>' + esc(r.title) + '</b>' + badge(stt[0], stt[1]) + '</div>' +
            (r.text ? '<div class="res-b">' + esc(r.text) + '</div>' : '') +
            '<div class="res-m">提案：' + esc(r.proposerName) + ' · 同意 ' + (r.approvals || []).length + ' 人' +
            ((r.approvals || []).length ? '（' + (r.approvals || []).map(function (id) {
              var u = A.byId(s.roster, id); return esc(u ? u.name : '');
            }).join('、') + '）' : '') +
            (r.headApproved ? ' · <b class="ok">阁首已批准</b>' : '') + '</div>' +
            '<div class="btnrow">' +
            (A.isCabinetMember(vid) ? btn('同意', 'cab.res.approve', { venue: vid, id: r.id }, 'mini') : '') +
            (isHead || chair ? btn('阁首批准', 'cab.res.head', { venue: vid, id: r.id, approve: true }, 'mini primary', '确认阁首批准该决议？') : '') +
            (isHead || chair ? btn('否决', 'cab.res.head', { venue: vid, id: r.id, approve: false }, 'mini ghost') : '') +
            '</div></div>';
        }).join('') : A.empty('尚无决议'),
        A.btnForm('＋ 形成决议', 'cab.res', { venue: vid }));

      html += card('会议讨论',
        '<div class="feed">' + (c.meeting.discussions || []).map(function (d) {
          return '<div class="feed-item"><div class="fi-h"><b>' + esc(d.name) + '</b>　' + esc(d.text) + '</div>' +
            '<div class="fi-m">' + A.hhmm(d.at) + '</div></div>';
        }).join('') + '</div>' +
        '<div class="composer" data-composer="cab:' + vid + '" data-cmd="cab.speak" data-args="' + A.A({ venue: vid }) + '">' +
        '<textarea rows="2" placeholder="发言…（跨部门事务须经内阁会议讨论决定）"></textarea>' +
        '<button class="btn primary" data-send>发言</button></div>');
    } else {
      html += card('内阁分工',
        '<div class="grid3">' + cabSeats.map(function (x) {
          return '<div class="seat-card"><div class="sc-t">' + esc(x.title) + '</div>' +
            '<div class="sc-p">' + esc(x.person) + (x.reg ? ' <em class="reg">' + esc(x.reg.name) + '</em>' : '') + '</div>' +
            '</div>';
        }).join('') + '</div>');
      if (offSeats.length) {
        html += card('非内阁机构（受内阁统一领导，可列席内阁会议）',
          '<div class="grid3">' + offSeats.map(function (x) {
            return '<div class="seat-card off"><div class="sc-t">' + esc(x.title) + '</div>' +
              '<div class="sc-p">' + esc(x.person) + (x.reg ? ' <em class="reg">' + esc(x.reg.name) + '</em>' : '') + '</div></div>';
          }).join('') + '</div>');
      }
    }

    if ((c.history || []).length) {
      html += card('内阁记录', '<div class="timeline">' + c.history.slice().reverse().map(function (h) {
        return '<div class="tl-item"><span class="tl-t">' + A.hhmm(h.at) + '</span><span class="tl-x">' + esc(h.text) + '</span></div>';
      }).join('') + '</div>');
    }
    return html;
  };

  /* ============================================== 会议文件 ==== */
  V.documents = function (ctx) {
    var s = st(), vid = ctx.venue;
    var docs = (s.docs || []).filter(function (d) { return d.venue === vid; });
    var chair = A.isChair(vid);
    var canReview = chair || A.can('doc.review');

    var groups = [
      { key: 'parliament', title: '议会文件', kinds: ['bill', 'amendment', 'resolution'] },
      { key: 'exec', title: '行政文件', kinds: ['decree'] },
      { key: 'diplo', title: '外交文件', kinds: ['treaty', 'communique'] },
      { key: 'speech', title: '言论类文件', kinds: ['statement', 'note'] },
      { key: 'record', title: '会议记录与裁决', kinds: ['minutes', 'ruling_doc'] }
    ];

    var html = '<div class="panel-row wrap">' +
      A.btnForm('议案', 'bill.new', { venue: vid }, 'small') +
      A.btnForm('议会决议', 'doc.new', { venue: vid, kind: 'resolution' }, 'small') +
      A.btnForm('行政法令', 'doc.new', { venue: vid, kind: 'decree' }, 'small') +
      A.btnForm('条约协定', 'doc.new', { venue: vid, kind: 'treaty' }, 'small') +
      A.btnForm('联合公报', 'doc.new', { venue: vid, kind: 'communique' }, 'small') +
      A.btnForm('声明公告', 'doc.new', { venue: vid, kind: 'statement' }, 'small') +
      A.btnForm('照会', 'doc.new', { venue: vid, kind: 'note' }, 'small') +
      (chair || A.role() === 'dh' ? A.btnForm('生成会议纪要', 'minutes.build', { venue: vid }, 'small primary') : '') +
      '</div>' +
      '';

    /* 待办提示 */
    var pending = docs.filter(function (d) { return d.status === 'submitted'; });
    if (pending.length) {
      html += '<div class="alertbar">有 <b>' + pending.length + '</b> 份文件待审核' +
        (canReview ? '' : '（等待议长或驻场学团处理）') + '</div>';
    }

    if (!docs.length) return html + A.empty('本会场尚无会议文件');

    groups.forEach(function (g) {
      var list = docs.filter(function (d) { return g.kinds.indexOf(d.kind) >= 0; });
      if (!list.length) return;
      html += '<h2 class="sec-h">' + g.title + ' <i>' + list.length + '</i></h2>';
      html += '<div class="doclist">' + list.slice().reverse().map(function (d) {
        return docCard(s, d, canReview, chair);
      }).join('') + '</div>';
    });

    return html;
  };

  var FLOW_STAGE = { draft: 0, submitted: 1, returned: 1, accepted: 2, distributed: 3, archived: 4, rejected: 1 };

  function docCard(s, d, canReview, chair) {
    var kd = C.DOC_KINDS[d.kind] || { name: d.kind, icon: '' };
    var stt = C.DOC_STATUS[d.status] || { name: d.status, color: 'slate' };
    var stage = FLOW_STAGE[d.status] != null ? FLOW_STAGE[d.status] : 1;
    var mine = A.me() && d.from === A.me().id;

    var acts = '';
    if (d.status === 'submitted' && canReview) {
      acts += '<button class="btn mini primary" data-act="form" data-form="doc.review" data-ctx="' +
        A.A({ id: d.id, mode: 'forward' }) + '">核准</button>';
      acts += '<button class="btn mini ghost" data-act="form" data-form="doc.review" data-ctx="' +
        A.A({ id: d.id, mode: 'return' }) + '">退回修改</button>';
    }
    if (d.status === 'accepted' && canReview) {
      acts += btn('分发', 'doc.distribute', { id: d.id }, 'mini primary');
    }
    if (d.status === 'distributed' && canReview) {
      acts += btn('归档', 'doc.archive', { id: d.id }, 'mini ghost');
    }
    if (mine && ['draft', 'submitted', 'returned'].indexOf(d.status) >= 0) {
      acts += '<button class="btn mini" data-act="form" data-form="doc.edit" data-ctx="' + A.A({ id: d.id }) + '">修改</button>';
      acts += btn('撤回', 'doc.withdraw', { id: d.id }, 'mini ghost');
    }
    if (d.relatedBill) {
      var b = A.byId(s.parliaments[d.venue] ? s.parliaments[d.venue].bills : [], d.relatedBill);
      if (b) acts += '<button class="btn mini ghost" data-act="go" data-href="' + esc(d.venue) + '/bills">关联议案</button>';
    }

    return '<article class="doc">' +
      '<div class="doc-h"><span class="doc-kind">' + esc(kd.name) + '</span>' +
      '<b class="doc-t">' + esc(d.title) + '</b>' + badge(stt.name, stt.color) +
      '<span class="doc-no">' + esc(d.no) + '</span></div>' +
      '<div class="flow">' + C.MEETING_FLOW.map(function (f, i) {
        return '<span class="flow-s' + (i <= stage ? ' on' : '') + '">' + f.name + '</span>';
      }).join('<i class="flow-a">›</i>') + '</div>' +
      '<div class="doc-m"><span>提交：' + esc(d.fromName) + '</span><span>' + A.mmdd(d.at) + '</span>' +
      (d.subkind ? '<span>' + esc(d.subkind) + '</span>' : '') + '</div>' +
      (d.body ? '<div class="doc-b">' + esc(String(d.body).slice(0, 200)) + '</div>' : '') +
      ((d.reviews || []).length ? '<div class="doc-rv">审核：' + esc(d.reviews[d.reviews.length - 1].by) + ' · ' +
        ({ forward: '核准', return: '退回修改', reject: '不予受理' }[d.reviews[d.reviews.length - 1].decision] || '') +
        (d.reviews[d.reviews.length - 1].note ? '　' + esc(d.reviews[d.reviews.length - 1].note) : '') + '</div>' : '') +
      '<div class="doc-a"><button class="btn mini" data-act="doc" data-id="' + esc(d.id) + '">查看全文</button>' + acts + '</div>' +
      '</article>';
  }

  /* 文件详情 */
  V['_doc'] = function (d) {
    var kd = C.DOC_KINDS[d.kind] || { name: d.kind, desc: '' };
    var stt = C.DOC_STATUS[d.status] || { name: d.status };
    var labels = A.DOC_META_LABELS;
    var h = '<div class="docview">' +
      '<div class="dv-top"><span class="doc-kind">' + esc(kd.name) + '</span>' +
      '<span class="doc-no">' + esc(d.no) + '</span>' + badge(stt.name, (C.DOC_STATUS[d.status] || {}).color) + '</div>' +
      '<h2 class="dv-title">' + esc(d.title) + '</h2>' +
      '<div class="dv-meta"><span>' + esc(d.fromName) + '</span><span>' + esc(A.cname(d.venue)) + '</span>' +
      '<span>' + A.mmdd(d.at) + '</span></div>';
    var mk = Object.keys(d.meta || {}).filter(function (k) { return d.meta[k]; });
    if (mk.length) {
      h += '<div class="kv">' + mk.map(function (k) {
        return '<div><span>' + esc(labels[k] || k) + '</span><b>' + esc(d.meta[k]) + '</b></div>';
      }).join('') + '</div>';
    }
    if (d.body) h += '<div class="dv-body">' + esc(d.body) + '</div>';
    if ((d.reviews || []).length) {
      h += '<h4 class="sub-h">审核记录</h4><div class="timeline">' + d.reviews.map(function (r) {
        return '<div class="tl-item"><span class="tl-t">' + A.hhmm(r.at) + '</span><span class="tl-x">' +
          esc(r.by) + ' · ' + ({ forward: '核准', return: '退回修改', reject: '不予受理' }[r.decision] || r.decision) +
          (r.note ? '：' + esc(r.note) : '') + '</span></div>';
      }).join('') + '</div>';
    }
    h += '</div>';
    A.openInfo('文件详情', h, 'wide');
  };

  /* ================================================== 表单 ==== */
  F['cab.open'] = function (ctx) {
    var vid = ctx.venue;
    return {
      title: '召集内阁会议', subtitle: '内阁会议由阁首召集；会议召开期间各内阁成员原则上均须出席，日常办公及常规指令提交暂行停止（第八十条、第八十一条）',
      fields: [
        { k: 'agenda', label: '会议议程（每行一项）', type: 'textarea', rows: 6, wide: true,
          value: (C.SEED_AGENDA[vid] || []).join('\n') }
      ],
      okText: '召集会议',
      onSubmit: function (v) {
        return [
          { cmd: 'cab.open', args: { venue: vid, agenda: String(v.agenda).split('\n').filter(function (x) { return x.trim(); }) } },
          { nav: vid + '/cabinet' }
        ];
      }
    };
  };

  F['cab.item'] = function (ctx) {
    return {
      title: '新增待议事项',
      fields: [
        { k: 'title', label: '议题名称', type: 'text', required: true, wide: true },
        { k: 'presenter', label: '介绍人', type: 'text', placeholder: '默认本人' },
        { k: 'kind', label: '事务性质', type: 'select', value: 'cross', opts: [
          { v: 'cross', label: '跨部门事务（须经内阁会议讨论决定）' },
          { v: 'single', label: '单部门事务' }] },
        { k: 'background', label: '事项说明与处理方案', type: 'textarea', rows: 4, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'cab.item.add', args: { venue: ctx.venue, title: v.title, presenter: v.presenter, kind: v.kind, background: v.background } };
      }
    };
  };

  F['cab.res'] = function (ctx) {
    var s = st(), c = s.cabinets[ctx.venue];
    var items = (c.meeting && c.meeting.items) || [];
    return {
      title: '形成决议', subtitle: '跨部门行政事务的决策须取得所有相关部门大臣的同意，并经阁首批准（第八十五条）',
      fields: [
        { k: 'title', label: '决议名称', type: 'text', required: true, wide: true },
        { k: 'itemId', label: '关涉议题', type: 'select', opts: [{ v: '', label: '不指定' }].concat(
          items.map(function (i) { return { v: i.id, label: '议题 ' + i.no + '：' + i.title }; })) },
        { k: 'text', label: '决议内容', type: 'textarea', rows: 5, required: true, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'cab.res', args: { venue: ctx.venue, title: v.title, text: v.text, itemId: v.itemId || null } };
      }
    };
  };

  F['cab.decree'] = function (ctx) {
    return {
      title: '发布行政法令', subtitle: '政府可依既有法律授权制定行政法令；依法属于议会职权的事项须经议会审议（第七十五条）',
      fields: [
        { k: 'title', label: '法令名称', type: 'text', required: true, wide: true },
        { k: 'basis', label: '法律授权依据', type: 'text', wide: true },
        { k: 'text', label: '法令内容', type: 'textarea', rows: 5, required: true, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'cab.decree', args: { venue: ctx.venue, title: v.title, text: v.text, basis: v.basis } };
      }
    };
  };

  F['roster.seat'] = function (ctx) {
    var s = st();
    var seat = A.byId(s.seats, ctx.id);
    if (!seat) return { title: '席位', fields: [], onSubmit: function () { return null; } };
    var parties = (s.parties[seat.venue] || []).map(function (p) { return { v: p.id, label: p.name }; });
    return {
      title: '编辑席位',
      fields: [
        { k: 'title', label: '职务', type: 'text', value: seat.title, required: true, wide: true },
        { k: 'person', label: '历史人物', type: 'text', value: seat.person, required: true },
        { k: 'party', label: '政党', type: 'select', value: seat.party || '', opts: [{ v: '', label: '无' }].concat(parties) },
        { k: 'weight', label: '固定票权（0 表示按政党席位自动分配）', type: 'number', value: seat.weight || 0, min: 0 },
        { k: 'lead', label: '', type: 'checkbox', text: '本席为阁首（或党派领袖）', value: !!seat.lead }
      ],
      onSubmit: function (v) {
        return { cmd: 'roster.seat', args: { id: seat.id, title: v.title, person: v.person, party: v.party, weight: Number(v.weight || 0), lead: v.lead } };
      }
    };
  };

  F['roster.party'] = function (ctx) {
    var s = st();
    var p = (s.parties[ctx.venue] || []).filter(function (x) { return x.id === ctx.partyId; })[0];
    return {
      title: '调整政党席位', subtitle: '议员所持议会票权依各政党历史议会席位及本委员会席位设置分配（第二十七条）',
      fields: [{ k: 'seats', label: (p ? p.name : '政党') + ' 席位数', type: 'number', value: p ? p.seats : 0, min: 0, required: true }],
      onSubmit: function (v) { return { cmd: 'roster.party', args: { venue: ctx.venue, partyId: ctx.partyId, seats: Number(v.seats) } }; }
    };
  };

  F['doc.review'] = function (ctx) {
    var forwarding = ctx.mode === 'forward';
    return {
      title: forwarding ? '核准会议文件' : '退回修改',
      subtitle: '驻场学团负责审查文件的格式、提交权限及审批程序，可要求代表作出必要修改或补充说明（第一百三十条）',
      fields: [
        { k: 'decision', label: '审核结论', type: 'select', value: forwarding ? 'forward' : 'return',
          opts: [
            { v: 'forward', label: '格式与程序合规，予以核准' },
            { v: 'return', label: '退回代表修改或补充说明' },
            { v: 'reject', label: '不予受理' }
          ] },
        { k: 'note', label: '审核意见', type: 'textarea', rows: 3, wide: true }
      ],
      onSubmit: function (v) { return { cmd: 'doc.review', args: { id: ctx.id, decision: v.decision, note: v.note } }; }
    };
  };

  /* ------------------------------------------- 会议纪要生成 ---- */
  function buildMinutes(s, vid) {
    var v = A.venue(vid);
    var p = s.parliaments[vid];
    var cab = s.cabinets[vid];
    var L = [];
    L.push('【会议纪要】' + v.name);
    L.push('地点：' + v.place + '（' + v.capital + '）');
    L.push('会期：第 ' + s.clock.sessionNo + ' 会期 · 第 ' + s.clock.round + ' 回合　会内日期：' + A.dlabel(s.clock.date));
    L.push('');

    if (p) {
      var present = (p.members || []).filter(function (m) { return m.present; });
      var quorum = Math.ceil((p.registered || 0) * (p.quorumRatio || 2 / 3));
      L.push('一、出席情况');
      L.push('　应到 ' + p.registered + ' 人，实到 ' + present.length + ' 人，法定人数 ' + quorum + ' 人（' +
        (present.length >= quorum ? '已达到' : '未达到') + '）。');
      L.push('　出席：' + (present.map(function (m) { return m.person + '（' + m.title + '）'; }).join('、') || '无'));
      L.push('');
      L.push('二、议程');
      (p.agenda || []).forEach(function (a, i) {
        L.push('　' + (i + 1) + '. ' + a.text + (a.done ? '（已完成）' : ''));
      });
      if (!(p.agenda || []).length) L.push('　（未公布议程）');
      L.push('');

      var doneMotions = (p.motions || []).filter(function (m) { return ['passed', 'failed'].indexOf(m.status) >= 0; });
      L.push('三、动议与表决结果');
      if (!doneMotions.length) L.push('　本次会议未对动议作出表决。');
      doneMotions.forEach(function (m) {
        var type = (C.MOTION_ALL.filter(function (x) { return x.id === m.type; })[0] || {}).name || m.type;
        L.push('　· ' + type + '「' + m.title + '」：' + (m.status === 'passed' ? '通过' : '未通过') +
          (m.result && m.result.formula ? '（' + m.result.formula + '）' : ''));
      });
      L.push('');

      var actedBills = (p.bills || []).filter(function (b) { return ['consultation', 'scrutiny', 'final', 'passed', 'rejected', 'assent'].indexOf(b.stage) >= 0; });
      L.push('四、议案处理');
      if (!actedBills.length) L.push('　本次会议未审议议案。');
      actedBills.forEach(function (b) {
        var stg = { consultation: '正式磋商', scrutiny: '正式审议', final: '最终表决', passed: '已通过', rejected: '未获通过', assent: '已批准' }[b.stage] || b.stage;
        L.push('　· ' + (b.kind === 'government' ? '政府议案' : '私人议员议案') + '《' + b.title + '》：' + stg +
          '；修正案 ' + (b.amendments || []).length + ' 项' +
          ((b.pending || []).length ? '，其中 ' + b.pending.length + ' 项待定' : ''));
      });
      L.push('');

      var pts = (s.points || []).filter(function (x) { return x.venue === vid; });
      L.push('五、问题与裁决');
      if (!pts.length) L.push('　无程序性问题或实质性问题。');
      pts.forEach(function (pt) {
        L.push('　· #' + pt.no + (pt.kind === 'order' ? ' 程序性问题' : ' 实质性问题') + '：' + pt.text +
          (pt.ruling ? ' → 裁决：' + pt.ruling.text : '（待裁决）'));
      });
      L.push('');
      L.push('六、其他');
      L.push('　记录人：' + (A.me() ? A.me().name : ''));
    } else if (cab) {
      var m = cab.meeting;
      L.push('一、会议召集');
      L.push('　由' + v.headTitle + ' ' + ((A.byId(s.roster, cab.head) || {}).name || '') + ' 召集并主持。');
      L.push('');
      L.push('二、议程');
      ((m && m.agenda) || []).forEach(function (a, i) { L.push('　' + (i + 1) + '. ' + a.text); });
      if (!(m && m.agenda && m.agenda.length)) L.push('　（未设定议程）');
      L.push('');
      L.push('三、待议事项与讨论要点');
      if (!(m && (m.items || []).length)) L.push('　本次会议未提出待议事项。');
      ((m && m.items) || []).forEach(function (it) {
        L.push('　· 议题 ' + it.no + '：' + it.title + (it.background ? '——' + it.background : ''));
        ((m.discussions || []).filter(function (d) { return d.itemId === it.id; })).forEach(function (d) {
          L.push('　　　' + d.name + '：' + d.text);
        });
      });
      L.push('');
      L.push('四、决议');
      if (!(m && (m.resolutions || []).length)) L.push('　本次会议未形成决议。');
      ((m && m.resolutions) || []).forEach(function (r) {
        L.push('　· ' + r.title + '（' + ({ agreed: '已通过', rejected: '已否决' }[r.status] || '待批准') +
          '；同意 ' + (r.approvals || []).length + ' 人' + (r.headApproved ? '，阁首已批准' : '') + '）');
        if (r.text) L.push('　　　' + r.text);
      });
      L.push('');
      L.push('五、其他');
      L.push('　记录人：' + (A.me() ? A.me().name : ''));
    }
    return L.join('\n');
  }

  F['minutes.build'] = function (ctx) {
    var s = st(), vid = ctx.venue;
    var body = buildMinutes(s, vid);
    return {
      title: '生成会议纪要',
      subtitle: '系统依当前议事记录、出席情况、动议表决与决议自动拟就，可在提交前修改',
      size: 'wide',
      fields: [
        { k: 'title', label: '纪要名称', type: 'text', required: true, wide: true,
          value: A.cname(vid) + '会场会议纪要（第 ' + s.clock.sessionNo + ' 会期 · 第 ' + s.clock.round + ' 回合）' },
        { k: 'body', label: '纪要正文', type: 'textarea', rows: 16, value: body, wide: true }
      ],
      okText: '提交纪要',
      onSubmit: function (v) {
        return { cmd: 'doc.submit', args: {
          kind: 'minutes', title: v.title, body: v.body, venue: vid,
          meta: { session: '第 ' + s.clock.sessionNo + ' 会期 · 第 ' + s.clock.round + ' 回合' }
        } };
      }
    };
  };
})();
