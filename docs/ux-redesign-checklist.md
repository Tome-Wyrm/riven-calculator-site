# **Riven Calculator UX Improvement — Implementation Checklist**

This plan consolidates the seven UX review sections and the final Q&A decisions into a dependency-aware implementation sequence.

The guiding constraint is that **this is a substantial application with established domain logic, not a disposable UI prototype**. The work should improve navigation, comprehension, and usability without casually changing the calculations that make the tool valuable.

## **Implementation principles**

- **Preserve calculation integrity.** UX changes must not silently alter Riven formulas, probability distributions, Kuva costs, stat conversion, or other domain mechanics.
- **Separate domain logic from presentation.** Any intentional calculation change must be independently identified, justified, implemented, and validated.
- **Preserve functionality.** Existing workflows and capabilities may be redesigned or replaced, but functionality should not disappear as a side effect.
- **Prefer small, cohesive changes.** Make ordinary tasks commit-sized and independently reviewable. Allow larger tasks when architectural dependencies warrant them.
- **Investigate high-risk changes first.** In particular, global weapon state and its interactions with every tool require architectural investigation before implementation.
- **Use progressive disclosure.** Keep advanced capabilities accessible without making every explanation and control permanently visible.
- **Optimize for desktop first.** Firefox is the primary development and testing browser. Mobile remains functional, but desktop usability takes precedence.
- **Keep deployment gated.** Do not publish an incomplete phase. Each phase must pass its relevant regression and acceptance checks.

# **Phase 0 — Baseline, investigation, and safeguards**

Required before implementation

The purpose of this phase is to establish what currently works, identify architectural risks, and make later regressions detectable.

## **0.1 Establish the baseline**

- Run the existing automated test suite and record its current results.
- Record existing build, lint, and type-check results, where applicable.
- Identify the current calculation paths affected by the proposed UX work.
- Capture representative known-good outputs for:
  - Stat range calculations.
  - Riven stat-value conversions.
  - Goal calculator results.
  - Riven grading.
  - Build planner probabilities.
  - Build planner expected Kuva costs.
  - Splice calculations and inherited stat values.
- Capture representative URLs and the application state they currently encode.
- Record the current behavior of weapon selection and weapon-specific settings in every major section.
- Identify existing browser storage, URL state, and section expansion mechanisms.

**Acceptance criteria**

- There is a reproducible baseline against which later changes can be compared.
- Existing failures are documented rather than accidentally attributed to new work.
- Representative calculations have concrete expected outputs, not just informal descriptions.

## **0.2 Investigate global weapon state**

High-risk architectural task

- Map every section that consumes weapon-specific information.
- Identify all current weapon selection controls and their data sources.
- Identify where weapon data is copied, derived, cached, or independently stored.
- Trace how weapon-specific values influence:
  - Stat ranges.
  - Goal calculator.
  - Recommended rolls.
  - Build planner.
  - Riven grader.
  - Inventory import.
- Identify settings that are genuinely global versus settings that are naturally section-specific.
- Identify any existing behavior that depends on independent section state.
- Identify synchronization hazards, stale-state risks, and circular dependencies.
- Determine how weapon changes should propagate to sections with no overrides.
- Determine how weapon changes should interact with sections that have explicit overrides.
- Identify which state belongs in the shared domain model and which belongs in local UI presentation state.

**Acceptance criteria**

- There is a documented state ownership model.
- Every affected section has a defined inheritance and override behavior.
- No implementation begins on the shared weapon-state migration until the consequences for all affected tools are understood.

## **0.3 Establish regression protection**

- Create regression fixtures from the baseline calculation outputs.
- Add tests for representative stat conversion cases.
- Add tests for representative probability and expected-cost cases.
- Add tests for relevant splice and inheritance behavior.
- Add URL serialization and deserialization round-trip tests.
- Identify tests that should be run after presentation-only changes.
- Identify tests that must be run after domain-model or calculation changes.

**Acceptance criteria**

- A presentation change can be checked against known-good calculations.
- A state or serialization change can be checked against known-good application state.
- Calculation regressions are detectable independently of visual testing.

# **Phase 1 — Shared application architecture**

High-risk foundation

This phase should be completed before individual tools are redesigned around shared weapon context.

## **1.1 Introduce authoritative shared weapon state**

- Define a single authoritative active weapon object.
- Define the weapon fields that are globally shared.
- Establish a single source of truth for weapon selection.
- Migrate the first section to consume the shared weapon object.
- Verify that changing the shared weapon updates the consuming section correctly.
- Migrate the remaining sections to consume shared weapon state.
- Remove redundant independent weapon state where it is no longer needed.
- Verify that sections do not retain stale weapon information after a global change.
- Verify that weapon metadata remains synchronized with its authoritative source.
- Test transitions between weapons with substantially different characteristics.

**Acceptance criteria**

- There is one authoritative active weapon.
- Sections without overrides consistently use that weapon.
- Changing the global weapon does not produce stale or contradictory section state.
- Existing calculations receive the same effective weapon data they received before the migration.

## **1.2 Implement section-specific overrides**

- Define a consistent representation for section-specific weapon overrides.
- Establish how an override inherits unspecified values from the global weapon.
- Implement override creation.
- Implement override removal and reversion to global values.
- Make active overrides visible in the relevant section.
- Provide an obvious way to revert an override.
- Support partial overrides where practical.
- Ensure global weapon changes propagate through fields that are not overridden.
- Ensure overridden fields remain stable when the global weapon changes.
- Test transitions between global and overridden values.
- Test multiple sections holding different overrides simultaneously.

**Acceptance criteria**

- Each section inherits global weapon context by default.
- Overrides are explicit, visible, and reversible.
- Partial overrides do not accidentally freeze unrelated global settings.
- One section's override does not unexpectedly modify another section.

## **1.3 Separate shared state from presentation preferences**

- Identify domain/application state that should be shareable.
- Identify local presentation state that should not normally be shared.
- Keep section expansion preferences local.
- Keep active navigation state local unless explicitly needed for a shared link.
- Keep transient UI state out of the shared calculation model.
- Ensure presentation preferences cannot silently modify calculation inputs.
- Establish clear boundaries between persisted preferences, shared URL state, and transient component state.

**Acceptance criteria**

- Sharing a calculation does not accidentally share unrelated UI preferences.
- Local presentation changes do not alter calculation results.
- Shared state remains understandable and predictable.

## **1.4 Redesign URL state serialization**

- Define a canonical URL state schema.
- Serialize global weapon context once.
- Serialize only meaningful section-specific overrides.
- Preserve calculation inputs and relevant results.
- Avoid duplicating global settings in every section.
- Include a URL schema version.
- Implement deserialization for the new schema.
- Validate imported URL state before applying it.
- Reject or safely ignore malformed and unsupported values.
- Establish defaults for missing fields.
- Avoid silently accepting invalid weapon or stat identifiers.
- Implement canonical/minimal URL generation.
- Verify that serializing equivalent states produces equivalent canonical URLs.
- Test URL round trips across all relevant tools.
- Decide how older URL formats will be handled.
- Preserve older links where reasonably convenient, but do not compromise the new architecture solely for strict backward compatibility.

**Acceptance criteria**

- A shared URL restores the intended weapon, overrides, and calculation inputs.
- Global weapon context is not redundantly serialized.
- Invalid input cannot corrupt application state.
- URL behavior is deterministic and covered by tests.
- Older URLs may be intentionally unsupported if preserving them would materially complicate the architecture.

## **1.5 Implement section-aware shared links**

- Support links that open a specific section.
- Ensure copying a link from a section identifies that section as the primary destination.
- When there are no section overrides, expand the destination section.
- When multiple sections contain explicit overrides, expand those sections as well.
- Scroll to the originating section after restoring state.
- Keep unrelated sections collapsed.
- Ensure section expansion and scrolling work after URL state has finished loading.
- Test links with:
  - No overrides.
  - One section override.
  - Multiple section overrides.
  - A destination section with no override.
  - A destination section that also has an override.

**Acceptance criteria**

- A shared link makes it clear which section it is primarily about.
- Sections containing meaningful shared overrides are visible.
- Unrelated sections do not expand unnecessarily.

## **1.6 Phase 1 integration gate**

- Run the full existing test suite.
- Run all calculation regression fixtures.
- Run URL serialization and deserialization tests.
- Verify shared weapon changes across every affected section.
- Verify section override isolation.
- Verify browser refresh and direct-link behavior.
- Manually test representative workflows from each tool.
- Review the architecture for redundant or conflicting state.
- Do not proceed until the shared state model is stable.

# **Phase 2 — Global navigation and reusable UI patterns**

This phase establishes consistent interaction patterns that the individual tools can reuse.

## **2.1 Navigation structure**

- Introduce a sticky section navigation bar.
- Add links to the major application sections.
- Ensure navigation links expand their destination section.
- Ensure navigation links scroll to the appropriate heading.
- Add active-section highlighting.
- Ensure active-section tracking works while scrolling manually.
- Make the navigation horizontally scrollable on narrow screens.
- Provide a visual cue when additional navigation items are available off-screen.
- Ensure navigation does not obscure section headings after scrolling.
- Verify navigation behavior with keyboard input.

**Acceptance criteria**

- Users can identify where they are and move directly between major tools.
- Navigation remains usable at desktop and narrow viewport widths.
- Navigation does not interfere with content or keyboard interaction.

## **2.2 Section expansion behavior**

- Make sections collapsed by default on fresh visits.
- Ensure section headings clearly indicate their expansion state.
- Make expansion and collapse behavior consistent throughout the application.
- Add automatic expansion when navigating to a section.
- Add automatic expansion when loading a section-specific shared link.
- Remember section expansion preferences locally.
- Ensure local preferences do not leak into shared URLs.
- Test direct links to collapsed sections.
- Test multiple expanded sections.

**Acceptance criteria**

- Fresh visits start with a manageable overview.
- Users can expand multiple sections when useful.
- Navigation and shared links reliably expose their destination.

## **2.3 Workflow introduction and shortcuts**

- Add a concise introduction explaining the application's purpose.
- Add shortcuts to common workflows.
- Ensure shortcuts navigate to the appropriate sections.
- Avoid duplicating detailed tool explanations in the introduction.
- Replace the outdated application subtitle.
- Keep the introduction compact enough that it does not dominate the initial viewport.

**Acceptance criteria**

- A new user can understand what the application does and where to begin.
- Returning users can move quickly to their preferred tool.

## **2.4 Ko-fi placement**

- Move the Ko-fi link into the navigation bar.
- Position it unobtrusively toward the right side.
- Ensure it does not compete visually with primary navigation.
- Verify that it remains usable on narrow screens.
- Preserve the existing destination and functionality.

## **2.5 Reusable contextual help**

- Establish a consistent contextual help control.
- Use a recognizable `?` affordance.
- Provide accessible names for icon-only help controls.
- Use concise explanations for common interactions.
- Keep detailed technical explanations available without permanently occupying screen space.
- Ensure help content is keyboard accessible.
- Ensure help controls work in both themes.
- Use consistent positioning and behavior across sections.

**Acceptance criteria**

- Help is available where it is needed.
- Technical explanations do not clutter the default interface.
- Help controls are usable without a mouse.

## **2.6 Reusable selectors and form controls**

- Establish a consistent pattern for searchable stat selection.
- Support filtering by stat name.
- Consider grouping stat options into Core, Elements, Faction, and Spliced categories.
- Use consistent control sizing and spacing.
- Ensure selectors work with keyboard navigation.
- Ensure controls have accessible names.
- Establish a consistent pattern for explicit Load example buttons.
- Remove automatic example prepopulation where it currently occurs.
- Ensure examples can be loaded without unexpectedly overwriting unrelated user input.

**Acceptance criteria**

- Common controls behave consistently between tools.
- Users can find stats without scrolling through an unnecessarily long list.
- Example data is always an intentional action.

## **2.7 Shared blank states and explanatory copy**

- Establish a consistent approach to blank-state explanations.
- Explain the purpose of a tool before the user has entered data.
- Keep descriptions short and task-oriented.
- Ensure important instructions remain visible when the tool is empty.
- Avoid duplicating explanations once a user has begun working.
- Ensure blank states do not consume excessive vertical space.

# **Phase 3 — Individual tool improvements**

The shared architecture and UI patterns should be stable before these tasks begin. Each tool should be implemented and tested as a relatively independent unit.

## **3.1 Stat ranges and Goal calculator**

### **Stat ranges navigation and explanations**

- Add a short description beneath the All stats view:
  - Browse possible positive and negative stat values by weapon class.
- Add a short description beneath Compare shapes:
  - Compare stat ranges across the four Riven shapes.
- Add a short description beneath Splice lookup:
  - Enter a displayed stat and value from an existing Riven to find possible spliced outputs.
- Keep the existing Stat ranges visual layout.
- Avoid a wholesale redesign of the existing presentation.

### **Shape notation**

- Add a concise explanation of the four shape notations.
- Document `++` as two positive slots and zero negative slots.
- Document `++-` as two positive slots and one negative slot.
- Document `+++` as three positive slots and zero negative slots.
- Document `+++-` as three positive slots and one negative slot.
- Add a contextual help control for shape notation.
- Explicitly explain that symbols indicate stat slots, not stat strength or number of displayed stats.

### **Splice lookup**

- Explain which parent Riven's information the user should enter.
- Clarify that the input is the displayed stat value.
- Clarify that negative curse values should be entered with their negative sign.
- Explain the role of the selected shape.
- Explain the role of Riven rank.
- Explain that the lookup reports possible spliced outputs.
- Explain minimum inherited values.
- Note that the other parent may produce a better inherited roll.
- Explicitly state that the lookup uses displayed values, not normalized roll percentages.
- Add contextual help for the more technical details.

### **Goal calculator**

- Add a concise explanation of the workflow:
  - Choose a weapon.
  - Choose a desired stat.
  - Enter a target value.
  - See which shapes can achieve it, the likelihood, and the grade.
- Use Tenet Agendus with 100% Parry Angle as an illustrative example.
- Rename the shape selector to **Shape for roll conversion**.
- Explain that the selector affects conversion between displayed values and normalized ±10% roll percentage.
- Explicitly explain that it does not determine which shapes are evaluated.
- Add contextual help for the technical conversion behavior.
- Implement searchable stat selection using the shared selector pattern.
- Ensure faction damage values display the multiplier as the primary value.
- Display the percentage as secondary, muted information.
- Example presentation: `×1.60 to ×1.74` with `+60.1% to +73.5%` secondary.
- Verify that the presentation change does not alter faction damage calculations.

**Acceptance criteria**

- Users can distinguish the purpose of the three Stat ranges views.
- Shape notation is understandable without prior knowledge.
- Splice lookup clearly distinguishes displayed values from normalized roll percentages.
- Goal calculator users understand what the shape selector actually changes.
- Existing calculations remain unchanged.

## **3.2 Recommended rolls**

- Keep Recommended rolls as one top-level section.
- Put community recommendations first.
- Keep advanced damage analysis in a collapsed subsection.
- Explain the distinction between community recommendations and calculated damage-model output.
- Make recommendation provenance visible where available.
- Show rationale or supporting information where available.
- Make damage-analysis assumptions discoverable.
- Make it reasonably easy to compare community recommendations with calculated results.
- Preserve advanced analysis functionality.
- Use shared weapon context.
- Make any section-specific weapon override visible and reversible.
- Keep the default presentation restrained.

**Explicitly excluded from this plan**

- A separate top-level section for community recommendations and damage analysis.
- A Simple/Advanced mode toggle.

**Acceptance criteria**

- Community recommendations are the primary entry point.
- Advanced analysis remains accessible without dominating the default view.
- Users can understand where a recommendation came from and how it differs from model output.

## **3.3 Build planner**

### **Introduction and organization**

- Add a concise explanation at the top:
  - The planner finds a cost-efficient sequence of locks, cycles, and splices to reach a target Riven.
- Ensure the explanation is prominent when the planner is blank.
- Organize the interface into logical stages:
  - Choose weapon.
  - Define target Riven.
  - Set starting conditions.
  - Your current Riven, if applicable.
  - Your plan.
- Keep the stages visually distinct without excessive card or border decoration.

### **Target Riven**

- Clarify that the target definition includes desired stats.
- Clarify that the target definition includes the desired curse, if any.
- Clarify how shape requirements work.
- Clarify how spliced stats are represented.
- Add contextual help for spliced stats.
- Add contextual help for alternative acceptable stats.
- Add contextual help for shape requirements.
- Ensure the target definition remains understandable without reading long explanatory text.

### **Starting conditions and existing Riven**

- Explain what starting conditions represent.
- Explain the difference between current and target Riven configurations.
- Make current-Riven information explicitly optional.
- Support importing an existing Riven where the existing import workflow allows it.
- Support manually entering existing Riven details.
- Ensure the planner can also start from scratch with no current-Riven details.
- Ensure both workflows converge on the same target definition and planning results.
- Do not add a separate mode switch unless testing demonstrates that the unified workflow is confusing.

### **Controls and operator usability**

- Keep `≤`, `=`, and `≥` compact.
- Improve their usability on touch devices.
- Use an accessible segmented control or equivalent.
- Give operators accessible names and explanations.
- Ensure keyboard users can operate the controls.
- Ensure the selected operator is visually obvious.

### **Plan presentation**

- Make the planned action sequence easy to follow.
- Distinguish locks, cycles, and splices visually.
- Display individual Kuva costs.
- Display cumulative expected Kuva costs.
- Make the relationship between action sequence and estimated cost clear.
- Expose probability and cost assumptions.
- Keep detailed assumptions accessible without making the primary plan difficult to scan.

### **Shared state and examples**

- Use shared weapon context.
- Make section-specific overrides visible and reversible.
- Add an explicit Load example button.
- Do not automatically prepopulate the planner with example data.
- Ensure loading an example is a deliberate action.

**Acceptance criteria**

- The planner supports both starting-from-scratch and improving-an-existing-Riven workflows.
- Current-Riven information is optional and clearly labeled.
- Users understand the target, starting conditions, and resulting plan.
- The action sequence and expected costs are easy to interpret.
- Probability and Kuva calculations match regression fixtures.

## **3.4 Riven grader and inventory import**

### **Input methods**

- Add three input choices:
  - Screenshot.
  - Manual.
  - Inventory.
- Make Screenshot the default.
- Use a compact segmented selector.
- Reduce the vertical footprint of the blank state.
- Ensure switching input methods does not unnecessarily discard useful work.
- Ensure switching back to a prior input method is possible.

### **Screenshot and OCR workflow**

- Add a concise explanation of screenshot processing.
- Explain that image processing occurs locally in the browser.
- Explain that extracted values can be edited.
- After successful OCR, prioritize the editable grader containing parsed stats.
- Collapse the original screenshot input interface after successful parsing.
- Provide a clear **Try another input method** action.
- Ensure that action reopens the input method selector.
- Allow users to correct OCR mistakes without restarting the entire workflow.
- Ensure OCR failure is recoverable and does not silently discard the screenshot.

### **Manual entry**

- Make manual entry a first-class workflow.
- Ensure it is not visually treated as an inferior fallback.
- Ensure manual and OCR-generated values use the same underlying grader inputs.
- Ensure manual entry remains practical on desktop and usable on mobile.

### **Inventory import**

- Clarify what inventory import does.
- Explain the relationship between inventory import and individual Riven grading.
- Make the distinction between importing inventory and grading a specific Riven obvious.
- Add privacy assurances near the import controls.
- Ensure privacy wording accurately reflects the actual processing and data-handling behavior.
- Make inventory import errors understandable and recoverable.

### **Grading results**

- Add contextual help for grading results.
- Make the overall grade easy to identify.
- Make individual stat assessments easy to scan.
- Keep detailed grading explanations accessible.
- Add an explicit Load example button.
- Remove automatic example prepopulation where applicable.
- Use shared weapon context.
- Make section-specific overrides visible and reversible.

**Acceptance criteria**

- Users can choose their preferred input method.
- OCR results are editable and immediately useful.
- Manual entry is fully supported.
- Inventory import is clearly differentiated from individual grading.
- Grading results are understandable without removing technical detail.

# **Phase 4 — Accessibility, responsive behavior, and visual consistency**

This phase should begin once the main shared patterns and individual tool changes have stabilized. Some accessibility work should also be done as controls are implemented rather than postponed entirely to the end.

## **4.1 Keyboard accessibility and focus**

- Establish consistent `:focus-visible` indicators.
- Apply them to all interactive elements.
- Avoid persistent focus styling during ordinary mouse interaction.
- Verify segmented controls support keyboard operation.
- Prefer native radio controls where practical.
- Where custom controls are necessary, implement appropriate roles and keyboard behavior.
- Ensure arrow-key navigation works where expected.
- Ensure icon-only controls have accessible names.
- Ensure contextual help can be opened and used with a keyboard.
- Verify logical tab order across sections and forms.
- Ensure focus is not lost when sections expand or collapse.
- Ensure focus behavior remains predictable after loading examples or switching input methods.

## **4.2 Contrast and themes**

- Audit text contrast in the light theme.
- Audit text contrast in the dark theme.
- Check muted text.
- Check disabled controls.
- Check placeholder text.
- Check selected and unselected segmented controls.
- Check focus indicators.
- Check validation and error messages.
- Ensure color is never the only indication of state.
- Preserve the existing visual identity and both themes.

## **4.3 Responsive behavior**

- Test the complete site at desktop widths.
- Test at intermediate/tablet widths.
- Test at narrow/mobile widths.
- Ensure sticky navigation remains usable.
- Ensure navigation overflow is discoverable.
- Add horizontal-overflow affordances where needed.
- Ensure wide tables scroll horizontally rather than being compressed into unreadability.
- Ensure complex controls do not become unusable at narrow widths.
- Ensure touch targets are sufficiently large.
- Ensure help controls remain accessible on touch devices.
- Verify that the Build planner remains usable at narrow widths.
- Verify that the Riven grader and screenshot workflow remain usable at narrow widths.

**Acceptance criteria**

- Desktop remains the primary optimized experience.
- Tablet layouts adapt sensibly.
- Mobile remains functional and accessible, without requiring feature parity or equal ergonomic optimization for complex workflows.

## **4.4 Motion and validation**

- Respect reduced-motion preferences.
- Avoid unnecessary animated transitions.
- Ensure validation messages are associated with their inputs.
- Make errors understandable and actionable.
- Do not rely on color alone to communicate invalid state.
- Ensure errors are exposed to assistive technologies where appropriate.
- Ensure errors do not cause unexpected layout shifts or loss of input.

## **4.5 Visual consistency pass**

- Review heading hierarchy.
- Review spacing consistency.
- Review button styles and sizes.
- Review contextual help placement.
- Review section expansion behavior.
- Review empty and blank states.
- Review form labels and descriptions.
- Review selector behavior.
- Review information density.
- Remove unnecessary decorative borders, cards, and badges.
- Ensure advanced information is accessible without overwhelming the default presentation.
- Ensure the light and dark themes remain visually coherent.

# **Phase 5 — Integration, compatibility, and release**

Required release gate

This is the final verification phase. It should not become an excuse to discover fundamental architectural problems that should have been caught earlier.

## **5.1 Functional regression**

- Run the full automated test suite.
- Run all baseline calculation fixtures.
- Verify Riven stat-value conversions.
- Verify probability distributions.
- Verify expected Kuva costs.
- Verify splice calculations.
- Verify grading outputs.
- Verify faction damage calculations.
- Verify all relevant URL round trips.
- Verify global weapon changes across all sections.
- Verify section-specific overrides.
- Verify override reversion.
- Verify inventory import.
- Verify screenshot/OCR and manual entry.
- Verify both Build planner workflows.
- Verify example loading does not unexpectedly overwrite user work.

## **5.2 Navigation and state regression**

- Test fresh visits with all sections collapsed.
- Test remembered local expansion preferences.
- Test navigation to collapsed sections.
- Test active-section highlighting.
- Test direct links to individual sections.
- Test shared links with no overrides.
- Test shared links with one override.
- Test shared links with multiple overrides.
- Test malformed URL state.
- Test refresh after loading shared state.
- Test browser back/forward behavior where relevant.
- Verify local presentation preferences are not accidentally serialized.

## **5.3 Browser compatibility**

Use the agreed browser priority order:

| Browser   | Testing expectation                                 |
| --------- | --------------------------------------------------- |
| Firefox   | Full regression and interaction testing             |
| Safari    | Regular compatibility testing                       |
| Pale Moon | Targeted compatibility checks                       |
| NetSurf   | Best-effort compatibility checks                    |
| Ladybird  | Best-effort compatibility checks                    |
| Flow      | Best-effort compatibility checks                    |
| Trident   | Graceful degradation; document unsupported features |
| Presto    | Graceful degradation; document unsupported features |
| Chromium  | No dedicated optimization or compatibility work     |

- Perform the full release test pass in Firefox.
- Perform regular compatibility testing in Safari.
- Check critical interactions in Pale Moon.
- Check best-effort compatibility in NetSurf, Ladybird, and Flow.
- Document unsupported features or graceful degradation in Trident and Presto.
- Avoid Chromium-specific workarounds solely for compatibility.
- Do not let low-priority browser compatibility dictate the architecture of the primary application.

## **5.4 Final release review**

- Verify that no calculation behavior changed unintentionally.
- Verify that no existing functionality was lost.
- Verify that all major sections use shared weapon context correctly.
- Verify that all overrides are visible and reversible.
- Verify that shared links restore the intended state.
- Verify that keyboard interaction works for all primary workflows.
- Verify both themes.
- Verify desktop and intermediate viewport layouts.
- Verify narrow/mobile layouts remain functional.
- Review console errors and runtime warnings.
- Review accessibility issues discovered during testing.
- Review documentation and user-facing descriptions for accuracy.
- Deploy only after the release gate passes.
- Perform a post-deployment smoke test of the published site.

# **Cross-phase rules and decision boundaries**

These rules apply throughout implementation, not just during the final review.

## **Mandatory safeguards**

- **No silent math changes.** If a UX implementation requires a calculation change, stop and identify it as a separate domain-logic task.
- **No unvalidated state migrations.** Changes to shared weapon state, overrides, or URL serialization require explicit regression coverage.
- **No hidden loss of functionality.** Replacing a workflow is acceptable only when its capabilities remain available through the replacement.
- **No unnecessary backward-compatibility burden.** Old URLs should be preserved where convenient, but the application is a tool, not a permanent database.
- **No premature deployment.** A completed-looking interface is not a completed phase until its relevant checks pass.

## **Optional or deliberately deferred work**

These are not requirements for the initial implementation:

- Strict compatibility with every historical URL format.
- Identical feature ergonomics across desktop and mobile.
- Dedicated Chromium optimization.
- Full modern-feature parity in legacy Trident and Presto engines.
- A separate Simple/Advanced mode for Recommended rolls.
- Separate top-level sections for community recommendations and damage analysis.
- A separate Build planner mode for starting from scratch versus improving an existing Riven.

# **Suggested commit and phase boundaries**

The checklist is intentionally more granular than a conventional project plan. These are suggested review boundaries, not rigid requirements to split every checkbox into a separate commit.

| Phase               | Suggested commit/task grouping                                                    | Exit condition                              |
| ------------------- | --------------------------------------------------------------------------------- | ------------------------------------------- |
| 0. Baseline         | Baseline capture, architectural investigation, regression fixtures                | Known-good behavior documented and testable |
| 1. Architecture     | Shared weapon model, overrides, state separation, URL schema, section-aware links | Shared state stable across all tools        |
| 2. Shared UI        | Navigation, expansion, help, selectors, blank states                              | Reusable interaction patterns established   |
| 3. Individual tools | One logical tool improvement at a time                                            | Each tool meets its acceptance criteria     |
| 4. Accessibility    | Keyboard, contrast, responsive behavior, visual consistency                       | Cross-application usability pass completed  |
| 5. Release          | Regression, browser compatibility, final review                                   | Release gates pass                          |

## **Recommended implementation order within the project**

1. **Baseline and architectural investigation**

   Establish known-good calculations and understand the existing state model before changing it.
2. **Shared weapon state and URL architecture**

   This is the highest-risk work and the foundation for the rest of the redesign.
3. **Navigation and reusable UI patterns**

   Establish section behavior, contextual help, selectors, blank states, and shared-link navigation.
4. **Stat ranges and Goal calculator**

   A relatively contained first application of the shared patterns.
5. **Recommended rolls**

   Reorganize the existing information hierarchy without removing advanced analysis.
6. **Build planner**

   Apply the shared state and UI patterns to the more complex multi-stage workflow.
7. **Riven grader and inventory import**

   Improve the multiple-input workflow and post-import experience.
8. **Accessibility, responsive design, and consistency**

   Complete the cross-application pass, while retaining accessibility requirements during earlier implementation.
9. **Integration and release**

   Run the full regression and compatibility gates before deployment.

## **Definition of done**

The redesign is complete when:

- The application has a coherent shared weapon context, with explicit and reversible section overrides.
- Shared links reliably restore the intended weapon, inputs, overrides, and destination section.
- Navigation and section expansion make the application easier to explore.
- Each tool explains its purpose and important interactions without overwhelming the default interface.
- Existing capabilities remain available, including advanced calculations and both Build planner workflows.
- Screenshot, manual, and inventory grading workflows are understandable and usable.
- The existing Riven calculation behavior is preserved, except for any separately approved and validated domain changes.
- The application remains usable with keyboard input, both themes, and a range of viewport sizes.
- Firefox passes the full test suite, with the agreed compatibility checks completed for other browsers.
- The published site passes a post-deployment smoke test.

**The most important sequencing decision is Phase 1.** Shared weapon state is the architectural keystone: getting it right simplifies every subsequent section, while getting it wrong risks subtle cross-tool regressions. It deserves a larger, carefully investigated implementation rather than being artificially divided into small UI commits.
