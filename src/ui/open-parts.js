// @ts-check
// The sub-sections inside a section (Damage analysis, "Show all N cases", the model's settings…): which
// ones the viewer left open, remembered across redraws and reloads. Each starts closed; storage failing
// only means they start closed again (a per-viewer convenience, like the sections themselves).

const KEY = 'openParts';

/** The open keys from what storage held; anything unreadable means none. @param {string | null} raw @returns {Set<string>} */
export function readParts(raw) {
  try {
    const v = JSON.parse(raw ?? '[]');
    return new Set(Array.isArray(v) ? v.filter(k => typeof k === 'string') : []);
  } catch { return new Set(); }
}

/** @type {Set<string> | null} */
let open = null;
const parts = () => {
  if (!open) { try { open = readParts(localStorage.getItem(KEY)); } catch { open = new Set(); } }
  return open;
};

/** Whether the sub-section `key` was left open. @param {string} key */
export const isOpen = key => parts().has(key);

/** Remembers that `key` is open or closed. @param {string} key @param {boolean} on */
export function setOpen(key, on) {
  const p = parts();
  if (p.has(key) === on) return;
  if (on) p.add(key); else p.delete(key);
  try { localStorage.setItem(KEY, JSON.stringify([...p])); } catch { /* storage unavailable */ }
}
