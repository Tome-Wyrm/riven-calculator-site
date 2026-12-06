// @ts-check
// When a section is still empty: its blank-state text, and the pure checks that decide it. A section is
// blank while the viewer has entered nothing, so a blank state (and its "Load example" button) never
// covers or overwrites input.

/** The lead sentence of each blank state, by section prefix. */
export const LEAD = {
  g: 'Choose a weapon and a stat, enter the value you want, and see which shapes can reach it, how likely each is, and the grade it would get. The example is Tenet Agendus with 100% Parry Angle.',
  v: 'Drop or paste a screenshot above, or add the stats by hand. Each one gets its roll on the ±10% scale and a letter grade.',
  p: "Choose the riven you want. The planner finds the cheapest order of cycles, locks and splices, and the Kuva it's likely to cost.",
  rSplice: 'Enter the value the game shows (a curse with its minus sign, e.g. -58.5) to see what it splices into.',
  pShape: "Choose a shape to start, then the riven you want. The planner finds the cheapest order of cycles, locks and splices, and the Kuva it's likely to cost.",
  a: 'Pick a weapon to see the rolls the community and Brozime recommend for its riven.',
};

/**
 * Goal calculator: no target and no hand-picked stat. The comparison, rank and roll shape are preferences,
 * not input: Load example keeps them.
 * @param {{target: number | null, statTouched: boolean}} s
 */
export const isBlankCalc = s => s.target === null && !s.statTouched;

/** Grader: no rows at all (a row with only a stat is already input). @param {unknown[]} rows */
export const isBlankGrader = rows => rows.length === 0;

/**
 * Planner: nothing wanted and no riven entered (the shape is a preference, not input).
 * @param {{want: string[], spliced: string, negative: string, from: string}} s
 */
export const isBlankPlanner = s => s.from === 'fresh' && !s.spliced && !s.negative && s.want.every(id => !id);

/**
 * Ranges, Splice lookup: no value typed and no hand-picked stat (shape and rank are preferences).
 * @param {{spValue: string, spStatTouched: boolean}} s
 */
export const isBlankSplice = s => s.spValue.trim() === '' && !s.spStatTouched;

/** Recommended rolls: no weapon picked. @param {string} weapon */
export const isBlankPicks = weapon => weapon === '';
