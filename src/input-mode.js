// @ts-check
// The grader's input choice (Screenshot, Manual, Inventory) and what each choice shows. Pure: the DOM side is
// src/ui/inputs.js. Choosing never clears anything; it only decides which parts of the section are visible.

/** @typedef {'screenshot' | 'manual' | 'inventory'} InputMode */
/** @typedef {{mode: InputMode, results: boolean}} InputState */

export const INPUT_MODES = /** @type {const} */ (['screenshot', 'manual', 'inventory']);

export const INPUT_LABEL = { screenshot: 'Screenshot', manual: 'Manual', inventory: 'Inventory' };

/** Screenshot first. `results`: a screenshot was just read, so the grader leads and the choice is folded away. @type {InputState} */
export const INITIAL = { mode: 'screenshot', results: false };

/** The viewer chose an input. @param {InputMode} mode @returns {InputState} */
export const pick = mode => ({ mode, results: false });

/** A screenshot is being read (chosen, pasted or dropped anywhere): its input is shown, zone open. @returns {InputState} */
export const readStarted = () => ({ mode: 'screenshot', results: false });

/** A screenshot was read and loaded into the grader: the grader leads, the drop zone collapses. @returns {InputState} */
export const readDone = () => ({ mode: 'screenshot', results: true });

/** Something (an imported riven) was opened in the grader: show the grader's rows. @returns {InputState} */
export const openedInGrader = () => ({ mode: 'manual', results: false });

/** "Try another input method": the choice is back, the current input stays. @param {InputState} s @returns {InputState} */
export const reopen = s => ({ mode: s.mode, results: false });

/**
 * Which parts of the section are visible. The status line of a read stays with the screenshot input (and
 * follows the grader while its results lead), so a read survives choosing another input and coming back.
 * @param {InputState} s
 */
export function visibleParts(s) {
  const shot = s.mode === 'screenshot';
  return {
    selector: !s.results,
    resultsBar: s.results,
    blank: !s.results && s.mode !== 'inventory',
    zone: shot && !s.results,
    grader: s.results || s.mode === 'manual',
    status: shot,
    importer: !s.results && s.mode === 'inventory',
  };
}
