// @ts-check
// Which of the planner's target boxes a riven shape shows, and the target as that shape sees it.
// A box the shape doesn't have keeps its value in the form but is ignored by the plan (and the link).

import { SHAPES } from './data/stats.js';

/** @typedef {import('./data/stats.js').Shape} Shape */
/** @typedef {{want: string[], alts: string[][], mins: string[], ops: any[], negative: string, negAlts: string[], negOp: any, negMin: string, spliced: string}} Target */

/**
 * The boxes a shape shows: how many positives, and whether a negative. 'any' shows all four. A spliced
 * stat takes one of the shape's positives, so its last positive box goes (+++ with a splice: two).
 * @param {Shape | 'any' | ''} shape  '' (none chosen yet) shows none
 * @param {boolean} [spliced]
 * @returns {{positives: number, negative: boolean}}
 */
export function shownBoxes(shape, spliced = false) {
  if (shape === '') return { positives: 0, negative: false };
  const less = spliced ? 1 : 0;
  if (shape === 'any') return { positives: 3 - less, negative: true };
  return { positives: Math.max(0, SHAPES[shape].positives - less), negative: SHAPES[shape].negatives > 0 };
}

/**
 * The target with the boxes the shape doesn't show emptied (a copy; the input is not changed).
 * @template {Pick<Target, 'want' | 'alts' | 'mins' | 'ops' | 'negative' | 'negAlts' | 'negOp' | 'negMin'>} T
 * @param {T} s @param {Shape | 'any' | ''} shape @param {boolean} [spliced] the box a spliced stat takes is emptied too
 * @returns {T}
 */
export function maskTarget(s, shape, spliced = false) {
  const { positives, negative } = shownBoxes(shape, spliced);
  const keep = (/** @type {any} */ _x, /** @type {number} */ i) => i < positives;
  return {
    ...s,
    want: s.want.map((x, i) => (keep(x, i) ? x : '')),
    alts: s.alts.map((x, i) => (keep(x, i) ? x : [])),
    mins: s.mins.map((x, i) => (keep(x, i) ? x : '')),
    ops: s.ops.map((x, i) => (keep(x, i) ? x : 'gte')),
    ...(negative ? {} : { negative: '', negAlts: [], negOp: 'gte', negMin: '' }),
  };
}

/**
 * Whether a shape can hold the target as it sees it: its shown positives plus the spliced stat fit.
 * Its curse box is empty when it has none, so a curse never rules it out.
 * @param {Shape} shape @param {Pick<Target, 'want' | 'alts' | 'mins' | 'ops' | 'negative' | 'negAlts' | 'negOp' | 'negMin' | 'spliced'>} s
 */
export function shapeFits(shape, s) {
  const m = maskTarget(s, shape);
  return m.want.filter(Boolean).length + (s.spliced ? 1 : 0) <= SHAPES[shape].positives
    && (!m.negative || SHAPES[shape].negatives > 0);
}
