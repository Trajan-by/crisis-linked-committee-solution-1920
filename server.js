/* =========================================================================
 * 1920年希土战争历史联动委员会 · 议事与联动推演系统
 * server.js —— 零依赖本地服务器（HTTP + JSON 状态机 + 文件持久化）
 *
 *   node server.js            默认 http://127.0.0.1:8741
 *   PORT=9000 node server.js  指定端口
 * ========================================================================= */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

require('./public/seed-real.js');
const CORE = require('./public/core-rules.js');

const PORT = Number(process.env.PORT || 8741);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
/* 数据目录可用 DATA_DIR 覆盖（测试、容器或希望把会议数据放到别处时使用） */
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const STATE_FILE = process.env.STATE_FILE ? path.resolve(process.env.STATE_FILE) : path.join(DATA, 'state.json');

/* ======================================================== 基础工具 ==== */
const nowISO = () => new Date().toISOString();
const uid = (p) => p + '_' + crypto.randomBytes(4).toString('hex');
const round2 = (n) => Math.round(n * 100) / 100;
const clone = (o) => JSON.parse(JSON.stringify(o));

function dateLabel(iso) {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return m[1] + '年' + Number(m[2]) + '月' + Number(m[3]) + '日';
}

/* ============================================================ 种子 ==== */
function seed() {
  const st = {
    rev: 1,
    createdAt: nowISO(),
    committee: {
      name: CORE.COMMITTEE.name,
      system: CORE.COMMITTEE.system,
      truncation: CORE.COMMITTEE.truncationDefault,
      announcement: '欢迎各位代表。本会议以 1920 年希土战争及同期国际局势为背景，各会场依统一时间轴联动推演。',
      regPolicy: 'open',   // open：登记即生效 | review：须学团核准
      regOpen: true        // 是否接受代表自行登记席位
    },
    clock: {
      date: CORE.COMMITTEE.startDate,
      label: dateLabel(CORE.COMMITTEE.startDate),
      paused: true,
      speed: 1,
      sessionNo: 1,
      round: 1,
      jump: null,
      note: '会议尚未开始',
      history: [{ at: nowISO(), date: CORE.COMMITTEE.startDate, note: '会议时间轴初始化（时间截点 ' + CORE.COMMITTEE.truncationDefault + '）', by: 'system' }]
    },
    seats: [],
    users: [],
    parliaments: {},
    cabinets: {},
    docs: [],
    news: [],
    pressConf: [],
    points: [],
    discipline: [],
    crisis: [],
    log: [],
    notices: [],
    partySeats: {},
    seq: { seat: 0, doc: 0, motion: 0, bill: 0, vote: 0, news: 0, point: 0, q: 0, item: 0, res: 0 }
  };

  /* ---- 学团 / 系统角色 ---- */
  CORE.SEED_STAFF.forEach((s) => {
    st.users.push({
      id: 'u_' + s.id, name: s.name, person: s.person, role: s.role,
      venue: s.venue || null, system: s.system || null, seatId: null,
      pin: '', present: false, onlineAt: null, chamber: null
    });
  });

  /* ---- 主持人（单机直通，无需登录） ---- */
  st.users.push({
    id: 'u_op', name: '主持人', person: '主持人', role: 'chair',
    venue: null, system: null, seatId: null, chamber: null,
    title: '主席台', pin: '', present: true, onlineAt: nowISO()
  });
  st.operator = { name: '主持人', venue: 'uk', autoLogin: true };

  /* ---- 代表席次（含席位代码，用于代表自行登记） ---- */
  const codeSeq = {};
  CORE.SEED_SEATS.forEach((s) => {
    st.seq.seat++;
    const country = (CORE.VENUES.find((v) => v.id === s.venue) || {}).country || '';
    const id = 'seat_' + st.seq.seat + '_' + s.venue;
    const chKey = { parliament: 'P', cabinet: 'C', office: 'O' }[s.chamber] || 'X';
    const ck = s.venue + chKey;
    codeSeq[ck] = (codeSeq[ck] || 0) + 1;
    const seat = {
      id, venue: s.venue, chamber: s.chamber, title: s.title, person: s.person,
      party: s.party || null, weight: s.chamber === 'parliament' ? 0 : (s.weight || 1),
      lead: !!s.lead, userId: null, note: '', mp: s.chamber === 'parliament',
      code: s.venue.toUpperCase() + '-' + chKey + String(codeSeq[ck]).padStart(2, '0'),
      reg: null, open: true
    };
    st.seats.push(seat);
    const u = {
      id: 'u_' + id, name: s.person, person: s.person, role: 'delegate',
      venue: s.venue, chamber: s.chamber, seatId: id,
      title: s.title, party: s.party || null,
      pin: '', present: false, onlineAt: null, system: null, country
    };
    seat.userId = u.id;
    st.users.push(u);
  });

  /* ---- 议会 ---- */
  CORE.VENUES.filter((v) => v.hasParliament).forEach((v) => {
    st.parliaments[v.id] = {
      id: v.id, status: 'closed', note: '尚未开会',
      step: 'rollcall',
      agenda: (CORE.SEED_AGENDA[v.id] || []).map((t, i) => ({ id: 'ag' + i, text: t, done: false })),
      agendaIndex: 0, attendance: [], attendanceAt: null, quorumRatio: 2 / 3,
      debate: null, motions: [], bills: [], votes: [], questions: [],
      speakers: [], speakerTimer: null, mustVote: [], speakersClosed: false,
      recessReq: null, resumeReq: null,
      speakQueue: [], interjections: [], speakerLog: [], activeBillId: null,
      clauseIndex: 0
    };
  });

  /* ---- 内阁 ---- */
  CORE.VENUES.forEach((v) => {
    st.cabinets[v.id] = {
      id: v.id, status: 'daily', meeting: null,
      quota: {
        admin: CORE.QUOTA_DEFAULT.admin,
        personal: CORE.QUOTA_DEFAULT.personal,
        personal_lead: CORE.QUOTA_DEFAULT.personal_lead,
        speech: CORE.QUOTA_DEFAULT.speech,
        long: CORE.QUOTA_DEFAULT.long,
        intel: CORE.QUOTA_DEFAULT.intel
      },
      alloc: {},
      parties: (CORE.PARTIES[v.id] || []).map((p) => ({ id: p.id, support: null })),
      support: 50, decrees: [], history: [], appointments: []
    };
  });

  return st;
}

/* ============================================================ 状态 ==== */
let ST = null;
let saveTimer = null;

function load() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      ST = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (!ST.rev) ST.rev = 1;
      if (!ST.partySeats) ST.partySeats = {};
      return;
    }
  } catch (e) {
    console.error('[state] 读取失败，重新初始化：', e.message);
  }
  ST = seed();
  saveNow();
}

function saveNow() {
  try {
    if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(ST, null, 1), 'utf8');
  } catch (e) {
    console.error('[state] 保存失败：', e.message);
  }
}
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 400);
}

/* ============================================================ 会话 ==== */
const sessions = new Map();

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((kv) => {
    const i = kv.indexOf('=');
    if (i > 0) out[kv.slice(0, i).trim()] = decodeURIComponent(kv.slice(i + 1).trim());
  });
  return out;
}
function currentUser(req) {
  const sid = parseCookies(req).sid;
  if (sid) {
    const uidv = sessions.get(sid);
    if (uidv) {
      const u = ST.users.find((x) => x.id === uidv);
      if (u) return u;
    }
  }
  /* 主持软件：默认以主持人身份直通，不再要求登录 */
  return ST.users.find((x) => x.id === 'u_op') || ST.users[0] || null;
}

/* ======================================================= 权限判定 ==== */
function permSet(u) {
  if (!u) return new Set();
  const r = CORE.ROLES[u.role] || { perms: [] };
  return new Set(r.perms);
}
function can(u, p) {
  const s = permSet(u);
  return s.has('*') || s.has(p);
}
const isDh = (u) => !!u && (u.role === 'dh' || u.role === 'chair');
const isIpc = (u) => !!u && ['ipc', 'ipc_lead'].includes(u.role);
const isInsider = (u) => !!u && (['chair', 'dh', 'staff', 'speaker', 'cabinet_lead'].includes(u.role) || isIpc(u) || u.role === 'news');

function canChair(u, vid) {
  if (!u) return false;
  if (u.role === 'chair' || isDh(u) || u.role === 'staff') return true;
  if (u.role === 'speaker') return u.venue === vid;
  if (u.role === 'cabinet_lead') return u.venue === vid;
  return false;
}
function cabinetHead(st, vid) {
  const s = st.seats.find((x) => x.venue === vid && x.chamber === 'cabinet' && x.lead);
  return s ? s.userId : null;
}
/* 内阁事权：内阁会议由阁首召集并主持（第八十条、第八十二条）；
   阁指与驻场学团在程序上同样可以召集并维持秩序。 */
function canCab(u, st, vid) {
  if (!u) return false;
  if (u.role === 'chair' || isDh(u) || u.role === 'staff') return true;
  if (u.role === 'cabinet_lead') return u.venue === vid;
  return cabinetHead(st, vid) === u.id;
}

/* ==================================================== 议会派生数据 ==== */
function partiesOf(st, vid) {
  const ov = (st.partySeats || {})[vid] || {};
  return (CORE.PARTIES[vid] || []).map((p) => Object.assign({}, p, {
    seats: ov[p.id] != null ? Number(ov[p.id]) : p.seats
  }));
}

function deriveMembers(st, vid) {
  const seats = st.seats.filter((s) => s.venue === vid && s.chamber === 'parliament');
  const parties = partiesOf(st, vid);
  const byParty = {};
  seats.forEach((s) => { (byParty[s.party] = byParty[s.party] || []).push(s); });
  const totalWeight = round2(parties.reduce((a, p) => a + p.seats, 0));
  const p = st.parliaments[vid];
  const presentSet = new Set((p && p.attendance) || []);
  const members = seats.map((s) => {
    const party = parties.find((x) => x.id === s.party);
    const mates = Math.max(1, (byParty[s.party] || []).length);
    const w = s.weight > 0 ? s.weight : (party ? party.seats / mates : 0);
    return {
      seatId: s.id, userId: s.userId, title: s.title, person: s.person,
      party: s.party, partyShort: party ? party.short : '—',
      partyColor: party ? party.color : '#888',
      weight: round2(w), present: presentSet.has(s.userId), isLead: !!s.lead
    };
  });
  return { members, totalWeight, registered: members.length, parties };
}

/* ========================================================== 计票 ==== */
function tally(st, vid, vote) {
  const d = deriveMembers(st, vid);
  const head = { for: 0, against: 0, abstain: 0 };
  const weight = { for: 0, against: 0, abstain: 0 };
  let cast = 0;
  d.members.forEach((m) => {
    const c = vote.ballots[m.userId];
    if (!c) return;
    cast++;
    const cc = c === 'pass' ? 'abstain' : c;
    head[cc] = (head[cc] || 0) + 1;
    weight[cc] = (weight[cc] || 0) + m.weight;
  });
  /* 主席团代管票：计入票数、影响门槛 */
  const pp = st.parliaments[vid];
  const plan = pp && pp.weightPlan;
  if (plan && plan.chair) {
    weight.for += Number(plan.chair['for']) || 0;
    weight.against += Number(plan.chair.against) || 0;
    weight.abstain += Number(plan.chair.abstain) || 0;
  }
  weight.for = round2(weight.for); weight.against = round2(weight.against); weight.abstain = round2(weight.abstain);
  const present = d.members.filter((m) => m.present).length;
  const totalWeight = plan && plan.total != null ? plan.total : d.totalWeight;
  return { head, weight, cast, present, registered: d.registered, totalWeight };
}

function judge(st, vid, vote) {
  const t = tally(st, vid, vote);
  return { t, res: CORE.evaluateVote(vote.cond, t) };
}

/* ========================================================== 额度 ==== */
function roundKey(st) { return 'S' + st.clock.sessionNo + 'R' + st.clock.round; }

function docQuotaCat(kind) {
  const k = CORE.DOC_KINDS[kind];
  return k ? k.quota : null;
}

function quotaUsage(st, country, kind, userId) {
  const cat = docQuotaCat(kind);
  if (!cat) return 0;
  const key = roundKey(st);
  return st.docs.filter((d) => d.venue === country && d.kind === kind &&
    d.quotaCharged && d.quotaRound === key &&
    (['personal', 'intel'].includes(cat) ? d.from === userId : true)).length;
}

function quotaLimit(st, country, kind, userId) {
  const cat = docQuotaCat(kind);
  if (!cat) return Infinity;
  const cab = st.cabinets[country] || {};
  const q = cab.quota || {};
  if (cat === 'personal') {
    const seat = st.seats.find((s) => s.userId === userId);
    return (seat && seat.lead) ? (q.personal_lead != null ? q.personal_lead : 2)
      : (q.personal != null ? q.personal : 1);
  }
  if (q[cat] != null) return q[cat];
  return CORE.QUOTA_DEFAULT[cat] != null ? CORE.QUOTA_DEFAULT[cat] : 0;
}

function quotaPanel(st, country, userId) {
  const kinds = ['admin_instruction', 'personal_instruction', 'long_axis', 'intel']
    .filter((k) => !!CORE.DOC_KINDS[k]);
  return kinds.map((k) => {
    const used = quotaUsage(st, country, k, userId);
    const limit = quotaLimit(st, country, k, userId);
    return { kind: k, name: CORE.DOC_KINDS[k].name, used, limit, remaining: Math.max(0, limit - used) };
  });
}

/* ====================================================== 可见性 ==== */
function canReadDoc(d, u) {
  if (!d || !u) return false;
  if (isInsider(u)) return true;
  if (d.from === u.id) return true;
  const readers = d.readers || [];
  if (readers.includes(u.id)) return true;
  if (d.visibility === 'public') return true;
  if (d.visibility === 'internal' || d.visibility === 'secret') {
    if ((d.targets || []).includes(u.venue)) return true;
    if (readers.includes('venue:' + u.venue)) return true;
    if (d.venue === u.venue) return true;
  }
  return false;
}

/* ======================================================== 通知 ==== */
function notify(st, to, text, kind) {
  st.notices.push({ id: uid('n'), at: nowISO(), to, text, kind: kind || 'info', read: [] });
  if (st.notices.length > 300) st.notices.splice(0, st.notices.length - 300);
}
function logEv(st, actor, text, kind) {
  st.log.push({ id: uid('l'), at: nowISO(), by: actor ? (actor.name || actor.id) : 'system', text, kind: kind || 'action' });
  if (st.log.length > 800) st.log.splice(0, st.log.length - 800);
}

/* ========================================================= 命令 ==== */
const CMD = {};
const err = (m) => { const e = new Error(m); e.isBiz = true; throw e; };
const need = (u, p, msg) => { if (!can(u, p)) err(msg || '权限不足'); };

/* ---------------- 时钟 / 时间轴（第十五至十八条） ---------------- */
CMD['clock.pause'] = (st, u, a) => {
  need(u, 'timeline');
  st.clock.paused = true;
  st.clock.note = a.note || '时间轴暂停';
  st.clock.history.push({ at: nowISO(), date: st.clock.date, note: '暂停：' + st.clock.note, by: u.name });
  logEv(st, u, '暂停统一时间轴');
};
CMD['clock.resume'] = (st, u) => {
  need(u, 'timeline');
  st.clock.paused = false;
  st.clock.note = '时间轴推进中';
  st.clock.history.push({ at: nowISO(), date: st.clock.date, note: '恢复推进', by: u.name });
  logEv(st, u, '恢复统一时间轴');
};
CMD['clock.setdate'] = (st, u, a) => {
  need(u, 'timeline');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) err('日期格式应为 YYYY-MM-DD');
  st.clock.date = a.date;
  st.clock.label = dateLabel(a.date);
  st.clock.history.push({ at: nowISO(), date: a.date, note: a.note || '调整会内日期', by: u.name });
  logEv(st, u, '会内日期调整为 ' + dateLabel(a.date));
};
CMD['clock.jump'] = (st, u, a) => {
  need(u, 'timeline');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.toDate || '')) err('请填写跳跃目标日期');
  st.clock.jump = {
    id: uid('jump'), from: st.clock.date, toDate: a.toDate, toLabel: dateLabel(a.toDate),
    note: a.note || '', deadline: a.deadline || '', startedAt: nowISO(), by: u.name,
    longQuota: Number(a.longQuota || 2)
  };
  if (a.longQuota != null) {
    Object.keys(st.cabinets).forEach((k) => { st.cabinets[k].quota.long = Number(a.longQuota); });
  }
  st.clock.paused = true;
  st.clock.note = '时间跳跃：' + dateLabel(st.clock.date) + ' → ' + dateLabel(a.toDate);
  st.clock.history.push({ at: nowISO(), date: st.clock.date, note: '开始时间跳跃 → ' + dateLabel(a.toDate), by: u.name });
  notify(st, ['all'], '【IPC】宣布时间跳跃：' + dateLabel(st.clock.date) + ' → ' + dateLabel(a.toDate) +
    (a.deadline ? '，长轴指令提交期限 ' + a.deadline : ''), 'clock');
  logEv(st, u, '实施时间跳跃至 ' + dateLabel(a.toDate));
};
CMD['clock.endjump'] = (st, u) => {
  need(u, 'timeline');
  const j = st.clock.jump;
  if (!j) err('当前没有进行中的时间跳跃');
  st.clock.date = j.toDate;
  st.clock.label = dateLabel(j.toDate);
  st.clock.jump = null;
  st.clock.history.push({ at: nowISO(), date: j.toDate, note: '时间跳跃结束', by: u.name });
  notify(st, ['all'], '【IPC】时间跳跃结束，会内时间推进至 ' + dateLabel(j.toDate), 'clock');
  logEv(st, u, '结束时间跳跃，进入 ' + dateLabel(j.toDate));
};
CMD['clock.round'] = (st, u, a) => {
  need(u, 'timeline');
  st.clock.round = Math.max(1, Number(a.round || st.clock.round + 1));
  st.clock.history.push({ at: nowISO(), date: st.clock.date, note: '进入第 ' + st.clock.round + ' 回合', by: u.name });
  notify(st, ['all'], '【IPC】第 ' + st.clock.round + ' 回合开始，各类行动及文件额度已刷新', 'clock');
  logEv(st, u, '进入第 ' + st.clock.round + ' 回合');
};
CMD['clock.session'] = (st, u, a) => {
  need(u, 'timeline');
  st.clock.sessionNo = Math.max(1, Number(a.sessionNo || st.clock.sessionNo + 1));
  st.clock.round = 1;
  notify(st, ['all'], '【学团】第 ' + st.clock.sessionNo + ' 会期开始', 'clock');
  logEv(st, u, '进入第 ' + st.clock.sessionNo + ' 会期');
};

/* ---------------- 议会：开会 / 点名 / 议程 ---------------- */
CMD['parl.open'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长或驻场学团可宣布开会');
  const p = st.parliaments[a.venue]; if (!p) err('无此议会');
  const _dup = p.status === 'in_session';
  p.status = 'in_session';
  p.note = a.note || '议会开会';
  p.attendanceAt = nowISO();
  if (_dup) return { ok: true, duplicate: true };
  p.speakerLog.push({ at: nowISO(), text: '议长宣布开会' });
  logEv(st, u, (CORE.VENUES.find((v) => v.id === a.venue) || {}).name + ' 议会开会');
};
CMD['parl.suspend'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  p.status = 'suspended'; p.note = a.note || '休会';
  p.timer = null; p.speakerTimer = null;
  if (p.debate) p.debate = null;
  logEv(st, u, '宣布休会（' + (a.note || '') + '）');
};
CMD['parl.resume'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  p.status = 'in_session'; p.note = a.note || '复会';
  logEv(st, u, '宣布复会');
};
CMD['parl.unstick'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const open = (p.votes || []).filter((x) => x.status === 'open');
  open.forEach((x) => { x.status = 'closed'; x.closedAt = nowISO(); x.result = { passed: false, formula: '表决作废', note: '主持人作废' }; });
  if (p.status === 'voting') p.status = 'in_session';
  p.speakerLog.push({ at: nowISO(), text: '主持人作废未完成的表决（' + open.length + ' 项）' });
  logEv(st, u, '作废未完成表决 ' + open.length + ' 项');
  return { cleared: open.length };
};

CMD['parl.adjourn'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  p.status = 'adjourned'; p.note = a.note || '延会';
  p.debate = null;
  logEv(st, u, '宣布延会');
};
CMD['parl.attend.self'] = (st, u, a) => {
  if (!u.seatId) err('仅代表可签到');
  const p = st.parliaments[a.venue]; if (!p) err('无此议会');
  if (u.chamber !== 'parliament' || u.venue !== a.venue) err('您不是本议会成员');
  if (p.attendance.includes(u.id)) err('您已签到');
  p.attendance.push(u.id);
  p.attendanceAt = nowISO();
  p.speakerLog.push({ at: nowISO(), text: u.name + ' 签到出席' });
};
CMD['parl.attend.set'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  p.mustVote = p.mustVote || [];
  const has = p.attendance.includes(a.userId);
  if (a.present && !has) p.attendance.push(a.userId);
  if (a.present && a.voting) { if (!p.mustVote.includes(a.userId)) p.mustVote.push(a.userId); }
  else p.mustVote = p.mustVote.filter((x) => x !== a.userId);
  if (!a.present && has) p.attendance = p.attendance.filter((x) => x !== a.userId);
  p.attendanceAt = nowISO();
};
CMD['parl.attend.reset'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  st.parliaments[a.venue].attendance = [];
  st.parliaments[a.venue].mustVote = [];
};
CMD['parl.agenda.set'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  st.parliaments[a.venue].agenda = (a.items || []).filter(Boolean).map((t, i) =>
    ({ id: 'ag' + i, text: t, done: false }));
  logEv(st, u, '公布议程（' + (a.items || []).length + ' 项）');
};
CMD['parl.agenda.done'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const it = p.agenda.find((x) => x.id === a.id);
  if (it) it.done = !it.done;
};

/* ---------------- 辩论（第三十二至三十五条） ---------------- */
function newDebate(a, sourceMotion) {
  const totalSec = Math.max(60, Math.round(Number(a.totalMin || 10) * 60));
  return {
    id: uid('dbt'), form: a.form === 'open' ? 'open' : 'moderated',
    topic: a.topic || '未命名辩论', totalSec,
    perSec: Math.max(30, Math.round(Number(a.perMin || 2) * 60)),
    startedAt: null, endsAt: null,
    speaker: null, speakerUntil: null, queue: [], log: [], sourceMotion: sourceMotion || null
  };
}
CMD['parl.debate.start'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可主持辩论');
  const p = st.parliaments[a.venue];
  p.debate = newDebate(a);
  p.timer = null;
  p.speakerLog.push({ at: nowISO(), text: '开始' + (p.debate.form === 'open' ? '自由' : '主持') + '辩论：' + p.debate.topic });
  logEv(st, u, '开始辩论「' + p.debate.topic + '」');
};
CMD['parl.debate.next'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p.debate) err('当前无进行中的辩论');
  const dB = p.debate;
  if (dB.speaker) {
    const prev = st.users.find((x) => x.id === dB.speaker);
    dB.log.push({ at: nowISO(), text: '发言结束：' + (prev ? prev.name : '') });
  }
  const nxt = dB.queue.shift();
  dB.speaker = nxt ? nxt.userId : null;
  dB.speakerUntil = dB.speaker ? new Date(Date.now() + dB.perSec * 1000).toISOString() : null;
  if (dB.speaker) {
    const cur = st.users.find((x) => x.id === dB.speaker);
    dB.log.push({ at: nowISO(), text: '指定发言：' + (cur ? cur.name : '') });
  } else {
    dB.log.push({ at: nowISO(), text: '发言队列已空' });
  }
};
CMD['parl.debate.request'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  if (!p || !p.debate) err('当前无进行中的辩论');
  if (u.venue !== a.venue && !isInsider(u)) err('非本会场成员');
  if (p.debate.queue.some((x) => x.userId === u.id)) err('您已在发言队列中');
  p.debate.queue.push({ userId: u.id, name: u.name, at: nowISO() });
  notify(st, ['venue:' + a.venue], '【' + u.name + '】申请发言', 'debate');
};
CMD['parl.debate.end'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p.debate) err('当前无进行中的辩论');
  p.speakerLog.push({ at: nowISO(), text: '宣布终结辩论：' + p.debate.topic });
  p.debate = null;
  p.timer = null;
  p.speakerTimer = null;
  logEv(st, u, '宣布终结辩论');
};
CMD['parl.debate.extend'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p.debate) err('当前无进行中的辩论');
  const add = Math.max(60, Math.round(Number(a.extraMin || 5) * 60));
  p.debate.totalSec += add;
  if (p.debate.startedAt) p.debate.endsAt = new Date(Date.now() + p.debate.totalSec * 1000).toISOString();
  p.debate.log.push({ at: nowISO(), text: '延长辩论 ' + Math.round(add / 60) + ' 分钟' });
};

/* ---------------- 插话（第三十四条） ---------------- */
CMD['parl.interject.request'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  if (!p || !p.debate) err('当前无进行中的辩论');
  p.interjections.push({
    id: uid('ij'), userId: u.id, name: u.name, text: a.text || '', at: nowISO(), status: 'pending'
  });
  notify(st, ['venue:' + a.venue], '【' + u.name + '】申请插话', 'debate');
};
CMD['parl.interject.grant'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const it = p.interjections.find((x) => x.id === a.id);
  if (!it) err('无此申请');
  it.status = a.approve ? 'granted' : 'denied';
  if (a.approve && p.debate) {
    p.debate.log.push({ at: nowISO(), text: '插话（' + it.name + '）：' + it.text });
  }
};

/* ---------------- 动议（第三十七至四十二条） ---------------- */
CMD['motion.propose'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  if (['in_session', 'voting'].indexOf(p.status) < 0) err('议会未开会，不能提出动议（须先由议长宣布开会）');
  const type = CORE.MOTION_ALL.find((x) => x.id === a.type);
  if (!type) err('未知动议类型');
  st.seq.motion++;
  const m = {
    id: uid('mo'), no: st.seq.motion, type: a.type, cat: type.cat,
    title: a.title || type.name, detail: a.detail || {},
    proposer: u.id, proposerName: u.name, seconds: [], needSecond: type.needSecond,
    status: 'pending', at: nowISO(), note: '', chairNote: '', voteId: null, order: type.order
  };
  p.motions.push(m);
  notify(st, ['venue:' + a.venue], '【动议】' + u.name + ' 提出「' + type.name + '」：' + m.title, 'motion');
  logEv(st, u, '提出动议「' + type.name + '」');
  return { motionId: m.id };
};
CMD['motion.second'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const m = p.motions.find((x) => x.id === a.id);
  if (!m) err('无此动议');
  if (m.proposer === u.id) err('提案人不得附议自己的动议');
  if (m.seconds.includes(u.id)) err('已附议');
  m.seconds.push(u.id);
  if (m.status === 'pending' && m.needSecond && m.seconds.length >= 1) m.status = 'seconded';
};
CMD['motion.accept'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可受理动议');
  const p = st.parliaments[a.venue];
  const m = p.motions.find((x) => x.id === a.id);
  if (!m) err('无此动议');
  if (m.status && m.status !== 'pending' && m.status !== 'proposed') err('该动议已受理或已处理，不可重复受理');
  if (m.needSecond && m.seconds.length < 1 && !a.force) err('须至少一名议员附议（第三十七条）');
  m.status = 'accepted';
  m.chairNote = a.note || '';
  p.speakerLog.push({ at: nowISO(), text: '议长受理动议：' + m.title });
};
CMD['motion.reject'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可裁定');
  const p = st.parliaments[a.venue];
  const m = p.motions.find((x) => x.id === a.id);
  if (!m) err('无此动议');
  m.status = 'rejected';
  m.chairNote = a.note || '不予受理';
  p.speakerLog.push({ at: nowISO(), text: '议长裁定不受理动议：' + m.title + '（' + m.chairNote + '）' });
};
CMD['motion.withdraw'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const m = p.motions.find((x) => x.id === a.id);
  if (!m) err('无此动议');
  if (m.proposer !== u.id && !canChair(u, a.venue)) err('权限不足');
  if (['passed', 'failed'].includes(m.status)) err('已表决的动议不能撤回');
  m.status = 'withdrawn';
};
CMD['motion.openvote'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可主持表决');
  const p = st.parliaments[a.venue];
  const m = p.motions.find((x) => x.id === a.id);
  if (!m) err('无此动议');
  if (['in_session', 'voting'].indexOf(p.status) < 0) err('议会未开会，不能开启表决');
  if ((p.votes || []).some((v) => v.status === 'open' && v.subject && v.subject.id === m.id))
    err('该动议已有进行中的表决');
  const type = CORE.MOTION_ALL.find((x) => x.id === m.type);
  st.seq.vote++;
  const v = {
    id: uid('vote'), no: st.seq.vote, venue: a.venue,
    subject: { type: 'motion', id: m.id, title: type.name + '：' + m.title },
    cond: clone(type.cond), basis: type.cond.basis,
    method: a.method || 'voice', division: 'lobby',
    status: 'open', openedAt: nowISO(), closedAt: null,
    ballots: {}, manual: null, result: null, tally: null, openedBy: u.name
  };
  p.votes.push(v);
  m.status = 'voting';
  m.voteId = v.id;
  if (p.status === 'in_session') p.status = 'voting';
  logEv(st, u, '就动议「' + type.name + '」开始表决');
  return { voteId: v.id };
};
CMD['motion.consent'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可裁定');
  const p = st.parliaments[a.venue];
  const m = p.motions.find((x) => x.id === a.id);
  if (!m) err('无此动议');
  const type = CORE.MOTION_ALL.find((x) => x.id === m.type);
  if (type.cond.rule !== 'unanimous' && type.cond.rule !== 'unanimous_or_majority')
    err('该动议须付诸表决，不得以无异议方式通过');
  m.status = 'passed';
  m.result = { passed: true, by: 'consent', formula: '出席议员无异议', note: '议长裁定无异议', threshold: 0 };
  applyMotionEffect(st, a.venue, m, u);
  logEv(st, u, '裁定动议无异议通过：' + m.title);
};

/* ---------------- 表决 ---------------- */
/* 批量计票：一次记完整个会场的出席议员（唱名时省点击） */
CMD['vote.castAll'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可代为记录');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const v = (p.votes || []).find((x) => x.id === a.voteId);
  if (!v) err('无此表决');
  if (v.status !== 'open') err('表决已结束');
  const choice = ['for', 'against', 'abstain'].indexOf(a.choice) >= 0 ? a.choice : 'for';
  const d = deriveMembers(st, a.venue);
  let n = 0;
  d.members.forEach((m) => {
    if (!m.present) return;
    if (choice === 'abstain' && m.mustVote) return;
    v.ballots[m.userId] = choice;
    n++;
  });
  logEv(st, u, '批量记录 ' + n + ' 票：' + ({ for: '赞成', against: '反对', abstain: '弃权' }[choice]));
  return { cast: n };
};

CMD['vote.cast'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const v = p && p.votes.find((x) => x.id === a.voteId);
  if (!v) err('无此表决');
  if (v.status !== 'open') err('表决已结束');
  /* 主持人可代记录（唱名计票），代表本人投票则记录自己 */
  const targetId = a.asUserId && canChair(u, a.venue) ? a.asUserId : u.id;
  const me = deriveMembers(st, a.venue).members.find((m) => m.userId === targetId);
  if (!me) err('该席位不是本议会成员，无表决权');
  if (!me.present) err('该议员未出席本次会议（出席议员方享有表决权）');
  if (!['for', 'against', 'abstain', 'pass'].includes(a.choice)) err('无效选项');
  const must = (st.parliaments[a.venue].mustVote || []).includes(targetId);
  if (must && a.choice === 'abstain') err('该议员为「出席并投票」，不得弃权');
  v.ballots[targetId] = a.choice;
};
CMD['vote.manual'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可录入口头表决结果');
  const p = st.parliaments[a.venue];
  const v = p.votes.find((x) => x.id === a.voteId);
  if (!v) err('无此表决');
  v.manual = {
    head: { for: Number(a['for'] || 0), against: Number(a.against || 0), abstain: Number(a.abstain || 0) },
    weight: { for: Number(a.wfor || 0), against: Number(a.wagainst || 0), abstain: Number(a.wabstain || 0) },
    by: u.name
  };
};
CMD['vote.close'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可宣布表决结果');
  const p = st.parliaments[a.venue];
  const v = p.votes.find((x) => x.id === a.voteId);
  if (!v) err('无此表决');
  if (v.status !== 'open') err('表决已结束');

  let t, res;
  if (v.manual) {
    const base = tally(st, a.venue, v);
    t = {
      head: v.manual.head, weight: v.manual.weight,
      cast: v.manual.head['for'] + v.manual.head.against,
      present: base.present, registered: base.registered, totalWeight: base.totalWeight
    };
    res = CORE.evaluateVote(v.cond, t);
  } else {
    const j = judge(st, a.venue, v);
    t = j.t; res = j.res;
  }
  v.status = 'closed';
  v.closedAt = nowISO();
  v.tally = t;
  v.result = res;
  v.closedBy = u.name;

  if (v.subject.type === 'motion') {
    const m = p.motions.find((x) => x.id === v.subject.id);
    if (m) {
      m.status = res.passed ? 'passed' : 'failed';
      m.result = res;
      if (res.passed) applyMotionEffect(st, a.venue, m, u);
    }
  } else if (v.subject.type === 'bill_final') {
    const b = p.bills.find((x) => x.id === v.subject.id);
    if (b) {
      b.status = res.passed ? 'passed' : 'rejected';
      b.stage = res.passed ? 'passed' : 'rejected';
      b.finalVote = v.id;
      p.activeBillId = null;
      p.speakerLog.push({ at: nowISO(), text: '议案「' + b.title + '」' + (res.passed ? '通过' : '未获通过') });
    }
  } else if (v.subject.type === 'amendment') {
    const b = p.bills.find((x) => x.id === v.subject.billId);
    const am = b && b.amendments.find((x) => x.id === v.subject.id);
    if (am) {
      am.status = res.passed ? 'passed' : 'failed';
      if (res.passed && !am.text_applied) am.text_applied = am.text;
      /* 表决后从待定清单移除，否则将永远无法进入最终表决（第四十八条） */
      if (b) b.pending = (b.pending || []).filter((x) => x !== am.id);
    }
  } else if (v.subject.type === 'divide') {
    const b = p.bills.find((x) => x.id === v.subject.id);
    if (b) b.divideResults = (b.divideResults || []).concat([{ segment: v.subject.segment, passed: res.passed }]);
  }

  if (p.status === 'voting') p.status = 'in_session';
  logEv(st, u, '宣布表决结果：' + (res.passed ? '通过' : '未通过') + '（' + res.formula + '）');
};

function applyMotionEffect(st, vid, m, u) {
  const p = st.parliaments[vid];
  const d = m.detail || {};
  const mins = (x) => Math.max(1, Number(x || 10));
  switch (m.type) {
    case 'moderated_debate':
    case 'open_debate': {
      p.debate = newDebate({
        form: m.type === 'open_debate' ? 'open' : 'moderated',
        topic: d.topic || m.title, totalMin: d.totalMin, perMin: d.perMin
      }, m.id);
      p.speakerLog.push({ at: nowISO(), text: '动议通过，开始' + (p.debate.form === 'open' ? '自由' : '主持') + '辩论：' + p.debate.topic });
      break;
    }
    case 'extend_debate':
      if (p.debate) {
        const add = Math.round(mins(d.extraMin || 5) * 60);
        p.debate.totalSec += add;
        p.debate.endsAt = new Date(Date.now() + p.debate.totalSec * 1000).toISOString();
        p.debate.log.push({ at: nowISO(), text: '动议通过，延长 ' + Math.round(add / 60) + ' 分钟' });
      }
      break;
    case 'close_debate':
      p.debate = null;
      p.speakerLog.push({ at: nowISO(), text: '动议通过，终结辩论' });
      break;
    case 'take_up': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) { b.stage = 'consultation'; b.status = 'active'; p.activeBillId = b.id; }
      break;
    }
    case 'suspend_bill': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) b.status = 'suspended';
      break;
    }
    case 'resume_bill': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) b.status = 'active';
      break;
    }
    case 'no_debate': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) b.noDebate = true;
      break;
    }
    case 'divide_vote': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) b.divide = true;
      break;
    }
    case 'amend': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) {
        b.amendments.push({
          id: uid('am'), kind: 'amendment', target: d.target || '全文', text: d.text || m.title,
          proposer: m.proposer, proposerName: m.proposerName, status: 'passed', at: nowISO(), byMotion: m.id
        });
      }
      break;
    }
    case 'confidence': {
      const cab = st.cabinets[vid];
      if (cab) {
        cab.history.push({
          at: nowISO(), type: 'confidence',
          text: '议会通过对' + (d.target || '政府') + '的不信任案，政治后果待 IPC 推演', target: d.target || '政府'
        });
        notify(st, ['ipc', 'all'], '【政治】' + vid.toUpperCase() + ' 议会通过对' + (d.target || '政府') +
          '的不信任动议，请 IPC 推演政治后果', 'political');
      }
      break;
    }
    case 'policy_approve':
      notify(st, ['ipc'], '【政治】' + vid.toUpperCase() + ' 议会通过政策批准动议：' + (d.policy || m.title), 'political');
      break;
    case 'repeal_decree': {
      const cab = st.cabinets[vid];
      if (cab && d.decreeId) {
        const dec = cab.decrees.find((x) => x.id === d.decreeId || x.title === d.decreeId);
        if (dec) dec.status = 'repealed';
      }
      break;
    }
    case 'recess':
    case 'emergency_recess':
      p.status = 'suspended';
      p.note = m.type === 'emergency_recess' ? '紧急休会' : '常规休会';
      p.debate = null;
      break;
    case 'resume_session':
      p.status = 'in_session';
      p.note = '复会';
      break;
    case 'moderated_caucus':
    case 'unmoderated_caucus': {
      const caucus = m.type === 'unmoderated_caucus';
      const totalSec = Math.round(mins(d.totalMin) * 60);
      p.debate = {
        id: uid('cau'), kind: 'caucus',
        form: caucus ? 'open' : 'moderated',
        topic: d.topic || (caucus ? '自由磋商' : '有主持核心磋商'),
        totalSec, perSec: Math.max(30, Math.round(mins(d.perMin || 1) * 60)),
        startedAt: null, endsAt: null,
        speaker: null, speakerUntil: null, queue: [], log: [], sourceMotion: m.id
      };
      p.speakerLog.push({ at: nowISO(), text: (caucus ? '自由磋商' : '有主持核心磋商') + '：' + p.debate.topic });
      break;
    }
    case 'extend_caucus':
      if (p.debate) {
        const add = Math.round(mins(d.extraMin || 5) * 60);
        p.debate.totalSec += add;
        p.debate.endsAt = new Date(Date.now() + p.debate.totalSec * 1000).toISOString();
        p.debate.log.push({ at: nowISO(), text: '磋商延长 ' + Math.round(add / 60) + ' 分钟' });
      }
      break;
    case 'close_speakers':
      p.speakersClosed = true;
      p.speakerLog.push({ at: nowISO(), text: '发言名单结束' });
      break;
    case 'suspend_meeting':
      p.status = 'suspended';
      p.note = '暂停会议' + (d.until ? '至 ' + d.until : '');
      p.debate = null;
      break;
    case 'adjourn_meeting':
      p.status = 'adjourned';
      p.note = '延会';
      p.debate = null;
      break;
    case 'introduce_dr': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) {
        p.drSeq = (p.drSeq || 0) + 1;
        b.drNo = (vid === 'uk' ? 'UK' : vid === 'fr' ? 'FR' : 'X') + '/DR/' + p.drSeq;
        b.stage = 'introduced';
        b.status = 'active';
        b.introducedAt = nowISO();
        p.activeBillId = b.id;
      }
      break;
    }
    case 'division': {
      const b = p.bills.find((x) => x.id === d.billId);
      if (b) b.divide = true;
      break;
    }
    case 'rollcall': {
      const open = (p.votes || []).filter((v) => v.status === 'open');
      open.forEach((v) => { v.method = 'rollcall'; });
      break;
    }
    case 'revote': {
      const last = (p.votes || []).filter((v) => v.status === 'closed').pop();
      if (last) {
        st.seq.vote++;
        const nv = JSON.parse(JSON.stringify(last));
        nv.id = uid('vote'); nv.no = st.seq.vote; nv.status = 'open';
        nv.openedAt = nowISO(); nv.closedAt = null; nv.ballots = {}; nv.manual = null;
        nv.result = null; nv.tally = null; nv.openedBy = u.name;
        nv.subject.title = '重新表决：' + last.subject.title;
        p.votes.push(nv);
        p.status = 'voting';
      }
      break;
    }
  }
}

/* ---------------- 口头质询（第三十条） ---------------- */
CMD['q.ask'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  if (p.status !== 'in_session') err('议会未开会');
  st.seq.q++;
  p.questions.push({
    id: uid('q'), no: st.seq.q, from: u.id, fromName: u.name,
    target: a.target || '内阁', text: a.text || '', at: nowISO(),
    status: 'asked', answer: null, followup: null, followupAnswer: null
  });
  notify(st, ['venue:' + a.venue], '【口头质询】' + u.name + ' 质询 ' + (a.target || '内阁'), 'question');
};
CMD['q.answer'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const q = p && p.questions.find((x) => x.id === a.id);
  if (!q) err('无此质询');
  q.answer = { text: a.text || '', at: nowISO(), by: u.name, restricted: !!a.restricted, reason: a.reason || '' };
  q.status = 'answered';
};
CMD['q.followup'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const q = p && p.questions.find((x) => x.id === a.id);
  if (!q) err('无此质询');
  if (q.followup) err('补充质询仅限一次（第三十条）');
  if (q.from !== u.id) err('仅质询者可提出补充质询');
  q.followup = { text: a.text || '', at: nowISO() };
  q.status = 'followup';
};
CMD['q.followupAnswer'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const q = p && p.questions.find((x) => x.id === a.id);
  if (!q) err('无此质询');
  q.followupAnswer = { text: a.text || '', at: nowISO(), by: u.name };
  q.status = 'closed';
};

/* ---------------- 问题与裁决（第一百三十九至一百四十一条） ---------------- */
CMD['point.raise'] = (st, u, a) => {
  st.seq.point++;
  const pt = {
    id: uid('pt'), no: st.seq.point, venue: a.venue || u.venue, kind: a.kind,
    text: a.text || '', by: u.id, byName: u.name, at: nowISO(),
    status: 'pending', ruling: null, appeal: null
  };
  st.points.push(pt);
  notify(st, a.kind === 'order' ? ['venue:' + (a.venue || u.venue)] : ['ipc', 'venue:' + (a.venue || u.venue)],
    '【' + (a.kind === 'order' ? '程序性问题' : '实质性问题') + '】' + u.name + '：' + (a.text || '').slice(0, 40), 'point');
  logEv(st, u, '提出' + (a.kind === 'order' ? '程序性' : '实质性') + '问题');
  return { pointId: pt.id };
};
CMD['point.rule'] = (st, u, a) => {
  const pt = st.points.find((x) => x.id === a.id);
  if (!pt) err('无此问题');
  if (pt.kind !== 'substance' && !canChair(u, pt.venue) && !isDh(u)) err('此类问题由会议主持人裁决');
  if (pt.kind === 'substance' && !isIpc(u) && !isDh(u) && !canChair(u, pt.venue)) err('实质性问题由 IPC 裁决');
  pt.ruling = { text: a.ruling || '', action: a.action || '', at: nowISO(), by: u.name, byRole: u.role };
  pt.status = 'ruled';
  logEv(st, u, '作出裁决：' + (a.ruling || ''));
};
CMD['point.appeal'] = (st, u, a) => {
  const pt = st.points.find((x) => x.id === a.id);
  if (!pt) err('无此问题');
  if (pt.status !== 'ruled') err('裁决作出后方可提请复核');
  pt.appeal = { reason: a.reason || '', at: nowISO(), by: u.name, status: 'pending' };
  notify(st, ['dh', 'staff'], '【复核申请】' + u.name + ' 对裁决提出异议', 'point');
  logEv(st, u, '就裁决提请学团复核');
};
CMD['point.review'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('复核由学团作出');
  const pt = st.points.find((x) => x.id === a.id);
  if (!pt || !pt.appeal) err('无复核申请');
  pt.appeal.status = a.decision === 'uphold' ? 'upheld' : 'revised';
  pt.appeal.note = a.note || '';
  pt.appeal.by = u.name;
  pt.status = 'reviewed';
  logEv(st, u, '复核裁决：' + (a.decision === 'uphold' ? '维持原裁决' : '变更原裁决'));
};

/* ---------------- 议案（第四十三至五十七条） ---------------- */
const LIMITS = { title: 200, clause: 2000, clauses: 500, person: 60, preamble: 4000, body: 20000 };

function checkLen(v, max, label) {
  if (v == null) return;
  if (String(v).length > max) err(label + '超过 ' + max + ' 字上限（当前 ' + String(v).length + ' 字）');
}

CMD['bill.submit'] = (st, u, a) => {

  checkLen(a.title, LIMITS.title, '议案名称');
  checkLen(a.preamble, LIMITS.preamble, '序言');
  if (Array.isArray(a.clauses)) {
    if (a.clauses.length > LIMITS.clauses) err('条文数量超过 ' + LIMITS.clauses + ' 条上限（当前 ' + a.clauses.length + ' 条）');
    a.clauses.forEach(function (c, i) { checkLen(c, LIMITS.clause, '第 ' + (i + 1) + ' 条'); });
  }
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  if (!a.title) err('请填写议案名称');
  st.seq.bill++;
  const b = {
    id: uid('bill'), no: st.seq.bill, venue: a.venue,
    title: a.title, kind: a.kind === 'private' ? 'private' : 'government',
    proposer: u.id, proposerName: u.name,
    sponsors: String(a.sponsors || '').split(/[,，、\s]+/).filter(Boolean),
    signatories: String(a.signatories || '').split(/[,，、\s]+/).filter(Boolean),
    drNo: null, threshold: a.threshold === 'two_thirds' ? 'two_thirds' : 'majority',
    preamble: a.preamble || '',
    clauses: (a.clauses || []).filter((x) => x && (x.text || typeof x === 'string'))
      .map((x, i) => ({ id: 'c' + (i + 1), no: i + 1, text: typeof x === 'string' ? x : x.text, note: '' })),
    stage: 'submitted', status: 'submitted', at: nowISO(),
    amendments: [], pending: [], divide: false, noDebate: false,
    finalVote: null, assent: null, withdrawn: false
  };
  p.bills.push(b);
  notify(st, ['venue:' + a.venue], '【议案】' + u.name + ' 提交' + (b.kind === 'government' ? '政府议案' : '私人议员议案') + '：' + b.title, 'bill');
  logEv(st, u, '提交议案「' + b.title + '」');
  return { billId: b.id };
};
CMD['roster.weight'] = (st, u, a) => {
  if (!isDh(u) && !canChair(u, a.venue || '')) err('权限不足');
  const s = st.seats.find((x) => x.id === a.id || x.person === a.person);
  if (!s) err('无此席位');
  s.weight = Math.max(0, Number(a.weight) || 0);
  s.party = s.party;
  logEv(st, u, '设置 ' + s.person + ' 票权 ' + s.weight);
  return { ok: true, weight: s.weight };
};

/* 2) 总票仓与主席团代管票 */
CMD['parl.weights'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可调票仓');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const plan = p.weightPlan || { chair: { for: 0, against: 0, abstain: 0 } };
  if (a.total != null) plan.total = Math.max(0, Number(a.total) || 0);
  if (a.chair) {
    plan.chair = {
      for: Math.max(0, Number(a.chair['for']) || 0),
      against: Math.max(0, Number(a.chair.against) || 0),
      abstain: Math.max(0, Number(a.chair.abstain) || 0)
    };
  }
  p.weightPlan = plan;
  logEv(st, u, '调整票仓：总额 ' + plan.total + '，代管 赞成' + plan.chair['for'] + '/反对' + plan.chair.against + '/弃权' + plan.chair.abstain);
  return { ok: true };
};

CMD['bill.edit'] = (st, u, a) => {

  checkLen(a.title, LIMITS.title, '议案名称');
  checkLen(a.preamble, LIMITS.preamble, '序言');
  if (Array.isArray(a.clauses)) {
    if (a.clauses.length > LIMITS.clauses) err('条文数量超过 ' + LIMITS.clauses + ' 条上限');
    a.clauses.forEach(function (c, i) { checkLen(c, LIMITS.clause, '第 ' + (i + 1) + ' 条'); });
  }
  const p = st.parliaments[a.venue];
  const b = p && p.bills.find((x) => x.id === a.id);
  if (!b) err('无此草案');
  if (b.proposer !== u.id && !canChair(u, a.venue)) err('权限不足');
  if (['introduced', 'final', 'passed', 'rejected'].includes(b.stage))
    err('已介绍或已表决的草案不能直接修改，请走修正案程序');
  if (a.title != null) b.title = a.title;
  if (a.preamble != null) b.preamble = a.preamble;
  if (a.sponsors != null) b.sponsors = String(a.sponsors).split(/[,，、\s]+/).filter(Boolean);
  if (a.signatories != null) b.signatories = String(a.signatories).split(/[,，、\s]+/).filter(Boolean);
  if (a.threshold) b.threshold = a.threshold === 'two_thirds' ? 'two_thirds' : 'majority';
  if (Array.isArray(a.clauses)) {
    b.clauses = a.clauses.map((t) => String(t).trim()).filter(Boolean)
      .map((t, i) => ({ id: 'c' + (i + 1), no: i + 1, text: t, note: '' }));
  }
  b.updatedAt = nowISO();
  logEv(st, u, '修改草案「' + b.title + '」');
  return { ok: true };
};

CMD['bill.distribute'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可分发议案');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  b.stage = 'distributed';
  b.status = 'distributed';
  p.speakerLog.push({ at: nowISO(), text: '议长分发议案：' + b.title });
};
CMD['bill.stage'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可推进议案阶段');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  const stages = ['submitted', 'distributed', 'consultation', 'scrutiny', 'final', 'passed', 'rejected'];
  if (!stages.includes(a.stage)) err('未知阶段');
  const order = { submitted: 0, distributed: 1, consultation: 2, scrutiny: 3, final: 4, passed: 5, rejected: 5 };
  if (a.stage === 'final' && (order[b.stage] || 0) < 1)
    err('议案须先经审核分发、磋商与审议，方可付诸最终表决（第四十三、四十九条）');
  if ((order[a.stage] || 0) < (order[b.stage] || 0))
    err('不能退回已完成的阶段');
  if (a.stage === 'final' && (b.pending || []).length)
    err('尚有修正案未达成一致，须于最终表决前处理（第四十八条）');
  b.stage = a.stage;
  if (a.stage === 'consultation') { b.status = 'active'; p.activeBillId = b.id; }
  if (a.stage === 'scrutiny') { b.status = 'active'; b.scrutinyStartedAt = nowISO(); }
  if (a.stage === 'final') {
    b.status = 'final';
    st.seq.vote++;
    const v = {
      id: uid('vote'), no: st.seq.vote, venue: a.venue,
      subject: { type: 'bill_final', id: b.id, title: '最终表决：' + b.title },
      cond: { basis: 'weight', rule: b.threshold === 'two_thirds' ? 'two_thirds' : 'majority' }, basis: 'weight',
      method: 'division', division: 'lobby', status: 'open',
      openedAt: nowISO(), ballots: {}, manual: null, result: null, tally: null, openedBy: u.name
    };
    p.votes.push(v);
    b.finalVote = v.id;
    p.status = 'voting';
    logEv(st, u, '就议案「' + b.title + '」付诸最终表决');
  }
  p.speakerLog.push({ at: nowISO(), text: '议案「' + b.title + '」进入阶段：' + a.stage });
};
CMD['bill.amend'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const b = p && p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  if (!['consultation', 'scrutiny'].includes(b.stage)) err('当前阶段不受理修正案');
  const am = {
    id: uid('am'), kind: a.kind === 'sub' ? 'subamendment' : 'amendment',
    parentId: a.parentId || null,
    target: a.target || '全文', text: a.text || '',
    proposer: u.id, proposerName: u.name, status: 'objected', at: nowISO(), note: ''
  };
  b.amendments.push(am);
  p.speakerLog.push({ at: nowISO(), text: '修正案提出（' + am.target + '）：' + am.text });
  return { amendId: am.id };
};
CMD['bill.amend.consent'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  const am = b && b.amendments.find((x) => x.id === a.amendId);
  if (!am) err('无此修正案');
  am.status = 'accepted';
  am.note = '无议员反对，径行纳入议案文本（第四十八条）';
  b.pending = (b.pending || []).filter((x) => x !== am.id);
};
CMD['bill.amend.pending'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  const am = b && b.amendments.find((x) => x.id === a.amendId);
  if (!am) err('无此修正案');
  am.status = 'pending';
  if (!b.pending.includes(am.id)) b.pending.push(am.id);
  am.note = '有议员反对且未达成一致，作为待定内容置于括号内（第四十八条）';
};
CMD['bill.amend.vote'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可付诸表决');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  const am = b && b.amendments.find((x) => x.id === a.amendId);
  if (!am) err('无此修正案');
  st.seq.vote++;
  const v = {
    id: uid('vote'), no: st.seq.vote, venue: a.venue,
    subject: { type: 'amendment', id: am.id, billId: b.id, title: '修正案表决：' + am.target },
    cond: { basis: 'weight', rule: 'majority' }, basis: 'weight', method: 'division',
    status: 'open', openedAt: nowISO(), ballots: {}, manual: null, result: null, tally: null, openedBy: u.name
  };
  p.votes.push(v);
  am.status = 'voting';
  am.voteId = v.id;
  p.status = 'voting';
};
/* 第四十六条：提案人针对条款质询作出回应 */
CMD['bill.response'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const b = p && p.bills.find((x) => x.id === a.id);
  if (!b) err('无此草案');
  b.responses = b.responses || [];
  b.responses.push({ at: nowISO(), clause: Number(a.clause || 0), by: u.name, text: a.text || '' });
  logEv(st, u, '就第 ' + (Number(a.clause || 0) + 1) + ' 条作出回应');
};

/* 第四十九、五十四条：确认最终文本 */
CMD['bill.finalText'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('仅议长可确认最终文本');
  const p = st.parliaments[a.venue];
  const b = p && p.bills.find((x) => x.id === a.id);
  if (!b) err('无此草案');
  if ((b.pending || []).length) err('尚有修正案未达成一致，须先处理（第四十八条）');
  b.finalText = String(a.text || '');
  b.finalizedAt = nowISO();
  logEv(st, u, '确认草案「' + b.title + '」最终文本');
  return { ok: true };
};

CMD['bill.withdraw'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  const mine = b.proposer === u.id;
  if (!mine && !canChair(u, a.venue)) err('权限不足');
  if (!mine && (b.amendments || []).some((x) => x.status === 'passed' || x.status === 'accepted'))
    err('已经修正的议案须经议会同意方可撤回（第五十三条）');
  if (['passed', 'rejected'].includes(b.status)) err('已表决的议案不能撤回');
  b.withdrawn = true;
  b.status = 'withdrawn';
  b.pending = [];
  (p.votes || []).forEach((v) => {
    if (v.status === 'open' && v.subject && v.subject.type === 'amendment' && v.subject.billId === b.id) {
      v.status = 'closed'; v.closedAt = nowISO();
      v.result = { passed: false, formula: '议案已撤回，表决作废' };
    }
  });
  if (p.status === 'voting' && !(p.votes || []).some((v) => v.status === 'open')) p.status = 'in_session';
  p.activeBillId = null;
  logEv(st, u, '撤回议案「' + b.title + '」');
};
CMD['bill.assent'] = (st, u, a) => {
  if (!isIpc(u) && !isDh(u)) err('批准程序由 IPC 模拟');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  b.assent = { result: a.result || 'granted', note: a.note || '', at: nowISO(), by: u.name };
  b.status = a.result === 'refused' ? 'assent_refused' : 'assent';
  logEv(st, u, '就议案「' + b.title + '」模拟批准程序：' + (a.result === 'refused' ? '不予批准' : '批准'));
};

/* ---------------- 内阁（第六十九至九十一条） ---------------- */
CMD['cab.open'] = (st, u, a) => {
  if (!canCab(u, st, a.venue)) err('仅阁首或阁指可召集内阁会议（第八十条）');
  const c = st.cabinets[a.venue];
  c.status = 'meeting';
  c.meeting = {
    id: uid('cm'), openedAt: nowISO(), closedAt: null, by: u.name,
    agenda: (a.agenda || CORE.SEED_AGENDA[a.venue] || []).map((t, i) => ({ id: 'ca' + i, text: t, done: false })),
    mode: null, items: [], discussions: [], resolutions: [], minutes: []
  };
  c.history.push({ at: nowISO(), text: '内阁会议开始，由 ' + u.name + ' 召集' });
  notify(st, ['venue:' + a.venue], '【内阁】内阁会议开始，日常办公及常规指令提交暂行停止（第八十一条）', 'cabinet');
  logEv(st, u, '召集内阁会议');
};
CMD['cab.close'] = (st, u, a) => {
  if (!canCab(u, st, a.venue)) err('权限不足');
  const c = st.cabinets[a.venue];
  if (c.meeting) {
    c.meeting.closedAt = nowISO();
    c.history.push({ at: nowISO(), text: '内阁会议结束，恢复日常办公' });
  }
  c.status = 'daily';
  logEv(st, u, '宣布内阁会议结束，恢复日常办公');
};
CMD['cab.item.add'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  if (!c.meeting) err('当前无内阁会议');
  st.seq.item++;
  c.meeting.items.push({
    id: uid('ci'), no: st.seq.item, title: a.title || '未命名议题',
    presenter: a.presenter || u.name, background: a.background || '',
    kind: a.kind || 'cross', status: 'open', at: nowISO()
  });
  notify(st, ['venue:' + a.venue], '【内阁】新增议题：' + (a.title || ''), 'cabinet');
};
CMD['cab.mode'] = (st, u, a) => {
  if (!canCab(u, st, a.venue)) err('权限不足');
  const c = st.cabinets[a.venue];
  if (!c.meeting) err('当前无内阁会议');
  c.meeting.mode = a.mode === 'open' ? 'open' : 'moderated';
};
CMD['cab.speak'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  if (!c.meeting) err('当前无内阁会议');
  if (u.venue !== a.venue && !isInsider(u)) err('非本会场成员不得参与');
  c.meeting.discussions.push({
    id: uid('cd'), userId: u.id, name: u.name, text: a.text || '',
    itemId: a.itemId || null, at: nowISO()
  });
};
CMD['cab.res'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  if (!c.meeting) err('当前无内阁会议');
  st.seq.res++;
  c.meeting.resolutions.push({
    id: uid('cr'), no: st.seq.res, title: a.title || '未命名决议', text: a.text || '',
    itemId: a.itemId || null, proposer: u.id, proposerName: u.name,
    approvals: [], headApproved: false, status: 'draft', at: nowISO(), note: ''
  });
};
CMD['cab.res.approve'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  const r = c.meeting && c.meeting.resolutions.find((x) => x.id === a.id);
  if (!r) err('无此决议');
  if (r.approvals.includes(u.id)) err('已表示同意');
  r.approvals.push(u.id);
  if (r.status === 'draft') r.status = 'approving';
};
CMD['cab.res.head'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  const r = c.meeting && c.meeting.resolutions.find((x) => x.id === a.id);
  if (!r) err('无此决议');
  const head = cabinetHead(st, a.venue);
  if (head !== u.id && !isDh(u) && !canChair(u, a.venue) && !(u.role === 'cabinet_lead' && u.venue === a.venue))
    err('须由阁首批准（第八十五条）');
  if (a.approve) {
    /* approvals 为同意者 id 数组；至少一名阁员同意方可批准（第八十五条） */
    const agree = Array.isArray(r.approvals) ? r.approvals : Object.keys(r.approvals || {});
    if (!agree.length) err('决议尚未经阁员同意，不得径行批准（第八十五条）');
  }
  r.headApproved = !!a.approve;
  r.status = a.approve ? 'agreed' : 'rejected';
  r.note = a.note || '';
  logEv(st, u, '决议「' + r.title + '」' + (a.approve ? '经阁首批准' : '被阁首否决'));
};
CMD['cab.quota'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  if (!isIpc(u) && !isDh(u) && !(u.role === 'cabinet_lead' && u.venue === a.venue)) err('权限不足');
  Object.assign(c.quota, a.patch || {});
  notify(st, ['venue:' + a.venue], '【额度】本回合文件额度已更新', 'quota');
  logEv(st, u, '调整 ' + a.venue.toUpperCase() + ' 文件额度');
};
CMD['cab.alloc'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  const head = cabinetHead(st, a.venue);
  if (head !== u.id && !isIpc(u) && !isDh(u)) err('行政指令额度由阁首统筹分配（第七十八条）');
  c.alloc = a.alloc || {};
  notify(st, ['venue:' + a.venue], '【额度】阁首已分配本回合行政指令额度', 'quota');
  logEv(st, u, '分配行政指令额度');
};
CMD['cab.decree'] = (st, u, a) => {
  const c = st.cabinets[a.venue];
  c.decrees.push({
    id: uid('dec'), title: a.title || '未命名法令', text: a.text || '',
    by: u.name, at: nowISO(), status: 'active', basis: a.basis || ''
  });
  logEv(st, u, '发布行政法令「' + (a.title || '') + '」');
};

/* ---------------- 文件 / 指令（第七章） ---------------- */
CMD['doc.submit'] = (st, u, a) => {
  const kind = a.kind;
  if (!CORE.DOC_KINDS[kind]) err('未知文件类型');
  const venue = a.venue || u.venue;
  if (!venue || !st.cabinets[venue]) err('请选择所属国家');
  const isInstruction = ['admin_instruction', 'personal_instruction', 'long_axis'].includes(kind);
  if (isInstruction) {
    const m = a.meta || {};
    const missing = [];
    if (!a.title) missing.push('指令名称');
    if (!m.issuer) missing.push('指令发布者');
    if (!m.executor) missing.push('指令执行者');
    if (!m.execAt) missing.push('预定执行时间');
    if (!m.scope) missing.push('信息知悉范围');
    if (!m.purpose) missing.push('行动目的');
    if (!m.content) missing.push('行动内容');
    if (!m.resources) missing.push('所需资源');
    if (missing.length) err('指令尚缺必备内容（第一百二十九条）：' + missing.join('、'));
  }
  if (kind === 'long_axis' && !st.clock.jump) err('长轴指令仅在时间跳跃期间受理（第一百二十条）');

  st.seq.doc++;
  const isMeetingDoc = !!CORE.DOC_KINDS[kind].meeting;
  const d = {
    id: uid('doc'), no: (isMeetingDoc ? 'F' : 'D') + String(st.seq.doc).padStart(4, '0'),
    kind, subkind: a.subkind || '',
    title: a.title || (CORE.DOC_KINDS[kind].name + '（未命名）'),
    body: a.body || '', meta: a.meta || {},
    venue, from: u.id, fromName: u.name,
    visibility: a.visibility || (isInstruction ? 'secret' : (isMeetingDoc ? 'internal' : 'public')),
    meeting: isMeetingDoc,
    readers: a.readers || [],
    targets: a.targets || [],
    status: a.status === 'draft' ? 'draft' : 'submitted', at: nowISO(),
    reviews: [], feedbacks: [],
    quotaCharged: false, quotaRound: null,
    relatedBill: a.relatedBill || null, relatedDoc: a.relatedDoc || null,
    urgent: !!a.urgent, submitRound: roundKey(st)
  };
  st.docs.push(d);
  notify(st, ['doc.review'], '【文件】' + u.name + ' 提交' + CORE.DOC_KINDS[kind].name + '：' + d.title, 'doc');
  logEv(st, u, '提交' + CORE.DOC_KINDS[kind].name + '「' + d.title + '」');
  return { docId: d.id };
};
CMD['doc.review'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (!can(u, 'doc.review') && !canChair(u, d.venue) && !isDh(u)) err('会议文件由议长或驻场学团审核（第一百三十条）');
  d.reviews.push({ at: nowISO(), by: u.name, decision: a.decision, note: a.note || '' });
  if (a.decision === 'forward') {
    d.status = 'accepted';
    notify(st, ['venue:' + d.venue], '【文件】' + d.no + ' 已核准：' + d.title, 'doc');
  } else if (a.decision === 'return') {
    d.status = 'returned';
    notify(st, [d.from], '您的文件「' + d.title + '」被退回修改：' + (a.note || ''), 'doc');
  } else if (a.decision === 'reject') {
    d.status = 'rejected';
    notify(st, [d.from], '您的文件「' + d.title + '」不予受理：' + (a.note || ''), 'doc');
  }
  logEv(st, u, '审核文件 ' + d.no + '：' + ({ forward: '核准', return: '退回', reject: '不予受理' }[a.decision] || a.decision));
};
CMD['doc.distribute'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (!can(u, 'doc.review') && !canChair(u, d.venue) && !isDh(u)) err('权限不足');
  if (d.status !== 'accepted') err('仅已核准的文件可分发');
  d.status = 'distributed';
  d.distributedAt = nowISO();
  notify(st, ['venue:' + d.venue], '【文件已分发】' + d.title, 'doc');
  logEv(st, u, '分发文件 ' + d.no);
};
CMD['doc.archive'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (!can(u, 'doc.review') && !canChair(u, d.venue) && !isDh(u)) err('权限不足');
  if (d.status === 'archived') return { ok: true, duplicate: true };
  if (['accepted', 'distributed'].indexOf(d.status) < 0) err('仅已核准或已分发的文件可归档（第一百三十条）');
  d.status = 'archived';
  d.archivedAt = nowISO();
  logEv(st, u, '归档文件 ' + d.no);
};
CMD['doc.edit'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (d.from !== u.id && !isDh(u)) err('仅起草人可修改');
  if (['accepted', 'distributed', 'archived'].includes(d.status)) err('已核准或已分发的文件不能修改');
  if (a.title != null) d.title = a.title;
  if (a.body != null) d.body = a.body;
  if (a.subkind != null) d.subkind = a.subkind;
  d.updatedAt = nowISO();
  if (d.status === 'returned') d.status = 'submitted';
  logEv(st, u, '修改文件 ' + d.no);
};
CMD['doc.accept'] = (st, u, a) => {
  if (!isIpc(u) && !isDh(u)) err('文件由 IPC 受理');
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (!['forwarded', 'submitted', 'simulating'].includes(d.status)) err('当前状态不可受理');
  const cat = docQuotaCat(d.kind);
  if (cat && !d.quotaCharged) {
    const used = quotaUsage(st, d.venue, d.kind, d.from);
    const limit = quotaLimit(st, d.venue, d.kind, d.from);
    if (used >= limit) err('额度不足：' + CORE.DOC_KINDS[d.kind].name + ' 本回合已用 ' + used + ' / ' + limit + '，无法受理（第一百三十三条）');
    d.quotaCharged = true;
    d.quotaRound = roundKey(st);
  }
  d.status = 'accepted';
  d.acceptedAt = nowISO();
  d.acceptedBy = u.name;
  notify(st, [d.from], '您的文件「' + d.title + '」已受理' + (d.quotaCharged ? '，已扣除相应额度' : ''), 'doc');
  logEv(st, u, '受理文件 ' + d.no);
};
CMD['doc.feedback'] = (st, u, a) => {
  if (!isIpc(u) && !isDh(u)) err('推演结果由 IPC 反馈');
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  d.feedbacks.push({
    id: uid('fb'), at: nowISO(), by: u.name, text: a.text || '',
    visibility: a.visibility || d.visibility, system: a.system || 'mil',
    final: !!a.final, outcome: a.outcome || ''
  });
  d.status = a.final ? 'feedback' : 'simulating';
  notify(st, [d.from].concat(['venue:' + d.venue]), '【IPC 反馈】' + d.title + '：' + (a.text || '').slice(0, 50), 'doc');
  logEv(st, u, '反馈文件 ' + d.no);
};
CMD['doc.withdraw'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (d.from !== u.id && !isDh(u)) err('权限不足');
  if (d.status === 'feedback') err('已反馈的文件不能撤回');
  d.status = 'withdrawn';
};
CMD['doc.readers'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (d.from !== u.id && !isDh(u)) err('仅发布者可调整知悉范围');
  d.readers = Array.from(new Set((a.readers || []).concat(d.readers || [])));
  if (a.remove) d.readers = d.readers.filter((x) => x !== a.remove);
  logEv(st, u, '调整文件 ' + d.no + ' 的知悉范围');
};
CMD['doc.publish'] = (st, u, a) => {
  const d = st.docs.find((x) => x.id === a.id);
  if (!d) err('无此文件');
  if (d.from !== u.id && !can(u, 'news.publish') && !isDh(u)) err('权限不足');
  d.visibility = 'public';
  d.publishedAt = nowISO();
  logEv(st, u, '公开披露文件 ' + d.no + '（第九十九条）');
};

/* ---------------- 新闻与记者（第九十二至九十六条） ---------------- */
function publishToFeed(st, n) {
  notify(st, ['ipc'], '【新闻已发布】' + n.headline + '——政治、外交及社会影响待 IPC 推演', 'news');
  logEv(st, { name: '新闻系统' }, '发布报道「' + n.headline + '」');
}
CMD['news.draft'] = (st, u, a) => {
  if (!can(u, 'news.edit') && !isDh(u)) err('仅新闻系统可撰稿');
  st.seq.news++;
  const n = {
    id: uid('nw'), no: st.seq.news, headline: a.headline || '无标题',
    body: a.body || '', org: a.org || '本委员会通讯社',
    author: u.name, authorId: u.id, venue: a.venue || null,
    status: 'draft', at: nowISO(), publishedAt: null, note: ''
  };
  st.news.push(n);
  notify(st, ['news.publish'], '【新闻】待审稿件：' + n.headline, 'news');
  return { newsId: n.id };
};
CMD['news.review'] = (st, u, a) => {
  if (!can(u, 'news.publish') && !isDh(u)) err('权限不足');
  const n = st.news.find((x) => x.id === a.id);
  if (!n) err('无此稿件');
  n.status = a.decision === 'publish' ? 'published' : 'returned';
  n.note = a.note || '';
  if (n.status === 'published') { n.publishedAt = nowISO(); publishToFeed(st, n); }
};
CMD['news.publish'] = (st, u, a) => {
  if (!can(u, 'news.publish') && !isDh(u)) err('权限不足');
  const n = st.news.find((x) => x.id === a.id);
  if (!n) err('无此稿件');
  n.status = 'published';
  n.publishedAt = nowISO();
  publishToFeed(st, n);
};
CMD['press.open'] = (st, u, a) => {
  if (!can(u, 'news.edit') && !canChair(u, a.venue) && !isDh(u)) err('权限不足');
  st.pressConf.push({
    id: uid('pc'), venue: a.venue || u.venue, topic: a.topic || '新闻发布会',
    host: u.name, hostId: u.id, closed: !!a.closed,
    at: nowISO(), status: 'open', questions: []
  });
  notify(st, ['all'], '【新闻发布会】' + u.name + ' 举行发布会：' + (a.topic || ''), 'news');
};
CMD['press.q'] = (st, u, a) => {
  const pc = st.pressConf.find((x) => x.id === a.id);
  if (!pc) err('无此发布会');
  if (pc.status !== 'open') err('发布会已结束');
  pc.questions.push({ id: uid('pq'), from: u.name, fromId: u.id, text: a.text || '', at: nowISO(), answer: null });
};
CMD['press.a'] = (st, u, a) => {
  const pc = st.pressConf.find((x) => x.id === a.id);
  const q = pc && pc.questions.find((x) => x.id === a.qid);
  if (!q) err('无此问题');
  q.answer = { text: a.text || '', by: u.name, at: nowISO() };
};
CMD['press.close'] = (st, u, a) => {
  const pc = st.pressConf.find((x) => x.id === a.id);
  if (!pc) err('无此发布会');
  pc.status = 'closed';
};

/* ---------------- IPC：局势更新与危机 ---------------- */
CMD['crisis.add'] = (st, u, a) => {
  if (!isIpc(u) && !isDh(u)) err('局势更新由 IPC 发布');
  const c = {
    id: uid('cr'), at: nowISO(), by: u.name,
    title: a.title || '局势更新', body: a.body || '',
    system: a.system || 'mil', targets: a.targets || ['uk', 'fr', 'gr', 'tr'],
    visibility: a.visibility || 'public', venue: a.venue || null,
    round: st.clock.round, date: st.clock.date
  };
  st.crisis.push(c);
  const to = c.visibility === 'public' ? ['all'] : c.targets.map((t) => 'venue:' + t);
  notify(st, to, '【局势更新】' + c.title, 'crisis');
  logEv(st, u, '发布局势更新「' + c.title + '」');
  return { crisisId: c.id };
};
CMD['crisis.vis'] = (st, u, a) => {
  if (!isIpc(u) && !isDh(u)) err('权限不足');
  const c = st.crisis.find((x) => x.id === a.id);
  if (!c) err('无此局势更新');
  c.visibility = a.visibility || c.visibility;
  if (a.targets) c.targets = a.targets;
};

/* ---------------- 纪律 ---------------- */
CMD['disc.warn'] = (st, u, a) => {
  if (!can(u, 'discipline') && !isDh(u)) err('权限不足');
  const lv = CORE.DISCIPLINE_LEVELS.find((x) => x.id === a.level) || CORE.DISCIPLINE_LEVELS[0];
  const target = st.users.find((x) => x.id === a.userId);
  if (!target) err('无此代表');
  st.discipline.push({
    id: uid('dc'), at: nowISO(), userId: a.userId, userName: target.name,
    level: lv.id, levelName: lv.name, reason: a.reason || '', by: u.name
  });
  notify(st, [a.userId], '【纪律措施】' + lv.name + '：' + (a.reason || ''), 'warn');
  logEv(st, u, '对 ' + target.name + ' 采取' + lv.name);
};
CMD['disc.clear'] = (st, u, a) => {
  if (!can(u, 'discipline') && !isDh(u)) err('权限不足');
  st.discipline = st.discipline.filter((x) => x.id !== a.id);
};

/* ---------------- 花名册 / 席次 ---------------- */
CMD['roster.seat'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('仅学团可调整席次');
  const s = st.seats.find((x) => x.id === a.id);
  if (!s) err('无此席位');
  ['title', 'person', 'party', 'note'].forEach((k) => { if (a[k] != null) s[k] = a[k]; });
  if (a.mp != null) s.mp = !!a.mp;
  if (a.weight != null) s.weight = Number(a.weight);
  if (a.lead != null) s.lead = !!a.lead;
  const usr = st.users.find((x) => x.id === s.userId);
  if (usr) {
    if (a.person) usr.name = a.person;
    if (a.title) usr.title = a.title;
    if (a.party != null) usr.party = a.party;
  }
  logEv(st, u, '调整席位：' + s.title + ' / ' + s.person);
};
CMD['roster.party'] = (st, u, a) => {
  if (!isDh(u)) err('仅 DH 可调整政党席位');
  const p = partiesOf(st, a.venue).find((x) => x.id === a.partyId);
  if (!p) err('无此政党');
  st.partySeats[a.venue] = st.partySeats[a.venue] || {};
  st.partySeats[a.venue][a.partyId] = a.seats != null ? Number(a.seats) : p.seats;
  logEv(st, u, '调整政党席位：' + p.short + ' → ' + st.partySeats[a.venue][a.partyId]);
};
CMD['roster.pin'] = (st, u, a) => {
  if (!isDh(u)) err('仅 DH 可设置口令');
  const t = st.users.find((x) => x.id === a.userId);
  if (!t) err('无此用户');
  t.pin = a.pin || '';
};

/* ---------------- 席位登记（会议模拟的席位管理） ---------------- */
function regState(seat) {
  if (!seat.reg) return 'vacant';
  return seat.reg.status || 'approved';
}

CMD['seat.add'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('仅学团可增删席位');
  if (!a.venue || !st.cabinets[a.venue]) err('请选择会场');
  if (!a.title) err('请填写席位职务');
  st.seq.seat++;
  const chKey = { parliament: 'P', cabinet: 'C', office: 'O' }[a.chamber] || 'C';
  const same = st.seats.filter((s) => s.venue === a.venue && s.chamber === (a.chamber || 'cabinet')).length + 1;
  const seat = {
    id: 'seat_' + st.seq.seat + '_' + a.venue,
    venue: a.venue, chamber: a.chamber || 'cabinet',
    title: a.title, person: a.person || '（待定）',
    party: a.party || null, weight: a.chamber === 'parliament' ? 0 : Number(a.weight || 1),
    lead: !!a.lead, userId: null, note: a.note || '', mp: (a.chamber || 'cabinet') === 'parliament',
    code: a.venue.toUpperCase() + '-' + chKey + String(same).padStart(2, '0'),
    reg: null, open: true
  };
  st.seats.push(seat);
  const usr = {
    id: 'u_' + seat.id, name: seat.person, person: seat.person, role: 'delegate',
    venue: seat.venue, chamber: seat.chamber, seatId: seat.id,
    title: seat.title, party: seat.party, pin: '', present: false,
    onlineAt: null, system: null, country: (CORE.VENUES.find((v) => v.id === seat.venue) || {}).country || ''
  };
  seat.userId = usr.id;
  st.users.push(usr);
  logEv(st, u, '新增席位：' + seat.title + '（' + seat.code + '）');
  return { seatId: seat.id, code: seat.code };
};
CMD['seat.del'] = (st, u, a) => {
  if (!isDh(u)) err('仅 DH 可删除席位');
  const idx = st.seats.findIndex((x) => x.id === a.id);
  if (idx < 0) err('无此席位');
  const seat = st.seats[idx];
  st.users = st.users.filter((x) => x.id !== seat.userId);
  if (st.parliaments[seat.venue]) {
    st.parliaments[seat.venue].attendance = (st.parliaments[seat.venue].attendance || []).filter((x) => x !== seat.userId);
  }
  st.seats.splice(idx, 1);
  logEv(st, u, '删除席位：' + seat.title);
};

/* 批量导入 / 清空（用于替换成学团自备的席位表） */
const VENUE_ALIAS = {
  uk: 'uk', '英': 'uk', '英国': 'uk', '英国会场': 'uk',
  fr: 'fr', '法': 'fr', '法国': 'fr', '法国会场': 'fr',
  gr: 'gr', '希': 'gr', '希腊': 'gr', '希腊会场': 'gr',
  tr: 'tr', '土': 'tr', '土耳其': 'tr', '土耳其会场': 'tr'
};
const CHAMBER_ALIAS = {
  parliament: 'parliament', '议会': 'parliament', '议院': 'parliament', 'p': 'parliament',
  cabinet: 'cabinet', '内阁': 'cabinet', 'c': 'cabinet',
  office: 'office', '机构': 'office', '非内阁机构': 'office', 'o': 'office'
};

CMD['seat.import'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('仅学团可导入席位');
  const raw = String(a.text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!raw.length) err('请粘贴席位表内容');
  let created = 0;
  const skipped = [];
  raw.forEach((line, idx) => {
    if (idx === 0 && /职务|title|席位/i.test(line) && !/[,，|\t]/.test(line.split(/[,，|\t]/)[0])) return;
    const cells = line.split(/[,，|\t]+/).map((x) => x.trim());
    if (cells.length < 3) { skipped.push(line); return; }
    let venueId = VENUE_ALIAS[(cells[0] || '').toLowerCase()] || VENUE_ALIAS[cells[0]];
    if (!venueId && a.venue) venueId = a.venue;
    if (!venueId) { skipped.push(line); return; }
    const chamber = CHAMBER_ALIAS[(cells[1] || '').toLowerCase()] || CHAMBER_ALIAS[cells[1]] || 'cabinet';
    const title = cells[2];
    if (!title) { skipped.push(line); return; }
    const person = cells[3] || '（待定）';
    const party = cells[4] || null;
    const weight = Number(cells[5] || 0) || 0;

    st.seq.seat++;
    const chKey = { parliament: 'P', cabinet: 'C', office: 'O' }[chamber] || 'C';
    const same = st.seats.filter((s) => s.venue === venueId && s.chamber === chamber).length + 1;
    const seat = {
      id: 'seat_' + st.seq.seat + '_' + venueId,
      venue: venueId, chamber, title, person,
      party, weight: chamber === 'parliament' ? weight : (weight || 1),
      lead: false, userId: null, note: '', mp: chamber === 'parliament',
      code: venueId.toUpperCase() + '-' + chKey + String(same).padStart(2, '0'),
      reg: null, open: true
    };
    st.seats.push(seat);
    const usr = {
      id: 'u_' + seat.id, name: person, person, role: 'delegate',
      venue: venueId, chamber, seatId: seat.id, title, party,
      pin: '', present: false, onlineAt: null, system: null,
      country: (CORE.VENUES.find((v) => v.id === venueId) || {}).country || ''
    };
    seat.userId = usr.id;
    st.users.push(usr);
    created++;
  });
  logEv(st, u, '批量导入席位 ' + created + ' 个');
  return { created, skipped: skipped.length };
};

CMD['seat.clear'] = (st, u, a) => {
  if (!isDh(u)) err('仅 DH 可清空席位');
  if (a.confirm !== 'CLEAR') err('请确认清空');
  const n = st.seats.length;
  st.users = st.users.filter((x) => x.role !== 'delegate');
  st.seats = [];
  Object.keys(st.parliaments).forEach((vid) => { st.parliaments[vid].attendance = []; });
  logEv(st, u, '清空全部席位（' + n + ' 席）');
  return { removed: n };
};

CMD['seat.register'] = (st, u, a) => {
  const seat = st.seats.find((x) => x.userId === u.id);
  if (!seat) err('当前身份不绑定席位');
  if (!a.name) err('请填写姓名');
  seat.reg = {
    name: a.name, org: a.org || '', contact: a.contact || '',
    at: nowISO(), status: st.committee.regPolicy === 'review' && !isStaff(u) ? 'pending' : 'approved',
    by: 'self'
  };
  if (a.pin) u.pin = String(a.pin);
  logEv(st, u, '完成席位登记：' + seat.title + ' / ' + a.name);
  return { status: seat.reg.status };
};
CMD['seat.decide'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('仅学团可核准登记');
  const seat = st.seats.find((x) => x.id === a.id);
  if (!seat) err('无此席位');
  if (!seat.reg) err('该席位尚无登记申请');
  if (a.decision === 'approve') {
    seat.reg.status = 'approved';
    seat.reg.by = u.name;
    seat.reg.at2 = nowISO();
    notify(st, [seat.userId], '您的席位登记已核准：' + seat.title, 'seat');
  } else {
    seat.reg.status = 'rejected';
    seat.reg.note = a.note || '';
    seat.reg.by = u.name;
    notify(st, [seat.userId], '您的席位登记未获通过：' + (a.note || ''), 'seat');
  }
  logEv(st, u, '登记核准：' + seat.title + ' → ' + a.decision);
};
CMD['seat.release'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('仅学团可解除登记');
  const seat = st.seats.find((x) => x.id === a.id);
  if (!seat) err('无此席位');
  seat.reg = null;
  const usr = st.users.find((x) => x.id === seat.userId);
  if (usr) usr.pin = '';
  if (st.parliaments[seat.venue]) {
    st.parliaments[seat.venue].attendance = (st.parliaments[seat.venue].attendance || []).filter((x) => x !== seat.userId);
  }
  logEv(st, u, '解除席位登记：' + seat.title);
};
CMD['seat.open'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('权限不足');
  const seat = st.seats.find((x) => x.id === a.id);
  if (!seat) err('无此席位');
  seat.open = !!a.open;
};
CMD['seat.code'] = (st, u, a) => {
  if (!isDh(u) && u.role !== 'staff') err('权限不足');
  const seat = st.seats.find((x) => x.id === a.id);
  if (!seat) err('无此席位');
  const code = String(a.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9\-]{3,16}$/.test(code)) err('席位代码须为 3–16 位字母、数字或短横线');
  if (st.seats.some((x) => x.code === code && x.id !== seat.id)) err('该席位代码已被占用');
  seat.code = code;
  logEv(st, u, '重设席位代码：' + seat.title + ' → ' + code);
};
CMD['committee.reg'] = (st, u, a) => {
  if (!isDh(u)) err('仅 DH 可调整登记策略');
  if (a.regPolicy) st.committee.regPolicy = a.regPolicy === 'review' ? 'review' : 'open';
  if (a.regOpen != null) st.committee.regOpen = !!a.regOpen;
  logEv(st, u, '调整席位登记策略：' + st.committee.regPolicy + (st.committee.regOpen ? '（开放）' : '（关闭）'));
};

/* 公开登记（无需登录） */
function registerSeat(st, code, name, org, pin) {
  if (!st.committee.regOpen) err('本会当前未开放自行登记，请联系学团');
  const seat = st.seats.find((x) => (x.code || '').toUpperCase() === String(code || '').trim().toUpperCase());
  if (!seat) err('席位代码不存在，请核对后重试');
  if (seat.reg) err('该席位已被登记（' + seat.reg.name + '），如需变更请联系学团');
  if (!seat.open) err('该席位暂不开放登记');
  if (!name) err('请填写姓名');
  if (pin && String(pin).length < 4) err('口令至少 4 位');
  seat.reg = {
    name: String(name).slice(0, 24), org: String(org || '').slice(0, 40),
    at: nowISO(), status: st.committee.regPolicy === 'review' ? 'pending' : 'approved', by: 'self'
  };
  const usr = st.users.find((x) => x.id === seat.userId);
  if (usr && pin) usr.pin = String(pin);
  logEv(st, { name: name }, '登记席位 ' + seat.code + '：' + seat.title);
  return { seat, usr };
}
CMD['committee.set'] = (st, u, a) => {
  if (!isDh(u)) err('仅 DH 可修改会议信息');
  ['name', 'system', 'truncation', 'announcement'].forEach((k) => {
    if (a[k] != null) st.committee[k] = a[k];
  });
};
CMD['notice.read'] = (st, u) => {
  st.notices.forEach((n) => { if (!n.read.includes(u.id)) n.read.push(u.id); });
};

/* ============================================ 主持台：流程与名单 ==== */

/* 第二十八条：点名 → 议程公布 → 口头质询 → 主要事务审议 */
CMD['parl.step'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const valid = CORE.STEPS.map((x) => x.id);
  if (!valid.includes(a.step)) err('未知流程步骤');
  p.step = a.step;
  if (a.step === 'rollcall' && p.status === 'closed') p.status = 'closed';
  p.speakerLog.push({ at: nowISO(), text: '进入流程：' + (CORE.STEPS.find((x) => x.id === a.step) || {}).name });
  logEv(st, u, '流程推进至「' + (CORE.STEPS.find((x) => x.id === a.step) || {}).name + '」');
};

/* 发言名单（主持核心）：登记 → 依次发言 → 计时 */
CMD['parl.speakers.add'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  if (!canChair(u, a.venue)) err('权限不足');
  const names = String(a.name || '').split(/[,，、\n]+/).map((x) => x.trim()).filter(Boolean);
  if (!names.length) err('请输入发言人或从名册中选择');
  names.forEach((n) => {
    p.speakers.push({ id: uid('sp'), name: n, at: nowISO(), done: false, spokeAt: null });
  });
  logEv(st, u, '加入发言名单：' + names.join('、'));
};
CMD['parl.speakers.next'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const cur = p.speakers.filter((x) => !x.done)[0];
  if (!cur) err('发言名单中已无人待发言');
  cur.done = true;
  cur.spokeAt = nowISO();
  cur.yieldTo = a.yieldTo || 'chair';
  if (a.yieldName) cur.yieldName = a.yieldName;
  if (a.toName) cur.yieldName = a.toName;
  const perSec = Math.max(30, Math.round(Number(a.perMin || 2) * 60));
  p.speakerTimer = {
    name: cur.name, startedAt: nowISO(), yieldTo: cur.yieldTo, yieldName: cur.yieldName || '',
    until: new Date(Date.now() + perSec * 1000).toISOString(), perSec
  };
  /* 第一次点到发言人时，整场计时才开始；之后每人一段计时 */
  if (p.debate && !p.debate.startedAt) {
    p.debate.startedAt = nowISO();
    p.debate.endsAt = new Date(Date.now() + p.debate.totalSec * 1000).toISOString();
    p.timer = {
      label: (p.debate.kind === 'caucus' ? '磋商 · ' : '辩论 · ') + p.debate.topic,
      seconds: p.debate.totalSec, leftSec: p.debate.totalSec, running: true,
      startedAt: nowISO(), endsAt: p.debate.endsAt, by: u.name
    };
  }
  p.speakerLog.push({ at: nowISO(), text: '请 ' + cur.name + ' 发言（' + Math.round(perSec / 60) + ' 分钟）' });
  return { name: cur.name };
};
/* 发言名单：按点名顺序全员加入（借鉴 SpeakerList 的 Add-All） */
CMD['parl.speakers.addAll'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const names = deriveMembers(st, a.venue).members.filter((m) => m.present).map((m) => m.person);
  if (!names.length) err('尚无出席议员');
  const have = new Set((p.speakers || []).map((x) => x.name));
  let n = 0;
  names.forEach((nm) => { if (!have.has(nm)) { p.speakers.push({ id: uid('sp'), name: nm, at: nowISO(), done: false, spokeAt: null }); n++; } });
  p.speakerLog.push({ at: nowISO(), text: '按点名顺序加入发言名单 ' + n + ' 人' });
  return { added: n };
};

/* 提案人置首 / 置尾（借鉴 Move Proposer First/Last） */
CMD['parl.speakers.proposer'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const name = (st.users.find((x) => x.id === (p.debate && p.debate.proposerId)) || {}).name
    || (p.speakers.find((x) => x.proposer) || {}).name;
  const target = a.name || name;
  if (!target) err('尚未指定提案人');
  p.speakers = (p.speakers || []).filter((x) => x.name !== target);
  const entry = { id: uid('sp'), name: target, at: nowISO(), done: false, spokeAt: null };
  if (a.pos === 'first') p.speakers.unshift(entry); else p.speakers.push(entry);
  p.speakerLog.push({ at: nowISO(), text: '提案人 ' + target + (a.pos === 'first' ? ' 置于首位' : ' 置于末位') });
};

/* 上移 / 下移 */
CMD['parl.speakers.move'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const i = (p.speakers || []).findIndex((x) => x.id === a.id);
  if (i < 0) err('无此条目');
  const j = a.dir === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= p.speakers.length) return { ok: false };
  const t = p.speakers[i]; p.speakers[i] = p.speakers[j]; p.speakers[j] = t;
};

/* 点名指定某位发言（不必按顺序） */
CMD['parl.speakers.pick'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const sp = (p.speakers || []).find((x) => x.id === a.id);
  if (!sp) err('无此条目');
  if (sp.done) err('该议员已发言');
  const perSec = Math.max(30, Math.round(Number(a.perMin || 2) * 60));
  sp.done = true; sp.spokeAt = nowISO();
  p.speakerTimer = {
    name: sp.name, startedAt: nowISO(), yieldTo: 'chair',
    until: new Date(Date.now() + perSec * 1000).toISOString(), perSec
  };
  if (p.debate && !p.debate.startedAt) {
    p.debate.startedAt = nowISO();
    p.debate.endsAt = new Date(Date.now() + p.debate.totalSec * 1000).toISOString();
    p.timer = {
      label: (p.debate.kind === 'caucus' ? '磋商 · ' : '辩论 · ') + p.debate.topic,
      seconds: p.debate.totalSec, leftSec: p.debate.totalSec, running: true,
      startedAt: nowISO(), endsAt: p.debate.endsAt, by: u.name
    };
  }
  p.speakerLog.push({ at: nowISO(), text: '点名发言：' + sp.name });
  return { name: sp.name };
};

CMD['parl.speakers.remove'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  p.speakers = p.speakers.filter((x) => x.id !== a.id);
};
CMD['parl.speakers.clear'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  p.speakers = [];
  p.speakerTimer = null;
};
CMD['parl.speakers.timer'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (a.clear) { p.speakerTimer = null; return; }
  const perSec = Math.max(15, Math.round(Number(a.perMin || 2) * 60));
  p.speakerTimer = {
    name: (p.speakerTimer || {}).name || '发言', startedAt: nowISO(),
    until: new Date(Date.now() + perSec * 1000).toISOString(), perSec
  };
};

/* 主席台通用计时器（模联主持台标准件） */
CMD['parl.timer'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  if (a.action === 'clear') { p.timer = null; return; }
  if (a.action === 'pause') {
    if (!p.timer) return;
    p.timer.running = false;
    p.timer.leftSec = Math.max(0, Math.round((new Date(p.timer.endsAt).getTime() - Date.now()) / 1000));
    return;
  }
  if (a.action === 'resume') {
    if (!p.timer) return;
    const left = p.timer.leftSec != null ? p.timer.leftSec : p.timer.seconds;
    p.timer.running = true;
    p.timer.endsAt = new Date(Date.now() + left * 1000).toISOString();
    return;
  }
  const sec = Math.max(10, Math.round(Number(a.seconds || 120)));
  p.timer = {
    label: a.label || '计时', seconds: sec, leftSec: sec, running: true,
    startedAt: nowISO(), endsAt: new Date(Date.now() + sec * 1000).toISOString(), by: u.name
  };
};

/* 第四十一条：休会期间停止行使议事及表决权；恢复会议须向议长提出书面申请 */
CMD['parl.recess.request'] = (st, u, a) => {
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  p.recessReq = { by: a.by || '议会', note: a.note || '申请休会', at: nowISO(), kind: a.kind || 'recess' };
  notify(st, ['venue:' + a.venue], '【程序】' + (a.by || '议会') + ' 提出' + (a.kind === 'resume' ? '复会' : '休会') + '申请', 'parl');
  logEv(st, u, '收到' + (a.kind === 'resume' ? '复会' : '休会') + '申请：' + (a.note || ''));
};
CMD['parl.recess.answer'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const req = p.recessReq;
  if (!req) err('当前没有待处理的休会/复会申请');
  if (a.approve) {
    if (req.kind === 'resume') {
      const present = st.parliaments[a.venue].attendance.length;
      const need = Math.ceil(deriveMembers(st, a.venue).registered * 0.2);
      if (present < need) err('出席议员 ' + present + ' 人，未达复会所需人数 ' + need + ' 人（第四十一条）');
      p.status = 'in_session';
      p.step = 'business';
      p.note = '复会';
    } else {
      p.status = 'suspended';
      p.step = 'recess';
      p.note = req.note || '休会';
      p.debate = null;
    }
  }
  p.recessReq = null;
  logEv(st, u, a.approve ? '同意并执行休会/复会申请' : '驳回休会/复会申请');
};

/* ================================================ 名册（出席名单） ==== */
CMD['roster.add'] = (st, u, a) => {

  checkLen(a.name, LIMITS.person, '姓名');
  checkLen(a.title, LIMITS.person, '席位名称');
  if (!canChair(u, a.venue) && !isDh(u)) err('权限不足');
  const venue = a.venue;
  if (!st.cabinets[venue]) err('请选择会场');
  const chamber = a.chamber || ((CORE.VENUES.find((v) => v.id === venue) || {}).hasParliament ? 'parliament' : 'cabinet');
  const name = String(a.name || '').trim();
  if (!name) err('请填写姓名');
  st.seq.seat++;
  const chKey = { parliament: 'P', cabinet: 'C', office: 'O' }[chamber] || 'C';
  const same = st.seats.filter((s) => s.venue === venue && s.chamber === chamber).length + 1;
  const seat = {
    id: 'seat_' + st.seq.seat + '_' + venue,
    venue, chamber,
    title: a.title || (chamber === 'parliament' ? '议员' : (chamber === 'cabinet' ? '大臣' : '官员')),
    person: name, party: a.party || null,
    weight: chamber === 'parliament' ? Number(a.weight || 0) : Number(a.weight || 1),
    lead: !!a.lead, userId: null, note: '',
    code: venue.toUpperCase() + '-' + chKey + String(same).padStart(2, '0'),
    reg: null, open: false
  };
  st.seats.push(seat);
  const usr = {
    id: 'u_' + seat.id, name, person: name, role: 'delegate',
    venue, chamber, seatId: seat.id, title: seat.title, party: seat.party,
    pin: '', present: false, onlineAt: null, system: null,
    country: (CORE.VENUES.find((v) => v.id === venue) || {}).country || ''
  };
  seat.userId = usr.id;
  st.users.push(usr);
  logEv(st, u, '名册新增：' + name + '（' + seat.title + '）');
  return { id: seat.id };
};
CMD['roster.del'] = (st, u, a) => {
  if (!canChair(u, a.venue || '') && !isDh(u)) err('权限不足');
  const idx = st.seats.findIndex((x) => x.id === a.id);
  if (idx < 0) err('无此条目');
  const seat = st.seats[idx];
  st.users = st.users.filter((x) => x.id !== seat.userId);
  Object.keys(st.parliaments).forEach((vid) => {
    st.parliaments[vid].attendance = (st.parliaments[vid].attendance || []).filter((x) => x !== seat.userId);
  });
  st.seats.splice(idx, 1);
  logEv(st, u, '名册移除：' + seat.person);
};
CMD['roster.import'] = (st, u, a) => {
  if (!canChair(u, a.venue) && !isDh(u)) err('权限不足');
  const venue = a.venue;
  if (!st.cabinets[venue]) err('请选择会场');
  const chamber = a.chamber || ((CORE.VENUES.find((v) => v.id === venue) || {}).hasParliament ? 'parliament' : 'cabinet');
  const lines = String(a.text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (!lines.length) err('请粘贴名单');
  let n = 0;
  lines.forEach((line, i) => {
    if (i === 0 && /姓名|名字|name/i.test(line) && !/[,，|\t]/.test(line)) return;
    const cells = line.split(/[,，|\t]+/).map((x) => x.trim());
    const name = cells[0];
    if (!name) return;
    st.seq.seat++;
    const chKey = { parliament: 'P', cabinet: 'C', office: 'O' }[chamber] || 'C';
    const same = st.seats.filter((s) => s.venue === venue && s.chamber === chamber).length + 1;
    const seat = {
      id: 'seat_' + st.seq.seat + '_' + venue, venue, chamber,
      title: cells[3] || (chamber === 'parliament' ? '议员' : '大臣'),
      person: name, party: cells[1] || null,
      weight: chamber === 'parliament' ? (Number(cells[2]) || 0) : (Number(cells[2]) || 1),
      lead: false, userId: null, note: '', mp: chamber === 'parliament',
      code: venue.toUpperCase() + '-' + chKey + String(same).padStart(2, '0'),
      reg: null, open: false
    };
    st.seats.push(seat);
    const usr = {
      id: 'u_' + seat.id, name, person: name, role: 'delegate', venue, chamber,
      seatId: seat.id, title: seat.title, party: seat.party, pin: '',
      present: false, onlineAt: null, system: null,
      country: (CORE.VENUES.find((v) => v.id === venue) || {}).country || ''
    };
    seat.userId = usr.id;
    st.users.push(usr);
    n++;
  });
  logEv(st, u, '导入名册 ' + n + ' 人');
  return { created: n };
};
CMD['roster.presentAll'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  if (!p) err('无此议会');
  const mem = deriveMembers(st, a.venue).members;
  p.attendance = a.present === false ? [] : mem.map((m) => m.userId);
  p.mustVote = a.present === false ? [] : mem.map((m) => m.userId);
  p.attendanceAt = nowISO();
  p.speakerLog.push({ at: nowISO(), text: a.present === false ? '点名：全体缺席' : '点名：全体出席' });
};

/* ============================================ 议案：逐条审议与分段 ==== */
CMD['bill.clause'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const b = st.parliaments[a.venue].bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  b.clauseIndex = Math.max(0, Number(a.index || 0));
  if (a.index >= (b.clauses || []).length) b.clauseIndex = (b.clauses || []).length - 1;
  st.parliaments[a.venue].speakerLog.push({
    at: nowISO(), text: '逐条审议：宣读第 ' + (b.clauseIndex + 1) + ' 条'
  });
};
CMD['bill.divide.open'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  const seg = Number(a.segment || 1);
  st.seq.vote++;
  const v = {
    id: uid('vote'), no: st.seq.vote, venue: a.venue,
    subject: { type: 'divide', id: b.id, segment: seg, title: '分段表决 第 ' + seg + ' 段：' + b.title },
    cond: { basis: 'weight', rule: 'majority' }, basis: 'weight',
    method: 'division', status: 'open', openedAt: nowISO(),
    ballots: {}, manual: null, result: null, tally: null, openedBy: u.name
  };
  p.votes.push(v);
  p.status = 'voting';
  b.divide = true;
  logEv(st, u, '就议案「' + b.title + '」第 ' + seg + ' 段开始分段表决');
  return { voteId: v.id };
};
CMD['bill.divide.finish'] = (st, u, a) => {
  if (!canChair(u, a.venue)) err('权限不足');
  const p = st.parliaments[a.venue];
  const b = p.bills.find((x) => x.id === a.id);
  if (!b) err('无此议案');
  const res = b.divideResults || [];
  const segCount = (b.clauses || []).length;
  const passedSeg = res.filter((x) => x.passed).length;
  if (!res.length) err('尚未完成任何分段表决');
  if (passedSeg === 0) {
    b.status = 'rejected';
    b.stage = 'rejected';
    a._allFailed = true;
    logEv(st, u, '分段表决全部未获通过，议案视为未获通过（第五十二条）');
    return { allFailed: true };
  }
  /* 将获得通过的各部分合为整体，再付诸表决（第五十二条） */
  b.divideMerged = true;
  b.mergedSegments = res.filter((x) => x.passed).map((x) => x.segment);
  st.seq.vote++;
  const v = {
    id: uid('vote'), no: st.seq.vote, venue: a.venue,
    subject: { type: 'bill_final', id: b.id, title: '合并后最终表决：' + b.title },
    cond: { basis: 'weight', rule: 'majority' }, basis: 'weight',
    method: 'division', status: 'open', openedAt: nowISO(),
    ballots: {}, manual: null, result: null, tally: null, openedBy: u.name
  };
  p.votes.push(v);
  b.finalVote = v.id;
  b.status = 'final';
  b.stage = 'final';
  p.status = 'voting';
  logEv(st, u, '通过部分合为整体，付诸最终表决（共 ' + segCount + ' 段中通过 ' + passedSeg + ' 段）');
  return { voteId: v.id };
};

/* ==================================== 内阁大臣任免（第七十二条） ==== */
function inOfficeCount(st, vid) {
  return st.seats.filter((s) => s.venue === vid && s.chamber === 'cabinet').length;
}
CMD['cab.appoint'] = (st, u, a) => {
  if (!canCab(u, st, a.venue)) err('权限不足');
  const c = st.cabinets[a.venue];
  if (!c.meeting) err('大臣任免须在内阁会议中处理');
  if (!a.person) err('请填写人选');
  const app = {
    id: uid('ap'), person: a.person, role: a.role || '大臣',
    kind: a.kind === 'dismiss' ? 'dismiss' : 'appoint',
    votes: {}, status: 'open', at: nowISO(), by: u.name,
    result: null, note: a.note || ''
  };
  c.appointments = c.appointments || [];
  c.appointments.push(app);
  logEv(st, u, '提请' + (app.kind === 'dismiss' ? '免去' : '任命') + '：' + app.person + '（' + app.role + '）');
  return { id: app.id };
};
CMD['cab.appoint.vote'] = (st, u, a) => {
  if (!canCab(u, st, a.venue)) err('权限不足');
  const c = st.cabinets[a.venue];
  const app = (c.appointments || []).find((x) => x.id === a.id);
  if (!app) err('无此任免案');
  app.votes[a.memberId] = a.choice === 'yes' ? 'yes' : 'no';
};
CMD['cab.appoint.close'] = (st, u, a) => {
  if (!canCab(u, st, a.venue)) err('权限不足');
  const c = st.cabinets[a.venue];
  const app = (c.appointments || []).find((x) => x.id === a.id);
  if (!app) err('无此任免案');
  const N = inOfficeCount(st, a.venue);
  const head = cabinetHead(st, a.venue);
  if (!Object.keys(app.votes || {}).length) err('尚无大臣投票，不能关闭表决');
  const yes = Object.keys(app.votes).filter((k) => app.votes[k] === 'yes');
  const needA = Math.ceil(N * 2 / 3);
  const passA = yes.length >= needA;
  const passB = yes.includes(head) && yes.length > N / 2;
  app.result = { N, yes: yes.length, needA, passA, passB, passed: passA || passB, formulaA: '在任大臣 ' + N + ' 人 × 2/3 = ' + needA + ' 人同意（第十八条第七十二条）' };
  app.status = (passA || passB) ? 'passed' : 'failed';
  if (app.status === 'passed') applyAppointment(st, a.venue, app);
  logEv(st, u, '大臣任免表决结果：' + (app.status === 'passed' ? '通过' : '未通过') +
    '（同意 ' + yes.length + ' / 2-3 门槛 ' + needA + '）');
};
function applyAppointment(st, vid, app) {
  if (app.kind === 'appoint') {
    const seat = st.seats.find((s) => s.venue === vid && s.chamber === 'cabinet' && !s.person) ||
      null;
    st.cabinets[vid].history.push({ at: nowISO(), text: '任命 ' + app.person + ' 为' + app.role });
  } else {
    st.cabinets[vid].history.push({ at: nowISO(), text: '免去 ' + app.person + ' 的' + app.role });
  }
  notify(st, ['venue:' + vid], '【内阁】' + (app.kind === 'dismiss' ? '免去' : '任命') + '：' + app.person + '（' + app.role + '）', 'cabinet');
}

/* ---------------- 执行入口 ---------------- */
/* 撤销上一次操作 */
CMD['sys.undo'] = (st, u, a) => {
  if (!canChair(u, a.venue || 'uk') && !isDh(u)) err('权限不足');
  if (!UNDO_STACK.length) err('没有可撤销的操作');
  const last = UNDO_STACK.pop();
  Object.keys(st).forEach((k) => { delete st[k]; });
  Object.assign(st, last.state);
  st.rev = (last.state.rev || 0) + 1;
  logEv(st, u, '撤销操作：' + last.cmd);
  return { undone: last.cmd, at: last.at, remain: UNDO_STACK.length };
};

CMD['sys.undoInfo'] = () => {
  const last = UNDO_STACK[UNDO_STACK.length - 1];
  return { depth: UNDO_STACK.length, last: last ? { cmd: last.cmd, at: last.at, by: last.by } : null };
};

/* 存档 */
CMD['sys.save'] = (st, u, a) => {
  if (!canChair(u, a.venue || 'uk') && !isDh(u)) err('权限不足');
  ensureDir(SAVE_DIR);
  const name = safeName(a.name) || ('会议' + stamp());
  const f = path.join(SAVE_DIR, name + '.json');
  fs.writeFileSync(f, JSON.stringify(st, null, 1), 'utf8');
  logEv(st, u, '存档：' + name);
  return { saved: name };
};

CMD['sys.points'] = () => ({ saves: listJson(SAVE_DIR), backups: listJson(BACKUP_DIR) });

CMD['sys.load'] = (st, u, a) => {
  if (!canChair(u, a.venue || 'uk') && !isDh(u)) err('权限不足');
  const name = safeName(a.name);
  const dir = a.kind === 'backup' ? BACKUP_DIR : SAVE_DIR;
  const f = path.join(dir, name.endsWith('.json') ? name : name + '.json');
  if (!fs.existsSync(f)) err('存档不存在');
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  Object.keys(st).forEach((k) => { delete st[k]; });
  Object.assign(st, data);
  st.rev = (data.rev || 0) + 1;
  UNDO_STACK.length = 0;
  logEv(st, u, '读取存档：' + name);
  return { loaded: name };
};

const UNDO_STACK = [];
const UNDO_EXEMPT = ['sys.undo', 'sys.undoInfo', 'sys.points', 'sys.backups', 'sys.load'];
const AUTO_BACKUP_ON = ['parl.open', 'parl.adjourn', 'parl.suspend'];
const BACKUP_DIR = path.join(DATA, 'backup');
const SAVE_DIR = path.join(DATA, 'saves');

function ensureDir(d) { try { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); } catch (e) { } }

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function autoBackup(st, why) {
  ensureDir(BACKUP_DIR);
  const f = path.join(BACKUP_DIR, 'auto-' + stamp() + '-' + String(why).split('.').join('_') + '.json');
  fs.writeFileSync(f, JSON.stringify(st, null, 1), 'utf8');
  const list = fs.readdirSync(BACKUP_DIR).filter((x) => x.endsWith('.json')).sort();
  while (list.length > 20) { try { fs.unlinkSync(path.join(BACKUP_DIR, list.shift())); } catch (e) { } }
}

function listJson(dir) {
  try { ensureDir(dir); return fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort().reverse(); } catch (e) { return []; }
}

function safeName(n) { return String(n || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40); }

function runCommand(user, cmd, args) {
  const fn = CMD[cmd];
  if (!fn) err('未知操作：' + cmd);
  const before = ST.rev;
  /* 撤销：任何非撤销指令执行前留快照 */
  let _snapBefore = null;
  if (cmd !== 'sys.undo' && UNDO_EXEMPT.indexOf(cmd) < 0) {
    try { _snapBefore = JSON.parse(JSON.stringify(ST)); } catch (e) { _snapBefore = null; }
  }
  const ret = fn(ST, user, args || {}) || {};
  if (_snapBefore) {
    UNDO_STACK.push({ cmd: cmd, at: nowISO(), by: user && user.name, state: _snapBefore });
    if (UNDO_STACK.length > 30) UNDO_STACK.shift();
  }
  ST.rev = before + 1;
  /* __trim：日志上界，避免长时间高强度运行后状态膨胀 */
  (function () {
    Object.keys(ST.parliaments || {}).forEach(function (k) {
      var pp = ST.parliaments[k];
      if (pp && Array.isArray(pp.speakerLog) && pp.speakerLog.length > 300) pp.speakerLog = pp.speakerLog.slice(-300);
    });
    if (Array.isArray(ST.log) && ST.log.length > 400) ST.log = ST.log.slice(-400);
  })();
  saveSoon();
  /* 开会与休会时自动备份 */
  if (AUTO_BACKUP_ON.indexOf(cmd) >= 0) { try { autoBackup(ST, cmd); } catch (e) { } }
  return ret;
}

/* ==================================================== 快照输出 ==== */
const GROUPS = {
  ipc: ['ipc', 'ipc_lead'],
  staff: ['staff', 'speaker', 'cabinet_lead'],
  dh: ['dh'],
  news: ['news', 'press']
};
function noticeMatch(u, t) {
  if (!u) return false;
  if (t === 'all') return true;
  if (t === u.id || t === u.role) return true;
  if (t === 'venue:' + u.venue) return true;
  if (GROUPS[t] && GROUPS[t].includes(u.role)) return true;
  if (permSet(u).has(t)) return true;
  return false;
}

function publicUser(u) {
  const seat = u.seatId ? (ST.seats.find((s) => s.id === u.seatId) || null) : null;
  return {
    id: u.id, name: u.name, person: u.person, role: u.role, venue: u.venue,
    chamber: u.chamber || null, seatId: u.seatId, title: u.title || null,
    party: u.party || null, system: u.system || null, present: !!u.present,
    hasPin: !!u.pin,
    regName: seat && seat.reg ? seat.reg.name : null,
    regOrg: seat && seat.reg ? seat.reg.org : null,
    regStatus: seat ? regState(seat) : null,
    seatCode: seat ? seat.code : null,
    seatOpen: seat ? !!seat.open : null
  };
}

/* 会前公开席位表：供代表凭代码登记 */
function publicSeatList() {
  const reg = ST.committee.regOpen;
  return {
    regOpen: reg,
    regPolicy: ST.committee.regPolicy,
    committee: ST.committee.name,
    saves: listJson(SAVE_DIR),
    backups: listJson(BACKUP_DIR),
    seats: ST.seats.map((s) => ({
      id: s.id, code: s.code, venue: s.venue, country: (CORE.VENUES.find((v) => v.id === s.venue) || {}).country,
      venueName: (CORE.VENUES.find((v) => v.id === s.venue) || {}).name,
      chamber: s.chamber, title: s.title, person: s.person,
      party: s.party, state: regState(s), open: !!s.open,
      regName: s.reg ? s.reg.name : null,
      regOrg: s.reg ? s.reg.org : null
    }))
  };
}

function partsMap() {
  const out = {};
  CORE.VENUES.forEach((v) => { out[v.id] = partiesOf(ST, v.id); });
  return out;
}

const ACTIVE_BILL_STAGES = ['submitted', 'distributed', 'consultation', 'scrutiny', 'final'];

function st0ActiveId(venue) {
  try {
    var p = ST.parliaments[venue];
    return (p && p.activeBillId) || null;
  } catch (e) { return null; }
}

function slimBill(b) {
  var terminal = ['passed', 'rejected', 'withdrawn'].indexOf(b.status) >= 0 || ['passed', 'rejected'].indexOf(b.stage) >= 0;
  var active = !terminal && (ACTIVE_BILL_STAGES.indexOf(b.stage) >= 0 || b.id === (b._activeId || ''));
  var out = {
    id: b.id, no: b.no, drNo: b.drNo || '', title: String(b.title || '').slice(0, 120),
    kind: b.kind, stage: b.stage, status: b.status,
    proposerName: b.proposerName, sponsors: b.sponsors || [], signatories: b.signatories || [],
    clauseCount: (b.clauses || []).length,
    pendingCount: (b.pending || []).length,
    amendmentCount: (b.amendments || []).length,
    finalVote: b.finalVote || null, finalizedAt: b.finalizedAt || null
  };
  if (active) {
    out.preamble = b.preamble || '';
    out.clauses = b.clauses || [];
    out.amendments = b.amendments || [];
    out.pending = b.pending || [];
    out.clauseIndex = b.clauseIndex || 0;
    out.finalText = b.finalText || '';
  } else {
    out.slim = true;
  }
  return out;
}

function snapshot(req, forcedUser) {
  const u = forcedUser || currentUser(req);
  const base = {
    rev: ST.rev,
    committee: ST.committee,
    clock: ST.clock,
    venues: CORE.VENUES,
    parties: partsMap(),
    me: null,
    perms: [],
    roster: ST.users.map(publicUser),
    saves: listJson(SAVE_DIR),
    backups: listJson(BACKUP_DIR),
    seats: ST.seats.map((x) => Object.assign({}, x, { mp: x.mp != null ? !!x.mp : x.chamber === 'parliament' })),
    parliaments: {},
    cabinets: {},
    docs: [],
    docCounts: {},
    news: [],
    pressConf: [],
    points: [],
    discipline: [],
    crisis: [],
    notices: [],
    log: ST.log.slice(-200)
  };

  if (u) {
    u.onlineAt = nowISO();
    base.me = publicUser(u);
    base.perms = Array.from(permSet(u));
    base.quota = (u.venue && ST.cabinets[u.venue]) ? quotaPanel(ST, u.venue, u.id) : [];
  }

  Object.keys(ST.parliaments).forEach((vid) => {
    const p = ST.parliaments[vid];
    const d = deriveMembers(ST, vid);
    base.parliaments[vid] = {
      id: vid, status: p.status, note: p.note, step: p.step || 'rollcall',
      agenda: p.agenda, agendaIndex: p.agendaIndex,
      attendance: p.attendance, attendanceAt: p.attendanceAt,
      quorumRatio: p.quorumRatio,
      debate: p.debate, motions: p.motions, bills: p.bills,
      votes: p.votes, questions: p.questions,
      speakers: p.speakers || [], speakerTimer: p.speakerTimer || null, timer: p.timer || null,
      mustVote: p.mustVote || [], speakersClosed: !!p.speakersClosed, drSeq: p.drSeq || 0,
      recessReq: p.recessReq || null, clauseIndex: p.clauseIndex || 0,
      /* 第四十条：多项动议同时提出时的处理顺序 */
      motionsQueued: (p.motions || [])
        .filter((m) => ['pending', 'seconded', 'accepted'].includes(m.status))
        .slice().sort((x, y) => (x.order - y.order) || String(x.at).localeCompare(String(y.at))),
      speakQueue: p.speakQueue, interjections: p.interjections,
      speakerLog: p.speakerLog.slice(-80), activeBillId: p.activeBillId,
      members: d.members, totalWeight: d.totalWeight, registered: d.registered,
      parties: d.parties
    };
  });

  Object.keys(ST.cabinets).forEach((vid) => {
    const c = ST.cabinets[vid];
    base.cabinets[vid] = {
      id: vid, status: c.status, meeting: c.meeting, quota: c.quota,
      alloc: c.alloc, support: c.support, decrees: c.decrees,
      parties: c.parties, history: c.history.slice(-40), head: cabinetHead(ST, vid),
      appointments: c.appointments || []
    };
  });

  if (u) {
    base.docs = ST.docs.filter((d) => canReadDoc(d, u)).map((d) => {
      const own = d.from === u.id;
      const full = isInsider(u) || own || d.visibility === 'public';
      return Object.assign({}, d, {
        body: full ? d.body : '（受限文件，正文不可见）',
        meta: full ? d.meta : {},
        feedbacks: full ? d.feedbacks : [],
        reviews: full ? d.reviews : [],
        canRead: true, own: own
      });
    });
  }
  ST.docs.forEach((d) => { base.docCounts[d.status] = (base.docCounts[d.status] || 0) + 1; });

  base.news = ST.news.filter((n) => n.status === 'published' ||
    (u && (can(u, 'news.edit') || n.authorId === u.id || isDh(u))));
  base.pressConf = ST.pressConf;
  base.points = ST.points.filter((p) => isInsider(u) || (u && (p.by === u.id || p.venue === u.venue)));
  base.discipline = ST.discipline.filter((x) => isInsider(u) || (u && x.userId === u.id));
  base.crisis = ST.crisis.filter((c) => c.visibility === 'public' || isInsider(u) ||
    (u && (c.targets || []).includes(u.venue)));
  base.notices = u ? ST.notices.filter((n) => n.to.some((t) => noticeMatch(u, t))).slice(-60) : [];

  /* 席位登记统计 */
  const byVenue = {};
  CORE.VENUES.forEach((v) => { byVenue[v.id] = { total: 0, taken: 0, pending: 0, vacant: 0 }; });
  base.seatStats = { total: 0, taken: 0, pending: 0, vacant: 0, byVenue };
  ST.seats.forEach((s) => {
    const b = byVenue[s.venue] || (byVenue[s.venue] = { total: 0, taken: 0, pending: 0, vacant: 0 });
    const stt = regState(s);
    b.total++; base.seatStats.total++;
    if (stt === 'approved') { b.taken++; base.seatStats.taken++; }
    else if (stt === 'pending') { b.pending++; base.seatStats.pending++; }
    else { b.vacant++; base.seatStats.vacant++; }
  });

  /* 计时闭环：running 由 endsAt 派生，到点即视为结束 */
  Object.keys(base.parliaments || {}).forEach(function (k) {
    var tt = base.parliaments[k] && base.parliaments[k].timer;
    if (tt && tt.endsAt) {
      var running = new Date(tt.endsAt).getTime() > Date.now();
      tt.running = running;
      tt.expired = !running;
    }
  });
  /* __timerFix */
  /* __slimApplied：大文本防护，快照只带必要内容 */
  Object.keys(base.parliaments || {}).forEach(function (k) {
    var pp = base.parliaments[k];
    if (!pp) return;
    if (Array.isArray(pp.bills)) {
      var act = st0ActiveId(k);
      pp.bills = pp.bills.map(function (b) {
        if (b && act && b.id === act) b._activeId = act;
        return slimBill(b);
      });
    }
    if (Array.isArray(pp.votes)) {
      var open = pp.votes.filter(function (v) { return v.status === 'open'; });
      var closed = pp.votes.filter(function (v) { return v.status !== 'open'; }).slice(-30);
      pp.votes = closed.concat(open);
    }
    if (Array.isArray(pp.speakerLog)) pp.speakerLog = pp.speakerLog.slice(-60);
  });
  if (Array.isArray(base.docs) && base.docs.length > 60) base.docs = base.docs.slice(-60);
  return base;
}

/* ====================================================== HTTP ==== */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};

function sendJSON(res, code, obj) {
  const buf = Buffer.from(JSON.stringify(obj), 'utf8');
  const req = res.req;
  const accept = (req && req.headers && req.headers['accept-encoding']) || '';
  if (buf.length > 2048 && /\bgzip\b/.test(accept)) {
    const gz = zlib.gzipSync(buf, { level: 6 });
    res.writeHead(code, Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Encoding': 'gzip',
      'Vary': 'Accept-Encoding',
      'Content-Length': gz.length
    }, SEC_HEADERS));
    return res.end(gz);
  }
  res.writeHead(code, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': buf.length
  }, SEC_HEADERS));
  res.end(buf);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > 4 * 1024 * 1024) { const e2 = new Error('请求体过大'); e2.biz = 'big'; reject(e2); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const s = Buffer.concat(chunks).toString('utf8');
      if (!s) return resolve({});
      try { resolve(JSON.parse(s)); } catch (e) { const e3 = new Error('JSON 解析失败'); e3.biz = true; reject(e3); }
    });
    req.on('error', reject);
  });
}

/* 静态文件：内存缓存 + gzip + ETag（304） */
const zlib = require('zlib');
const FILE_CACHE = new Map();

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'"
};

function serveStatic(req, res, urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0]);
  if (p === '/' || p === '') p = '/index.html';
  const fp = path.join(PUB, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
  if (!fp.startsWith(PUB)) { res.writeHead(403); return res.end('forbidden'); }

  const ext = path.extname(fp).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const compressible = /^(text\/|application\/(javascript|json|xml))/.test(type);

  function out(rec) {
    const etag = '"' + rec.mtime.toString(36) + '-' + rec.raw.length.toString(36) + '"';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, Object.assign({ ETag: etag, 'Cache-Control': 'no-cache' }, SEC_HEADERS));
      return res.end();
    }
    const gz = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const body = gz ? rec.gz : rec.raw;
    const h = Object.assign({ 'Content-Type': type, ETag: etag, 'Cache-Control': 'no-cache', 'Content-Length': body.length }, SEC_HEADERS);
    if (gz) { h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; }
    res.writeHead(200, h);
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  fs.stat(fp, (e1, st) => {
    if (e1) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404 Not Found'); }
    const hit = FILE_CACHE.get(fp);
    if (hit && hit.mtime === st.mtimeMs) return out(hit);
    fs.readFile(fp, (e2, buf) => {
      if (e2) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404 Not Found'); }
      const rec = { mtime: st.mtimeMs, raw: buf, type,
        gz: compressible ? zlib.gzipSync(buf, { level: 6 }) : null };
      FILE_CACHE.set(fp, rec);
      if (FILE_CACHE.size > 200) FILE_CACHE.delete(FILE_CACHE.keys().next().value);
      out(rec);
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';

  if (url.startsWith('/api/')) {
    try {
      if (url === '/api/snapshot' && req.method === 'GET') {
        return sendJSON(res, 200, snapshot(req));
      }
      if (url === '/api/seats' && req.method === 'GET') {
        return sendJSON(res, 200, publicSeatList());
      }
      if (url === '/api/register' && req.method === 'POST') {
        const body = await readBody(req);
        const r = registerSeat(ST, body.code, body.name, body.org, body.pin);
        if (r.seat.reg.status === 'pending') {
          saveSoon();
          return sendJSON(res, 200, { ok: true, pending: true, seat: r.seat.title, name: r.seat.reg.name });
        }
        const sid = crypto.randomBytes(16).toString('hex');
        sessions.set(sid, r.seat.userId);
        if (r.usr) r.usr.present = true;
        saveSoon();
        res.setHeader('Set-Cookie', 'sid=' + sid + '; Path=/; HttpOnly; SameSite=Lax');
        return sendJSON(res, 200, { ok: true, snapshot: snapshot(req, r.usr) });
      }
      if (url === '/api/login' && req.method === 'POST') {
        const body = await readBody(req);
        const u = ST.users.find((x) => x.id === body.userId);
        if (!u) return sendJSON(res, 400, { ok: false, error: '无此身份' });
        if (u.pin && String(body.pin || '') !== u.pin) return sendJSON(res, 401, { ok: false, error: '口令不正确' });
        if (u.role === 'delegate') {
          const seat = ST.seats.find((x) => x.userId === u.id);
          if (seat && seat.reg && seat.reg.status === 'pending')
            return sendJSON(res, 403, { ok: false, error: '席位登记尚待学团核准' });
          if (seat && seat.reg && seat.reg.status === 'rejected')
            return sendJSON(res, 403, { ok: false, error: '席位登记未获通过，请联系学团' });
          if (seat && !seat.reg && ST.committee.regPolicy === 'review')
            return sendJSON(res, 403, { ok: false, error: '本会采用核准制，请先凭席位代码登记' });
        }
        const sid = crypto.randomBytes(16).toString('hex');
        sessions.set(sid, u.id);
        u.present = true;
        u.onlineAt = nowISO();
        logEv(ST, u, '登录系统');
        saveSoon();
        res.setHeader('Set-Cookie', 'sid=' + sid + '; Path=/; HttpOnly; SameSite=Lax');
        return sendJSON(res, 200, { ok: true, snapshot: snapshot(req, u) });
      }
      if (url === '/api/logout' && req.method === 'POST') {
        const sid = parseCookies(req).sid;
        if (sid) sessions.delete(sid);
        saveSoon();
        res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
        return sendJSON(res, 200, { ok: true });
      }
      if (url === '/api/cmd' && req.method === 'POST') {
        const u = currentUser(req);
        if (!u) return sendJSON(res, 401, { ok: false, error: '请先以相应身份登录' });
        const body = await readBody(req);
        const ret = runCommand(u, body.cmd, body.args);
        return sendJSON(res, 200, { ok: true, result: ret, snapshot: snapshot(req) });
      }
      if (url === '/api/health') return sendJSON(res, 200, { ok: true, rev: ST.rev, users: ST.users.length });
      return sendJSON(res, 404, { ok: false, error: 'not found' });
    } catch (e) {
      const code = (e && e.biz === 'big') ? 413 : (e.isBiz || (e && e.biz) ? 400 : 500);
      if (!e.isBiz) console.error('[cmd]', e);
      return sendJSON(res, code, { ok: false, error: e.message });
    }
  }

  if (url === '/favicon.ico') { res.writeHead(204); return res.end(); }
  serveStatic(req, res, url);
});

load();

server.listen(PORT, HOST, () => {
  let lan = [];
  try {
    lan = Object.values(require('os').networkInterfaces()).flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  } catch (e) { /* ignore */ }
  console.log('');
  console.log('  ==============================================================');
  console.log('   1920年希土战争历史联动委员会 · 议事与联动推演系统');
  console.log('  ==============================================================');
  console.log('   本机：  http://127.0.0.1:' + PORT);
  lan.forEach((ip) => console.log('   局域网：http://' + ip + ':' + PORT + '   同一 Wi-Fi 下代表可用手机接入'));
  console.log('   数据：  ' + STATE_FILE);
  console.log('   停止：  Ctrl + C');
  console.log('');
});

process.on('SIGINT', () => { saveNow(); console.log('\n  状态已保存，退出。'); process.exit(0); });
process.on('SIGTERM', () => { saveNow(); process.exit(0); });
