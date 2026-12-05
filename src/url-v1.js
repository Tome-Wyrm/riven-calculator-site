// @ts-check
// The version-1 URL codecs: each section's state to its hash fields and back, as pure functions
// (no DOM, no location). `encodeX(state)` returns the fields to write under the section's prefix
// (an empty value means "left out"); `decodeX(params, defaults)` reads the prefix's fields
// (src/ui/state.js parseHash) over a state of defaults and returns the new state. Each is the
// section's own save / restore code from before it was extracted, so malformed values are dropped
// field by field exactly as they were. The sections' save / restore wrappers call these.
//
//   r  stat ranges (ui/ranges.js)      g  goal calculator (ui/calculator.js)
//   a  recommended rolls + damage model (ui/picks.js, ui/model.js)
//   p  build planner (ui/planner.js)   v  grader (ui/grader.js)

import { CLASSES, MAX_RANK, STAT_BY_ID } from './data/stats.js';
import { WEAPONS } from './data/weapons.js';
import { SHAPE_ORDER } from './engine.js';
import { VALENCE_TYPES } from './sim.js';
import { BUFFS } from './data/buffs.js';
import { ownFromText, ownText } from './buffs.js';
import { defaultModel } from './model-input.js';
import { pick, oneOf, num } from './ui/state.js';

/** @typedef {import('./data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('./data/stats.js').Shape} Shape */
/** @typedef {import('./model-input.js').ModelState} ModelState */
/** @typedef {Record<string, string>} Params the fields under one prefix */
/** @typedef {Record<string, string | number>} Fields what a section writes */
/** @typedef {'gte' | 'lte' | 'eq'} Op */

/** The riven class of a known weapon, or undefined. @param {string} weapon */
export const classOfWeapon = weapon => /** @type {WeaponClass | undefined} */ (WEAPONS.find(w => w[0] === weapon)?.[1]);
/** Validator: a known weapon's name. */
const weaponName = (/** @type {string} */ v) => WEAPONS.find(w => w[0] === v)?.[0];
/** Validator: a known stat's id. */
const statId = (/** @type {string} */ v) => (STAT_BY_ID[v] ? v : undefined);

/**
 * Applies a saved weapon / class to a state: a known weapon sets the weapon and takes its class; a
 * class alone sets the class (and, where `dropWeapon`, forgets the weapon).
 * @param {{weapon: string, cls: WeaponClass}} out @param {{weapon?: string, cls?: WeaponClass}} saved @param {boolean} dropWeapon
 */
function applyWeapon(out, saved, dropWeapon) {
  if (saved.weapon !== undefined) {
    out.weapon = saved.weapon;
    out.cls = /** @type {WeaponClass} */ (classOfWeapon(saved.weapon));
  } else if (saved.cls) {
    if (dropWeapon) out.weapon = '';
    out.cls = saved.cls;
  }
}

// ---- r: stat ranges ----

/** @typedef {{view: 'table' | 'compare' | 'splice', weapon: string, cls: WeaponClass, shape: Shape, rank: number, statId: string, spStat: string, spValue: string}} RangesState */

/** Every field is written whichever view is showing, so switching views keeps them. @param {RangesState} s @returns {Fields} */
export const encodeRanges = s => ({
  view: s.view, weapon: s.weapon, cls: s.cls, rank: s.rank,
  shape: s.shape, stat: s.statId, sstat: s.spStat, sval: s.spValue,   // every view's fields, whichever view shows
});

/** A known weapon overrides the class; a class alone leaves the weapon as it is. @param {Params} params @param {RangesState} defaults @returns {RangesState} */
export function decodeRanges(params, defaults) {
  const saved = pick(params, {
    view: oneOf(/** @type {const} */ (['table', 'compare', 'splice'])),
    sstat: statId,
    sval: v => String(v).slice(0, 12),
    weapon: weaponName,
    cls: oneOf(CLASSES),
    shape: oneOf(SHAPE_ORDER),
    stat: statId,
    rank: num(0, MAX_RANK),
  });
  const out = { ...defaults };
  if (saved.view) out.view = saved.view;
  applyWeapon(out, saved, false);
  if (saved.shape) out.shape = saved.shape;
  if (saved.stat) out.statId = saved.stat;
  if (saved.sstat) out.spStat = saved.sstat;
  if (saved.sval !== undefined) out.spValue = saved.sval;
  if (saved.rank !== undefined) out.rank = Math.round(saved.rank);
  return out;
}

// ---- g: goal calculator ----

/** @typedef {{weapon: string, cls: WeaponClass, statId: string, op: 'gte' | 'lte' | 'near', target: number | null, rank: number, shape: Shape}} CalcState */

/** The shape is left out at its default, '++'. @param {CalcState} s @returns {Fields} */
export const encodeCalc = s => ({
  weapon: s.weapon, cls: s.cls, stat: s.statId, op: s.op, t: s.target ?? '', rank: s.rank,
  ...(s.shape !== '++' ? { sh: s.shape } : {}),
});

/** @param {Params} params @param {CalcState} defaults @returns {CalcState} */
export function decodeCalc(params, defaults) {
  const saved = pick(params, {
    weapon: weaponName,
    cls: oneOf(CLASSES),
    stat: statId,
    op: oneOf(/** @type {const} */ (['gte', 'lte', 'near'])),
    t: num(),
    rank: num(0, MAX_RANK),
    sh: oneOf(SHAPE_ORDER),
  });
  const out = { ...defaults };
  applyWeapon(out, saved, true);
  if (saved.sh) out.shape = saved.sh;
  if (saved.stat) out.statId = saved.stat;
  if (saved.op) out.op = saved.op;
  if (saved.t !== undefined) out.target = saved.t;
  if (saved.rank !== undefined) out.rank = Math.round(saved.rank);
  return out;
}

// ---- a: recommended rolls and the damage model ----

/** The damage model's URL fields (defaults left out). @param {ModelState} s @returns {Fields} */
export function encodeModel(s) {
  return {
    shape: s.shape === '+++-' ? '' : s.shape, mode: s.mode < 0 ? '' : s.mode, sc: s.scenario === 'room' ? '' : s.scenario,
    enemy: s.enemy, unit: s.unit, lvl: s.level !== 150 ? s.level : '', sp: s.steelPath ? 1 : '',
    armor: s.armor || '', primed: s.primed ? 1 : '', burst: s.burst ? 1 : '', spread: s.spread ? 1 : '', en: s.energy || '', shd: s.shields || '', up: s.uptime === defaultModel().uptime ? '' : s.uptime, xp: s.exposure ? '' : '0',
    buffs: s.buffs.join('.'), bb: Object.entries(s.builds).filter(([id]) => s.buffs.includes(id)).map(e => e.join(':')).join('.'), own: ownText(s.own), str: s.strength === 100 ? '' : s.strength, dur: s.duration === 100 ? '' : s.duration, pz: s.panzer === 5 ? '' : s.panzer, ex: s.eximus === 5 ? '' : s.eximus, hd: s.heads === 90 ? '' : s.heads,
    val: s.valence === 'best' ? '' : s.valence, valp: s.valencePct === 60 ? '' : s.valencePct,
    inc: s.incarnon === 'off' ? '' : s.incarnon, perks: s.perks ? s.perks.join('.') : '',
    arc: s.arcane === null ? '' : s.arcane || '-', combo: s.combo === 'build' ? '' : s.combo, sc2: s.stanceCombo,
    hv: s.heavy ? 1 : '', hvat: s.heavyAt === 6 ? '' : s.heavyAt,
    near: s.nearby === 3 ? '' : s.nearby, close: s.close === 6 ? '' : s.close, clump: s.clump === 50 ? '' : s.clump,
  };
}

/**
 * The damage model's settings from the section's URL fields, over `defaults`. Names and units are
 * checked later against the weapon's data (when it is shown), so those are only shape-checked here.
 * @param {Params} raw @param {ModelState} defaults @returns {ModelState}
 */
export function decodeModel(raw, defaults) {
  const out = { ...defaults };
  const shape = oneOf(SHAPE_ORDER)(raw.shape ?? '');
  if (shape) out.shape = shape;
  if (raw.mode && Number.isInteger(Number(raw.mode))) out.mode = Number(raw.mode);
  if (raw.sc === 'single' || raw.sc === 'weak' || raw.sc === 'slam') out.scenario = raw.sc;
  if (/^[a-z]+$/.test(raw.enemy ?? '')) out.enemy = raw.enemy;      // checked against the groups when they're in
  if (raw.armor) out.armor = Number(raw.armor) > 0 ? 2700 : 0;
  out.unit = raw.unit ?? '';                        // checked against the faction's units when they're in
  const level = Number(raw.lvl);
  if (Number.isInteger(level) && level >= 1 && level <= 9999) out.level = level;
  out.steelPath = raw.sp === '1';
  out.primed = raw.primed === '1';
  out.burst = raw.burst === '1';
  out.spread = raw.spread === '1';
  if (VALENCE_TYPES.includes(raw.val ?? '')) out.valence = raw.val;
  const pct = Number(raw.valp);
  if (raw.valp && pct >= 25 && pct <= 60) out.valencePct = pct;
  if (raw.inc === 'normal' || raw.inc === 'on') out.incarnon = raw.inc;
  // "0.2.2.0": checked against the weapon's evolutions when it's shown.
  if (/^-?\d(\.-?\d){0,3}$/.test(raw.perks ?? '')) { out.perks = raw.perks.split('.').map(Number); out.perksOf = '?'; }
  // The arcane is checked against the weapon's slot when it's shown ('-': none).
  if (raw.arc) out.arcane = raw.arc === '-' ? '' : raw.arc;
  if (raw.combo === 'initial' || raw.combo === 'max') out.combo = raw.combo;
  if (raw.sc2) out.stanceCombo = raw.sc2;
  if (raw.hv === '1') out.heavy = true;
  const count = (/** @type {string | undefined} */ v, /** @type {number} */ max) => (v && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Number(v) : null);
  out.energy = count(raw.en, 9999) ?? 0;
  out.shields = count(raw.shd, 9999) ?? 0;
  out.uptime = count(raw.up, 100) ?? out.uptime;
  out.exposure = raw.xp !== '0';
  out.buffs = (raw.buffs ?? '').split('.').filter(id => BUFFS.some(b => b.id === id));
  out.builds = Object.fromEntries((raw.bb ?? '').split('.').map(e => e.split(':')).filter(e => e.length === 2));
  // A link from before buffs had builds keeps its numbers.
  if ((raw.str || raw.dur) && !raw.bb) out.builds = Object.fromEntries(out.buffs.map(id => [id, 'x']));
  out.own = ownFromText(raw.own ?? '');
  out.strength = count(raw.str, 999) ?? 100;
  out.duration = count(raw.dur, 999) ?? 100;
  out.panzer = count(raw.pz, 10) ?? 5;
  out.eximus = count(raw.ex, 20) ?? 5;
  out.heads = count(raw.hd, 100) ?? 90;
  out.nearby = count(raw.near, 20) || out.nearby;
  out.heavyAt = count(raw.hvat, 12) || out.heavyAt;
  out.close = count(raw.close, 40) ?? out.close;
  out.clump = count(raw.clump, 100) ?? out.clump;
  return out;
}

/** @typedef {{weapon: string, cls: WeaponClass, model: ModelState}} PicksState */

/** The weapon, and the model's settings once there is one. @param {PicksState} s @returns {Fields} */
export const encodePicks = s => ({ weapon: s.weapon, ...(s.weapon ? encodeModel(s.model) : {}) });

/** An unknown weapon is ignored (the weapon stays as it was). @param {Params} params @param {PicksState} defaults @returns {PicksState} */
export function decodePicks(params, defaults) {
  const out = { ...defaults };
  if (params.weapon && WEAPONS.some(w => w[0] === params.weapon)) {
    out.weapon = params.weapon;
    out.cls = /** @type {WeaponClass} */ (classOfWeapon(params.weapon));
  }
  out.model = decodeModel(params, defaults.model);
  return out;
}

// ---- p: build planner ----

/**
 * @typedef {{
 *   weapon: string, cls: WeaponClass, spliced: string, recipe: string,
 *   want: string[], alts: string[][], mins: string[], ops: Op[],
 *   negative: string, negAlts: string[], negOp: Op, negMin: string,
 *   shape: Shape | 'any', from: 'fresh' | 'mine',
 *   myPos: string[], myNeg: string, myVals: string[], myNegVal: string,
 *   splicedMin: string, splicedOp: Op, myLocks: string[],
 * }} PlannerState
 */

/** A positive slot's stats: its pick and what else would do. @param {PlannerState} s @param {number} i */
const slotOf = (s, i) => (s.want[i] ? [...new Set([s.want[i], ...s.alts[i].filter(Boolean)])] : []);
/** The wanted curses: the pick and its alternatives. @param {PlannerState} s */
const negSlotOf = s => (s.negative ? [...new Set([s.negative, ...s.negAlts.filter(Boolean)])] : []);

/** @param {PlannerState} s @returns {Fields} */
export const encodePlanner = s => ({
  weapon: s.weapon, cls: s.cls, spliced: s.spliced, recipe: s.recipe,
  want: s.want.map((id, i) => slotOf(s, i).join('|')).filter(Boolean).join(','), neg: negSlotOf(s).join('|'), shape: s.shape,
  // "slot:id:op:value", the slot counted among the slots that have a stat (as `want` is written).
  min: s.want.map((id, i) => [id, i]).filter(([id]) => id).map(([id, i], j) => (s.mins[i] ? `${j}:${id}:${s.ops[i]}:${s.mins[i]}` : '')).filter(Boolean).join(','),
  smin: s.spliced && s.splicedMin ? `${s.splicedOp}:${s.splicedMin}` : '',
  nmin: s.negative && s.negMin ? `${s.negOp}:${s.negMin}` : '',
  ...(s.from === 'mine' ? {
    from: 'mine', mp: s.myPos.filter(Boolean).join(','), mn: s.myNeg,
    ml: s.myLocks.join(','),
    mv: s.myPos.map((id, i) => (id && s.myVals[i] ? `${id}:${s.myVals[i]}` : '')).filter(Boolean).join(','),
    mnv: s.myNeg ? s.myNegVal : '',
  } : {}),
});

const OPS = /** @type {Op[]} */ (['lte', 'eq', 'gte']);
/** "lte:30" → {op, value}; a bare "30" (older links) is "at least". @param {string} v */
const opValue = v => {
  const [op, value] = v.includes(':') ? v.split(':') : ['gte', v];
  return { op: /** @type {Op} */ (OPS.includes(/** @type {Op} */ (op)) ? op : 'gte'), value };
};

/** No fields at all leaves the defaults alone. @param {Params} raw @param {PlannerState} defaults @returns {PlannerState} */
export function decodePlanner(raw, defaults) {
  const out = { ...defaults };
  if (!Object.keys(raw).length) return out;
  const saved = pick(raw, {
    weapon: weaponName,
    cls: oneOf(CLASSES),
    spliced: v => (v === '' || STAT_BY_ID[v]?.spliced ? v : undefined),
    recipe: v => v,
    // "cold|toxin,range": a slot's alternatives after its pick.
    want: v => v.split(',').map(x => x.split('|').filter(id => STAT_BY_ID[id])).filter(x => x.length).slice(0, 3),
    neg: v => (v === '' ? [] : v.split('|').every(id => STAT_BY_ID[id]) ? v.split('|') : undefined),
    shape: oneOf(/** @type {(Shape | 'any')[]} */ ([...SHAPE_ORDER, 'any'])),
    from: oneOf(/** @type {const} */ (['fresh', 'mine'])),
    mp: v => v.split(',').filter(id => STAT_BY_ID[id]).slice(0, 3),
    // "0:damage:gte:100" (slot, stat, op, value). Older links: "damage:gte:100" or "damage:100", keyed by the stat.
    min: v => {
      /** @type {Record<string, {op: string, value: string}>} */ const bySlot = {}, byId = {};
      for (const p of v.split(',')) {
        let [a, ...rest] = p.split(':');
        const slot = /^\d$/.test(a) && rest.length === 3 ? a : null;
        if (slot !== null) a = rest.shift() ?? '';
        const [op, value] = rest.length > 1 ? rest : ['gte', rest[0]];
        (slot !== null ? bySlot : byId)[slot ?? a] = { op: ['gte', 'lte', 'eq'].includes(op) ? op : 'gte', value };
      }
      return { bySlot, byId };
    },
    mv: v => Object.fromEntries(v.split(',').map(p => p.split(':'))),
    smin: opValue,
    nmin: opValue,
    mnv: v => v,
    mn: v => (v === '' || STAT_BY_ID[v] ? v : undefined),
    ml: v => v.split(',').filter(id => STAT_BY_ID[id]),
  });
  applyWeapon(out, saved, true);
  if (saved.spliced !== undefined) out.spliced = saved.spliced;
  if (saved.recipe !== undefined) out.recipe = saved.recipe;
  if (saved.want) {
    out.want = [...saved.want.map(x => x[0]), '', '', ''].slice(0, 3);
    out.alts = [...saved.want.map(x => x.slice(1)), [], [], []].slice(0, 3);
  }
  if (saved.neg !== undefined) { out.negative = saved.neg[0] ?? ''; out.negAlts = saved.neg.slice(1); }
  if (saved.shape) out.shape = saved.shape;
  out.from = saved.from ?? 'fresh';
  if (saved.mp) out.myPos = [...saved.mp, '', '', ''].slice(0, 3);
  if (saved.mn !== undefined) out.myNeg = saved.mn;
  if (saved.ml) out.myLocks = saved.ml;
  if (saved.min) {
    const goal = (/** @type {string} */ id, /** @type {number} */ i) => saved.min.bySlot[i] ?? (id ? saved.min.byId[id] : undefined);
    out.mins = out.want.map((id, i) => goal(id, i)?.value ?? '');
    out.ops = out.want.map((id, i) => goal(id, i)?.op ?? 'gte');
  }
  if (saved.mv) out.myVals = out.myPos.map(id => saved.mv[id] ?? '');
  if (saved.smin) { out.splicedOp = saved.smin.op; out.splicedMin = saved.smin.value; }
  if (saved.nmin && out.negative) { out.negOp = saved.nmin.op; out.negMin = saved.nmin.value; }
  if (saved.mnv !== undefined) out.myNegVal = saved.mnv;
  return out;
}

// ---- v: grader ----

/** The most stat rows the grader holds. */
export const MAX_ROWS = 4;

/** @typedef {{statId: string, value: string, locked?: boolean}} GraderRow */
/** @typedef {{weapon: string, cls: WeaponClass, rank: number, rows: GraderRow[], curse: 'size' | 'mild'}} GraderState */

/** "damage:+267.2%;multishot:110:l": a stat, its value, and ':l' for a locked row. @param {GraderRow[]} rows */
export const encodeRows = rows => rows.map(r => `${r.statId}:${r.value}${r.locked ? ':l' : ''}`).join(';');

/** Rows from their text: at most MAX_ROWS, unknown stats dropped; undefined when none are left. @param {string} v */
export function decodeRows(v) {
  const rows = v.split(';').slice(0, MAX_ROWS).map(p => {
    const [id, value = '', lock] = p.split(':');
    return { statId: id, value, ...(lock === 'l' ? { locked: true } : {}) };
  }).filter(r => STAT_BY_ID[r.statId]);
  return rows.length ? rows : undefined;
}

/** @param {GraderState} s @returns {Fields} */
export const encodeGrader = s => ({
  weapon: s.weapon, cls: s.cls, rank: s.rank,
  rows: encodeRows(s.rows),
  ...(s.curse === 'mild' ? { curse: 'mild' } : {}),
});

/** @param {Params} params @param {GraderState} defaults @returns {GraderState} */
export function decodeGrader(params, defaults) {
  const saved = pick(params, {
    weapon: weaponName,
    cls: oneOf(CLASSES),
    rank: num(0, MAX_RANK),
    curse: oneOf(/** @type {const} */ (['size', 'mild'])),
    rows: decodeRows,
  });
  const out = { ...defaults };
  applyWeapon(out, saved, true);
  if (saved.rank !== undefined) out.rank = Math.round(saved.rank);
  if (saved.rows) out.rows = saved.rows;
  if (saved.curse) out.curse = saved.curse;
  return out;
}
