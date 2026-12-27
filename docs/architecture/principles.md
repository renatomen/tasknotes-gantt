# Architecture Principles

Durable design philosophy for TaskNotes Gantt. These principles outlive any plan or implementation unit; changes here are maintainer-level decisions. Each principle carries its governance test — a concrete recognition rule, checkable by direct inspection without re-deriving design intent — and cites its depth record in the solutions layer, which stays authoritative for the full story.

## 1. Property-agnostic field resolution, at exactly one seam

No Obsidian or TaskNotes property name is ever hardcoded. Field roles (start, due, status, priority, progress, estimate, parent, name) resolve from the user-configured field mappings; defaults are computed at one seam — when a backing system is present, an unset field resolves from that system's own configuration; date fields bottom out at its documented defaults (names living only in the seam), while a role the backing system itself leaves unmapped (status, priority) stays unset and read-only per round-trip symmetry; standalone, with no backing system, an unset role stays unresolved and read-only — and every consumer reads the resolved value. The raw view config keeps one narrow job: it answers "what did the user choose?", never "which property IS this field?". The only tolerated literals are the Obsidian built-ins `file.name` / `file.basename` as the name-column fallback.

**Test:** a string literal like `'note.due'` in field-handling code; two call sites answering "which property is X?" from different sources.

*Source: [property-agnostic-field-resolution](../solutions/architecture-patterns/property-agnostic-field-resolution.md), [resolve-config-defaults-at-one-seam](../solutions/architecture-patterns/resolve-config-defaults-at-one-seam.md).*

## 2. Derivation is pure and visibility-free; display lives in presentation

The derived instance set is a pure function of the matched data plus data-shaping config (field mappings, expansion mode, default duration, and which calendar item families are ingested — enabling a family changes what is derived, by design). It tags every row with what the view needs and drops nothing it derived. Every task-row visibility option is a presentation-layer predicate over that stable array — so a persisted-config re-fire is a no-op sync plus a cheap filter re-apply, and structurally cannot churn.

**Test:** a task-row visibility toggle that changes the derived array (visible as diff churn or a re-render loop); a visibility field appearing in a derivation config type. Source-selection toggles (calendar item families) are data-shaping, not visibility — they legitimately change the derived set.

*Source: [view-display-options-in-presentation-not-derivation](../solutions/architecture-patterns/view-display-options-in-presentation-not-derivation.md).*

## 3. One derivation authority; a parsed-but-inert field is a defect

Every behavior-bearing value has one shared derivation, and every surface reads it — preview, render, conflicts, legend. Per-surface handling lets surfaces silently disagree, most dangerously a preview that says one thing while the real render does another; a single shared derivation makes that divergence unrepresentable. A field that parses, validates, and round-trips but changes no shared output is dead code wearing a type. The proof a field works is a test that authors it and asserts an effect on a shared surface — a round-trip test proves survival, not behavior.

**Test:** a new schema field with round-trip tests but no shared-surface effect test; two routines deriving the same fact; a preview disagreeing with the render.

*Source: [shared-derivation-prevents-inert-schema-fields](../solutions/architecture-patterns/shared-derivation-prevents-inert-schema-fields.md).*

## 4. Reuse the owner's mechanism — never imitate, infer, or rebuild it

Three boundaries, one rule:

- **SVAR** — assume it already ships the feature; search its docs and source first; any deviation from the documented API requires maintainer sign-off.
- **TaskNotes** — task identity, CRUD, canonical field mapping, and value sets (statuses, priorities) come from its API; never grep tags or frontmatter to decide taskness.
- **The installed toolchain** — search it (eslint, Jest, TypeScript, WDIO, SonarJS, existing repo scripts) before building any checker, ratchet, or runner.

The exception test is capability against the requirement, never built-in versus home-grown. The two sanctioned hand-rolls prove it: fullscreen (SVAR's component uses the native browser top layer, which escapes Obsidian's stacking context and hides its popups — CSS-overlay + reparent won, with sign-off) and Pro-gated features (the MIT build force-nulls the entire Pro surface — there is no API being declined). Imitating a mechanism instead of reusing it drifts and multiplies: the audit found four parallel implementations of one job, each a regression seed.

**Test:** a second parallel mechanism for a job one already does; a comment saying "exactly as X does"; `app.plugins.getPlugin('tasknotes')` used to read or derive task data (identity, fields, relationships, value sets) outside the datasource layer — presence checks and plugin-settings reads for UI wiring are legitimate; a bespoke checker duplicating an installed lint rule.

*Source: [tasknotes-owns-task-identification](../solutions/conventions/tasknotes-owns-task-identification.md), [2026-08-10 audit](../reports/2026-08-10-svar-conformance-and-maintainability-audit.md); the toolchain boundary specifically: [orchestrate-existing-tool-over-rebuilding](../solutions/tooling-decisions/orchestrate-existing-tool-over-rebuilding.md).*

## 5. Verify at the fastest reliable level; testability is design feedback

The tier map: Jest unit tests (fastest — most behavior lives here via extract-and-test) → the vitest-browser SVAR probe (`npm run probe:svar` — the middle tier for bar-visual and render behavior against a real mounted Gantt) → WDIO e2e against real Obsidian (the integration tier for what only the real host proves: vault writes, menus, Bases config — a first-class gate, not optional). Order: fastest reliable evidence first, then the mapped integration journey the changed boundary requires. "No e2e for X" does not mean X is under-tested — coverage is behavior verified at the right level. A behavior reachable only through a >5-minute loop is a design defect: extract the decision into a pure function and test it fast. Coverage failures in view/registration code are fixed by extract-and-test, never by exclusion.

**Test:** a new e2e for behavior already provable at a faster tier; a "missing e2e" residual closed by writing that e2e without checking faster coverage; a coverage failure fixed by exclusion.

*Source: [test-at-the-fastest-level-not-redundant-e2e](../solutions/tooling-decisions/test-at-the-fastest-level-not-redundant-e2e.md).*

## 6. Calendar semantics map losslessly to the iCalendar RFC family; route by semantic role, not serialization shape

RFC 5545 / 7953 / 9253 are the named authority for dates, availability, and dependencies — extended only by sibling iCalendar-family standards that `docs/architecture/calendar-rfc-mapping.md` explicitly records; no non-iCalendar standard, and no component library's own calendar shape, becomes a boundary contract. Internal models may be pragmatic; boundary shapes may not, and every standards-bearing shape names its mapping when introduced, proven by test. The semantic role decides the code path: an all-day boundary is an RFC 5545 DATE even when a feed serializes it as a zone-stamped midnight — the zone stamp is a serialization artifact, not an instant. Lossy VIEWS (day-granularity projections) are permitted; lossy STORES never are.

**Test:** date/dependency/availability code that cannot name its RFC mapping; a round-trip that drops COUNT or a reltype; day-attribution that branches on the presence of a time suffix.

*Source: [standards-alignment](standards-alignment.md) (the governing what-must-hold doc), [all-day-event-boundaries-floating-not-instant](../solutions/logic-errors/all-day-event-boundaries-floating-not-instant.md).*

## 7. File size and complexity are judged by semantic cohesion — never the number alone — and the judgment is falsifiable

A file is too big when it holds separable concerns, not when it crosses a line threshold; decomposition ends at semantic cohesion, not a size target — and never starts just to move a line count. The judgment must be measurable so a "decomposition finished" claim is itself testable. The violation-recognition metrics: churn share (a file edited in a large fraction of all commits) and separable-concern count. The metrics have teeth — one closeout's "cohesive composition root" verdict was overturned by measurement: edited in 19% of every commit ever made, seventeen separable concerns.

Cognitive complexity and test coverage are signals in the same way. The goal is code that is easy to understand and safe to change, so no score is a target in isolation:

- **A rise in complexity needs a written reason, even below the ceiling.** First ask whether the new behaviour needs it, and remove what it doesn't need, such as deep nesting or a check made twice. For what remains, the reason says which behaviour needs the extra decision and why a simpler shape would be worse. "Still under 15" is not a reason.
- **Split code only when the new part has its own reason to change, and can be named and tested on its own.** Never split only to lower a score. If a split would make a reader jump between files to follow one idea, keep the code together and write the reason.
- **A Svelte template follows the same rule.** A decision about the product's rules moves to tested TypeScript, and deep nesting is fixed. Many separate show-or-hide blocks are the size of the screen, not a tangle, and may stay together with a reason.

The charter says [what owes a reason and where it is written](../engineering/practices.md#charter-owned-practice-items). No reason lifts lint's ceiling on a single function.

**Test:** a closeout claim with no churn/concern measurement behind it; a split performed only to move a line count or lower a complexity score; a rise in complexity with no written reason, or with one that names no behaviour; a file whose concern list keeps growing while its "cohesive" label stands.

*Source: [run-behavior-neutral-refactoring-as-releasable-reviewed-slices](../solutions/workflow-issues/run-behavior-neutral-refactoring-as-releasable-reviewed-slices.md), [2026-08-10 audit](../reports/2026-08-10-svar-conformance-and-maintainability-audit.md).*

## Practice-owned rules (cross-references)

Five rules live in the engineering charter ([practices.md](../engineering/practices.md)) because they are practices, not architecture — cite, never restate:

- A test's name is a claim the test must prove (charter E4/E5 binding).
- The cognitive-complexity ceiling of 15, mechanized in eslint (charter E8/E2 binding).
- Mechanism over memory — the charter's meta-principle.
- The per-unit-PR landing cadence (charter E2/E3 binding).
- The session cadence — a session ends at its first merged PR (charter session cadence, E2/E3 binding).
