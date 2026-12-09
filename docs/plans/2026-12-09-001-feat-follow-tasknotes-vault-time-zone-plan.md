---
title: "feat: Follow TaskNotes' vault time zone"
type: feat
status: active
date: 2026-12-09
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
landing: one PR per unit
---

# feat: Follow TaskNotes' vault time zone

## Summary

When TaskNotes gives the vault its own time zone, the Gantt places its today line, recurring days, and offset-carrying times on the vault-local day, the way TaskNotes' calendar does. Two companion defects from the same backlog entry ride along: the task menu gets the clicked occurrence's day, and a dragged recurring bar records its original date under a vault zone. Without TaskNotes the Gantt keeps the device clock. The Gantt gets no time-zone setting of its own.

---

## Problem Frame

TaskNotes 5.1+ can set a vault time zone (`settings.vaultTimeZone`, overridden by `mdbase.yaml` `settings.timezone`). Its calendar then puts "today" and offset-carrying times on the vault-local day. The Gantt uses the device clock everywhere, so when the zones differ the two views show different days. The docs say so under `#verified-tasknotes-version` in `website/docs/features/calendar-items.md`, and the backlog carries the P2 "Follow TaskNotes' vault time zone".

---

## Requirements

- R1. With TaskNotes installed and a vault zone set, the today line sits at the vault zone's wall-clock time on the Gantt's day grid.
- R2. Without TaskNotes, or with TaskNotes but no vault zone, every zone-following surface (R1, R3, R4, R6) behaves as today (device clock). R5's `targetDate` applies whether or not a zone is set.
- R3. Recurring occurrence days are derived in the vault zone.
- R4. Time entries and other offset-carrying times land on the vault-local day.
- R5. TaskNotes' task menu opened on a recurring occurrence receives that occurrence's day as `targetDate`.
- R6. Dragging a recurring bar records `recurrence_original_date` correctly under a vault zone.
- R7. Date-only values keep their calendar day in every zone (TaskNotes' rule).
- R8. The `#verified-tasknotes-version` docs state what the Gantt follows after each unit lands.

Scope ruling (Renato, 2026-12-09, "agree"): follow TaskNotes' zone only when TaskNotes is installed; no Gantt zone setting; the Gantt does not read `mdbase.yaml` itself.

---

## Key Technical Decisions

- **KTD1. Read the zone from the running TaskNotes plugin, not from files.** TaskNotes has no public API for it. The guarded read is `plugin.vaultTimeZoneService.collectionTimeZone`, then `plugin.settings.vaultTimeZone` validated as a named IANA zone (`"local"` and invalid strings mean none), mirroring `VaultTimeZoneService.applySettings` and `namedTimeZone` at TaskNotes tag 5.2.0 (`src/services/VaultTimeZoneService.ts`, `src/utils/vaultTime.ts`). Reusing TaskNotes' already-resolved `mdbase.yaml` value keeps one mechanism (principle 4) and honours the ruling that the Gantt never parses `mdbase.yaml`. The read follows the existing guarded-reads-off-the-raw-plugin pattern of `src/datasource/calendarItems/externalCalendarSource.ts` (`unknown` in, typed value or `undefined` out).
- **KTD2. Read the zone at the moment it is used, never cache it.** TaskNotes updates the zone live when `mdbase.yaml` or its settings change, and a per-use read follows that for free. The calendar-item batches are cached on `source.epoch()` and `configRevision`, and a zone change bumps neither (TaskNotes signals it with an event the Gantt does not subscribe to). So U2 and U3 also add the resolved zone to `configTag` in `src/bases/calendarItemSources.ts`, the route `dailyNotesConfigTag` already takes: the next provide after a zone change then invalidates the cached batches. Re-rendering at the moment the zone changes is deferred (see Scope Boundaries).
- **KTD3. Project the vault wall clock onto the device-local grid.** The Gantt lays out days in device-local `Date`s. A vault "now" is therefore a `Date` whose local fields equal the vault zone's wall clock (via `Intl.DateTimeFormat` parts), so the line falls on the vault day at the vault time. Pure and injectable (`now`, `zone`).
- **KTD4. One unit per acceptance scenario, one PR per unit** (Renato, 2026-12-09; AGENTS.md landing cadence). ATDD build and review skills write and validate every test, test first.

---

## Scope Boundaries

- No Gantt time-zone setting; no reading of `mdbase.yaml` by the Gantt.
- Hourly scheduling stays deferred (calendar is day-granularity).

### Deferred to Follow-Up Work

- Re-rendering at the moment the vault zone changes mid-session. The next provide picks the change up through `configTag` (KTD2).
- Peer finding r4 on PR #564 (materialized child with neither date drawn on `occurrence_date`) goes to the backlog in U1's PR, as owed; its fix is not in this plan.

---

## Implementation Units

### U1. Today line follows the vault time zone

**Goal:** R1, R2 for the today line; R8 for that sentence. Also carries the owed r4 backlog entry.
**Dependencies:** none.
**Files:**
- `src/datasource/vaultTimeZone.ts` (new: guarded zone read, vault wall-clock projection)
- `test/unit/todayFollowsVaultTimeZone.test.ts` (spec), `test/helpers/todayOnGanttDsl.ts` (DSL), `test/helpers/todayOnGanttDriver.ts` (protocol driver)
- `src/bases/register.ts` (supplies the clock through view data) — ranked entry 2
- `src/bases/types/gantt-view-data.ts` (clock field) — ranked entry 10
- `src/bases/GanttContainer.svelte` (today input reads the supplied clock) — ranked entry 1
- `website/docs/features/calendar-items.md`, `docs/backlogs/backlog.md`

**Approach:** A pure module answers "what is now on the vault clock" from an injected plugin handle and instant. `register.ts` owns the TaskNotes plugin handle (`getTaskNotesPluginHandle`), so it builds the clock closure; the container only swaps `new Date()` for the supplied clock. Ranked-file touch argument: the today line is drawn only in the container and the plugin handle lives only in `register.ts`, so each gains a call hook of a line or two and no new concern; `gantt-view-data.ts` gains one read accessor, not a write-path callback (entry 10 measures write callbacks on the display contract). No diagnostics or instrumentation enter any of the three (ranked-defect invariant and placement rule hold).
**Execution note:** One scenario per commit, each acceptance test written first through the pure module's public seam with `msec:atdd-build` and validated with `msec:atdd-review`. The wiring into the container is its own commit.
**Test scenarios:**
- Vault zone ahead of the device so the vault day is the next day: today is the vault wall-clock time on the next day.
- TaskNotes absent: today is the device clock.
- TaskNotes present, no zone (or `"local"`, or an invalid name): device clock.
- `mdbase.yaml` zone present: it wins over `settings.vaultTimeZone`.
**Verification:** the today line moves to the vault day in a real vault (screenshot) and stays put without a zone; docs paragraph says "today" follows the vault zone.

### U2. Recurring days use the vault time zone

**Goal:** R3, R7. `recurringModelCalendar.ts` already takes a `timezone` argument; feed it the vault zone through the U1 read.
**Dependencies:** U1.
**Files:** `src/datasource/calendarItems/recurringSource.ts` (a `timezone()` dependency read on every collect, passed to `expandRecurringOccupancy`), `src/bases/calendarItemSources.ts` (`createRecurring` supplies it from the U1 read; the zone joins `configTag`, KTD2), with tests.
**Test scenarios:** a daily series whose occurrence day differs between device and vault zone places on the vault day; date-only `scheduled` keeps its day; with no zone the days are derived in the device zone as today; a zone change invalidates the cached batch.

### U3. Offset-carrying times land on the vault-local day

**Goal:** R4, R7 for time entries and timed `scheduled`/`due` values with an offset.
**Dependencies:** U1.
**Files:** `src/datasource/calendarItems/timeEntrySource.ts`, `src/datasource/dateValue.ts` (zone-aware `parseDateValue`), `src/bases/services/BasesDataAdapter.ts` (passes the zone to its one bar-date call; ranked entry 5 in `docs/reports/2026-08-15-001-maintainability-rediagnosis.md`), with tests. Probably two units: time entries, then timed bar dates; split at execution if so.
**Approach:** the BasesDataAdapter touch is a call hook only. Placement happens in `dateValue.ts`, so the file gains no concern and no diagnostics or instrumentation (ranked-defect invariant and placement rule hold).
**Test scenarios:** a time entry at `23:30-08:00` on a device in UTC with a vault zone of `America/Los_Angeles` lands on the vault day; without a zone it lands on the device day; a timed `due` with an offset lands on the vault day; a date-only `due` keeps its calendar day.

### U4. Task menu receives the occurrence's day

**Goal:** R5. Pass the clicked occurrence day to TaskNotes' task menu as `targetDate`. That parameter is a `Date`, and TaskNotes 5.2.0 reads it as a vault-zone instant (its default is `vaultDate()`), so pass the vault-zone midnight of the occurrence day, built from the U1 read. Check each menu action's date rule in TaskNotes' source at that time; some anchor to UTC through `parseDateToUTC`.
**Dependencies:** U1.
**Files:** `src/bases/taskNotesInteractions.ts`, `src/datasource/vaultTimeZone.ts`, `src/bases/register.ts` (ranked entry 2: its `showContextMenu` call site passes the occurrence day, a call hook only), with tests.
**Test scenarios:** opening the menu on an occurrence passes that day; with a vault zone west of the device, TaskNotes still receives the clicked day; a non-recurring task passes none.

### U5. Dragged recurring bar records its original date under a vault zone

**Goal:** R6. The drag writes a value TaskNotes reads as the moved day, so `recurrence_original_date` is recorded.
**Dependencies:** U1 (the zone read). Ordered after U4 only to keep one concern per PR.
**Files:** `src/bases/dragCommitPlanner.ts` and its test; `src/bases/GanttContainer.svelte` (ranked entry 1) only if the planner needs a new input, as a call hook; `docs/backlogs/backlog.md` (delete the P2 entry); a dated trend report under `docs/reports/`.
**Test scenarios:** a timed `scheduled` whose vault day equals the new drag date still records the original occurrence; no zone keeps current behaviour.

---

## Verification Contract

- Every test added or changed: written with `msec:atdd-build`, validated by `msec:atdd-review`, both stated in the commit body and PR description.
- Ranked-defect files: no instrumentation or diagnostics enter a ranked file except through its seam; a PR that grows a ranked file's line or concern count states the reason against the trend measurement; ranked files keep only call hooks.
- Each unit updates the `#verified-tasknotes-version` sentence in `website/docs/features/calendar-items.md` for the behaviour it lands.
- `npm test` (full Jest), typecheck, lint, complexity gate green; relevant WDIO spec run for any e2e-observable change.
- Both local review receipts (ce-code-review, cross-model peer) for the pushed head; hosted final gate clean.

## Definition of Done

- U1–U5 merged, each as its own PR.
- `#verified-tasknotes-version` describes the final behaviour; the backlog P2 "Follow TaskNotes' vault time zone" is deleted once U5 lands.
- No ranked-file metric regresses beyond the stated call-hook lines (register.ts, GanttContainer.svelte, gantt-view-data.ts, BasesDataAdapter.ts), stated per PR against the trend measurement; a dated trend report under `docs/reports/` at plan close.
