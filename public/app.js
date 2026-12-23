/* =========================================================================
 * app.js —— 内核：状态、通信、UI 组件、外壳、路由、登录
 * ========================================================================= */
(function () {
  'use strict';

  var C = window.CORE;
  var RULZ = window.RULES;
  window.VIEWS = window.VIEWS || {};

  /* ====================================================== 状态 ==== */
  var S = null;            // 最新快照
  var lastRev = -1;
  var route = { page: 'home', venue: null, tab: null };
  var polling = false;
  var tickTimer = null;
  var local = { billFocus: null, venue: 'uk', theme: 'glass', rail: false, pick: {}, draftId: null, mode: 'parl' };
  var drafts = {};

  /* ==================================================== 小工具 ==== */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function A(o) { return esc(JSON.stringify(o || {})); }
  function num(n) {
    if (n == null || n === '') return '—';
    if (typeof n !== 'number') return String(n);
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function hhmm(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function mmdd(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function ago(iso) {
    if (!iso) return '';
    var s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    return Math.floor(s / 86400) + ' 天前';
  }
  function dur(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + pad(s);
  }
  function dlabel(iso) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? m[1] + '年' + Number(m[2]) + '月' + Number(m[3]) + '日' : iso;
  }
  function uid(p) { return p + '_' + Math.random().toString(36).slice(2, 8); }
  function byId(list, id) { for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i]; return null; }
  function venue(id) { return (C.VENUES || []).filter(function (v) { return v.id === id; })[0] || null; }
  function vname(id) { var v = venue(id); return v ? v.name : (id || '—'); }
  function cname(id) { var v = venue(id); return v ? v.country : (id || '—'); }

  /* ==================================================== 权限 ==== */
  function me() { return S && S.me; }
  function can(p) {
    var m = me();
    if (!m) return false;
    if (!S.perms) return false;
    return S.perms.indexOf('*') >= 0 || S.perms.indexOf(p) >= 0;
  }
  function role() { var m = me(); return m ? m.role : null; }
  function isChair(vid) {
    var m = me();
    if (!m) return false;
    if (m.role === 'dh' || m.role === 'staff') return true;
    if (m.role === 'speaker' || m.role === 'cabinet_lead') return m.venue === vid;
    return false;
  }
  function isIpc() { return role() === 'ipc' || role() === 'ipc_lead' || role() === 'dh'; }
  function isInsider() { return ['dh', 'staff', 'speaker', 'cabinet_lead', 'ipc', 'ipc_lead', 'news'].indexOf(role()) >= 0; }
  function myVenue() { var m = me(); return m ? m.venue : null; }
  function isMemberOf(vid) {
    var m = me();
    return !!(m && m.chamber === 'parliament' && m.venue === vid);
  }
  function isCabinetMember(vid) {
    var m = me();
    return !!(m && m.venue === vid && (m.chamber === 'cabinet' || m.chamber === 'office'));
  }

  /* ==================================================== 通信 ==== */
  function api(path, body) {
    var opt = { headers: { 'Content-Type': 'application/json' } };
    if (body) { opt.method = 'POST'; opt.body = JSON.stringify(body); }
    else opt.method = 'GET';
    return fetch(path, opt).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.code = r.status; throw e; }
        return j;
      });
    });
  }

  function applySnapshot(snap) {
    S = snap;
    lastRev = snap.rev;
    if (snap.me) { lastRev = snap.rev; }
  }

  var __recentCmd = {};
  function send(cmd, args, opts) {
    var __k = cmd + '|' + JSON.stringify(args || {});
    var __now = Date.now();
    if (__recentCmd[__k] && __now - __recentCmd[__k] < 400) return Promise.resolve(null);
    __recentCmd[__k] = __now;
    opts = opts || {};
    return api('/api/cmd', { cmd: cmd, args: args || {} }).then(function (r) {
      if (r.snapshot) { applySnapshot(r.snapshot); }
      if (!opts.quiet) toast('已执行：' + (opts.label || labelOf(cmd)), 'ok');
      render();
      return r.result;
    }).catch(function (e) {
      toast(e.message || '操作失败', 'err');
      throw e;
    });
  }

  var CMD_LABELS = {
    'parl.open': '宣布开会', 'parl.suspend': '休会', 'parl.resume': '复会', 'parl.adjourn': '延会',
    'parl.attend.self': '签到', 'motion.propose': '提出动议', 'motion.second': '附议',
    'motion.accept': '受理动议', 'motion.openvote': '开始表决', 'vote.cast': '投票',
    'vote.close': '宣布表决结果', 'bill.submit': '提交议案', 'doc.submit': '提交文件',
    'doc.review': '审查文件', 'doc.accept': '受理文件', 'doc.feedback': '反馈推演结果',
    'cab.open': '召集内阁会议', 'cab.close': '结束内阁会议', 'crisis.add': '发布局势更新',
    'news.draft': '撰写稿件', 'news.publish': '发布新闻', 'point.raise': '提出疑问', 'point.rule': '作出裁决'
  };
  function labelOf(c) { return CMD_LABELS[c] || c; }

  function refresh() {
    if (polling) return;
    polling = true;
    api('/api/snapshot').then(function (snap) {
      var changed = !S || snap.rev !== S.rev;
      applySnapshot(snap);
      if (changed) render();
    }).catch(function () {
      if (!S) {
        $('#app').innerHTML = '<div class="boot err">无法连接会议服务器，请确认 server.js 正在运行。</div>';
      }
    }).then(function () { polling = false; });
  }

  /* ===================================================== 提示 ==== */
  var __undoLabel = {
    'parl.open': '宣布开会', 'parl.suspend': '暂停', 'parl.adjourn': '延会', 'parl.resume': '复会',
    'parl.step': '推进流程', 'parl.attend.set': '点名', 'roster.presentAll': '全体出席',
    'motion.propose': '提出动议', 'motion.accept': '受理动议', 'motion.openvote': '开启表决',
    'vote.close': '关闭表决', 'vote.cast': '投票', 'parl.speakers.next': '下一位发言',
    'parl.speakers.pick': '点名发言', 'parl.speakers.add': '加入发言名单',
    'parl.speakers.addAll': '按点名顺序加入', 'bill.submit': '提交议案', 'bill.edit': '修改条文',
    'bill.stage': '推进议案', 'bill.amend': '提出修正案', 'cab.open': '召集内阁',
    'cab.res': '形成决议', 'cab.res.head': '批准决议', 'roster.add': '新增席位'
  };
  function undoName(c) { return __undoLabel[c] || c; }

  function toast(msg, kind) {
    var root = $('#toast-root');
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, kind === 'err' ? 4200 : 2200);
    setTimeout(function () { el.remove(); }, kind === 'err' ? 4700 : 2700);
  }

  /* =================================================== 模态框 ==== */
  var MODAL = { spec: null, values: {} };

  function openModalHTML(html, cls) {
    var root = $('#modal-root');
    if (!root) return;
    root.hidden = false;
    root.style.display = 'grid';       /* 内联样式优先，避免样式表覆盖 hidden */
    root.style.pointerEvents = 'auto';
    root.innerHTML = '<div class="modal-mask" data-close="1"></div><div class="modal ' + (cls || '') + '">' + html + '</div>';
    document.body.classList.add('modal-open');
  }
  function closeModal() {
    var root = $('#modal-root');
    if (!root) return;
    root.hidden = true;
    root.style.display = 'none';
    root.style.pointerEvents = 'none';
    root.innerHTML = '';
    MODAL.spec = null;
    document.body.classList.remove('modal-open');
  }

  function openInfo(title, html, cls) {
    openModalHTML(
      '<header class="modal-h"><h3>' + esc(title) + '</h3><button class="icon-btn" data-close="1">✕</button></header>' +
      '<div class="modal-b">' + html + '</div>' +
      '<footer class="modal-f"><button class="btn" data-close="1">关闭</button></footer>', cls);
  }

  function openForm(spec) {
    MODAL.spec = spec;
    MODAL.values = {};
    (spec.fields || []).forEach(function (f) { MODAL.values[f.k] = f.value != null ? f.value : (f.type === 'checkbox' ? false : ''); });
    drawForm();
  }

  function drawForm() {
    var spec = MODAL.spec;
    if (!spec) return;
    var body = (spec.fields || []).filter(function (f) {
      if (!f.showIf) return true;
      return !!f.showIf(MODAL.values);
    }).map(fieldHTML).join('');
    openModalHTML(
      '<header class="modal-h"><h3>' + esc(spec.title) + '</h3><button class="icon-btn" data-close="1">✕</button></header>' +
      (spec.subtitle ? '<div class="modal-sub">' + esc(spec.subtitle) + '</div>' : '') +
      '<div class="modal-b"><form id="mform" class="form">' + body + '</form></div>' +
      '<footer class="modal-f"><button class="btn ghost" data-close="1">取消</button>' +
      '<button class="btn primary" id="mok">' + esc(spec.okText || '提交') + '</button></footer>',
      spec.size || '');
    var f = $('#mform');
    f.addEventListener('input', function (e) {
      var t = e.target;
      if (t.name) MODAL.values[t.name] = t.type === 'checkbox' ? t.checked : t.value;
    });
    f.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name) MODAL.values[t.name] = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.rebuild) drawForm();
    });
    $('#mok').addEventListener('click', submitForm);
    f.addEventListener('submit', function (e) { e.preventDefault(); submitForm(); });
  }

  function fieldHTML(f) {
    var v = MODAL.values[f.k];
    var req = f.required ? ' <span class="req">*</span>' : '';
    var hint = f.hint ? '<div class="fhint">' + esc(f.hint) + '</div>' : '';
    var h = '<div class="field' + (f.wide ? ' wide' : '') + '"><label>' + esc(f.label) + req + '</label>';
    if (f.type === 'textarea') {
      h += '<textarea name="' + esc(f.k) + '" rows="' + (f.rows || 4) + '" placeholder="' +
        esc(f.placeholder || '') + '">' + esc(v || '') + '</textarea>';
    } else if (f.type === 'select') {
      h += '<select name="' + esc(f.k) + '"' + (f.rebuild ? ' data-rebuild="1"' : '') + '>';
      (f.opts || []).forEach(function (o) {
        h += '<option value="' + esc(o.v) + '"' + (String(o.v) === String(v) ? ' selected' : '') + '>' + esc(o.label) + '</option>';
      });
      h += '</select>';
    } else if (f.type === 'checkbox') {
      h += '<label class="ck"><input type="checkbox" name="' + esc(f.k) + '"' + (v ? ' checked' : '') + '> <span>' + esc(f.text || '') + '</span></label>';
    } else if (f.type === 'number') {
      h += '<input type="number" name="' + esc(f.k) + '" value="' + esc(v) + '" min="' + (f.min != null ? f.min : 0) +
        '" step="' + (f.step || 1) + '" placeholder="' + esc(f.placeholder || '') + '">';
    } else if (f.type === 'static') {
      h += '<div class="fstatic">' + (f.html || '') + '</div>';
    } else {
      h += '<input type="' + (f.type === 'date' ? 'date' : 'text') + '" name="' + esc(f.k) + '" value="' +
        esc(v) + '" placeholder="' + esc(f.placeholder || '') + '">';
    }
    return h + hint + '</div>';
  }

  function submitForm() {
    var spec = MODAL.spec;
    if (!spec) return;
    var missing = (spec.fields || []).filter(function (f) {
      if (!f.required) return false;
      if (f.showIf && !f.showIf(MODAL.values)) return false;
      return !String(MODAL.values[f.k] == null ? '' : MODAL.values[f.k]).trim();
    });
    if (missing.length) { toast('请填写：' + missing.map(function (f) { return f.label; }).join('、'), 'err'); return; }
    var out;
    try { out = spec.onSubmit(MODAL.values); }
    catch (e) { toast(e.message || '输入有误', 'err'); return; }
    if (!out) return;
    var ops = Array.isArray(out) ? out : [out];
    var p = Promise.resolve();
    ops.forEach(function (op) {
      if (op.nav) { p = p.then(function () { go(op.nav); }); return; }
      p = p.then(function () { return send(op.cmd, op.args, { label: op.label }); });
    });
    p.then(function () { closeModal(); }).catch(function () { });
  }

  function confirmDo(text, onYes, okText) {
    openModalHTML(
      '<header class="modal-h"><h3>请确认</h3></header>' +
      '<div class="modal-b"><p class="confirm-text">' + text + '</p></div>' +
      '<footer class="modal-f"><button class="btn ghost" data-close="1">取消</button>' +
      '<button class="btn danger" id="cyes">' + esc(okText || '确认执行') + '</button></footer>');
    $('#cyes').addEventListener('click', function () { closeModal(); onYes(); });
  }

  /* ================================================== 组件片段 ==== */
  function chip(text, color) {
    return '<span class="chip ' + (color || 'slate') + '">' + esc(text) + '</span>';
  }
  function badge(text, color) {
    return '<span class="badge ' + (color || 'slate') + '">' + esc(text) + '</span>';
  }
  function btn(label, cmdName, args, cls, confirmText) {
    var attrs = 'data-act="cmd" data-cmd="' + esc(cmdName) + '" data-args="' + A(args) + '"';
    if (confirmText) attrs += ' data-confirm="' + esc(confirmText) + '"';
    return '<button class="btn ' + (cls || '') + '" ' + attrs + '>' + label + '</button>';
  }
  function btnForm(label, formName, ctxArg, cls) {
    return '<button class="btn ' + (cls || '') + '" data-act="form" data-form="' + esc(formName) +
      '" data-ctx="' + A(ctxArg || {}) + '">' + label + '</button>';
  }
  function empty(text) { return '<div class="empty">' + esc(text || '暂无内容') + '</div>'; }
  function bar(pct, color) {
    return '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%;background:' + (color || 'var(--gold)') + '"></i></div>';
  }
  function stat(label, value, sub, cls) {
    return '<div class="stat ' + (cls || '') + '"><div class="sv">' + value + '</div><div class="sl">' + esc(label) + '</div>' +
      (sub ? '<div class="ss">' + sub + '</div>' : '') + '</div>';
  }
  function card(title, body, actions, cls) {
    return '<section class="card ' + (cls || '') + '">' +
      (title ? '<header class="card-h"><h3>' + title + '</h3><div class="card-a">' + (actions || '') + '</div></header>' : '') +
      '<div class="card-b">' + body + '</div></section>';
  }

  /* ==================================================== 表单库 ==== */
  var FORMS = {};

  /* 提出动议 */  /* 提出动议 */
  FORMS['motion.new'] = function (ctx) {
    var vid = ctx.venue;
    /* 只列本会《议事规则》列明的动议；模联通用动议默认不出现 */
    var types = C.MOTION_ALL.filter(function (x) { return !x.mun; });
    var sel = ctx.type || 'moderated_debate';
    function t() { return types.filter(function (x) { return x.id === sel; })[0]; }
    var p = S.parliaments[vid];
    var fields = [{
      k: 'type', label: '动议类型', type: 'select', rebuild: true, value: sel,
      opts: types.map(function (x) {
        return { v: x.id, label: C.MOTION_CATS[x.cat].name.replace('动议', '') + ' · ' + x.name };
      })
    }];
    var tt = t();
    fields.push({ k: 'title', label: '动议事项', type: 'text', required: true, placeholder: '简明表述本动议的事项与目的（第三十七条）', wide: true });
    var list = (p.bills || []).filter(function (b) { return ['submitted', 'distributed', 'consultation', 'scrutiny', 'suspended', 'active', 'final'].indexOf(b.status) >= 0; });
    if (['take_up', 'suspend_bill', 'resume_bill', 'no_debate', 'divide_vote', 'amend', 'introduce_dr', 'division'].indexOf(sel) >= 0) {
      fields.push({
        k: 'billId', label: '关涉议案', type: 'select', required: true,
        opts: [{ v: '', label: '请选择议案' }].concat(list.map(function (b) { return { v: b.id, label: b.no + '. ' + b.title }; }))
      });
    }
    if (sel === 'moderated_caucus') {
      fields.push({ k: 'topic', label: '磋商议题', type: 'text', required: true, wide: true });
      fields.push({ k: 'totalMin', label: '总时长（分钟）', type: 'number', value: 10, min: 1, required: true });
      fields.push({ k: 'perMin', label: '单人发言（分钟）', type: 'number', value: 1, min: 0.5, step: 0.5, required: true });
    }
    if (sel === 'unmoderated_caucus') {
      fields.push({ k: 'topic', label: '磋商议题', type: 'text', wide: true });
      fields.push({ k: 'totalMin', label: '总时长（分钟）', type: 'number', value: 10, min: 1, required: true });
    }
    if (sel === 'extend_caucus') fields.push({ k: 'extraMin', label: '延长（分钟）', type: 'number', value: 5, min: 1, required: true });
    if (sel === 'suspend_meeting') fields.push({ k: 'until', label: '暂停至', type: 'text', placeholder: '如：13:30' });
    if (sel === 'moderated_debate' || sel === 'open_debate') {
      fields.push({ k: 'topic', label: '辩论事项', type: 'text', required: true, wide: true });
      fields.push({ k: 'totalMin', label: '辩论总时长（分钟）', type: 'number', value: 10, min: 1, required: true });
      if (sel === 'moderated_debate') fields.push({ k: 'perMin', label: '单次发言时长（分钟）', type: 'number', value: 2, min: 1, required: true });
    }
    if (sel === 'extend_debate') fields.push({ k: 'extraMin', label: '延长时长（分钟）', type: 'number', value: 5, min: 1, required: true });
    if (sel === 'confidence') {
      fields.push({ k: 'motionKind', label: '性质', type: 'select', value: 'no_confidence', opts: [
        { v: 'confidence', label: '信任动议' }, { v: 'no_confidence', label: '不信任动议' }] });
      fields.push({ k: 'target', label: '对象', type: 'text', required: true, placeholder: '政府整体，或某位内阁成员职务' });
    }
    if (sel === 'policy_approve') fields.push({ k: 'policy', label: '政策内容', type: 'textarea', rows: 3, required: true, wide: true });
    if (sel === 'repeal_decree') fields.push({ k: 'decreeId', label: '行政法令', type: 'text', required: true, placeholder: '法令名称或编号' });
    if (sel === 'amend') {
      fields.push({ k: 'target', label: '修正位置', type: 'text', required: true, placeholder: '如：第 2 条' });
      fields.push({ k: 'text', label: '修正内容', type: 'textarea', rows: 3, required: true, wide: true });
    }
    if (sel === 'recess') fields.push({ k: 'until', label: '休会至', type: 'text', placeholder: '如：15:30 / 下一会期' });
    if (sel === 'take_up' || sel === 'resume_bill' || sel === 'divide_vote' || sel === 'no_debate') { /* no extra */ }
    fields.push({
      k: '_cond', type: 'static', wide: true,
      html: '通过条件：<b>' + condText(tt.cond) + '</b>　' + (tt.needSecond ? '须至少一名议员附议' : '')
    });
    return {
      title: '提出动议', subtitle: tt.name + ' · 第三十八条 ' + C.MOTION_CATS[tt.cat].name,
      size: 'wide', fields: fields, okText: '提交动议',
      onSubmit: function (v) {
        var d = {};
        ['topic', 'totalMin', 'perMin', 'extraMin', 'target', 'policy', 'billId', 'decreeId', 'motionKind', 'until', 'text'].forEach(function (k) {
          if (v[k] !== '' && v[k] != null) d[k] = v[k];
        });
        return { cmd: 'motion.propose', args: { venue: vid, type: sel, title: v.title, detail: d } };
      }
    };
  };

  function condText(c) {
    if (!c) return '—';
    var b = c.basis === 'weight' ? '议会总票权' : (c.basis === 'registered' ? '在册议员人数' : '出席议员人数');
    if (c.rule === 'pct') return b + '的百分之' + (c.pct === 20 ? '二十' : c.pct);
    if (c.rule === 'majority') return b + '的简单多数';
    if (c.rule === 'unanimous') return '出席议员无异议';
    if (c.rule === 'unanimous_or_majority') return '无异议；有异议时，出席议员人数的简单多数';
    return '—';
  }

  /* 提交议案 */
  FORMS['bill.new'] = function (ctx) {
    return {
      title: '提交议案', subtitle: '议案须以书面形式提交议长，经审核后向议员分发（第四十三条）',
      size: 'wide',
      fields: [
        { k: 'title', label: '议案名称', type: 'text', required: true, wide: true },
        { k: 'kind', label: '议案类型', type: 'select', value: 'government', opts: [
          { v: 'government', label: '政府议案' }, { v: 'private', label: '私人议员议案' }] },
        { k: 'sponsors', label: '共同提案人', type: 'text', placeholder: '多人以顿号或逗号分隔' },
        { k: 'preamble', label: '案由 / 说明', type: 'textarea', rows: 3, wide: true },
        { k: 'clauses', label: '条文（每行一条）', type: 'textarea', rows: 8, wide: true,
          placeholder: '第一条　……\n第二条　……', required: true }
      ],
      onSubmit: function (v) {
        return { cmd: 'bill.submit', args: {
          venue: ctx.venue, title: v.title, kind: v.kind, sponsors: v.sponsors,
          preamble: v.preamble, clauses: String(v.clauses).split('\n').filter(function (x) { return x.trim(); })
        } };
      }
    };
  };


  /* 辩论 / 磋商 时间规划 */
  FORMS['debate.plan'] = function (ctx) {
    var form = ctx.form || 'moderated';
    return {
      title: ctx.kind === 'caucus' ? '磋商时间规划' : '辩论时间规划',
      size: 'wide',
      fields: [
        { k: 'form', label: '形式', type: 'select', rebuild: true, value: form, opts: [
          { v: 'moderated', label: '主持辩论（议长依次指定）' },
          { v: 'open', label: '自由辩论（自行申请）' }] },
        { k: 'topic', label: '议题', type: 'text', required: true, wide: true },
        { k: 'totalMin', label: '总时长（分钟）', type: 'number', value: 10, min: 1, required: true },
        { k: 'perMin', label: '单人发言（分钟）', type: 'number', value: 2, min: 0.5, step: 0.5,
          showIf: function (v) { return v.form === 'moderated'; } },
        { k: '_p', type: 'static', wide: true, html:
          '<div class="muted sm">预计 ' +
          '<b>—</b> 人次发言。提交后立即开始计时并跳到计时面板。</div>' }
      ],
      okText: '开始并计时',
      onSubmit: function (v) {
        return [
          { cmd: 'parl.debate.start', args: { venue: ctx.venue, form: v.form, topic: v.topic, totalMin: v.totalMin, perMin: v.perMin } },
          { nav: 'pspeakers' }
        ];
      }
    };
  };

  FORMS['cab.open'] = FORMS['cab.open'] || function () { return null; };
  /* 提交会议文件 */
  var DOC_META_LABELS = {
    parties: '缔约方 / 发布方', basis: '法律授权依据', target: '修正位置',
    sponsor: '提案人', session: '会期 / 回合', related: '关联议案'
  };

  FORMS['doc.new'] = function (ctx) {
    var kind = ctx.kind || 'resolution';
    var kd = C.DOC_KINDS[kind];
    var fields = [
      {
        k: 'kind', label: '文件类型', type: 'select', rebuild: true, value: kind,
        opts: C.MEETING_DOC_KINDS.map(function (k) { return { v: k, label: C.DOC_KINDS[k].name }; })
      },
      { k: 'title', label: '文件名称', type: 'text', required: true, wide: true, value: ctx.title || '' }
    ];
    if (kind === 'treaty' || kind === 'communique') {
      fields.push({ k: 'parties', label: '缔约方 / 发布方', type: 'text', required: true, wide: true,
        placeholder: '如：英国、法国、希腊' });
    }
    if (kind === 'decree') {
      fields.push({ k: 'basis', label: '法律授权依据', type: 'text', wide: true, placeholder: '依何法授权制定' });
      fields.push({ k: 'target', label: '是否涉及议会职权', type: 'select', value: 'no',
        opts: [{ v: 'no', label: '行政职权范围内' }, { v: 'yes', label: '涉及议会职权，须提交议会审议' }] });
    }
    if (kind === 'amendment') {
      fields.push({ k: 'target', label: '修正位置', type: 'text', required: true, placeholder: '如：第 2 条' });
    }
    fields.push({ k: 'body', label: '正文', type: 'textarea', rows: 12, wide: true, value: ctx.body || '' });
    fields.push({ k: 'draft', label: '', type: 'checkbox', text: '仅存为草稿（暂不提交审核）' });
    return {
      title: '提交' + kd.name, subtitle: kd.desc, size: 'wide',
      fields: fields, okText: '提交',
      onSubmit: function (v) {
        var meta = {};
        ['parties', 'basis', 'target'].forEach(function (k) { if (v[k]) meta[k] = v[k]; });
        if (kind === 'decree' && v.target === 'yes') meta.scope = '须提交议会审议';
        return { cmd: 'doc.submit', args: {
          kind: kind, title: v.title, body: v.body, meta: meta,
          venue: ctx.venue || myVenue(), visibility: 'internal',
          status: v.draft ? 'draft' : 'submitted'
        } };
      }
    };
  };

  FORMS['doc.edit'] = function (ctx) {
    var d = (S.docs || []).filter(function (x) { return x.id === ctx.id; })[0];
    if (!d) return { title: '文件', fields: [], onSubmit: function () { return null; } };
    return {
      title: '修改' + (C.DOC_KINDS[d.kind] || {}).name, subtitle: '修改后重新提交审核',
      size: 'wide',
      fields: [
        { k: 'title', label: '文件名称', type: 'text', value: d.title, required: true, wide: true },
        { k: 'body', label: '正文', type: 'textarea', rows: 12, value: d.body, wide: true }
      ],
      onSubmit: function (v) { return { cmd: 'doc.edit', args: { id: d.id, title: v.title, body: v.body } }; }
    };
  };

  /* ===================================================== 路由 ==== */
  var TABS = {
    parliament: [
      ['floor', '议事厅'], ['bills', '议案'],
      ['documents', '会议文件'], ['cabinet', '内阁']
    ],
    cabinet: [
      ['cabinet', '内阁会议'], ['documents', '会议文件']
    ]
  };
  var GLOBAL_PAGES = {
    pspeakers: [['pspeakers', '发言名单']],
    pmotion: [['pmotion', '动议']],
    prollcall: [['prollcall', '点名']],
    pvote: [['pvote', '表决']],
    pdraft: [['pdraft', '起草']],
    console: [['console', '总控']],
    roster: [['roster', '名册']],
    rules: [['rules', '规则']],
    admin: [['admin', '设置']],
    display: [['display', '投影']]
  };
  function parseRoute() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/').filter(Boolean);
    if (!parts.length) return { page: 'pspeakers', venue: null, tab: 'pspeakers' };
    var p0 = parts[0];
    if (['uk', 'fr', 'gr', 'tr'].indexOf(p0) >= 0) {
      var v = venue(p0);
      var tabs = v.hasParliament ? TABS.parliament : TABS.cabinet;
      var tab = parts[1] || tabs[0][0];
      if (!tabs.some(function (t) { return t[0] === tab; })) tab = tabs[0][0];
      return { page: 'venue', venue: p0, tab: tab };
    }
    if (GLOBAL_PAGES[p0]) {
      return { page: p0, venue: null, tab: parts[1] || GLOBAL_PAGES[p0][0][0] };
    }
    return { page: 'pspeakers', venue: null, tab: 'pspeakers' };
  }

  function applyTheme() {
    try {
      var t = localStorage.getItem('dsh-theme');
      if (t) local.theme = t;
      var r = localStorage.getItem('dsh-rail');
      if (r) local.rail = r === '1';
      var v = localStorage.getItem('dsh-venue');
      if (v) local.venue = v;
      var mo = localStorage.getItem('dsh-mode');
      if (mo) local.mode = mo;
    } catch (e) { }
    var de = document.documentElement;
    if (de && de.setAttribute) de.setAttribute('data-theme', local.theme || 'glass');
  }

  function go(path) { location.hash = '#/' + path; }

  /* ===================================================== 渲染 ==== */
  function render() {
    if (!S) { refresh(); return; }
    route = parseRoute();
    var app = $('#app');
    if (!app) return;
    var sc = window.scrollY;
    var mainScroll = 0;
    var mEl = $('.main');
    if (mEl) mainScroll = mEl.scrollTop;

    var tabs = route.page === 'venue'
      ? (venue(route.venue).hasParliament ? TABS.parliament : TABS.cabinet)
      : (GLOBAL_PAGES[route.page] || []);

    var tabBar = tabs.length > 1 ? '<nav class="tabs">' + tabs.map(function (t) {
      var href = route.page === 'venue' ? '#/' + route.venue + '/' + t[0] : '#/' + route.page + '/' + t[0];
      return '<a class="tab' + (t[0] === route.tab ? ' on' : '') + '" href="' + href + '">' + t[1] +
        tabCount(t[0], route.venue) + '</a>';
    }).join('') + '</nav>' : '';

    app.innerHTML =
      renderTopbar() +
      '<div class="shell">' + renderRail() +
      '<main class="main">' + renderPageHead() + tabBar + '<div class="page" id="page"></div></main>' +
      '</div>';

    var openKeys = [];
    try {
      $$('details[open]').forEach(function (d) {
        var sum = d.querySelector('summary');
        openKeys.push(sum ? sum.textContent : '');
      });
    } catch (e) { }
    var pageEl = $('#page');
    var key = route.page === 'venue' ? route.tab : route.page;
    var fn = window.VIEWS[key];
    try {
      pageEl.innerHTML = fn ? fn({ venue: route.venue, tab: route.tab, page: route.page }) : empty('该页面尚未实现');
    } catch (e) {
      pageEl.innerHTML = '<div class="err-box">页面渲染出错：' + esc(e.message) + '</div>';
      console.error(e);
    }
    if (mEl) { var nm = $('.main'); if (nm) nm.scrollTop = mainScroll; }
    window.scrollTo(0, sc);
    /* 恢复 details 展开 */
    try {
      if (openKeys.length) {
        $$('details').forEach(function (d) {
          var sum = d.querySelector('summary');
          if (sum && openKeys.indexOf(sum.textContent) >= 0) d.open = true;
        });
      }
    } catch (e) { }
    wireComposers();
  }

  /* 留言式输入框：保留草稿，避免刷新时丢失 */
  function wireComposers() {
    $$('[data-composer]').forEach(function (box) {
      var key = box.dataset.composer;
      var ta = box.querySelector('textarea');
      var sendBtn = box.querySelector('[data-send]');
      if (!ta) return;
      if (drafts[key]) ta.value = drafts[key];
      ta.addEventListener('input', function () { drafts[key] = ta.value; });
      if (!sendBtn) return;
      sendBtn.addEventListener('click', function () {
        var text = (ta.value || '').trim();
        if (!text) { toast('请先输入内容', 'err'); return; }
        var args = {};
        try { args = JSON.parse(box.dataset.args || '{}'); } catch (e) { }
        args.text = text;
        drafts[key] = '';
        ta.value = '';
        send(box.dataset.cmd, args, { quiet: false });
      });
    });
  }

  function tabCount(tab, vid) {
    if (!S) return '';
    var n = 0;
    if (tab === 'documents' && vid) {
      n = (S.docs || []).filter(function (d) { return d.venue === vid && ['submitted', 'accepted'].indexOf(d.status) >= 0; }).length;
    }
    return n ? '<i class="tabn">' + n + '</i>' : '';
  }

  function renderTopbar() {
    var c = S.clock;
    var jump = c.jump;
    var ven = local.venue || 'uk';
    var unread = (S.notices || []).filter(function (n) { return (n.read || []).indexOf(S.me && S.me.id) < 0; }).length;
    var sw = '<div class="venue-switch">' + C.VENUES.map(function (v) {
      var p2 = S.parliaments[v.id];
      var live = p2 ? (p2.status === 'in_session' || p2.status === 'voting') : S.cabinets[v.id].status === 'meeting';
      return '<button class="vsw' + (v.id === ven ? ' on' : '') + '" data-act="venue" data-id="' + v.id + '">' +
        esc(v.country) + (live ? '<i></i>' : '') + '</button>';
    }).join('') + '</div>';

    return '<header class="topbar">' +
      '<a class="brand" href="#/console"><b>' + esc(S.committee.name) + '</b></a>' +
      sw +
      '<div class="clockbox">' +
      (function () {
        var vv = local.venue || 'uk';
        var pp = S.parliaments && S.parliaments[vv];
        if (!pp || !pp.timer || !pp.timer.running) return '';
        return '<span class="top-timer" data-until="' + esc(pp.timer.endsAt) + '" title="' +
          esc(pp.timer.label || '计时') + '">--:--</span>';
      })() +
      '<span class="cb-date">' + esc(dlabel(c.date)) + '</span>' +
      '<span class="cb-meta">第 ' + c.sessionNo + ' 会期 · 第 ' + c.round + ' 回合 · ' +
      (jump ? '跳跃中' : (c.paused ? '暂停' : '推进')) + '</span>' +
      '</div>' +
      '<div class="top-right">' +
      '<div class="bar-btns modesw">' +
      '<button class="seg' + (local.mode !== 'gov' ? ' on' : '') + '" data-act="mode" data-id="parl">议会</button>' +
      '<button class="seg' + (local.mode === 'gov' ? ' on' : '') + '" data-act="mode" data-id="gov">政府</button>' +
      '</div>' +
      '<button class="btn small" data-act="undo">撤销</button>' +
      '<a class="btn small" href="#/display" target="_blank">投影</a>' +
      '<button class="btn small" data-act="notices">提示' + (unread ? ' ' + unread : '') + '</button>' +
      '<button class="btn small" data-act="rail" title="折叠侧栏" aria-label="折叠侧栏">≡</button>' +
      '</div></header>';
  }

  function renderRail() {
    var counts = venueCounts();
    var vNow = local.venue || 'uk';
    var hasP = !!(S.parliaments || {})[vNow];
    var gov = local.mode === 'gov' || !hasP;
    var panels = gov
      ? [[vNow + '/cabinet', '内阁会议', '1'], ['console', '决定与任免', '2'], ['pdraft', '决议起草', '3']]
      : [['pspeakers', '发言名单', '1'], ['pmotion', '动议', '2'], ['prollcall', '点名', '3'],
         ['pvote', '表决', '4'], ['pdraft', '起草', '5']];
    var out = [];
    out.push('<div class="rail-sec">' + (gov ? '政府会议' : '议会会议') + '</div>');
    panels.forEach(function (x) {
      out.push('<a class="rail-item' + ((route.page + (route.venue ? '/' + route.venue : '')) === x[0] || route.page === x[0] ? ' on' : '') +
        '" href="#/' + x[0] + '"><span class="rk">' + x[2] + '</span><span class="rl">' + x[1] + '</span></a>');
    });
    out.push('<div class="rail-sec">会务</div>');
    [['roster', '名册'], ['rules', '规则'], ['admin', '设置']].forEach(function (x) {
      if (x[0] === 'admin' && !['chair', 'dh', 'staff'].includes(role())) return;
      out.push('<a class="rail-item' + (route.page === x[0] ? ' on' : '') + '" href="#/' + x[0] + '">' +
        '<span class="rk">' + x[1].charAt(0) + '</span><span class="rl">' + x[1] + '</span></a>');
    });
    out.push('<div class="rail-sec">会场详情</div>');
    C.VENUES.forEach(function (v) {
      var on = route.page === 'venue' && route.venue === v.id;
      out.push('<a class="rail-item' + (on ? ' on' : '') + '" href="#/' + v.id + '">' +
        '<span class="rk">' + esc(v.country.charAt(0)) + '</span><span class="rl">' + esc(v.country) + '</span>' +
        (counts[v.id] ? '<i class="rdot">' + counts[v.id] + '</i>' : '') + '</a>');
    });

    out.push('<a class="rail-item" href="#/display" target="_blank"><span class="rk">投</span><span class="rl">投影大屏</span></a>');
    return '<aside class="rail' + (local.rail ? ' collapsed' : '') + '">' + out.join('') + '</aside>';
  }

  function venueCounts() {
    var out = {};
    Object.keys(S.parliaments || {}).forEach(function (vid) {
      var p = S.parliaments[vid];
      var n = (p.motions || []).filter(function (m) { return ['pending', 'seconded', 'accepted'].indexOf(m.status) >= 0; }).length;
      n += (p.votes || []).filter(function (v) { return v.status === 'open'; }).length;
      n += (p.bills || []).filter(function (b) { return b.status === 'final'; }).length;
      if (n) out[vid] = n;
    });
    Object.keys(S.cabinets || {}).forEach(function (vid) {
      if (S.cabinets[vid].status === 'meeting') out[vid] = (out[vid] || 0) + 1;
    });
    return out;
  }

  function renderPageHead() {
    if (route.page === 'console') {
      return '<div class="pagehead"><div><h1>\u4e3b\u6301\u53f0</h1><p class="ph-sub">' +
        esc(S.committee.announcement || '') + '</p></div></div>';
    }
    if (route.page === 'venue') {
      var v = venue(route.venue);
      var p = S.parliaments[route.venue];
      var stt = p ? ({ closed: '\u5c1a\u672a\u5f00\u4f1a', in_session: '\u5f00\u4f1a\u4e2d', suspended: '\u4f11\u4f1a\u4e2d', adjourned: '\u5df2\u5ef6\u4f1a', voting: '\u8868\u51b3\u4e2d' }[p.status] || p.status)
        : (S.cabinets[route.venue].status === 'meeting' ? '\u5185\u9601\u4f1a\u8bae\u4e2d' : '\u65e5\u5e38\u529e\u516c');
      return '<div class="pagehead"><div class="ph-l"><h1>' + v.flag + ' ' + esc(v.name) + '</h1>' +
        '<p class="ph-sub">' + esc(v.place) + ' \u00b7 ' + esc(v.capital) + ' \u00b7 ' + esc(v.lang) + '</p></div>' +
        '<div class="ph-r">' + badge(stt, p ? (p.status === 'in_session' ? 'emerald' : p.status === 'suspended' ? 'amber' : 'slate')
          : (S.cabinets[route.venue].status === 'meeting' ? 'amber' : 'slate')) + '</div></div>';
    }
    var titles = { pspeakers: '\u53d1\u8a00\u540d\u5355', pmotion: '\u52a8\u8bae', prollcall: '\u70b9\u540d', pvote: '\u8868\u51b3', pdraft: '\u8d77\u8349', stats: '\u7edf\u8ba1', roster: '\u540d\u518c', rules: '\u8bae\u4e8b\u89c4\u5219', admin: '\u8bbe\u7f6e', display: '\u6295\u5f71\u5927\u5c4f' };
    var subs = {
      roster: '\u5404\u4f1a\u573a\u51fa\u5e2d\u540d\u5355\u4e0e\u7968\u6743\uff1b\u53ef\u76f4\u63a5\u7c98\u8d34\u5bfc\u5165\u4f60\u81ea\u5df1\u7684\u540d\u5355',
      rules: '\u300a\u8bae\u4e8b\u89c4\u5219\u300b\u5b9a\u7a3f\u5168\u6587 \u00b7 \u5171\u516b\u7ae0\u4e00\u767e\u4e94\u5341\u6761',
      admin: '\u4f1a\u8bae\u4fe1\u606f\u3001\u8bae\u4f1a\u665a\u70b9\u3001\u4eba\u5458\u89d2\u8272\u4e0e\u8fd0\u884c\u65e5\u5fd7',
      display: '\u6295\u5f71\u5230\u5927\u5c4f\u5e55\uff0c\u4ec5\u5c55\u793a\u4e0d\u53ef\u64cd\u4f5c'
    };
    return '<div class="pagehead"><div><h1>' + esc(titles[route.page] || '') + '</h1>' +
      '<p class="ph-sub">' + esc(subs[route.page] || '') + '</p></div></div>';
  }

  function parlStatus(p) {
    return { closed: 'closed', in_session: 'in_session', suspended: 'suspended', voting: 'voting', adjourned: 'adjourned' }[p.status] || p.status;
  }

  /* ================================================= 事件绑定 ==== */
  function bindGlobal() {
    if (bindGlobal.done) return;
    bindGlobal.done = true;

    document.addEventListener('click', function (e) {
      var closeEl = e.target.closest('[data-close]');
      if (closeEl) { closeModal(); return; }
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.dataset.act;

      if (act === 'cmd') {
        /* __optimisticAttend：点名三态先本地生效，点击即时反馈 */
        if (el.dataset.cmd === 'parl.attend.set') {
          var oa = {};
          try { oa = JSON.parse(el.dataset.args || '{}'); } catch (x) { }
          var pp0 = S.parliaments && S.parliaments[oa.venue];
          if (pp0 && pp0.members) {
            pp0.members.forEach(function (mm) {
              if (mm.userId !== oa.userId) return;
              mm.present = !!oa.present;
              if (oa.voting) {
                pp0.mustVote = pp0.mustVote || [];
                if (pp0.mustVote.indexOf(mm.userId) < 0) pp0.mustVote.push(mm.userId);
              } else if (pp0.mustVote) {
                pp0.mustVote = pp0.mustVote.filter(function (u) { return u !== mm.userId; });
              }
            });
            render();
          }
        }
        var args = {};
        try { args = JSON.parse(el.dataset.args || '{}'); } catch (x) { }
        if (el.dataset.confirm) {
          confirmDo(esc(el.dataset.confirm), function () { send(el.dataset.cmd, args); });
          return;
        }
        var cmdName = el.dataset.cmd;
        send(cmdName, args).then(function () {
          /* 动议通过后顺承到「安排发言顺序」 */
          if (cmdName === 'vote.close') {
            var v = null, pp = S && S.parliaments && S.parliaments[local.venue || 'uk'];
            if (pp) v = (pp.votes || []).filter(function (x) { return x.status === 'closed'; }).pop();
            if (v && v.result && v.result.passed && pp.debate) location.hash = '#/pspeakers';
          }
          if (cmdName === 'motion.consent') location.hash = '#/pspeakers';
        }).catch(function () { });
      } else if (act === 'form') {
        var fn = FORMS[el.dataset.form];
        var ctx = {};
        try { ctx = JSON.parse(el.dataset.ctx || '{}'); } catch (x) { }
        if (!fn) { toast('表单未定义：' + el.dataset.form, 'err'); return; }
        var spec = fn(ctx);
        spec._name = el.dataset.form;
        spec._ctx = ctx;
        openForm(spec);
      } else if (act === 'notices') {
        openNotices();
      } else if (act === 'view') {
        var v = el.dataset.view;
        if (window.VIEWS[v]) openInfo(el.dataset.title || '详情', window.VIEWS[v](JSON.parse(el.dataset.ctx || '{}')));
      } else if (act === 'doc') {
        openDoc(el.dataset.id);
      } else if (act === 'billfocus') {
        local.billFocus = el.dataset.id;
        render();
      } else if (act === 'venue') {
        local.venue = el.dataset.id;
        try { localStorage.setItem('dsh-venue', local.venue); } catch (e) { }
        render();
      } else if (act === 'go') {
        go(el.dataset.href);
        closeModal();
      } else if (act === 'copy') {
        navigator.clipboard && navigator.clipboard.writeText(el.dataset.text || '');
        toast('已复制', 'ok');
      } else if (act === 'undo') {
        send('sys.undo', { venue: local.venue || 'uk' }, { label: '撤销' });
      } else if (act === 'mode') {
        local.mode = el.dataset.id;
        try { localStorage.setItem('dsh-mode', local.mode); } catch (e) { }
        render();
      } else if (act === 'rail') {
        /* 窄条模式：侧栏折叠为图标栏，选择记在 localStorage */
        local.rail = !local.rail;
        try { localStorage.setItem('dsh-rail', local.rail ? '1' : '0'); } catch (e) { }
        render();
      } else if (act === 'pick') {
        var nm = el.dataset.name;
        local.pick[nm] = !local.pick[nm];
        render();
      } else if (act === 'pickall') {
        var all = (el.dataset.names || '').split('|').filter(Boolean);
        var on = el.dataset.on === '1';
        all.forEach(function (n) { local.pick[n] = !on; });
        render();
      } else if (act === 'pickadd') {
        var names = Object.keys(local.pick).filter(function (k) { return local.pick[k]; });
        if (!names.length) { toast('请先勾选代表', 'err'); return; }
        local.pick = {};
        send('parl.speakers.add', { venue: el.dataset.venue, name: names.join('、') });
      } else if (act === 'draft') {
        local.draftId = el.dataset.id;
        render();
      } else if (act === 'csv') {
        if (window.SEATS_EXPORT) window.SEATS_EXPORT();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var mr = $('#modal-root');
      if (mr && !mr.hidden) { closeModal(); return; }
      /* __hotkeys：空格=下一位发言，回车=关闭当前表决 */
      var tag = ((e.target && e.target.tagName) || '').toLowerCase();
      /* 焦点在按钮上时交给按钮自身，避免空格/回车触发两次 */
      var onBtn = /button|a/.test(tag) || (e.target && e.target.closest && e.target.closest('button,a'));
      if (!/input|textarea|select/.test(tag) && !onBtn && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var vv = local.venue || 'uk';
        if (e.key === ' ') {
          var pp = S.parliaments && S.parliaments[vv];
          var pend = pp && (pp.speakers || []).filter(function (x) { return !x.done; });
          if (pend && pend.length) {
            e.preventDefault();
            send('parl.speakers.next', { venue: vv, perMin: 2 }, { label: '下一位' });
            return;
          }
        }
        if (e.key === 'Enter') {
          var ov = (S.parliaments && S.parliaments[vv] ? S.parliaments[vv].votes : []).filter(function (x) { return x.status === 'open'; })[0];
          if (ov) {
            e.preventDefault();
            send('vote.close', { venue: vv, voteId: ov.id }, { label: '关闭表决' });
            return;
          }
        }
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        send('sys.undo', { venue: local.venue || 'uk' }, { label: '撤销' });
        return;
      }
      if (parseRoute().page === 'display') { location.hash = '#/console'; return; }
      var map = { '1': 'pspeakers', '2': 'pmotion', '3': 'prollcall', '4': 'pvote', '5': 'pdraft' };
      if (map[e.key] && !/input|textarea|select/i.test((e.target && e.target.tagName) || '')) {
        location.hash = '#/' + map[e.key];
      }
    });

    window.addEventListener('hashchange', function () { route = parseRoute(); render(); });
  }

  function openNotices() {
    var list = (S.notices || []).slice().reverse();
    var html = list.length ? '<div class="feed">' + list.map(function (n) {
      return '<div class="feed-item"><div class="fi-h">' + esc(n.text) + '</div>' +
        '<div class="fi-m">' + esc(ago(n.at)) + '</div></div>';
    }).join('') + '</div>' : empty('暂无通知');
    openInfo('通知', html);
    send('notice.read', {}, { quiet: true });
  }

  function openDoc(id) {
    var d = byId(S.docs, id);
    if (!d) { toast('文件不可见', 'err'); return; }
    window.VIEWS['_doc'](d);
  }

  /* ================================================== 计时器 ==== */
  function startTicker() {
    if (tickTimer) return;
    function tickOnce() {
      window.__TICKS = (window.__TICKS || 0) + 1;


      Array.prototype.forEach.call(document.querySelectorAll('[data-until]'), function (el) {
        var t = new Date(el.dataset.until).getTime();
        var left = (t - Date.now()) / 1000;
        el.textContent = left > 0 ? dur(left) : '0:00';
        if (left <= 0) el.classList.add('over');
        var k = el.dataset.until;
        if (left > 0 && left <= 30 && !BEEPED[k + ':30']) { BEEPED[k + ':30'] = 1; beep(880, 1); }
        if (left <= 0 && !BEEPED[k + ':0']) { BEEPED[k + ':0'] = 1; beep(440, 2, 0.22); }
      });
    }
    window.__tick = tickOnce;
    tickTimer = setInterval(tickOnce, 1000);
  }

  /* ---------------- 计时提示音 ---------------- */
  var AC = null, BEEPED = {};
  function ensureAudio() {
    if (AC) return;
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); window.__AC_OK = 1; } catch (e) { AC = null; window.__AC_ERR = String(e && e.message); }
  }
  function beep(freq, times, gap) {
    if (!AC) ensureAudio();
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

  /* ==================================================== 启动 ==== */
  function boot() {
    applyTheme();
    document.addEventListener('click', function () { ensureAudio(); }, { once: true });
    bindGlobal();
    api('/api/snapshot').then(function (snap) {
      applySnapshot(snap);
      render();
      startTicker();
      /* 轮询：页面不可见时暂停，切回来立即补一次 */
      var polling = true;
      document.addEventListener('visibilitychange', function () {
        polling = !document.hidden;
        if (polling) refresh();
      });
      setInterval(function () { if (!document.hidden) refresh(); }, 2000);
    }).catch(function () {
      $('#app').innerHTML = '<div class="boot err">无法连接会议服务器。请先运行 <code>server.js</code>。</div>';
    });
  }

  /* ==================================================== 导出 ==== */
  window.APP = {
    S: function () { return S; },
    can: can, me: me, role: role, isChair: isChair, isIpc: isIpc, isInsider: isInsider,
    myVenue: myVenue, isMemberOf: isMemberOf, isCabinetMember: isCabinetMember,
    esc: esc, A: A, num: num, hhmm: hhmm, mmdd: mmdd, ago: ago, dur: dur, dlabel: dlabel,
    chip: chip, badge: badge, btn: btn, btnForm: btnForm, empty: empty, bar: bar,
    stat: stat, card: card, venue: venue, vname: vname, cname: cname, byId: byId,
    send: send, openInfo: openInfo, openForm: openForm, confirmDo: confirmDo,
    toast: toast, go: go, refresh: refresh, openDoc: openDoc, condText: condText,
    FORMS: FORMS, render: render, route: function () { return route; }, local: local,
    DOC_META_LABELS: DOC_META_LABELS
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else boot();
})();
