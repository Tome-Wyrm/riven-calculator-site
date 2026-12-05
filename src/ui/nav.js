// @ts-check
// The section nav: a click on a nav link (or an intro shortcut with data-section) opens that section
// and scrolls to it below the sticky bar. A plain click must not follow the link: the hash would
// change, and the page reloads on a hash it did not write (watchHash in hash.js).

import { openSection, SECTIONS } from './sections.js';

/** Sets --nav-h to the sticky bar's height, for the scroll margins in style.css. */
function measure() {
  const nav = /** @type {HTMLElement | null} */ (document.querySelector('.site-nav'));
  if (nav) document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight}px`);
}

/** Once, at load. */
export function setupNav() {
  measure();
  window.addEventListener('resize', measure);
  document.addEventListener('click', e => {
    const link = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest?.('[data-section]'));
    const prefix = link?.dataset.section;
    if (!link || !prefix || !(prefix in SECTIONS)) return;
    // Modified clicks keep their meaning (a new tab or window); only a plain click is ours.
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const key = /** @type {keyof typeof SECTIONS} */ (prefix);
    openSection(key);
    /** @type {HTMLElement | null} */ (document.getElementById(SECTIONS[key])?.querySelector('summary'))?.focus({ preventScroll: true });
  });
}
