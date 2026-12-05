import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialOpen, readOpen, toggled } from '../src/ui/sections.js';

test('a plain load with nothing saved and no data opens nothing', () => {
  assert.deepEqual(initialOpen([], { sections: {}, overrides: {} }), { open: [], save: false });
});

test('a plain load opens what was saved, and what the link has data for, in page order', () => {
  const r = initialOpen(['grader'], { sections: { r: { rank: '5' } }, overrides: { p: { weapon: 'Lex', cls: 'pistol' } } });
  assert.deepEqual(r, { open: ['ranges', 'planner', 'grader'], save: false });
});

test('a link with a destination opens only that section and saves it', () => {
  const r = initialOpen(['grader', 'planner'], { target: 'a', sections: { r: { rank: '5' } }, overrides: {} });
  assert.deepEqual(r, { open: ['advisor'], save: true });
});

test('storage: missing or unreadable means none; unknown ids are dropped', () => {
  assert.deepEqual(readOpen(null), []);
  assert.deepEqual(readOpen('not json'), []);
  assert.deepEqual(readOpen('{"a":1}'), []);
  assert.deepEqual(readOpen('["planner","nope"]'), ['planner']);
});

test('a toggle changes only that section', () => {
  assert.deepEqual(toggled(['grader'], 'planner', true), ['grader', 'planner']);
  assert.deepEqual(toggled(['grader', 'planner'], 'planner', false), ['grader']);
  assert.deepEqual(toggled(['grader'], 'grader', true), ['grader']);
});
