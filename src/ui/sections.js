// @ts-check
// The collapsible sections: which are open, remembered per viewer, and opening one from code.
//
// Every section starts closed. The viewer's explicit choice per section (open or closed) is saved and
// wins on a plain load. Without a saved choice, data in the link / address bar (non-default fields or
// its own weapon) opens the section. A link with a destination opens only that section, closes the
// rest, and saves that. Toggles, and opens made by the page on the viewer's behalf (openSection), save
// that section's choice.

/** Hash prefix → the section's <details> id. */
export const SECTIONS = /** @type {const} */ ({ r: 'ranges', g: 'calculator', a: 'advisor', p: 'planner', v: 'grader' });

const KEY = 'sections';
const OLD_KEYS = ['openSections', 'closedSections'];   // not migrated: their defaults were different
const byId = (/** @type {string} */ id) => /** @type {HTMLDetailsElement} */ (document.getElementById(id));

/** @typedef {Record<string, 'open' | 'closed'>} Choices the viewer's explicit choice per section id */

/** The saved choices from what storage held (null: nothing). Anything unreadable means none. @param {string | null} raw @returns {Choices} */
export function readChoices(raw) {
  /** @type {Choices} */ const out = {};
  if (raw === null) return out;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    for (const id of /** @type {string[]} */ (Object.values(SECTIONS))) if (v[id] === 'open' || v[id] === 'closed') out[id] = v[id];
  } catch { /* unreadable: none */ }
  return out;
}

/**
 * Which sections open on load, and whether the result replaces the viewer's saved choices. A link with a
 * destination opens only that section (every other one is closed) and saves that. Otherwise a saved
 * choice wins, and data in the link or address bar opens a section only when it has no saved choice.
 * @param {Choices} choices
 * @param {{target?: string, targets?: string[], sections?: Record<string, unknown>, overrides?: Record<string, unknown>}} decoded the decoded link
 * @returns {{open: string[], save: Choices | null}}
 */
export function initialOpen(choices, decoded) {
  const entries = /** @type {[string, string][]} */ (Object.entries(SECTIONS));
  const named = decoded.targets ?? (decoded.target ? [decoded.target] : []);   // a v1 link can name several
  if (named.length) {
    const open = entries.filter(([p]) => named.includes(p)).map(([, id]) => id);
    if (open.length) return { open, save: Object.fromEntries(entries.map(([, id]) => [id, open.includes(id) ? 'open' : 'closed'])) };
  }
  const open = entries.filter(([p, id]) => (choices[id] ? choices[id] === 'open' : !!decoded.sections?.[p] || !!decoded.overrides?.[p])).map(([, id]) => id);
  return { open, save: null };
}

/** The choices after the viewer opened or closed one section; the others are untouched. @param {Choices} choices @param {string} id @param {boolean} open @returns {Choices} */
export const choose = (choices, id, open) => ({ ...choices, [id]: open ? 'open' : 'closed' });

/** @type {Choices} */
let choices = {};
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(choices)); } catch { /* storage unavailable */ } };

/**
 * Sets each section open or closed per `initialOpen`, then remembers later toggles. Storage failures
 * are fine (a per-viewer convenience). The linked section scrolls into view.
 * @param {Parameters<typeof initialOpen>[1]} decoded
 */
export function setupSections(decoded) {
  const ids = Object.values(SECTIONS);
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k);
    choices = readChoices(localStorage.getItem(KEY));
  } catch { choices = {}; }
  const { open, save } = initialOpen(choices, decoded);
  if (save) { choices = save; persist(); }
  for (const id of ids) {
    const details = byId(id);
    const want = open.includes(id);
    // The page sets these at load, not the viewer: the toggle this fires must not be saved.
    if (details.open !== want) { details.dataset.quiet = '1'; details.open = want; }
    details.addEventListener('toggle', () => {
      if (details.dataset.quiet) { delete details.dataset.quiet; return; }
      choices = choose(choices, id, details.open);
      persist();
    });
  }
  if (save) scrollToSection(byId(open[0]));   // the first, in page order
}

/** Opens a section from code and scrolls to it. The viewer clicked to go there, so the open is saved. @param {keyof typeof SECTIONS} prefix */
export function openSection(prefix) {
  const details = byId(SECTIONS[prefix]);
  details.open = true;                 // (a closed one fires toggle, which saves it)
  choices = choose(choices, SECTIONS[prefix], true);
  persist();
  scrollToSection(details);
}

/** Where to scroll so a section's top sits just under the sticky bar. @param {number} top its top in the document @param {number} navHeight @param {number} [gap] */
export const scrollTarget = (top, navHeight, gap = 8) => Math.max(0, Math.round(top - navHeight - gap));

/** Scrolls a section to just under the sticky nav; smooth unless the viewer asked for reduced motion. @param {HTMLElement} details */
export function scrollToSection(details) {
  const nav = document.querySelector('.site-nav');
  const top = details.getBoundingClientRect().top + window.scrollY;
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: scrollTarget(top, nav ? /** @type {HTMLElement} */ (nav).offsetHeight : 0), behavior: reduced ? 'auto' : 'smooth' });
}
