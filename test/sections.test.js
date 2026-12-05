import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_VISIT_CLOSED, readClosed, startsOpen, toggled } from '../src/ui/sections.js';

test('first visit: Recommended rolls starts closed, the rest open', () => {
  const closed = readClosed(null);
  assert.deepEqual(closed, ['advisor']);
  assert.equal(startsOpen('advisor', closed, undefined), false);
  for (const id of ['ranges', 'calculator', 'planner', 'grader']) assert.equal(startsOpen(id, closed, undefined), true);
});

test("the viewer's own list wins over the first-visit default, even an empty one", () => {
  assert.deepEqual(readClosed('[]'), []);
  assert.deepEqual(readClosed('["planner"]'), ['planner']);
  assert.deepEqual(readClosed('not json'), [...FIRST_VISIT_CLOSED]);
  assert.deepEqual(readClosed('{"a":1}'), [...FIRST_VISIT_CLOSED]);
});

test('a linked section starts open even when remembered closed', () => {
  assert.equal(startsOpen('advisor', ['advisor'], 'advisor'), true);
  assert.equal(startsOpen('planner', ['planner'], 'advisor'), false);
});

test('a viewer toggle changes only that section; page-forced opens stay remembered as closed', () => {
  assert.deepEqual(toggled(['advisor'], 'planner', false), ['advisor', 'planner']);
  assert.deepEqual(toggled(['advisor', 'planner'], 'planner', true), ['advisor']);
  assert.deepEqual(toggled(['advisor'], 'advisor', false), ['advisor']);
});
