# UX redesign — baseline, state model and URL schema

The phased checklist (Phases 0–5) lives in the conversation that started this work. Open tasks go into PLAN.md.
This file records what Phase 0 found, and what was decided because of it.

## Phase 0.1 — Baseline (2026-12-05, commit eec75ee)

- `npm test`: 294 tests, 294 pass, 0 fail (about 19 s). No build, lint or type-check step exists: files are
  `// @ts-check` but nothing runs `tsc`.
- `npm run baseline` (tools/baseline.mjs) snapshots the damage model's studies. It is not a riven-math check.
- Weapon-specific data is only: riven class, isBow, IPS code (`src/data/weapons.js`), plus pick family and
  damage-model stats. **Disposition is one constant** (`DISPOSITION = 1.2`, src/data/stats.js:43), not per
  weapon.

### Where each calculation lives, and how well it is tested

| Calculation | Pure code | Called from | Tests |
|---|---|---|---|
| Stat range | `range`, `rawValue`, `displayValue` (src/engine.js) | ui/ranges, grader, planner | strong (spreadsheet cells, in-game fingerprints) |
| Value ↔ roll % | `solveU`, `gradeRoll`, `rollScore`, `format` | everywhere | strong for value→text; `gradeRoll` lo/hi not pinned |
| Goal calculator | `evaluateGoal`, `probability`, `markBest` | ui/calculator | medium-strong |
| Grading | `letterGrade`, `GRADES`, `shapeFor` | ui/grader, importer, ocr | thresholds pinned; `fittingShapes` untested |
| Planner odds | `planBuild`, `lockOdds`, `splicedRollWindow`; `pools` (src/cycle.js) | ui/planner | `lockOdds`, `pools` strong; `splicedRollWindow` untested |
| Expected Kuva | `planBuild` → `expectedKuva`, `median`, `likely`, `steps` | ui/planner | some exact; Felarx Viral only a range; `median`/`likely` never pinned |
| Splice inheritance | **no pure function** | grader `splicesInto`, ranges `spliceView`, calculator `spliceTables`, planner `at`/`between` | **none** |
| URL state | `parseHash`, `updateHash` (src/ui/state.js) | each section's private save/restore | generic helpers only; **no per-section round trips** |

### Math that lives inside UI modules (riskiest for presentation changes)

- ui/grader.js: `parseShown`, shape choice and score aggregation in `results()`, `splicesInto`, the `v.rows` codec.
- ui/calculator.js: `rollOf`/`valueOf`, `rollNeeded`, `targetGrade`, `spliceTables`.
- ui/ranges.js: the faction percent line, the bow/heavy quirk rows, `spliceView`.
- ui/planner.js: `valueGoals`, `parentRolls`, `meetsGoal`, `current`, `splicesNow`, the cheapest-shape choice,
  and the `p.*` codec.
- ui/importer.js:31 scores curses by mildness (`rollScore(u, sign === '-')`). The grader and ocr.js score them by
  size. **This inconsistency predates the redesign.**

## Phase 0.2 — Weapon state today

There are five independent `{weapon, cls}` copies, one per section. Each writes its whole state into the hash under
its own prefix on every render, using `history.replaceState`:

| Prefix | Section | Owner | Weapon picker |
|---|---|---|---|
| `r` | Stat ranges | ui/ranges.js | weapon + class (weapon optional) |
| `g` | Goal calculator | ui/calculator.js | weapon + class |
| `a` | Recommended rolls (+ damage model under `a.`) | ui/picks.js, ui/model.js | weapon only; **gated** (ui/gate.js) |
| `p` | Build planner | ui/planner.js | weapon + class; also set by `loadTargetIntoPlanner` / `loadIntoPlanner` |
| `v` | Grader | ui/grader.js | weapon + class; set by `loadIntoGrader` from OCR and the importer |

The importer handles many weapons at once, so it does not use the shared weapon. OCR takes the weapon from the
screenshot. Rank and shape stay with each section: each means something different there.

Storage: localStorage holds `closedSections` (main.js) and `share-opt-out` (share.js). Sections are native
`<details class="panel">`, open unless they were closed before. A link opens its section only if the hash has
exactly one prefix.

### Hazards to fix before a shared weapon exists

1. **Switching class wipes work.** The render code overwrites state: the planner's `want`/`alts`/`negative`/
   `spliced`/`myPos`/`myNeg`, the calculator's and ranges' `statId`/`spStat`, and the grader's row stats. Under a
   global weapon, every switch would wipe every section.
2. `loadIntoPlanner` (ui/planner.js:747) keeps the old weapon when a riven has no weapon and the same class.
3. `showPicks` opens the gated section directly, getting around the gate.
4. Opening a linked section from code fires `toggle`, which overwrites the saved `closedSections`.
5. Circular imports (planner ↔ picks ↔ model, grader → planner/picks) only work because of the order modules
   mount in. The new store must not import from `ui/*`.
6. Every mount writes its prefix into the live hash, so a copied address bar has no target section. `a` is
   missing from `SECTIONS` in main.js.

## Decisions (owner, 2026-12-05)

- Commit to main as work goes; push only when a whole phase passes its gate and the owner approves.
- Picking a weapon in any section changes the shared weapon. Overrides come only from an explicit "only here".
- A riven loaded into the grader (screenshot, import) becomes a **grader override**, with "Make shared".
- **Remove the Recommended rolls gate.** Mark the section clearly as unfinished, with accuracy not guaranteed:
  use at your own risk.
- **Unify curse scoring:** the importer scores curses by size, as the grader and OCR do. This is a deliberate
  domain change, made in its own commit.
- Defaults taken without asking: rank stays per section; a fresh visit doesn't remember the last weapon;
  multi-prefix v1 links follow the page-order rule below.

## Phase 1 — Proposed model

- **Store** `src/ui/store.js` (DOM-free leaf): `global {weapon, cls}`, `overrides {r|g|a|p|v → {weapon, cls}}`,
  `effective(sec) = overrides[sec] ?? global`, plus `setGlobal`, `setOverride`, `promote`, `subscribe`.
  Only weapon and class are global.
- **Codec** `src/ui/url.js` (pure): `#ver=2&w=Felarx&s=p&p.want=…&v.weapon=Soma&v.rows=…`. Defaults are left out.
  `X.weapon` being present means an override. `ver` is used instead of `v` because `v` is the grader's prefix.
- **v1 links** (no `ver`): a single-prefix link's weapon becomes the global. In a multi-prefix link, the first
  section in page order that has a weapon sets the global; the others become overrides. The hash is then
  rewritten as v2.
- **Order**, one commit each: (1) codec and store with tests, not wired in; (2) non-destructive class
  filtering; (3) header picker, central hash writer, ranges; (4) calculator; (5) recommended rolls and model;
  (6) planner; (7) grader, OCR and importer; (8) section-aware links.
- Before step 1, Phase 0.3 moves the per-section codecs and the splice-inheritance math into pure, tested
  functions, and adds golden tests for `gradeRoll`, `fittingShapes`, `splicedRollWindow` and the Felarx Viral
  plan.
