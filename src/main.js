// @ts-check
// Entry point: wires the UI modules to the page.

import { WEAPONS_UPDATED } from './data/weapons.js';
import { mountRanges } from './ui/ranges.js';
import { mountCalculator } from './ui/calculator.js';
import { mountGrader } from './ui/grader.js';
import { mountImporter } from './ui/importer.js';
import { mountOcr } from './ui/ocr.js';
import { mountPlanner } from './ui/planner.js';
import { mountPicks } from './ui/picks.js';
import { initHash } from './ui/hash.js';
import { mountSharedWeapon } from './ui/shared-weapon.js';

const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

// Read the address once, before mounting: the sections start from what it held, and the bar is
// rewritten in the v2 form (src/ui/hash.js is the only writer from here on).
const linked = initHash();

mountSharedWeapon(byId('shared-weapon'));
mountRanges(byId('ranges-body'));
mountCalculator(byId('calculator-body'));
mountPicks(byId('advisor-body'));
mountPlanner(byId('planner-body'));
mountGrader(byId('grader-body'));
mountImporter(byId('import-body'));
mountOcr(byId('ocr-body'));
byId('weapons-updated').textContent = WEAPONS_UPDATED;

// Collapsible sections: remember which are closed (a per-viewer convenience, so failures are fine).
// A shared link to one section opens that section and scrolls to it.
// Recommended rolls isn't here: it's gated (src/ui/gate.js) and starts closed on every load.
const SECTIONS = { r: 'ranges', g: 'calculator', p: 'planner', v: 'grader' };
const CLOSED_KEY = 'closedSections';
/** @type {string[]} */
let closed = [];
try { closed = JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]'); } catch { /* storage unavailable */ }

const target = linked.target ? SECTIONS[/** @type {keyof typeof SECTIONS} */ (linked.target)] : undefined;

for (const id of Object.values(SECTIONS)) {
  const details = /** @type {HTMLDetailsElement} */ (byId(id));
  details.open = id === target || !closed.includes(id);
  details.addEventListener('toggle', () => {
    closed = Object.values(SECTIONS).filter(s => !(/** @type {HTMLDetailsElement} */ (byId(s))).open);
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify(closed)); } catch { /* storage unavailable */ }
  });
}
if (target) byId(target).scrollIntoView();
gateSection(/** @type {HTMLDetailsElement} */ (byId('advisor')));
