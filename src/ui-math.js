// @ts-check
// Math the pages (src/ui/*.js) used to carry inside their render code, pulled out as pure functions
// (no DOM, no module state) so that it can be tested and so a redesign of the pages can't change
// it by accident. Each function is the page's own code with its `state.x` reads turned into
// arguments; the pages keep their wording and call these.

import { STAT_BY_ID } from './data/stats.js';
import { canRoll, displayValue, format, gradeRoll, inferSign, fittingShapes, letterGrade, rollScore, shapeFor } from './engine.js';

/** @typedef {import('./data/stats.js').Stat} Stat */
/** @typedef {import('./data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('./data/stats.js').Shape} Shape */
/** @typedef {import('./engine.js').Sign} Sign */
/** @typedef {import('./engine.js').ShapeResult} ShapeResult */
/** @typedef {import('./engine.js').Goal} Goal */

// ---- Goal calculator (ui/calculator.js) ----

/**
 * The roll (u) a value is on the conversion shape, or null when no roll shows it.
 * @param {Stat} stat @param {number} v @param {{cls: WeaponClass, shape: Shape, rank: number}} at
 */
export function rollOfValue(stat, v, { cls, shape, rank }) {
  const sign = inferSign(stat, cls, v);
  if (!canRoll(stat, cls, shape, sign)) return null;
  const g = gradeRoll(stat, cls, shape, sign, v, rank);
  return g.possible ? g.mid : null;
}

/**
 * The value a roll on the ±10% scale shows on the conversion shape (as a buff, or as a curse if
 * the current target reads as one), rounded the way the game shows it.
 * @param {Stat} stat @param {number} score @param {{cls: WeaponClass, shape: Shape, rank: number, target: number | null}} at
 */
export function valueOfScore(stat, score, { cls, shape, rank, target }) {
  const u = Math.max(0, Math.min(1, score / 20 + 0.5));
  let sign = target === null ? '+' : inferSign(stat, cls, target);
  if (!canRoll(stat, cls, shape, sign)) sign = sign === '+' ? '-' : '+';
  if (!canRoll(stat, cls, shape, sign)) return null;
  const s = /** @type {Sign} */ (sign);
  const step = stat.unit === 'mult' ? 100 : 10;
  // Round to the nearest step, but never past either end of the range: a +10% roll whose exact
  // value is ×1.446 fills in ×1.44, not ×1.45, which no roll reaches (the goal would read as
  // impossible). The 1e-9 keeps an end that is already on a step, such as 1.40, as it is.
  const ends = [0, 1].map(x => displayValue(stat, cls, shape, s, x, rank) * step);
  const lo = Math.ceil(Math.min(...ends) - 1e-9), hi = Math.floor(Math.max(...ends) + 1e-9);
  const n = Math.round(displayValue(stat, cls, shape, s, u, rank) * step);
  return (lo <= hi ? Math.min(hi, Math.max(lo, n)) : n) / step;
}

/** A roll on the grader's ±10% scale (−10% worst, +10% best): "+6.9200%". @param {number} u */
export const rollText = u => { const x = rollScore(u); return `${x < 0 ? '-' : '+'}${Math.abs(x).toFixed(4)}%`; };

/**
 * "≥ +6.9200%" style description of the roll interval that meets the goal.
 * @param {ShapeResult} r @param {Goal['op']} op
 */
export function rollNeededText(r, op) {
  if (!r.feasible || !r.uInterval) return '—';
  if (op === 'near') return rollText(r.closestU ?? 0);
  const [a, b] = r.uInterval;
  if (a <= 0 && b >= 1) return 'Any';
  if (b >= 1) return `≥ ${rollText(a)}`;
  if (a <= 0) return `≤ ${rollText(b)}`;
  return `${rollText(a)} to ${rollText(b)}`;
}

/**
 * What the target value grades as on a shape: "+4.2000% (A-)", or why it can't.
 * @param {Stat} stat @param {Shape} shape @param {Sign} sign @param {number} target @param {WeaponClass} cls @param {number} rank
 */
export function targetGradeText(stat, shape, sign, target, cls, rank) {
  if (!canRoll(stat, cls, shape, sign)) return '—';
  const g = gradeRoll(stat, cls, shape, sign, target, rank);
  if (!g.possible) return 'Out of range';
  const [a, b] = [rollScore(g.lo), rollScore(g.hi)];
  const [la, lb] = [letterGrade(a), letterGrade(b)];
  return `${rollText(g.mid)} (${la === lb ? la : `${la} / ${lb}`})`;
}

// ---- Range viewer (ui/ranges.js) ----

/** A faction multiplier as the percent it acts like: x1.45 → "+45.0%". @param {number} x */
export const factionPercent = x => `${x >= 1 ? '+' : '-'}${Math.abs((x - 1) * 100).toFixed(1)}%`;

/**
 * The faction stat's second line, "+45.0% to +64.0%", from a range's ends.
 * @param {number} at0 @param {number} at1
 */
export const factionPercentLine = (at0, at1) => `${factionPercent(at0)} to ${factionPercent(at1)}`;

/**
 * A faction stat for display: the multiplier first, the percent it acts like second.
 * ("x1.60 to x1.74" with "+60.1% to +73.5%".) Display only: nothing parses this text back.
 * One value when `at1` is left out.
 * @param {number} at0 @param {number} [at1]
 * @returns {{main: string, percent: string}}
 */
export function factionDisplay(at0, at1) {
  const mult = (/** @type {number} */ x) => `×${x.toFixed(2)}`;
  return at1 === undefined
    ? { main: mult(at0), percent: factionPercent(at0) }
    : { main: `${mult(at0)} to ${mult(at1)}`, percent: factionPercentLine(at0, at1) };
}

/**
 * The lines for effects that count at a multiple of the shown value (bow Fire Rate, heavy
 * Critical Chance): "Heavy attacks: +400.0% to +500.0%".
 * @param {Stat} stat @param {{label: string, factor: number}[]} quirks @param {number} at0 @param {number} at1
 */
export const quirkLines = (stat, quirks, at0, at1) =>
  quirks.map(q => `${q.label}: ${format(stat, at0 * q.factor)} to ${format(stat, at1 * q.factor)}`);

// ---- Grader (ui/grader.js) ----

/** Parses "+267.2%", "-31.7", "x1.65", "10.8s" etc. to a number, or null. @param {string} s */
export function parseShown(s) {
  const m = s.replace(/,/g, '.').match(/[+-]?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/**
 * The grader's rows read into entries with a value and its sign, plus how many rows have no value
 * yet (a faction stat the companion app shows as "+0": it still takes a slot).
 * @param {{statId: string, value: string}[]} rows @param {WeaponClass} cls
 */
export function readRows(rows, cls) {
  const parsed = rows
    .map(r => ({ stat: STAT_BY_ID[r.statId], shown: parseShown(r.value) }))
    .filter(r => r.shown !== null)
    .map(r => ({ ...r, sign: inferSign(r.stat, cls, /** @type {number} */ (r.shown)) }));
  const blanks = rows.filter(r => r.value.trim() === '').length;
  return { parsed, blanks };
}

/**
 * The riven's shape from its entered stats: by the counts of positives and negatives, or, with
 * blank rows (sign unknown), whichever shape makes every entered value possible.
 * @param {{stat: Stat, sign: string, shown: number | null}[]} parsed @param {number} blanks
 * @param {WeaponClass} cls @param {number} rank
 * @returns {{shape: Shape | null, positives: number, negatives: number}}
 */
export function chooseShape(parsed, blanks, cls, rank) {
  const positives = parsed.filter(r => r.sign === '+').length + blanks;
  const negatives = parsed.length + blanks - positives;
  const shape = blanks
    ? (fittingShapes(/** @type {{stat: Stat, shown: number}[]} */ (parsed), blanks, cls, rank)[0] ?? shapeFor(positives, negatives))
    : shapeFor(positives, negatives);
  return { shape, positives, negatives };
}

/**
 * A stat's score interval on the ±10% scale from its roll interval. A curse is scored by its size
 * (a big curse splices into a big stat), or, with curse = 'mild', by how mild it is.
 * @param {{lo: number, hi: number}} g the stat's roll (gradeRoll) @param {Sign} sign @param {'size' | 'mild'} curse
 */
export function statScore(g, sign, curse) {
  const flip = sign === '-' && curse === 'mild';
  const [lo, hi] = [rollScore(flip ? 1 - g.hi : g.lo), rollScore(flip ? 1 - g.lo : g.hi)].sort((x, y) => x - y);
  return { lo, hi, mid: (lo + hi) / 2 };
}

/** The average of the scores, or null for none. @param {number[]} scores */
export const averageScore = scores => (scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null);

// ---- Build planner (ui/planner.js) ----

/** "100", "+100%", "x1.3" → 100 / 1.3; null for blank or junk. @param {string} v */
export const magnitude = v => {
  const m = v.replace(',', '.').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** Whether a shown value meets a goal. @param {number} v @param {import('./planner.js').ValueGoal} g */
export const meetsGoal = (v, g) => (g.op === 'gte' ? v >= g.value : g.op === 'lte' ? v <= g.value : v === g.value);

/**
 * A positive slot's stats: its pick and the alternatives that would do instead.
 * @param {string} want @param {string[]} alts
 */
export const slotStats = (want, alts) => (want ? [...new Set([want, ...alts.filter(Boolean)])] : []);

/**
 * The value goals as the planner takes them: a slot's goal holds for whichever of its stats lands.
 * @param {{want: string[], alts: string[][], mins: string[], ops: Goal['op'][] | any[], spliced: string, splicedMin: string, splicedOp: any}} s
 * @returns {Record<string, import('./planner.js').ValueGoal>}
 */
export function valueGoalsOf(s) {
  /** @type {Record<string, import('./planner.js').ValueGoal>} */
  const out = {};
  s.want.forEach((id, i) => {
    const m = magnitude(s.mins[i]);
    if (id && m !== null) for (const x of slotStats(id, s.alts[i])) out[x] = { op: s.ops[i], value: m };
  });
  const sm = magnitude(s.splicedMin);
  if (s.spliced && sm !== null) out[s.spliced] = { op: s.splicedOp, value: sm };
  return out;
}

/**
 * Orders the planned shapes cheapest first (by expected Kuva; equal ones keep their order). Sorts
 * in place; the first is the shape the page shows.
 * @template {{plan: {expectedKuva: number}}} T
 * @param {T[]} tried
 */
export function cheapestFirst(tried) {
  return tried.sort((a, b) => a.plan.expectedKuva - b.plan.expectedKuva);
}

// ---- Inventory importer (ui/importer.js) ----

/**
 * An imported stat's score on the ±10% scale from its roll: a curse is scored by its size, the
 * grader's default (a big curse splices into a big stat), not by how mild it is.
 * @param {number} u @param {Sign} sign
 */
export const importedScore = (u, sign) => statScore({ lo: u, hi: u }, sign, 'size').mid;
