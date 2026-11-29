---
title: Bump SVAR Svelte Gantt to 2.8.3 for 0.1.0-beta.12 - Plan
type: chore
date: 2026-11-28
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Bump SVAR Svelte Gantt to 2.8.3 for 0.1.0-beta.12 - Plan

## Goal Capsule

- **Objective:** The plugin ships `@svar-ui/svelte-gantt` 2.8.3 in `0.1.0-beta.12` with user-visible behaviour unchanged — same bar extents, same drag/resize writes, same grid, sort, tooltip and inline-edit behaviour.
- **Means:** Bump the `@svar-ui` family and `svelte` through the lockfile, then verify the vendored internals the plugin borrows against the 2.8.3 dist rather than trusting the changelog (KTD1, KTD2); compensate only at the existing seams when semantics actually diverge (KTD3).
- **Authority:** This plan, then `AGENTS.md`, then `docs/engineering/practices.md`. On any question about SVAR behaviour, the shipped 2.8.3 dist (`node_modules/@svar-ui/*/dist`, `whatsnew.md`) decides — not the changelog prose and not 2.7.0 memory.
- **Execution profile:** One PR, squash-merged on green (AGENTS.md landing cadence). The session ends at that merged PR.
- **Stop conditions:** Stop and hand over when a 2.8.3 divergence would require a compensation the plan's seams cannot hold (a real semantic fork — e.g. an unfixable committed-end convention), when the family upgrade pulls a breaking `@svar-ui/svelte-grid` surface the grid adapter cannot absorb in-unit, or when verification reveals a plugin defect unrelated to the bump (fix it in its own PR first).
- **Who finishes:** One agent session through `ce-work`; the maintainer intervenes by exception.

---

## Product Contract

### Summary

`@svar-ui/svelte-gantt` moves 2.7.0 → 2.8.3 and `svelte` 5.56.4 → 5.59.2, with the svelte toolchain dev-deps (svelte-check, `@sveltejs/vite-plugin-svelte`, eslint-plugin-svelte, svelte-eslint-parser) refreshed to compatible versions. 2.8.x brings real fixes the plugin plausibly benefits from — link redraws on data replace, grid/chart row sync, drag and undo correctness, load performance — and one behaviour-visible change: "inclusive end dates — end dates are shown as the last day of a task." The bump is verified, not assumed safe.

### Problem Frame

The widget is bundled into `main.js` at build time, so its version is a user-facing dependency, yet it is two minors stale. The plugin borrows unusually deep SVAR internals — `_scales.diff/lengthUnit`, `getStores().data.setState({_sort: null})`, `taskTemplate`, the tooltip content union, `api.exec/intercept/on` across ~20 action names, `.wx-*` DOM selectors, and MIT-build gates — all pinned to 2.7.0 facts (`src/render/svarContract.ts`, `src/bases/svarInterceptors.ts`, `src/bases/GanttContainer.svelte`, `docs/solutions/integration-issues/svar-pro-feature-render-support.md`).

The headline risk is end-date convention. The plugin's display model is already inclusive-end: every row's `end` is normalized to `23:59:59.999` of the last occupied day (`src/controller/datePolicy.ts:88-96`, `src/bases/services/PropertyMappingService.ts`), precisely because SVAR 2.7 sizes bars from the raw instant. SVAR 2.8.0's inclusive-end change is therefore likely *convergent* — but the write path carries zero compensation: a committed drag's `end` is written `toYmd` verbatim to `due` (`src/bases/dragCommitPlanner.ts`, `src/datasource/dateFieldMapping.ts:115-120`). If 2.8 commits a different end instant, `due` writes shift ±1 day silently. The gesture probe pins both halves of this — literal day-width geometry and `buildTaskUpdates` output — so divergence fails loudly if the suite is run.

A second radius is the `@svar-ui` family: the 2.7.0 lockfile resolves `svelte-grid`, `gantt-store`, `gantt-data-provider`, `gantt-locales` alongside `svelte-gantt`. Bumping may transitively pull `svelte-grid` 2.8.x, which owns columns, `sort-tasks`, `resize-column`, and the cell-edit flat-key bridge the grid adapter depends on.

### Requirements

- R1. `package.json` and `package-lock.json` resolve `@svar-ui/svelte-gantt` 2.8.3 and `svelte` 5.59.2; the resolved `@svar-ui` family tree is recorded in the PR (notably the `svelte-grid` version).
- R2. `npm run typecheck` passes — 2.8.3 ships native TS types generated from component sources, and the plugin's deliberate type tripwires (tooltip union, `taskTemplate` props, `svarContract` internals) must keep failing loudly on real drift, not on cosmetic type moves.
- R3. `npm test` and `npm run lint` stay green with no weakened or skipped assertions.
- R4. `npm run probe:svar` stays green — the contract oracle (segment geometry vs a plain bar, `_scales` internals, template/DOM contract) and the gesture-date probe (literal day-width geometry + `buildTaskUpdates` day values) are the first trip-wires for end semantics.
- R5. `npm run perf:isolated` stays green — it pins 2.7.0 virtualization internals (`WINDOW_OVERSCAN_MAX=8`, materialized `.wx-row` counts); a failure there is re-verification work, not an assertion edit.
- R6. The version-bound e2e specs pass locally (`npm run e2e:local -- --spec <path>`): `gantt-task-date-gestures`, `gantt-inferred-drag-write`, `gantt-calendar-stretch`, `gantt-recurring-moved`, `gantt-dependency-types`, `gantt-column-sort`, `gantt-inline-edit`, `gantt-theme-toolbar`, `gantt-grid-pane-width`, `gantt-date-handling`, `gantt-readonly-render`, `gantt-legend`, `gantt-expansion-sorting`.
- R7. Any behavioural compensation lands at the existing seams — `datePolicy`/`dateFieldMapping`, `dragCommitPlanner`, `svarInterceptors`, `ganttSync`, `svarContract`, `cellEditCommit` — never as new diagnostics or instrumentation inside a ranked-defect file.
- R8. "Verified against @svar-ui/svelte-gantt 2.7.0" comments and selector notes are updated to 2.8.3 only where the fact was actually re-verified; an unverified comment is corrected or removed, not re-dated.
- R9. The confirmed `gantt-legend` scale-label virtualization flake is parked in `docs/backlogs/backlog.md` during this work; its e2e assertion is not weakened or re-baselined.

### Key Decisions

- **Ship the SVAR bump in this release.** (session-settled: user-approved — chosen over deferring past `0.1.0-beta.12` or bumping svelte only: the widget is bundled into `main.js`, so the upgrade needs soak time inside the beta.) Governs R1.
- **Release target is `0.1.0-beta.12`.** (session-settled: user-directed — chosen over stable `0.1.0`: continue the BRAT beta train.)
- **Svelte toolchain patches ride along; `@tasknotes/model` stays pinned.** (session-settled: user-approved — chosen over a minimal svelte+SVAR-only diff and over folding in the model patch: the toolchain shares the svelte theme, while a model bump adds an unrelated confound to any e2e bisect.) Governs R1.

### Scope Boundaries

- **In scope:** the `@svar-ui` family bump incl. transitive `svelte-grid`, `svelte` + svelte toolchain dev-deps, adaptation inside the existing SVAR seams, and updating version-pinned comments where re-verified.
- **Deferred to follow-up work:** adopting 2.8.x features (auto-scheduling, inclusive-end *display* model changes, resources — all PRO or unsettled product questions); the `@tasknotes/model` 0.3.2 bump; the wdio-stack dependabot PRs (#518/#520 supersession); the committed project-fixture + media recapture unit; the `0.1.0-beta.12` release-notes draft.
- **Outside this product's identity:** nothing changes about what the plugin does — this is a vendor-floor refresh.

### Sources

- SVAR 2.7.1→2.8.3 changelog — `node_modules/@svar-ui/svelte-gantt@2.8.3/whatsnew.md` (re-fetch from unpkg at implementation time): inclusive end dates, secondary grid (PRO), auto-scheduling/undo/drag rework, link redraw fixes, native TS types (2.8.3).
- `docs/solutions/conventions/svar-gantt-bar-geometry-and-fill-conventions.md` — end-of-day `end` convention; `diff`-snapping on coarse `lengthUnit`s; every derived end must emit `isoToLocalEndOfDay`.
- `docs/solutions/design-patterns/reproducing-gated-svar-gantt-features.md` — the probe-oracle playbook, `inclusive`-diff fraction-immunity, and the runtime-validated choke-point pattern.
- `docs/solutions/tooling-decisions/svar-gantt-summary-type-constraints.md` — internals were reverse-engineered from the 2.7.0 dist; re-read the 2.8.3 dist, not the changelog.
- `docs/solutions/logic-errors/all-day-event-boundaries-floating-not-instant.md` — RFC 5545 exclusive-DTEND collapse precedent; keep end-side assertions load-bearing (start-side can pass a mutant under UTC).
- `docs/solutions/integration-issues/svar-gantt-diff-sync-interactions.md` — version-pinned `update-task`/`sort-tasks`/`resize-grid` claims to re-verify.
- `docs/reports/2026-09-20-001-issue-311-date-gestures.md` — SVAR commits a moved end at 00:00 of the final day while policy supplies 23:59:59.999; `echoTaskPatch` re-normalizes (`src/bases/ganttSync.ts`).
- `maintainability-registry.json` + `docs/reports/2026-08-15-001-maintainability-rediagnosis.md` — ranked-defect entries for any file U2 touches.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Bump the family, then read the dist before adapting.** Resolve `@svar-ui/svelte-gantt@2.8.3`, `svelte@5.59.2`, and the toolchain patches in one `package.json`/`package-lock.json` change; record the resolved `svelte-grid` version. Then audit the six pinned-internal ambiguities against the shipped 2.8.3 dist (listed under U2's Approach) before writing any compensation — the changelog does not settle them.
- KTD2. **The existing probe/perf/unit trip-wires are the verification mechanism — no new harness.** `svar-contract`, `gantt-gesture-dates`, `segments-render`, `tooltip-render` probes plus `perf:isolated` and `test/unit/svarContract.test.ts` already pin vendored behaviour at the fastest reliable tier (charter E4/principle 5). A probe failure means re-verify the port — never edit the oracle to match new output without deciding the semantic is still correct.
- KTD3. **Compensation, if needed, lives at the existing date/gesture seams.** The write path is verbatim `toYmd` end-to-end; the read path normalizes at `datePolicy`/`PropertyMappingService`. A committed-end convention change is fixed in `dragCommitPlanner`/`dateFieldMapping` (write side) or the normalization seam (read side) — one place, not scattered.
- KTD4. **Toolchain patches ride; `@tasknotes/model` stays at 0.3.1.** (session-settled: user-approved — chosen over a minimal-diff bump: same-theme deps ride, unrelated runtime deps stay put to keep any regression bisectable.)

### Assumptions

- The 2.8.3 `svelte-grid` transitive bump stays inside semver-compatible surface for our grid usage; if it renames `_sort`, `resize-column`, or the cell-edit bridge internals, that is a U2 finding, not a planning blocker.
- Full-span segment geometry needs no change: `segmentPieces` calls `diff(…, lengthUnit, true)` and full-span fractions cancel the `inclusive` flag under either semantics.
- The `svar-svelte` skill package is optional context; the shipped dist is authoritative, so its absence does not block.
- No CI workflow pins `@svar-ui` versions directly — all run `npm ci`, so the lockfile is the only version source.

### High-Level Technical Design

```mermaid
flowchart TB
  B["Bump @svar-ui family + svelte (package.json / lock)"] --> M["Mechanical gates:<br/>typecheck · lint · unit · build"]
  M --> D{"2.8.3 dist audit:<br/>six pinned internals"}
  D -->|divergence| A["Adapt at seam:<br/>datePolicy / dragCommitPlanner /<br/>svarInterceptors / ganttSync /<br/>cellEditCommit"]
  D -->|unchanged| V
  A --> V["Semantic gates:<br/>probe:svar · perf:isolated ·<br/>version-bound e2e specs"]
  V --> F{"green?"}
  F -->|no, semantics wrong| S["STOP — fork back to maintainer"]
  F -->|yes| C["Update verified-against comments"]
```

---

## Implementation Units

One PR: `chore(svar): bump @svar-ui/svelte-gantt to 2.8.3` — both units land together because U1 alone is unverifiable and U2 alone is empty work when the dist audit finds nothing.

### U1. Bump the @svar-ui family and svelte toolchain

**Goal:** `package.json`/`package-lock.json` carry the new versions with all mechanical gates green and the resolved family tree recorded.

**Requirements:** R1, R2, R3, plus the toolchain half of KTD4.

**Dependencies:** none.

**Files:**
- `package.json` — `@svar-ui/svelte-gantt` `^2.8.3`, `svelte` `^5.59.2`, `svelte-check`, `@sveltejs/vite-plugin-svelte`, `eslint-plugin-svelte`, `svelte-eslint-parser` to compatible latest
- `package-lock.json` — regenerated; record the resolved `@svar-ui/*` family (esp. `svelte-grid`, `gantt-store`, `gantt-data-provider`) in the PR body
- Any `src/` or `test/` file the new native TS types legitimately trip — the 2.8.3 changelog lists real type fixes (`highlightTime` unit widening, `taskTemplate` inner-api typing, `serialize()` union narrowing, null-able store types); each trip is judged "our code wrong" vs "their type moved" before touching

**Approach:**
1. `npm install` the target versions; inspect `npm ls @svar-ui/svelte-gantt @svar-ui/svelte-grid @svar-ui/gantt-store svelte` — record the family tree.
2. Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and fix only mechanical breakage (type moves, renamed exports). No semantic adaptation in this unit — that is U2's job, informed by the dist audit.

**Patterns to follow:** `src/render/svarContract.ts` — every borrowed internal already degrades to feature-off behind a shape check; new internals follow that pattern.

**Test expectation:** none — version/config change; the suites that consume it are the test.

**Verification:** typecheck, lint, unit suite, and `vite build` all green; PR body lists the resolved family versions.

### U2. Verify vendored semantics against the 2.8.3 dist and adapt at the seams

**Goal:** Every 2.7.0-pinned fact the plugin depends on is re-verified against the shipped 2.8.3 dist or corrected; any real divergence is compensated at the owning seam.

**Requirements:** R4, R5, R6, R7, R8, R9.

**Dependencies:** U1 (the 2.8.3 dist must be on disk to read).

**Files:**
- Read-only audit: `node_modules/@svar-ui/gantt-store/dist/`, `node_modules/@svar-ui/svelte-gantt/`, `node_modules/@svar-ui/svelte-grid/` dist + types
- Candidate adaptation seams (touch only on evidence): `src/controller/datePolicy.ts`, `src/datasource/dateFieldMapping.ts`, `src/bases/dragCommitPlanner.ts`, `src/bases/svarInterceptors.ts`, `src/bases/ganttSync.ts`, `src/bases/cellEditCommit.ts`, `src/render/svarContract.ts`, `src/render/segmentLayout.ts`, `src/bases/cascadeGate.ts`, `src/bases/GanttContainer.svelte` (rank 1 — see ranked-file statement), `src/bases/ganttSyncOrchestrator.ts`
- Version-comment updates wherever a 2.7.0 fact was re-verified (R8)

**Approach:** Read the 2.8.3 dist for these six pinned internals — each is a yes/no question with a named consumer:

1. **Committed-end timestamp on drag/resize commit** — 00:00 of last day (2.7 behaviour; `toYmd`-safe), end-of-day (safe), or 00:00 of the day *after* (+1-day `due` writes — the headline risk). Consumers: `submitBarGesture` → `planDefaultCommit` → `buildTaskUpdates` (`GanttContainer.svelte`, `src/bases/dragCommitPlanner.ts`, `src/datasource/TaskNotesSource.ts`).
2. **`diff(a, b, unit, inclusive)` semantics** — `segmentPieces` passes `inclusive=true` (`src/render/segmentLayout.ts:344,355`); confirm flag meaning in 2.8's `getDiffer`/`innerDiff` and that `_scales.diff/lengthUnit` still exist (the `svarContract` choke-point).
3. **`eventSource` tagging under auto-scheduling/undo** — `CASCADE_EVENT_SOURCES` (`src/bases/cascadeGate.ts:46-58`) and `classifyUpdateEvent` echo routing; 2.8's auto-schedule/undo rework may stamp new tags or emit cascade `update-task`s that desync `appliedSyncState`.
4. **`update-task` batch scheduling / last-update-wins** — `planEchoUpdates` orders unchanged-geometry updates first on the assumption the last update controls recalculation (`src/bases/ganttSync.ts:562-579`, issue-311 defect #4).
5. **Committed-gesture `task` payload shape** — progress-vs-date classification by key presence (`GanttContainer.svelte:1887-1891`); plus `update-task`'s asymmetric one-edge drop on summaries and `getMoveMode` resize veto (2.7.0-dist facts).
6. **The `svelte-grid` surface** — resolved version from U1; verify `_sort`/`setState` (`ganttSyncOrchestrator.ts:282-291`), `resize-column` via `getTable(true)` hop, sort/intercept set, and the `update-cell` flat-key bridge (`cellEditCommit.ts`, `svarInterceptors.ts`).

While this unit is open, park the confirmed `gantt-legend` scale-label virtualization flake in `docs/backlogs/backlog.md` rather than weakening or re-baselining the assertion: the first `.wx-cell` of the last scale row can shift by one day-column between checkpoints after zoom plus programmatic scroll.

Also assess one convention question the audit's answers may reopen: **inclusive-instant vs exclusive-boundary end encoding.** The plugin emits `end = 23:59:59.999` of the last occupied day — an inclusive-instant hack that exists only because SVAR ≤2.7 sized bars from raw instants (a midnight end rendered one column short). The RFC-5545-aligned alternative is `end = 00:00 of the following day` (DTEND-exclusive — the shape `externalCalendarSource` already honors by shifting `endDay - 1` at the iCalendar seam). If 2.8.3's dist shows `end` interpreted at day granularity or committed as inclusive ends on gestures, the exclusive-boundary encoding may be strictly safer: RFC-aligned, symmetric with the calendar seam, no 999-ms hack. Judge it from the dist read — under ≤2.7 semantics it is objectively worse, so this is an evidence fork, not a pre-decided swap. If adopted, it lands at `datePolicy`/`PropertyMappingService` (emit side) and `dragCommitPlanner`/`dateFieldMapping` (write side) per KTD3, with the gesture probe pinning the new shape. Per the repo's RFC-alignment rule, the current inclusive-instant is itself an exception whose only justification is SVAR ≤2.7's raw-instant sizing: if the audit keeps it under 2.8.3, that continuation must be justified in the PR body and explicitly maintainer-approved; adopting the exclusive-boundary encoding restores alignment, not creates an exception.

Then run the semantic gates and fix what trips — a gate failure is evidence the port needs re-verifying, never a signal to edit the oracle (KTD2). Where a divergence is real, compensate per KTD3 and record the decision in the PR body.

**Ranked-file statement:** `src/bases/GanttContainer.svelte` is rank 1 in `maintainability-registry.json` (baseline `docs/reports/2026-08-15-001-maintainability-rediagnosis.md`). A touch is argued only if 2.8.3 semantics force it (e.g. a gesture-classification or echo-ordering fix that cannot live in `svarInterceptors`/`ganttSync`). The placement rule applies: no diagnostics or instrumentation enters the file — compensations are behavioural fixes at the seam it already exposes, and any logging need stays in `ganttLifecycleDiagnostics`. Definition of Done states no ranked-file metric regresses.

**Patterns to follow:** `docs/solutions/tooling-decisions/svar-gantt-summary-type-constraints.md` — read the shipped dist for boundary behaviour; `docs/solutions/logic-errors/all-day-event-boundaries-floating-not-instant.md` — keep end-side assertions load-bearing.

**Test scenarios:** the unit builds no new behaviour — its coverage is the existing contract suite proving the bump is semantics-preserving, plus one new pin only when a real divergence is compensated:

- If the committed-end convention changed and a compensation lands (KTD3): a unit case on the seam asserting a committed end of `YYYY-MM-DD[ 00:00|23:59:59.999]` writes `due: YYYY-MM-DD` — not ±1 day; and a gesture-probe case covering the same round-trip.
- If `diff`/`inclusive` semantics moved and `segmentPieces` needed an adjustment: a segment-render probe case asserting a sub-span lands on the same day-columns as a plain bar over those dates (oracle pattern, ≤1.5px).
- If `eventSource`/undo emits new cascade tags: a `classifyUpdateEvent` unit case routing the new tag correctly (echo suppressed vs user-gesture forwarded).

**Verification:** `npm run probe:svar`, `npm run perf:isolated`, and the R6 e2e subset all green; the six audit questions answered in the PR body; R8 comments updated where re-verified.

---

## Verification Contract

| Gate | Command | What it proves |
|---|---|---|
| Types | `npm run typecheck` | 2.8.3's native types vs our surface; tripwires intact (R2) |
| Lint | `npm run lint` | sonarjs/cognitive-complexity ceiling unaffected (R3) |
| Unit | `npm test` | ~4,700 cases; `svarContract.test.ts` transcribed store shape (R3) |
| Build | `npm run build` | bundle compiles under new svelte/SVAR |
| Probes | `npm run probe:svar` | vendored behaviour contract: geometry oracle, `_scales`, DOM, gestures (R4) |
| Perf | `npm run perf:isolated` | virtualization internals + sync protocol (R5) |
| e2e | `npm run e2e:local -- --spec <path>` per R6 | real-Obsidian behaviour on the version-bound specs (R6) |
| CI | the PR's own gates | all of the above plus docs build |

Local-first per principle 5: typecheck → unit → probes/perf → targeted e2e; the full WDIO suite is CI's job.

## Definition of Done

- `package.json`/`package-lock.json` resolve `@svar-ui/svelte-gantt` 2.8.3 and `svelte` 5.59.2; PR body records the resolved `@svar-ui` family tree.
- All Verification Contract gates green; CI green.
- The six U2 audit questions answered in the PR body with dist evidence (or marked "unchanged — no compensation needed").
- No ranked-defect file's metric regresses: `GanttContainer.svelte` line count and concern count do not grow; if a touch was required, the PR body states the reason against the registry trend, and zero diagnostics/instrumentation was added to any ranked file.
- Every edited "verified against 2.7.0" comment names 2.8.3 only where the fact was actually re-verified (R8).
- No weakened, skipped, or re-baselined assertions anywhere in the diff; an oracle edit carries a written semantic justification in the PR body.
- `@tasknotes/model` remains 0.3.1; no unrelated dependency moved (KTD4).
- Any abandoned-attempt code from dist-audit detours is removed, not left in the diff.
- The confirmed `gantt-legend` scale-label virtualization flake is parked in `docs/backlogs/backlog.md`; no assertion is weakened or re-baselined for it.
