// Adds `kind` and `why` (src/ocr-classify.js) to each item of the review queue, for the review page.
//
//   node tools/ocr-train/read-folder.mjs <list.txt> reads.json     (the reader's text per image)
//   node tools/classify-queue.mjs reads.json                       (writes into review-queue.json)
//
// Image sizes come from Pillow. Images the queue lists but reads.json doesn't are left as they are.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { classify } from '../src/ocr-classify.js';

const DIR = path.resolve(import.meta.dirname, '../test/fixtures/local');
const QUEUE = path.join(DIR, 'review-queue.json');
const readsFile = process.argv[2];
if (!readsFile) { console.error('usage: classify-queue.mjs <reads.json>'); process.exit(1); }

const reads = new Map(JSON.parse(fs.readFileSync(readsFile, 'utf8')).filter((/** @type {any} */ r) => r.text !== undefined)
  .map((/** @type {any} */ r) => [path.relative(DIR, path.resolve(r.file)).replaceAll('\\', '/'), r]));
const queue = JSON.parse(fs.readFileSync(QUEUE, 'utf8'));
const files = queue.map((/** @type {any} */ q) => q.file).filter((/** @type {string} */ f) => reads.has(f));
const sizes = JSON.parse(execFileSync('python', ['-c',
  'import sys,json\nfrom PIL import Image\nd=sys.argv[1]\nprint(json.dumps({f:Image.open(d+"/"+f).size for f in sys.argv[2:]}))',
  DIR, ...files], { maxBuffer: 1 << 26 }).toString());

const counts = /** @type {Record<string, number>} */ ({});
for (const q of queue) {
  const r = reads.get(q.file);
  if (!r) continue;
  const [width, height] = sizes[q.file];
  Object.assign(q, classify({ text: r.text, stats: r.stats.length, weapon: !!r.weapon, width, height }));
  counts[q.kind] = (counts[q.kind] ?? 0) + 1;
}
fs.writeFileSync(QUEUE, JSON.stringify(queue, null, 1));
console.log(counts);
