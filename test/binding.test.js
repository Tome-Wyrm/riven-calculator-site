import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/ui/store.js';
import { sectionBinding, weaponLabel } from '../src/ui/binding.js';

test('picking while following the shared weapon sets the shared weapon', () => {
  const s = createStore(); const b = sectionBinding(s, 'r');
  b.pick('Soma', 'rifle');
  assert.deepEqual(s.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(s.hasOverride('r'), false);
  b.pick('', 'melee');
  assert.deepEqual(s.getGlobal(), { weapon: '', cls: 'melee' });
});

test('picking while overridden changes only that section', () => {
  const s = createStore(); const b = sectionBinding(s, 'g');
  s.setGlobal('Soma', 'rifle');
  s.setOverride('g', { weapon: 'Akaten', cls: 'melee' });
  b.pick('Lex', 'pistol');
  assert.deepEqual(s.effective('g'), { weapon: 'Lex', cls: 'pistol' });
  assert.deepEqual(s.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(sectionBinding(s, 'r').effective().weapon, 'Soma');
});

test('Use shared removes the override', () => {
  const s = createStore(); const b = sectionBinding(s, 'r');
  s.setGlobal('Soma', 'rifle');
  s.setOverride('r', { weapon: 'Lex', cls: 'pistol' });
  assert.equal(b.overridden(), true);
  b.useShared();
  assert.equal(b.overridden(), false);
  assert.deepEqual(b.effective(), { weapon: 'Soma', cls: 'rifle' });
});

test('Make shared copies the override to the global and removes it', () => {
  const s = createStore(); const b = sectionBinding(s, 'r');
  s.setGlobal('Soma', 'rifle');
  s.setOverride('r', { weapon: 'Lex', cls: 'pistol' });
  b.makeShared();
  assert.deepEqual(s.getGlobal(), { weapon: 'Lex', cls: 'pistol' });
  assert.equal(b.overridden(), false);
});

test('Only here freezes the current weapon; turning it off follows the shared weapon again', () => {
  const s = createStore(); const b = sectionBinding(s, 'r');
  s.setGlobal('Soma', 'rifle');
  b.onlyHere(true);
  assert.deepEqual(s.effective('r'), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(b.overridden(), true);
  s.setGlobal('Lex', 'pistol');                       // another section picks
  assert.equal(b.effective().weapon, 'Soma');
  b.onlyHere(true);                                   // already on: nothing changes
  assert.equal(b.effective().weapon, 'Soma');
  b.onlyHere(false);
  assert.equal(b.effective().weapon, 'Lex');
});

test('the shared weapon is named, or its class when there is no weapon', () => {
  const labels = { rifle: 'Rifle', melee: 'Melee' };
  assert.equal(weaponLabel({ weapon: 'Soma', cls: 'rifle' }, labels), 'Soma');
  assert.equal(weaponLabel({ weapon: '', cls: 'melee' }, labels), 'Melee (class only)');
});
