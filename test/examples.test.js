import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/data/weapons.js';
import { STAT_BY_ID } from '../src/data/stats.js';
import { evaluateGoal, gradeRoll, canRoll, range } from '../src/engine.js';
import { parseShown } from '../src/ui-math.js';
import { EXAMPLES, decodeExample } from '../src/examples.js';

const CALC = { weapon: '', cls: 'rifle', statId: '', op: 'gte', target: null, rank: 8, shape: '++' };
const RANGES = { view: 'splice', weapon: '', cls: 'rifle', shape: '++', rank: 8, statId: 'critChance', spStat: 'ammoMax', spValue: '' };
const PLANNER = {
  weapon: '', cls: 'rifle', spliced: '', recipe: '', want: ['', '', ''], alts: [[], [], []], mins: ['', '', ''], ops: ['gte', 'gte', 'gte'],
  negative: '', negAlts: [], negOp: 'gte', negMin: '', shape: 'any', from: 'fresh', myPos: ['', '', ''], myNeg: '', myVals: ['', '', ''],
  myNegVal: '', splicedMin: '', splicedOp: 'gte', myLocks: [],
};
const GRADER = { weapon: '', cls: 'rifle', rank: 8, rows: [], curse: 'size' };
const weapon = n => WEAPONS.find(w => w[0] === n);

test('every example field survives the decoders (known weapons and stat ids)', () => {
  for (const [key, ex] of Object.entries(EXAMPLES)) assert.ok(weapon(ex.weapon), `${key}: ${ex.weapon}`);
  const g = decodeExample('g', CALC);
  assert.deepEqual([g.weapon, g.cls, g.statId, g.op, g.target], ['Tenet Agendus', 'melee', 'parryAngle', 'gte', 100]);
  const v = decodeExample('v', GRADER);
  assert.deepEqual([v.weapon, v.cls], ['Soma', 'rifle']);
  assert.deepEqual(v.rows, [{ statId: 'damage', value: '+267.2' }, { statId: 'electricity', value: '+138.7' }, { statId: 'ammoMax', value: '-31.7' }]);
  const p = decodeExample('p', PLANNER);
  assert.deepEqual([p.weapon, p.cls, p.spliced, p.negative, p.shape], ['Felarx', 'shotgun', 'viral', 'critChance', 'any']);
  assert.deepEqual(p.want, ['cold', 'toxin', '']);
  const r = decodeExample('rSplice', RANGES);
  assert.deepEqual([r.view, r.weapon, r.cls, r.shape, r.spStat, r.spValue], ['splice', 'Felarx', 'shotgun', '++-', 'ammoMax', '-58.5']);
  for (const id of [g.statId, ...v.rows.map(x => x.statId), p.spliced, p.negative, ...p.want.filter(Boolean), r.spStat]) assert.ok(STAT_BY_ID[id], id);
  assert.ok(STAT_BY_ID[p.spliced].spliced);
});

test('the calculator example: ++- is best, and it is certain', () => {
  const g = decodeExample('g', CALC);
  const res = evaluateGoal({ stat: STAT_BY_ID[g.statId], cls: g.cls, op: g.op, target: g.target, rank: g.rank });
  const best = res.results.find(r => r.best);
  assert.equal(best.shape, '++-');
  assert.equal(best.probability, 1);
});

test('the grader example is a possible riven on its shape', () => {
  const v = decodeExample('v', GRADER);
  for (const shape of ['++-']) {
    for (const row of v.rows) {
      const stat = STAT_BY_ID[row.statId];
      const shown = parseShown(row.value);
      const sign = shown < 0 ? '-' : '+';
      assert.ok(canRoll(stat, v.cls, shape, sign), row.statId);
      assert.ok(gradeRoll(stat, v.cls, shape, sign, shown, v.rank).possible, `${row.statId} ${row.value}`);
    }
  }
});

test('the Splice lookup value is in range for its shape and class', () => {
  const r = decodeExample('rSplice', RANGES);
  const stat = STAT_BY_ID[r.spStat];
  const shown = parseShown(r.spValue);
  assert.equal(shown, -58.5);
  assert.ok(canRoll(stat, r.cls, r.shape, '-'));
  assert.ok(gradeRoll(stat, r.cls, r.shape, '-', shown, r.rank).possible);
  const rg = range(stat, r.cls, r.shape, '-', r.rank);
  assert.ok(Math.min(rg.at0, rg.at1) <= shown && shown <= Math.max(rg.at0, rg.at1));
  // It fits a shotgun (the example's weapon) but not a rifle, so the example shows why the class matters.
  assert.equal(r.cls, 'shotgun');
  assert.equal(gradeRoll(stat, 'rifle', r.shape, '-', shown, r.rank).possible, false);
});

test('the planner example can be planned', async () => {
  const { planBuild } = await import('../src/planner.js');
  const p = decodeExample('p', PLANNER);
  const w = weapon(p.weapon);
  const plan = planBuild({
    cls: p.cls, ipsCode: w[3], positives: p.want.filter(Boolean), spliced: p.spliced, negative: p.negative, shape: '+++-',
    goals: {}, negGoal: null,
  });
  assert.ok(plan.expectedKuva > 0);
});
