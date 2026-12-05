import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPick, fitList, fitRows, fitPlanner, emptyPlannerStash } from '../src/choices.js';
import { pools } from '../src/cycle.js';
import { SPLICED, STAT_BY_ID } from '../src/data/stats.js';
import { encodePlanner, encodeGrader, encodeCalc, encodeRanges } from '../src/url-v1.js';
import { readRows } from '../src/ui-math.js';
import { SHAPE_ORDER } from '../src/engine.js';

const rifle = pools('rifle', '');
const melee = pools('melee', '');
const RIFLE_ONLY_POS = rifle.positive.filter(id => !melee.positive.includes(id));
const RIFLE_ONLY_NEG = rifle.negative.filter(id => !melee.negative.includes(id));
const SHARED = rifle.positive.filter(id => melee.positive.includes(id));
const splicedFor = cls => SPLICED.filter(s => s.b[cls] !== undefined).map(s => s.id);

const valid = cls => {
  const p = pools(cls, '');
  return {
    positive: p.positive, negative: p.negative, spliced: splicedFor(cls), myPos: [...p.positive, ...splicedFor(cls)],
    recipes: () => [], shapes: () => SHAPE_ORDER,
  };
};
const planner = () => ({
  want: [RIFLE_ONLY_POS[0], SHARED[0], ''], alts: [[RIFLE_ONLY_POS[1], SHARED[1]], [], []], negative: RIFLE_ONLY_NEG[0], negAlts: [RIFLE_ONLY_NEG[1] ?? ''].filter(Boolean),
  spliced: '', recipe: '', shape: 'any', myPos: [RIFLE_ONLY_POS[2], SHARED[2], ''], myNeg: RIFLE_ONLY_NEG[0], myLocks: [RIFLE_ONLY_POS[2], SHARED[2]],
  mins: ['', '', ''], ops: ['gte', 'gte', 'gte'], splicedMin: '', splicedOp: 'gte', negMin: '', negOp: 'gte',
});
const full = (s, over = {}) => ({
  weapon: '', cls: 'rifle', mins: ['', '', ''], ops: ['gte', 'gte', 'gte'], negOp: 'gte', negMin: '', from: 'mine', myVals: ['', '', ''], myNegVal: '',
  splicedMin: '', splicedOp: 'gte', ...s, ...over,
});

test('there are rifle-only stats to test with', () => {
  assert.ok(RIFLE_ONLY_POS.length >= 3 && RIFLE_ONLY_NEG.length >= 1 && SHARED.length >= 3);
});

test('fitPick: a stat the class cannot use is replaced and comes back with a fitting class', () => {
  let [v, h] = fitPick('zoom', undefined, ['a', 'b'], 'a', false);
  assert.equal(v, 'a');
  [v, h] = fitPick(v, h, ['a', 'b'], 'a', false);           // another render: nothing changes
  assert.equal(v, 'a');
  [v, h] = fitPick(v, h, ['zoom', 'a'], 'zoom', true);
  assert.equal(v, 'zoom');
  assert.equal(h, undefined);
});

test('fitPick: a pick made after the swap is not overwritten by the restore', () => {
  let [v, h] = fitPick('zoom', undefined, ['a', 'b'], 'a', false);
  v = 'b';                                                    // the user picked b
  [v, h] = fitPick(v, h, ['zoom', 'a', 'b'], 'zoom', true);
  assert.equal(v, 'b');
});

test('fitList: unfit stats are stashed and come back, up to the cap', () => {
  let [l, h] = fitList(['x', 'y', 'z'], [], ['y'], false, 3);
  assert.deepEqual([l, h], [['y'], ['x', 'z']]);
  [l, h] = fitList(l, h, ['x', 'y', 'z'], true, 3);
  assert.deepEqual([l.sort(), h], [['x', 'y', 'z'], []]);
  [l, h] = fitList(['y'], ['x', 'z'], ['x', 'y', 'z'], true, 2);
  assert.deepEqual([l, h], [['y', 'x'], ['z']]);
});

test('planner: rifle -> melee -> rifle keeps want, alts, negative, myPos and locks', () => {
  const start = planner();
  let r = fitPlanner(start, emptyPlannerStash(), valid('rifle'), false);
  assert.deepEqual(r.fields.want, start.want);
  r = fitPlanner(r.fields, r.stash, valid('melee'), true);
  assert.deepEqual(r.fields.want, ['', SHARED[0], '']);
  assert.deepEqual(r.fields.alts[0], []);                       // the hidden slot takes its alternatives with it
  assert.equal(r.fields.negative, '');
  assert.deepEqual(r.fields.negAlts, []);
  assert.deepEqual(r.fields.myPos, ['', SHARED[2], '']);
  assert.equal(r.fields.myNeg, '');
  assert.deepEqual(r.fields.myLocks, [SHARED[2]]);
  r = fitPlanner(r.fields, r.stash, valid('melee'), false);      // re-rendering under melee changes nothing
  assert.deepEqual(r.fields.want, ['', SHARED[0], '']);
  r = fitPlanner(r.fields, r.stash, valid('rifle'), true);
  assert.deepEqual(r.fields.want, start.want);
  assert.deepEqual(r.fields.alts, start.alts);
  assert.equal(r.fields.negative, start.negative);
  assert.deepEqual(r.fields.negAlts, start.negAlts);
  assert.deepEqual(r.fields.myPos, start.myPos);
  assert.equal(r.fields.myNeg, start.myNeg);
  assert.deepEqual([...r.fields.myLocks].sort(), [...start.myLocks].sort());
});

test('planner: a spliced stat the class cannot roll is hidden and returns', () => {
  const onlyRifle = SPLICED.map(s => s.id).find(id => STAT_BY_ID[id].b.rifle !== undefined && STAT_BY_ID[id].b.melee === undefined);
  if (!onlyRifle) return;                                        // every spliced stat rolls on both: nothing to test
  const s = { ...planner(), spliced: onlyRifle };
  let r = fitPlanner(s, emptyPlannerStash(), valid('melee'), true);
  assert.equal(r.fields.spliced, '');
  r = fitPlanner(r.fields, r.stash, valid('rifle'), true);
  assert.equal(r.fields.spliced, onlyRifle);
});

test('a cleared slot is not brought back by an ordinary render', () => {
  let r = fitPlanner(planner(), emptyPlannerStash(), valid('melee'), true);
  r = fitPlanner({ ...r.fields, want: ['', '', ''] }, r.stash, valid('melee'), false);
  assert.deepEqual(r.fields.want, ['', '', '']);
});

test('the URL under melee has none of the rifle-only choices; back under rifle it has them all', () => {
  const start = full(planner());
  const toLink = (state, fields) => encodePlanner({ ...state, ...fields });
  let r = fitPlanner(start, emptyPlannerStash(), valid('melee'), true);
  const melee = toLink(start, { ...r.fields, cls: 'melee' });
  const tokens = v => String(v).split(/[|,:]/);
  for (const id of RIFLE_ONLY_POS.slice(0, 3)) for (const f of ['want', 'mp', 'ml']) assert.ok(!tokens(melee[f]).includes(id), `${id} in ${f}: ${JSON.stringify(melee)}`);
  for (const f of ['neg', 'mn']) assert.ok(!tokens(melee[f]).includes(RIFLE_ONLY_NEG[0]), `${f}: ${JSON.stringify(melee)}`);
  assert.ok(String(melee.want).includes(SHARED[0]));
  r = fitPlanner(r.fields, r.stash, valid('rifle'), true);
  const back = toLink(start, r.fields);
  const sortLocks = f => ({ ...f, ml: String(f.ml).split(',').sort().join(',') });
  assert.deepEqual(sortLocks(back), sortLocks(encodePlanner(start)));
});

test('rows: the grader hides rows the class cannot roll, and puts them back in place', () => {
  const rows = [{ statId: RIFLE_ONLY_POS[0], value: '+10' }, { statId: SHARED[0], value: '+20' }, { statId: RIFLE_ONLY_POS[1], value: '+30', locked: true }];
  const fits = cls => id => STAT_BY_ID[id].b[cls] !== undefined;
  let [r, h] = fitRows(rows, [], fits('melee'), true, 4);
  assert.deepEqual(r, [rows[1]]);
  assert.equal(encodeGrader({ weapon: '', cls: 'melee', rank: 8, rows: r, curse: 'size' }).rows, `${SHARED[0]}:+20`);
  [r, h] = fitRows(r, h, fits('melee'), false, 4);
  assert.deepEqual(r, [rows[1]]);
  [r, h] = fitRows(r, h, fits('rifle'), true, 4);
  assert.deepEqual(r, rows);
  assert.deepEqual(h, []);
});

test('rows: melee ignores hidden rows when computing (same as if they were not there)', () => {
  const rows = [{ statId: RIFLE_ONLY_POS[0], value: '+10' }, { statId: SHARED[0], value: '+20' }];
  const [fitted] = fitRows(rows, [], id => STAT_BY_ID[id].b.melee !== undefined, true, 4);
  assert.deepEqual(readRows(fitted, 'melee'), readRows([rows[1]], 'melee'));
});

test('calculator and ranges stat: stored, hidden under melee, back under rifle; the link has only the fitting one', () => {
  const stat = RIFLE_ONLY_POS[0];
  const meleeIds = melee.positive;
  let [id, h] = fitPick(stat, undefined, meleeIds, meleeIds[0], true);
  assert.equal(id, meleeIds[0]);
  assert.equal(encodeCalc({ weapon: '', cls: 'melee', statId: id, op: 'gte', target: null, rank: 8, shape: '++' }).stat, meleeIds[0]);
  assert.equal(encodeRanges({ view: 'table', weapon: '', cls: 'melee', shape: '++-', rank: 8, statId: id, spStat: id, spValue: '' }).stat, meleeIds[0]);
  [id, h] = fitPick(id, h, rifle.positive, rifle.positive[0], true);
  assert.equal(id, stat);
});

test('an untouched pick follows the default or the first valid option and stashes nothing', async () => {
  const { fitUntouched } = await import('../src/choices.js');
  assert.deepEqual(fitUntouched('', undefined, ['damage', 'critChance'], '', false, false), ['damage', undefined]);
  assert.deepEqual(fitUntouched('damage', undefined, ['ammoMax', 'damage'], 'ammoMax', false, false), ['ammoMax', undefined]);
  assert.deepEqual(fitUntouched('ammoMax', undefined, ['damage', 'critChance'], 'ammoMax', false, false), ['damage', undefined]);
  // touched: behaves like fitPick (stashed and restored)
  const [v, h] = fitUntouched('ammoMax', undefined, ['damage'], 'ammoMax', true, false);
  assert.deepEqual([v, h], ['damage', { value: 'ammoMax', auto: 'damage' }]);
  assert.deepEqual(fitUntouched('damage', h, ['ammoMax', 'damage'], 'ammoMax', true, true), ['ammoMax', undefined]);
});

test('planner: a hidden stat takes its value goal with it and gets it back', () => {
  const start = { ...planner(), mins: ['40', '25', ''], ops: ['lte', 'gte', 'gte'], negMin: '12', negOp: 'lte' };
  let r = fitPlanner(start, emptyPlannerStash(), valid('melee'), true);
  assert.deepEqual(r.fields.mins, ['', '25', '']);              // slot 0's stat is rifle-only: its goal is stashed
  assert.deepEqual(r.fields.ops, ['gte', 'gte', 'gte']);
  assert.equal(r.fields.negMin, '');
  // Another stat typed into the now-empty slot does not inherit the old goal.
  r = fitPlanner({ ...r.fields, want: [SHARED[1], r.fields.want[1], ''] }, r.stash, valid('melee'), false);
  assert.equal(r.fields.mins[0], '');
  r = fitPlanner(start, emptyPlannerStash(), valid('melee'), true);
  r = fitPlanner(r.fields, r.stash, valid('rifle'), true);
  assert.deepEqual(r.fields.mins, ['40', '25', '']);
  assert.deepEqual(r.fields.ops, ['lte', 'gte', 'gte']);
  assert.equal(r.fields.negMin, '12');
  assert.equal(r.fields.negOp, 'lte');
});
