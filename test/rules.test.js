/* 规则引擎单元测试：不启动服务，直接测 core-rules.js 与 rules-text.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CORE = require('../public/core-rules.js');
const RULES = require('../public/rules-text.js');

const tally = (head, weight, extra) => Object.assign({
  present: 11, registered: 11, totalWeight: 634,
  head, weight
}, extra || {});

test('规则文本：8 章 150 条', () => {
  assert.ok(Array.isArray(RULES.chapters));
  assert.equal(RULES.chapters.length, 8);
  const articleCount = RULES.chapters.reduce(
    (sum, ch) => sum + ch.sections.reduce((s, sec) => s + sec.articles.length, 0), 0);
  assert.equal(articleCount, 150);
});

test('委员会与四个会场', () => {
  assert.equal(CORE.COMMITTEE.name, '1920年希土战争历史联动委员会');
  assert.deepEqual(CORE.VENUES.map((v) => v.id), ['uk', 'fr', 'gr', 'tr']);
  assert.equal(CORE.VENUES.filter((v) => v.hasParliament).length, 2);
});

test('种子席位与党派票仓', () => {
  assert.equal(CORE.SEED_SEATS.length, 49);
  for (const s of CORE.SEED_SEATS) {
    assert.ok(['uk', 'fr', 'gr', 'tr'].includes(s.venue), '席位会场非法：' + s.venue);
  }
  const sum = (venue) => (CORE.PARTIES[venue] || []).reduce((a, p) => a + (p.seats || 0), 0);
  assert.equal(sum('uk'), 587);
  assert.equal(sum('fr'), 613);
});

test('通过条件：多数 / 三分之二 / 百分比', () => {
  // 程序性表决：按出席人数
  let r = CORE.evaluateVote({ basis: 'head', rule: 'majority' }, tally(
    { for: 6, against: 5, abstain: 0 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, true);
  assert.equal(r.threshold, 6);

  // 平票不通过
  r = CORE.evaluateVote({ basis: 'head', rule: 'majority' }, tally(
    { for: 5, against: 5, abstain: 1 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, false);

  // 实质性表决：按总票权，门槛 floor(total/2)+1
  r = CORE.evaluateVote({ basis: 'weight', rule: 'majority' }, tally(
    { for: 1, against: 0, abstain: 0 }, { for: 320, against: 200, abstain: 0 }));
  assert.equal(r.threshold, 318);
  assert.equal(r.passed, true);

  r = CORE.evaluateVote({ basis: 'weight', rule: 'majority' }, tally(
    { for: 1, against: 0, abstain: 0 }, { for: 300, against: 200, abstain: 0 }));
  assert.equal(r.passed, false);

  // 三分之二：ceil(total * 2/3)
  r = CORE.evaluateVote({ basis: 'weight', rule: 'two_thirds' }, tally(
    { for: 1, against: 1, abstain: 0 }, { for: 423, against: 211, abstain: 0 }));
  assert.equal(r.threshold, Math.ceil(634 * 2 / 3));
  assert.equal(r.passed, true);

  r = CORE.evaluateVote({ basis: 'weight', rule: 'two_thirds' }, tally(
    { for: 1, against: 1, abstain: 0 }, { for: 400, against: 200, abstain: 0 }));
  assert.equal(r.passed, false);

  // 百分比：ceil(basis * pct / 100)
  r = CORE.evaluateVote({ basis: 'head', rule: 'pct', pct: 75 }, tally(
    { for: 9, against: 2, abstain: 0 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.threshold, Math.ceil(11 * 75 / 100));
  assert.equal(r.passed, true);

  r = CORE.evaluateVote({ basis: 'head', rule: 'pct', pct: 75 }, tally(
    { for: 8, against: 3, abstain: 0 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, false);
});

test('通过条件：一致同意 / 无异议或多数 / 在册人数', () => {
  let r = CORE.evaluateVote({ basis: 'head', rule: 'unanimous' }, tally(
    { for: 11, against: 0, abstain: 0 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, true);

  r = CORE.evaluateVote({ basis: 'head', rule: 'unanimous' }, tally(
    { for: 10, against: 1, abstain: 0 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, false);

  // 无异议 → 直接通过；有异议 → 多数
  r = CORE.evaluateVote({ basis: 'head', rule: 'unanimous_or_majority' }, tally(
    { for: 0, against: 0, abstain: 11 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, true);

  r = CORE.evaluateVote({ basis: 'head', rule: 'unanimous_or_majority' }, tally(
    { for: 5, against: 1, abstain: 5 }, { for: 0, against: 0, abstain: 0 }));
  assert.equal(r.passed, false);
  assert.equal(r.threshold, 6);

  // 在册人数基数
  r = CORE.evaluateVote({ basis: 'registered', rule: 'majority' }, tally(
    { for: 8, against: 0, abstain: 0 }, { for: 0, against: 0, abstain: 0 }, { present: 8, registered: 15 }));
  assert.equal(r.threshold, Math.floor(15 / 2) + 1);
  assert.equal(r.passed, true);
});

test('动议与文档目录数据完整', () => {
  assert.equal(CORE.MOTION_TYPES.length, 16);
  assert.equal(CORE.MUN_MOTIONS.length, 10);
  assert.equal(CORE.MOTION_ALL.length, 26);
  assert.equal(new Set(CORE.MOTION_ALL.map((m) => m.id)).size, 26);
  for (const m of CORE.MOTION_ALL) {
    assert.ok(m.id && m.name, '动议缺少 id/name');
    assert.ok(m.cat && CORE.MOTION_CATS[m.cat], '动议分类缺失：' + m.id);
  }
  assert.deepEqual(CORE.STEPS.map((s) => s.id), ['rollcall', 'agenda', 'questions', 'business', 'voting', 'recess']);
  for (const k of CORE.MEETING_DOC_KINDS) {
    assert.equal(CORE.DOC_KINDS[k].meeting, true, '会议文件类型未标记 meeting：' + k);
  }
  assert.ok(CORE.TIMER_PRESETS.includes(2));
  assert.ok(CORE.ROLES.chair);
});
