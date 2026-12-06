import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/data/weapons.js';
import { STAT_BY_ID } from '../src/data/stats.js';
import { evaluateGoal, gradeRoll, canRoll, range } from '../src/engine.js';
import { parseShown } from '../src/ui-math.js';
import { EXAMPLES, decodeExample, plannerStats, spliceValue } from '../src/examples.js';

const CALC = { weapon: '', cls: 'rifle', statId: '', op: 'gte', target: null, rank: 8, shape: '++' };
const RANGES = { view: 'splice', weapon: '', cls: 'rifle', shape: '++', rank: 8, statId: 'critChance', spStat: 'ammoMax', spValue: '' };
const PLANNER = {
  weapon: '', cls: 'rifle', spliced: '', recipe: '', want: ['', '', ''], alts: [[], [], []], mins: ['', '', ''], ops: ['gte', 'gte', 'gte'],
  negative: '', negAlts: [], negOp: 'gte', negMin: '', shape: '', from: 'fresh', myPos: ['', '', ''], myNeg: '', myVals: ['', '', ''],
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
  assert.deepEqual([p.weapon, p.cls, p.spliced, p.negative, p.shape], ['Felarx', 'shotgun', 'viral', 'critChance', '+++-']);
  assert.deepEqual(p.want, ['cold', 'toxin', '']);
  const r = decodeExample('rSplice', RANGES);
  assert.deepEqual([r.view, r.weapon, r.cls, r.shape, r.spStat], ['splice', 'Felarx', 'shotgun', RANGES.shape, 'ammoMax']);   // the shape is the viewer's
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

test('the Splice lookup value is in range for every class, shape and rank', () => {
  const stat = STAT_BY_ID.ammoMax;
  for (const cls of ['rifle', 'shotgun', 'pistol', 'archgun']) {
    for (const shape of ['++', '++-', '+++', '+++-']) {
      for (let rank = 0; rank <= 8; rank++) {
        const shown = parseShown(spliceValue('ammoMax', cls, shape, rank));
        const sign = shown < 0 ? '-' : '+';
        assert.equal(sign === '-', shape.endsWith('-'), `${cls} ${shape} ${rank}: a curse only where the shape has one`);
        assert.ok(canRoll(stat, cls, shape, sign), `${cls} ${shape}`);
        assert.ok(gradeRoll(stat, cls, shape, sign, shown, rank).possible, `${cls} ${shape} r${rank}: ${shown}`);
      }
    }
  }
  assert.equal(spliceValue('ammoMax', 'shotgun', '++-', 8), '-58.5');   // the old example value where it fits
});

test('the Splice example follows the viewer shape and rank through the decoder', () => {
  for (const shape of ['++', '+++-']) {
    const r = decodeExample('rSplice', { ...RANGES, shape, rank: 3 });
    assert.deepEqual([r.shape, r.rank, r.cls], [shape, 3, 'shotgun']);
    const shown = parseShown(r.spValue);
    assert.ok(gradeRoll(STAT_BY_ID.ammoMax, 'shotgun', shape, shown < 0 ? '-' : '+', shown, 3).possible);
  }
});

test('the grader example sets max rank, whatever the viewer had', () => {
  assert.equal(decodeExample('v', { ...GRADER, rank: 2 }).rank, 8);
});

test('the planner example fits every shape and keeps the viewer shape', () => {
  assert.deepEqual(plannerStats('++'), { want: 'cold', neg: '' });
  assert.deepEqual(plannerStats('++-'), { want: 'cold', neg: 'critChance' });
  assert.deepEqual(plannerStats('+++'), { want: 'cold,toxin', neg: '' });
  assert.deepEqual(plannerStats('+++-'), { want: 'cold,toxin', neg: 'critChance' });
  assert.deepEqual(plannerStats('any'), plannerStats('+++-'));
  for (const shape of ['any', '++', '++-', '+++', '+++-']) {
    const p = decodeExample('p', { ...PLANNER, shape });
    assert.equal(p.shape, shape);
    assert.equal(p.want.filter(Boolean).length + 1, shape.startsWith('++') && !shape.startsWith('+++') ? 2 : 3);
  }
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

test('the planner example from a planner with no shape picks +++-', () => {
  const p = decodeExample('p', { ...PLANNER, shape: '' });
  assert.equal(p.shape, '+++-');
  assert.deepEqual(p.want.filter(Boolean), ['cold', 'toxin']);
  assert.equal(p.negative, 'critChance');
});
