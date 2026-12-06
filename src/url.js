// @ts-check
// The version-2 URL: the shared weapon once, then each section's own fields. Pure (no DOM, no
// location). `encodeV2` writes the canonical string, `decodeHash` reads v2 and v1 links alike.
//
//   ver=2 & w=<weapon> | c=<class> & s=<section> & <sections in page order: r g a p v>
//
// - `ver` comes first. It is not a section prefix: sections are `X.field`, and `v` is the grader.
// - `w` is the shared weapon; `c` the shared class when there is no weapon (left out at rifle).
// - `s` is the section a copied link opens.
// - `X.weapon` / `X.cls` appear only for a section that has its own weapon (an override).
// - Other section fields are the v1 ones (src/url-v1.js) with defaults left out, keys in a fixed
//   order, so equal states give equal strings.
// - Unknown weapons, classes and stat ids are dropped on decode, never applied.
//
// A v1 link (no `ver`) is migrated: the first section in page order with a weapon (or, failing
// that, a class) sets the shared weapon; sections that differ from it become overrides. A link
// with exactly one section prefix also opens that section (`s`), as it always did.

import { CLASSES } from './data/stats.js';
import { WEAPONS } from './data/weapons.js';
import { defaultModel } from './model-input.js';
import { parseHash } from './ui/state.js';
import {
  classOfWeapon, encodeRanges, decodeRanges, encodeCalc, decodeCalc, encodeModel, decodeModel,
  encodePlanner, decodePlanner, encodeGrader, decodeGrader,
} from './url-v1.js';

/** @typedef {import('./data/stats.js').WeaponClass} WeaponClass */
/** @typedef {'r' | 'g' | 'a' | 'p' | 'v'} SectionId */
/** @typedef {{weapon: string, cls: WeaponClass}} WeaponClassState */
/** @typedef {Record<string, string | number>} Fields a section's fields, without weapon and class */
/**
 * @typedef {{
 *   global: WeaponClassState,
 *   overrides: Partial<Record<SectionId, WeaponClassState>>,
 *   sections: Partial<Record<SectionId, Fields>>,
 *   target?: SectionId,
 *   targets?: SectionId[],   // a v1 link with several sections: every one it has data or an override for
 * }} UrlState
 */

/** The sections in page order. */
export const SECTIONS = /** @type {readonly SectionId[]} */ (['r', 'g', 'a', 'p', 'v']);

const isSection = (/** @type {string | null | undefined} */ v) => SECTIONS.includes(/** @type {SectionId} */ (v));
const isClass = (/** @type {string | null | undefined} */ v) => CLASSES.includes(/** @type {WeaponClass} */ (v));

/** @param {string | null | undefined} v a known weapon's name, or undefined */
const knownWeapon = v => (v ? WEAPONS.find(w => w[0] === v)?.[0] : undefined);

/** @param {{weapon?: string, cls?: string}} v @returns {WeaponClassState} */
function clean(v) {
  const weapon = knownWeapon(v.weapon);
  if (weapon) return { weapon, cls: /** @type {WeaponClass} */ (classOfWeapon(weapon)) };
  return { weapon: '', cls: /** @type {WeaponClass} */ (isClass(v.cls) ? v.cls : 'rifle') };
}

// ---- each section's defaults, and what v1's codecs make of its fields ----

const WC = /** @type {WeaponClassState} */ ({ weapon: '', cls: 'rifle' });

/**
 * Per section: its default fields (as v1 would write them) and a reader that validates a section's
 * raw fields (v1's decoder) and returns them written back out. Weapon and class are the store's.
 * @type {Record<SectionId, {defaults: Fields, read: (raw: Record<string, string>) => Fields, extra: string[]}>}
 */
const CODEC = {
  r: {
    defaults: encodeRanges({ view: 'table', ...WC, shape: '++-', rank: 8, statId: 'critChance', spStat: 'ammoMax', spValue: '' }),
    read: raw => encodeRanges(decodeRanges(raw, { view: 'table', ...WC, shape: '++-', rank: 8, statId: 'critChance', spStat: 'ammoMax', spValue: '' })),
    extra: [],
  },
  g: {
    defaults: encodeCalc({ ...WC, statId: '', op: 'gte', target: null, rank: 8, shape: '++' }),
    read: raw => encodeCalc(decodeCalc(raw, { ...WC, statId: '', op: 'gte', target: null, rank: 8, shape: '++' })),
    extra: ['sh'],
  },
  a: {
    defaults: encodeModel(defaultModel()),
    read: raw => encodeModel(decodeModel(raw, defaultModel())),
    extra: [],
  },
  p: {
    defaults: encodePlanner(plannerDefaults()),
    read: raw => encodePlanner(decodePlanner(raw, plannerDefaults())),
    extra: ['from', 'mp', 'mn', 'ml', 'mv', 'mnv'],
  },
  v: {
    defaults: encodeGrader({ ...WC, rank: 8, rows: [], curse: 'size' }),
    read: raw => encodeGrader(decodeGrader(raw, { ...WC, rank: 8, rows: [], curse: 'size' })),
    extra: [],
  },
};

/** @returns {import('./url-v1.js').PlannerState} */
function plannerDefaults() {
  return {
    ...WC, spliced: '', recipe: '', want: ['', '', ''], alts: [[], [], []], mins: ['', '', ''], ops: ['gte', 'gte', 'gte'],
    // ('any' is the link default: a link with wants and no shape is any-shape, as links were before the shape could be unchosen)
    negative: '', negAlts: [], negOp: 'gte', negMin: '', shape: 'any', from: 'fresh', myPos: ['', '', ''], myNeg: '', myVals: ['', '', ''],
    myNegVal: '', splicedMin: '', splicedOp: 'gte', myLocks: [],
  };
}

/** The key order of a section: v1's natural order, then the fields v1 only writes sometimes. @param {SectionId} sec */
const keyOrder = sec => [...Object.keys(CODEC[sec].defaults), ...CODEC[sec].extra];

/**
 * A section's fields cleaned for the link: stringified, weapon / class removed, defaults and empty
 * values left out, keys in a fixed order. @param {SectionId} sec @param {Fields} fields @returns {Fields}
 */
function canonicalFields(sec, fields) {
  const defaults = CODEC[sec].defaults;
  const order = keyOrder(sec);
  /** @type {Fields} */ const out = {};
  const keys = Object.keys(fields).filter(k => k !== 'weapon' && k !== 'cls');
  keys.sort((a, b) => (order.indexOf(a) + 1 || 1e6) - (order.indexOf(b) + 1 || 1e6) || (a < b ? -1 : a > b ? 1 : 0));
  for (const k of keys) {
    const v = String(fields[k]);
    if (v === '' || v === String(defaults[k] ?? '')) continue;
    out[k] = v;
  }
  return out;
}

// ---- encode ----

/**
 * The canonical v2 hash (without the leading '#') for a state. Unknown weapons are written as
 * class-only; an empty state gives ''.
 * @param {{global: {weapon: string, cls: string}, overrides?: Partial<Record<SectionId, {weapon: string, cls: string}>>, sections?: Partial<Record<SectionId, Fields>>, target?: SectionId}} state
 */
export function encodeV2({ global, overrides = {}, sections = {}, target }) {
  const params = new URLSearchParams();
  params.set('ver', '2');
  const g = clean(global);
  if (g.weapon) params.set('w', g.weapon);
  else if (g.cls !== 'rifle') params.set('c', g.cls);
  if (target && isSection(target)) params.set('s', target);
  for (const sec of SECTIONS) {
    const o = overrides[sec];
    if (o) {
      const own = clean(o);
      if (own.weapon) params.set(`${sec}.weapon`, own.weapon);
      else params.set(`${sec}.cls`, own.cls);
    }
    const fields = canonicalFields(sec, sections[sec] ?? {});
    for (const [k, v] of Object.entries(fields)) params.set(`${sec}.${k}`, String(v));
  }
  return params.toString();
}

// ---- decode ----

/** The section ids the page's nav links put in the address ("#ranges"), and the sections they open. @type {Record<string, SectionId>} */
const SECTION_OF_ID = { ranges: 'r', calculator: 'g', advisor: 'a', planner: 'p', grader: 'v' };

/**
 * Reads a hash, v2 or v1, into a state. Anything unrecognised is dropped; the result is always
 * valid, and `encodeV2` of it is the canonical link.
 * @param {string} hash with or without the leading '#' @returns {UrlState}
 */
export function decodeHash(hash) {
  const text = String(hash ?? '').replace(/^#/, '');
  // A nav link opened in a new tab ("#ranges"): just that section, with everything else at its defaults.
  if (Object.hasOwn(SECTION_OF_ID, text)) return { global: { ...WC }, overrides: {}, sections: {}, target: SECTION_OF_ID[text] };
  const top = new URLSearchParams(text);
  return top.has('ver') ? decodeV2(top, text) : decodeV1(text);
}

/** @param {SectionId} sec @param {string} text @returns {Fields | undefined} the section's cleaned fields, if any are non-default */
function readSection(sec, text) {
  const raw = parseHash(text, sec);
  delete raw.weapon;
  delete raw.cls;
  const fields = canonicalFields(sec, CODEC[sec].read(raw));
  return Object.keys(fields).length ? fields : undefined;
}

/** @param {URLSearchParams} top @param {string} text @returns {UrlState} */
function decodeV2(top, text) {
  const weapon = knownWeapon(top.get('w'));
  const c = top.get('c');
  /** @type {UrlState} */
  const out = { global: clean({ weapon: weapon ?? '', cls: isClass(c) ? /** @type {string} */ (c) : 'rifle' }), overrides: {}, sections: {} };
  const s = top.get('s');
  if (isSection(s)) out.target = /** @type {SectionId} */ (s);
  for (const sec of SECTIONS) {
    const own = parseHash(text, sec);
    const ow = knownWeapon(own.weapon);
    if (ow || isClass(own.cls)) out.overrides[sec] = clean({ weapon: ow ?? '', cls: own.cls });
    const fields = readSection(sec, text);
    if (fields) out.sections[sec] = fields;
  }
  return out;
}

/** @param {string} text @returns {UrlState} */
function decodeV1(text) {
  /** @type {UrlState} */
  const out = { global: { ...WC }, overrides: {}, sections: {} };
  /** @type {Partial<Record<SectionId, WeaponClassState & {hasWeapon: boolean}>>} */ const views = {};
  /** @type {SectionId[]} */ const present = [];
  for (const sec of SECTIONS) {
    const raw = parseHash(text, sec);
    if (!Object.keys(raw).length) continue;
    present.push(sec);
    const fields = readSection(sec, text);
    if (fields) out.sections[sec] = fields;
    const weapon = knownWeapon(raw.weapon);
    // The recommended rolls pick a weapon only; its class is the weapon's.
    if (weapon) views[sec] = { ...clean({ weapon }), hasWeapon: true };
    else if (sec !== 'a' && isClass(raw.cls)) views[sec] = { ...clean({ cls: raw.cls }), hasWeapon: false };
  }
  const lead = present.find(sec => views[sec]?.hasWeapon) ?? present.find(sec => views[sec]);
  if (lead) {
    const { weapon, cls } = /** @type {WeaponClassState} */ (views[lead]);
    out.global = { weapon, cls };
    for (const sec of present) {
      const v = views[sec];
      if (v && (v.weapon !== weapon || v.cls !== cls)) out.overrides[sec] = { weapon: v.weapon, cls: v.cls };
    }
  }
  if (present.length === 1) out.target = present[0];
  // A v1 link naming several sections is always an external one (the live bar is v2): it is a
  // destination for each section that carries data or its own weapon / class.
  else {
    const dest = present.filter(sec => out.sections[sec] || out.overrides[sec]);
    if (dest.length) out.targets = dest;
  }
  return out;
}

// ---- the live address bar and copied links ----

/**
 * The hash for the page's current state. `fields` are what each section last published (its own
 * fields; the weapon and class live on the store, so the overrides come from there). With `only`, only that section's fields are written, plus the
 * shared weapon and every override, and `s` names it (a copied section link).
 * @param {{global: {weapon: string, cls: string}, overrides?: Partial<Record<SectionId, {weapon: string, cls: string}>>}} snapshot
 * @param {Partial<Record<SectionId, Record<string, string | number>>>} fields
 * @param {SectionId} [only]
 */
export function buildHash(snapshot, fields, only) {
  const g = clean(snapshot.global);
  /** @type {Partial<Record<SectionId, WeaponClassState>>} */ const overrides = {};
  for (const sec of SECTIONS) {
    if (snapshot.overrides?.[sec]) overrides[sec] = clean(snapshot.overrides[sec]);
  }
  const sections = only ? { [only]: fields[only] } : fields;
  return encodeV2({ global: g, overrides, sections, ...(only ? { target: only } : {}) });
}
