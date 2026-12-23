import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, ORDINARY, SPLICED, STAT_BY_ID as S } from '../src/data/stats.js';
import { SHAPE_ORDER, canRoll, displayValue, format, gradeRoll, range, solveU } from '../src/engine.js';
import {
  splicesOf, partnersOf, betterRoll, intervalText, splicedValue, parentText, parentWindowText, parentRoll, classifyParents, roundedSpread,
} from '../src/splice.js';

// Phase 0.3: the splice-inheritance math was written out four times (ui/grader.js, ui/ranges.js,
// ui/calculator.js, ui/planner.js). The REF_* functions below are those copies' math, ported verbatim
// from the code before it was extracted; the tests run them against src/splice.js over a grid, and
// pin a few results as plain numbers.

const near = (a, b, tol = 1e-12, msg = '') => assert.ok(Math.abs(a - b) < tol, `${msg} ${a} vs ${b}`);

/** ui/grader.js splicesInto, minus the DOM. */
function REF_grader(stat, g, parsed, shape, cls, rank) {
  return SPLICED.filter(s => s.b[cls] !== undefined && (s.from ?? []).some(p => p.includes(stat.id))
    && !parsed.some(p => p.stat.id === s.id)).map(s => {
    const others = (s.from ?? []).filter(p => p.includes(stat.id)).map(p => p.find(id => id !== stat.id));
    let best = { ...g, from: stat }, exact = false;
    for (const p of parsed) {
      if (!others.includes(p.stat.id) || !canRoll(p.stat, cls, shape, p.sign)) continue;
      const o = gradeRoll(p.stat, cls, shape, p.sign, p.shown, rank);
      if (!o.possible) continue;
      exact = true;
      if (o.lo + o.hi > best.lo + best.hi) best = { ...o, from: p.stat };
    }
    const [lo, hi] = [displayValue(s, cls, shape, '+', best.lo, rank), displayValue(s, cls, shape, '+', best.hi, rank)];
    const value = Math.abs(hi - lo) < (s.unit === 'mult' ? 0.01 : 0.1) ? format(s, (lo + hi) / 2) : `${format(s, lo)} to ${format(s, hi)}`;
    return { id: s.id, exact, from: best.from.id, lo, hi, value, rollLo: best.lo, rollHi: best.hi };
  });
}

/** The same, through src/splice.js (what ui/grader.js now does). */
function NEW_grader(stat, g, parsed, shape, cls, rank) {
  return splicesOf(stat.id, cls).filter(s => !parsed.some(p => p.stat.id === s.id)).map(s => {
    const others = partnersOf(s, stat.id);
    const partners = [];
    for (const p of parsed) {
      if (!others.includes(p.stat.id) || !canRoll(p.stat, cls, shape, p.sign)) continue;
      const o = gradeRoll(p.stat, cls, shape, p.sign, p.shown, rank);
      if (o.possible) partners.push({ ...o, from: p.stat });
    }
    const best = betterRoll({ ...g, from: stat }, partners);
    const v = splicedValue(s, cls, shape, best, rank);
    return { id: s.id, exact: partners.length > 0, from: best.from.id, lo: v.lo, hi: v.hi, value: v.text, rollLo: best.lo, rollHi: best.hi };
  });
}

/** ui/ranges.js spliceView's rows (the lookup with the other parent unknown). */
function REF_ranges(stat, g, cls, shape, rank) {
  return SPLICED.filter(s => s.b[cls] !== undefined && (s.from ?? []).some(p => p.includes(stat.id))).map(s => {
    const partners = (s.from ?? []).filter(p => p.includes(stat.id)).map(p => p.find(id => id !== stat.id));
    const [lo, hi] = [displayValue(s, cls, shape, '+', g.lo, rank), displayValue(s, cls, shape, '+', g.hi, rank)];
    const min = Math.abs(hi - lo) < (s.unit === 'mult' ? 0.01 : 0.1) ? format(s, (lo + hi) / 2) : `${format(s, lo)} to ${format(s, hi)}`;
    return { id: s.id, partners, min, best: format(s, displayValue(s, cls, shape, '+', 1, rank)) };
  });
}
function NEW_ranges(stat, g, cls, shape, rank) {
  return splicesOf(stat.id, cls).map(s => ({
    id: s.id, partners: partnersOf(s, stat.id), min: splicedValue(s, cls, shape, g, rank).text,
    best: format(s, displayValue(s, cls, shape, '+', 1, rank)),
  }));
}

/** ui/planner.js: `at`, `between` and parentRolls' rollOf, with the target shape T and the default rank. */
const REF_at = (parents, cls, T, u, join = ' or ') => parents.map(id => format(S[id], displayValue(S[id], cls, T, '+', u)) + ` ${id}`).join(join);
const REF_between = (parents, cls, T, lo, hi) => parents.map(id => {
  const [x, y] = [lo, hi].map(u => format(S[id], displayValue(S[id], cls, T, '+', u)));
  return `${x === y ? x : `${x} to ${y}`} ${id}`;
}).join(' or ');
const REF_rollOf = (id, cls, shape, sign, m) => {
  const r = range(S[id], cls, shape, sign);
  return solveU(S[id], cls, shape, sign, Math.sign(r.at1) * m);
};

const shownAt = (stat, cls, shape, sign, u, rank) => {
  const d = displayValue(stat, cls, shape, sign, u, rank);
  return Number(d.toFixed(stat.unit === 'mult' ? 2 : 1));
};

test('grader copy: the same as before, for every splice, shape, class, sign and partner', () => {
  let checked = 0;
  for (const cls of CLASSES) for (const shape of SHAPE_ORDER) for (const rank of [8, 0]) {
    for (const stat of ORDINARY.filter(s => s.b[cls] !== undefined)) for (const sign of ['+', '-']) {
      if (!canRoll(stat, cls, shape, sign)) continue;
      const shown = shownAt(stat, cls, shape, sign, 0.4, rank);
      const g = gradeRoll(stat, cls, shape, sign, shown, rank);
      if (!g.possible) continue;
      // Alone, and with each of its possible partners on the riven (at a better roll, a worse one, and an impossible value).
      const partnerIds = [...new Set(SPLICED.flatMap(s => (s.from ?? []).filter(p => p.includes(stat.id)).map(p => p.find(id => id !== stat.id))))];
      const sets = [[]];
      for (const id of partnerIds) {
        const o = S[id];
        if (o.b[cls] === undefined) continue;
        for (const [psign, u] of [['+', 0.9], ['+', 0.1], ['-', 0.95], ['+', 2]]) {
          if (!canRoll(o, cls, shape, psign)) continue;
          const val = u > 1 ? displayValue(o, cls, shape, psign, 1, rank) * 3 : shownAt(o, cls, shape, psign, u, rank);
          sets.push([{ stat: o, sign: psign, shown: val }]);
        }
      }
      for (const extra of sets) {
        const parsed = [{ stat, sign, shown }, ...extra];
        assert.deepEqual(NEW_grader(stat, g, parsed, shape, cls, rank), REF_grader(stat, g, parsed, shape, cls, rank), `${stat.id} ${cls} ${shape} ${sign} r${rank}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 500, `only ${checked} cases`);
});

test('range viewer copy: the same as before', () => {
  let checked = 0;
  for (const cls of CLASSES) for (const shape of SHAPE_ORDER) for (const rank of [8, 5]) {
    for (const stat of ORDINARY.filter(s => s.b[cls] !== undefined)) for (const sign of ['+', '-']) {
      if (!canRoll(stat, cls, shape, sign)) continue;
      for (const u of [0.05, 0.5, 0.97]) {
        const g = gradeRoll(stat, cls, shape, sign, shownAt(stat, cls, shape, sign, u, rank), rank);
        assert.deepEqual(NEW_ranges(stat, g, cls, shape, rank), REF_ranges(stat, g, cls, shape, rank), `${stat.id} ${cls} ${shape} ${sign}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 500, `only ${checked} cases`);
});

test('planner copies: at / between / the parent roll and its window', () => {
  for (const s of SPLICED) for (const cls of CLASSES) {
    if (s.b[cls] === undefined) continue;
    for (const recipe of s.from.filter(r => r.every(id => S[id].b[cls] !== undefined))) for (const T of SHAPE_ORDER) {
      for (const [lo, hi] of [[0, 1], [0.3, 0.3], [0.4358, 0.5], [0.5, 0.504938]]) {
        const between = recipe.map(id => `${parentWindowText(S[id], cls, T, lo, hi)} ${id}`).join(' or ');
        assert.equal(between, REF_between(recipe, cls, T, lo, hi));
      }
      const at = recipe.map(id => `${parentText(S[id], cls, T, '+', 0.6)} ${id}`).join(' or ');
      assert.equal(at, REF_at(recipe, cls, T, 0.6));
      for (const id of recipe) for (const sign of ['+', '-']) {
        if (!canRoll(S[id], cls, T, sign)) continue;
        for (const m of [1, 30, 100.5, 250]) assert.equal(parentRoll(S[id], cls, T, sign, m), REF_rollOf(id, cls, T, sign, m));
      }
    }
  }
});

test('betterRoll: the higher lo + hi wins, the first on a tie, and the object comes back as passed', () => {
  const a = { lo: 0.2, hi: 0.3, tag: 'a' }, b = { lo: 0.5, hi: 0.25, tag: 'b' }, c = { lo: 0.375, hi: 0.375, tag: 'c' };
  assert.equal(betterRoll(a, []), a);
  assert.equal(betterRoll(a, [b]), b);
  assert.equal(betterRoll(b, [a]), b);
  assert.equal(betterRoll(b, [c]), b);      // 0.75 vs 0.75: the earlier stays
  assert.equal(betterRoll(a, [c, b]), c);   // c is not beaten by b (0.75 vs 0.75)
});

test('classifyParents: inside the window, above it, or unknown (counts as inside)', () => {
  const r = classifyParents([['a', 0.5], ['b', 0.9], ['c', null], ['d', 0.1], ['e', 0.7]], { lo: 0.4, hi: 0.7 });
  assert.deepEqual(r, { good: ['a', 'c', 'e'], high: ['b'] });
});

// ---- Golden numbers (captured from the pre-extraction code, 2026-12-05) ----

test('grader golden: Toxin on a +++- shotgun riven, with and without Cold', () => {
  const cls = 'shotgun', shape = '+++-', toxin = S.toxin, cold = S.cold;
  const g = gradeRoll(toxin, cls, shape, '+', shownAt(toxin, cls, shape, '+', 0.3, 8), 8);
  const alone = NEW_grader(toxin, g, [{ stat: toxin, sign: '+', shown: shownAt(toxin, cls, shape, '+', 0.3, 8) }], shape, cls, 8);
  assert.deepEqual(alone.map(x => [x.id, x.exact, x.from, x.value]), GOLD.alone);
  const withCold = [{ stat: toxin, sign: '+', shown: shownAt(toxin, cls, shape, '+', 0.3, 8) }, { stat: cold, sign: '+', shown: shownAt(cold, cls, shape, '+', 0.7, 8) }];
  const both = NEW_grader(toxin, g, withCold, shape, cls, 8);
  assert.deepEqual(both.map(x => [x.id, x.exact, x.from, x.value]), GOLD.withCold);
});

test('grader golden: a curse splices by its size', () => {
  const cls = 'rifle', shape = '++-', cc = S.critChance;
  const shown = shownAt(cc, cls, shape, '-', 0.8, 8);
  const g = gradeRoll(cc, cls, shape, '-', shown, 8);
  const out = NEW_grader(cc, g, [{ stat: cc, sign: '-', shown }], shape, cls, 8);
  assert.deepEqual(out.map(x => [x.id, x.exact, x.from, x.value]), GOLD.curse);
});

test('range viewer golden: -29.1 Ammo Maximum on a rifle ++- riven', () => {
  const cls = 'rifle', shape = '++-', stat = S.ammoMax;
  const g = gradeRoll(stat, cls, shape, '-', -29.1, 8);
  assert.deepEqual(NEW_ranges(stat, g, cls, shape, 8).map(x => [x.id, x.partners, x.min, x.best]), GOLD.ranges);
});

test('planner golden: Viral on a +++- shotgun riven', () => {
  const cls = 'shotgun', T = '+++-', parents = ['toxin', 'cold'];
  assert.equal(parents.map(id => `${parentText(S[id], cls, T, '+', 0.4358022669179971)} ${id}`).join(' or '), GOLD.at);
  assert.equal(parents.map(id => `${parentWindowText(S[id], cls, T, 0.4999997645249821, 0.504938033571673)} ${id}`).join(' or '), GOLD.between);
  near(parentRoll(S.toxin, cls, T, '+', 100), GOLD.rollToxin100, 1e-12);
  near(parentRoll(S.critChance, 'rifle', '++-', '-', 60), GOLD.rollCurse60, 1e-12);
  near(parentRoll(S.recoil, 'rifle', '++-', '+', 130), GOLD.rollRecoil130, 1e-12);   // recoil: a buff shows negative
});

test('roundedSpread: a Praedos -1.2 Range curse spliced to +127.9 Parry Angle', () => {
  const cls = 'melee', T = '++-', u = solveU(S.parryAngle, cls, T, '+', 120);
  assert.equal(parentText(S.range, cls, T, '-', u), '-1.2m');
  assert.equal(roundedSpread(S.parryAngle, S.range, cls, T, '-', u), '119.9–130.3%');
  assert.equal(roundedSpread(S.parryAngle, S.fireRate, cls, T, '+', u), null);   // +81.3% pins the roll
  for (const s of SPLICED) for (const c of CLASSES) if (s.b[c] !== undefined) assert.ok(range(s, c, T, '+').lo > 0, s.id);   // no signs needed
  // The in-game result: the bigger roll is the bigger curse (the +77.3% Attack Speed gives only +114%).
  const best = betterRoll(gradeRoll(S.fireRate, cls, T, '+', 77.3), [gradeRoll(S.range, cls, T, '-', -1.2)]);
  const v = splicedValue(S.parryAngle, cls, T, best);
  assert.ok(v.lo <= 127.9 && v.hi >= 127.9, v.text);
});

test('intervalText: one number inside the game rounding, else a span', () => {
  assert.equal(intervalText(S.critChance, 100.04, 100.06), '+100.1%');
  assert.equal(intervalText(S.critChance, 100, 101), '+100.0% to +101.0%');
  assert.equal(intervalText(S.grineer, 1.5, 1.504), '×1.50');
  assert.equal(intervalText(S.grineer, 1.5, 1.52), '×1.50 to ×1.52');
});

const GOLD = {"alone":[["corrosive",false,"toxin","+97.2%"],["gas",false,"toxin","+97.2%"],["viral",false,"toxin","+97.2%"]],"withCold":[["corrosive",false,"toxin","+97.2%"],["gas",false,"toxin","+97.2%"],["viral",true,"cold","+105.3%"]],"curse":[["weakpointCrit",false,"critChance","+389.2% to +389.6%"]],"ranges":[["ammoEfficiency",["recoil"],"+65.4% to +65.7%","+73.5%"],["reloadWhileHolstered",["reloadSpeed","magazine"],"+130.9% to +131.3%","+147.0%"]],"at":"+99.9% toxin or +99.9% cold","between":"+101.2% to +101.4% toxin or +101.2% to +101.4% cold","rollToxin100":0.4382714014413426,"rollCurse60":-1.1328619404732436,"rollRecoil130":0.3634491918033284};
