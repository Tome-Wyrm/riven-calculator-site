// @ts-check
// The collapsible sections: which are open, remembered per viewer, and opening one from code.

/** Hash prefix → the section's <details> id. */
export const SECTIONS = /** @type {const} */ ({ r: 'ranges', g: 'calculator', a: 'advisor', p: 'planner', v: 'grader' });

const CLOSED_KEY = 'closedSections';
const byId = (/** @type {string} */ id) => /** @type {HTMLDetailsElement} */ (document.getElementById(id));

/** On a first visit (nothing stored yet) Recommended rolls starts closed; the rest start open. */
export const FIRST_VISIT_CLOSED = Object.freeze([SECTIONS.a]);

/**
 * The remembered closed sections from what storage held (null when nothing was stored, or storage failed).
 * Once the viewer has toggled anything, their own list (even an empty one) wins over the default.
 * @param {string | null} raw @returns {string[]}
 */
export function readClosed(raw) {
  if (raw === null) return [...FIRST_VISIT_CLOSED];
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [...FIRST_VISIT_CLOSED]; } catch { return [...FIRST_VISIT_CLOSED]; }
}

/**
 * Whether a section starts open: the linked one always, the rest unless the viewer closed them.
 * @param {string} id @param {readonly string[]} closed @param {string | undefined} linked
 */
export const startsOpen = (id, closed, linked) => id === linked || !closed.includes(id);

/**
 * The remembered list after the viewer opened or closed one section. Only that section changes: a
 * section the page opened (a link, a button) stays remembered as the viewer left it.
 * @param {readonly string[]} closed @param {string} id @param {boolean} open
 */
export const toggled = (closed, id, open) => (open ? closed.filter(x => x !== id) : closed.includes(id) ? [...closed] : [...closed, id]);

/**
 * Opens every section except those the viewer closed last time (a per-viewer convenience, so storage
 * failures are fine). The linked section (`target`, a hash prefix) opens and scrolls into view, without
 * being remembered as open.
 * @param {keyof typeof SECTIONS | undefined} target
 */
export function setupSections(target) {
  const ids = Object.values(SECTIONS);
  /** @type {string[]} */
  let closed = readClosed(null);
  try { closed = readClosed(localStorage.getItem(CLOSED_KEY)); } catch { /* storage unavailable */ }
  const linked = target ? SECTIONS[target] : undefined;
  for (const id of ids) {
    const details = byId(id);
    const want = startsOpen(id, closed, linked);
    // The page sets these, not the viewer: the toggle this fires must not be remembered.
    if (details.open !== want) { details.dataset.quiet = '1'; details.open = want; }
    details.addEventListener('toggle', () => {
      if (details.dataset.quiet) { delete details.dataset.quiet; return; }
      closed = toggled(closed, id, details.open);
      try { localStorage.setItem(CLOSED_KEY, JSON.stringify(closed)); } catch { /* storage unavailable */ }
    });
  }
  if (linked) byId(linked).scrollIntoView();
}

/** Opens a section from code without changing what is remembered, and scrolls to it. @param {keyof typeof SECTIONS} prefix */
export function openSection(prefix) {
  const details = byId(SECTIONS[prefix]);
  if (!details.open) { details.dataset.quiet = '1'; details.open = true; }
  details.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
