// @ts-check
// When a section is still empty: its blank-state text, and the pure checks that decide it. A section is
// blank while the viewer has entered nothing, so a blank state (and its "Load example" button) never
// covers or overwrites input.

/** The lead sentence of each blank state, by section prefix. */
export const LEAD = {
  g: 'Choose a stat and a target value to see which shapes can reach it, how likely each is, and the grade it would get.',
  v: 'Drop or paste a screenshot above, or add the stats by hand. Each one gets its roll on the ±10% scale and a letter grade.',
  p: "Choose the riven you want. The planner finds the cheapest order of cycles, locks and splices, and the Kuva it's likely to cost.",
  rSplice: 'Enter the value the game shows (a curse with its minus sign, e.g. -58.5) to see what it splices into.',
  a: 'Pick a weapon to see the rolls the community and Brozime recommend for its riven.',
};

/** Goal calculator: no target, and the stat not picked by hand. @param {{target: number | null, statTouched: boolean}} s */
export const isBlankCalc = s => s.target === null && !s.statTouched;

/** Grader: no row has a value or a lock (a row's stat alone is not input). @param {{value: string, locked?: boolean}[]} rows */
export const isBlankGrader = rows => rows.every(r => r.value.trim() === '' && !r.locked);

/**
 * Planner: nothing wanted and no riven entered.
 * @param {{want: string[], spliced: string, negative: string, from: string}} s
 */
export const isBlankPlanner = s => s.from === 'fresh' && !s.spliced && !s.negative && s.want.every(id => !id);

/** Ranges, Splice lookup: no value typed. @param {string} spValue */
export const isBlankSplice = spValue => spValue.trim() === '';

/** Recommended rolls: no weapon picked. @param {string} weapon */
export const isBlankPicks = weapon => weapon === '';
