import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../src/ocr-classify.js';

const card = { text: 'Cinta\nMR 8\n+100% Damage', stats: 3, weapon: true, width: 600, height: 800 };

test('a card with its title and MR bar is standard', () => {
  assert.equal(classify(card).kind, 'standard');
});

test('two Grade: lines mean a grading bot panel, whatever else is there', () => {
  const text = `${card.text}\nGrade: B+ (+2.2%)\nGrade: A (+5%)`;
  assert.equal(classify({ ...card, text, width: 1200, height: 600 }).kind, 'other-grader');
  assert.equal(classify({ ...card, text: `${card.text}\nGrade: B+` }).kind, 'standard');
});

test('no weapon and no MR bar is a cropped stat block; fewer than two stats is not a riven', () => {
  assert.equal(classify({ ...card, text: '+100% Damage\n+50% Heat', weapon: false }).kind, 'cropped');
  assert.equal(classify({ ...card, stats: 1 }).kind, 'few-stats');
});

test('a wide image is flagged as a hint', () => {
  assert.equal(classify({ ...card, width: 1920, height: 1080 }).kind, 'wide');
});
