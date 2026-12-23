// @ts-check
// Splice inheritance: pure functions, no DOM.
//
// A spliced stat keeps the better of its two parents' rolls (a curse counts by its size: a bigger
// curse is a higher roll), and lands at that roll in the spliced stat's own positive range, on the
// same shape. The grader, the range viewer's splice lookup, the goal calculator's splice tables and
// the build planner each show a different side of that; the shared math lives here. Each page keeps
// its own wording and its own choices (which rank, whether a partner is known, whether a curse is
// shown), so this does not make them behave alike.

import { MAX_RANK, SPLICED } from './data/stats.js';
import { displayValue, format, gradeRoll, range, solveU } from './engine.js';

/** @typedef {import('./data/stats.js').Stat} Stat */
/** @typedef {import('./data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('./data/stats.js').Shape} Shape */
/** @typedef {import('./engine.js').Sign} Sign */

/**
 * The spliced stats `parentId` can be a parent of, on this class.
 * @param {string} parentId @param {WeaponClass} cls
 */
export const splicesOf = (parentId, cls) =>
  SPLICED.filter(s => s.b[cls] !== undefined && (s.from ?? []).some(p => p.includes(parentId)));

/**
 * The other parent in each of `s`'s recipes that includes `parentId`.
 * @param {Stat} s @param {string} parentId @returns {string[]}
 */
export const partnersOf = (s, parentId) =>
  (s.from ?? []).filter(p => p.includes(parentId)).map(p => /** @type {string} */ (p.find(id => id !== parentId)));

/**
 * The parent roll the spliced stat keeps: the higher (by lo + hi) of `own` and each of `others`;
 * on a tie the earlier one stays. Returns one of the objects passed in, so a caller can hang its
 * own fields (which stat it came from) on them.
 * @template {{lo: number, hi: number}} T
 * @param {T} own @param {T[]} others
 */
export function betterRoll(own, others) {
  let best = own;
  for (const o of others) if (o.lo + o.hi > best.lo + best.hi) best = o;
  return best;
}

/**
 * A value interval as text: one number when the interval is inside the game's rounding (0.1, or
 * 0.01 for faction multipliers), else "x to y".
 * @param {Stat} stat @param {number} lo @param {number} hi
 */
export const intervalText = (stat, lo, hi) =>
  (Math.abs(hi - lo) < (stat.unit === 'mult' ? 0.01 : 0.1) ? format(stat, (lo + hi) / 2) : `${format(stat, lo)} to ${format(stat, hi)}`);

/**
 * What a spliced stat shows when it keeps a parent roll in [roll.lo, roll.hi].
 * @param {Stat} s the spliced stat @param {WeaponClass} cls @param {Shape} shape
 * @param {{lo: number, hi: number}} roll @param {number} [rank]
 */
export function splicedValue(s, cls, shape, roll, rank = MAX_RANK) {
  const lo = displayValue(s, cls, shape, '+', roll.lo, rank);
  const hi = displayValue(s, cls, shape, '+', roll.hi, rank);
  return { lo, hi, text: intervalText(s, lo, hi) };
}

/**
 * A parent's own number at roll u, as the game shows it: "+9.7%".
 * @param {Stat} p @param {WeaponClass} cls @param {Shape} shape @param {Sign} sign
 * @param {number} u @param {number} [rank]
 */
export const parentText = (p, cls, shape, sign, u, rank = MAX_RANK) => format(p, displayValue(p, cls, shape, sign, u, rank));

/**
 * What the spliced stat can come out as when it keeps parent `p`'s roll and only the number `p`
 * shows at u is known. The game rounds to one decimal, so on a stat with small numbers (Range:
 * -1.2m) that number covers a wide span of rolls. Null when it covers 5% of the rolls or less.
 * Short, for a table cell: "119.9–130.3%" (every spliced stat shows positive, so no signs).
 * @param {Stat} s the spliced stat @param {Stat} p @param {WeaponClass} cls @param {Shape} shape
 * @param {Sign} sign the parent's @param {number} u @param {number} [rank]
 */
export function roundedSpread(s, p, cls, shape, sign, u, rank = MAX_RANK) {
  const shown = Number(displayValue(p, cls, shape, sign, u, rank).toFixed(p.unit === 'mult' ? 2 : 1));
  const g = gradeRoll(p, cls, shape, sign, shown, rank);
  if (g.hi - g.lo <= 0.05) return null;
  const v = splicedValue(s, cls, shape, g, rank);
  return `${v.lo.toFixed(1)}–${format(s, v.hi).slice(1)}`;
}

/**
 * A parent's numbers for a roll window: one text when both ends show the same, else "x to y".
 * @param {Stat} p @param {WeaponClass} cls @param {Shape} shape @param {number} lo @param {number} hi @param {number} [rank]
 */
export function parentWindowText(p, cls, shape, lo, hi, rank = MAX_RANK) {
  const [x, y] = [lo, hi].map(u => parentText(p, cls, shape, '+', u, rank));
  return x === y ? x : `${x} to ${y}`;
}

/**
 * The roll (unclamped) a parent shows at a typed magnitude ("30" for -30%): the number is taken on
 * the side of zero that the sign's range lies on.
 * @param {Stat} stat @param {WeaponClass} cls @param {Shape} shape @param {Sign} sign @param {number} magnitude
 */
export function parentRoll(stat, cls, shape, sign, magnitude) {
  const r = range(stat, cls, shape, sign);
  return solveU(stat, cls, shape, sign, Math.sign(r.at1) * magnitude);
}

/**
 * Splits parents into those whose roll is inside a window and those above it. A parent with no
 * known roll (u null) counts as inside.
 * @param {[string, number | null][]} parents @param {{lo: number, hi: number}} win
 * @returns {{good: string[], high: string[]}}
 */
export function classifyParents(parents, win) {
  return {
    good: parents.filter(([, u]) => u === null || (u >= win.lo && u <= win.hi)).map(([id]) => id),
    high: parents.filter(([, u]) => u !== null && u > win.hi).map(([id]) => id),
  };
}
