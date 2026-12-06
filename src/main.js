// @ts-check
// Entry point: wires the UI modules to the page.

import { WEAPONS_UPDATED } from './data/weapons.js';
import { mountRanges } from './ui/ranges.js';
import { mountCalculator } from './ui/calculator.js';
import { graderSnapshot, mountGrader } from './ui/grader.js';
import { mountImporter } from './ui/importer.js';
import { mountOcr } from './ui/ocr.js';
import { mountInputs } from './ui/inputs.js';
import { mountPlanner } from './ui/planner.js';
import { mountPicks } from './ui/picks.js';
import { initHash, watchHash } from './ui/hash.js';
import { setupSections } from './ui/sections.js';
import { setupHelp } from './ui/dom.js';
import { setupNav } from './ui/nav.js';
import { setupTableScroll } from './ui/table-scroll.js';
import { mountSharedWeapon } from './ui/shared-weapon.js';

const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

// This module is running, so the "needs JavaScript modules" line is not true.
byId('no-js').hidden = true;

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
mountOcr(byId('ocr-body'), byId('ocr-status'));
mountInputs(byId('grader-input'), graderSnapshot().rows.length > 0);
byId('weapons-updated').textContent = WEAPONS_UPDATED;

// `linked.target` (for the open rule, see src/ui/sections.js) is the link's `s` (or a v1 single-prefix link's section). The bar was already rewritten
// without `s` above: it only says where to open, so a reload or a copy of the bar doesn't repeat it.
setupSections(linked);
setupHelp();
setupNav();
setupTableScroll();
watchHash();
