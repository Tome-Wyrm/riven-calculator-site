# UX redesign — baseline, state model and URL schema

The phased checklist (Phases 0–5) is in docs/ux-redesign-checklist.md. Open tasks go into PLAN.md.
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
- ui/importer.js scored curses by mildness, while the grader and ocr.js scored them by size. This was fixed in
  0540058 (see Decisions). One difference is still open: the importer ranks rivens by the average of the positives
  only (importer.js:46), but the grader's average includes the curse.

## Phase 0.3 — Regression protection (done, commits 1cb7cb1..0540058)

- Golden tests: `gradeRoll`, `fittingShapes`, `inferSign`, `splicedRollWindow`, and the Felarx Viral `planBuild`.
  The `steps` order is pinned where costs differ only by float noise, so expect that test to fail if summation
  order changes.
- `src/splice.js` holds the splice-inheritance math. The four pages differ in rank, in whether a partner's roll is
  known, and in whether a curse is shown. Those differences were kept.
- `src/ui-math.js` holds the page math pulled out of the UI modules. `src/url-v1.js` holds pure encode/decode for
  each section's hash, with round trips in test/url-v1.test.js.
- Tests went from 294 to 334. `tools/baseline.mjs` reports nothing moved. All UI modules import in Node with stub
  globals. An independent review found no change in behaviour.
- Bugs found and left alone:
  - In planner `p.min`, an alternative stat in a later slot overwrites an earlier slot's goal.
  - `nmin` sets `negOp`/`negMin` with no curse chosen.
  - Ranges and calculator only save `spValue`/`stat` while that view is active.
  - A grader rank outside 0–8 in a link is dropped silently.
  - An unused `format` import in ui/planner.js.
  - Each section decodes "class only" differently: ranges keeps the weapon, the others clear it.

  The global-weapon work replaces the decode differences. The rest are candidates for Phase 1.

## Phase 0.2 — Weapon state today

There are five independent `{weapon, cls}` copies, one per section. Each writes its whole state into the hash under
its own prefix on every render, using `history.replaceState`:

| Prefix | Section | Owner | Weapon picker |
|---|---|---|---|
| `r` | Stat ranges | ui/ranges.js | weapon + class (weapon optional) |
| `g` | Goal calculator | ui/calculator.js | weapon + class |
| `a` | Recommended rolls (+ damage model under `a.`) | ui/picks.js, ui/model.js | weapon only; was **gated** before Phase 1, now open with a visible warning |
| `p` | Build planner | ui/planner.js | weapon + class; also set by `loadTargetIntoPlanner` / `loadIntoPlanner` |
| `v` | Grader | ui/grader.js | weapon + class; set by `loadIntoGrader` from OCR and the importer |

The importer handles many weapons at once, so it does not use the shared weapon. OCR takes the weapon from the
screenshot. Rank and shape stay with each section: each means something different there.

Storage (as it was before Phase 1): localStorage held `closedSections` (main.js) and `share-opt-out` (share.js).
Sections are native `<details class="panel">`, open unless they were closed before. A link opened its section
only if the hash had exactly one prefix. Phase 1 replaces this; see "Open and closed sections" below.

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

### Follow-ups decided after the Phase 0 review

- Fixed: planner `p.min` is now keyed by slot (`slot:id:op:value`; older forms decode as before). A curse minimum
  is ignored when there's no curse. Stat ranges writes every view's fields, whichever view is showing.
- Fixed: the inventory table's overall grade and sort now average every stat, curse included (by size), like
  the grader.
- A grader rank outside 0–8 in a hand-edited link is dropped without comment, which is intended. The page can't
  produce one, because Rank is a 0–8 select.
- The Felarx Viral `steps` golden is fragile, and the owner accepts that: the simulation is still unfinished.
- Not a bug: planner `want` drops empty slots when written. A blank slot means nothing on a riven, so no
  information is lost.

### Phase 3.3 direction: planner result (owner approved the mockup)

- Three summary figures: average, half of runs within, 9 in 10 within. Each shows Kuva with cycles under it.
  The cheapest-shape note goes on one small line.
- "The route": short numbered steps in plain words. Exact roll thresholds go in a muted clause or in help.
- "Where are you now?": the rule table's mirror-image rows (the same case with the other stat as the curse)
  merge into a few situations, with cost ranges. The full table stays folded behind "Show all N cases".
- The assumptions paragraph moves behind a `?`. The form becomes staged: target, then starting point.

## Phase 1 — Proposed model

- **Store** `src/ui/store.js` (DOM-free leaf): `global {weapon, cls}`, `overrides {r|g|a|p|v → {weapon, cls}}`,
  `effective(sec) = overrides[sec] ?? global`, plus `setGlobal`, `setOverride`, `promote`, `subscribe`.
  Only weapon and class are global.
- **Codec** `src/url.js` (pure): `#ver=2&w=Felarx&s=p&p.want=…&v.weapon=Soma&v.rows=…`. Defaults are left out.
  `X.weapon` being present means an override. `ver` is used instead of `v` because `v` is the grader's prefix.
- **v1 links** (no `ver`): a single-prefix link's weapon becomes the global. In a multi-prefix link, the first
  section in page order that has a weapon sets the global; the others become overrides. The hash is then
  rewritten as v2.
- **Order**, one commit each: (1) codec and store with tests, not wired in; (2) non-destructive class
  filtering; (3) header picker, central hash writer, ranges; (4) calculator; (5) recommended rolls and model;
  (6) planner; (7) grader, OCR and importer; (8) section-aware links.
- **Behaviour to build:**
  - A "Weapon" picker (weapon and class) sits at the top of the page, above the sections. Phase 2 moves it into
    the sticky nav.
  - Each section keeps its own picker. Picking there changes the shared weapon.
  - Next to each section's picker is a small "Only here" toggle. Turning it on freezes the section's current
    weapon as an override; picking while it's on changes only that section.
  - An overridden section shows one muted line: "Only in this section · Use shared (Felarx) · Make shared".
    "Use shared" removes the override. "Make shared" copies it to the global and removes it.
  - Actions that carry a weapon (OCR, importer, grader→planner, picks→planner) set an override on their
    destination only when the weapon differs from the global. The grader always takes the riven's weapon; a screenshot with an unrecognised weapon gives a class-only grader override (owner's choice).
  - Switching weapon or class never deletes a section's choices. Choices that don't fit the class are hidden
    and ignored while computing, and come back when a fitting class returns. Hidden choices are never written
    to the URL. They live in memory only (owner's choice): a reload or a shared link starts clean.
  - The Recommended rolls gate is removed. Its section shows a plain, visible warning: unfinished, accuracy not
    guaranteed, use at your own risk. It joins `SECTIONS`.
  - **Open and closed sections** (owner, 2026-12-05; src/ui/sections.js). Every section starts closed
    (index.html has no `open` attributes). localStorage `sections` holds the viewer's explicit choice per
    section, `{"planner":"open","ranges":"closed"}`; the old `openSections` and `closedSections` keys are
    removed on load, not migrated. On a plain load a saved choice wins. Data in the link or address bar
    (non-default fields, or its own weapon) opens a section only when it has no saved choice. A link with a
    destination (`s=X`, or a v1 single-prefix link) opens only X, closes every other section, and saves
    that. A viewer's toggle, and a page-made open (openSection, e.g. "Recommended rolls for X"), save that
    section's choice.
- **URL v2 rules:**
  - `ver=2` comes first, then `w` (the global weapon), or `c` (class) when there's no weapon, then `s`
    (destination section, only on copied section links), then each section's non-default fields.
  - `X.weapon`/`X.cls` appear only for overrides.
  - Parameter order is canonical, so equal states give equal strings.
  - Unknown weapons and stat ids are dropped on decode, never applied.
  - The live address bar holds the full state. A section's "Copy link" holds the global, `s`, that section's
    fields and its override, plus any other section's override.
- Before step 1, Phase 0.3 moves the per-section codecs and the splice-inheritance math into pure, tested
  functions, and adds golden tests for `gradeRoll`, `fittingShapes`, `splicedRollWindow` and the Felarx Viral
  plan.

## Phase 2 — Design (owner decisions, 2026-12-05)

Already done before Phase 2: automatic example data was removed in 45d090f. The weapon box is a native
datalist (dom.js), which stays.

### Decisions

- **Shared weapon picker: its own sticky row, at every width** (owner's choice). Row 1 holds the section
  links and Ko-fi; row 2 holds Weapon (search box), class dropdown and a `?` with the old hint text. Both
  rows stick together as one `<nav>` block. The 5-button class control stays inside each section.
- **Stat selector: grouped `<select>` first, then a custom search box** (type to filter, groups, keyboard).
- **Load example: the weapon applies to that section only**, always, through `bind.carry()`. A fresh visit
  then shows "Only in this section · Use shared (…)", which the owner accepts. The button exists only while
  the section is empty, so it never overwrites input.
- **Copy: plain wording.** ASD-STE100 Simplified Technical English was tried and dropped (owner, after
  seeing it on the page). Short, direct sentences; the Warframe terms stay as they are. Drafts are below.
- Taken with the recommended default: help is a `<details>` that floats on desktop and sits in the text flow
  below 600px; nav labels are short (Ranges · Goal · Recommended · Planner · Grader); Impact, Puncture and
  Slash go in Core; spliced faction stats go in Spliced.

### Copy drafts (plain)

- Tagline: "What a riven can roll, how good yours is, and what the one you want will cost."
- Meta description: "Warframe riven tools: stat ranges, a goal calculator, recommended rolls, a Kuva build
  planner and a riven grader."
- Intro: "Pick a weapon in the bar below and every tool uses it. Start with:"
- Shortcuts, in this order: Grade my riven → v · Can I roll this value? → g · Plan a riven's Kuva → p · What
  to roll for → a · Look up stat ranges → r.
- Blank states:
  - Calculator: "Choose a stat and a target value to see which shapes can reach it, how likely each is, and the
    grade it would get."
  - Grader: "Drop or paste a screenshot above, or add the stats by hand. Each one gets its roll on the ±10%
    scale and a letter grade."
  - Planner (not a warning any more): "Choose the riven you want. The planner finds the cheapest order of
    cycles, locks and splices, and the Kuva it's likely to cost."
  - Ranges Splice lookup and Recommended rolls keep their sentences.
- No-JS line (static, hidden by main.js): "This page needs a browser with JavaScript modules."

### Design

- **Nav markup** is static HTML after the header: `<nav class="site-nav" aria-label="Sections">`, links
  `<a href="#ranges" data-section="r">` etc., `#shared-weapon` moves into the nav's second row (main.js mounts
  on the same id), Ko-fi becomes a quiet outline link (accent text and border, no fill), icon only below
  700px. Delete the fixed `.donate` rules and the header padding reserved for it (style.css ~50–80).
- **Clicks** (new src/ui/nav.js): plain clicks call `preventDefault` — otherwise the hash changes and
  `watchHash` (hash.js) reloads the page. Modified clicks still open a new tab. Then `openSection(prefix)`,
  scroll with the bar height subtracted, focus the `<summary>` with `{preventScroll:true}`. Intro shortcuts
  use the same handler via `data-section`. Never put bare `#fragment` links in help text.
- **Scroll offset**: one `scrollToSection(details)` helper, smooth only without `prefers-reduced-motion`,
  used by sections.js (both scroll calls). `--nav-h` is measured on load and resize;
  `.panel{scroll-margin-top}` and `html{scroll-padding-top}` use it. No ResizeObserver.
- **Active link**: rAF-throttled scroll/resize listener calling pure `activeSection(tops, navBottom,
  atPageBottom)`; the active link gets `aria-current="location"` and a 2px underline. No
  IntersectionObserver.
- **Narrow screens**: the link strip scrolls sideways; pure `overflowCue(scrollLeft, clientWidth,
  scrollWidth)` toggles edge fades with ‹ › (pseudo-element gradients, no `mask-image`). The strip's
  `scrollLeft` follows the active link (no `scrollIntoView`).
- **Keyboard**: plain links in Tab order, `:focus-visible` rings, no menu or tab roles.
- **Help** `helpTip(key, name, content)` in dom.js: `<details class="help"><summary><span
  aria-hidden="true">?</span><span class="visually-hidden">Help: name</span></summary><div
  class="help-body">…</div></details>`. `setupHelp()`: Esc closes and refocuses, outside click closes, one
  open at a time, open state kept per key across re-renders. Never inside a panel `<summary>` or inside a
  `<label>`. First uses: the shared-weapon hint and the "Only here" toggle (title → `?`).
- **Stat groups**: pure `statGroup`/`groupOptions` in src/stat-groups.js; `select()` gets an optional
  `groupOf` and emits `<optgroup>`. Blank choices ("—", "Don't care", "None") come first, ungrouped.
- **Search box** `statPicker` (WAI-ARIA editable combobox with list autocomplete): substring filter, optional
  aliases (CC, CD, SC, MS, FR, IPS); ↓/Alt+↓ open, ↑↓ Home End move, Enter picks, Esc reverts, blur picks only
  a single match else reverts, option clicks use mousedown+preventDefault. Pure key reducer in
  src/ui/combo-model.js. Needs `rerender(root, build)` in dom.js, which restores focus by `data-key`. The
  planner's "or" lists get real names ("Positive 1 alternative 1").
- **Blank states** `blankState({lead, example?})` in dom.js, shown only while the section is empty.
  Examples live in src/examples.js as field objects fed through the url-v1 decoders:
  - Calculator: Tenet Agendus (melee), parryAngle ≥ 100 (`++-` best at 100%).
  - Grader: Soma, damage +267.2, electricity +138.7, ammo maximum −31.7.
  - Planner: Felarx, spliced Viral, positives Cold and Toxin, curse Critical Chance, any shape.
  - Ranges Splice lookup: Felarx, `++-`, Ammo Maximum −58.5 (in range for a shotgun, pistol and archgun, not for a rifle or melee).
  After loading, focus moves to the results summary.
- **Also**: `content:'▸' / ''` on the summary marker, `aria-hidden` on the 🚧 in the Recommended heading,
  fix `.field.weapon input` width being overridden (style.css ~194–200).

### Commits

C1 help control · C2 nav shell, Ko-fi, compact picker row · C3 nav clicks and scroll offset · C4 active link
and overflow cue · C5 intro, tagline, shortcuts, no-JS line · C6 stat groups · C7 combobox logic · C8
combobox DOM and `rerender`, calculator only · C9 combobox in ranges and grader · C10 combobox in planner ·
C11 blank states · C12 Load example · C13 docs.

### What was built (C6 to C13)

- **Groups** (src/stat-groups.js): Core, Elements, Faction damage, Gun, Melee, Spliced. Impact, Puncture and
  Slash sit in Core. `select()` takes an optional `groupOf` and emits optgroups; blank choices stay first
  and ungrouped.
- **Stat search** (src/ui/combo-model.js, src/ui/combobox.js): an editable combobox (list autocomplete) in all
  11 stat pickers. Matching is a case-insensitive substring of the name, or an alias (CC, CD, MS, IPS and so
  on) that is equal or a prefix. The pure key reducer is unit-tested. Options use mousedown with
  preventDefault so the input keeps focus. Blur commits only a single non-empty match, else reverts.
- **`rerender(root, build)`** (dom.js) restores focus (and selection) to the element with the same `data-key`.
  Shared helpers set keys: segmented `name|opt`, select its label, `only-here`, `weapon`, `copy-link`;
  section modules add their own (`stat-N`, `value-N`, `lock-N`, `my-value-N`...).
- **Deferred-change rule**: a `change` handler that triggers a re-render runs on `setTimeout(0)` (numberBox,
  weaponPicker, ranges `sp-value`), and so does the combobox blur, so a re-render does not steal focus from a
  Tab.
- **Blank states** (src/blank.js, `blankState` in dom.js): plain leads, pure `isBlank*` helpers with tests,
  for the calculator, grader, planner, Splice lookup and picks.
- **Load example** (src/examples.js, `decodeExample`): shown only while the section is empty. The weapon goes
  through `bind.carry` (this section only), then focus moves to the `data-summary` element.
- **Table scrollbar**: `refreshTables()` in table-scroll.js is called after OCR, importer and worker results.
- **Review fixes**: `tableWrap()` (dom.js) builds the table, its cue wrapper and its proxy scrollbar whole, so
  table-scroll.js no longer moves nodes (that dropped focus). The stat list is sorted by group so each
  heading appears once. Blur takes an exact label first. The nav strip moves only when the active link
  changes, the bottom rule needs a page that can scroll, and a nav click holds its link until the viewer
  scrolls. A blur commit waits for the pointer's release, so it cannot swallow a click. A bare `#ranges` style
  address opens that section.
- **Owner Firefox-check fixes**: the blank sentence and Load example sit at the top of the section body (the grader: above the screenshot drop zone, in `#grader-blank`; Recommended: below its unfinished warning). Shape,
  comparison, rank and roll-on-shape are preferences, not input: they do not hide Load example, and the example
  keeps the viewer's shape and rank (the Splice lookup value comes from `range()` for that class, shape and
  rank; the grader example is a rank 8 riven, so it sets rank 8). The bar stays pinned at every zoom
  (a briefly tried "stop pinning when too tall" rule was removed; it was not what fixed Tab). The last nav link is active only with its heading at the bar's
  bottom edge, or at the end of the page with that section open; nothing is active at the top. An open help
  closes on focus or a click outside it. A stat-search blur by click settles like Tab (exact label, then a
  single match).
- **Planner shape**: the shape banner (`shapeBanner` in dom.js): a bordered block with an accent header,
  "Choose your riven shape", over equal-width ++ / ++- / +++ / +++- buttons styled like the other
  segmented controls (the owner rejected a custom look and coloured glyphs). It is a radio group (the header names it; Tab reaches the chosen or first usable button, the
  arrows, Home and End move and choose; `stepRadio` in src/radio.js). The goal calculator uses the same banner
  on its own line (++ by default). The planner starts with no shape: only the banner and a small "Not sure?
  Find the cheapest shape" button show, and the blank sentence says to choose a shape. Choosing one shows
  only the boxes it has (++: Positive 1-2, no Negative; ++-: Positive 1-2 and Negative; +++: Positive 1-3; +++-: all four). The
  cheapest-shape button is today's Any mode with all four boxes; an old link with stats and no shape (or
  shape=any) opens in it. A hidden box keeps its value and switching back restores it, but the plan, the
  blank check and the link ignore it (src/planner-shape.js). A shape that cannot hold the shown positives
  plus the spliced stat is disabled (greyed, struck through), not removed. Load example from no shape picks +++-.
- **Stat search**: typed words must start words of the label, in order ("crit ch" finds Critical Chance);
  a plain substring and aliases still match.
- **Correction**: the -58.5 Ammo Maximum Splice example is in range for shotgun, pistol and archgun, not
  "shotgun only".
- Not verified in a browser (none available to the builder): combobox DOM, list placement, focus after a pick,
  themes, narrow widths.

## Phase 3.1 — what was built

- **Stat ranges views**: a muted line under the controls says what the view is for. All stats: "Every stat's
  possible positive and negative values for a weapon class." Compare shapes: "One stat's range on each of the
  four shapes, side by side." Splice lookup: "Enter a stat and value from one parent riven to see what it can
  splice into." plus a `?`.
- **Shape notation**: one help text (`SHAPE_NOTATION` in dom.js): "Each + is a positive stat slot and each - is
  a negative (curse) slot. ++ has two positive slots and no negative. ++- has two positive and one negative. +++
  has three positive and no negative. +++- has three positive and one negative. The symbols count slots; they
  say nothing about how strong a stat is." A `?` sits beside the Shape control in All stats and Splice lookup,
  in the Shape column head of Compare shapes, and beside both shape banners (outside the banner, which clips
  its content; not in the radio buttons). `shapeBanner` takes `{title, help}`.
- **Splice lookup help**: "Enter the value the game shows on that parent riven, not a ±10% roll percentage.
  Type a curse with its minus sign, like -58.5. Pick that riven's shape and rank, because the same value is a
  different roll on each. The table lists the stats it can splice into and the least value each one inherits.
  The other parent may give a better roll, so a result can be higher."
- **Goal calculator**: the blank sentence now carries the workflow: "Choose a weapon and a stat, enter the value
  you want, and see which shapes can reach it, how likely each is, and the grade it would get. The example is
  Tenet Agendus with 100% Parry Angle." (shown while the section is empty, so it is not said twice). The banner
  header is "Shape for roll conversion"; its `?` says: "The same roll shows a different value on each shape.
  This only changes how the value you type converts to the ±10% roll, and back. It does not choose which
  shapes are checked: the results list every shape." followed by the shape notation. The planner keeps
  "Choose your riven shape".
- **Faction damage**: `factionDisplay` (ui-math.js) gives "×1.60 to ×1.74" with "+60.1% to +73.5%" muted
  after it, in the Stat ranges cells and the calculator's Range and "Closest" cells. Display only: engine,
  input parsing, URLs, and the summary sentences (still "x1.60") are untouched.

- **3.1 leftover**: the Goal calculator's summary sentences, "grades as" header and quirk line show "×1.60"
  (a local `shown` in calculator.js over the engine's `format`, which still returns "x1.60"). `format()` output
  is not parsed back, used in URLs or tests; the other panels that call it are unchanged.

## Phase 3.2 — what was built

- **Order**: Recommended rolls stays one section. The warning, weapon controls and "Only here" line are as
  before; then the community picks (the sheet's rolls, then Brozime's), the sheet credit, one muted line, and
  the collapsed damage analysis.
- **The line**: "Community picks are what players recommend. The damage analysis is this site's own calculation
  from a model, so the two can disagree."
- **Damage analysis**: a native `<details>` ("Damage analysis (the site's own calculation)") holding the whole
  damage model block unchanged. Its open state is a module variable (`analysisOpen` in picks.js), so it
  survives re-renders. The model is built only while it is open (it was built whenever the section was open).
  It is hidden with no weapon.
- **Provenance**: each sheet roll card says "From the Rolls & Resources sheet."; Brozime's card already had
  its "From his Top Rivens notes" line with links. Rationale is the notes the data carries (shown as before).
  Nothing new was invented.
- **Assumptions**: a `?` ("What this assumes") inside the analysis, written from what the model code does:
  best build found around each riven (eight slots, an arcane), fights against the chosen target at the sustained
  rate, median rolls on the chosen shape, spliced stats keep the better of two rolls, the fight kind decides
  what counts, a guide not proof. It points to the existing "How builds are judged" box for the rest.
- **Comparing**: the model tables already had a Community column (Top pick, Listed, For X). The analysis
  now says so in one line: "The Community column marks each stat against the picks above." No new
  agree/disagree computation.

## Phase 3.3 — what was built

- **Staged form** (src/ui/planner.js): weapon row, then light headings (`stageHead`, no cards or borders):
  "Target riven" (shape banner, spliced, positives, curse), "Starting point", "Your riven" (only for "The riven
  I have"), then "Your plan", "The route" and "Where are you now?" in the result. The blank lead stays at the
  top and is not repeated; it is the required explanation while the planner is blank.
- **Help**: `?` beside "Target riven" (the target is the stats, the curse if any, and the shape), the
  cheapest-shape button (how a shape requirement works), Spliced, every "+ or" box and the curse's, and
  "Starting point". Visible text stays one short line; no bare `#fragment` links.
- **Starting point**: the choice is labelled "The riven I have (optional)" next to "A fresh riven", with a
  muted line saying it is optional. No new mode switch. A muted line with "Open the Riven grader" (opens that
  section) says to press "Plan from this riven" for a screenshot or inventory riven; it shows under a fresh
  start and under "Your riven". Grader and Recommended-rolls hand-offs are unchanged and fill the same state
  as typing by hand.
- **Comparison (≤ = ≥)**: `segmented()` (dom.js) gained optional `roving` (one Tab stop, arrows/Home/End move
  and choose, via `stepRadio`), `names` (accessible name per button) and `className`. The planner's value
  operators use it: names "at most", "exactly", "at least", group "<field> comparison", `.segmented.op` with
  44px targets (36px with a fine pointer) and a bold chosen button. Other segmented controls are unchanged.
- **Result**: three figures (On average, Half of runs within, 9 in 10 within; Kuva large, cycles under). The
  cheapest-shape note and the splice-recipe alternatives stay as short notes. The assumptions paragraph is
  behind the `?` beside "Your plan", word for word.
- **The route** (src/plan-route.js, `planRoute`): numbered steps with a text tag (Lock, Cycle, Splice) and a
  different border style each, so colour is not the only cue. The engine returns, for each situation, the move
  and the expected Kuva still to pay, but not which situation comes next, so the route is read off those
  figures. From the start (the fresh start, or your riven's row) the next situation is the one in the same
  stage with one more wanted stat and the least Kuva still to pay (ties are shown as "A or B shows"). A step's
  Kuva is the expected Kuva still to pay before it, less what is still to pay after it. A splice is free; the
  small gap across it goes to the next step. The last step ends at 0, so the steps add up to the average
  exactly, and the running total is average less what is still to pay. This uses only `steps[].kuva`. Nothing
  in src/planner.js changed. A route is the usual order, not a promise (the `?` says so); the table covers
  every case. The splice step carries the parents' roll needs as a muted clause. With a riven you have whose
  shape does not fit the target there is no route, only the existing "cycle it unlocked" line.
- **Where are you now?**: the same rule list as before (moved unchanged to `ruleList`), then
  `mirrorGroups`: two rows merge when, with their stats made anonymous (every ordering tried), they ask for
  the same traits with the same signs, make the same move, are in the same stage, and show the same cost text.
  That is the same case with the stats swapped, such as "has Cold" and "has Toxin", or "has Cold and curse
  Toxin" and "has Toxin and curse Cold". A merged row of single stats reads "Has Cold or Toxin" and "Lock the
  one it has"; otherwise it shows the first case and a muted "Same with the stats swapped" line. Different
  costs never merge. "Show all N cases" folds the full tables (N = the unmerged rows) and appears only when
  merging removed rows; its open state is kept in `casesOpen`.
- **Tests**: test/plan-route.test.js covers the route (shares sum to the Felarx Viral average, in order, the
  splice free, a no-splice plan, a start from a riven), `ruleList`, and the mirror key and groups. The
  Felarx Viral golden and the rest of the engine tests are untouched; `npm run baseline`: nothing moved.
- Not verified in a browser (none available to the builder): layout, help placement, touch target size, focus
  after a comparison change, the narrow-width wrap. See docs/phase3-firefox-check.md.

## Phase 3.4 — what was built

- **Input choice** (src/input-mode.js pure, src/ui/inputs.js DOM): a compact `segmented` (roving, `.input-mode`,
  40px buttons) "Enter a riven by: Screenshot · Manual · Inventory", Screenshot first, held in memory only (no URL
  field). Choosing only shows and hides parts of the section (`visibleParts`); nothing is cleared, so grader rows, a
  read's status and import results survive switching away and back. A link that carries grader rows starts on Manual.
- **Section layout** (index.html): `#grader-input` (the choice), `#grader-blank`, `#ocr-body` (the zone), `#grader-body`,
  `#ocr-status` (the read's result, now after the grader so "above" is true and the grader leads), `#import-body`.
- **Screenshot**: paste or drop anywhere still reads, from any choice, and switches to Screenshot with the section
  opened. A good read loads the grader, collapses the zone and folds the choice into "Read from your screenshot. Check
  each value below and fix any that is wrong." with **Try another input method** (focus goes to the chosen input). Multi-card
  screens work the same. A failed read keeps the image in memory (`lastShot`): the message and "Try this screenshot
  again", zone still open. An image with no stats says to crop and drop it again. OCR code is untouched.
- **Manual**: the same grader inputs as OCR; a one-line hint (format, padlock). On a narrow window the stat takes a line,
  the value, padlock and remove wrap under it with a divider, and touch-sized buttons on coarse pointers.
- **Blank lead** is shorter and no longer says "above"; "Load example" switches to Manual so the rows show.
- **Inventory**: titled "Import your whole inventory": grades every unveiled riven at once from the exact rolls the
  game stored; to grade one riven use Screenshot or Manual. Errors sit in a message line above the results and never clear
  the last good import; each says what to do next, and the file box resets so the same file can be chosen again.
  "Open in grader" switches to Manual.
- **Privacy wording** (matches the code): screenshot and inventory file are read in the browser and not uploaded. The
  OCR library and English data are downloaded from CDNs on first use (src/ocr-read.js loads tesseract.js from
  cdn.jsdelivr.net). Only the share card sends anything, and only on "Send anonymously", to the site's Discord webhook
  (src/ui/share.js): for a screenshot the image (if under 8 MB), the read rows, the corrected grader rows, the OCR text
  and the page address; for an import each riven's weapon, rank, rerolls, mastery requirement and exact rolls (not the
  file). "Don't ask again" stores a flag in localStorage. Each is behind a `?` beside its controls.
- **Results**: a large overall letter with "Average roll · Shape · rank" and a `?`; per-stat grade cells tinted by tier
  (S and A, B, C and F; the letter is always shown). Column order is unchanged (moving Grade first would have meant
  reworking the splice and "can't be" rows). The `?` holds the scale, the rounding spans, how the overall grade is
  averaged and the curse setting; the long note under the table became one line.
- Not verified in a browser (none available to the builder): see docs/phase3-firefox-check.md.

## Phase 4 — what was built (fb25382)

- One `:focus-visible` ring (2px accent) on every control; the special cases only move or recolour it.
- `--on-accent` for text on the accent fill: dark-theme white on #a98bff was 2.7:1, dark text is about 6.8:1. Light is unchanged.
- Placeholders use `--muted` (dark was 3.7:1). Checkboxes 1.1rem, 1.4rem on touch. The help `?` keeps its look but
  gets a hit area 4px wider each side, 10px on touch. Link-buttons and the splice toggle are at least 24px tall.
- Shape buttons carry names ("++-: 2 positives, 1 negative"). An open help shifts left to stay in the window.
- Warnings start with ⚠ (read as "Warning:"). The Splice lookup's value box gets `aria-invalid` and points to its
  warning. `prefers-reduced-motion` turns off transitions and smooth scrolling.
- Audit (headless Chrome, both themes, 1280/800/390): no contrast failures, no unnamed controls, no skipped headings,
  no page overflow. Hand check: the "Phase 4 hand check" artifact.

## Phase 5 — automated checks (2026-12-08, at fb25382)

- `npm test`: 485 pass. `npm run baseline`: nothing moved against 2026-11-10.
- Headless Chrome, no console errors or warnings in any run:
  - Shared weapon reaches all five sections; "Only here" overrides one; one and two overrides survive in links and
    reloads; a shared change leaves an override alone; unticking reverts it; the hash drops the override.
  - Links open just the sections they name; v1 links (r., g., p., v.) still decode; six malformed hashes load a clean
    page; `#planner` opens and scrolls to it; open sections are kept in localStorage only, never in the hash.
  - The page uses replaceState, so Back and Forward leave the page rather than step through edits.
  - "Load example" is offered only in a blank section and sets that section's own weapon; the others keep theirs.
  - Screenshot paste and drop (on Manual, on Inventory, with the grader closed) read the Cinta fixture; an inventory
    file imports (4 rivens, 1 veiled) and "Open in grader" and "Plan from this riven" carry the riven on.
- Left for the owner: Firefox, Safari, Pale Moon and the best-effort browsers (5.3), and the post-deploy smoke test.
