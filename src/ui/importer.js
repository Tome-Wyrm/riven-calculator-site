// @ts-check
// Inventory import: grades every riven in a WFHelper/game inventory JSON or an AlecaFrame
// lastData.dat, using the exact rolls stored in each riven's fingerprint. Everything is read in
// the browser; the file never leaves the machine (only the rivens it read, and only if the viewer
// presses "Send anonymously" on the share offer, src/ui/share.js).

import { STAT_BY_ID } from '../data/stats.js';
import { displayValue, format, letterGrade, shapeFor } from '../engine.js';
import { extractRivens, readInventoryFile, unwrapInventory } from '../import.js';
import { el, helpTip, statName, tableWrap } from './dom.js';
import { loadIntoGrader } from './grader.js';
import { offerShare } from './share.js';
import { inputs } from './inputs.js';
import { refreshTables } from './table-scroll.js';
import { averageScore, importedScore } from '../ui-math.js';

/** @typedef {import('../import.js').ImportedRiven} ImportedRiven */
/** @typedef {import('../import.js').ImportedStat} ImportedStat */

const signed = (/** @type {number} */ x) => `${x < 0 ? '-' : '+'}${Math.abs(x).toFixed(1)}`;

/** @type {HTMLElement} */
let root;
/** The results. An error never clears them: the last good import stays under the message. @type {HTMLElement} */
let out;
/** The message above the results: reading, or what went wrong and what to do. @type {HTMLElement} */
let msg;

/** @param {string} text @param {string} [cls] */
const say = (text, cls = 'note') => msg.replaceChildren(el('p', { class: cls }, [text]));

/**
 * Display text and grade for each stat, at the riven's own rank.
 * @param {ImportedRiven} r @param {ImportedStat[]} stats
 */
function describe(r, stats) {
  const shape = shapeFor(stats.filter(s => s.sign === '+').length, stats.filter(s => s.sign === '-').length);
  return stats.map(s => {
    const stat = s.statId ? STAT_BY_ID[s.statId] : null;
    const score = importedScore(s.u, s.sign);
    if (!stat || !r.cls || !shape || stat.b[r.cls] === undefined) {
      return { s, stat, text: `${s.sign}? ${s.tag}`, score, value: null };
    }
    const value = displayValue(stat, r.cls, shape, s.sign, s.u, r.rank);
    return { s, stat, text: `${format(stat, value)} ${statName(stat, r.cls)}`, score, value };
  });
}

/** @param {ImportedRiven[]} rivens @param {number} veiled */
function showRivens(rivens, veiled) {
  const graded = rivens.map(r => {
    const stats = describe(r, r.stats);
    // Overall grade as the grader gives it: every stat, the curse scored by size.
    const avg = averageScore(stats.map(d => d.score)) ?? -Infinity;
    return { r, stats, avg };
  }).sort((a, b) => b.avg - a.avg);

  const statList = (/** @type {ReturnType<typeof describe>} */ stats) => el('ul', { class: 'stat-list' }, stats.map(d =>
    el('li', { class: d.s.sign === '+' ? 'pos-text' : 'neg-text' }, [
      `${d.text} `, el('b', { class: 'grade' }, [letterGrade(d.score)]), ` (${signed(d.score)}%)`])));

  const rows = graded.map(({ r, stats, avg }) => {
    const load = el('button', { type: 'button', class: 'copy-link' }, ['Open in grader']);
    load.addEventListener('click', () => {
      inputs.openedInGrader();   // show the grader's rows (the import stays here for when you come back)
      loadIntoGrader({
      weapon: r.knownWeapon ? r.weapon : '',
      cls: r.cls ?? 'rifle',
      rank: r.rank,
      rows: stats.filter(d => d.stat && d.value !== null)
        .map(d => ({ statId: /** @type {any} */ (d.stat).id, value: (/** @type {number} */ (d.value)).toFixed(d.stat?.unit === 'mult' ? 2 : 1) })),
      });
    });
    const info = [`rank ${r.rank}`, r.mr ? `MR ${r.mr}` : '', `${r.rerolls} reroll${r.rerolls === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
    const cells = [
      el('th', { scope: 'row' }, [r.weapon, el('span', { class: 'sub' }, [info])]),
      el('td', {}, [statList(stats), ...(r.pending
        ? [el('span', { class: 'sub' }, ['Pending cycle (not yet accepted):']), statList(describe(r, r.pending))]
        : [])]),
      el('td', { class: 'grade' }, [Number.isFinite(avg) ? `${letterGrade(avg)} (${signed(avg)}%)` : '—']),
      el('td', {}, [load]),
    ];
    return el('tr', {}, cells);
  });

  const unknown = graded.filter(g => !g.r.knownWeapon || g.stats.some(d => !d.stat)).length;
  const notes = [el('p', { class: 'summary' }, [
    `${rivens.length} riven${rivens.length === 1 ? '' : 's'}` + (veiled ? ` (+${veiled} veiled)` : '') + ', best average first. Grades use the exact rolls, so no rounding.'])];
  if (unknown) notes.push(el('p', { class: 'note warn' }, [`${unknown} riven(s) have a weapon or stat this site doesn't recognise yet.`]));
  const head = el('thead', {}, [el('tr', {}, ['Riven', 'Stats', 'Average', ''].map(h => el('th', { scope: 'col' }, [h])))]);
  msg.replaceChildren();
  out.replaceChildren(...notes, tableWrap([el('table', { class: 'ranges imports' }, [head, el('tbody', {}, rows)])]));
  // Only the rivens read (weapon, rank, cycles, exact rolls), never the inventory itself.
  offerShare({
    kind: 'import',
    summary: `${rivens.length} riven${rivens.length === 1 ? '' : 's'}: ${rivens.slice(0, 5).map(r => r.weapon).join(', ')}${rivens.length > 5 ? ', …' : ''}`,
    data: () => ({
      rivens: rivens.map(r => ({
        weapon: r.weapon, cls: r.cls, rank: r.rank, rerolls: r.rerolls, mr: r.mr,
        stats: r.stats.map(s => ({ tag: s.tag, statId: s.statId, sign: s.sign, u: s.u })),
        ...(r.pending ? { pending: r.pending.map(s => ({ tag: s.tag, statId: s.statId, sign: s.sign, u: s.u })) } : {}),
      })),
      page: location.origin + location.pathname,
    }),
  });
}

/** @param {any} inventory */
function useInventory(inventory) {
  const { rivens, veiled } = extractRivens(inventory);
  if (!rivens.length) {
    say(`No unveiled rivens found${veiled ? ` (${veiled} still veiled)` : ''}. A veiled riven has no stats yet: unveil it in the game, export again, and choose the file again.`, 'note warn');
    return;
  }
  showRivens(rivens, veiled);
}

/** @param {unknown} err */
const fail = err => say(`${err instanceof Error ? err.message : String(err)} Choose another file or paste the JSON below.`, 'note warn');

/** @param {HTMLElement} container */
export function mountImporter(container) {
  root = container;
  const file = /** @type {HTMLInputElement} */ (el('input', { type: 'file', accept: '.json,.dat,.txt', 'aria-label': 'Inventory file' }));
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    say(`Reading ${f.name}…`);
    try { useInventory(await readInventoryFile(await f.arrayBuffer())); } catch (e) { fail(e); }
    file.value = '';   // so the same file can be chosen again after fixing it
    refreshTables();
  });
  const paste = /** @type {HTMLTextAreaElement} */ (el('textarea', {
    class: 'paste', rows: '3', placeholder: '…or paste inventory JSON here', 'aria-label': 'Inventory JSON',
  }));
  paste.addEventListener('input', () => {
    if (!paste.value.trim()) return;
    const inv = unwrapInventory(paste.value) ?? unwrapInventory(`{"Upgrades":[${paste.value.trim().replace(/,\s*$/, '')}]}`);
    if (inv) useInventory(inv); else say('That doesn’t look like inventory JSON (or a list of its Upgrades entries). Paste the whole text, or choose the file instead.', 'note warn');
  });
  msg = el('div', { 'aria-live': 'polite' });
  out = el('div');
  root.replaceChildren(
    el('h3', {}, ['Import your whole inventory']),
    el('p', { class: 'note' }, [
      'This grades every unveiled riven in your inventory at once, using the exact rolls the game stored. ',
      'To grade a single riven, use Screenshot or Manual instead.']),
    el('p', { class: 'note' }, [
      'Use a WFHelper inventory export or game inventory JSON, or AlecaFrame’s lastData.dat (in %LOCALAPPDATA%\\AlecaFrame).']),
    el('div', { class: 'controls' }, [el('label', { class: 'field' }, [el('span', {}, ['File']), file])]),
    paste,
    el('p', { class: 'note import-privacy' }, [
      'Your file is read in your browser and is not uploaded. ',
      helpTip('import-privacy', 'what leaves your browser', [
        el('p', {}, ['The file is opened and read in your browser. It is not uploaded, and nothing is downloaded to read it (AlecaFrame files are decrypted in your browser too).']),
        el('p', {}, ['After an import, a small card offers to send the rivens it read as test data. It sends nothing unless you press "Send anonymously". Then only the rivens go to the site’s Discord: each one’s weapon, rank, rerolls, mastery requirement and exact rolls, plus this page’s address. The file itself and the rest of your inventory do not. "Don’t ask again" turns the card off (it remembers that in your browser).']),
      ])]),
    msg,
    out);
}
