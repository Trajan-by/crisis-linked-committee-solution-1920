/* =========================================================================
 * views-panels.js —— 分面板主席台（发言名单 / 动议 / 点名 / 表决 / 计时 / 起草）
 *                   + 统计
 * ========================================================================= */
(function () {
  'use strict';
  var A = window.APP, C = window.CORE, V = window.VIEWS, F = window.APP.FORMS;
  var esc = A.esc, card = A.card, num = A.num, chip = A.chip, badge = A.badge;

  function st() { return A.S(); }
  function vid() { return A.local.venue || 'uk'; }
  function P() { return A.panels; }

  /* 面板页公共头：会场切换 + 状态 + 流程条 */
  function head(s, v, p, active) {
    var present = (p.members || []).filter(function (m) { return m.present; }).length;
    var must = (p.mustVote || []).length;
    var quorum = Math.ceil((p.registered || 0) * (p.quorumRatio || 2 / 3));
    var step = p.step || 'rollcall';
    var stepIdx = C.STEPS.map(function (x) { return x.id; }).indexOf(step);
    var statusText = p.status === 'in_session' || p.status === 'voting' ? '开会中'
      : p.status === 'suspended' ? '暂停' : p.status === 'adjourned' ? '延会' : '未开会';


    var bar = '<div class="toolbar">' +
      '<span class="tb-state">' + statusText + '</span>' +
      '<span class="tb-i">出席 <b>' + present + '</b>/' + p.registered + '</span>' +
      '<span class="tb-i">出席并投票 <b>' + must + '</b></span>' +
      '<span class="tb-i">法定 <b class="' + (present >= quorum ? 'ok' : 'bad') + '">' + quorum + '</b></span>' +
      '<span class="tb-i">总票权 <b>' + num(p.totalWeight) + '</b></span>' +
      '<span class="grow"></span>' +
      '<span class="tb-i dim">' + (C.STEPS[stepIdx] || {}).name + '</span>' +
      '</div>';

    var sb = active ? '<div class="bar-btns stepbar">' + C.STEPS.map(function (x, i) {
      return '<button class="seg' + (i === stepIdx ? ' on' : '') + (i < stepIdx ? ' past' : '') + '" ' +
        'data-act="cmd" data-cmd="parl.step" data-args="' + A.A({ venue: v, step: x.id }) + '">' +
        '<span class="seg-n">' + (i + 1) + '</span>' + x.name + '</button>';
    }).join('') + '</div>' : '';

    return bar + sb;
  }

  function shell(title, body, active) {
    var s = st(), v = vid(), p = s.parliaments[v];
    if (!p) return '<div class="ws">' + P().cabConsole(s, v) + '</div>';
    return '<div class="ws">' + head(s, v, p, active) + body + '</div>';
  }

  /* ---------------- 六个面板 ---------------- */
  V.pspeakers = function () {
    var s = st(), v = vid(), p = s.parliaments[v];
    if (!p) return shell('发言名单');
    return shell('发言名单',
      '<div class="grid12"><div class="span7">' + P().speakerPanel(s, v, p) + '</div>' +
      '<div class="span5">' + P().debatePanel(s, v, p) + '</div></div>');
  };

  V.pmotion = function () {
    var s = st(), v = vid(), p = s.parliaments[v];
    if (!p) return shell('动议');
    return shell('动议',
      '<div class="grid12"><div class="span7">' + P().motionPanel(s, v, p) + '</div>' +
      '<div class="span5">' + P().votePanel(s, v, p) + '</div></div>');
  };

  V.prollcall = function () {
    var s = st(), v = vid(), p = s.parliaments[v];
    if (!p) return shell('点名');
    return shell('点名',
      '<div class="cols cols2">' + P().rollcallPanel(s, v, p) + '<div>' + P().agendaPanel(s, v, p) + '</div></div>');
  };

  V.pvote = function () {
    var s = st(), v = vid(), p = s.parliaments[v];
    if (!p) return shell('表决');
    var open = (p.votes || []).filter(function (x) { return x.status === 'open'; });
    var closed = (p.votes || []).filter(function (x) { return x.status === 'closed'; }).slice().reverse();
    var body = card('进行中的表决 ' + open.length,
      (open.length ? open.map(function (vt) {
        return '<div class="lv">' + A.voteWidget(s, v, p, vt, true, null) +
        '<div class="btnrow mt6">' +
        '<span class="muted sm">批量记录：</span>' +
        '<button class="btn mini" data-act="cmd" data-cmd="vote.castAll" data-args="' +
        A.A({ venue: v, voteId: vt.id, choice: 'for' }) + '">全部赞成</button>' +
        '<button class="btn mini" data-act="cmd" data-cmd="vote.castAll" data-args="' +
        A.A({ venue: v, voteId: vt.id, choice: 'against' }) + '">全部反对</button>' +
        '<button class="btn mini" data-act="cmd" data-cmd="vote.castAll" data-args="' +
        A.A({ venue: v, voteId: vt.id, choice: 'abstain' }) + '">全部弃权</button>' +
        '<button class="btn mini primary" data-act="cmd" data-cmd="vote.close" data-args="' +
        A.A({ venue: v, voteId: vt.id }) + '">结束表决</button>' +
        '</div>' + '</div>';
      }).join('') : '<div class="none">无</div>'));
    /* 票仓设置 */
    var mem = (p.members || []);
    var personal = mem.reduce(function (a, m) { return a + (Number(m.weight) || 0); }, 0);
    var plan = p.weightPlan || {};
    var total = plan.total != null ? plan.total : p.totalWeight;
    var chair = plan.chair || { for: 0, against: 0, abstain: 0 };
    var reserved = Math.round((total - personal) * 100) / 100;
    body += card('票仓',
      '<div class="kvgrid">' +
      '<div><span>议员个人合计</span><b>' + num(personal) + '</b></div>' +
      '<div><span>总票仓</span><b>' + num(total) + '</b></div>' +
      '<div><span>主席团代管</span><b>' + num(reserved) + '</b></div>' +
      '</div>' +
      '<div class="kvgrid mt6">' +
      '<div><span>代管 · 赞成</span><b class="c-for">' + num(chair['for'] || 0) + '</b></div>' +
      '<div><span>代管 · 反对</span><b class="c-against">' + num(chair.against || 0) + '</b></div>' +
      '<div><span>代管 · 弃权</span><b>' + num(chair.abstain || 0) + '</b></div>' +
      '</div>' +
      '<div class="btnrow mt6">' +
      '<button class="btn small" data-act="form" data-form="weights.set" data-ctx="' + A.A({ venue: v }) + '">调整票仓</button>' +
      '</div>');

    body += card('表决记录 ' + closed.length,
      (closed.length ? '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>#</th><th>事项</th><th>依据</th><th>赞成</th><th>反对</th><th>弃权</th><th>门槛</th><th>结果</th>' +
        '</tr></thead><tbody>' + closed.map(function (x) {
          var r = x.result || {}, t = x.tally || { head: {}, weight: {} };
          var w = x.basis === 'weight';
          return '<tr><td class="mono">' + x.no + '</td><td>' + esc(x.subject.title) + '</td>' +
            '<td>' + (w ? '票权' : '人数') + '</td>' +
            '<td class="c-for">' + num(w ? t.weight['for'] : t.head['for']) + '</td>' +
            '<td class="c-against">' + num(w ? t.weight.against : t.head.against) + '</td>' +
            '<td>' + num(w ? t.weight.abstain : t.head.abstain) + '</td>' +
            '<td>' + num(r.threshold) + '</td>' +
            '<td>' + badge(r.passed ? '通过' : '未通过', r.passed ? 'emerald' : 'rose') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="none">无</div>'));
    return shell('表决', body);
  };

  V.pdraft = function () {
    var s = st(), v = vid(), p = s.parliaments[v];
    if (!p) return shell('起草');
    var bills = (p.bills || []).slice().reverse();
    var cur = null;
    if (A.local.draftId) cur = A.byId(bills, A.local.draftId);
    if (!cur && bills.length) cur = bills[0];

    /* 左：草案列表 */
    var left = card('草案 ' + bills.length,
      (bills.length ? '<div class="draftlist">' + bills.map(function (b) {
        return '<button class="dl-item' + (cur && cur.id === b.id ? ' on' : '') + '" data-act="draft" data-id="' + esc(b.id) + '">' +
          '<span class="dl-no">' + esc(b.drNo || ('#' + b.no)) + '</span>' +
          '<span class="dl-t">' + esc(b.title) + '</span>' +
          '<span class="dl-s">' + ({ submitted: '待审', distributed: '已分发', introduced: '已介绍',
            consultation: '磋商', scrutiny: '审议', final: '表决', passed: '通过', rejected: '未通过' }[b.stage] || b.stage) + '</span>' +
          '</button>';
      }).join('') + '</div>' : '<div class="none">尚无草案</div>') +
      '<div class="btnrow mt6">' +
      '<button class="btn small primary" data-act="form" data-form="bill.new" data-ctx="' + A.A({ venue: v }) + '">＋ 新建草案</button>' +
      '</div>');

    if (!cur) {
      return shell('起草', '<div class="grid12"><div class="span3">' + left + '</div>' +
        '<div class="span9">' + card('决议案工作台', '<div class="none">选择或新建一份草案</div>') + '</div></div>');
    }

    /* 中：审阅 / 修改 */
    var clauses = cur.clauses || [];
    var edits = (cur.amendments || []);
    var mid = card('审阅 · ' + esc(cur.title),
      '<div class="kvgrid">' +
      '<div><span>编号</span><b>' + esc(cur.drNo || '未编号') + '</b></div>' +
      '<div><span>类型</span><b>' + (cur.kind === 'government' ? '政府' : '私人') + '</b></div>' +
      '<div><span>门槛</span><b>' + (cur.threshold === 'two_thirds' ? '2/3' : '简单多数') + '</b></div>' +
      '</div>' +
      '<div class="kv"><div><span>提案方</span><b>' + esc(cur.proposerName) + '</b></div>' +
      '<div><span>共同提案</span><b>' + esc((cur.sponsors || []).join('、') || '—') + '</b></div>' +
      '<div><span>附议国</span><b>' + esc((cur.signatories || []).join('、') || '—') + '</b></div></div>' +
      (cur.preamble ? '<div class="preamble">' + esc(cur.preamble) + '</div>' : '') +
      /* 条款 */
      '<ol class="clauses">' + clauses.map(function (cl, i) {
        var ams = edits.filter(function (a) { return String(a.target || '').indexOf(String(cl.no)) >= 0; });
        var active = (cur.clauseIndex || 0) === i;
        return '<li class="' + (active ? 'cl-on' : '') + '"><div class="cl-t">' + esc(cl.text) + '</div>' +
          (ams.length ? '<div class="cl-am">' + ams.map(function (a) {
            return '<span class="am ' + a.status + '">' + esc(a.text) + '</span>';
          }).join('') + '</div>' : '') +
          '<div class="cl-a">' +
          '<button class="btn mini ghost" data-act="cmd" data-cmd="bill.clause" data-args="' +
          A.A({ venue: v, id: cur.id, index: i }) + '">宣读此条</button>' +
          '<button class="btn mini ghost" data-act="form" data-form="bill.amend" data-ctx="' +
          A.A({ venue: v, id: cur.id, target: '第 ' + cl.no + ' 条' }) + '">提修正案</button>' +
          '</div></li>';
      }).join('') + '</ol>' +
      (clauses.length ? '' : '<div class="none">尚无条文</div>') +
      /* 逐条审议：第四十六条 */
      (clauses.length ? '<div class="scrut">' +
        '<div class="scr-h"><span>逐条审议 · 第 ' + ((cur.clauseIndex || 0) + 1) + ' 条</span>' +
        '<span class="dim">共 ' + clauses.length + ' 条</span></div>' +
        '<div class="scr-t">' + esc((clauses[cur.clauseIndex || 0] || {}).text || '') + '</div>' +
        '<div class="btnrow">' +
        '<button class="btn mini" data-act="cmd" data-cmd="bill.clause" data-args="' +
        A.A({ venue: v, id: cur.id, index: Math.max(0, (cur.clauseIndex || 0) - 1) }) + '">上一条</button>' +
        '<button class="btn mini" data-act="cmd" data-cmd="bill.clause" data-args="' +
        A.A({ venue: v, id: cur.id, index: Math.min(clauses.length - 1, (cur.clauseIndex || 0) + 1) }) + '">下一条</button>' +
        '<button class="btn mini primary" data-act="form" data-form="bill.amend" data-ctx="' +
        A.A({ venue: v, id: cur.id, target: '第 ' + ((cur.clauseIndex || 0) + 1) + ' 条' }) + '">就本条提修正案</button>' +
        '<button class="btn mini" data-act="form" data-form="bill.response" data-ctx="' +
        A.A({ venue: v, id: cur.id, clause: (cur.clauseIndex || 0) }) + '">提案人回应</button>' +
        '</div></div>' : '') +
      /* 最终文本：第四十九、五十四条 */
      '<div class="finaltxt"><div class="scr-h"><span>最终文本</span>' +
      ((cur.pending || []).length ? '<span class="warn">尚有 ' + cur.pending.length + ' 项待定</span>' : '<span class="ok">无待定</span>') +
      '</div><pre>' + esc(mergedText(cur)) + '</pre>' +
      '<div class="btnrow">' +
      '<button class="btn mini primary" data-act="cmd" data-cmd="bill.finalText" data-args="' +
      A.A({ venue: v, id: cur.id, text: mergedText(cur) }) + '">确认最终文本</button>' +
      '</div></div>' +
      '<div class="btnrow end">' +
      '<button class="btn small" data-act="form" data-form="draft.edit" data-ctx="' + A.A({ venue: v, id: cur.id }) + '">编辑条文</button>' +
      '<button class="btn small" data-act="form" data-form="bill.amend" data-ctx="' + A.A({ venue: v, id: cur.id }) + '">＋ 修正案</button>' +
      '</div>');

    /* 右：流程 / 表决 */
    var stgIdx = ['submitted', 'distributed', 'introduced', 'consultation', 'scrutiny', 'final', 'passed']
      .indexOf(cur.stage);
    var flow = ['提交', '审核分发', '介绍编号', '正式磋商', '正式审议', '最终表决', '通过'];
    var right = card('流程',
      '<div class="steps">' + flow.map(function (t, i) {
        return '<div class="stp' + (i <= stgIdx ? ' on' : '') + '">' + (i + 1) + ' ' + t + '</div>';
      }).join('') + '</div>' +
      '<div class="btnrow wrap">' +
      (cur.stage === 'submitted'
        ? '<button class="btn small primary" data-act="cmd" data-cmd="bill.distribute" data-args="' + A.A({ venue: v, id: cur.id }) + '">审核分发</button>' : '') +
      (cur.stage === 'distributed'
        ? '<button class="btn small primary" data-act="form" data-form="motion.new" data-ctx="' + A.A({ venue: v, type: 'introduce_dr' }) + '">介绍草案</button>' : '') +
      (cur.stage === 'introduced' || cur.stage === 'consultation'
        ? '<button class="btn small" data-act="cmd" data-cmd="bill.stage" data-args="' + A.A({ venue: v, id: cur.id, stage: 'scrutiny' }) + '">进入正式审议</button>' : '') +
      (cur.stage === 'scrutiny'
        ? '<button class="btn small primary" data-act="cmd" data-cmd="bill.stage" data-args="' + A.A({ venue: v, id: cur.id, stage: 'final' }) + '">付诸最终表决</button>' : '') +
      '</div>');

    var vote = null;
    if (cur.finalVote) vote = A.byId(p.votes, cur.finalVote);
    var openV = (p.votes || []).filter(function (x) { return x.status === 'open'; });
    var right2 = card('表决辅助',
      (vote && vote.status === 'open' ? A.voteWidget(s, v, p, vote, true, null) :
        openV.length ? A.voteWidget(s, v, p, openV[openV.length - 1], true, null)
          : '<div class="none">当前无进行中的表决</div>'));

    var right3 = card('修正案 ' + edits.length,
      (edits.length ? edits.map(function (a) {
        var stt = { accepted: ['纳入', 'emerald'], passed: ['通过', 'emerald'], pending: ['待定', 'amber'],
          objected: ['有异议', 'rose'], failed: ['未通过', 'rose'], voting: ['表决中', 'violet'] }[a.status] || [a.status, 'slate'];
        return '<div class="am-row"><span class="am-seq"></span><span class="am-k">' + (a.kind === 'subamendment' ? '再修正' : '修正') + '</span>' +
          '<span class="am-target">' + esc(a.target) + '</span><span class="am-text">' + esc(a.text) + '</span>' +
          '<span class="am-by">' + esc(a.proposerName) + '</span>' + badge(stt[0], stt[1]) +
          '<span class="am-acts">' +
          '<button class="btn mini" data-act="cmd" data-cmd="bill.amend.consent" data-args="' + A.A({ venue: v, id: cur.id, amendId: a.id }) + '">纳入</button>' +
          '<button class="btn mini ghost" data-act="cmd" data-cmd="bill.amend.pending" data-args="' + A.A({ venue: v, id: cur.id, amendId: a.id }) + '">待定</button>' +
          '<button class="btn mini primary" data-act="cmd" data-cmd="bill.amend.vote" data-args="' + A.A({ venue: v, id: cur.id, amendId: a.id }) + '">表决</button>' +
          '</span></div>';
      }).join('') : '<div class="none">尚未提出修正案</div>'));

    return shell('起草', '<div class="grid12">' +
      '<div class="span3">' + left + '</div>' +
      '<div class="span6">' + mid + '</div>' +
      '<div class="span3">' + right + right3 + right2 + '</div>' +
      '</div>');
  };

  /* ---------------- 统计 ---------------- */


  /* 依第四十八、五十条合并：已纳入/已通过的修正案替换原文，待定的置于括号内 */
  function mergedText(b) {
    var out = [];
    (b.clauses || []).forEach(function (cl) {
      var line = '第 ' + cl.no + ' 条　' + cl.text;
      (b.amendments || []).forEach(function (a) {
        if (String(a.target || '').indexOf(String(cl.no)) < 0) return;
        if (a.status === 'accepted' || a.status === 'passed') line += '（修正：' + a.text + '）';
        else if (a.status === 'pending') line += '（待定：' + a.text + '）';
      });
      out.push(line);
    });
    return out.join('\n');
  }

  /* 草案条文编辑 */
  F['draft.edit'] = function (ctx) {
    var s = st(), b = A.byId(s.parliaments[ctx.venue].bills, ctx.id);
    if (!b) return { title: '草案', fields: [], onSubmit: function () { return null; } };
    return {
      title: '编辑草案条文',
      size: 'wide',
      fields: [
        { k: 'title', label: '草案名称', type: 'text', value: b.title, required: true, wide: true },
        { k: 'preamble', label: '序言 / 说明', type: 'textarea', rows: 3, value: b.preamble || '', wide: true },
        { k: 'sponsors', label: '共同提案国', type: 'text', value: (b.sponsors || []).join('、') },
        { k: 'signatories', label: '附议国', type: 'text', value: (b.signatories || []).join('、') },
        { k: 'threshold', label: '表决门槛', type: 'select', value: b.threshold || 'majority', opts: [
          { v: 'majority', label: '简单多数' }, { v: 'two_thirds', label: '三分之二' }] },
        { k: 'clauses', label: '条文（每行一条，自动编号）', type: 'textarea', rows: 14, wide: true,
          value: (b.clauses || []).map(function (c) { return c.text; }).join('\n') }
      ],
      okText: '保存',
      onSubmit: function (v) {
        return { cmd: 'bill.edit', args: {
          venue: ctx.venue, id: b.id, title: v.title, preamble: v.preamble,
          sponsors: v.sponsors, signatories: v.signatories, threshold: v.threshold,
          clauses: String(v.clauses).split('\n').filter(function (x) { return x.trim(); })
        } };
      }
    };
  };

  /* 提案人回应 */
  F['bill.response'] = function (ctx) {
    var s = st(), b = A.byId(s.parliaments[ctx.venue].bills, ctx.id);
    return {
      title: '提案人回应 · 第 ' + (Number(ctx.clause || 0) + 1) + ' 条',
      fields: [
        { k: 'text', label: '回应内容', type: 'textarea', rows: 4, required: true, wide: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'bill.response', args: { venue: ctx.venue, id: ctx.id, clause: ctx.clause, text: v.text } };
      }
    };
  };

  /* 票仓设置：每席票权 + 总票仓 + 主席团代管票 */
  F['weights.set'] = function (ctx) {
    var s = st(), p = s.parliaments[ctx.venue];
    var mem = (p.members || []);
    var personal = mem.reduce(function (a, m) { return a + (Number(m.weight) || 0); }, 0);
    var plan = p.weightPlan || {};
    var chair = plan.chair || {};
    return {
      title: '调整票仓',
      size: 'wide',
      fields: [
        { k: 'total', label: '总票仓', type: 'number', value: plan.total != null ? plan.total : p.totalWeight, min: 0, required: true },
        { k: 'note', type: 'static', html: '<div class="muted sm">议员个人合计 <b>' + num(personal) +
            '</b>，差额自动成为主席团代管票。</div>' },
        { k: 'cf', label: '代管票 · 赞成', type: 'number', value: chair['for'] || 0, min: 0 },
        { k: 'ca', label: '代管票 · 反对', type: 'number', value: chair.against || 0, min: 0 },
        { k: 'cx', label: '代管票 · 弃权（默认＝差额）', type: 'number',
          value: chair.abstain != null ? chair.abstain : Math.max(0, Math.round(((plan.total != null ? plan.total : p.totalWeight) - personal) * 100) / 100), min: 0 },
        { k: 'seats', label: '各席票权（每行：姓名=票权，可留空不改）', type: 'textarea', rows: Math.min(14, mem.length + 1), wide: true,
          value: mem.map(function (m) { return m.person + '=' + (Number(m.weight) || 0); }).join('\n') }
      ],
      okText: '保存',
      onSubmit: function (v) {
        var ops = [];
        String(v.seats || '').split('\n').forEach(function (line) {
          var i = line.indexOf('=');
          if (i < 0) return;
          var nm = line.slice(0, i).trim(), w = Number(line.slice(i + 1));
          if (!nm || isNaN(w)) return;
          var m = mem.filter(function (x) { return x.person === nm; })[0];
          if (m) ops.push({ cmd: 'roster.weight', args: { venue: ctx.venue, userId: m.userId, person: nm, weight: w } });
        });
        ops.push({ cmd: 'parl.weights', args: {
          venue: ctx.venue, total: Number(v.total),
          chair: { for: Number(v.cf), against: Number(v.ca), abstain: Number(v.cx) } } });
        return ops;
      }
    };
  };
})();
