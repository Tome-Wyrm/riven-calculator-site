// @ts-check
// The collapsible sections: which are open, remembered per viewer, and opening one from code.

/** Hash prefix → the section's <details> id. */
export const SECTIONS = /** @type {const} */ ({ r: 'ranges', g: 'calculator', a: 'advisor', p: 'planner', v: 'grader' });

const CLOSED_KEY = 'closedSections';
const byId = (/** @type {string} */ id) => /** @type {HTMLDetailsElement} */ (document.getElementById(id));

/**
 * Opens every section except those the viewer closed last time (a per-viewer convenience, so storage
 * failures are fine). The linked section (`target`, a hash prefix) opens and scrolls into view.
 * @param {keyof typeof SECTIONS | undefined} target
 */
export function setupSections(target) {
  const ids = Object.values(SECTIONS);
  /** @type {string[]} */
  let closed = [];
  try { closed = JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]'); } catch { /* storage unavailable */ }
  const linked = target ? SECTIONS[target] : undefined;
  for (const id of ids) {
    const details = byId(id);
    details.open = id === linked || !closed.includes(id);
    details.addEventListener('toggle', () => {
      // An opening made by the page (openSection) is not the viewer's choice: it must not be remembered.
      if (details.dataset.quiet) { delete details.dataset.quiet; return; }
      closed = ids.filter(s => !byId(s).open);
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
