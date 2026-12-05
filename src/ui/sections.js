// @ts-check
// The collapsible sections: which are open, remembered per viewer, and opening one from code.
//
// Every section starts closed. On a plain load a section opens if the viewer saved it open, or if the
// link / address bar carries data for it (non-default fields or its own weapon). A link with a
// destination opens only that section and saves it as the viewer's state. The viewer's toggles, and
// opens made by the page on their behalf (openSection), are saved one section at a time.

/** Hash prefix → the section's <details> id. */
export const SECTIONS = /** @type {const} */ ({ r: 'ranges', g: 'calculator', a: 'advisor', p: 'planner', v: 'grader' });

const OPEN_KEY = 'openSections';
const OLD_KEY = 'closedSections';
const byId = (/** @type {string} */ id) => /** @type {HTMLDetailsElement} */ (document.getElementById(id));

/** The saved open sections from what storage held (null: nothing). Anything unreadable means none. @param {string | null} raw @returns {string[]} */
export function readOpen(raw) {
  if (raw === null) return [];
  try {
    const v = JSON.parse(raw);
    const known = /** @type {string[]} */ (Object.values(SECTIONS));
    return Array.isArray(v) ? v.filter(x => known.includes(x)) : [];
  } catch { return []; }
}

/**
 * Which sections open on load (ids, in page order).
 * @param {readonly string[]} saved the viewer's saved open sections
 * @param {{target?: string, sections?: Record<string, unknown>, overrides?: Record<string, unknown>}} decoded the decoded link
 * @returns {{open: string[], save: boolean}} `save`: the result replaces the viewer's saved state (a link with a destination)
 */
export function initialOpen(saved, decoded) {
  const entries = /** @type {[string, string][]} */ (Object.entries(SECTIONS));
  const target = decoded.target ? /** @type {Record<string, string>} */ (SECTIONS)[decoded.target] : undefined;
  if (target) return { open: [target], save: true };
  return { open: entries.filter(([p, id]) => saved.includes(id) || !!decoded.sections?.[p] || !!decoded.overrides?.[p]).map(([, id]) => id), save: false };
}

/**
 * The saved list after one section was opened or closed; the others are untouched.
 * @param {readonly string[]} saved @param {string} id @param {boolean} open
 */
export const toggled = (saved, id, open) => (open ? (saved.includes(id) ? [...saved] : [...saved, id]) : saved.filter(x => x !== id));

/** @type {string[]} */
let saved = [];
const persist = () => { try { localStorage.setItem(OPEN_KEY, JSON.stringify(saved)); } catch { /* storage unavailable */ } };

/**
 * Sets each section open or closed per `initialOpen`, then remembers later toggles. Storage failures
 * are fine (a per-viewer convenience). The linked section scrolls into view.
 * @param {Parameters<typeof initialOpen>[1]} decoded
 */
export function setupSections(decoded) {
  const ids = Object.values(SECTIONS);
  try { localStorage.removeItem(OLD_KEY); } catch { /* storage unavailable */ }   // the old key defaulted to open: not migrated
  try { saved = readOpen(localStorage.getItem(OPEN_KEY)); } catch { saved = []; }
  const { open, save } = initialOpen(saved, decoded);
  if (save) { saved = [...open]; persist(); }
  for (const id of ids) {
    const details = byId(id);
    const want = open.includes(id);
    // The page sets these at load, not the viewer: the toggle this fires must not be saved again.
    if (details.open !== want) { details.dataset.quiet = '1'; details.open = want; }
    details.addEventListener('toggle', () => {
      if (details.dataset.quiet) { delete details.dataset.quiet; return; }
      saved = toggled(saved, id, details.open);
      persist();
    });
  }
  if (save) byId(open[0]).scrollIntoView();
}

/** Opens a section from code and scrolls to it. The viewer clicked to go there, so the open is saved. @param {keyof typeof SECTIONS} prefix */
export function openSection(prefix) {
  const details = byId(SECTIONS[prefix]);
  details.open = true;                 // (a closed one fires toggle, which saves it)
  saved = toggled(saved, SECTIONS[prefix], true);
  persist();
  details.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
