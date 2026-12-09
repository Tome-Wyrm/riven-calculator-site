import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRivenText, matchStat, inferRank, guessClass, ranksFromDrain } from '../src/ocr-parse.js';

// Text as OCR might return it for the screenshots in this project's history, with typical noise:
// icons read as stray characters, wrapped names, a misread letter or two.
const CASES = [
  ['Soma rank 8', '18 -\nSoma Visitio\n+267.2% Damage\n+138.7% / Electricity\n-31.7% Ammo Maximum\nMR 13',
    { weapon: 'Soma', rank: 8, stats: [['damage', '+267.2'], ['electricity', '+138.7'], ['ammoMax', '-31.7']] }],
  ['Lacera rank 0', '10\nLacera Acridex\n+14.4% Critical Damage\n+13.6% Status Chance\n-7.2% Finisher Damage\nMR 16',
    { weapon: 'Lacera', rank: 0, stats: [['critDamage', '+14.4'], ['statusChance', '+13.6'], ['finisher', '-7.2']] }],
  ['Vinquibus melee, wrapped name', '18 V\nVinquibus (melee)\nLacicak\n+129.7% X Puncture\n+73.7% Additional Combo\nCount Chance\nMR 15',
    { weapon: 'Vinquibus (melee)', rank: 8, stats: [['puncture', '+129.7'], ['additionalCombo', '+73.7']] }],
  ['Cinta bow, (x2 for Bows) wrapped', '18 V\nCinta Toxi-zetidra\n-85.7% Weapon Recoil\n+49.7% Fire Rate (x2 for\nBows)\n+87.1% & Toxin\nMR 16 ©3',
    { weapon: 'Cinta', rank: 8, stats: [['recoil', '-85.7'], ['fireRate', '+49.7'], ['toxin', '+87.1']] }],
  ['misreads', '18\nObex Visipha\n+264.5% Melee Darnage\n+135.9% & Heat\n—77.8% \\ lmpact\nMR 16',
    { weapon: 'Obex', rank: 8, stats: [['damage', '+264.5'], ['heat', '+135.9'], ['impact', '-77.8']] }],
  // Warframe companion app: phone status bar and app title above the card; faction shown as "+0".
  ['companion app', '5:04 93\n< Soma Deciata\n10 -\nSoma Deciata\n+25.6% Damage\n+17.2% Status Duration\n+0 Damage to Corpus\nMR 13 ©1',
    { weapon: 'Soma', rank: 0, stats: [['damage', '+25.6'], ['statusDuration', '+17.2'], ['corpus', '+0']] }],
];

for (const [name, text, want] of CASES) {
  test(`parses OCR text: ${name}`, () => {
    const r = parseRivenText(text);
    assert.equal(r.weapon?.name, want.weapon);
    assert.equal(r.rank, want.rank);
    assert.deepEqual(r.stats.map(s => [s.statId, s.value]), want.stats);
  });
}

test('matchStat copes with icons glued onto names and merged MR text', () => {
  assert.equal(matchStat('MW Heat'), 'heat');
  assert.equal(parseRivenText('Obex Visipha\n+264.5% Melee Damage\n-77.8% Mlmpact _MR16_ >)').stats[1].statId, 'impact');
});

test('inferRank finds the rank the values come from', () => {
  const soma = [{ statId: 'damage', value: '+267.2' }, { statId: 'electricity', value: '+138.7' }, { statId: 'ammoMax', value: '-31.7' }];
  assert.equal(inferRank(soma, 'rifle'), 8);
  const lacera0 = [{ statId: 'critDamage', value: '+14.4' }, { statId: 'statusChance', value: '+13.6' }, { statId: 'finisher', value: '-7.2' }];
  assert.equal(inferRank(lacera0, 'melee'), 0);
  // The companion-app Soma: faction value unread; only ++- (faction as the negative) fits.
  const phone = [{ statId: 'damage', value: '+25.6' }, { statId: 'statusDuration', value: '+17.2' }, { statId: 'corpus', value: '' }];
  assert.equal(inferRank(phone, 'rifle'), 0);
  // Lacera at rank 8 also fits rank 7: prefer a readable drain, else 8.
  const lacera8 = [{ statId: 'critDamage', value: '+129.3' }, { statId: 'statusChance', value: '+122.5' }, { statId: 'finisher', value: '-65.1' }];
  assert.equal(inferRank(lacera8, 'melee'), 8);
  assert.equal(inferRank(lacera8, 'melee', 7), 7);
  assert.equal(inferRank(lacera8, 'melee', 2), 8);   // a misread drain the values rule out
});

test('weapon names survive a stray space; class is guessed from stats when no weapon is read', () => {
  assert.equal(parseRivenText('10+\nL acera Acridex\n+14.4% Critical Damage').weapon?.name, 'Lacera');
  assert.equal(guessClass(['critDamage', 'statusChance', 'finisher']), 'melee');
  assert.equal(guessClass(['damage', 'zoom']), 'rifle');
  // Phantasma (shotgun) riven with the weapon name unread: +99.4% Multishot only fits a shotgun
  // (its Puncture from before Update 45, x1.5).
  assert.equal(guessClass([{ statId: 'toxin', value: '+74.9' }, { statId: 'multishot', value: '+99.4' },
    { statId: 'ammoEfficiency', value: '+42.6' }, { statId: 'puncture', value: '-127.7' }]), 'shotgun');
});

test('fixes O-for-0, stray spaces and unsigned lines (from real screenshots)', () => {
  // Phone photo of a monitor: "x0.58" read as "XO. 58"
  assert.deepEqual(parseRivenText('Akarius Toxi-satido\n+111.2% & Toxin\n+145% Multishot\n+98.2% Cold\nXO. 58 Damage to Grineerg\nMR 11')
    .stats.map(s => [s.statId, s.value]), [['toxin', '+111.2'], ['multishot', '+145'], ['cold', '+98.2'], ['grineer', 'x0.58']]);
  // Four junk characters before the value
  assert.equal(parseRivenText('Cortege Plaga-\n+112.3% Critical Chance\n7%. X0.59 Damage to Infestedg\nMR 10').stats[1].value, 'x0.59');
  // Lost minus sign, and a lock icon read as digits: their own stats, values left blank
  assert.deepEqual(parseRivenText('Arca Titron\n+108.6% Critical Damage\n0 +109.8% Status\nDamage\n+2.1 Range\n102.7% Finisher Damage\nMR12')
    .stats.map(s => [s.statId, s.value]), [['critDamage', '+108.6'], ['statusDamage', '+109.8'], ['range', '+2.1'], ['finisher', '']]);
  assert.deepEqual(parseRivenText('Laetum Plaga-\nconcican\n+123.4% Multishot\n214109.7% Status Damage\n+96.6% Projectile Speed\n-146% Critical Chance\nMR 13')
    .stats.map(s => [s.statId, s.value]), [['multishot', '+123.4'], ['statusDamage', ''], ['projectileSpeed', '+96.6'], ['critChance', '-146']]);
});

test('matchStat rejects text that is not a stat', () => {
  assert.equal(matchStat('Visitio'), null);
  assert.equal(matchStat('MR'), null);
  assert.equal(matchStat('Damage to Grineer'), 'grineer');
  assert.equal(matchStat('Attack Speed'), 'fireRate');
});

test('garbled or wrapped weapon names are matched fuzzily, among classes the values fit (Phantasma)', () => {
  const stats = '+74.9% Toxin\n+99 4% Multishot\n+42.6% Ammo Efficiency\n-85.1% Puncture\nR15';
  const a = parseRivenText(`TA 4\nPhiitaem\na Parci-\ntoxican\n${stats}`);
  assert.equal(a.weapon?.name, 'Phantasma');
  assert.equal(a.stats[1].value, '+99.4');
  assert.equal(parseRivenText(`~\nPhant\nAsma\nai\ntoxican ©\n${stats}`).weapon?.name, 'Phantasma');
  // "Arca" read as "pu" is too far gone: no weapon rather than a wrong one (Acrid from "acritor", Detron from "titron").
  assert.equal(parseRivenText('pu Titr\non Plaga-\nacritor\n+108.6% Critical Damage\n+109.8% Status Damage\n+2.1 Range\nMR12').weapon, null);
  assert.equal(parseRivenText('Zzqxw\n+108.6% Critical Damage\nMR12').weapon, null);
});

test('a padlock read as "0" before the sign marks the stat locked (Sobek, Glaxion)', () => {
  const r = parseRivenText('Sobek Plaga-\nhexacan\n+101.6% Status Chance\n0 +103.6% Status\nDamage\n0 +128.5% Multishot\nw&.-87.3% Ammo Maximum\nMR 16');
  assert.deepEqual(r.stats.map(s => [s.statId, !!s.locked]),
    [['statusChance', false], ['statusDamage', true], ['multishot', true], ['ammoMax', false]]);
  const g = parseRivenText('Glaxion Cori-ignitox\n+93.7% ® Heat\n0+106.2% & Corrosive\n+93.5% 2 Toxin\n0 -58.4% Zoom\nMR 13');
  assert.deepEqual(g.stats.map(s => !!s.locked), [false, true, false, true]);
});

test('padlocks read as "8", split value lines, art text, and an MR bar with junk before it', () => {
  // Felarx: padlock as "8", glued or spaced
  const f = parseRivenText('Felarx Parcican\n+187% Multishot\n8+71.8% Ammo\nEfficiency\n-\nvs 8 -50.1% Critical Chance\n~\nMR12');
  assert.deepEqual(f.stats.map(s => [s.statId, !!s.locked]), [['multishot', false], ['ammoEfficiency', true], ['critChance', true]]);
  // Aklato: "SEER" in the artwork, values on their own lines, a "%" read as "9"
  const a = parseRivenText('SEER\npa\nAklato Hexa-acritio\n+84.3\n% Electricity\n+88.79\n» Status\nChance\n+88.2% Critical Damage\nMR 12');
  assert.equal(a.weapon?.name, 'Aklato');
  assert.deepEqual(a.stats.map(s => [s.statId, s.value]), [['electricity', '+84.3'], ['statusChance', '+88.7'], ['critDamage', '+88.2']]);
  // Mausolon: "4'MR 9" ends the stats
  const m = parseRivenText("Mausolon Parcip\n+161.4% ¥W Heat\n+68.1% Ammo Efficiency\n-53.7% Mlmpact\n4'MR 9\nO 29");
  assert.deepEqual(m.stats.map(s => s.statId), ['heat', 'ammoEfficiency', 'impact']);
});

test('two cards side by side are flagged (their lines interleave)', () => {
  assert.equal(parseRivenText('Afentis Ampi-\nMagnus Ampilis\nconcicak\n+102.6% Ammo\n+47.3% Ammo Maximum\nMaximum\n+84.1% Projectile Speed\n+87.7% Zoom\nMR 16').twoCards, true);
  assert.equal(parseRivenText('Mausolon Crita-\ntoxiata\nMausolon 227?\n+106.8% Damage\n+106.8% Damage\n+140.3% Toxin\nMR 10').twoCards, true);
  assert.equal(parseRivenText('Felarx Parcican\n+187% Multishot\n8+71.8% Ammo\nEfficiency\n-50.1% Critical Chance\nMR12').twoCards, false);
});

test('title junk shaped like a stat is skipped, brackets wrap, the cycle counter ends the stats', () => {
  // EFV-5 Jupiter: "Efv-5 Jupiter Geli-" looks like "-5 Jupiter Geli-"
  const e = parseRivenText('Efv-5 Jupiter Geli- ;\nIgnItox\n9\n+90.9% ¥ Heat\n+81.6% Toxin\n:\n+92.9% * Cold\nY\n+75.2% Weapon Recoll\nMR 10');
  assert.equal(e.weapon?.name, 'EFV-5 Jupiter');
  assert.deepEqual(e.stats.map(s => s.statId), ['heat', 'toxin', 'cold', 'recoil']);
  // Kuva Twin Stubbas: "Geli-1gnitox" looks like "-1 gnitox"
  const k = parseRivenText('Kuva Tl\nwin Stub\nbas\nGeli-1gnitox\n+80.5% Toxin\n+81.4% ® Heat\n+87.2% > Cold\n«X0.65 Damage to Infested ¥\nMR 16');
  assert.deepEqual(k.stats.map(s => s.statId), ['toxin', 'heat', 'cold', 'infested']);
  // Xoris: "(x2 for Heavy Attacks)" is part of the line above
  const x = parseRivenText('Xoris or\n+29 Initial Combo\n+197% Melee Damage\n+209% Critical Chance\n(x2 for Heavy Attacks)\n-100.7% Finisher Pamage\nMR 12');
  assert.deepEqual(x.stats.map(s => s.statId), ['initialCombo', 'damage', 'critChance', 'finisher']);
  // Kuva Bramma: a bare value, its name on the next line, then the cycle counter ("O 34")
  const b = parseRivenText('Kuva Bramma Acri-\nexitiata\n+180.3% Damage\n0 +143.7% Critical\nDamaaqe\n0 +291.2% Weak Point\nCritical Chance\nJ\n-117.8%\nAlmpact\nO 34 3\nRE');
  assert.deepEqual(b.stats.map(s => [s.statId, !!s.locked]), [['damage', false], ['critDamage', true], ['weakpointCrit', true], ['impact', false]]);
  // "-3" then ": Kuva Bramma Acti-": not a stat, and the weapon is still found
  const c = parseRivenText('-3\n: Kuva Bramma Acti-\ngelicron\n+176.5% Critical Chance\n+107.4% Cold\n+143.7% Critical Damage\n0 -75.1% Multishot\nGo');
  assert.equal(c.weapon?.name, 'Kuva Bramma');
  assert.equal(c.stats.length, 4);
  // Kompressa: an unsigned value alone on its line
  const p = parseRivenText('Kompressa ToxI-\nianido\n+104.7% Toxin\n+98.9% Cold\n+101% W Heat\n135.4%\ntical Chance\nMR 9');
  assert.deepEqual(p.stats.map(s => s.statId), ['toxin', 'cold', 'heat', 'critChance']);
  // Furis: art text "bons" isn't the weapon Bo, so this isn't two cards
  assert.equal(parseRivenText('bons\nFuris Pl\nag\na-ignicron\n+100.6% W Heat\n+110.1% Status Damage\nMR 8').twoCards, false);
});

test('a clean first word is enough when the rest of a stat name is garbled (Felarx)', () => {
  const r = parseRivenText('Felarx peal\nS\n+80.3% Reload Speed\n+67% Zoom\n»-28% Magazine Slllsli\nMR13\nO 20');
  assert.deepEqual(r.stats.map(s => [s.statId, s.value]), [['reloadSpeed', '+80.3'], ['zoom', '+67'], ['magazine', '-28']]);
  assert.equal(matchStat('Magazine Reloaded/s when Holsterd'), 'reloadWhileHolstered');
  assert.equal(matchStat('Qwxyzzy Blorp'), null);
});

test('junk between the two lines of a wrapped stat name leaves the right stat (Corinth)', () => {
  const r = parseRivenText('Corinth Concitak\n+14.3% Projectile Speed\n¢ +7.5% Reload Speed\n¢ -3.3% Magazine\nYule\n-\'T\n| 4\n83\nSOREN\nCapacity\nMR 13');
  assert.deepEqual(r.stats.map(s => [s.statId, s.value]), [['projectileSpeed', '+14.3'], ['reloadSpeed', '+7.5'], ['magazine', '-3.3']]);
});

test('the fine-tuned model reads a padlock as "#" and the cycle arrow as "@"', () => {
  const r = parseRivenText('Glaxion Cori-ignitox\n+93.7% Heat\n# +106.2% Corrosive\n+93.5% Toxin\n# -58.4% Zoom\nMR 13\n@ 24');
  assert.deepEqual(r.stats.map(s => [s.statId, !!s.locked]), [['heat', false], ['corrosive', true], ['toxin', false], ['zoom', true]]);
});

test('a warframe.market listing is recognised as one (not the game)', () => {
  const listing = 'Tazicor geli-cariata\n+86.7% Viral +90.5% Cold\n-120% Critical Chance\nMr. 16 Ranks: 8 Re-rolls: 108 Polarity:';
  assert.equal(parseRivenText(listing).market, true);
  assert.equal(parseRivenText('18\nTazicor geli-cariata\n+86.7% Viral\n-120% Critical Chance\nMR 16 108').market, false);
});

test('the drain number by colour: white 10 + rank, red x1.25 rounded, green halved', () => {
  assert.deepEqual(ranksFromDrain(18, 'white'), [8]);
  assert.deepEqual(ranksFromDrain(23, 'red'), [8]);
  assert.deepEqual(ranksFromDrain(18, 'red'), [4]);       // white 18 would be rank 8
  assert.deepEqual(ranksFromDrain(8, 'green'), [5, 6, 7]); // 15, 16, 17 halved
  assert.deepEqual(ranksFromDrain(23, 'white'), []);
});
