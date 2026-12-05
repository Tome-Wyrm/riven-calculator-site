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

test('a carried weapon becomes an override only when it differs from the shared weapon', () => {
  const s = createStore(); const b = sectionBinding(s, 'p');
  s.setGlobal('Soma', 'rifle');
  b.carry('Soma', 'rifle');
  assert.equal(b.overridden(), false);
  b.carry('Lex', 'pistol');
  assert.deepEqual(b.effective(), { weapon: 'Lex', cls: 'pistol' });
  assert.deepEqual(s.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  b.carry('Soma', 'rifle');                           // back to the shared weapon: the override goes away
  assert.equal(b.overridden(), false);
});

test('a carried riven with no weapon never keeps the old weapon (hazard 2)', () => {
  const s = createStore(); const b = sectionBinding(s, 'p');
  s.setGlobal('Soma', 'rifle');
  b.carry('', 'rifle');                               // same class, no weapon: class only, for this section
  assert.deepEqual(b.effective(), { weapon: '', cls: 'rifle' });
  s.setGlobal('', 'rifle');
  b.carry('', 'rifle');                               // matches the shared class-only state: follow
  assert.equal(b.overridden(), false);
});

test('carrying changes neither the shared weapon nor other sections', () => {
  const s = createStore();
  s.setGlobal('Soma', 'rifle');
  sectionBinding(s, 'v').carry('Akaten', 'melee');
  assert.deepEqual(s.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(s.effective('p').weapon, 'Soma');
  assert.equal(s.effective('v').weapon, 'Akaten');
});
