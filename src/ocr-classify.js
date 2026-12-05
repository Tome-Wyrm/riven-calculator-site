// @ts-check
// Sorts a screenshot into "a standard riven card" or one of the odd kinds, with the reason, from
// what the reader saw: its text, how many stats it parsed, whether a weapon came out, and the
// image's size. For the review tool, so the plain cards can be skimmed and the odd ones looked at.
// Measured on 94 hand-reviewed images and the 56 other-grader images the reviewer listed:
// "other-grader" matched all 56; "wide" is only a hint (13 of 79 wide images were single cards).

/** @typedef {'other-grader' | 'few-stats' | 'cropped' | 'wide' | 'standard'} Kind */

/** A grading bot's panel line ("Grade: B+ (+2.2%)"); a card with one beside it has two or more. */
const GRADE_LINE = /^\W{0,2}Grade\s*:/i;
/** A card's "MR 15" bar (the M can read as A). */
const MR_BAR = /\b[MA]R\s*\d{1,2}\b/;

/**
 * @param {{text: string, stats: number, weapon: boolean, width: number, height: number}} read
 * @returns {{kind: Kind, why: string}}
 */
export function classify({ text, stats, weapon, width, height }) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const grades = lines.filter(l => GRADE_LINE.test(l)).length;
  if (grades >= 2) return { kind: 'other-grader', why: `${grades} "Grade:" lines: a grading bot's panel beside the card` };
  if (stats < 2) return { kind: 'few-stats', why: `only ${stats} stat${stats === 1 ? '' : 's'} read: not a riven, or unreadable` };
  const mr = lines.some(l => MR_BAR.test(l));
  if (!weapon && !mr) return { kind: 'cropped', why: 'no weapon name or MR bar: probably just the stat block' };
  if (width / height > 1.15) return { kind: 'wide', why: `wide (${width}×${height}): a full screen, maybe several cards` };
  return { kind: 'standard', why: 'one card with its title or MR bar' };
}
