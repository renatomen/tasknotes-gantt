---
title: Verify against TaskNotes 5.1.1 - Plan
type: chore
date: 2026-12-03
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Verify against TaskNotes 5.1.1 - Plan

## Goal Capsule

- **Objective:** Users on the current TaskNotes release, 5.1.1, run a Gantt that is verified against it, and the docs point them to 5.1.1 rather than to 5.0.5, whose Create/Edit task window can crash on Obsidian 1.15+.
- **Means:** Move the single e2e pin to 5.1.1 and restate the baseline, with no plugin source change (KTD1).
- **Authority:** This plan, then `AGENTS.md`, then `docs/engineering/practices.md`. On any question about TaskNotes behaviour, TaskNotes' source at tag `5.1.1` decides, not its release notes.
- **Execution profile:** One PR carrying this plan and U1–U3, squash-merged on green (KTD5). The session ends at that merged PR.
- **Stop conditions:**
  - A TaskNotes 5.1.1 change breaks a runtime API member the plugin consumes, or the pin's model pair check: stop and hand over, because this plan rests on nothing breaking (KTD1).
  - A spec fails on 5.1.1 because of a plugin defect: fix it in its own PR first.
  - U2 observes more than one notification for a burst: that is a controller defect, fixed in its own PR first.
- **Who finishes:** One agent session through `ce-work`; the maintainer intervenes by exception.

---

## Product Contract

### Summary

Pin both WDIO suites to stock TaskNotes 5.1.1, prove the full e2e suite green on it (the perf suite runs on it, classified per Risks), pin at the controller the burst of dependent update events that TaskNotes 5.1 adds to its API update path, and state 5.1.1 as the verified version in the docs and release notes. Two parity gaps found while reviewing the release, and the cost of recomputing once per burst event, are parked in the backlog, not fixed.

### Problem Frame

The docs and the e2e pin name TaskNotes 5.0.5 as the verified version. TaskNotes shipped 5.1.0 on 2026-11-29 and 5.1.1 on 2026-12-02. A review of TaskNotes' source from 5.0.5 to 5.1.1 found nothing the plugin depends on broken. But 5.1.1 fixes an Obsidian 1.15+ crash (#2761) in the Create/Edit task window that the Gantt opens. A user who follows our docs stays on a version with a known crash, while a user who updates runs a version we have not tested.

### Requirements

**Version baseline**

- R1. Both WDIO suites install stock TaskNotes 5.1.1 from the one committed pin, paired with `@tasknotes/model` 0.3.1.
- R2. The full e2e suite is green on 5.1.1, locally and in CI, with the loaded version asserted.

**Dependent-update burst**

- R3. When a blocker's completion changes, TaskNotes 5.1 also emits an update for each dependent task. For that sequence, the blocker's update followed by one update per dependent, the controller notifies the view at most once, and when the completion changes what the view shows, exactly once with the post-change snapshot. When every event in the sequence carries the `correlationId` of a Gantt write the controller still tracks, the first is suppressed as the echo and the burst still notifies the view at most once. R3 is the controller's contract for that sequence; which events TaskNotes emits, and which context each carries (overlapping writes, a write slower than the correlation TTL, field-specific events), is TaskNotes' behaviour (KTD2; overlapping writes are parked in the backlog, callumalpass/tasknotes#2774).

**Docs and backlog**

- R4. The docs name 5.1.1 as the single verified TaskNotes version, keep the `#verified-tasknotes-version` anchor, and state that the Gantt keeps the device clock when a TaskNotes vault time zone is set.
- R5. The unreleased release notes record the new baseline and why to update TaskNotes (#2761).
- R6. The backlog carries three separate entries: the vault-time-zone parity gap, the recurring-drag parity gap, and coalescing the recomputes of an event burst, triggered by measured wall-clock cost in the perf vault.

### Key Decisions

- **Baseline bump only.** (session-settled: user-directed — chosen over "bump + vault time zone", "bump + recurring-drag parity" and "no update": 5.1.1 breaks nothing the plugin calls, so keeping up means moving the verified version; the two parity gaps are separate work.) Governs R1, R2, R6.
- **One verified version, not a 5.x range.** (session-settled: user-approved — chosen over claiming 5.0.5 through 5.1.1: only the pinned release is actually run by the suites.) Governs R4.
- **The dependent-update burst is checked, not assumed harmless.** (session-settled: user-approved — chosen over relying on the existing single-event backstop test: 5.1 is the first release whose API update path, the one the Gantt writes through, emits several events for one completion; TaskNotes' own status edits already did on 5.0.5.) Governs R3. The burst that echoes the Gantt's own write is part of this check (user-approved 2026-12-03, from doc review).
- **Burst coalescing is parked with a trigger that can fire.** (user-approved 2026-12-03, from doc review — chosen over a trigger on U2's read count or the perf harness, which can never fire: the `FakeSource` count is K+1 by construction, and the perf specs never complete a blocker.) Governs R6.

### Scope Boundaries

- Vault-time-zone parity is not built here: the Gantt's "today", and passing the clicked occurrence day to TaskNotes' task menu, go to the backlog (R6).
- Recurring-drag parity with TaskNotes' reschedule-clear rule is not built here (R6).
- No plugin source file changes (KTD1).
- Considered and not built: an assertion pinning how many source reads a burst costs. It would make a future fix to that cost fail a test that claims correctness (KTD3). Evidence that would change the call: a maintainer ruling that read count is a contract.

#### Deferred to Follow-Up Work

- Coalesce recomputes during an event burst. Today each event fires its own full recompute, and the latest one wins (`recomputeSeq` in `src/controller/GanttController.ts`), so a completion costs a full recompute for every subscribed event the controller does not drop as an echo. Parked as a backlog entry (R6, U3). Take it up when completing a blocker in the perf vault shows a measured wall-clock cost that matters.

### Sources

- TaskNotes release notes for 5.1.0 and 5.1.1 (`gh release view <tag> -R callumalpass/tasknotes`).
- TaskNotes source at tags `5.0.5` and `5.1.1`, in the mirror at `../tasknotes` (remote `upstream`):
  - `package.json`: `@tasknotes/model` is 0.3.1 at both tags.
  - `src/api/TaskNotesAPI.ts`: the consumed members keep their shape. Only defaults moved to `vaultDate()`, behind `getConfiguredVaultTimeZone()`.
  - `src/api/runtime-api.ts`: `TaskNotesRuntimeTaskMenuOptions` still takes an optional `targetDate`.
  - `src/services/task-service/TaskUpdateService.ts`: the new per-dependent `EVENT_TASK_UPDATED` emission.
  - `src/api/TaskNotesAPI.ts` `normalizeUpdatedEvent`, `withMutationContext`, `getMutationContext`: each raw update becomes a runtime `task.updated`, and an event emitted during a write carries that write's context.
  - `src/utils/vaultTime.ts`: the opt-in vault zone.
  - `src/services/TaskService.ts` `updateProperty`: the #2691 rule (commit `ba2ab9ee`). `api.tasks.update` routes to `updateTask` instead.
  - `src/ui/kit/glyphs.ts`: byte-identical between the two tags.
- `docs/plans/2026-11-26-001-feat-tasknotes-5-0-5-compatibility-plan.md`: the pin, pair-check and baseline mechanisms this plan reuses.
- `docs/plans/2026-11-28-0036-chore-svar-2-8-bump-plan.md`: precedent for a version bump landing with its plan in one PR.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Move the pin; leave plugin source unchanged.** Every TaskNotes runtime member the plugin calls has the same shape at 5.1.1. The bundled model stays 0.3.1, and the glyph rule the icons copy is unchanged. Gantt writes are date-only `yyyy-MM-dd` through `api.tasks.update`, so the value written does not depend on the vault time zone. How TaskNotes reads a task's previous timed value under a vault zone when it applies that write is a separate concern, parked in the vault-time-zone backlog entry. A plugin change, if one is needed, is a finding with its own PR (Stop conditions).
- KTD2. **Pin the burst at the controller unit tier.** This is the fastest reliable tier (principle 5). The behaviour under test is how the controller recomputes and notifies for a given event sequence, and `FakeSource` reproduces 5.1's sequence deterministically. An e2e cannot observe a notification that was correctly suppressed. The burst reaches the plugin: at 5.1.1, `normalizeUpdatedEvent` forwards each per-dependent `EVENT_TASK_UPDATED` as a runtime `task.updated`, the event the plugin subscribes to. When the Gantt's own `api.tasks.update` completes the blocker, `withMutationContext` keeps the Gantt's context on the stack, so `getMutationContext` stamps the dependent events with the Gantt's `correlationId` too, as long as no other write overlaps it. An overlapping write can lend the dependent events its own context instead; that case is parked in the backlog and filed upstream (callumalpass/tasknotes#2774). The controller drops only the first matching event (removal-on-first-match), so the remaining dependents recompute.
- KTD3. **Report the burst's read count in the PR; do not assert it.** The read count is today's cost, not a contract. Asserting it would turn a future coalescing fix into a failing correctness test.
- KTD4. **Change prose under the docs anchor, never the anchor.** `appearance.md` and `editing.md` link to `calendar-items.md#verified-tasknotes-version`. Only the text below the anchor changes, so no link moves.
- KTD5. **One PR for the plan and U1–U3.** Cohesion reason: the docs claim in U3 is true only once U1's full e2e suite is green on 5.1.1. Landing U1 alone leaves main testing a version the docs don't name, and landing U3 alone claims a verification that hasn't run. U2 is part of the evidence for that claim. Landing the plan with its only PR follows #545.

### Assumptions

- The TaskNotes 4.11–4.x compatibility statement stays true without a 4.x run, because no plugin source changes. It is a compatibility statement, not a verified baseline: only the pinned release is run.
- `docs/architecture/calendar-rfc-mapping.md` needs no change. Its constructs are `VALUE=DATE`, which is floating, and the vault zone does not apply to them.
- `test/unit/taskNotesIconState.test.ts` keeps its citation of tag 5.0.5, because the glyph rule it copies is byte-identical at 5.1.1.

### Risks

- **A spec asserts TaskNotes UI that 5.1.1 changed.** Candidates are the Create/Edit window's embedded editors (#2761, #2744), subtask cards inside it (#2751), and task-menu shortcuts (#2739). Classify each failure. A plugin defect gets its own PR first. A spec that asserted the changed TaskNotes behaviour is adapted, with a PR note citing the TaskNotes change. Adapting means rewriting the assertion to state the 5.1.1 behaviour, with a citation to the TaskNotes source or release note. Loosening, skipping or removing an assertion is never adaptation, and no assertion is weakened.
- **The pin's setup check fetches TaskNotes' `package.json` from GitHub.** This network dependency already exists and is unchanged.
- **The perf suite is not a reliable green gate.** `perf:e2e` runs in CI only on schedule or `workflow_dispatch`, and 7 of its last 8 runs failed. Its local run is classified: a failure that also reproduces on `main` at 5.0.5 is pre-existing, recorded in the PR body, and does not block. A failure that reproduces only on 5.1.1 is classified per the first risk.

---

## Implementation Units

### U1. Pin stock TaskNotes 5.1.1 in both suites

- **Goal:** Both WDIO suites run TaskNotes 5.1.1.
- **Requirements:** R1, R2; KTD1.
- **Dependencies:** none.
- **Files:** `test/wdio/tasknotes-pin.json`.
- **Approach:** Set `tasknotesVersion` to `5.1.1` and leave `modelVersion` at `0.3.1`. Both `test/wdio/wdio.conf.mts` and `test/wdio/wdio.perf.conf.mts` read the pin through `test/wdio/tasknotesPin.ts`, so nothing else names the version.
- **Execution note:** This is a pin change. Prove it with the setup check and the version spec first, then the full suite.
- **Patterns to follow:** #527, which introduced the pin.
- **Test scenarios:** Test expectation: none -- pure pin change; the existing guards prove it:
  - `test/unit/tasknotesPin.test.ts`: the `package.json` model equals the pin's.
  - `assertPinnedModelMatchesTaskNotesRelease`: the pin's model equals TaskNotes 5.1.1's dependency.
  - `test/specs/gantt-tasknotes-version.e2e.ts`: the loaded TaskNotes is the pinned release and publishes `lifecycle.ready`.
- **Verification:** The setup check passes, the version spec is green on 5.1.1, and `e2e:local` is green. `perf:e2e` boots and runs on 5.1.1; a failure in it is classified per Risks (the perf risk), and a failure that also reproduces on `main` at 5.0.5 is recorded as pre-existing. Any other failure is classified per Risks before the unit is done.

### U2. Pin TaskNotes 5.1's dependent-update burst at the controller

- **Goal:** Prove R3 for the event sequence 5.1 emits.
- **Requirements:** R3; KTD2, KTD3.
- **Dependencies:** none.
- **Files:** `test/unit/GanttController.test.ts`, `test/unit/GanttController.write.test.ts`.
- **Approach:** Add the two external-burst cases to the existing `GanttController — onChange refresh + idempotent backstop` describe, using `FakeSource` with `enableSubscribe` and `fireChange`. Model 5.1's sequence: the data changes once (the blocker is completed), then one change event fires for the blocker, followed by K events for dependents whose data did not change. Add the self-write burst case to the existing `GanttController.mutate — echo control` describe in the write test file, using `WritableFakeSource.fire(payload)` and an injected `newCorrelationId`, because that fake already carries a payload with a `correlationId`. This seam catches the controller's notify behaviour under a burst. It misses TaskNotes' real emission, which U1's e2e run covers only indirectly.
- **Execution note:** Write the cases against the current controller. They should pass on first run, because they characterize behaviour rather than drive new code. Then prove each case by a temporary mutation of `src/controller/GanttController.ts` that must turn it red, reverted before commit:
  - Staggered burst: force `snapshotsEqual` to return "unequal". The case must fail.
  - Synchronous burst: disable the latest-wins discard (`seq !== this.recomputeSeq`) **and** force `snapshotsEqual` to "unequal". The case must fail. Either brake alone keeps it green, because each one alone suppresses the extra notifications; record that in the PR body.
  - Self-write burst: force `snapshotsEqual` to "unequal". The case must fail, because the dependents that pass the echo check recompute a value-equal snapshot.
- **Patterns to follow:** `does NOT notify when a change event recomputes a value-equal snapshot (backstop)` in `GanttController.test.ts`; `suppresses the self-write echo event (matching correlationId) — no notify` in `GanttController.write.test.ts`.
- **Test scenarios:**
  - Synchronous burst: complete the blocker, then fire the blocker event and three dependent events back to back before any recompute settles. The listener is called exactly once, and the snapshot shows the blocker completed.
  - Staggered burst: complete the blocker, fire its event and let it settle, then fire three dependent events, letting each settle. The listener is called exactly once in total.
  - Self-write burst: `mutate` completes the blocker, then the blocker event and three dependent events fire, all carrying the write's `correlationId`, each settling before the next (staggered, so latest-wins cannot mask the comparison). The blocker event is suppressed as the echo. The listener is called at most once; in this fixture, where the fake's data already holds the completed blocker, that is exactly once with the blocker completed, on the first dependent event, so a controller that swallowed the whole burst, or the first dependent event with the echo, also fails. A later dependent event swallowed after that notification is value-equal and not observable here; asserting it would mean asserting recompute counts (KTD3).
- **Verification:** All three cases are green. Each fails under its mutation above. The PR body reports the number of source reads the synchronous burst caused (KTD3).

### U3. State 5.1.1 as the verified version and park the parity gaps

- **Goal:** The docs, release notes and backlog match the new baseline.
- **Requirements:** R4, R5, R6; KTD4.
- **Dependencies:** U1, because the docs claim needs the full e2e suite green on 5.1.1.
- **Files:** `website/docs/features/calendar-items.md`, `docs/releases/unreleased.md`, `docs/backlogs/backlog.md`.
- **Approach:**
  1. In `calendar-items.md` § Verified TaskNotes version, replace the three statements of 5.0.5 with 5.1.1. Keep the TaskNotes 4.11–4.x sentence as a compatibility statement; it is not a second verified baseline. Scope the recurring-day match sentence to what the suites run: no TaskNotes vault time zone set. Add one short paragraph: when TaskNotes 5.1's vault time zone is set and differs from the device's, the Gantt still uses the device clock for "today", and a time that carries an explicit offset lands on the device-local day, while TaskNotes' own calendar places both on the vault-local day, so the two can show different days.
  2. In `unreleased.md`, add a **Changed** entry: the Gantt is verified against TaskNotes 5.1.1, and updating TaskNotes fixes a crash on Obsidian 1.15+ in the Create/Edit task window the Gantt opens.
  3. In `backlog.md`, add three entries, each citing this plan as its source:
     - Vault-time-zone parity: the Gantt's "today" follows the device clock. The task menu is opened without `targetDate`, so occurrence actions use TaskNotes' own date resolution rather than the clicked occurrence day, and the vault time zone can change the date it picks.
     - Recurring-drag parity: Gantt drags write through `api.tasks.update` and `updateTask`, which does not apply `updateProperty`'s reschedule-clear rule (#2691). Completion-anchored recurring tasks keep recorded instances that a scheduled-date change through `updateProperty` would clear. This predates 5.1.
     - Coalesce burst recomputes: a completion costs a full recompute for every subscribed event not dropped as an echo, the latest winning. Trigger: completing a blocker in the perf vault shows a measured wall-clock cost that matters.
- **Patterns to follow:** #538 and #539 for the baseline wording. Existing `docs/backlogs/backlog.md` entries for the shape (priority, date, prose, source).
- **Test scenarios:** Test expectation: none -- docs only. CI's docs build (`mkdocs build --strict`) does not validate anchors, so it cannot catch a moved anchor (enabling `validation.links.anchors` is a separate backlog item); the anchor is checked in the diff instead.
- **Verification:** No stated 5.0.5 baseline remains under `website/docs/`. The `{ #verified-tasknotes-version }` heading line is unchanged in the diff, and the docs build is green.

---

## Verification Contract

| Gate | Command | What it proves |
|---|---|---|
| Types | `npm run typecheck` | the new unit cases type-check |
| Lint | `npm run lint` | complexity ceiling and rules hold in the new cases |
| Unit | `npm test` | U2's cases and `tasknotesPin.test.ts` (R1, R3) |
| Build | `npm run build` | the plugin builds unchanged |
| e2e | `npm run e2e:local` | full suite on stock 5.1.1, including the version spec (R2) |
| Perf | `npm run perf:e2e` | the perf suite boots and runs on 5.1.1 (R1); classified, not blocking when the failure is pre-existing on `main` at 5.0.5 (Risks) |
| Review | `node scripts/check-review-receipts.mjs check` | layer one and the cross-model peer both stamped for the head |
| CI | the PR's own gates | everything above except Perf and Review (the review receipts are local; only the pre-push hook checks them), plus the docs build (R4; it does not check anchors). Optional: `gh workflow run perf.yml --ref <branch>` |

Run local-first: unit, then the version spec, then the full e2e suite.

## Definition of Done

- The pin names TaskNotes 5.1.1 with model 0.3.1. All Verification Contract gates and CI are green, except a Perf failure classified as pre-existing and recorded in the PR body.
- No file under `src/` changes. No ranked-defect file is touched, and `src/controller/GanttController.ts` is unchanged (its mutations are reverted before commit).
- Each U2 case is shown to fail under its mutation in U2's Execution note. The PR body reports the burst's read count.
- No assertion is weakened, skipped or re-baselined. A spec adapted to a TaskNotes 5.1.1 change states the 5.1.1 behaviour and carries a PR note citing that change.
- The docs, release notes and backlog match U3.
- No abandoned-attempt code is left in the diff.

| Unit | Done when |
|---|---|
| U1 | The full e2e suite is green on stock 5.1.1 with the loaded version asserted, and the perf suite boots and runs on it; a perf failure that also reproduces on `main` at 5.0.5 is recorded as pre-existing. |
| U2 | All three burst cases are green and each is shown to fail under its mutation, with the read count reported. |
| U3 | 5.1.1 is the only stated baseline, the anchor is unchanged, and all three backlog entries exist. |
