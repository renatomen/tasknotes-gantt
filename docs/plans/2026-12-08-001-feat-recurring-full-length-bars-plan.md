---
title: Full-Length Recurring Instance Bars - Plan
type: feat
date: 2026-12-08
topic: recurring-full-length-bars
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Full-Length Recurring Instance Bars - Plan

## Goal Capsule

- **Objective:** Each recurring task instance shows its real scheduled-to-due length in the Gantt, and an instance that runs past the next one says so.
- **Product authority:** The maintainer, who ruled on 2026-12-08 that instances appear in full with start, duration and due date, and chose the overlap treatment (sketch variant N) and the every-zoom rule (variant L) in this brainstorm.
- **Authority hierarchy:** this plan, then `AGENTS.md`, then `docs/engineering/practices.md`. On TaskNotes behaviour, the bundled `@tasknotes/model` decides.
- **Execution profile:** Test-driven. Each behaviour starts with a failing test written through `msec:atdd-build` and validated through `msec:atdd-review`, then the code that makes it pass, then one commit. Commits stay very small: one behaviour per commit, so a unit lands as several commits. Both skills' use is stated in each test-changing commit body and in the PR description. One branch from `main`, one PR, squash-merged on green after ce-code-review and the cross-model peer review. No AI attribution in commits or the PR.
- **Landing cohesion (one PR for U1-U7):** the units cannot ship apart without misleading users. Full-length spans without the overrun mark (U5, U6) would silently hide every cut instance's real due date, and the legend and docs (U7) describe the spans and the mark together; a partial landing would ship a chart that contradicts its own legend.
- **Stop conditions:** Stop and hand over if the ATDD skills cannot run (the first rule), if the model's span entries lack the instance identity the plan relies on (see Open Questions), or if a change would touch a ranked-defect file other than as its Ranked-file statement argues.
- **Who finishes:** `ce-work` sessions, unit by unit in dependency order; the maintainer intervenes by exception.
- **Product Contract preservation:** changed: R13 — week and month zoom draw instance bars with indicative precision (edges within about a day), the precision the coarse-zoom plain bar already uses; confirmed by the maintainer during planning.
- **Open blockers:** None.

---

## Product Contract

### Summary

Every recurring instance draws as a full-length bar from its scheduled day to its due day, always, independent of TaskNotes' own calendar span setting. When an instance runs into the next instance, its bar is cut at the next instance's start and carries an overrun mark: a small square inside the cut bar's right end, centred vertically, with a thin elbow line that drops from the square's bottom-centre under the row and runs to a tick at the real due date. This holds at every zoom and replaces the dashed series spine.

### Problem Frame

With **Show recurring tasks** on, beta.12 draws each instance as a one-day piece on its start day, and at week and month zoom the row collapses to a dashed first-to-last spine. A Gantt exists to show duration, so a recurring task whose instances each take ten days reads as a string of one-day dots. The one-day shape came from a technical choice in the TaskNotes 5.0.5 compatibility work (KTD3 in `docs/plans/2026-11-26-001-feat-tasknotes-5-0-5-compatibility-plan.md`), which turned the model's span output off to match TaskNotes' default calendar; it never carried a product ruling. TaskNotes' calendar defaults spans off because full spans clutter a calendar; that reason does not carry to a Gantt. The 0.1.0-beta.12 release notes list the one-day shape as a known limitation.

### Key Decisions

- **Spans are always on in the Gantt.** The Gantt does not follow TaskNotes' calendar span setting. Showing length is the Gantt's job; the clutter argument behind TaskNotes' default applies to a calendar grid, not a timeline.
- **Overlap is cut, not stacked or covered.** The earlier bar stops where the next instance starts, so a recurring row stays one lane and dependency arrows keep their alignment. Stacking lanes (sketch B) was rejected for changing row height in the rare case; drawing the later instance on top (sketch C) and a plain cut (sketch A) were rejected because they hide the real due date without a signal.
- **The overrun mark is variant N.** A square inside the cut bar ties the mark to its owner, so it never reads as belonging to the next instance. The elbow under the row shows how far past the cut the instance really runs. Solid line, tick end, no arrowhead: dependency links end in arrowheads, so the two stay distinct. Dashed lines were rejected: they blurred into the dashed projected bars.
- **Marks appear at every zoom.** Hiding marks on narrow bars (sketch M) was rejected because the overlap would then be invisible at month zoom; the marks are signal, not noise, and they only appear where overlap exists.
- **Due dates follow TaskNotes.** A projected instance's due day is its scheduled day plus the series' scheduled-to-due offset, as the bundled TaskNotes model computes it. An instance that has its own note uses that note's dates.
- **The later instance owns overlapping days.** Where two instances share days, the later instance's bar is drawn there, whatever the earlier one's state. This replaces the current rule that the most concrete state wins a shared day (KTD6 in the compatibility plan) for overlaps between instances of one series.
- **The Gantt departs from TaskNotes' default calendar on purpose.** Parity with TaskNotes is now judged against its span-on behaviour, not its default.

### Requirements

**Bar length**

- R1. With **Show recurring tasks** on, each recurring instance draws from its scheduled day through its due day, at every zoom.
- R2. A projected instance's due day is its scheduled day plus the series' scheduled-to-due offset in days.
- R3. An instance backed by its own note draws from that note's own scheduled and due dates.
- R4. An instance with no due date, or whose due date falls before its scheduled date, draws as a one-day piece, as today.
- R5. Instance states keep their current legend treatments (next, projected, completed, skipped) across the full bar length.

**Overlap**

- R6. When an instance's span reaches the next instance's start, its bar ends at that start and the later instance's bar owns the shared days.
- R7. A cut bar shows a small solid square inside its right end, centred vertically.
- R8. A thin solid line leaves the square's bottom-centre, drops below the bar, and runs to a short tick at the instance's real due date.
- R9. A bar that does not reach the next instance shows no square and no line.
- R10. When a cut bar is too narrow to hold the square, the square is omitted and the line still starts at the bar's right end.
- R11. The square and line stay visible on every instance state, in light and dark themes.
- R12. The bar's label and icon never draw over the square.

**Zoom and legend**

- R13. Rows draw the bars and overrun marks at day, week and month zoom; the dashed series spine is no longer drawn for recurring rows. At week and month zoom, edges carry indicative precision (within about a day).
- R14. The legend describes the overrun mark and drops the series-spine entry for recurring rows.
- R15. The tooltip of a cut instance shows its real due date.

**Documentation**

- R16. The next release's notes announce the change and retire the beta.12 known-limitation entry.
- R17. The website's Recurring task instances section and CONCEPTS.md's "Occupancy run" and "Series spine" entries describe the new behaviour.

### Acceptance Examples

- AE1. **Covers R1, R2, R9.** Given a weekly task scheduled Monday and due Thursday, when the Gantt shows four weeks, then each instance draws Monday through Thursday with no overrun marks.
- AE2. **Covers R6, R7, R8, R15.** Given a weekly task scheduled Monday and due ten days later, when the Gantt shows instances 1 and 2, then instance 1's bar ends at instance 2's Monday, carries the square, and its line runs under instance 2 to a tick on day 11; hovering instance 1 shows the day-11 due date.
- AE3. **Covers R6.** Given instance 1 is completed and instance 2 is next, and they overlap by three days, then those three days draw as instance 2.
- AE4. **Covers R3.** Given an instance whose own note sets due five days after its scheduled date while the series offset is two, then that instance draws five days long.
- AE5. **Covers R4.** Given a recurring task with a scheduled date and no due date, then each instance draws as a one-day piece.
- AE6. **Covers R10, R13.** Given the AE2 task at month zoom, where a cut bar is narrower than the square, then the bar draws without the square and the line still runs from its right end to the due tick.

### Scope Boundaries

- Dragging, resizing or otherwise editing instance bars stays out.
- TaskNotes' own calendar rendering is untouched.
- External calendar series keep their current pieces and spine; this change covers recurring TaskNotes tasks only.

### Dependencies / Assumptions

- The bundled `@tasknotes/model` computes per-instance spans from the series offset when `showScheduledToDueSpan` is on (`buildTaskEntries` in its calendar module); planning reuses that rather than re-deriving spans.
- Assumed: the occupancy model's one-fact-per-day shape can carry multi-day instances without a schema change visible to users; planning confirms.

### Sources / Research

- `docs/backlogs/backlog.md`, "P1 — Draw each recurring instance as its own scheduled-to-due bar (2026-12-08)": the open questions this plan answers.
- `src/datasource/calendarItems/recurringModelCalendar.ts`: requests entries with spans off and keeps one fact per day.
- `src/render/segmentLayout.ts:207`: "later runs win each day", the existing rule behind R6.
- `src/bases/legendCatalog.ts`: current occurrence and series-spine legend entries.
- `website/docs/features/calendar-items.md`: the Recurring task instances section to update.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Ask the model for spans instead of computing them.** `deriveRecurringOccupancy` turns `showScheduledToDueSpan` on and reads each instance's span from the model's span entries. The model already applies the series offset, the moved-day rules and the look-back before the window, so the Gantt keeps one source of truth (R2). Computing `scheduled + offset` in the plugin is rejected: it re-implements `buildTaskEntries`, the drift the TaskNotes 5.0.5 plan removed. Governs R1, R2.
- KTD2. **Occupancy stays day-attributed; each fact carries its instance.** `CalendarOccupancy` keeps one entry per occupied day. Each recurring entry gains its instance's first day and real due day, so the display layer can rebuild one run per instance and draw the overrun. Changing the occupancy shape to spans is rejected: change detection (`GanttController.occupancyEqual`), the 1,000-day cap and the external family all read day facts. Governs R1, R6, R8.
- KTD3. **On a shared day, the instance that starts later wins.** Two facts of different instances on one day resolve to the later start; facts that start on the same day keep today's state precedence (KTD6 of the 5.0.5 plan). The earlier instance records the cut and keeps its real due day for the overrun. Governs R6, AE3.
- KTD4. **A materialized child draws its own scheduled-to-due span.** Its note's dates win over the series offset; the overlap rule applies to it like any instance. Governs R3, AE4.
- KTD5. **Recurring rows draw pieces at every zoom; external series keep the spine.** `occupancyRender` returns pieces for recurring runs even when `canTileSubSpans` is false, with the indicative precision the coarse plain piece already uses. External calendar series keep the spine (scope boundary). This departs from the "graceful feature-off" convention in `docs/solutions/conventions/svar-gantt-bar-geometry-and-fill-conventions.md` by maintainer decision; the convention doc gets a note. Governs R13.
- KTD6. **The overrun is drawn inside the bar content, measured against the envelope.** A row's occupancy envelope extends to the latest real due day of any instance, so the overrun line is a fraction of the host bar like every piece, and the bar-as-ruler rule holds. Governs R8, R15.
- KTD7. **Parity is re-baselined against TaskNotes' span-on behaviour.** The fixture parity suite compares against the span-enabled fixtures, reduced by KTD3 instead of to one fact per instance. Governs the departure decision in the Product Contract.
- KTD8. **The 1,000-day cap keeps counting occupied days.** Longer instances reach the cap sooner; the cap stays a render-safety bound, not a product limit, and keeps the latest days.

### High-Level Technical Design

```mermaid
flowchart TB
  M[TaskNotes model, span on] -->|span entries per instance| D[deriveRecurringOccupancy]
  N[materialized child notes] -->|own scheduled and due| D
  D -->|KTD3: later start wins shared days| F[day facts with instance start and due]
  F --> S[ganttSync / occupancyDisplay]
  S -->|one run per instance, envelope to latest due| R[occupancyRender]
  R -->|pieces at every zoom, overrun box per cut run| B[BarContent]
  B --> V[bar, square, elbow, tick, tooltip]
```

### Sequencing

U1 → U2 → U3 → U4 → U5, then U6 and U7. Each unit is several one-behaviour commits.

---

## Implementation Units

### U1. Instance spans from the model

- **Goal:** each recurring instance yields facts for every day from its start through its due day.
- **Requirements:** R1, R2, R4; AE1, AE5.
- **Dependencies:** none.
- **Files:** `src/datasource/calendarItems/recurringModelCalendar.ts`, `test/unit/recurringSource.test.ts`, `test/unit/recurringSource.fixtures.test.ts`.
- **Approach:** turn `showScheduledToDueSpan` on; map each span entry to day facts carrying the instance identity (`instanceDate`), its first day and its due day. Entries without a due, or with a due on or before the scheduled day, stay one-day facts (the model already falls back to a scheduled entry there).
- **Execution note:** test-first through ATDD; one commit per behaviour (span days, no-due fallback, due-before-scheduled fallback, parity re-baseline).
- **Patterns to follow:** `entryFact`, `placementDay` in the same file; the fixture-driven cases in `test/unit/recurringSource.fixtures.test.ts`.
- **Test scenarios:**
  - Covers AE1. Weekly series scheduled Monday, due Thursday: four instances yield facts Monday through Thursday, each tagged with its instance and due day.
  - Covers AE5. Series with scheduled and no due: one fact per instance on its start day.
  - Due before scheduled: one fact per instance.
  - Instance whose span starts before the window: its in-window days still appear (model look-back).
  - Timed spans: one fact per day across the span, same instance identity.
  - Fixture parity (KTD7): span-enabled fixtures reduce to the derived facts.
- **Verification:** unit suites green; the fixture parity suite passes against span-on fixtures.

### U2. Overlap resolution

- **Goal:** where instances share days, the later instance owns them and the earlier one keeps its real due day.
- **Requirements:** R6; AE2, AE3.
- **Dependencies:** U1.
- **Files:** `src/datasource/calendarItems/recurringModelCalendar.ts`, `test/unit/recurringSource.test.ts`.
- **Approach:** replace the per-day choice in `chooseFacts` with KTD3: later instance start wins; same start keeps state precedence. The cut instance's facts keep their due day so the overrun can be drawn.
- **Execution note:** test-first through ATDD; separate commits for the later-wins rule and the same-start tie rule.
- **Test scenarios:**
  - Covers AE2. Weekly series due ten days after scheduled: instance 1 owns days 1 to 7, instance 2 owns from day 8; instance 1's facts still name due day 11.
  - Covers AE3. Completed instance 1 overlapped by next instance 2: the three shared days belong to instance 2.
  - Same-start collision (moved occurrence onto another's start day): state precedence decides, as today.
  - The 1,000-day cap still keeps the latest days (KTD8).
- **Verification:** unit suites green.

### U3. Materialized instance spans

- **Goal:** an instance backed by its own note draws from that note's scheduled to due dates.
- **Requirements:** R3; AE4.
- **Dependencies:** U2.
- **Files:** `src/datasource/calendarItems/recurringModelCalendar.ts`, `test/unit/recurringSource.test.ts`.
- **Approach:** `materializedFacts` expands a child with a valid due after its scheduled day across that span; otherwise one day, as today. The KTD3 rule applies to the result.
- **Execution note:** test-first through ATDD.
- **Test scenarios:**
  - Covers AE4. Child note due five days after scheduled, series offset two: five days of facts.
  - Child with no due: one fact on its scheduled day.
  - Child with an invalid due date: one fact, the bad date dropped.
- **Verification:** unit suites green.

### U4. Instance runs and envelope

- **Goal:** each row receives one run per instance, its overrun extent, and an envelope reaching the latest due day.
- **Requirements:** R1, R6, R8, R15.
- **Dependencies:** U2.
- **Files:** `src/datasource/calendarItems/types.ts`, `src/bases/occupancyDisplay.ts`, `src/bases/ganttSync.ts`, `src/render/segmentLayout.ts`, `src/controller/GanttController.ts`, `test/unit/occupancyDisplay.test.ts`, `test/unit/ganttSyncOccupancy.test.ts`, `test/unit/calendarItemUnion.test.ts`.
- **Ranked file:** `src/controller/GanttController.ts` is rank 4 in `maintainability-registry.json`. The touch is one comparison in `occupancyEqual` (change detection must notice a changed `instanceDue`, or a cut instance's real due goes stale); it adds no diagnostics or instrumentation and no new concern, and keeps the file's line count flat. Invariant and placement rule from `AGENTS.md` § Ranked-defect files apply.
- **Approach:** add the instance first day and due day to recurring `CalendarOccupancy` entries (optional fields; external entries unchanged). `resolveOccupancyDisplay` groups days by instance into multi-day `OccupancyRunSpan`s that carry an overrun end day when cut, and extends the envelope to the latest due day. `occupancyEqual` change detection covers the new fields. If the run fields must reach `src/bases/types/gantt-view-data.ts`, which is a ranked file in `maintainability-registry.json`, the commit carries a Ranked-file statement.
- **Execution note:** test-first through ATDD; separate commits for run grouping, overrun extent, envelope extension and change detection.
- **Patterns to follow:** the union-envelope and synthetic plain-run handling in `src/bases/occupancyDisplay.ts`.
- **Test scenarios:**
  - Four uncut instances produce four multi-day runs and no overrun.
  - A cut instance's run ends at the next start and carries an overrun end on its due day.
  - The envelope ends on the latest due day even when the last owned day is earlier.
  - A change to only an instance's due day triggers a row update.
  - External series occupancy is unchanged.
- **Verification:** unit suites green; existing occupancy e2e spec unchanged in behaviour for external series.

### U5. Pieces and overrun geometry at every zoom

- **Goal:** recurring runs render as pieces at every zoom, with an overrun box for each cut run.
- **Requirements:** R5, R13.
- **Dependencies:** U4.
- **Files:** `src/render/segmentLayout.ts`, `test/unit/segmentLayout.test.ts`, `docs/solutions/conventions/svar-gantt-bar-geometry-and-fill-conventions.md`.
- **Approach:** `occupancyRender` returns pieces for recurring runs under any scale snapshot (KTD5); each cut piece carries an overrun `{left, width}` fraction from its cut end to its due end. External runs keep the spine at coarse zoom. Add a note to the convention doc recording this exception.
- **Execution note:** test-first through ATDD; separate commits for multi-day pieces, overrun fractions, coarse-zoom pieces, external spine kept.
- **Test scenarios:**
  - Day zoom: a multi-day run renders as one piece spanning its days.
  - A cut run's overrun box starts at the piece's right edge and ends at its due day's end.
  - Month-scale snapshot: recurring runs still return pieces; external runs still return a spine.
  - Full-span overrun fractions stay within 0..1 of the envelope.
- **Verification:** unit suites green.

### U6. Overrun mark rendering

- **Goal:** cut bars show mark N and their real due date.
- **Requirements:** R7, R8, R9, R10, R11, R12, R15; AE2, AE6.
- **Dependencies:** U5.
- **Files:** `src/bases/BarContent.svelte`, `src/bases/GanttContainer.css`, `test/specs/gantt-calendar-items-recurring.e2e.ts`.
- **Approach:** for a piece with an overrun, draw a small solid square inside the piece's right end, centred vertically; a thin solid line from the square's bottom-centre down below the bar and along to a short tick at the due end. Omit the square when the piece is narrower than a threshold; the line then starts at the piece's right end. Reserve the square's width so the label and icon truncate before it. The piece title names the real due date. Colours come from theme variables so both themes stay legible.
- **Execution note:** test-first through ATDD at the e2e level; separate commits for square, elbow, narrow-bar rule, label reserve, tooltip.
- **Test scenarios:**
  - Covers AE2. Day zoom, ten-day weekly series: instance 1 shows the square and an overrun line ending on day 11; hovering shows the day-11 due date.
  - Covers AE1. Uncut instances show no square and no line.
  - Covers AE6. Month zoom with a cut piece narrower than the threshold: no square, line present.
  - The label does not overlap the square on a long title.
  - Square and line render on next, projected, completed and skipped pieces in light and dark themes.
- **Verification:** recurring e2e spec green locally and in CI.

### U7. Legend and documentation

- **Goal:** the legend and docs describe the new behaviour.
- **Requirements:** R14, R16, R17.
- **Dependencies:** U6.
- **Files:** `src/bases/legendCatalog.ts`, `src/bases/visualSemantics.ts`, `test/unit/legendCatalog.test.ts`, `test/specs/gantt-legend.e2e.ts`, `website/docs/features/calendar-items.md`, `CONCEPTS.md`, `docs/backlogs/backlog.md`.
- **Approach:** add an "Overrun" legend entry; show the series-spine entry only when external series are on. Rewrite the website's Recurring task instances section; update CONCEPTS.md's "Occupancy run" and "Series spine" entries; remove the P1 backlog entry. The release notes entry is written at release time, retiring the beta.12 known limitation.
- **Execution note:** legend changes test-first through ATDD; docs commits have no tests.
- **Test scenarios:**
  - With recurring tasks on, the legend lists the overrun entry.
  - With only recurring tasks on, the legend omits the series spine; with external calendars on, it keeps it.
  - Test expectation for the docs commits: none -- documentation only.
- **Verification:** unit and legend e2e green; docs read correctly on the website build.

---

## Verification Contract

| Gate | Command | Applies to |
|---|---|---|
| Unit tests | `npm test` | U1 to U5, U7 |
| Typecheck | `npm run typecheck` | every unit |
| Lint | `npm run lint` | every unit |
| E2E | `npm run e2e:local` (recurring and legend specs) | U4, U6, U7 |
| ATDD | `msec:atdd-build` then `msec:atdd-review` for every test added or changed, stated in commit body and PR description | every test-changing commit |
| Review | ce-code-review, then `scripts/cross-model-peer-review.sh --author claude --peer codex` | before push |

---

## Definition of Done

- Every requirement R1 to R17 holds, and AE1 to AE6 pass as tests.
- Each commit carries one behaviour; every test-changing commit states its ATDD build and review outcome.
- All gates in the Verification Contract pass locally and in CI.
- The PR description states the ATDD outcomes and review results, with no AI attribution.
- No dead code from abandoned approaches remains in the diff.
- No ranked-file metric regresses: `src/controller/GanttController.ts` keeps its line count and concern count, stated in the PR description.

---

## Open Questions

### Deferred to Implementation

- Whether the model's span entries carry `instanceDate` and `recurringKind` like its scheduled entries. If not, U1 derives identity from the span's start day; if neither works, stop per the Goal Capsule.
- The pixel threshold below which the square is omitted, and the square's size next to milestone diamonds.
