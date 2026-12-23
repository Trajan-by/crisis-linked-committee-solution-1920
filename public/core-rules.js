/* =========================================================================
 * 1920年希土战争历史联动委员会 · 议事系统
 * core-rules.js —— 全局规则常量（前端与后端共用）
 * 所有数值均直接取自《议事规则》定稿文本。
 * ========================================================================= */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- 基本 */
  var COMMITTEE = {
    name: '1920年希土战争历史联动委员会',
    system: '议事与联动推演系统',
    version: '1.0.0',
    truncationDefault: '1920年8月10日', // 时间截点（第十五条）
    startDate: '1920-08-10'
  };

  /* ------------------------------------------------------------ 会场设置 */
  // 第二条：英国、法国、希腊、土耳其四个国家会场 + IPC + 新闻系统
  var VENUES = [
    { id: 'uk', name: '英国会场', country: '英国', lang: 'United Kingdom', flag: '',
      capital: '伦敦', place: '威斯敏斯特宫', hasParliament: true, cabinetTitle: '内阁', headTitle: '首相' },
    { id: 'fr', name: '法国会场', country: '法国', lang: 'France', flag: '',
      capital: '巴黎', place: '波旁宫', hasParliament: true, cabinetTitle: '内阁', headTitle: '部长会议主席' },
    { id: 'gr', name: '希腊会场', country: '希腊', lang: 'Greece', flag: '',
      capital: '雅典', place: '旧王宫', hasParliament: false, cabinetTitle: '内阁', headTitle: '首相' },
    { id: 'tr', name: '土耳其会场', country: '土耳其', lang: 'Turkey', flag: '',
      capital: '安卡拉', place: '大国民议会大厦', hasParliament: false, cabinetTitle: '部长会议', headTitle: '大国民议会主席' }
  ];

  /* ------------------------------------------------------------ 动议体系 */
  // 第三十八条分类；第三十九条通过条件（表）；第四十条处理顺序
  // cond.basis: present(出席议员人数) | registered(在册议员人数) | weight(议会总票权)
  // cond.rule : pct | majority | unanimous | unanimous_or_majority
  var MOTION_TYPES = [
    /* ---- 一、辩论类 ---- */
    { id: 'moderated_debate', cat: 'debate', name: '主持辩论', order: 7, needSecond: true,
      cond: { basis: 'present', rule: 'pct', pct: 20 }, article: 32,
      fields: ['topic', 'totalMin', 'perMin'],
      desc: '须明确辩论事项、辩论总时长及单次发言时长，由议长依次指定议员发言。' },
    { id: 'open_debate', cat: 'debate', name: '自由辩论', order: 7, needSecond: true,
      cond: { basis: 'present', rule: 'pct', pct: 20 }, article: 32,
      fields: ['topic', 'totalMin'],
      desc: '须明确辩论事项及辩论总时长。议员自行起立申请发言，多人同时起立由议长指定。' },
    { id: 'extend_debate', cat: 'debate', name: '延长辩论', order: 7, needSecond: true,
      cond: { basis: 'present', rule: 'majority' }, article: 32, fields: ['extraMin'],
      desc: '延长正在进行之辩论的时长。' },
    { id: 'close_debate', cat: 'debate', name: '终结辩论', order: 6, needSecond: true,
      cond: { basis: 'present', rule: 'majority' }, article: 35, fields: [],
      desc: '终结当前辩论（第三十五条：无人申请发言或辩论无法推进时议长亦可径行宣布）。' },

    /* ---- 二、议案类 ---- */
    { id: 'take_up', cat: 'bill', name: '提请审议', order: 5, needSecond: true,
      cond: { basis: 'present', rule: 'pct', pct: 20 }, article: 44, fields: ['billId'],
      desc: '将已提交之议案付诸审议；通过后进入正式磋商阶段。' },
    { id: 'amend', cat: 'bill', name: '修正案', order: 5, needSecond: true,
      cond: { basis: 'weight', rule: 'majority' }, article: 47, fields: ['billId', 'target', 'text'],
      desc: '对议案文本提出修改、删减或增补意见；须以书面形式提交议长。' },
    { id: 'suspend_bill', cat: 'bill', name: '暂停审议', order: 6, needSecond: true,
      cond: { basis: 'present', rule: 'majority' }, article: 44, fields: ['billId'],
      desc: '暂停对某议案之审议。' },
    { id: 'resume_bill', cat: 'bill', name: '恢复审议', order: 5, needSecond: true,
      cond: { basis: 'present', rule: 'pct', pct: 20 }, article: 44, fields: ['billId'],
      desc: '恢复对已暂停议案之审议。' },
    { id: 'no_debate', cat: 'bill', name: '毋庸辩论', order: 5, needSecond: true,
      cond: { basis: 'present', rule: 'unanimous' }, article: 54, fields: ['billId'],
      desc: '出席议员无异议时，议案可在处理完待定修正案后直接进入最终表决。' },
    { id: 'divide_vote', cat: 'bill', name: '分段表决', order: 5, needSecond: true,
      cond: { basis: 'present', rule: 'unanimous_or_majority' }, article: 52, fields: ['billId'],
      desc: '对议案或修正案分段表决；无异议即进入，有异议须经程序性表决。' },

    /* ---- 三、政治类 ---- */
    { id: 'confidence', cat: 'political', name: '信任与不信任动议', order: 2, needSecond: true,
      cond: { basis: 'weight', rule: 'majority' }, article: 65, fields: ['target', 'motionKind'],
      desc: '针对政府整体或个别内阁成员提出；通过后的政治后果由 IPC 推演。' },
    { id: 'policy_approve', cat: 'political', name: '政策批准动议', order: 4, needSecond: true,
      cond: { basis: 'weight', rule: 'majority' }, article: 57, fields: ['policy'],
      desc: '批准政府政策。' },
    { id: 'repeal_decree', cat: 'political', name: '废止行政法令动议', order: 3, needSecond: true,
      cond: { basis: 'weight', rule: 'majority' }, article: 57, fields: ['decreeId'],
      desc: '废止政府依既有法律授权发布之行政法令。' },

    /* ---- 四、程序类 ---- */
    { id: 'recess', cat: 'procedural', name: '常规休会', order: 8, needSecond: true,
      cond: { basis: 'present', rule: 'majority' }, article: 41, fields: ['until'],
      desc: '休会期间停止行使议事及表决权；恢复会议须向议长提出书面申请。' },
    { id: 'emergency_recess', cat: 'procedural', name: '紧急休会', order: 1, needSecond: true,
      cond: { basis: 'present', rule: 'majority' }, article: 41, fields: [],
      desc: '因紧急事由立即休会。' },
    { id: 'resume_session', cat: 'procedural', name: '恢复会议', order: 8, needSecond: true,
      cond: { basis: 'registered', rule: 'pct', pct: 20 }, article: 41, fields: [],
      desc: '经确认达到规定人数后，由议长宣布复会。' }
  ];

  /* ---- 模联通行动议：本会规则未列明者，依通行模拟联合国实践补充（第四十二条：由议长视实际情况决定是否受理） ---- */
  var MUN_MOTIONS = [
    { id: 'moderated_caucus', cat: 'mun', name: '有主持核心磋商', order: 7, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42,
      fields: ['topic', 'totalMin', 'perMin'],
      desc: '就特定议题进行有主持磋商；总时长与单人发言时长成整数倍，名额不固定，以总时长结束。磋商中发言不得让渡。' },
    { id: 'unmoderated_caucus', cat: 'mun', name: '自由磋商', order: 7, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42, fields: ['totalMin', 'topic'],
      desc: '代表自由走动磋商，不计入发言名单。' },
    { id: 'extend_caucus', cat: 'mun', name: '延长磋商', order: 7, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42, fields: ['extraMin'],
      desc: '延长正在进行的磋商。' },
    { id: 'close_speakers', cat: 'mun', name: '结束发言名单', order: 6, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42, fields: [],
      desc: '结束主发言名单，其后仅处理动议与决议草案。' },
    { id: 'suspend_meeting', cat: 'mun', name: '暂停会议', order: 1, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42, fields: ['until'],
      desc: '暂停会议至指定时刻（如午餐、晚间休会）。' },
    { id: 'adjourn_meeting', cat: 'mun', name: '延会', order: 8, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42, fields: [],
      desc: '本次会期结束。' },
    { id: 'introduce_dr', cat: 'mun', name: '介绍决议草案', order: 5, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 42, fields: ['billId'],
      desc: '介绍决议草案并赋予编号；介绍后代表不得再自行修改，须经修正案程序。' },
    { id: 'division', cat: 'mun', name: '分割表决', order: 5, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 52, fields: ['billId'],
      desc: '先表决是否分割；通过后对条文逐段表决，再就合并文本表决。' },
    { id: 'rollcall', cat: 'mun', name: '唱名表决', order: 5, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'majority' }, article: 60, fields: [],
      desc: '就在进行的表决改为逐国唱名；唱名中可答"过"，第二轮"过"者视为弃权。' },
    { id: 'revote', cat: 'mun', name: '重新表决', order: 2, needSecond: false, mun: true,
      cond: { basis: 'present', rule: 'two_thirds' }, article: 42, fields: [],
      desc: '就已表决事项重新表决，须出席议员三分之二多数。' }
  ];
  var MOTION_ALL = MOTION_TYPES.concat(MUN_MOTIONS);
  var MOTION_CATS = {
    debate: { name: '辩论类动议', color: 'blue' },
    bill: { name: '议案类动议', color: 'violet' },
    political: { name: '政治类动议', color: 'amber' },
    procedural: { name: '程序类动议', color: 'slate' },
    mun: { name: '模联动议', color: 'sky' }
  };

  // 第三十九条：动议通过条件表（原文）
  var MOTION_TABLE = [
    ['主持辩论、自由辩论', '出席议员人数的百分之二十'],
    ['延长辩论、终结辩论', '出席议员人数的简单多数'],
    ['提请审议、恢复审议', '出席议员人数的百分之二十'],
    ['暂停审议', '出席议员人数的简单多数'],
    ['毋庸辩论', '出席议员无异议'],
    ['分段表决', '无异议；有异议时，出席议员人数的简单多数'],
    ['修正案', '议会总票权的简单多数'],
    ['政治类动议', '议会总票权的简单多数'],
    ['常规休会、紧急休会', '出席议员人数的简单多数'],
    ['恢复会议', '在册议员人数的百分之二十']
  ];

  /* ------------------------------------------------------ 表决判定引擎 */
  /**
   * @param cond  {basis, rule, pct}
   * @param t     {present, registered, totalWeight,
   *               head:{for,against,abstain}, weight:{for,against,abstain}}
   * @returns {{passed, threshold, favorable, basisCount, basisLabel, formula, note}}
   */
  function evaluateVote(cond, t) {
    var isWeight = cond.basis === 'weight';
    var favorable = isWeight ? t.weight['for'] : t.head['for'];
    var against = isWeight ? t.weight.against : t.head.against;
    var basisCount = isWeight ? t.totalWeight
      : (cond.basis === 'registered' ? t.registered : t.present);
    var basisLabel = isWeight ? '议会总票权'
      : (cond.basis === 'registered' ? '在册议员人数' : '出席议员人数');
    var res = { passed: false, threshold: 0, favorable: favorable, against: against,
                basisCount: basisCount, basisLabel: basisLabel, formula: '', note: '' };

    if (cond.rule === 'pct') {
      res.threshold = Math.ceil(basisCount * cond.pct / 100);
      res.passed = favorable >= res.threshold && res.threshold > 0;
      res.formula = basisLabel + ' ' + basisCount + ' × ' + cond.pct + '% = ' + res.threshold + '（向上取整）';
      res.note = '赞成 ' + favorable + ' / 门槛 ' + res.threshold;
    } else if (cond.rule === 'two_thirds') {
      res.threshold = Math.ceil(basisCount * 2 / 3);
      res.passed = favorable >= res.threshold && res.threshold > 0;
      res.formula = basisLabel + ' ' + basisCount + ' 的三分之二 = ' + res.threshold;
      res.note = '赞成 ' + favorable + ' / 门槛 ' + res.threshold;
    } else if (cond.rule === 'majority') {
      res.threshold = Math.floor(basisCount / 2) + 1;
      res.passed = favorable >= res.threshold;
      res.formula = basisLabel + ' ' + basisCount + ' 的简单多数 = ' + res.threshold;
      res.note = '赞成 ' + favorable + ' · 反对 ' + against;
    } else if (cond.rule === 'unanimous') {
      res.passed = against === 0 && favorable > 0;
      res.threshold = 0;
      res.formula = '出席议员无异议（反对 0 票）';
      res.note = against === 0 ? '无异议，通过' : '有 ' + against + ' 票反对';
    } else if (cond.rule === 'unanimous_or_majority') {
      if (against === 0) {
        res.passed = true;
        res.formula = '无异议 → 直接进入';
        res.note = '无异议，无须表决';
      } else {
        res.threshold = Math.floor(basisCount / 2) + 1;
        res.passed = favorable >= res.threshold;
        res.formula = '有异议 → ' + basisLabel + ' ' + basisCount + ' 的简单多数 = ' + res.threshold;
        res.note = '赞成 ' + favorable + ' · 反对 ' + against;
      }
    }
    return res;
  }

  /* ------------------------------------------------------------ 文件类型 */
  // 第一百一十七条：会议文件分为指令、言论类文件、议会文件、行政法令及外交协定与条约
  var DOC_KINDS = {
    /* —— 与会议直接相关的文件机制（本系统重点） —— */
    bill: { name: '议案', short: '议案', chapter: 3, quota: null, meeting: true,
      icon: '', desc: '政府议案与私人议员议案；须以书面形式提交议长，经审核后向议员分发（第四十三条）。' },
    amendment: { name: '修正案', short: '修正', chapter: 3, quota: null, meeting: true,
      icon: '', desc: '对议案文本提出的修改、删减或增补意见；原则上须以书面形式提交议长（第四十七条）。' },
    resolution: { name: '议会决议', short: '决议', chapter: 3, quota: null, meeting: true,
      icon: '', desc: '议会就特定事项作出的正式决定。' },
    decree: { name: '行政法令', short: '法令', chapter: 4, quota: null, meeting: true,
      icon: '', desc: '具有立法或行政立法权限的机构制定、修改或废止的规范性文件；依法属于议会职权的事项须经议会审议（第七十五条）。' },
    treaty: { name: '外交协定与条约', short: '条约', chapter: 6, quota: null, meeting: true,
      icon: '', desc: '确立缔约方权利义务的正式文本；须由各缔约方分别提交内容一致的正式文本（第一百三十二条）。' },
    communique: { name: '联合公报', short: '公报', chapter: 7, quota: null, meeting: true,
      icon: '', desc: '用于表达各方共同立场；须经各发布方确认（第一百二十一条、第一百三十二条）。' },
    statement: { name: '声明与公告', short: '声明', chapter: 7, quota: null, meeting: true,
      icon: '', desc: '用于发布立场或信息的言论类文件，由阁首统筹发布（第一百二十五条）。' },
    note: { name: '照会', short: '照会', chapter: 7, quota: null, meeting: true,
      icon: '', desc: '用于正式外交沟通的言论类文件。' },
    minutes: { name: '会议纪要', short: '纪要', chapter: 3, quota: null, meeting: true,
      icon: '', desc: '会场议事过程的正式记录，载明出席、议程、动议、表决与决议结果。' },
    ruling_doc: { name: '裁决书', short: '裁决', chapter: 8, quota: null, meeting: true,
      icon: '', desc: '议长或学团就程序性问题、实质性问题作出的书面裁决。' },

    /* —— 信息流转类（信息流动另有机制，默认不在界面中出现） —— */
    admin_instruction: { name: '行政指令', short: '行指', chapter: 7, quota: 'admin',
      icon: '', desc: '政府及其所属机构在职权范围内实施具体行动的文件。' },
    personal_instruction: { name: '个人指令', short: '个指', chapter: 7, quota: 'personal',
      icon: '', desc: '代表以个人身份开展活动的文件。' },
    long_axis: { name: '长轴指令', short: '长轴', chapter: 7, quota: 'long',
      icon: '', desc: '为应对时间跳跃而提交的长期行动计划。' },
    intel: { name: '情报活动', short: '情报', chapter: 5, quota: 'intel',
      icon: '', desc: '情报刺探、反情报、保密及泄密调查等活动。' }
  };

  // 会议文件（本系统呈现的全部类型）
  var MEETING_DOC_KINDS = ['bill', 'amendment', 'resolution', 'decree', 'treaty', 'communique', 'statement', 'note', 'minutes', 'ruling_doc'];

  // 文件流转阶段（会议文件机制）
  var MEETING_FLOW = [
    { id: 'draft', name: '草稿' },
    { id: 'submitted', name: '已提交' },
    { id: 'accepted', name: '已核准' },
    { id: 'distributed', name: '已分发' },
    { id: 'archived', name: '已归档' }
  ];

  /* -------------------------------------------------------------- 额度 */
  // 第一百二十三条、第一百二十四条、第一百二十五条、第一百二十七条
  var QUOTA_DEFAULT = {
    admin: 3,        // 各国行政指令额度：由 IPC 每回合公布
    personal: 1,     // 其余代表每回合 1 份
    personal_lead: 2, // 阁首及部分官员每回合 2 份
    speech: 2,       // 各国每回合至多 2 份言论类文件
    long: 0,         // 长轴指令：IPC 按时间跳跃另行确定
    intel: 1
  };

  var QUOTA_LABEL = {
    admin: '行政指令', personal: '个人指令', speech: '言论类文件',
    long: '长轴指令', intel: '情报活动', parliament: '议会文件',
    decree: '行政法令', treaty: '条约'
  };

  /* ---------------------------------------------------------- 信息分级 */
  // 第九十七条
  var INFO_LEVELS = {
    public:   { name: '公开信息', color: 'emerald', desc: '面向全体会场发布的信息。' },
    internal: { name: '内部信息', color: 'sky', desc: '限于指定国家或政治机构内部知悉的信息。' },
    secret:   { name: '秘密信息', color: 'rose', desc: '限于具有相应权限或获得授权的人员知悉的信息。' },
    personal: { name: '个人信息', color: 'violet', desc: '归属于特定代表个人的信息，由该代表自行决定披露范围。' }
  };

  /* 问题类型（第九十七条精神 + 通行模联三点） */
  var POINT_TYPES = {
    order: { name: '程序性问题', en: 'Point of Order', need: 'chair' },
    privilege: { name: '个人特权问题', en: 'Point of Personal Privilege', need: 'chair' },
    inquiry: { name: '咨询性问题', en: 'Point of Parliamentary Inquiry', need: 'chair' },
    substance: { name: '实质性问题', en: 'Point of Substance', need: 'ipc' }
  };

  /* 发言让渡 */
  var YIELDS = [
    { id: 'chair', name: '让渡给主席' },
    { id: 'questions', name: '让渡给问题' },
    { id: 'delegate', name: '让渡给其他代表' }
  ];

  /* 计时预设（分钟） */
  var TIMER_PRESETS = [0.5, 1, 1.5, 2, 3, 5, 10, 15];

  /* ---------------------------------------------------------- 文件状态 */
  var DOC_STATUS = {
    draft:       { name: '草稿', color: 'slate' },
    submitted:   { name: '已提交·待审核', color: 'sky' },
    returned:    { name: '退回修改', color: 'amber' },
    accepted:    { name: '已核准', color: 'emerald' },
    distributed: { name: '已分发', color: 'indigo' },
    archived:    { name: '已归档', color: 'slate' },
    rejected:    { name: '不予受理', color: 'rose' },
    withdrawn:   { name: '已撤回', color: 'slate' },
    /* 信息流转模块（可选）沿用 */
    forwarded:   { name: '已转 IPC', color: 'indigo' },
    simulating:  { name: '推演中', color: 'cyan' },
    feedback:    { name: '已反馈', color: 'violet' },
    published:   { name: '已发布', color: 'emerald' }
  };

  /* ------------------------------------------------------------ 角色 */
  var ROLES = {
    chair:     { name: '主持人', perms: ['*'], badge: '主持' },
    dh:        { name: '学术总负责人 DH', perms: ['*'], badge: 'DH' },
    staff:     { name: '驻场学团', perms: ['doc.review', 'discipline', 'parliament.deputy', 'cabinet.deputy', 'point.rule'] },
    speaker:   { name: '议长', perms: ['parliament.chair', 'point.rule', 'discipline', 'doc.review'] },
    cabinet_lead: { name: '内阁指导（阁指）', perms: ['cabinet.chair', 'doc.review', 'discipline'] },
    ipc:       { name: 'IPC 推演员', perms: ['doc.accept', 'timeline', 'point.rule', 'crisis'] },
    ipc_lead:  { name: 'IPC 主任', perms: ['doc.accept', 'timeline', 'point.rule', 'crisis', 'quota.set'] },
    news:      { name: '新闻主管', perms: ['news.edit', 'news.publish', 'doc.review'] },
    press:     { name: '驻场记者', perms: ['news.edit', 'press.ask'] },
    delegate:  { name: '代表', perms: [] }
  };

  /* 会场流程步骤（第二十八条：点名 → 议程公布 → 口头质询 → 主要事务审议） */
  var STEPS = [
    { id: 'rollcall', name: '点名', hint: '确认出席与法定人数（第二十九条）' },
    { id: 'agenda', name: '议程公布', hint: '议长公布议程，政府议案享有优先安排权（第二十八条）' },
    { id: 'questions', name: '口头质询', hint: '议员向阁首及各部门大臣质询，可作一次补充质询（第三十条）' },
    { id: 'business', name: '事务审议', hint: '事务辩论与议案审议（第三十一条）' },
    { id: 'voting', name: '表决', hint: '程序性表决与实质性表决（第五十八条）' },
    { id: 'recess', name: '休会', hint: '休会期间停止行使议事及表决权（第四十一条）' }
  ];

  var IPC_SYSTEMS = [
    { id: 'mil', name: '军事系统', icon: '' },
    { id: 'home', name: '内政系统', icon: '' },
    { id: 'dip', name: '外交系统', icon: '' },
    { id: 'intel', name: '情报系统', icon: '' },
    { id: 'econ', name: '经济系统', icon: '' }
  ];

  /* -------------------------------------------------------- 纪律措施 */
  // 第一百四十五条
  var DISCIPLINE_LEVELS = [
    { id: 'remind', name: '口头提醒', color: 'amber', weight: 1 },
    { id: 'warn', name: '正式警告', color: 'orange', weight: 2 },
    { id: 'suspend', name: '暂停部分会内权利', color: 'rose', weight: 3 }
  ];

  /* ---------------------------------------------------- 议会席位与政党 */
  // 会前由学团公布（第二十七条）；以下为示例数据，可在「学团控制台」调整
  var PARTIES = {
    uk: [
      { id: 'uk_con', name: '联合派保守党', short: '保守党', color: '#4a6fa5', seats: 335,
        leader: '安德鲁·博纳·劳', whip: '埃德蒙·塔尔博特' },
      { id: 'uk_lib_coal', name: '联合派自由党', short: '联合自由党', color: '#c9a227', seats: 133,
        leader: '劳合·乔治', whip: '弗雷迪·盖斯特' },
      { id: 'uk_lab', name: '工党', short: '工党', color: '#b03a2e', seats: 61,
        leader: '威廉·亚当森', whip: '阿瑟·亨德森' },
      { id: 'uk_lib', name: '独立自由党', short: '独立自由党', color: '#7fb069', seats: 36,
        leader: '赫伯特·阿斯奎斯', whip: '唐纳德·麦克莱恩' },
      { id: 'uk_oth', name: '其他及独立议员', short: '独立', color: '#8b8b8b', seats: 22,
        leader: '—', whip: '—' }
    ],
    fr: [
      { id: 'fr_bloc', name: '国民联盟·共和联盟', short: '国民联盟', color: '#2f5c8f', seats: 299,
        leader: '亚历山大·米勒兰', whip: '—' },
      { id: 'fr_ad', name: '国民联盟·民主同盟', short: '民主同盟', color: '#5b8bbf', seats: 160,
        leader: '雷蒙·普恩加莱', whip: '—' },
      { id: 'fr_rad', name: '激进社会党', short: '激进党', color: '#c8862a', seats: 86,
        leader: '爱德华·赫里欧', whip: '—' },
      { id: 'fr_sfio', name: '社会党（SFIO）', short: '社会党', color: '#b03a2e', seats: 68,
        leader: '莱昂·布鲁姆', whip: '—' }
    ],
    gr: [
      { id: 'gr_ven', name: '自由党', short: '自由党', color: '#3d7a5a', seats: 118, leader: '韦尼泽洛斯', whip: '—' },
      { id: 'gr_lai', name: '人民党', short: '人民党', color: '#8f5b2f', seats: 251, leader: '古纳里斯', whip: '—' }
    ],
    tr: [
      { id: 'tr_def', name: '护权协会（凯末尔派）', short: '凯末尔派', color: '#a83232', seats: 260, leader: '穆斯塔法·凯末尔', whip: '—' },
      { id: 'tr_con', name: '保守及教团派', short: '保守派', color: '#6b6b4a', seats: 70, leader: '—', whip: '—' },
      { id: 'tr_opp', name: '第二组（反对派）', short: '第二组', color: '#7a6a8a', seats: 40, leader: '—', whip: '—' }
    ]
  };

  /* ------------------------------------------------------------ 示例席次 */
  // 会前由学团公布；此处仅为开箱可用的示例名单，可在学团控制台任意增删改
  var SEED_SEATS = [
    /* ------------------------------ 英国 ------------------------------ */
    { venue: 'uk', chamber: 'cabinet', title: '首相', person: '戴维·劳合·乔治', party: 'uk_lib_coal', lead: true, weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '财政大臣', person: '奥斯汀·张伯伦', party: 'uk_con', weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '外交大臣', person: '乔治·寇松勋爵', party: 'uk_con', weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '陆军大臣兼空军大臣', person: '温斯顿·丘吉尔', party: 'uk_lib_coal', weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '海军大臣', person: '沃尔特·朗', party: 'uk_con', weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '殖民地大臣', person: '阿尔弗雷德·米尔纳勋爵', party: 'uk_con', weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '印度事务大臣', person: '埃德温·蒙塔古', party: 'uk_lib_coal', weight: 1 },
    { venue: 'uk', chamber: 'cabinet', title: '内政大臣', person: '爱德华·肖特', party: 'uk_lib_coal', weight: 1 },

    { venue: 'uk', chamber: 'parliament', title: '保守党领袖（枢密院议长）', person: '安德鲁·博纳·劳', party: 'uk_con', weight: 335 },
    { venue: 'uk', chamber: 'parliament', title: '反对党领袖', person: '赫伯特·阿斯奎斯', party: 'uk_lib', weight: 36 },
    { venue: 'uk', chamber: 'parliament', title: '工党领袖', person: '威廉·亚当森', party: 'uk_lab', weight: 61 },
    { venue: 'uk', chamber: 'parliament', title: '工党议员', person: '詹姆斯·拉姆齐·麦克唐纳', party: 'uk_lab', weight: 0 },
    { venue: 'uk', chamber: 'parliament', title: '联合自由党党鞭', person: '弗雷迪·盖斯特', party: 'uk_lib_coal', weight: 0 },
    { venue: 'uk', chamber: 'parliament', title: '保守党后座议员', person: '利奥波德·艾默里', party: 'uk_con', weight: 0 },
    { venue: 'uk', chamber: 'parliament', title: '独立自由党议员', person: '唐纳德·麦克莱恩', party: 'uk_lib', weight: 0 },

    /* ------------------------------ 法国 ------------------------------ */
    { venue: 'fr', chamber: 'cabinet', title: '部长会议主席兼外交部长', person: '亚历山大·米勒兰', party: 'fr_bloc', lead: true, weight: 1 },
    { venue: 'fr', chamber: 'cabinet', title: '陆军部长', person: '安德烈·勒费弗尔', party: 'fr_bloc', weight: 1 },
    { venue: 'fr', chamber: 'cabinet', title: '海军部长', person: '阿道夫·朗迪', party: 'fr_ad', weight: 1 },
    { venue: 'fr', chamber: 'cabinet', title: '财政部长', person: '弗雷德里克·弗朗索瓦-马萨尔', party: 'fr_bloc', weight: 1 },
    { venue: 'fr', chamber: 'cabinet', title: '殖民部长', person: '阿尔贝·萨罗', party: 'fr_rad', weight: 1 },
    { venue: 'fr', chamber: 'cabinet', title: '内政部长', person: '泰奥多尔·斯泰格', party: 'fr_ad', weight: 1 },
    { venue: 'fr', chamber: 'cabinet', title: '军备与重建部长', person: '伊夫·勒特罗凯', party: 'fr_bloc', weight: 1 },

    { venue: 'fr', chamber: 'parliament', title: '国民联盟党团领袖', person: '雷蒙·普恩加莱', party: 'fr_ad', weight: 160 },
    { venue: 'fr', chamber: 'parliament', title: '激进社会党领袖', person: '爱德华·赫里欧', party: 'fr_rad', weight: 86 },
    { venue: 'fr', chamber: 'parliament', title: '社会党领袖', person: '莱昂·布鲁姆', party: 'fr_sfio', weight: 68 },
    { venue: 'fr', chamber: 'parliament', title: '前部长会议主席', person: '乔治·克列孟梭', party: 'fr_bloc', weight: 0 },
    { venue: 'fr', chamber: 'parliament', title: '共和联盟议员', person: '保罗·德沙内尔', party: 'fr_bloc', weight: 0 },
    { venue: 'fr', chamber: 'parliament', title: '民主同盟议员', person: '阿里斯蒂德·白里安', party: 'fr_ad', weight: 0 },
    { venue: 'fr', chamber: 'parliament', title: '社会党议员', person: '保罗·福尔', party: 'fr_sfio', weight: 0 },

    /* ------------------------------ 希腊 ------------------------------ */
    { venue: 'gr', chamber: 'cabinet', title: '首相', person: '埃莱夫塞里奥斯·韦尼泽洛斯', party: 'gr_ven', lead: true, weight: 2 },
    { venue: 'gr', chamber: 'cabinet', title: '外交大臣', person: '尼古拉奥斯·波利蒂斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'cabinet', title: '陆军大臣', person: '埃马努伊尔·佐伊穆纳卡基斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'cabinet', title: '海军大臣', person: '亚历山德罗斯·扎伊米斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'cabinet', title: '财政大臣', person: '埃马努伊尔·雷普利斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'cabinet', title: '内政大臣', person: '佩特罗斯·普罗托帕帕达基斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'office', title: '小亚细亚军总司令', person: '列奥尼达斯·帕拉斯凯沃普洛斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'office', title: '士麦那高级专员', person: '阿里斯泰迪斯·斯泰尔贾迪斯', party: 'gr_ven', weight: 1 },
    { venue: 'gr', chamber: 'office', title: '反对党（人民党）领袖', person: '迪米特里奥斯·古纳里斯', party: 'gr_lai', weight: 1 },
    { venue: 'gr', chamber: 'office', title: '军官团代表', person: '乔治·哈齐亚内斯蒂斯', party: 'gr_ven', weight: 1 },

    /* ------------------------------ 土耳其 ---------------------------- */
    { venue: 'tr', chamber: 'cabinet', title: '大国民议会主席兼政府首脑', person: '穆斯塔法·凯末尔帕夏', party: 'tr_def', lead: true, weight: 2 },
    { venue: 'tr', chamber: 'cabinet', title: '外交大臣', person: '贝克·萨米', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'cabinet', title: '国防大臣', person: '费夫齐帕夏', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'cabinet', title: '财政大臣', person: '哈基·贝希奇', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'cabinet', title: '内政大臣', person: '阿德南·阿德瓦尔', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'cabinet', title: '教育大臣', person: '里扎·努尔', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'office', title: '西线方面军司令', person: '伊斯梅特贝伊', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'office', title: '东线方面军司令', person: '卡泽姆·卡拉贝基尔', party: 'tr_def', weight: 1 },
    { venue: 'tr', chamber: 'office', title: '第二组（反对派）代表', person: '侯赛因·阿夫尼', party: 'tr_opp', weight: 1 },
    { venue: 'tr', chamber: 'office', title: '教团及保守派代表', person: '胡尔基·贝伊', party: 'tr_con', weight: 1 }
  ];

  /* --------------------------------------------------------- 学团/系统 */
  /* 真实席位与票仓（由两份台账导入；缺失时回退到上面的样例） */
var _G = (typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {}));
if (_G.SEED_REAL && _G.SEED_REAL.seats && _G.SEED_REAL.seats.length) {
  SEED_SEATS = _G.SEED_REAL.seats;
  if (_G.SEED_REAL.parties) {
    Object.keys(_G.SEED_REAL.parties).forEach(function (k) {
      if (_G.SEED_REAL.parties[k] && _G.SEED_REAL.parties[k].length) PARTIES[k] = _G.SEED_REAL.parties[k];
    });
  }
}

var SEED_STAFF = [
    { id: 'dh', name: '学术总负责人', person: 'DH', role: 'dh', venue: null },
    { id: 'spk_uk', name: '英国议会议长', person: '议长', role: 'speaker', venue: 'uk' },
    { id: 'spk_fr', name: '法国议会主席', person: '议长', role: 'speaker', venue: 'fr' },
    { id: 'cg_uk', name: '英国内阁指导', person: '阁指', role: 'cabinet_lead', venue: 'uk' },
    { id: 'cg_fr', name: '法国内阁指导', person: '阁指', role: 'cabinet_lead', venue: 'fr' },
    { id: 'cg_gr', name: '希腊内阁指导', person: '阁指', role: 'cabinet_lead', venue: 'gr' },
    { id: 'cg_tr', name: '土耳其内阁指导', person: '阁指', role: 'cabinet_lead', venue: 'tr' },
    { id: 'ipc_lead', name: 'IPC 主任', person: 'IPC 主任', role: 'ipc_lead', venue: 'ipc' },
    { id: 'ipc_mil', name: 'IPC · 军事系统', person: '军事推演员', role: 'ipc', venue: 'ipc', system: 'mil' },
    { id: 'ipc_home', name: 'IPC · 内政系统', person: '内政推演员', role: 'ipc', venue: 'ipc', system: 'home' },
    { id: 'ipc_dip', name: 'IPC · 外交系统', person: '外交推演员', role: 'ipc', venue: 'ipc', system: 'dip' },
    { id: 'ipc_intel', name: 'IPC · 情报系统', person: '情报推演员', role: 'ipc', venue: 'ipc', system: 'intel' },
    { id: 'ipc_econ', name: 'IPC · 经济系统', person: '经济推演员', role: 'ipc', venue: 'ipc', system: 'econ' },
    { id: 'news_lead', name: '新闻主管', person: '新闻主管', role: 'news', venue: 'news' },
    { id: 'press_uk', name: '驻英国记者', person: '记者', role: 'press', venue: 'uk' },
    { id: 'press_fr', name: '驻法国记者', person: '记者', role: 'press', venue: 'fr' },
    { id: 'press_gr', name: '驻希腊记者', person: '记者', role: 'press', venue: 'gr' },
    { id: 'press_tr', name: '驻土耳其记者', person: '记者', role: 'press', venue: 'tr' }
  ];

  /* ---------------------------------------------------------- 议题预设 */
  var SEED_AGENDA = {
    uk: ['点名与法定人数确认', '政府声明：近东政策与《色佛尔条约》执行', '口头质询：陆军部近东驻军规模', '议案审议：战争拨款追加案'],
    fr: ['点名与法定人数确认', '政府声明：奇里乞亚占领军之撤退', '口头质询：外交部对凯末尔派之立场', '议案审议：近东远征军费案'],
    gr: ['内阁会议：小亚细亚战局评估', '士麦那占领区行政报告', '军费与动员方案'],
    tr: ['内阁会议：西线防务与民族公约', '外交：对苏俄及对法接触', '财政与军需筹措']
  };

  /* ------------------------------------------------------------ 导出 */
  var API = {
    COMMITTEE: COMMITTEE,
    VENUES: VENUES,
    MOTION_TYPES: MOTION_TYPES,
    MUN_MOTIONS: MUN_MOTIONS,
    MOTION_ALL: MOTION_ALL,
    POINT_TYPES: POINT_TYPES,
    YIELDS: YIELDS,
    TIMER_PRESETS: TIMER_PRESETS,
    MOTION_CATS: MOTION_CATS,
    MOTION_TABLE: MOTION_TABLE,
    evaluateVote: evaluateVote,
    DOC_KINDS: DOC_KINDS,
    MEETING_DOC_KINDS: MEETING_DOC_KINDS,
    MEETING_FLOW: MEETING_FLOW,
    QUOTA_DEFAULT: QUOTA_DEFAULT,
    QUOTA_LABEL: QUOTA_LABEL,
    INFO_LEVELS: INFO_LEVELS,
    DOC_STATUS: DOC_STATUS,
    ROLES: ROLES,
    STEPS: STEPS,
    IPC_SYSTEMS: IPC_SYSTEMS,
    DISCIPLINE_LEVELS: DISCIPLINE_LEVELS,
    PARTIES: PARTIES,
    SEED_SEATS: SEED_SEATS,
    SEED_STAFF: SEED_STAFF,
    SEED_AGENDA: SEED_AGENDA
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = API; }
  root.CORE = API;
})(typeof self !== 'undefined' ? self : this);
