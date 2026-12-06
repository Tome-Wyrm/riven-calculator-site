// @ts-check
// The section nav: a click on a nav link (or an intro shortcut with data-section) opens that section
// and scrolls to it below the sticky bar. A plain click must not follow the link: the hash would
// change, and the page reloads on a hash it did not write (watchHash in hash.js).

import { openSection, SECTIONS } from './sections.js';

/**
 * Which section the viewer is in: the index of the last section whose top has reached the bar (with a
 * little slack), or the last one when the page is scrolled to its end; -1 above the first. A page at the
 * very top marks nothing (on a zoomed page the closed sections can all sit under the bar). The last
 * section needs its heading at the bar (no slack), or the page scrolled to the end with that section open.
 * @param {number[]} tops each section's top in the viewport, in page order @param {number} navBottom @param {boolean} atPageBottom
 * @param {boolean} [scrolled]  the page has been scrolled down at all  @param {boolean} [lastOpen]  the last section is open
 */
export function activeSection(tops, navBottom, atPageBottom, scrolled = true, lastOpen = true) {
  if (!tops.length || !scrolled) return -1;
  const last = tops.length - 1;
  if (atPageBottom && lastOpen) return last;
  let at = -1;
  tops.forEach((t, i) => { if (t <= navBottom + (i === last ? 0 : 24)) at = i; });
  return at;
}

/**
 * Whether the page is scrolled to its end. A page that cannot scroll, or sits at the top, is not "at the
 * bottom" (so the last section is not marked when everything is closed).
 * @param {number} scrollY @param {number} viewportHeight @param {number} scrollHeight
 */
export function atBottom(scrollY, viewportHeight, scrollHeight) {
  return scrollHeight > viewportHeight + 2 && scrollY > 0 && viewportHeight + scrollY >= scrollHeight - 2;
}

/**
 * Whether the sideways-scrolling strip hides links past its left or right edge.
 * @param {number} scrollLeft @param {number} clientWidth @param {number} scrollWidth @returns {{left: boolean, right: boolean}}
 */
export function overflowCue(scrollLeft, clientWidth, scrollWidth) {
  return { left: scrollLeft > 1, right: scrollLeft + clientWidth < scrollWidth - 1 };
}

/**
 * Whether the bar is too tall to stay pinned: on a short or zoomed-in window it would cover most of the
 * view, and the page below (and the bar's own lower rows) could not be scrolled to or tabbed through.
 * @param {number} navHeight @param {number} viewportHeight
 */
export function navTooTall(navHeight, viewportHeight) {
  return navHeight > viewportHeight * 0.4;
}

/** Sets --nav-h to the sticky bar's height, for the scroll margins in style.css; a too-tall bar stops sticking (and counts as 0). */
function measure() {
  const nav = /** @type {HTMLElement | null} */ (document.querySelector('.site-nav'));
  if (!nav) return;
  const tall = navTooTall(nav.offsetHeight, window.innerHeight);
  nav.classList.toggle('nav-static', tall);
  document.documentElement.style.setProperty('--nav-h', tall ? '0px' : `${nav.offsetHeight}px`);
}

/** Shows or hides a sideways-scrolling strip's edge cues (classes on its wrapper). @param {HTMLElement} strip */
function updateCue(strip) {
  const cue = overflowCue(strip.scrollLeft, strip.clientWidth, strip.scrollWidth);
  strip.parentElement?.classList.toggle('cue-left', cue.left);
  strip.parentElement?.classList.toggle('cue-right', cue.right);
}

/** Scrolls a strip sideways, by hand, until one item shows. (scrollIntoView would move the page too.) @param {HTMLElement} strip @param {HTMLElement} item */
function showInStrip(strip, item) {
  if (item.offsetLeft < strip.scrollLeft) strip.scrollLeft = item.offsetLeft - 8;
  else if (item.offsetLeft + item.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = item.offsetLeft + item.offsetWidth - strip.clientWidth + 8;
}

/** The section a nav click chose, kept marked until the viewer next scrolls (wheel, touch or keys). @type {number} */
let held = -1;
/** The last marked section, so the strip is only moved when it changes (not on every scroll of the strip). */
let shown = -2;

/** Marks the link of the section in view and keeps it visible in the strip; shows the overflow cues. */
function highlight() {
  const nav = /** @type {HTMLElement | null} */ (document.querySelector('.site-nav'));
  const strip = /** @type {HTMLElement | null} */ (document.querySelector('.nav-strip'));   // (also a .strip)
  if (!nav || !strip) return;
  const prefixes = /** @type {(keyof typeof SECTIONS)[]} */ (Object.keys(SECTIONS));
  const tops = prefixes.map(p => /** @type {HTMLElement} */ (document.getElementById(SECTIONS[p])).getBoundingClientRect().top);
  const root = document.documentElement;
  const at = held >= 0 ? held : activeSection(tops, nav.getBoundingClientRect().bottom, atBottom(window.scrollY, window.innerHeight, root.scrollHeight), window.scrollY > 0, /** @type {HTMLDetailsElement} */ (document.getElementById(SECTIONS[prefixes[prefixes.length - 1]])).open);
  for (const a of /** @type {HTMLElement[]} */ ([...strip.querySelectorAll('a[data-section]')])) {
    if (a.dataset.section === prefixes[at]) {
      a.setAttribute('aria-current', 'location');
      if (at !== shown) showInStrip(strip, a);
    } else a.removeAttribute('aria-current');
  }
  shown = at;
  for (const s of /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.strip')])) updateCue(s);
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
  // The bar's height changes when a help text opens in it or its rows wrap differently.
  const bar = document.querySelector('.site-nav');
  for (const t of ['toggle', 'focusin', 'click']) bar?.addEventListener(t, () => setTimeout(measure, 0), true);
  window.addEventListener('scroll', later);
  for (const t of ['wheel', 'touchmove', 'keydown']) window.addEventListener(t, () => { if (held >= 0) { held = -1; later(); } }, { passive: true });
  document.addEventListener('toggle', later, true);   // a section opening or closing moves the others
  // Every sideways strip updates its cue as it scrolls. A focused item that sticks out is brought in
  // horizontally by the browser's own focus scroll; the cue follows.
  for (const s of document.querySelectorAll('.strip')) { s.addEventListener('scroll', later); s.addEventListener('focusin', later); }
  document.addEventListener('click', e => {
    const link = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest?.('[data-section]'));
    const prefix = link?.dataset.section;
    if (!link || !prefix || !(prefix in SECTIONS)) return;
    // Modified clicks keep their meaning (a new tab or window); only a plain click is ours.
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const key = /** @type {keyof typeof SECTIONS} */ (prefix);
    openSection(key);
    held = Object.keys(SECTIONS).indexOf(key);
    later();
    /** @type {HTMLElement | null} */ (document.getElementById(SECTIONS[key])?.querySelector('summary'))?.focus({ preventScroll: true });
  });
}
