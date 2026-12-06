// @ts-check
// The Riven grader's input choice: Screenshot, Manual or Inventory. Choosing only shows and hides parts of the
// section (src/input-mode.js says which); each part keeps its own state, so nothing is lost by switching away
// and back. After a screenshot is read the choice folds into one line with "Try another input method".

import { INITIAL, INPUT_LABEL, INPUT_MODES, openedInGrader, pick, readDone, readStarted, reopen, visibleParts } from '../input-mode.js';
import { el, rerender, segmented } from './dom.js';
import { refreshTables } from './table-scroll.js';

let state = INITIAL;
/** @type {HTMLElement} */
let box;

/** The parts of the section, by element id: which of them each input shows. */
const PARTS = /** @type {const} */ ([
  ['grader-blank', 'blank'], ['ocr-body', 'zone'], ['grader-body', 'grader'], ['ocr-status', 'status'], ['import-body', 'importer'],
]);

/** @param {boolean} [focusChoice]  put focus on the chosen input (the button that had it is gone) */
function apply(focusChoice = false) {
  const v = visibleParts(state);
  for (const [id, part] of PARTS) {
    const e = document.getElementById(id);
    if (e) e.hidden = !v[part];
  }
  rerender(box, () => [v.resultsBar ? resultsBar() : selector()]);
  box.hidden = false;
  if (focusChoice) /** @type {HTMLElement | null} */ (box.querySelector('[aria-checked="true"]'))?.focus();
  setTimeout(refreshTables, 0);   // tables that were hidden need their scroll cues measured
}

function selector() {
  return el('div', { class: 'input-choice-row' }, [
    el('span', { class: 'input-label' }, ['Enter a riven by']),
    segmented('Input method', [...INPUT_MODES], state.mode, m => { state = pick(/** @type {import('../input-mode.js').InputMode} */ (m)); apply(); },
      m => INPUT_LABEL[/** @type {import('../input-mode.js').InputMode} */ (m)], undefined, undefined, { roving: true, className: 'input-mode' }),
  ]);
}

function resultsBar() {
  const again = el('button', { type: 'button', class: 'copy-link', 'data-key': 'try-another' }, ['Try another input method']);
  again.addEventListener('click', () => { state = reopen(state); apply(true); });
  return el('div', { class: 'input-choice-row results-bar' }, [
    el('span', {}, ['Read from your screenshot. Check each value below and fix any that is wrong.']), again]);
}

/** What the input parts tell this module. */
export const inputs = {
  /** A screenshot is being read: show its input, from whichever choice was showing. */
  readStarted() { state = readStarted(); apply(); },
  /** The screenshot's stats are in the grader: lead with them and fold the zone away. */
  readDone() { state = readDone(); apply(); },
  /** A riven from the inventory (or the example) was opened in the grader: show the rows. */
  openedInGrader() { state = openedInGrader(); apply(); },
};

/**
 * @param {HTMLElement} container
 * @param {boolean} [hasRows]  the grader already holds a riven (from a link): start on its rows, not the empty screenshot input
 */
export function mountInputs(container, hasRows = false) {
  box = container;
  if (hasRows) state = openedInGrader();
  apply();
}
