import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, ORDINARY, STAT_BY_ID as S } from '../src/data/stats.js';
import {
  SHAPE_ORDER, canRoll, displayValue, fittingShapes, format, gradeRoll, inferSign, letterGrade, quirks, range, rollScore, shapeFor,
} from '../src/engine.js';
import {
  rollOfValue, valueOfScore, rollText, rollNeededText, targetGradeText, factionPercent, factionPercentLine, factionDisplay, quirkLines,
  parseShown, readRows, chooseShape, statScore, averageScore, magnitude, meetsGoal, slotStats, valueGoalsOf, cheapestFirst, importedScore,
} from '../src/ui-math.js';

// Phase 0.3: the pages (ui/calculator, ranges, grader, planner) carried this math inside their
// render code. The REF_* functions are that code as it was, ported verbatim (with the page's
// `state.x` reads turned into arguments); the tests run them against src/ui-math.js over grids, and
// pin a few results as plain text.

/** ui/calculator.js rollOf */
function REF_rollOf(stat, v, state) {
  const sign = inferSign(stat, state.cls, v);
  if (!canRoll(stat, state.cls, state.shape, sign)) return null;
  const g = gradeRoll(stat, state.cls, state.shape, sign, v, state.rank);
  return g.possible ? g.mid : null;
}
/** ui/calculator.js valueOf */
function REF_valueOf(stat, score, state) {
  const u = Math.max(0, Math.min(1, score / 20 + 0.5));
  let sign = state.target === null ? '+' : inferSign(stat, state.cls, state.target);
  if (!canRoll(stat, state.cls, state.shape, sign)) sign = sign === '+' ? '-' : '+';
  if (!canRoll(stat, state.cls, state.shape, sign)) return null;
  const v = displayValue(stat, state.cls, state.shape, sign, u, state.rank);
  const step = stat.unit === 'mult' ? 100 : 10;
  // Changed from the old page on purpose: the result is kept inside the range (see valueOfScore).
  const e = [0, 1].map(x => displayValue(stat, state.cls, state.shape, sign, x, state.rank) * step);
  const lo = Math.ceil(Math.min(...e) - 1e-9), hi = Math.floor(Math.max(...e) + 1e-9);
  const n = Math.round(v * step);
  return (lo <= hi ? Math.min(hi, Math.max(lo, n)) : n) / step;
}

test('calculator: a typed roll fills in a value some roll reaches, even at ±10%', () => {
  for (const cls of CLASSES) for (const shape of SHAPE_ORDER) for (const target of [null, -30]) {
    const state = { cls, shape, rank: 8, target };
    for (const stat of ORDINARY) for (const sc of [-10, -9.99, 0, 9.99, 10]) {
      const v = valueOfScore(stat, sc, state);
      if (v !== null) assert.notEqual(rollOfValue(stat, v, state), null, `${stat.id} ${sc} ${cls} ${shape} → ${v}`);
    }
  }
});
const REF_roll = u => { const x = rollScore(u); return `${x < 0 ? '-' : '+'}${Math.abs(x).toFixed(4)}%`; };
function REF_rollNeeded(r, op) {
  if (!r.feasible || !r.uInterval) return '—';
  if (op === 'near') return REF_roll(r.closestU ?? 0);
  const [a, b] = r.uInterval;
  if (a <= 0 && b >= 1) return 'Any';
  if (b >= 1) return `≥ ${REF_roll(a)}`;
  if (a <= 0) return `≤ ${REF_roll(b)}`;
  return `${REF_roll(a)} to ${REF_roll(b)}`;
}
function REF_targetGrade(stat, shape, sign, state) {
  if (!canRoll(stat, state.cls, shape, sign)) return '—';
  const g = gradeRoll(stat, state.cls, shape, sign, state.target, state.rank);
  if (!g.possible) return 'Out of range';
  const [a, b] = [rollScore(g.lo), rollScore(g.hi)];
  const [la, lb] = [letterGrade(a), letterGrade(b)];
  return `${REF_roll(g.mid)} (${la === lb ? la : `${la} / ${lb}`})`;
}
/** ui/grader.js parseShown */
function REF_parseShown(s) {
  const m = s.replace(/,/g, '.').match(/[+-]?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}
/** ui/planner.js magnitude */
const REF_magnitude = v => {
  const m = v.replace(',', '.').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

test('calculator: rollOf / valueOf / rollText / rollNeeded / targetGrade match the old page code on a grid', () => {
  const values = [-250, -102.9, -30, -5, 0, 5, 30, 110, 257.3, 267.2, 400, 900];
  const scores = [-10, -6, -2, 0, 2.5, 5, 9.99, 10, 14, -14];
  const needs = [
    { feasible: false }, { feasible: true, uInterval: null },
    { feasible: true, uInterval: [0.6, 1], closestU: 0.7 }, { feasible: true, uInterval: [0, 0.4], closestU: 0.1 },
    { feasible: true, uInterval: [0.2, 0.4], closestU: 0.3 }, { feasible: true, uInterval: [0, 1] }, { feasible: true, uInterval: [0.5, 0.5] },
  ];
  for (const cls of CLASSES) for (const shape of SHAPE_ORDER) for (const rank of [0, 8]) for (const target of [null, 70, -30, 250]) {
    const state = { cls, shape, rank, target };
    for (const stat of ORDINARY) {
      for (const v of values) assert.equal(rollOfValue(stat, v, state), REF_rollOf(stat, v, state), `${stat.id} ${v} ${cls} ${shape}`);
      for (const sc of scores) assert.equal(valueOfScore(stat, sc, state), REF_valueOf(stat, sc, state), `${stat.id} ${sc} ${cls} ${shape}`);
      if (target !== null) for (const sign of ['+', '-']) {
        assert.equal(targetGradeText(stat, shape, sign, target, cls, rank), REF_targetGrade(stat, shape, sign, state), `${stat.id} ${sign}`);
      }
    }
  }
  for (const u of [0, 0.01, 0.25, 0.5, 0.846, 1]) assert.equal(rollText(u), REF_roll(u));
  for (const r of needs) for (const op of ['gte', 'lte', 'eq', 'near']) assert.equal(rollNeededText(r, op), REF_rollNeeded(r, op));
});

test('calculator: golden texts and values', () => {
  const at = { cls: 'rifle', shape: '++-', rank: 8 };
  const dm = S.damage;
  near(rollOfValue(dm, 267.2, at), 0.9525143756786945);
  assert.equal(rollOfValue(dm, 900, at), null);
  assert.equal(rollOfValue(dm, -30, at), null);
  assert.equal(valueOfScore(dm, 5, { ...at, target: null }), 257.3);
  assert.equal(valueOfScore(dm, 5, { ...at, target: -30 }), -102.9);
  assert.deepEqual([0.5, 1, 0, 0.846].map(rollText), ['+0.0000%', '+10.0000%', '-10.0000%', '+6.9200%']);
  const r = { feasible: true, uInterval: [0.6, 1], closestU: 0.7 };
  assert.equal(rollNeededText(r, 'gte'), '≥ +2.0000%');
  assert.equal(rollNeededText({ ...r, uInterval: [0, 0.4] }, 'lte'), '≤ -2.0000%');
  assert.equal(rollNeededText({ ...r, uInterval: [0.2, 0.4] }, 'gte'), '-6.0000% to -2.0000%');
  assert.equal(rollNeededText({ ...r, uInterval: [0, 1] }, 'gte'), 'Any');
  assert.equal(rollNeededText(r, 'near'), '+4.0000%');
  assert.equal(rollNeededText({ feasible: false }, 'gte'), '—');
  assert.equal(targetGradeText(dm, '++-', '+', 267.2, 'rifle', 8), '+9.0503% (A+)');
  assert.equal(targetGradeText(dm, '++-', '+', 900, 'rifle', 8), 'Out of range');
});
function near(a, b, tol = 1e-12) { assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`); }

test('ranges: faction percent line and bow / heavy quirk lines', () => {
  const REF_pct = x => `${x >= 1 ? '+' : '-'}${Math.abs((x - 1) * 100).toFixed(1)}%`;
  for (const x of [0.5, 0.7, 0.999, 1, 1.0001, 1.45, 1.64, 2.3]) assert.equal(factionPercent(x), REF_pct(x));
  assert.equal(factionPercentLine(1.45, 1.64), `${REF_pct(1.45)} to ${REF_pct(1.64)}`);
  assert.equal(factionPercentLine(1.45, 1.64), '+45.0% to +64.0%');
  assert.equal(factionPercent(0.7), '-30.0%');
  for (const cls of CLASSES) for (const isBow of [false, true]) for (const stat of ORDINARY) {
    const q = quirks(stat, cls, isBow);
    for (const shape of ['+++-', '++-']) {
      if (!canRoll(stat, cls, shape, '+')) continue;
      const r = range(stat, cls, shape, '+');
      const old = q.map(x => `${x.label}: ${format(stat, r.at0 * x.factor)} to ${format(stat, r.at1 * x.factor)}`);
      assert.deepEqual(quirkLines(stat, q, r.at0, r.at1), old);
    }
  }
  const fr = range(S.fireRate, 'rifle', '+++-', '+');
  assert.deepEqual(quirkLines(S.fireRate, quirks(S.fireRate, 'rifle', true), fr.at0, fr.at1), ['On bows: +121.6% to +148.6%']);
  const cc = range(S.critChance, 'melee', '+++-', '+');
  assert.deepEqual(quirkLines(S.critChance, quirks(S.critChance, 'melee', false), cc.at0, cc.at1), ['Heavy attacks: +364.5% to +445.5%']);
  assert.deepEqual(quirkLines(S.damage, quirks(S.damage, 'rifle', false), 1, 2), []);
});

test('grader: parseShown and planner magnitude match the old code', () => {
  const inputs = ['+267.2%', '-31.7', 'x1.65', '10,8s', '10.8s', 'abc', '', ' 5 ', '+0', '1.2.3', '--4', '  -7,5 %', '1e5'];
  for (const s of inputs) {
    assert.equal(parseShown(s), REF_parseShown(s), s);
    assert.equal(magnitude(s), REF_magnitude(s), s);
  }
  assert.deepEqual(['+267.2%', '-31.7', 'x1.65', '10,8s', 'abc', ''].map(parseShown), [267.2, -31.7, 1.65, 10.8, null, null]);
  assert.deepEqual(['100', '+100%', 'x1.3', '1,5', '', 'abc', '-5'].map(magnitude), [100, 100, 1.3, 1.5, null, null, 5]);
});

test('grader: shape choice and scoring match the old results() code', () => {
  /** results() before extraction: row reading, shape choice. */
  function REF_shape(rows, cls, rank) {
    const parsed = rows.map(r => ({ stat: S[r.statId], shown: REF_parseShown(r.value) })).filter(r => r.shown !== null)
      .map(r => ({ ...r, sign: inferSign(r.stat, cls, r.shown) }));
    const blanks = rows.filter(r => r.value.trim() === '').length;
    const positives = parsed.filter(r => r.sign === '+').length + blanks;
    const negatives = parsed.length + blanks - positives;
    const shape = blanks
      ? (fittingShapes(parsed, blanks, cls, rank)[0] ?? shapeFor(positives, negatives))
      : shapeFor(positives, negatives);
    return { parsed, blanks, shape, positives, negatives };
  }
  const cases = [
    [[['damage', '+267.2%'], ['multishot', '110'], ['ammoMax', '-29.1']], 'rifle', 8],
    [[['damage', '+267.2%'], ['multishot', '110'], ['critChance', '120'], ['ammoMax', '-29.1']], 'rifle', 8],
    [[['damage', '+267.2%'], ['multishot', '110']], 'rifle', 8],
    [[['damage', '+267.2%'], ['multishot', '110'], ['zoom', '']], 'rifle', 8],
    [[['damage', '+267.2%'], ['multishot', ''], ['zoom', '']], 'rifle', 0],
    [[['damage', ''], ['multishot', ''], ['zoom', ''], ['critChance', '']], 'pistol', 8],
    [[['damage', 'abc'], ['multishot', '']], 'shotgun', 8],
    [[], 'melee', 8],
  ];
  for (const [rs, cls, rank] of cases) {
    const rows = rs.map(([statId, value]) => ({ statId, value }));
    const old = REF_shape(rows, cls, rank);
    const read = readRows(rows, cls);
    assert.deepEqual(read.parsed, old.parsed);
    assert.equal(read.blanks, old.blanks);
    assert.deepEqual(chooseShape(read.parsed, read.blanks, cls, rank), { shape: old.shape, positives: old.positives, negatives: old.negatives });
  }
  const rows = [{ statId: 'damage', value: '+267.2%' }, { statId: 'multishot', value: '110' }, { statId: 'ammoMax', value: '-29.1' }];
  const read = readRows(rows, 'rifle');
  assert.deepEqual(read.parsed.map(p => p.sign), ['+', '+', '-']);
  assert.deepEqual(chooseShape(read.parsed, 0, 'rifle', 8), { shape: '++-', positives: 2, negatives: 1 });
  assert.equal(chooseShape([], 0, 'rifle', 8).shape, shapeFor(0, 0));

  const REF_score = (g, sign, curseMode) => {
    const flip = sign === '-' && curseMode === 'mild';
    const [sLo, sHi] = [rollScore(flip ? 1 - g.hi : g.lo), rollScore(flip ? 1 - g.lo : g.hi)].sort((x, y) => x - y);
    return { lo: sLo, hi: sHi, mid: (sLo + sHi) / 2 };
  };
  for (const g of [{ lo: 0, hi: 0 }, { lo: 0.2, hi: 0.4 }, { lo: 0.5, hi: 0.5 }, { lo: 0.9, hi: 1 }, { lo: 0.123, hi: 0.456 }])
    for (const sign of ['+', '-']) for (const mode of ['size', 'mild']) assert.deepEqual(statScore(g, sign, mode), REF_score(g, sign, mode));
  const s = statScore({ lo: 0.2, hi: 0.4 }, '-', 'size');
  near(s.lo, -6); near(s.hi, -2); near(s.mid, -4);
  const m = statScore({ lo: 0.2, hi: 0.4 }, '-', 'mild');
  near(m.lo, 2); near(m.hi, 6); near(m.mid, 4);
  assert.deepEqual(statScore({ lo: 0.2, hi: 0.4 }, '+', 'mild'), statScore({ lo: 0.2, hi: 0.4 }, '+', 'size'));
  assert.equal(averageScore([]), null);
  assert.equal(averageScore([1, 2, 6]), 3);
});

test('planner: value goals, meetsGoal, slot stats and the cheapest-shape sort match the old code', () => {
  const REF_slot = (want, alts) => (want ? [...new Set([want, ...alts.filter(Boolean)])] : []);
  const REF_goals = state => {
    const out = {};
    state.want.forEach((id, i) => {
      const m = REF_magnitude(state.mins[i]);
      if (id && m !== null) for (const x of REF_slot(state.want[i], state.alts[i])) out[x] = { op: state.ops[i], value: m };
    });
    const sm = REF_magnitude(state.splicedMin);
    if (state.spliced && sm !== null) out[state.spliced] = { op: state.splicedOp, value: sm };
    return out;
  };
  const states = [
    { want: ['damage', 'multishot', 'critChance'], alts: [[], ['critDamage', ''], ['damage']], mins: ['100', '', '+50%'], ops: ['gte', 'gte', 'lte'], spliced: '', splicedMin: '', splicedOp: 'gte' },
    { want: ['damage', '', 'critChance'], alts: [['multishot'], ['zoom'], []], mins: ['x1.3', '5', 'abc'], ops: ['eq', 'gte', 'gte'], spliced: 'ammoEfficiency', splicedMin: '70', splicedOp: 'gte' },
    { want: ['', '', ''], alts: [[], [], []], mins: ['', '', ''], ops: ['gte', 'gte', 'gte'], spliced: 'fireRate', splicedMin: '1,5', splicedOp: 'lte' },
    { want: ['damage'], alts: [['damage', 'damage']], mins: ['10'], ops: ['gte'], spliced: 'zoom', splicedMin: '', splicedOp: 'gte' },
  ];
  for (const st of states) assert.deepEqual(valueGoalsOf(st), REF_goals(st));
  assert.deepEqual(valueGoalsOf(states[0]), {
    damage: { op: 'lte', value: 50 }, critChance: { op: 'lte', value: 50 }, // slot 3 lists damage as an alternative: the later slot wins
  });
  assert.deepEqual(valueGoalsOf(states[1]), {
    damage: { op: 'eq', value: 1.3 }, multishot: { op: 'eq', value: 1.3 }, ammoEfficiency: { op: 'gte', value: 70 },
  });
  for (const want of ['', 'damage']) for (const alts of [[], ['multishot'], ['damage', 'zoom', ''], ['', '']]) assert.deepEqual(slotStats(want, alts), REF_slot(want, alts));
  for (const op of ['gte', 'lte', 'eq']) for (const v of [9, 10, 11]) {
    const g = { op, value: 10 };
    assert.equal(meetsGoal(v, g), op === 'gte' ? v >= 10 : op === 'lte' ? v <= 10 : v === 10);
  }
  const tried = [
    { shape: '+++-', plan: { expectedKuva: 900 } }, { shape: '++-', plan: { expectedKuva: 400 } },
    { shape: '+++', plan: { expectedKuva: 900 } }, { shape: '++', plan: { expectedKuva: 400 } },
  ];
  const old = [...tried].sort((a, b) => a.plan.expectedKuva - b.plan.expectedKuva);
  assert.strictEqual(cheapestFirst(tried), tried, 'sorts in place');
  assert.deepEqual(tried.map(t => t.shape), old.map(t => t.shape));
  assert.deepEqual(tried.map(t => t.shape), ['++-', '++', '+++-', '+++']);
});

test('importer: a curse is scored by its size, as the grader does by default (a deliberate change)', () => {
  // The importer used to score a curse by mildness (rollScore(u, true)); it now matches the grader.
  for (const u of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    assert.equal(importedScore(u, '+'), rollScore(u));
    assert.equal(importedScore(u, '-'), rollScore(u));
    assert.equal(importedScore(u, '-'), statScore({ lo: u, hi: u }, '-', 'size').mid, 'the grader\'s default curse score');
    if (u !== 0.5) assert.notEqual(importedScore(u, '-'), rollScore(u, true), 'no longer the mildness score');
  }
  // End to end on real curses: the value the game shows for roll u, graded the grader's way, brackets the importer's score.
  for (const [id, cls, shape] of [['zoom', 'rifle', '++-'], ['ammoMax', 'rifle', '++-'], ['recoil', 'pistol', '+++-'], ['critChance', 'rifle', '++-']]) {
    const stat = S[id];
    for (const u of [0.05, 0.3, 0.5, 0.8, 0.95]) {
      const shown = displayValue(stat, cls, shape, '-', u, 8);
      const g = gradeRoll(stat, cls, shape, '-', shown, 8);
      const { lo, hi } = statScore(g, '-', 'size');
      const imported = importedScore(u, '-');
      assert.ok(imported >= lo - 1e-9 && imported <= hi + 1e-9, `${id} u=${u}: ${imported} not in [${lo}, ${hi}]`);
    }
  }
});

test('faction display: the multiplier is the main text, the percent follows', () => {
  assert.deepEqual(factionDisplay(1.6, 1.74), { main: '×1.60 to ×1.74', percent: '+60.0% to +74.0%' });
  assert.deepEqual(factionDisplay(1.601, 1.735), { main: '×1.60 to ×1.74', percent: '+60.1% to +73.5%' });
  assert.deepEqual(factionDisplay(0.7), { main: '×0.70', percent: '-30.0%' });
  // Display only: the percent line is still the existing helper's, and the stored number is untouched.
  assert.equal(factionDisplay(1.45, 1.64).percent, factionPercentLine(1.45, 1.64));
});
