import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEAD, isBlankCalc, isBlankGrader, isBlankPicks, isBlankPlanner, isBlankSplice } from '../src/blank.js';

test('calculator: blank until a target or a hand-picked stat', () => {
  const d = { target: null, statTouched: false, op: 'gte', rank: 8, shape: '++' };
  assert.equal(isBlankCalc(d), true);
  assert.equal(isBlankCalc({ ...d, target: 0 }), false);
  assert.equal(isBlankCalc({ ...d, statTouched: true }), false);
  for (const change of [{ op: 'lte' }, { rank: 7 }, { shape: '++-' }]) assert.equal(isBlankCalc({ ...d, ...change }), false);
});

test('grader: blank only with no rows at all', () => {
  assert.equal(isBlankGrader([]), true);
  assert.equal(isBlankGrader([{ statId: 'damage', value: '' }]), false);
  assert.equal(isBlankGrader([{ value: '+5' }]), false);
  assert.equal(isBlankGrader([{ value: '', locked: true }]), false);
});

test('planner: blank until something is wanted or a riven is entered', () => {
  const blank = { want: ['', '', ''], spliced: '', negative: '', from: 'fresh', shape: 'any' };
  assert.equal(isBlankPlanner(blank), true);
  assert.equal(isBlankPlanner({ ...blank, want: ['', 'cold', ''] }), false);
  assert.equal(isBlankPlanner({ ...blank, spliced: 'viral' }), false);
  assert.equal(isBlankPlanner({ ...blank, negative: 'recoil' }), false);
  assert.equal(isBlankPlanner({ ...blank, from: 'mine' }), false);
  assert.equal(isBlankPlanner({ ...blank, shape: '++-' }), false);
});

test('splice lookup and picks', () => {
  const d = { spValue: '', shape: '++-', rank: 8, spStatTouched: false };
  assert.equal(isBlankSplice(d), true);
  assert.equal(isBlankSplice({ ...d, spValue: '  ' }), true);
  for (const change of [{ spValue: '-58.5' }, { shape: '++' }, { rank: 5 }, { spStatTouched: true }]) assert.equal(isBlankSplice({ ...d, ...change }), false);
  assert.equal(isBlankPicks(''), true);
  assert.equal(isBlankPicks('Felarx'), false);
});

test('the leads are the plain drafts from the design doc', () => {
  assert.match(LEAD.g, /^Choose a stat and a target value/);
  assert.match(LEAD.v, /^Drop or paste a screenshot above/);
  assert.match(LEAD.p, /^Choose the riven you want/);
  assert.match(LEAD.rSplice, /^Enter the value the game shows/);
  assert.match(LEAD.a, /^Pick a weapon/);
});
