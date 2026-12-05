// @ts-check
// Wide tables scroll sideways inside .table-wrap, whose scrollbar sits under the table: on a tall table
// that is off-screen. For each table that overflows this adds (a) a thin proxy scrollbar that stays at the
// bottom of the window while the table is on screen, kept in step with the table, and (b) the same ‹ ›
// edge cues as the nav. One document-level hook, no observers: it runs (rAF-throttled) on scroll, resize,
// a section opening and any click, key or change, which is when the page re-renders its tables.

import { overflowCue } from './nav.js';

/**
 * What a table's proxy scrollbar should do.
 * @param {number} scrollWidth the table's full width @param {number} clientWidth what shows
 * @param {number} top the table box's top in the viewport @param {number} bottom its bottom @param {number} viewportHeight
 * @returns {{overflowing: boolean, width: number, visible: boolean}} `visible`: the table is on screen but its own bar (at its bottom) is not
 */
export function proxyState(scrollWidth, clientWidth, top, bottom, viewportHeight) {
  const overflowing = scrollWidth > clientWidth + 1;
  return { overflowing, width: scrollWidth, visible: overflowing && top < viewportHeight && bottom > viewportHeight };
}

/** Adds the cue wrapper and the proxy around one .table-wrap, once. @param {HTMLElement} wrap */
function adopt(wrap) {
  const cues = document.createElement('div');
  cues.className = 'strip-wrap';
  wrap.replaceWith(cues);
  cues.append(wrap);
  const proxy = document.createElement('div');
  proxy.className = 'scroll-proxy';
  proxy.hidden = true;
  proxy.append(document.createElement('div'));
  cues.after(proxy);
  // Each side copies the other's position; setting an equal value fires nothing, so this cannot loop.
  proxy.addEventListener('scroll', () => { if (wrap.scrollLeft !== proxy.scrollLeft) wrap.scrollLeft = proxy.scrollLeft; });
  wrap.addEventListener('scroll', () => { if (proxy.scrollLeft !== wrap.scrollLeft) proxy.scrollLeft = wrap.scrollLeft; refresh(); });
  wrap.dataset.proxied = '1';
}

function refresh() {
  for (const w of /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.table-wrap')])) if (!w.dataset.proxied) adopt(w);
  for (const p of /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.scroll-proxy')])) {
    const cues = /** @type {HTMLElement | null} */ (p.previousElementSibling);
    const wrap = /** @type {HTMLElement | null} */ (cues?.firstElementChild ?? null);
    if (!cues || !wrap?.classList.contains('table-wrap')) { p.remove(); continue; }   // its table was replaced
    const r = wrap.getBoundingClientRect();
    const st = proxyState(wrap.scrollWidth, wrap.clientWidth, r.top, r.bottom, window.innerHeight);
    p.hidden = !st.overflowing;
    /** @type {HTMLElement} */ (p.firstElementChild).style.width = `${st.width}px`;
    p.style.visibility = st.visible ? 'visible' : 'hidden';   // (kept in the layout, so nothing jumps)
    const cue = overflowCue(wrap.scrollLeft, wrap.clientWidth, wrap.scrollWidth);
    cues.classList.toggle('cue-left', cue.left);
    cues.classList.toggle('cue-right', cue.right);
  }
}

let queued = false;
function later() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; refresh(); });
}

/** For results that arrive without an event (OCR, the importer, worker output): re-check the tables soon. */
export function refreshTables() { later(); setTimeout(later, 400); }

/** Once, at load. */
export function setupTableScroll() {
  const soon = () => { later(); setTimeout(later, 400); };   // (a render that finishes a moment after the event)
  window.addEventListener('scroll', later);
  window.addEventListener('resize', later);
  document.addEventListener('toggle', soon, true);
  for (const type of ['click', 'change', 'input', 'keyup']) document.addEventListener(type, soon, true);
  soon();
}
