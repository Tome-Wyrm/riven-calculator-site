// @ts-check
// The one place the address bar is written. On load the hash is decoded once (src/url.js, v1 links
// migrated) into the store and into each section's starting fields. After that each section publishes
// its fields here whenever it changes, and the bar is rewritten from the store plus everything
// published (v2 form, via `replaceState`). Sections no longer touch `location` themselves.

import { store as pageStore } from './store.js';
import { decodeHash, buildHash } from '../url.js';

/** @typedef {import('./store.js').SectionId} SectionId */
/** @typedef {Record<string, string | number>} Fields */

/**
 * @param {ReturnType<typeof import('./store.js').createStore>} store
 * @param {{read: () => string, write: (hash: string) => void, defer?: (fn: () => void) => void}} bar the address bar
 *   (a test passes a fake). Writes are batched: a change marks the bar dirty and one write follows
 *   in a microtask, composed from everything published by then (`defer` replaces queueMicrotask).
 */
export function createHashSync(store, bar) {
  /** @type {Partial<Record<SectionId, Fields>>} */
  let fields = {};

  const hash = (/** @type {SectionId} [only] */ only) => buildHash(store.snapshot(), fields, only);
  let dirty = false;
  const flush = () => { if (dirty) { dirty = false; bar.write(hash()); } };
  const write = () => {
    if (dirty) return;
    dirty = true;
    (bar.defer ?? queueMicrotask)(flush);
  };

  return {
    /** Reads the bar once: fills the store and the sections' starting fields, then rewrites the bar as v2. Returns what was decoded. */
    init() {
      const decoded = decodeHash(bar.read());
      fields = { ...decoded.sections };
      store.load(decoded);
      dirty = true;
      flush();                       // the first rewrite is immediate: sections read the bar's state next
      store.subscribe(write);
      return decoded;
    },
    /** A section's starting fields (no weapon; the store has it). @param {SectionId} sec @returns {Record<string, string>} */
    load(sec) {
      /** @type {Record<string, string>} */
      const out = {};
      for (const [k, v] of Object.entries(fields[sec] ?? {})) out[k] = String(v);
      return out;
    },
    /** A section's fields changed. @param {SectionId} sec @param {Fields} next */
    save(sec, next) { fields = { ...fields, [sec]: next }; write(); },
    /** The address that opens just this section, with the shared weapon and every override. @param {SectionId} sec */
    link(sec) { return hash(sec); },
    /** The current hash, without '#'. */
    current() { return hash(); },
    /**
     * The address changed under us (the viewer pasted or edited it; our own replaceState never fires
     * this). True when it is not what we last wrote, so the page should start over from it.
     * @param {string} nowHash location.hash
     */
    changedFromOutside(nowHash) { return nowHash.replace(/^#/, '') !== hash(); },
  };
}

const sync = createHashSync(pageStore, {
  read: () => location.hash,
  write: h => history.replaceState(null, '', h ? `#${h}` : location.pathname + location.search),
});

/**
 * A hash typed or pasted into the open tab is a freshly opened link: the page reloads on it (every
 * section starts from the link, and the open/closed rule runs as on any load). Call once, after init.
 */
export function watchHash() {
  window.addEventListener('hashchange', () => { if (sync.changedFromOutside(location.hash)) location.reload(); });
}

/** Decodes the address once; call before any section mounts. */
export const initHash = () => sync.init();

/** For sections on the store: their starting fields (no weapon; the store has it). @param {SectionId} sec */
export const loadFields = sec => sync.load(sec);
/** For sections on the store: weapon and class are the store's, so any in the fields are dropped. @param {SectionId} sec @param {Fields} fields */
export function saveFields(sec, fields) {
  const { weapon: _w, cls: _c, ...rest } = fields;
  sync.save(sec, rest);
}

/** The full address of a link to one section. @param {SectionId} sec */
export const linkTo = sec => `${location.origin}${location.pathname}#${sync.link(sec)}`;
