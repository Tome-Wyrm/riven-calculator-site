import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose, initialOpen, readChoices, scrollTarget } from '../src/ui/sections.js';

const none = { sections: {}, overrides: {} };

test('nothing saved and no data: everything closed', () => {
  assert.deepEqual(initialOpen({}, none), { open: [], save: null });
});

test('data opens a section only when it has no saved choice', () => {
  const decoded = { sections: { r: { rank: '5' }, g: { rank: '2' } }, overrides: { p: { weapon: 'Lex', cls: 'pistol' } } };
  assert.deepEqual(initialOpen({}, decoded).open, ['ranges', 'calculator', 'planner']);
  assert.deepEqual(initialOpen({ ranges: 'closed', planner: 'closed' }, decoded).open, ['calculator']);
});

test('a saved open wins without data, in page order', () => {
  assert.deepEqual(initialOpen({ grader: 'open', advisor: 'open' }, none).open, ['advisor', 'grader']);
});

test('a link with a destination opens only that section and saves it, forgetting the rest', () => {
  const r = initialOpen({ grader: 'open', planner: 'closed' }, { target: 'a', sections: { r: { rank: '5' } }, overrides: {} });
  assert.deepEqual(r.open, ['advisor']);
  assert.deepEqual(r.save, { ranges: 'closed', calculator: 'closed', advisor: 'open', planner: 'closed', grader: 'closed' });
});

test('storage: missing, unreadable or odd values mean no choice; unknown ids and values are dropped', () => {
  assert.deepEqual(readChoices(null), {});
  assert.deepEqual(readChoices('not json'), {});
  assert.deepEqual(readChoices('["planner"]'), {});
  assert.deepEqual(readChoices('{"planner":"open","ranges":"closed","grader":"maybe","nope":"open"}'), { planner: 'open', ranges: 'closed' });
});

test('a choice changes only that section', () => {
  assert.deepEqual(choose({ grader: 'open' }, 'planner', true), { grader: 'open', planner: 'open' });
  assert.deepEqual(choose({ grader: 'open', planner: 'open' }, 'planner', false), { grader: 'open', planner: 'closed' });
});

test('a v1 link with several sections opens each one it has data for, closes the rest, saves that', () => {
  const r = initialOpen({ planner: 'open', calculator: 'closed' }, { targets: ['g', 'v'], sections: {}, overrides: {} });
  assert.deepEqual(r.open, ['calculator', 'grader']);                 // page order: the first one is scrolled to
  assert.deepEqual(r.save, { ranges: 'closed', calculator: 'open', advisor: 'closed', planner: 'closed', grader: 'open' });
});

test('scrollTarget puts a section just under the bar and never scrolls above the page', () => {
  assert.equal(scrollTarget(1000, 100), 892);
  assert.equal(scrollTarget(1000, 100, 0), 900);
  assert.equal(scrollTarget(50, 100), 0);
  assert.equal(scrollTarget(1000.6, 100.2), 892);
});
