import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL, INPUT_MODES, openedInGrader, pick, readDone, readStarted, reopen, visibleParts } from '../src/input-mode.js';

test('Screenshot is the default and shows the drop zone, not the grader', () => {
  assert.equal(INITIAL.mode, 'screenshot');
  const v = visibleParts(INITIAL);
  assert.deepEqual([v.selector, v.zone, v.grader, v.importer, v.blank], [true, true, false, false, true]);
});

test('each choice shows only its own input', () => {
  const manual = visibleParts(pick('manual'));
  assert.deepEqual([manual.zone, manual.grader, manual.importer, manual.status, manual.blank], [false, true, false, false, true]);
  const inv = visibleParts(pick('inventory'));
  assert.deepEqual([inv.zone, inv.grader, inv.importer, inv.blank], [false, false, true, false]);
  assert.deepEqual(INPUT_MODES.map(m => visibleParts(pick(m)).selector), [true, true, true]);
});

test('a read screenshot puts the grader first, collapses the zone and folds the choice away', () => {
  const v = visibleParts(readDone());
  assert.deepEqual([v.grader, v.zone, v.selector, v.resultsBar, v.status, v.importer], [true, false, false, true, true, false]);
});

test('"Try another input method" brings the choice back and keeps the input', () => {
  const s = reopen(readDone());
  assert.equal(s.mode, 'screenshot');
  const v = visibleParts(s);
  assert.deepEqual([v.selector, v.resultsBar, v.zone, v.grader], [true, false, true, false]);
});

test('a screenshot read starting (paste or drop anywhere) opens the zone from any choice', () => {
  for (const m of INPUT_MODES) assert.deepEqual(readStarted(pick(m)), { mode: 'screenshot', results: false });
});

test('opening an imported riven shows the grader rows', () => {
  const v = visibleParts(openedInGrader());
  assert.deepEqual([v.grader, v.importer, v.selector], [true, false, true]);
});
