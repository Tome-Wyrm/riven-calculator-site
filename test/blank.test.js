import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEAD, isBlankCalc, isBlankGrader, isBlankPicks, isBlankPlanner, isBlankSplice } from '../src/blank.js';

test('calculator: blank until a target or a hand-picked stat', () => {
  assert.equal(isBlankCalc({ target: null, statTouched: false }), true);
  assert.equal(isBlankCalc({ target: 0, statTouched: false }), false);
  assert.equal(isBlankCalc({ target: null, statTouched: true }), false);
});

test('grader: blank unless a row has a value or a lock', () => {
  assert.equal(isBlankGrader([]), true);
  assert.equal(isBlankGrader([{ value: '' }, { value: '  ', locked: false }]), true);
  assert.equal(isBlankGrader([{ value: '' }, { value: '+5' }]), false);
  assert.equal(isBlankGrader([{ value: '', locked: true }]), false);
});

test('planner: blank until something is wanted or a riven is entered', () => {
  const blank = { want: ['', '', ''], spliced: '', negative: '', from: 'fresh' };
  assert.equal(isBlankPlanner(blank), true);
  assert.equal(isBlankPlanner({ ...blank, want: ['', 'cold', ''] }), false);
  assert.equal(isBlankPlanner({ ...blank, spliced: 'viral' }), false);
  assert.equal(isBlankPlanner({ ...blank, negative: 'recoil' }), false);
  assert.equal(isBlankPlanner({ ...blank, from: 'mine' }), false);
});

test('splice lookup and picks', () => {
  assert.equal(isBlankSplice(''), true);
  assert.equal(isBlankSplice('  '), true);
  assert.equal(isBlankSplice('-58.5'), false);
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
