// @ts-check
// The shared weapon state: one global {weapon, cls} plus per-section overrides. DOM-free, and it
// imports nothing from src/ui/* (the section modules and the URL layer sit on top of it).
//
//   effective(sec) = overrides[sec] ?? global        weapon '' means "class only"
//
// Sections: r stat ranges, g goal calculator, a recommended rolls, p build planner, v grader.
// State objects are immutable (replaced, never edited), so what the getters return is safe to keep.
// Subscribers are told once per real change; setting a value that is already there is a no-op.

/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */
/** @typedef {'r' | 'g' | 'a' | 'p' | 'v'} SectionId */
/** @typedef {{readonly weapon: string, readonly cls: WeaponClass}} WeaponClassState */
/** @typedef {{global: WeaponClassState, overrides: Partial<Record<SectionId, WeaponClassState>>}} StoreSnapshot */

/** The sections in page order. */
export const SECTION_IDS = /** @type {readonly SectionId[]} */ (['r', 'g', 'a', 'p', 'v']);

/** What a fresh visit starts with: no weapon, the rifle class. */
export const DEFAULT_WEAPON_CLASS = Object.freeze({ weapon: '', cls: /** @type {WeaponClass} */ ('rifle') });

/** @param {string} sec @returns {sec is SectionId} */
const isSection = sec => SECTION_IDS.includes(/** @type {SectionId} */ (sec));

/** @param {string} sec */
function check(sec) {
  if (!isSection(sec)) throw new RangeError(`unknown section: ${sec}`);
}

/** @param {{weapon?: unknown, cls?: unknown} | null | undefined} v @returns {WeaponClassState} */
const freeze = v => Object.freeze({ weapon: String(v?.weapon ?? ''), cls: /** @type {WeaponClass} */ (String(v?.cls ?? DEFAULT_WEAPON_CLASS.cls)) });

/** @param {WeaponClassState | undefined} a @param {WeaponClassState | undefined} b */
const same = (a, b) => a === b || (!!a && !!b && a.weapon === b.weapon && a.cls === b.cls);

export function createStore() {
  /** @type {WeaponClassState} */ let global = DEFAULT_WEAPON_CLASS;
  /** @type {Partial<Record<SectionId, WeaponClassState>>} */ let overrides = {};
  /** @type {Set<() => void>} */ const listeners = new Set();

  // One subscriber throwing must not stop the rest from hearing about the change.
  const notify = () => { for (const fn of [...listeners]) { try { fn(); } catch (e) { console.error(e); } } };

  return {
    /** The weapon and class a section should use. @param {SectionId} sec */
    effective(sec) { check(sec); return overrides[sec] ?? global; },
    getGlobal() { return global; },
    /** @param {string} weapon @param {WeaponClass} cls */
    setGlobal(weapon, cls) {
      const next = freeze({ weapon, cls });
      if (same(next, global)) return;
      global = next;
      notify();
    },
    /** Sets a section's own weapon and class; null removes it. @param {SectionId} sec @param {{weapon: string, cls: WeaponClass} | null} value */
    setOverride(sec, value) {
      check(sec);
      if (value === null) {
        if (!overrides[sec]) return;
        const { [sec]: _gone, ...rest } = overrides;
        overrides = rest;
      } else {
        const next = freeze(value);
        if (same(next, overrides[sec])) return;
        overrides = { ...overrides, [sec]: next };
      }
      notify();
    },
    /** "Make shared": the section's override becomes the global and is removed. @param {SectionId} sec */
    promote(sec) {
      check(sec);
      const own = overrides[sec];
      if (!own) return;
      const { [sec]: _gone, ...rest } = overrides;
      overrides = rest;
      global = own;
      notify();
    },
    /** @param {SectionId} sec */
    hasOverride(sec) { check(sec); return !!overrides[sec]; },
    /** @param {() => void} fn @returns {() => void} unsubscribe */
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    /** A copy of the state, in the codec's shape. @returns {StoreSnapshot} */
    snapshot() { return { global, overrides: { ...overrides } }; },
    /** Replaces the whole state (from a decoded link); unknown sections are ignored. @param {{global?: {weapon?: string, cls?: string}, overrides?: Record<string, {weapon?: string, cls?: string}>}} snap */
    load(snap) {
      const nextGlobal = snap?.global ? freeze(snap.global) : DEFAULT_WEAPON_CLASS;
      /** @type {Partial<Record<SectionId, WeaponClassState>>} */ const nextOverrides = {};
      for (const sec of SECTION_IDS) { const o = snap?.overrides?.[sec]; if (o) nextOverrides[sec] = freeze(o); }
      const unchanged = same(nextGlobal, global)
        && SECTION_IDS.every(sec => same(nextOverrides[sec], overrides[sec]));
      if (unchanged) return;
      global = nextGlobal;
      overrides = nextOverrides;
      notify();
    },
  };
}

/** The page's own instance. Tests use createStore() instead. */
export const store = createStore();
