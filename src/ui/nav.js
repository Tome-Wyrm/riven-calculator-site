// @ts-check
// The section nav: a click on a nav link (or an intro shortcut with data-section) opens that section
// and scrolls to it below the sticky bar. A plain click must not follow the link: the hash would
// change, and the page reloads on a hash it did not write (watchHash in hash.js).

import { openSection, SECTIONS } from './sections.js';

/**
 * Which section the viewer is in: the index of the last section whose top has reached the bar (with a
 * little slack), or the last one when the page is scrolled to its end; -1 above the first.
 * @param {number[]} tops each section's top in the viewport, in page order @param {number} navBottom @param {boolean} atPageBottom
 */
export function activeSection(tops, navBottom, atPageBottom) {
  if (!tops.length) return -1;
  if (atPageBottom) return tops.length - 1;
  let at = -1;
  tops.forEach((t, i) => { if (t <= navBottom + 24) at = i; });
  return at;
}

/**
 * Whether the sideways-scrolling strip hides links past its left or right edge.
 * @param {number} scrollLeft @param {number} clientWidth @param {number} scrollWidth @returns {{left: boolean, right: boolean}}
 */
export function overflowCue(scrollLeft, clientWidth, scrollWidth) {
  return { left: scrollLeft > 1, right: scrollLeft + clientWidth < scrollWidth - 1 };
}

/** Sets --nav-h to the sticky bar's height, for the scroll margins in style.css. */
function measure() {
  const nav = /** @type {HTMLElement | null} */ (document.querySelector('.site-nav'));
  if (nav) document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight}px`);
}

/** Marks the link of the section in view and keeps it visible in the strip; shows the overflow cues. */
function highlight() {
  const nav = /** @type {HTMLElement | null} */ (document.querySelector('.site-nav'));
  const strip = /** @type {HTMLElement | null} */ (document.querySelector('.nav-strip'));
  if (!nav || !strip) return;
  const prefixes = /** @type {(keyof typeof SECTIONS)[]} */ (Object.keys(SECTIONS));
  const tops = prefixes.map(p => /** @type {HTMLElement} */ (document.getElementById(SECTIONS[p])).getBoundingClientRect().top);
  const root = document.documentElement;
  const at = activeSection(tops, nav.getBoundingClientRect().bottom, window.innerHeight + window.scrollY >= root.scrollHeight - 2);
  for (const a of /** @type {HTMLElement[]} */ ([...strip.querySelectorAll('a[data-section]')])) {
    if (a.dataset.section === prefixes[at]) {
      a.setAttribute('aria-current', 'location');
      // Follow it in the strip by hand (scrollIntoView would move the page too).
      if (a.offsetLeft < strip.scrollLeft) strip.scrollLeft = a.offsetLeft - 8;
      else if (a.offsetLeft + a.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = a.offsetLeft + a.offsetWidth - strip.clientWidth + 8;
    } else a.removeAttribute('aria-current');
  }
  const cue = overflowCue(strip.scrollLeft, strip.clientWidth, strip.scrollWidth);
  strip.parentElement?.classList.toggle('cue-left', cue.left);
  strip.parentElement?.classList.toggle('cue-right', cue.right);
}

/** Once, at load. */
export function setupNav() {
  measure();
  highlight();
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; highlight(); });
  };
  window.addEventListener('resize', () => { measure(); later(); });
  window.addEventListener('scroll', later);
  document.addEventListener('toggle', later, true);   // a section opening or closing moves the others
  document.querySelector('.nav-strip')?.addEventListener('scroll', later);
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
