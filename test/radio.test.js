import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepRadio } from '../src/radio.js';

test('stepRadio: arrows move to the next enabled choice and wrap', () => {
  const none = () => false;
  assert.equal(stepRadio(4, none, 0, 'ArrowRight'), 1);
  assert.equal(stepRadio(4, none, 3, 'ArrowRight'), 0);
  assert.equal(stepRadio(4, none, 0, 'ArrowLeft'), 3);
  assert.equal(stepRadio(4, none, 2, 'ArrowDown'), 3);
  assert.equal(stepRadio(4, none, 2, 'ArrowUp'), 1);
  assert.equal(stepRadio(4, none, 2, 'Home'), 0);
  assert.equal(stepRadio(4, none, 0, 'End'), 3);
  assert.equal(stepRadio(4, none, 0, 'a'), -1);
});

test('stepRadio: disabled choices are skipped; nothing selected starts from the ends', () => {
  const off = i => i === 1 || i === 2;
  assert.equal(stepRadio(4, off, 0, 'ArrowRight'), 3);
  assert.equal(stepRadio(4, off, 3, 'ArrowLeft'), 0);
  assert.equal(stepRadio(4, off, 0, 'Home'), 0);
  assert.equal(stepRadio(4, i => i === 0, -1, 'ArrowRight'), 1);
  assert.equal(stepRadio(4, () => false, -1, 'ArrowLeft'), 3);
  assert.equal(stepRadio(2, () => true, 0, 'ArrowRight'), -1);
});
