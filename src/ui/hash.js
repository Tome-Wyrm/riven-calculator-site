// @ts-check
// The one place the address bar is written. On load the hash is decoded once (src/url.js, v1 links
// migrated) into the store and into each section's starting fields. After that each section publishes
// its fields here whenever it changes, and the bar is rewritten from the store plus everything
// published (v2 form, via `replaceState`). Sections no longer touch `location` themselves.
//
// A section that has not been moved onto the store keeps its own weapon and class in its fields; it
// reads them back through `loadState`, and `buildHash` treats a differing weapon as its override.

import { store as pageStore } from './store.js';
import { decodeHash, buildHash } from '../url.js';

/** @typedef {import('./store.js').SectionId} SectionId */
/** @typedef {Record<string, string | number>} Fields */

/**
 * @param {ReturnType<typeof import('./store.js').createStore>} store
 * @param {{read: () => string, write: (hash: string) => void}} bar the address bar (a test passes a fake)
 */
export function createHashSync(store, bar) {
  /** @type {Partial<Record<SectionId, Fields>>} */
  let fields = {};

  const hash = (/** @type {SectionId} [only] */ only) => buildHash(store.snapshot(), fields, only);
  const write = () => bar.write(hash());

  return {
    /** Reads the bar once: fills the store and the sections' starting fields, then rewrites the bar as v2. Returns what was decoded. */
    init() {
      const decoded = decodeHash(bar.read());
      fields = { ...decoded.sections };
      store.load(decoded);
      write();
      store.subscribe(write);
      return decoded;
    },
    /**
     * A section's starting fields. With `withWeapon` (sections not yet on the store) they include the
     * weapon, or the class when there is none, that the section works with.
     * @param {SectionId} sec @param {boolean} [withWeapon]
     * @returns {Record<string, string>}
     */
    load(sec, withWeapon = false) {
      /** @type {Record<string, string>} */
      const out = {};
      for (const [k, v] of Object.entries(fields[sec] ?? {})) out[k] = String(v);
      if (withWeapon) {
        const { weapon, cls } = store.effective(sec);
        if (weapon) out.weapon = weapon; else out.cls = cls;
      }
      return out;
    },
    /** A section's fields changed. @param {SectionId} sec @param {Fields} next */
    save(sec, next) { fields = { ...fields, [sec]: next }; write(); },
    /** The address that opens just this section, with the shared weapon and every override. @param {SectionId} sec */
    link(sec) { return hash(sec); },
    /** The current hash, without '#'. */
    current() { return hash(); },
  };
}

const sync = createHashSync(pageStore, {
  read: () => location.hash,
  write: h => history.replaceState(null, '', h ? `#${h}` : location.pathname + location.search),
});

/** Decodes the address once; call before any section mounts. */
export const initHash = () => sync.init();

/** The same shape the sections' old `loadState` / `saveState` had, for sections not yet on the store. @param {string} prefix */
export const loadState = prefix => sync.load(/** @type {SectionId} */ (prefix), true);
/** @param {string} prefix @param {Fields} fields */
export const saveState = (prefix, fields) => sync.save(/** @type {SectionId} */ (prefix), fields);

/** For sections on the store: their starting fields (no weapon; the store has it). @param {SectionId} sec */
export const loadFields = sec => sync.load(sec);
/** For sections on the store: weapon and class are the store's, so any in the fields are dropped. @param {SectionId} sec @param {Fields} fields */
export function saveFields(sec, fields) {
  const { weapon: _w, cls: _c, ...rest } = fields;
  sync.save(sec, rest);
}

/** The full address of a link to one section. @param {SectionId} sec */
export const linkTo = sec => `${location.origin}${location.pathname}#${sync.link(sec)}`;
