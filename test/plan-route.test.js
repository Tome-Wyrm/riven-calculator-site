import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBuild } from '../src/planner.js';
import { mirrorGroups, mirrorKey, planRoute, ruleList } from '../src/plan-route.js';

const VIRAL = { cls: 'shotgun', ipsCode: '?yy', positives: ['cold', 'toxin'], spliced: 'viral', negative: 'critChance', shape: '+++-' };
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const moveOf = s => `${s.stage}:${s.action}`;
const sum = xs => xs.reduce((a, b) => a + b, 0);

test('the Felarx Viral route: shares add up to the average, in order, ending at the target', () => {
  const p = planBuild(VIRAL);
  const route = planRoute(p.steps, p.parents, null, { stage: 'pre', total: p.expectedKuva });
  assert.ok(route && route.length >= 4);
  near(sum(route.map(r => r.kuva)), p.expectedKuva);
  near(route.at(-1).running, p.expectedKuva);
  route.reduce((prev, r) => { assert.ok(r.running >= prev - 1e-6); return r.running; }, 0);
  assert.deepEqual(route.map(r => r.kind).filter(k => k === 'splice'), ['splice']);
  // The splice costs nothing; the stage before it ends with both parents.
  const at = route.findIndex(r => r.kind === 'splice');
  assert.equal(route[at].kuva, 0);
  assert.deepEqual([...route[at].from.have].sort(), ['cold', 'toxin']);
  assert.equal(route[at + 1].from.stage, 'post');
  assert.deepEqual(route.at(-1).gain, []);
  assert.equal(route.at(-1).action, '-critChance');
});

test('a route without a splice, and one that starts from a riven you have', () => {
  const p = planBuild({ cls: 'rifle', positives: ['critChance', 'critDamage'], spliced: null, negative: null, shape: '++' });
  const route = planRoute(p.steps, [], null, { stage: 'post', total: p.expectedKuva });
  assert.deepEqual(route.map(r => r.kind), ['lock', 'lock']);   // ("+?": lock a positive you do not need)
  near(sum(route.map(r => r.kuva)), p.expectedKuva);
  const mine = p.steps.find(s => s.have.join() === 'critChance');
  const from = planRoute(p.steps, [], mine, { stage: 'post', total: 0 });
  assert.deepEqual(from.map(r => r.kind), ['lock']);
  near(from[0].kuva, mine.kuva);
  assert.equal(from[0].running, from[0].kuva);
  // No situation to start from
  assert.equal(planRoute([], [], null, { stage: 'post', total: 1 }), null);
});

test('ruleList: situations sharing a move collapse into one row', () => {
  const p = planBuild({ cls: 'rifle', positives: ['critChance', 'critDamage', 'multishot'], spliced: null, negative: 'zoom', shape: '+++-' });
  const rules = ruleList(p.steps, moveOf);
  assert.ok(rules.length < p.steps.length);
  assert.equal(sum(rules.map(r => r.covered.length)), p.steps.length);
  assert.equal(rules.filter(r => r.first).length, 1);
});

const step = (stage, have, action, kuva = 100) => ({ stage, have, shape: '+++-', good: [], high: [], action, kuva, cycles: 1 });

test('mirror images: the same case with the stats swapped share a key, others do not', () => {
  const a = { c: ['cold', '-toxin'], covered: [step('pre', ['cold', '-toxin'], 'cold')], first: false };
  const b = { c: ['toxin', '-cold'], covered: [step('pre', ['toxin', '-cold'], 'toxin')], first: false };
  assert.equal(mirrorKey(a, '5 Kuva'), mirrorKey(b, '5 Kuva'));
  // A different cost, a different move, or the curse on the same stat is another case.
  assert.notEqual(mirrorKey(a, '5 Kuva'), mirrorKey(b, '6 Kuva'));
  const c = { c: ['cold', '-toxin'], covered: [step('pre', ['cold', '-toxin'], '-toxin')], first: false };
  assert.notEqual(mirrorKey(a, '5 Kuva'), mirrorKey(c, '5 Kuva'));
  const d = { c: ['cold', 'toxin'], covered: [step('pre', ['cold', 'toxin'], 'cold')], first: false };
  assert.notEqual(mirrorKey(a, '5 Kuva'), mirrorKey(d, '5 Kuva'));
  const e = { c: ['cold', '-toxin'], covered: [step('post', ['cold', '-toxin'], 'cold')], first: false };
  assert.notEqual(mirrorKey(a, '5 Kuva'), mirrorKey(e, '5 Kuva'));
});

test('mirrorGroups keeps order and merges only equal-cost mirrors', () => {
  const rule = (have, action) => ({ c: have, covered: [step('pre', have, action)], first: false });
  const rules = [rule(['toxin'], 'toxin'), rule(['-critChance'], '-critChance'), rule(['cold'], 'cold')];
  const groups = mirrorGroups(rules, () => 'x');
  assert.deepEqual(groups.map(g => g.length), [2, 1]);
  assert.equal(groups[0][1], rules[2]);
  assert.equal(mirrorGroups(rules, r => r.c[0]).length, 3);
});

test('with a goal on the spliced stat, the step before the splice waits for a good parent roll', () => {
  const p = planBuild({ cls: 'rifle', positives: [], spliced: 'corrosive', negative: null, shape: '++-', goals: { corrosive: { op: 'gte', value: 100 } } });
  const route = planRoute(p.steps, p.parents, null, { stage: 'pre', total: p.expectedKuva });
  const at = route.findIndex(r => r.kind === 'splice');
  assert.ok(at > 0);
  assert.equal(route[at - 1].roll, true);
  assert.deepEqual(route.filter(r => r.roll).length, 1);
  assert.equal(route[at].roll, false);
  // Without a goal no step waits for a roll.
  const plain = planBuild({ cls: 'rifle', positives: [], spliced: 'corrosive', negative: null, shape: '++-' });
  assert.ok(planRoute(plain.steps, plain.parents, null, { stage: 'pre', total: plain.expectedKuva }).every(r => !r.roll));
});
