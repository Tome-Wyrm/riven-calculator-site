import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeSection, atBottom, navTooTall, overflowCue } from '../src/ui/nav.js';

test('activeSection: the last section whose top has reached the bar', () => {
  assert.equal(activeSection([300, 900, 1500], 100, false), -1);      // above the first section
  assert.equal(activeSection([90, 900, 1500], 100, false), 0);
  assert.equal(activeSection([-800, 60, 700], 100, false), 1);
  assert.equal(activeSection([-800, 80, 110], 100, false), 1);        // the last needs its heading at the bar (no slack)
  assert.equal(activeSection([-800, -200, 100], 100, false), 2);
  assert.equal(activeSection([-800, -200, 300], 100, false), 1);
});

test('activeSection: at the end of the page the last section is active, however short', () => {
  assert.equal(activeSection([-800, -200, 300], 100, true), 2);
  assert.equal(activeSection([], 100, true), -1);
});

test('overflowCue: arrows show only for links hidden past an edge', () => {
  assert.deepEqual(overflowCue(0, 400, 400), { left: false, right: false });     // all fits
  assert.deepEqual(overflowCue(0, 300, 500), { left: false, right: true });
  assert.deepEqual(overflowCue(100, 300, 500), { left: true, right: true });
  assert.deepEqual(overflowCue(200, 300, 500), { left: true, right: false });
  assert.deepEqual(overflowCue(0.4, 300, 300.6), { left: false, right: false });  // sub-pixel noise
});

test('atBottom: only a page that can scroll, and has scrolled, is at its bottom', () => {
  assert.equal(atBottom(0, 800, 800), false);      // nothing to scroll (all sections closed)
  assert.equal(atBottom(0, 800, 1600), false);     // at the top
  assert.equal(atBottom(800, 800, 1600), true);
  assert.equal(atBottom(799, 800, 1600), true);    // within the slack
  assert.equal(atBottom(500, 800, 1600), false);
});

test('activeSection: nothing at the top of the page; the last link needs its heading at the bar or an open last section at the end', () => {
  assert.equal(activeSection([-300, -200, -100], 100, false, false), -1);       // fresh load, zoomed: all sit under the bar
  assert.equal(activeSection([-300, -200, 50], 100, false, true), 2);            // last heading reached the bar
  assert.equal(activeSection([-300, -200, 110], 100, false, true), 1);           // last heading still below it (no slack for the last)
  assert.equal(activeSection([-300, -200, 300], 100, true, true, false), 1);     // at the end, but the last section is closed
  assert.equal(activeSection([-300, -200, 300], 100, true, true, true), 2);      // at the end with it open
});

test('navTooTall: a bar over 40% of the window stops being pinned', () => {
  assert.equal(navTooTall(100, 900), false);
  assert.equal(navTooTall(100, 240), true);   // zoomed in
  assert.equal(navTooTall(360, 900), false);
  assert.equal(navTooTall(361, 900), true);
});
