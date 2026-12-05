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

/**
 * Goal calculator: no target, and nothing changed from the defaults (stat, comparison, rank, roll shape).
 * @param {{target: number | null, statTouched: boolean, op: string, rank: number, shape: string}} s
 */
export const isBlankCalc = s => s.target === null && !s.statTouched && s.op === 'gte' && s.rank === 8 && s.shape === '++';

/** Grader: no rows at all (a row with only a stat is already input). @param {unknown[]} rows */
export const isBlankGrader = rows => rows.length === 0;

/**
 * Planner: nothing wanted, no riven entered and no shape chosen.
 * @param {{want: string[], spliced: string, negative: string, from: string, shape: string}} s
 */
export const isBlankPlanner = s => s.from === 'fresh' && s.shape === 'any' && !s.spliced && !s.negative && s.want.every(id => !id);

/**
 * Ranges, Splice lookup: no value typed, and the shape, rank and stat left as they were.
 * @param {{spValue: string, shape: string, rank: number, spStatTouched: boolean}} s
 */
export const isBlankSplice = s => s.spValue.trim() === '' && s.shape === '++-' && s.rank === 8 && !s.spStatTouched;

/** Recommended rolls: no weapon picked. @param {string} weapon */
export const isBlankPicks = weapon => weapon === '';
