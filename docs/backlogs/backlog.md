# Backlog — deferred & residual work

Single source of truth for work that was **deliberately deferred** out of a plan/PR but is still
plausibly wanted. Lightweight alternative to opening GitHub issues prematurely (solo-dev friendly).

**How to use:**
- When you start an item, run `gh issue create` from its entry (copy the description + source link),
  then **delete the entry here**. The issue tracker holds *active* work; this file holds *parked* work.
- Each entry links its **source plan** — the full context (KTDs, scope, test scenarios) lives there.
- `→ #N` means "would nest under existing issue/epic #N if promoted."
- Last swept: **2026-06-29** (from all of `docs/plans/` + `docs/brainstorms/`). Already-shipped and
  non-goal items are intentionally **not** listed here. The dependency, agent-parity and scheduling
  work once tracked as GitHub issues #53, #62, #63 and #86–#91 moved here on 2026-09-26 (see
  "Migrated from GitHub Issues"). The upstream gate `tasknotes#10` stays in the TaskNotes repo.

---

## High priority

### P1 — Next to tackle: an embedded Gantt shows nested scroll bars and clips its floating controls (2026-12-10)

When the Gantt is a Bases view embedded in a note, several vertical scroll bars
stack at its right edge, and the floating controls (fullscreen, zoom in and out
and the rest) are clipped or hidden. The maintainer reported it on 2026-12-10
with a screenshot that is not in the repository. It showed an embedded Base of
256 results with the Bases toolbar, the notice banner "7 undated parents kept to
show their dated subtasks" under it, a tree grid of about eight rows and a day
scale over October 2026. Three vertical scroll bars sat side by side at the
right edge, and the floating controls ran past the bottom of the embed, so the
zoom-out button was cut off. The suspected cause is that banner. Banners are
drawn inside the chart region (`.og-chart-area`), whose height is fixed in
pixels by `src/bases/ganttHeight.ts` from the rows and scale alone, with no
banner term. They stack above the chart cell (`.gtcell`), which is sized at
100% of the region, so each banner pushes the cell, and the floating controls
inside it, past the region's bottom (`src/bases/GanttContainer.svelte`,
`src/bases/GanttContainer.css`). Code comments there say a banner sits above
the region and pushes the chart down; that model is stale. The overflow would
explain both the extra scroll bars and the clipped controls, but it is a guess
and has not been checked. Reproduce it in an embed first, with and
without the banner (`src/bases/retainedAncestorNotice.ts`), and with the other
banners drawn in the same place (read-only, calendar, date-mapping). Done means
an embedded Gantt, with no banner, one banner or all of them at once, keeps its
controls fully visible and shows at most one vertical scroll bar inside the
embed: the chart's own, which reaches the last row, and none when the Gantt
fits. The fix must keep the sizing `resolveHostHeight` in
`src/bases/ganttHeight.ts` and its unit tests pin today (fit the content, cap
at `tngantt_maxHeight`, the minimum height winning over the cap), and must not
lift the cap and leave the scrolling to the note. That contract sizes the chart
region only; the toolbar already adds its own height above it. Whether banners
likewise sit outside the cap, or their height enters `resolveHostHeight`, is
the first decision of the unit that picks this up, and the e2e check follows
it. A related case to cover with it: even with no banner, the floating
controls are taller than the smallest height the settings allow (112 px), so a
banner-free embed at that height clips them too (`src/bases/GanttContainer.css`,
`src/bases/viewOptions.ts`); raised by the cross-model peer on this entry.
The reviews of this entry raised more inputs for that unit. The control stack
is anchored to the bottom and grows upward, so on short charts it also runs
past the top of the chart region and sits under the full-screen and legend
toggles; the check should cover every chart height from the 112 px floor up to
where the stack clears the legend toggle (about 246 px, 292 px with
collapse-all). If banners count toward the cap, the
smallest height with two banners leaves no room for a two-tier scale, so the
check should pair the smallest height with stacked banners and confirm the
last row can still be scrolled into view.
Cover it with an e2e check written and reviewed with the ATDD skills.

### P2 — On a chart of four rows or fewer, the floating buttons cover each other (2026-12-28)

The buttons at the bottom right (focus, collapse or expand all, zoom) grow upwards from the
bottom of the chart. The full-screen and legend buttons hang from its top. A short chart has
no room for both, so the upper ones lie on top and take the clicks. With a two-line time
scale and at least one task with subtasks, measured in Obsidian on main (db9121e4):

| Rows shown | Buttons that cannot be clicked at their centre |
| --- | --- |
| 1 | Focus on task, Zoom in |
| 2 | Collapse or Expand all, Zoom in |
| 3 | Focus on task, Collapse or Expand all |
| 4 | Focus on task |
| 5 or more | none |

To see it, open a Gantt on two tasks that have one subtask each and press "Collapse all".
Two rows are left, and "Expand all" is under the full-screen button. The arrows next to the
tasks still expand them.

The spec that presses "Expand all" (`test/specs/gantt-collapse-all.e2e.ts`) avoids this: its
tasks leave five rows after "Collapse all". With three rows left, its press fails with
"element click intercepted".

To fix it, give the two groups of buttons places that cannot overlap at any height
(`src/bases/GanttContainer.css`), start from a failing spec that presses "Expand all" on two
rows, and check every height that the entry above names.

### P2 — Two legend specs race when the test machine is slow (2026-12-28)

"captures the bounded real mount spine" in `test/specs/gantt-legend.e2e.ts` failed once on
GitHub (`Expected: > 12, Received: -1`, for `viewportTerminalIndex`) and passed when that part
ran again. The cause is the spec just before it, "switches live without reflow…" (AE4/AE5). It
zooms in, waits only until the new scale shows, and then scrolls. On the slow run the scroll
arrived one frame after the zoom, while the lifecycle recorder was still following the zoom.
The recorder then noted "viewport-pending" for the zoom instead of the "viewport-terminal"
that the later spec demands
(`src/bases/ganttLifecycleDiagnostics.ts`).

To fix it, let the AE4/AE5 spec wait after zooming until the recorder has noted
"viewport-terminal" for the zoom, and only then scroll.

### P2 — The full-screen button tells a screen reader its state twice (2026-12-28)

In full screen the button's name changes from "Full screen" to "Exit full screen", and it
also reports itself as pressed (`aria-pressed` in `src/bases/GanttContainer.svelte`). A
screen reader can then announce "Exit full screen, pressed", which sounds as if full screen
had just been left. The ARIA guidance for toggle buttons is to use one of the two: a name
that stays the same with a pressed state, or a name that changes without one.

To fix it, drop `aria-pressed` and keep the changing name, which the tooltip shows as well.
Start from the signs in `test/specs/helpers/fullScreenDriver.ts`, which describe the button
as it is today.

### P2 — The Gantt has no way to jump to today (2026-12-10)

The maintainer asked on 2026-12-10 for an easy way to bring today into view.
None exists: the today line is drawn (`src/bases/markerOverlay.ts`), but no
control, command or opening scroll moves the timeline to it. The crosshair in
the floating controls is "Focus on task", which asks for a task and scrolls to
that task, not to today (`src/main.ts`, `GanttContainer.svelte`). Add a "Go to
today" control beside the others, and a matching command, that brings
today's column into view, using the same vault clock that draws the today
line. Scrolling alone is not enough: when today falls outside the drawn span,
there is no column to scroll to and the today line is not drawn
(`src/bases/markerOverlay.ts`, covered by `test/unit/markerOverlay.test.ts`).
Both the control and the command must widen the displayed range to include
today first. In an embed it depends on the controls being visible, so it
lands after the embedded scroll-bar entry above. It was first parked as a
toolbar jump-to-today control in `2026-06-21-002`; this entry replaces that
parked line. The command needs a target rule when a note embeds two Gantts:
the "Focus on task" command picks the first registered chart in the active leaf
(`pickActiveFocusEntry`), so decide which embed the command scrolls and check
the other keeps its position.

### Session driver: frozen pending reassessment (2026-12-06)
The maintainer froze the session driver on 2026-12-06. It grew far past its goal: a
loop that notices high context, has the session write a ce-handoff hand-over, starts a
new visible session with it, and repeats. What is merged stays as it is: U1 (#550), and
the probe and skill routing (#553). The rest of
`docs/plans/2026-12-04-1316-feat-session-driver-loop-plan.md` is dropped. That
includes U3 (ask after compaction), whose unfinished work was discarded with its tests
unreviewed, and U5. The ATDD driver-enforcement item below stays a recorded gap. The
first rule in `AGENTS.md` binds driver sessions as written, and no route checker is
planned.

Inputs for the reassessment:
- **Permission mode.** `dontAsk` with an allowlist assumes nobody is there. The
  maintainer works through Remote Control and can answer a prompt from the phone.
  Every driver stop so far came from that allowlist: the msec tools, `cd` and
  Python.
- **Worktrees.** The driver needed them only because the main checkout held
  uncommitted U3 work. A clean checkout lets sessions branch normally.
- **Hand-over fields.** The driver needs one signal: continue, done or needs the
  maintainer. `compound` and `route` restate repository practice, and the
  calibration probe tunes a threshold that a fixed number already serves.

### P1 — The tests already on main have no ATDD review (2026-12-07)
Under `AGENTS.md` § The first rule, a test on main without a clean `atdd-review`
counts as failed, and no per-file review record exists yet: every Jest, WebdriverIO,
probe and perf test file on main is unreviewed. The maintainer ruled on 2026-12-07
that the TaskNotes 5.1.2 release reviews only the tests its own PRs add or change,
and deferred the repo-wide review to this entry. The 2026-12-06 ruling still sets
its shape: start with the three session-driver test files, then batches, and record
each file with the revision reviewed and its outcome.

### P2 — Five SonarCloud issues wait for the ATDD rework of the suites they touch (2026-12-28)
The rest of the open SonarCloud issues are fixed. These five stay open there, not
accepted, because each fix changes test files on main that have no ATDD review. A
changed test file needs a clean review of the whole file, and that needs more than
the fix. Clear each one when its suite is reworked under the entry above:
- S5976, one scenario repeated with other values: `test/unit/checkReleaseNoteLinks.test.ts`
  and `test/unit/sessionStartHook.test.ts`. Turn the repeats into `it.each` tables.
- S5906, use `toHaveLength`: `test/specs/gantt-calendar-items-external.e2e.ts`.
- S8782, a hook below its first test: `test/specs/gantt-date-handling.e2e.ts`. Move the
  `after` hook that restores `Due Only.md` up beside its `before`, with its comment.
- S6564, an alias that only renames `string`: `LocalDay` in
  `src/datasource/calendarItems/types.ts`. A template-literal type was tried and
  reverted: 23 type errors in `src/`, most of which should go once
  `isRealCalendarDay` is a type guard, and 22 more in 11 test files.

### P1 — Driver sessions are still told they may leave the ATDD workflow (2026-12-06)
`AGENTS.md` § The first rule says ATDD has no "it would harm the task" exit. The
unattended driver still says otherwise:
- `scripts/session-driver.mjs` `sessionPrompt` tells each session to leave the
  skill workflow "only when it would harm the task", and the ATDD skills are part
  of that workflow.
- `scripts/session-start-context.mjs` repeats that permission in the driver
  contract.
- The driver accepts `route: plain <reason>` with `driver_next: continue`.

A session that follows its launch prompt can skip ATDD on a test change and hand
over as if nothing were wrong. The Codex peer raised this in rounds 1 to 3 of
the first-rule PR. It is out of that PR's scope, and the maintainer accepted the
deferral on 2026-12-06 so that PR could land. On 2026-12-05 the maintainer set
the order: the first-rule PR, then a session-start hook that re-states the rule,
then an ATDD review of the tests already on main, then this driver enforcement,
then the session driver's U3. The 2026-12-06 freeze above unschedules it. If the
driver is revived, plan it with ce-plan as a change to the session-driver plan
(`docs/plans/2026-12-04-1316-feat-session-driver-loop-plan.md`).
Inputs for that unit, from Codex peer round 4:
- Refuse both `continue` and `done` after a test-changing session whose route lacks
  both ATDD skills. A `done` hand-over arrives after the push or merge, so the
  driver check is a backstop: the ATDD check before each push is what prevents
  the delivery.
- Accept that session's `driver_next: needs-maintainer` stop. When the review
  skill's server call fails after a test is written, the first rule requires
  exactly that hand-over.
- A compacted session that lost its route from the summary is told to record
  `plain` (`scripts/session-start-context.mjs`). Tell a compacted session to
  record the ATDD skills it ran, or read them from the evidence rather than from
  the route line, so the check does not refuse a session that did use them.

Related, a rare trigger: the allowlists name the plugin-scoped course server
(`mcp__plugin_msec_msec-mcp`). A developer who registered it as a user-scoped
`msec-mcp` server gets other tool names, which a driver session under `dontAsk` denies.
The session then stops at `needs-maintainer`, which is safe. Installing the course's
plugin, as `AGENTS.md` § Agent skills says, fixes it.

### P2 — One test harness lives outside `test/`, so no ATDD record is asked of it (2026-12-27)
`scripts/maintainability-boundary-mutation-harness.mjs` is test code, but
`scripts/atddRecord.mjs` recognises a test by its place under `test/` or its
`.test.ts` name. Moving the harness under `test/` closes the gap; a list of
exceptions in the check would not cover the next one.

### P2 — Rare cases the ATDD record check before a push gets wrong (2026-12-27)
All are residuals under the 2026-12-05 ruling on tooling findings:
- Two test files whose names differ only in bytes that are not valid UTF-8 read as
  one path, so one record covers both. Windows cannot create such names.
- The check compares with `origin/main`, so a push from a fork to another remote is
  compared with the fork's `main`.
- It uses the `origin/main` last fetched. When that is outdated, a branch that puts a
  test back to the outdated version counts as not changing it. CI compares with the
  pull request's real base.
- A push with nothing new to send checks the checked-out commit, as the receipts check
  already does, so it is refused while an unfinished branch is checked out.
- A test whose file name holds a line break can never be recorded, so it is refused.
- When a test's path begins with another test's path followed by its record text, and
  one commit message or description records both, the check refuses the other test.
- When `main` renames a test that the branch edits, git moves the edit to the new name
  by itself, so no commit counts as the last to change it, and the push is refused until
  the test is changed again.
- When two lines of work that are not on `main` change the same test and git merges them
  by itself, only the newer change's record is read.
- Merging more than two branches at once counts as changing every test that differs from
  one of them, and git without room for temporary objects names no commit at all. Both
  refuse the push.
- A published commit that lacks a record cannot be reworded, because `main`'s rules
  refuse a force-push. The test has to be changed again in a new commit.
- No scenario pushes two branches at once that both have all their records, so a check
  that wrongly refused such a push would go unnoticed. The maintainer accepted this gap
  on 2026-12-27.
- Records are asked per test file, not per case. `test/unit/recurringSource.fixtures.test.ts`
  takes its cases from fixtures that `@tasknotes/model` exports, so a dependency update can
  add cases without changing a test file, and no record is asked for them.

### P1 — A Codex review that breaks its own severity rules can still be recorded (2026-12-27)
Left open by step 8 of the CI plan, where only P0, P1 and unrated findings hold back a
push. The maintainer accepted the two P1s on 2026-12-27 for that change only. Four review
rounds found this same kind of gap, so more severity checks in
`scripts/cross-model-peer-review.sh` are not the fix.
- **P1:** a review that leaves one finding without a severity but closes with
  `VERDICT: FINDINGS [P2]` is recorded, although an unrated finding counts as P1.
- **P1:** a review that lists a P2 but closes with `VERDICT: CLEAN` is recorded as clean.
- **P2:** a review that quotes a line starting with `[P1]` is held back even when its own
  findings are all P2. This errs on the safe side.
- **P2:** in `test/unit/crossModelPeerReview.test.ts`, the scenarios for a P0 or P1 verdict
  also list a finding with that severity, so none tests the verdict alone.
- **P2:** the start-up text (`scripts/session-start-context.mjs`, step 7) does not say that
  the maintainer can also accept a P0 or P1 from the author's own review. That text is
  almost at its 10,000-character limit, so an addition needs a cut of the same length.

### P2 — A rare change the complexity check does not see (2026-12-28)
`sourceOf` in `scripts/complexityScores.mjs` joins a function's lines with a line feed.
A Unicode line separator (U+2028) that becomes a line feed inside a template string
therefore leaves the function looking unchanged. It matters only for a function over
the limit that shares its name with another in the file, and its score is the same
before and after, so no rise is hidden.

### P3 — The complexity check refuses the repair of a file it cannot read (2026-12-28)
`scripts/check-complexity.mjs` also scores the earlier version of each changed file. When
that version cannot be parsed, a pull request that repairs or removes the file is refused
as unreadable, and no written reason lets it through. Every code file on `main` can be
read today, and lint and typecheck keep it so; a parser update could change that. Next:
treat an earlier version that cannot be read as having no score, with a scenario each for
the repair and the removal.

### P2 — The complexity check mishandles a line break in a name (2026-12-28)
`scripts/check-complexity.mjs` prints file and function names as they are, so a name with
a line break in it takes two lines in the report and in the refusal. The reason line it
asks for has the name on one line (`reasonLineOf`), so a reason written for `src/a b.ts`
also counts for a file whose name has a line break where that one has a space. No file
here has such a name, and Windows doesn't allow one. Next: write a line break as `\n`
everywhere the check prints a name, the reason line included.

### P2 — The complexity specs skip a malformed line of the report (2026-12-28)
`risesUnder` in `test/unit/complexityCheck.test.ts` reads the report's lines until one
does not look like a rise. If the check counted zero but still listed new code, as in
`src/bars.ts drawBars: 16, no earlier score`, "should not name new code as risen" would
pass. Next: fail on any line in the report that is not a rise.

### P2 — A wrong TaskNotes release in the pin is reported ten seconds late (2026-12-28)
`test/wdio/tasknotesPin.ts` tries a failed download three times, whatever the failure. A
release that does not exist (404) is therefore asked for three times before the Obsidian
tests stop with the same message as before. If the connection drops on the last try, the
message says only `fetch failed` and the 404 is lost. Only someone changing the pin meets
it. Next, if it ever annoys: try again only after a dropped connection or a 5xx answer.

### P2 — A very long PR description stops the description checks (2026-12-28)
`complexity.yml` and `atdd-record.yml` hand the whole description to Node in one
environment variable. Linux allows about 131,000 bytes there, and GitHub about 65,000
characters in a description, so one written mostly in characters of three bytes or more,
such as Chinese or emoji, fails both checks before they start. Nothing wrong gets
through. Next: write the description to a file and let both scripts read it from there.

### P2 — An unattended session's start-up text is longer than Claude Code shows (2026-12-27)
Claude Code shows a session at most 10,000 characters of what the start-up hook prints,
and only the beginning of a longer text. The interactive text fits, and a spec keeps it
that way for a project path of up to 110 characters. From about 119 characters on, the
interactive text is too long as well; the maintainer accepted that on 2026-12-27. The unattended one, for the session driver, is about 11,700 characters, and was
already too long before the ATDD reminder. The reminder comes first, so it is shown; most
of the hand-over contract is not. The driver is frozen: shorten it before it runs again.

### P1 — The cross-model peer gate refuses every change that adds an image (2026-09-20)
`scripts/cross-model-peer-review.sh:285-287` refuses with exit 14 when the reviewed
diff contains `Binary files ... differ`. The intent is right — a PNG's bytes never
reach the reviewer, and a verdict on a diff nobody read is the accident the gate
exists to catch. But it refuses the **whole** review rather than the binary part, so
no change that adds a `docs/media/` asset can earn a peer receipt, and the pre-push
hook requires that receipt. **Since the guard landed (`018cbb07`, #419, 2026-08-14)
not one image has reached `main`** — newest is `b1045795` (#412, 2026-08-11) — which
is why nobody hit it until now.

This blocks the documentation campaign (`docs/plans/2026-09-20-002`): U1 through U6
each ship screenshots, and U1's two captures were dropped from its PR for exactly
this reason. Measured, not inferred:

```bash
git log --oneline --diff-filter=A --since=2026-08-14 origin/main -- docs/media/   # empty
bash scripts/cross-model-peer-review.sh origin/main /tmp/x.md --record            # exit 14
```

**Recommendation:** exclude binary paths from the text handed to the reviewer while
still listing them as changed, so the reviewer knows an asset moved without being
asked to review bytes it cannot see. The plan already assigns image review to a
separate visual pass ("Screenshot review is visual, by a human or an agent opening
the file"), so the gate is not the right place for it. Needs its own unit carrying
the ranked-file contract: the wrapper is **ranked-defect entry 7**
(`docs/reports/2026-08-15-001-maintainability-rediagnosis.md`), and
`docs/solutions/workflow-issues/bound-work-on-the-review-tool-itself.md` bounds
work on the gate — this is a finding about the accident the tool exists to catch,
so it is in the "worth fixing" class, but not inside a docs unit.

### P2 — A task's broken Calendar Property suspends its scheduling silently (2026-09-21)

`resolveTaskCalendar` computes `flags` and `schedulingSuspended` for every task association
(`src/controller/calendar/resolveCalendars.ts:173,204`), and **nothing in `src/` consumes them**.
`resolveAssociatedCalendarFacts` (`src/bases/calendarShading.ts:328-346`) returns only
`calendarBySource` and `associatedCalendars`, dropping both; `computeTaskBlocking`
(`derivation.ts:321`) simply `continue`s over a suspended association. The unresolved-calendar
banner counts only explicit display-selection entries (`flaggedCount = display?.flagged.length ?? 0`,
`calendarShading.ts:228`). So a task whose Calendar Property points at a deleted or non-calendar
note schedules as though it had no calendar, with nothing said anywhere. Surfaced by the
cross-model peer during `docs/plans/2026-09-20-002` U1 and **documented rather than fixed** — that
campaign's scope boundary is "a unit that finds a defect files it and documents the shipped
behaviour as it is; documentation never becomes the fix". The gap is disclosed under R9 in
`website/docs/settings/fields.md` and `docs/releases/0.1.0-beta.11.md`.

### P2 — Blank mappings do not resolve when TaskNotes field discovery degrades (2026-09-21)

**Open: the product half only — the plugin degrades silently.** The documentation is done
(PR #491): `fields.md` and `troubleshooting.md` say a blank Status/Priority Property resolves only
for a field TaskNotes reports, and to map the property explicitly otherwise. When
`TaskNotesSource.getFieldConfig()` returns `null` — `api.model.config()` absent, empty, or throwing —
`applyFieldMappingDefaults` leaves the mappings blank, so status/priority colours and icons lose
their values and nothing tells the user why. The fix is to surface the degraded discovery to the
user: a product change, outside the documentation campaign's scope. Narrow (degraded-API only)
and non-blocking under the repo's P2 rule.

### P2 — A working-days stretch that gives up is flagged, and nothing shows the flag (2026-09-22)

`applyWorkingTimeStretch` (`src/controller/calendar/stretch.ts`) falls back to the plain
calendar-day span when its scan ceiling is hit (a calendar that blocks every day within
reach) and returns `flagged: true`. Its module comment promises "the task is flagged —
fail-visible, never a hang". The flag travels as `stretchFlagged` through
`GanttController.ts`, `ganttSync.ts` and `dragCommitPlan.ts`, and **no CSS rule, Svelte
markup or legend entry reads it** (`grep -rn stretchFlagged src/` finds only carriers). The
never-a-hang half holds, but the fail-visible half does not: such a bar shows calendar days
under *Working days* with no cue, and `ghostRunsFor` (`derivation.ts`) also drops its *Split
segments* ghosts because the span is flagged, so the bar looks like an ordinary unsplit one. Surfaced while writing U2 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`, which documents the
fallback without claiming a cue ("documentation never becomes the fix").

### P2 — The Default calendar row describes weekend shading as per task (2026-09-22)

`CalendarPickerModal.ts` labels the **Default calendar** row "Weekend shading for tasks with no
calendar". The row is the same switch as **Highlight weekends** (`calendarSelection.ts`), and
the locale-weekend class is stamped on every locale-weekend day/hour cell regardless of any task's
calendar (`calendarCellClass` in `src/controller/availability.ts`). A calendar that works Sundays
therefore still shows Sunday shaded while the row is on, whatever tasks are linked to it. The
description should say what the row does (chart-wide locale-weekend shading). Found during
the same U2; the page documents the behaviour as shipped.

### P2 — Highlight weekends off also clears a calendar's days off that fall on a weekend (2026-09-22)

`calendarShading.ts` paints calendar shading with `!important` so that it "must survive" the
weekends-off toggle, and `calendarShading.test.ts` names that guarantee ("paints with !important so
calendar shading survives the weekends-off toggle") while asserting only the `!important` substring.
It does not hold. The weekends-off reset in `GanttContainer.css`
(`.og-bases-gantt.og-weekends-off :global(.wx-weekend)`, `background:transparent !important`) is
Svelte-scoped to four classes, and the calendar rule (`<scope> .wx-gantt-holidays .og-d-<date>`) has
three, so on a cell carrying both `wx-weekend` and a calendar date class the reset wins. Measured on
2026-09-22 in real Obsidian with the `test/vaults/gantt-calendar` fixture (`Calendar.base`, root
class `og-weekends-off` added): Saturday 2026-04-11, blocked by the calendar's Mon–Fri pattern, went
from the holiday background to `rgba(0, 0, 0, 0)`; the Friday 2026-04-10 holiday stayed shaded. So
a calendar whose days off include the locale weekend loses that shading when a user turns weekend
highlighting off. Conflict stripes (`CALENDAR_CONFLICT_BACKGROUND`, same selector shape) clear the
same way: measured 2026-09-23 on `CalendarPicker.base`, Sunday 2026-04-12 went from the stripe
gradient to `none` while Friday 2026-04-17 kept it (the calendar-sets page documents this). Fix
direction: raise the calendar rule above the reset's specificity and replace
the substring test with one asserting the computed background of a weekend calendar cell with
weekends off. Surfaced by the correctness reviewer during U2 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page documents the
shipped behaviour.

### P2 — The pattern builder shows Monday to Friday on a calendar that has no pattern (2026-09-23)

`WorkingPatternEditor.svelte` opens an empty `pattern` in the visual builder with
`defaultPattern()` (Weekly, Mon–Fri) selected, but writes nothing back until a control is
used: `parsePattern('')` returns null, the empty value keeps `raw` false, and the bound
value stays `''`. So a hand-written calendar with no `pattern` and no availability blocks (a
holidays-only calendar, which `workingDays.ts` treats as working every day) opens showing five
weekdays selected while the Week tab beside it shows all seven working, and saving an unrelated
field keeps the note pattern-less. **Edit as text** then writes that unseen default into the
field (`editAsText` calls `formatPattern(model)`), so merely opening the text view changes the
calendar. The builder displays a rule the note does not have. Fix direction: represent "no
pattern" in the builder (an explicit empty state, or commit the default on mount only after the
user confirms), and pin it with a component test that opens an empty value and asserts the
rendered weekday state matches the saved one. Surfaced while writing U3 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page documents the
shipped behaviour.

### P1 — Saving a calendar key or list not written in the plain layout corrupts the frontmatter (2026-09-23)

`keySpan` in `frontmatterEdit.ts` ends a key's block at the first line that is not indented,
blank or a comment, and `isIndentedContent` requires leading whitespace. YAML also allows a block
sequence at the key's own indentation (`non_working:` then `- date: …` at column 0, a common
hand-written and PyYAML style that `parseCalendarFrontmatter` reads fine), so for such a list the
span stops at the key line. The editor then writes the new indented list and leaves the old
column-0 items behind. Reproduced 2026-09-23 by calling `editFrontmatterKeys` directly: a changed
`non_working` produced the new block followed by the stale `- date: 2026-04-03` items, which is
invalid YAML. The same happens to a flow list written across several lines whose closing `]`
sits at column 0: the span stops before the `]`, which is left behind. Applies to every list the
editor writes (`non_working`, `events`, `working_hours`, a set's `calendars`). The key lookup
has the same text-layout blind spot: `keySpan` matches only `^key:`, so a quoted
(`"description": …`) or spaced (`description : …`) key is not found, a change appends a second
copy (YAML then rejects the duplicate key), and emptying it removes nothing while the form reads
clean. Fix direction: locate key spans from the YAML parser's key positions instead of line
shapes, so a block ends at the next top-level key (or the fence), pinned by `frontmatterEdit`
unit tests for a zero-indented list, a multi-line flow list, and quoted and spaced keys.
Surfaced by the adversarial reviewer during U3 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page discloses it.

### P3 — The editor lets Anchor date be emptied when a recurring event or unpinned rule needs it (2026-09-23)

`fieldErrors` (`calendarEditorState.ts`) requires `pattern_start` only when the working pattern
matches `INTERVAL|COUNT|UNTIL`. Recurring events are evaluated against the same anchor
(`calendarDayFacts.ts` `eventDays`, `calendarShading.ts`), and `patternWindow.ts` also rejects
an anchorless rule that pins no days of its own (such as `FREQ=WEEKLY` with no `BYDAY`, typed as
text). Emptying Anchor date in either case saves without a flag, and the event's days or the
pattern then silently stop applying. Availability blocks are the opposite case: their patterns
are evaluated with no anchor at all (`workingDayRules` passes `anchor: undefined`, and the Week
tab validates each block with `validatePattern(block.pattern, undefined)`), so a block that needs
an anchor cannot be fixed by setting Anchor date, and the Week tab's error asks for an anchor the
note already has. Fix direction: derive the anchor requirement from the same
evaluator the chart uses (every rule the calendar evaluates against `pattern_start`), with a
state test per case. Surfaced by the adversarial reviewer during U3 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page states only
what the form checks.

### P2 — Editing one calendar entry drops extra fields from every entry in its list (2026-09-23)

`readDatedList` (`calendarEditorState.ts`) treats any single-date record without `start`,
`pattern` or `rrule` as editable, and `datedForWrite` rebuilds each such record from `date`,
`name` and `marker` only. So when a `non_working` or `events` list changes, every simple entry in
it loses any other field (a hand-added `region:`, `source:` and so on), including entries the user
never touched. Reproduced by the adversarial reviewer with the real modules. Fix direction: carry
unrecognised fields through `DatedEntry` (or treat an entry with unknown keys as a raw
pass-through), pinned by a state test that edits one entry and asserts a sibling's extra key
survives. Surfaced during U3 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page discloses it.

### P2 — The calendar editor loses or splits unsaved edits outside the close guard (2026-09-23)

The unsaved-changes guard (`registerCalendarEditor.ts`) patches only `WorkspaceLeaf.detach`, so
it fires when a tab closes and nowhere else. Three paths escape it:

- **Replacing the view drops the edits silently.** `openAsMarkdown()` (`CalendarEditorView.ts`),
  the marker-removed heal, `revertOpenEditors` on plugin unload, and opening another note in the
  same leaf all go through `setViewState`, which unmounts the form with no prompt.
- **A rename collision splits the save.** `save()` in `CalendarEditorForm.svelte` awaits
  `onSave` (frontmatter written) before `onRename`, which throws on a name collision, so the
  frontmatter lands while the rename is refused and the form stays dirty against a baseline
  that no longer matches disk.
- **Saving over an external change leaves the form stale.** The save writes only changed keys
  onto the fresh file and sets `lastContent` to the result, so the metadata listener sees no
  external change and the form keeps showing its pre-change values for the other keys until the
  note is reopened.

Fix direction: route every view replacement through the same confirm path, check a rename
collision before writing frontmatter, and re-seed the form from disk after a save that followed
an external change. Surfaced by review during U3 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page documents the
shipped behaviour.

### P3 — A calendar set's Week tab ignores its members' availability-block hours (2026-09-23)

`unionWorkingHours` (`weekPreviewLayout.ts`) collects only each member's `working_hours` on the
days that member does not block, while a single calendar's Week tab adds each availability
block's `hours` on the block's days (`availabilityHours`). So a set containing a calendar with a
Monday-to-Friday `working_hours` and a Saturday block of `10:00-14:00` shows the weekday hours on
Saturday instead of the block's. It also adds the `working_hours` of a member with no working
rule at all. Fix direction: build the union's per-day hours from each member's own per-day hours
(pattern days get `working_hours`, block days get the block's `hours`), and pin it with a layout
unit test for a member with a block. Surfaced by review during U3 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`; the page documents the
shipped behaviour.

### P2 — The first picker change seeds set members as separate calendar rows, so set and member toggles stop working (2026-09-23)

While no selection is stored, `ensureExplicit` (`calendarPickerModel.ts`) materializes the
auto-displayed calendar paths (the members of every set the tasks link to) as plain calendar
entries (`materializeSelection` in `calendarSelection.ts`). The set itself gets no entry. So on the
first change, unticking member A of set S appends `{link: S, enabled: true, members: {A: false}}`
while the seeded `{link: A, enabled: true}` keeps A shaded (`effectiveDisplayPaths` unions both;
measured with a throwaway jest probe on 2026-09-23). After a first change on any other calendar or
set row, the set's row reads unticked (it has no entry) although its members still shade through
their own rows. Measured in real Obsidian during U6 (2026-09-23): with two sets linked and nothing
stored, both set rows and their three member calendars read ticked; one click on the first set's row leaves **both** set rows unticked
while all three member calendars stay ticked and shaded.

Two related member-toggle quirks, found by the same review:

- Ticking a member of a set whose entry is `enabled: false` writes only `members[link] = true`, so
  the row re-renders unticked and the set still shades none of its members (`buildPickerRows` and
  `effectiveDisplayPaths` check `enabled` first).
- Ticking one member of a set with no entry appends `{link: S, enabled: true, members: {B: true}}`,
  which shades every member, because `effectiveDisplayPaths` excludes only an explicit `false`.

Fix direction: seed the links the tasks actually use (a set link stays a set entry), make a member
tick enable its set entry with the other members explicitly off, and pin both with unit tests that
start from `readDisplaySelection(undefined, true)` and from a disabled set entry.
`CalendarPickerModal.test.ts` only covers member toggles from an explicit, enabled set entry.
Surfaced by review during U4 of `docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`;
the calendar-sets page documents the shipped rule (a calendar shades while any ticked row includes
it).

### P3 — Select calendars… has no styles: no colour swatch, and names run into descriptions (2026-09-23)

`CalendarPickerModal.ts` renders each row's colour as an empty `<span class="og-cal-picker-swatch">`
with only an inline `background-color`, and places the description in a `<small>` straight after
the name. No stylesheet in the repo defines any `og-cal-picker-*` class, so the swatch has no size
and never shows, and each row reads as one run of text (`Sun ThuFixture calendar — …`), as the
`docs/media/calendar-sets-picker.png` capture shows. `website/docs/features/calendars.md` still
says a calendar's colour "appears beside the calendar in Select calendars…"; correct that sentence
when the swatch is fixed or, if it is not, in the next unit that touches that page. Fix direction:
add the picker rules to the plugin stylesheet (a sized, rounded swatch; the description on its own
line or visibly separated) and pin the swatch's rendered size in `gantt-calendar-picker.e2e.ts`.
Surfaced during U4 of `docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`;
the calendar-sets page documents the shipped behaviour.

### P1 — What's New loads release-note images from GitHub, against the no-network disclosure (2026-12-08)

The README's Transparency section says the plugin "makes no network
requests". The in-app What's New view (`src/release/ReleaseNotesView.ts`)
renders each bundled note with `MarkdownRenderer.render`, and notes that
embed a screenshot carry it as a `raw.githubusercontent.com` image, so
opening the view can fetch those images. By default the view also opens on
its own after an upgrade (`showReleaseNotesOnUpdate`, on unless the user
turns it off). This has shipped since 0.1.0-beta.3. The 0.1.0-beta.12
bundle (`src/releaseNotes.ts`, every note from beta.1 to beta.12) carries
fourteen such images, one of them in the beta.12 note itself. Fix one way
or the other: render release-note images as links (or strip them) in the
view, or state the image fetch in the disclosure, in both the README and
`SECURITY.md`, which repeats the claim.
Raised by the cross-model peer on the 0.1.0-beta.12 version commit; it
predates that commit, so it is recorded here as a separate concern.

### P2 — The overrun-label e2e check fails on a sub-pixel tie on this machine (2026-12-09)

"should keep the bar's label from reaching over an overrun square" in
`test/specs/gantt-calendar-items-recurring.e2e.ts` fails every local run on
the maintainer's Windows machine, on TaskNotes 5.1.2 and 5.2.0 alike, while
CI's e2e job passed it on 5.1.2. The label is drawn correctly: its `max-width` ends it
exactly at the first square's left edge. Measured on 2026-12-09, the label's
right edge was 868.5714731 px and the square's left edge 868.5714722 px, so the
spec's strict `square.left < labelRect.right` reads a 0.000001 px float tie as
"covers-a-square". The bar is 19,470 px wide, so the percentage-based limit
lands on a fractional pixel that depends on the window width. Fix the
comparison to ignore sub-pixel ties (the label covers a square only when it
reaches past the square's left edge by a visible amount), written and reviewed
with the ATDD skills. Found while verifying the Gantt against TaskNotes 5.2.0.

### P3 — Nothing ties the docs' verified TaskNotes version to the e2e pin (2026-12-09)

`website/docs/features/calendar-items.md` names the verified TaskNotes release
by hand under `#verified-tasknotes-version`, while `test/wdio/tasknotes-pin.json`
names the release the suite runs. Each bump edits both, and nothing fails if
they drift. A jest case beside `test/unit/tasknotesPin.test.ts` that reads the
pin and requires the docs section to name the same release would derive the
docs from the pin; write and review it with the ATDD skills. The docs now name
the release once, so one literal is left to guard. Raised by the layer-one
review of the TaskNotes 5.2.0 pin.

### P2 — The release-note link gate checks repository links by URL shape, not existence (2026-09-25)

`scripts/check-release-note-links.mjs` accepts a github.com issue, pull-request or commit link
(`classifyRepoLink`) when its path matches `REPO_ITEM_PATH_RE`, and the `#N` issue refs that
`extractLinkDestinations` (`scripts/releaseFiles.mjs`) reads pass the same shape test. Nothing
asks GitHub whether the item exists, so a mistyped number or SHA ships as a dead link. Raised by
the cross-model peer and again by hosted Codex on #500 (U7 of
`docs/plans/2026-09-20-002-docs-calendar-feature-documentation-plan.md`), and **accepted by the
maintainer on 2026-09-25** (the gate makes no network request). Mitigation, so far for
0.1.0-beta.11 only, set by the same ruling rather than by the plan's U8 text: after it is
published, every github.com destination the extractor returns is to be requested, following redirects (GitHub sends `/issues/N` for a pull request on to
`/pull/N`), and must end in a 200. That catches a number or SHA that names nothing, not one that
names the wrong existing item. `docs/releases/RELEASING.md` has no such step yet, so a later
release gets no check unless one is added: add it (or script it) before the next release, and
promote this entry if a dead repository link ever reaches a published note.

### P2 — The production audit check trusts npm's exit status and report shape (2026-11-26)

`scripts/check-production-audit.mjs` (PR #517) judges whatever `npm audit --json` returns. Two hardening claims from that PR's review were **accepted by the maintainer on 2026-11-26** and are recorded in #517's "Unapplied review findings":

- An npm exit status other than 0 or 1 whose output still parses is judged rather than refused. Fix: refuse any child status other than 0 and 1.
- A well-formed but incomplete version-2 report that holds only the excepted advisory would pass. Fix: validate the report's metadata and the shape of each vulnerability record.

Both guard against npm behaviour npm does not show today, and the step the check replaced trusted npm's output just as fully. The review graded them P1; they are parked as P2 on the maintainer's acceptance. Raised by the cross-model adversarial read in ce-code-review, run `20261126-185716-1a8f3aaa`.

### P3 — A recurring e2e test reads the plain piece once, before the row has settled (2026-11-26)

In `test/specs/gantt-calendar-items-recurring.e2e.ts`, the test "renders the recorded pieces on the union envelope by default, and nothing for opted-out families" waits for the row's piece states, then queries `.og-instance.og-instance-plain` once to read its paint (the `plainPaint` check, around lines 488–505). A late refresh that repaints the pieces between the wait and that read leaves the query empty, and `expect(plainPaint).not.toBeNull()` fails. It failed once on PR #517's CI and passed on rerun. Fix: wait the paint read into agreement, as the footprint check later in the same test already does ("A late refresh can repaint the pieces between reads").

### P1 — Schedule validation (errors & warnings), with swapped dates as the first slice (2026-08-10)
Per-task validation with two severities, surfaced as a badge **left of the gantt bar**
(hover for a description naming what's wrong). Example warnings: subtask ends beyond
its parent, subtask starts before its parent, finish-later-than-start against an FS
dependency. **Swapped dates (start after due) are the first ERROR** and the walking
skeleton for the whole seam: the one rule computable from a single task in isolation,
yet forcing every layer end-to-end — rule → severity → badge → description → the
"don't render the bar" consequence. Maintainer decision: inverted dates are *not
supported*; the bar is suppressed and the row shows the badge ("not rendering this
until you fix it"). This supersedes the U4 diagonal half-fill, whose branch was
deleted unpushed after a vault screenshot showed it neither matched the intended
design (one-cell diagonal, not whole-bar) nor kept the bar's extent legible.

Settled design constraints (session 2026-08-10):
- Badge renders **declaratively in `taskTemplate`** (`BarContent`), `position:absolute;
  right:100%` + a clearance offset — verified live: `.wx-bar` computes
  `overflow:visible`, and a template child rides SVAR's own positioning through
  drag/zoom/re-render (an imperatively injected element demonstrably does not).
- Clearance offset is a **named constant derived from SVAR's link-handle/elbow
  offsets**, clearing the arrowhead + hover handle; the thin horizontal approach
  segment of an incoming arrow will still pass behind the badge at any offset —
  accepted, badge is opaque/rounded and sits above it. Probe-screenshot the worst
  cases before shipping: incoming FS arrow, and a short predecessor gap (~30px).
- **Unconditional** — not gated by "Show date-status indicators" (that toggle governs
  the zigzag cosmetics; unrepresentable data is not a cosmetic).
- Badge **replaces** the decorative status/priority chip on that row; explanation via
  the badge's own `title` until the tooltip system is fixed; click-to-open stays (it
  is the repair path); the suppressed-bar row is non-draggable on the timeline.
- Icon: lucide `calendar-x` (red) covers the swapped case without a composite overlay.
- A grid-side twin (for gantt-collapsed workspaces) reads the **same per-task
  validation payload** later — one rule registry, two surfaces; fits the
  semantic-descriptor-registry direction in the 2026-08-10 architecture audit.
- U6's remaining swapped-related deletions (the orange fill constant, `datestatus-flagged`
  type and its ~2× task-type registry bloat) ride this slice — deleting the treatment
  before its replacement exists would break product coherence. The red-border half
  shipped early by maintainer direction; until this slice lands, a swapped bar under
  Split rendering shows no visible cue (transparent host, no border — accepted interim
  gap; an orange outline was considered and declined because an undocumented cue
  variant recreates the legend-incoherence defect class).

Prerequisites — status at parking time: tooltip root-cause SHIPPED (#404: the
library suppressed all tooltips on touch-point-reporting hardware; fixed and
covered by probe + unit + e2e), `test/probe` screenshot gate SHIPPED (#405: runs
in CI). Still open: bar-hoverability re-measurement scoped to the active leaf,
and live-vault hover confirmation is human-or-WDIO only (injected events do not
drive hover UI there).
- Source: plan `docs/plans/2026-08-09-001-feat-missing-date-zigzag-semantics-plan.md`
  (U4 superseded); audit `docs/reports/2026-08-10-svar-conformance-and-maintainability-audit.md`.

### P2 — Existence-only e2e assertions are the next tier down (2026-07-29)
The assertion gate makes a case with NO assertion impossible; it says nothing about
weak ones. Eleven `toBeGreaterThan(0)`-shaped checks remain across the calendar and
field-mapping specs — they assert that something rendered, not that the right thing
did. Two conflict cases in `gantt-calendar-editor.e2e.ts` were tightened this way
(count -> the weekday rows the conflicts actually fall on, which fails for a misparse
a count waves through); the same treatment applies to the rest. Out of scope for the
gate unit deliberately: that unit's job was cases asserting nothing at all.
- Source: layer-2 review of the assertion-gate branch; a `grep` for the pattern after
  fixing the first instance is what surfaced them.

### P1 — Behavior defects preserved during the maintainability campaign (2026-07-30)
These six nonurgent behaviors were characterized and deliberately left unchanged.
They are not decomposition work. Once the maintainability closeout lands, promote
any fix as its own test-first unit. If new evidence makes one urgent before then,
stop the project and consult the maintainer before changing production behavior.

- The cell-edit path uses reject-at-timeout (`withTimeout`), releasing its gate
  while the underlying write continues. A late write can therefore overtake a
  subsequent edit.
- Two render instances of one source have separate cell-edit gates but share
  property and render records. Their writes can overlap; if a later write succeeds
  before an earlier one rejects, the earlier rollback restores its original
  baseline and temporarily clobbers the later value in the grid.
- A mixed incremental refresh clears the current grid selection, while identical
  and width-only refreshes preserve it.
- Moving an existing task beneath a parent added by the same incremental refresh
  sends the move before the parent exists. SVAR rejects that command asynchronously
  while local bookkeeping can advance, leaving the displayed hierarchy stale.
- If an ephemeral column sort is active and the Base sort descriptor changes
  without changing its row-order fingerprint, the incremental path clears the sort
  arrow but skips replaying Base order. The chart can retain the old ephemeral
  visual order.
- If a column/editor signature and the Base sort descriptor change in the same
  refresh while an ephemeral sort is active, the earlier column-reseed path
  rebaselines the Base descriptor and reasserts the old ephemeral sort.
- Sources: PR #349 review record; plan
  `docs/plans/2026-07-27-001-refactor-drag-derivation-authority-plan.md`; real-SVAR
  characterization during #354.

### P1 — A stale mount can register its paths onto a live mount's calendar watch (2026-09-03)
Found while reviewing `docs/plans/2026-09-03-001-refactor-register-render-data-characterization-plan.md`;
not fixed there, because that plan changes no production behaviour. The render-data assembly reads the calendar watch after
its controller fan-out. If one mount is awaiting those reads while a second mount replaces the
watch and completes, the first mount resumes and registers its now-stale known paths and
associations onto the second mount's watch — the association map is cleared and refilled with
stale data, and the association snapshot is overwritten — before the mount-token check discards
the stale pass. A mount-token comparison is **not** sufficient, and an earlier draft of this entry said it was.
Two refreshes of the *same* mount race the same way and carry the same valid token: the
coalescer runs its callback without awaiting it (`src/bases/coalesce.ts`), the controller's change
notification launches `refreshData()` fire-and-forget behind only a token check, and `refreshData`
has no latest-wins guard before `store.set`. If build A stalls in the fan-out while build B
completes, A resumes and overwrites B's associations *and* B's store data. The fix is a per-build
generation guard checked immediately before the watch mutations and before `store.set`, of which
the mount-token check is only the coarser outer half; it is a behaviour change and belongs in its
own test-first unit. The superseding plan
extracts the projection as a pure function and therefore plans no test that observes the watch at
all, so nothing in it pins or blocks this fix — and nothing in it would catch a regression here
either. Whoever takes this writes the first test that can see the registration timing.

### P2 — The calendar alias reconcile couples to its consumers through config, not a value (2026-09-03)
Found while reviewing `docs/plans/2026-09-03-001-refactor-register-render-data-characterization-plan.md`.
`reconcileCalendarSelectionAlias()` runs at
the head of the render pass and may write `tngantt_displayCalendars`, which `buildCalendarShading`
and the highlight field then read back out of config. The ordering is therefore temporal and
implicit, and nothing observes it: `reconcileLegacyFlip` writes only when a stored selection is
paired with a defined `tngantt_highlightWeekends`, and no tracked fixture sets both — one stores a
selection with no legacy key, another sets the legacy key with no stored selection. An edit that
dropped the call, or moved it after the shading call, would therefore keep every gate green while
the stored calendar selection and the legacy highlight toggle silently diverged. The fix is to make the
dependency explicit — have the reconcile return the reconciled selection and have its consumers
take it as an argument — so the compiler enforces the order that comment and convention enforce
today. That is a production behaviour change and belongs in its own test-first unit; plan
`2026-09-03-001` therefore leaves the call untouched and treats its position as a review
obligation on the U1 diff.

### P2 — The capabilities brand is minted from an object literal, so a new required field would slip through (2026-09-04)
Found by the cross-model peer while reviewing the nominal-branding learning, and verified by
compiling. `GanttController.capabilities` mints its brand as
`(this.activeSource?.capabilities ?? { write: false }) as SourceCapabilities`. A cast to a branded type is checked only for
comparability in either direction, so it **drops the missing-field check**: if
`DataSourceCapabilities` ever gains a required field, that fallback literal still compiles and the
no-source path yields the new field as `undefined` rather than failing the build. The repair is
the one already applied at the other three mint sites in PR #480 — assign to a
`DataSourceCapabilities` local, then brand the local — and it is two lines. It is parked rather
than folded into the docs PR that found it because `src/controller/GanttController.ts` is
ranked-defect entry 4, and touching it carries the ranking citation and argument that a
documentation change should not be smuggling in. Whoever takes it should sweep the other brand
readers for the same shape at the same time.

### P2 — `buildCalendarShading` is a value builder that also registers watches (2026-09-04)
Parked at U1 of `docs/plans/2026-09-03-001-refactor-register-render-data-characterization-plan.md`,
which its Files list requires. `ObsidianGanttBasesView.buildCalendarShading()` computes the shading
values the render contract publishes **and**, in the same call, registers the marked calendar notes
and the per-task associations with the calendar watch and refreshes
`this.lastAssociationTaskPaths` for the picker. Two concerns, one entry point: the values are pure
and now testable through the projection's signature, while the registrations are side effects no
tier observes at all — deleting one keeps `GanttData` byte-identical and every gate green, while a
renamed or deleted calendar note stops refreshing the chart. U1 neither moves nor edits those lines
(the host calls the builder exactly where it did before), so this plan adds no risk to them and
closes none of it either. The fix is to split the registrations out of the builder so each is
testable at the unit tier; it is a structural change with its own test-first unit, and it is the
prerequisite for the P1 stale-mount registration race above rather than a duplicate of it.

### P2 — Nothing proves the render pass still consults the dependency-arrow option (2026-09-03)
Found while reviewing `docs/plans/2026-09-03-001-refactor-register-render-data-characterization-plan.md`.
The view reads
`tngantt_dependencyArrowMode` once per pass and hands the result to the links read and to the
render contract. Every tier tests around that read and none tests it: the reader's own coercion
is unit-testable, the projection asserts the field it was given, and no tracked fixture sets the
option to `all`. So an edit that substitutes a literal for the read, or reads the wrong key,
leaves the user's `all` setting silently ineffective with every gate green. Branding the mode
type was measured and rejected as the remedy: `LinkRewriteMode` is shared by the controller's
link API, the expansion rewriter, the sync layer and `GanttViewData`, so guarding one host call
site would ripple through four modules. The proportionate fix is a fixture with the option set to
`all` over recurring instances with dependencies, asserting the expanded edges reach the
contract. Plan `2026-09-03-001` U4 therefore leaves the coercion inlined rather than lifting it
to `viewOptions.ts` beside its siblings: the lift is a wiring change and this plan does not change
what it cannot verify. Whoever writes that fixture takes the lift with it — arrow-mode work, for
whoever next touches that path.

### P2 — Executor residuals from the #349 review chain (documented, deliberate)
Accepted trade-offs and tail risks the seven local review cycles documented rather than fixed;
revisit if any bites in practice:
- A dequeue landing inside the 500ms Bases refresh debounce can read a pre-write row; fully
  closing it needs the executor to overlay its own persisted patches.
- A permanently hung persist parks its source's queue (deduplicated notice shown); recovery is
  view remount. The fence deadline equals the slow-write notice threshold, so a 10–15s write
  gets its cascade deferred to the next drag.
- Remount epoch-0 window: the marked-notes memo survives on the controller while the calendar
  watch is torn down and recreated at epoch 0; an edit in the unwired gap could serve stale
  marked notes for one transient build.
- Settlement-observer failures are swallowed silently (why-comment present); route to the gated
  debugLog if diagnostics are ever needed.
- Source: PR #349 review threads + local review artifacts, 2026-07-28.

### P1 — e2e: exercise pointer drags with stock WebdriverIO actions
The single most-repeated residual. Multiple deferred e2e tests need reliable
pointer-drag coverage in real Obsidian (drag-to-persist, drag-to-resize,
drag-to-link). Use WebdriverIO's supported browser/action APIs and existing e2e
fixtures; do not build a custom drag simulator, runner, or harness. If the stock
API cannot express a case reliably, prefer an upstream-supported route or
reassess the test boundary before adding project-specific tooling.
- Deferred e2es waiting on it: drag→cascade-modal→persist, grid-column resize persistence,
  FS link drag-create, non-FS link drag-create.
- Sources: `docs/plans/2026-06-17-005-feat-parent-date-cascade-confirmation-plan.md`,
  `docs/plans/2026-06-18-001-feat-gantt-grid-bases-columns-plan.md`,
  `docs/plans/2026-06-19-001-feat-gantt-fs-link-authoring-plan.md`,
  `docs/plans/2026-06-20-001-feat-gantt-non-fs-dependency-authoring-plan.md`

### ~~P2 — Open render/index residuals (#161 tail)~~ — RETIRED 2026-07-14, both closed

Kept as a record of what these entries got wrong, because the same wrong story was
propagated into the learnings docs before anyone checked the PR that closed it.

- **(a) U6 toolbar-search re-poke** — claimed that clearing a Bases toolbar search
  disarms both loop-breakers and triggers "an unguarded bulk `getValue()` re-poke".
  **This is not what the bug was.** PR #172 fixed it and states plainly that *Bases is
  untouched — it delivers a constant matched set; the cost was our diff-sync*: each
  resultset swing re-applied the whole companion-expanded set per-instance (~114k DOM
  mutations, ~25s). Bulk-reseed bounded it to 781 mutations. Issue #161 is closed, and
  the maintainer validated it in the real vault. Not reproducible on the released build.
- **(b) Direct-frontmatter read** — mostly moot. `BasesDataAdapter.extractValue` has
  fast-pathed every `note.*` / `file.*` property straight from frontmatter since
  January 2026, so a `note.*`-mapped Base never routes a bulk read through
  `entry.getValue()`. Only an *unprefixed* or `formula.*` column id still does — a perf
  characteristic, not a bug: the real vault runs exactly that shape with no storm.

### Reliability incident record — windows since the 2026-08-26 fold (fold per R3 at next plan close)
New instances land here per the incident-record method of
`docs/reports/2026-08-19-001-reliability-rediagnosis.md` (window-specific denominators,
never pooled across windows; symptoms named per spec, cited by run id). Count executions
from the artifacts of the gate's parts, not by summing `run_attempt` as that report did: see
`CONCEPTS.md` § Honest denominator.
That report's table is immutable; ruling R3 (PR #455) folds this entry into the next
reliability report at plan close. The 2026-08-25 window (PRs #454–#456, 7 executions,
2 failed) folded into
`docs/reports/2026-08-26-001-reliability-column-sort-diagnosis.md` at the column-sort
diagnosis plan's close, with its ranked-list observations preserved there.

_No instances recorded in the current window yet._

### Column-sort on-recurrence procedure (standing; rank 3 open, probe armed)
On any red `gantt-column-sort.e2e.ts` CI run: (1) download the `og-lifecycle` envelope
from that run's `e2e-artifacts-part-<N>` upload, for the part that ran the spec, BEFORE any rerun; (2) one same-commit
`gh run rerun --failed` as the pre-registered control supply — verify the rerun checked
out the identical merge SHA, else it does not qualify; (3) match the control digest
mechanically and certify the operator facts from the ring slice; (4) classify per the
binding rules in `docs/reports/2026-08-26-001-reliability-column-sort-diagnosis.md` and
fold the verdict per ruling R3. `probe-failure` outcomes trend in their own bucket and
prompt a probe-health fix, never a cause verdict. Contingency if no organic trace by 40
instrumented ordinary-CI executions or six weeks from the seam-observation merge: one
`e2e-repeat.yml` dispatch (`executions=24`) at a pinned instrumented SHA is
pre-authorized (window-cutoff convention).

---

## Medium priority

### P2 — The editing page still says hiding recurring tasks makes a recurring row draggable (2026-12-09)
`website/docs/features/editing.md` says to hide **Show recurring tasks** so the row is a
plain scheduled→due bar, then drag it. Since the full-length bars (#561) that is not
always true: with the setting off, a completed, skipped or note-backed instance that
ends after the task's due date widens the row, and a widened row is read-only. The
0.1.0-beta.13 notes list this as a known limitation; the editing page should say the
same and point to the grid, task editor or context menu. Found by the beta.13
release-notes review.

### P2 — Full-length recurring bars: review findings deferred to the maintainer (2026-12-08)
Layer-one review of the full-length recurring bars branch
(`docs/plans/2026-12-08-001-feat-recurring-full-length-bars-plan.md`) left these
open. Each needs a product call or design work beyond the PR, and none is accepted
until the maintainer rules on it.
- **Chained overlap shrinks the label.** When a span is as long as the interval
  (a daily task due the next day), every instance is cut to one day. The label stops
  at the first overrun square, so it shrinks to one day's width, and the overrun
  marks stack on one baseline (`src/bases/BarContent.svelte` label limit). The
  tooltip still names each instance. Options: skip the limit below a readable width,
  or thin the marks.
- **A cut instance can resume.** When a later instance is shorter than the one it
  cuts (a materialized child with its own due, or a single-day projected instance
  inside a long materialized one), the earlier instance takes the days back after
  it, and each stretch draws its own overrun line to the same due.
- **Timed spans fan out per day.** The model returns one entry per day of a timed
  span, and the read range reaches up to 366 days past each window edge, so a long
  timed span on a frequent series multiplies the work. A long-span timed daily
  series is untested. Fix: ask the model without spans and add each instance's
  span offset to its start.
- **Coarse-zoom geometry and themes are thinly tested.** Week and month piece and
  overrun geometry are checked only against a linear test double. The overrun mark
  is checked only on the `next` state in one theme (plan U6 asked for every state in
  light and dark), and a default-view row's plain run split at coarse zoom has no test.
- **Torn overlay rows clip the overrun line.** With recurring projections off, a
  parent whose materialized children overlap inside its span draws the overrun
  inside `.og-occupancy-overlay`, whose torn-edge mask ends at the bar: the square
  shows, but the line and due tick below the bar are cut off. The overlay-row
  ruling (2026-12-08, "accept": a row widened past its due is read-only) does not
  settle it, since this row keeps its own dates. (Cross-model peer, round 1.)
- **Widened-row drag tests share state and watch a short window.** The two refusal
  tests in `gantt-calendar-items-recurring.e2e.ts` watch for about two seconds
  after the drag, so a wrongly accepted write that lands later would pass. They
  also leave Weekly Standup's due at 2026-03-24 for later tests, and, like the
  test they replaced, rely on Show recurring being off. The Torn Overlay end-drag
  and label-drag controls leave it scheduled 2026-03-04 and due 2026-03-10, and
  the ordinary end-drag control leaves Tracked Work's due at 2026-03-07. (Layer-one review of the ruling
  commits.)
- **The spec's drag helper duplicates the shared gesture helper.** `dragRow` in
  `gantt-calendar-items-recurring.e2e.ts` presses on the element a real pointer
  hits; `test/helpers/ganttGesture.ts` (`performGanttGesture`) does the same job
  for other specs without that hit test. Fold the press-where-the-pointer-lands
  grip into the shared helper and move the other specs onto it. (Layer-one review
  of the ruling commits.)
- **The overrun browser tests expire with the wall clock.** From about
  2028-01-01 the derivation window's latest 1,000 occupied days of the unbounded
  weekly fixture no longer include 2026-03-02, so the overrun tests that wait for
  that instance would time out on correct code. A finite recurrence (a COUNT or
  UNTIL) keeps the fixture dates in range. (Cross-model peer, round 4; not yet
  reproduced.)
- **The due-line test reads only the line's box.** `.og-overrun-line` hidden with
  `visibility: hidden` keeps its bounding box, so the four-days-past-cut check
  still passes with no visible elbow or due tick. It also measures the line
  against the piece's own cut end, so a piece and line both shifted by whole
  days still read four days past the cut; the March 12 column's right edge is
  the independent reference. (Cross-model peer, rounds 4 and 5.)
- **Extreme spans are bounded only by the window.** A typo'd due centuries out on a
  long-lived series still lists every in-window day of every instance before the
  1,000-day cap, so a derivation window that itself reaches the due allocates
  millions of facts. A timed span longer than 366 days reads its due from the
  capped margin, so its overrun line and tooltip name an early due.
  (Cross-model peer, round 1.)
- **Year zoom paints weekly pieces as one band.** At the 100 px year zoom, weekly
  starts sit about 2 px apart, and each one-day piece paints at least its two 2 px
  side borders, so a weekly task with no due reads as continuous. Coarse zoom now
  sends recurring pieces through this path (R13). The same holds at the 60 px
  month zoom for a one-day task recurring every other day: starts about 3.9 px
  apart, borders at least 4 px. (Cross-model peer, rounds 2 and 6.)
- **A refused-drag test forgives a write that is later undone.** In
  `gantt-calendar-items-recurring.e2e.ts`, a changed date only resets the
  refusal window's stable-read count, so a drag that writes and is then restored
  passes once five unchanged reads follow. An observed write should fail at
  once. (Cross-model peer, round 6.)
- **The span fixture oracle drops a child that starts before the window.**
  `test/unit/recurringSource.fixtures.test.ts` emits only a materialized child's
  start day, so a span-enabled child scheduled before the window and due inside
  it expects no days where production correctly emits the in-window ones.
  (Cross-model peer, round 6.) It also reads each instance's start from the
  first per-day entry it sees, so two timed instances that both span the range's
  first day both look as if they start there, and the tie-break can award that
  day to the earlier one. (Cross-model peer, round 7.)
- **One day has two key formats.** Calendar items write day keys with a padded
  four-digit year (`formatLocalDay`), and `segmentLayout.ts` writes them unpadded
  (`localDayIso`, and `addDaysIso` since `a820af10`, which stopped a runaway day
  walk). Below year 1000 the two never match as text, so run merging, cut
  detection (`occupancyDisplay.ts`) and the overrun box miss, and each run loses
  its first day. Fix: one key format, or compare days as numbers. (Layer-one
  review of `a820af10`.)
- **A host date-line jump drops a UTC span day.** `windowDaysThrough` steps with
  the host-local `shiftLocalDay`, so on a `Pacific/Apia` host a UTC child
  spanning 2011-12-29 to 12-31 loses 12-30. (Cross-model peer, round 8.)
- **The overrun mark tests read boxes, not what shows.** Besides the due line
  above, the square-placement test passes with `.og-overrun-square` at
  `width: 0`, since its empty box still sits inside the cut end. The fixture
  oracle also emits only a materialized child's start day for an in-window
  multi-day child. (Cross-model peer, round 8.)
- **The hover test reads the tooltip off the attribute.** "should show a cut
  instance's real due date when hovering it" reads the piece's `title`, so a
  label covering the piece or `pointer-events: none` on it still passes. It
  never checks which element the pointer reaches. (Cross-model peer, round 7.)
- **A clipped instance's tooltip names its first visible day.** A run starts at the
  first occupied day, so an instance that begins before the derivation window (or
  loses days to the 1,000-day cap) shows that day on hover instead of its
  occurrence date. Fix: carry the instance date on the run through to the piece
  title. (Cross-model peer, round 2.)
- **A cut at the derivation window's end loses its mark.** When the next instance
  starts exactly on the window's exclusive end day, its days are filtered out before
  the cut is detected, so the earlier instance shows no overrun and no real due.
  (Cross-model peer, round 3.)
- **Commit `9d522525` changed the recurring e2e spec without the ATDD skills.**
  Its body says so; the next commit rewrote that spec with `msec:atdd-build` and
  `msec:atdd-review`. The squash commit keeps only the validated form.

### P2 — Confirm or skip a recurring successor that a cascade would move (2026-11-28)

Under TaskNotes 4.15 and later, a dependency cascade or subtree shift that
moves a recurring successor creates a moved occurrence on it; shipped releases
already do this. Whether the Gantt should skip those successors, or ask before
recording the move, is a product question — not a bug in the 5.0.5
compatibility work. Source:
`docs/plans/2026-11-26-001-feat-tasknotes-5-0-5-compatibility-plan.md`
(Deferred to Follow-Up Work).

### P2 — Call TaskNotes' icon rule instead of copying it (2026-11-28)

TaskNotes does not export its status and priority glyph rule, so the Gantt
reproduces it (`src/datasource/taskNotesIconState.ts`). A companion glyph API
offered upstream through the maintainer's fork would let the Gantt call
TaskNotes' rule instead of keeping a copy. Source:
`docs/plans/2026-11-26-001-feat-tasknotes-5-0-5-compatibility-plan.md`
(Deferred to Follow-Up Work).

### P3 — Accepted residuals of following TaskNotes' vault time zone (2026-12-27)

The Gantt places days on TaskNotes' vault time zone (plan
`docs/plans/2026-12-09-001-feat-follow-tasknotes-vault-time-zone-plan.md`,
completed; its U1 to U5 are named below). These are the gaps its reviews found
and left open: rare setups and timings, two deliberate limits, and tests that
could be stronger, most with the fix to evaluate. Pick one up when a user
reports it or when a change touches the same code. What TaskNotes' own menu
does with the clicked day has its own entry, "TaskNotes' public task menu takes
no `occurrenceDate`".

#### Still on the device's clock

An external event's start time is still read on the device's clock
(`localStartTime`), so its hour can differ from TaskNotes' calendar while its
day matches. The zoom buttons and a zoom with no focused date still centre the
timeline on the device's now (`GanttContainer.svelte` `stepZoom` and the plan's
`centerDate` fallback), so when the zones are on different days the view can
centre a day away from the today line (visual only; the fix to evaluate is
reading the view's `todayClock`, as the today line does).

#### A zone change by itself refreshes nothing

A vault-zone change alone triggers no refresh: recurring days, offset-carrying
bar dates, tracked time, property-based events and the placeholder bar of a
task with no dates move at the Gantt's next data refresh (a vault, Bases or
TaskNotes data change; a zoom redraw reuses the rows and is not one; subtasks
shown from outside the Base wait for a TaskNotes data change, since their
relationship index is cached until then), because TaskNotes signals the zone
change only with events the Gantt does not subscribe to (plan KTD2 deferral;
raised in layer-one review of U2).

#### Recurring days (U2)

Two rare-trigger residuals acknowledged from U2's peer review: the recurring
source reads the zone after awaiting the task list, so a zone changed and
changed back while that read is pending can cache a batch under the wrong zone
until the next config change; and a date-only occurrence on a civil day the
vault zone skipped (Pacific/Apia skipped 2011-12-30) cannot keep that day,
because placement round-trips through an instant in that zone; likewise, on a
device in such a zone, span ends still step by device-local days, so a span
across the skipped day can paint the day after its due day (round 2), and a
timed occurrence the vault places on a day the device skipped draws no piece,
because the renderer builds the bar in device-local time (round 3).

#### Tracked time and property-based events

Tracked time reads the vault wall clock without its seconds, so a session that
stops within the first minute after the vault's midnight (00:00:30) still ends
on the day before, as one stopping exactly at midnight does (layer-one review
of tracked time, 2026-12-11). Its test-strength gap from the same review: the
tracked-time and property-event zone-change specs read each source afresh, so
they pin the live zone read but not that the chart's cached batches are dropped
at the next refresh after the zone changes (the recurring spec pins that
through the controller's epoch cache; the fix to evaluate is reading these two
families through the same cache).

A date-only tracked-session end (TaskNotes writes times, so only a hand edit
makes one) is still judged midnight on the device's clock, where the engine
reads it as UTC midnight, so whether it counts as exclusive depends on the
device zone (pre-existing; the fix to evaluate is treating a bare date as a
written midnight). No scenario yet pins a fractional end that is not midnight
(00:00:00.5) as inclusive. Only a time the offset check recognises (an ISO time
ending in `Z` or a numeric offset) moves to the vault day; one the engine
parses in another offset spelling (`Sun, 08 Mar 2026 10:30:00 GMT+0000`) keeps
the device's day, a rare hand-written form (the fix to evaluate is widening the
offset check). Tracked time shares U1's device daylight-saving residual below:
on a device whose clock skips its midnight hour (America/Havana,
America/Santiago), a session ending at the vault's midnight is rebuilt at 01:00
and counts one more day (peer review of tracked time, 2026-12-11).

The same device rebuild can move a property event or tracked session whose
vault wall clock falls in the device's skipped hour (an America/Nuuk device
with an Atlantic/Reykjavik vault puts 23:30 on the next day), and a slash-form
floating time the device parses inside that hour moves the same way. A vault
whose clock repeats its midnight hour (America/Havana in November) can end a
session that ran into the second midnight on the day before, because any end
reading 00:00 counts as exclusive (the fix to evaluate is attributing the last
included instant, not the end, to its vault day). All are rare-trigger
daylight-saving hours, acknowledged from the third peer round on tracked time.

#### Timed events from external calendars, and the controller's clock

Timed events from external calendars now share every one of those classes,
since their days go through the same vault wall clock: an event ending in the
first minute after the vault's midnight (00:00:30) loses that day, and can then
fall outside a window that starts on it; a device whose clock skips the hour
before its midnight (America/Nuuk) or its midnight hour (America/Havana) moves
a no-end event to the next day or adds a day to an event ending at midnight; a
vault that repeats its midnight hour drops the last occupied day (an
America/Havana event from 2026-11-01T03:30Z to 05:00Z keeps October 31 and
loses November 1, because its end reads 00:00 for the second time); and a vault
that skips its midnight hour adds a day (an America/Havana event from
2026-03-08T04:30Z to 05:00Z ends at the transition, which reads 01:00 on March
8, so March 8 is drawn) (peer review of the controller clock, rounds 4 and 5,
2026-12-11; acknowledged as rare-trigger).

From round 5: two id-less, same-title, no-end single events in one feed that a
25-hour vault day puts on the same vault day at the same device start time
share a grouping key, so only their order (`~0`, `~1`) tells their ids apart,
and a later sync can hand one event's row id to the other (rare; the fix to
evaluate is qualifying the identity with the instant); and the
subscribed-calendar specs read only the start day, so a change that dropped a
timed event's later days would pass them (test-strength; the fix is an end-day
read, as the tracked-time specs have).

From round 4: a recurring external series with two occurrences on one vault day
that the device clock splits across its midnight orders them by device time, so
appending the later occurrence can change the row's id qualifier, title and
colour (occurrences on one vault day are rare; the fix to evaluate is ordering
by the instant); a vault zone changed and changed back while a refresh awaits
an earlier source can cache the external batch under the wrong zone until the
next config change (the same race as the recurring source's above); the
external zone-change spec reads the source afresh, so like the tracked-time and
property-event specs it does not pin that the cached batch is dropped; and the
undated-task specs read the clock through the view's `createVaultClocks`, so
they fail if that factory hands the controller the wall clock, but not if
`register.ts` passes `todayLine` where it passes `controllerToday` (the fix to
evaluate is driving the view itself, which a unit test cannot yet construct).

#### Today line (U1)

Two narrower U1 residuals, acknowledged from its peer review: the vault wall
clock is rebuilt as a device-local Date, so during a device daylight-saving
change the line can sit an hour off for the skipped or repeated hour, and a day
late when the skipped hour ends at the device's midnight (America/Nuuk jumps
from 22:59 to 00:00, so a vault time of 23:30 lands on the next day; measured;
the controller now takes the vault's calendar day at noon instead, so the
placeholder and the data window keep the vault day that night; independently of
the vault zone, the placeholder's inclusive end is built at device-local
23:59:59.999, which that Nuuk night skips, so a one-day placeholder spans two
days, pre-existing, peer review of the controller clock round 2); and an idle
chart reads the clock only when it redraws, so the line stays on the old day
past midnight until the next redraw (the device clock behaved the same before
U1).

A U1 test residual, acknowledged from its peer review: the acceptance test does
not pin the clock, so a run that opens the chart slowly across the device's
midnight cannot tell the vault clock from the device clock. The steady window
is now 60 seconds and a run that outlives it (either clock leaves its day)
fails with a run-again message rather than passing (peer review of the
controller clock, 2026-12-11), so the residual is an occasional rerun near
midnight.

#### Bar dates (U3)

U3 residuals, acknowledged from its peer review (rounds 1 and 2, 2026-12-10).
Offset-carrying bar dates share U1's device-local rebuild: a vault time in the
hour the device skips lands an hour late, so on America/Nuuk a UTC vault's
23:30 bar starts the next day (only in that one hour of a daylight-saving
change; the fix to evaluate is placing by vault calendar day rather than by
rebuilt wall time). A subtask shown from outside the Base is positioned among
its Base-sorted siblings by its projected vault wall time, so a floating
sibling time and an offset time can order differently from the Base's own sort.
A task date the TaskNotes API hands over as a Date object (its type allows one;
TaskNotes writes strings) keeps the device day. Offset spellings the host date
parser reads but the offset check does not (a spaced "z", "UTC", "GMT+0100", a
two-digit "+01") also keep the device day. A recurring bar that one of these
cases leaves off the vault day can still be dragged without TaskNotes recording
`recurrence_original_date` (the drag defect U5 pinned for the mainline path;
from U5's layer-one review, 2026-12-11).

From round 3: the sibling-order residual above also reverses two offset times
inside a vault fall-back hour; date-policy day comparisons, like the existing
day normalization, rebuild dates through the numeric Date constructor and so
misread years 0 to 99; and the outside-the-Base subtask specs read TaskNotes'
task list directly, so they pin the vault-day projection but not that the
relationship index keeps the child. The register.ts wiring that feeds the vault
zone into the entry signature has no test that fails when it is removed
(untested glue, the same class as the rest of `register.ts`).

From round 4, two rare-trigger residuals: a TaskNotes data refresh rereads the
matched tasks under the current zone but leaves the Bases entry signature keyed
to the zone it last saw, so a zone switched away and back between a TaskNotes
event and the next Bases notification reuses the other zone's days until a data
change (the fix to evaluate is keying the reuse check on the zone that produced
the cached tasks); and when one bar edge is a Base formula, both edges read the
retained query entry, so a note-backed due date edited while that entry still
lags the metadata cache keeps its previous vault day, and round 7 found it can
stay stale even after Bases delivers the corrected entry, because the signature
already recorded the new value, so it lasts until the next data change (the fix
to evaluate is choosing the input per edge). Round 7 also found the vault-day
bar specs read the source task's end rather than the rendered bar, so dropping
the exclusive-end conversion would not fail them (test-strength gap).

From layer-one review of the round-4 fixes: a drag and an ancestor extend now
write only the edges they move, but a shrink-fit of a parent still writes both
of its edges, so a parent whose unchanged edge carries an offset time is
rewritten as its displayed vault day (the fix to evaluate is writing only the
edges whose day the fit changed); and a task with swapped dates still writes
both edges on a one-edge resize, because its displayed edges are crossed
relative to its written start and due.

From round 5, two rare-trigger residuals the peer raised as P1 (the maintainer
accepted deferring both on 2026-12-10): when start and end are both mapped to
the same property, a resize writes only the dragged edge, so dragging the start
moves that shared date (before, the end's write won and the start drag was lost
on refresh; the fix to evaluate is detecting a shared write target before
planning); and the entry signature keys the vault zone but not the device zone,
so a device zone change while the view stays open reuses cached days until a
data change. That staleness is older than this work for date-only and floating
dates, which parse to device-local midnight and which no signature ever keyed;
U3 extends it to offset-carrying times, which were zone-independent instants
until U3 rebuilt them in device-local fields. Also from round 5, a
test-strength gap: the SVAR gesture probe's mutation mock ignores which note it
writes, so a patch routed to the parent would still pass (pre-existing; the fix
to evaluate is applying each captured write to the addressed fixture note
before the refresh).

From round 6: "Undo resize" on a parent that would shrink past its children
writes the pre-drag span back as dates, so a dragged edge that had a time and
offset comes back as its displayed vault day without them (every date write is
day-only, so main lost the time too; the fix to evaluate is restoring the
dragged edge's written value instead of its displayed day); on a device in a
zone with daylight saving, an offset time that falls in the device's
spring-forward hour is rebuilt an hour later, so a fetched child sorted by time
can land after a sibling that starts minutes later (rare trigger: the hour that
does not exist on the device clock); and the gesture probe's refresh step
supplies the dates the gesture already drew, so it would pass if a refresh
stopped updating bars (pre-existing test-strength gap, the same fix as the
mutation-mock one above).

From round 8 and the final gate: outside-the-Base children are projected before
the relationship index caches them, and a Bases refresh reuses that index, so
after a vault zone change a parent can move to the new zone's day while its
child keeps the old one until the next TaskNotes event (the fix to evaluate is
marking enrichment dirty when the zone changes). From round 9: when start and
end are both mapped to the same property, an ancestor extend also writes only
the grown edge, the same shared-target residual as the resize above; and every
vault-day spec writes its offset as Z or +00:00, so no spec pins that a nonzero
offset changes the vault day (test-strength gap; the fix is a spec with a
nonzero offset).

#### Grid date cells

From layer-one review of the grid date cell on the vault day (2026-12-10): the
register.ts wiring that hands the vault zone to the grid's cell data has no
test that fails when it is removed, nor has the wiring added 2026-12-11 that
hands it the bar's snapshot, the metadata cache and the view's mappings to
buildMatchedCellData (peer round 3 of that change raised it as P1: revert the
call to buildCellData and every spec stays green). Both are supplied by the
acceptance spec's driver, not by register.ts (same untested-glue class as the
signature wiring above, and the fix to evaluate is one shared factory for the
per-pass cell context, which the one-snapshot unit below builds anyway; peer
round 2 raised it again, and its other half, a driver whose save ignored the
row and column, is fixed); when the Base computes a bar edge with a formula and
also shows the note's own property in the grid, the bar keeps the device's day
while the cell shows the vault day, so picking the bar's day in that cell saves
it date-only (rare setup).

From the peer review of the same change (round 1), four rare-trigger residuals
(the maintainer accepted deferring all four on 2026-12-10). Two shared one
root, the bar and the cell reading different inputs in one pass. The first is
fixed (2026-12-11): the grid now reads each matched row from the snapshot its
bar's dates come from (Obsidian's metadata cache, or the Base's entry when the
Base computes a bar edge), so the two read the note the same way. Left from
that fix: the bar's dates are read when the controller reads its tasks, which a
refresh can reuse, while the cells are read again in every pass, so an edit
made outside the grid between the two reads (within a refresh, or while cached
tasks are reused) still shows a bar and its cell on different days until the
next re-read, and a pick of the bar's day in that moment saves it date-only
(peer round 1 of this fix, raised as P0; transient, since the edit itself
triggers the re-read; the fix to evaluate is the next unit's: build the cells
from the values the bar was read from, with the vault zone of that read).

In a view that computes a bar edge both still read the Base's entry, as before,
and that view has a pre-existing persistent case: a refresh that runs after the
metadata cache took an edit but before the Base replaced its entry records the
new cache signature while reading the old entry, so when the Base catches up
the signature is unchanged, the controller reuses the stale task, and the bar
keeps the old day until another change forces a re-read (the fix to evaluate is
a signature that reads the snapshot the bar reads). The mount's variant of the
same reuse (peer round 2, raised as P0) is fixed (2026-12-11): the mount seeds
the entry signature from the entries, note caches and vault zone it captured
before its first task read, so a note edited or a zone changed while the chart
opens re-reads at the next update.

Within a row, only the bar's start and end cells read the metadata cache: every
other column, formulas included, stays on the Base's entry, so while the Base
lags an outside edit a formula computed over the bar's date (a duration, an
overdue flag) still shows the old date's result beside a date cell showing the
new one (accepted so that a date cell shows its bar's day; self-correcting when
the Base re-emits). The same lag reaches a second grid edit: a non-date cell's
stored value is the Base's copy, so a user who changes a Text field in the grid
and types the first value back before the Base re-reads the note has the second
edit read as no change and dropped (the acceptance driver assumes the Base
re-reads first; unmeasured in the running app). With TaskNotes as the source
the bar reads TaskNotes' task while the cell reads the metadata cache, so for
the moment between TaskNotes' event and Obsidian's re-parse the two can differ
the other way (self-correcting on the next refresh).

The second remains (the fix to evaluate is one zone read per pass for both): a
vault zone changed between the controller's task read and the cell assembly of
the same pass (or since cached tasks were read) puts the bar and the cell on
different zones' days, so picking the bar's day in the cell saves it date-only.
The other two: a TaskNotes text field holding an offset time compares by the
instant it names (since peer round 3's fix, as before the vault-day change), so
retyping the same instant in another spelling compares equal and is dropped
(since the grid reads every offset spelling the bar reads, lower case and a
space before the offset included, those spellings reach this too, and typing a
date-only value on the stored instant's device day is dropped the same way);
and a grid sort on a date column orders two offset times inside a vault
fall-back hour by their rebuilt wall times, reversing them, as the
sibling-order residual above does for bars.

From layer-one review of peer round 2's fixes (2026-12-10): the driver's save
check compares against the ids it handed the grid, so it catches a swap inside
the commit, not production's note lookup; and no test guards that a formula bar
date is evaluated once (a probe showed 2 reads before the fix and 1 after; a
call count is an implementation detail no acceptance spec should pin, so the
fix to evaluate is a unit test on BasesSource if the double read ever returns).
From peer round 3 (2026-12-10), one more of the DST-rebuild class the
maintainer deferred: a grid sort rebuilds vault wall clocks on the device, so
two times inside the device's spring-forward hour can sort reversed (the
spring-forward twin of the fall-back residual above).

From peer round 4 (2026-12-10), one pre-existing class made easier to reach:
the row fingerprint holds a date cell's calendar day, not its time, so an edit
made outside the grid that moves a non-bar offset time within the same vault
day (on a UTC device with a Los Angeles vault, 2026-01-08T01:00Z to
2026-01-07T18:00Z, both January 7) leaves the row unchanged to the diff, and a
sort on that column keeps the old order until another change refreshes the row.
Before the vault day the same edit crossed the device's day and refreshed. The
fix to evaluate is a fingerprint that holds the cell's instant as well as the
day it shows. From layer-one review of that round's fixes: the grid now reads
as a date every ISO-shaped string in either letter case and every offset
spelling the bar reads, but the bar's host parser reads still other spellings
(a trailing "GMT", for one) that the grid keeps as text, so a re-pick in a bar
date cell holding one saves it date-only (rare spellings; TaskNotes writes the
canonical form). The fix to evaluate is one date grammar both sides read.

From layer-one review of the whole grid date cell unit (2026-12-11), test and
structure gaps, none a wrong result in normal use: the acceptance driver builds
the per-pass cell context itself (render-type closure, mappings snapshot, zone
read), so a break in `register.ts`'s copy of that wiring passes every spec (the
fix to evaluate is one tested factory both call, with the one-snapshot unit);
the driver picks with a date editor it names instead of resolving the column's
editor, so "a bar date column always gets the date editor" is pinned only by
unit tests; the bar-date render rule and the editor's mapped-role rule are two
statements of "this column is the bar's start or end" that agree because start
and end head the editor's precedence; the Obsidian-Text start spec now
duplicates the TaskNotes-Text one, since the bar-date rule answers before the
widget lookup; every vault day spec uses a vault behind the device (Pago Pago),
none ahead; the widened date classification has no unit-tier spelling table;
and a context row fetched from outside the Base is not tested with a vault
zone.

From peer round 5 (2026-12-11), two rare setups beyond the classes above (its
other three findings repeat the accepted Bases-entry lag, same-instant
respelling and fall-back-hour sort residuals): a bar start or end held as a
number (an epoch in milliseconds, which the bar reads as an instant) shows the
number in its cell with a blank date editor, and picking the bar's day writes
it date-only (pre-existing: a mapped start already got the date editor); and a
bar date column now renders every row conventionally, so a row whose start
holds a wikilink the bar cannot read shows the link's text without the link.

From peer round 6 (2026-12-11), two more: a frontmatter key literally named
like a formula mapping (a note property called `formula.deadline` when the
bar's end maps to the formula `deadline`) matches the bar-date render rule and
renders as the bar's date (rare naming; the fix to evaluate is matching the
mapping's property id, not its stripped key); and the specs whose offset is
+09:00 read the grid's shown day back and pick it, instead of asserting the
literal day, so a cell that showed a wrong day the editor agreed with would
still pass (test-strength gap; the fix is to assert the literal vault day).

#### The refresh signature seeded at mount

The mount's signature seed (2026-12-11) has a unit test on the capture, but two
register.ts steps are untested glue like the rest of that wiring: the call that
takes the capture before the first task read, and the seed taken only after the
mount's second token check (moving it back above the check leaves every test
green; the fix to evaluate is a small tested "seed only while current" step).
From the peer review of that unit (2026-12-11), two rare timings stay open: a
note edited between the capture and the first task read, then undone before the
first refresh, matches the seed and keeps the edited task until the next change
(the fix to evaluate is a signature of the values the read consumed); and the
capture keeps Obsidian's cached frontmatter objects and checklist items, so a
plugin that changes either in place, instead of Obsidian re-parsing the note,
makes the seed describe the edit (in TaskNotes progress mode a checkbox ticked
that way is the checklist instance; the fix to evaluate is copying the captured
frontmatter and list items). Round 2 found two more instances of the same
window: a vault zone changed during the mount and restored before the first
refresh, and a progress mode switched during the mount (the seed reads the live
mode; a config change normally restarts the mount, which may make this one
unreachable).

From the peer review of the one-snapshot unit (round 3, 2026-12-11), one
pre-existing rare naming: a bar start mapped to a note property literally named
`__proto__` that the note does NOT hold reads `Object.prototype` instead of
nothing, because three plain-object reads inherit it: `BasesDataAdapter`'s
`readFrontmatterProperty`, the note-cache entry's `getValue`, and the
signature's `entryValueSignature` (a note that holds its own `__proto__` value
reads that value). Beside an end mapped to a formula, `readMatchedRow` returns
the entry before its own-key guard, so the guard does not cover that case
(corrected from the peer review of the controller clock, round 3); the fix to
evaluate is an own-key read in those three places.

#### Task menu (U4) and dragged recurring bars (U5)

U4 residuals, acknowledged from its peer review (round 1, 2026-12-11; both
rare-trigger): the task-menu e2e prepares its scratch vault at a fixed
`os.tmpdir()/og-task-menu-e2e`, and the U5 recurring-drag e2e at a fixed
`os.tmpdir()/og-recurring-drag-e2e`, so two worktrees running one of those
specs at the same moment can delete each other's fixture (the same shape as the
other fixed scratch vaults; the fix to evaluate is a per-run directory, see
"One scratch-vault boot for the e2e drivers"); and an occurrence day in years
0000 to 0099 reaches TaskNotes as 1900 to 1999, because `isoDayUtcMs` builds it
through `Date.UTC`, which maps years 0 to 99 that way (the same class as the
date-policy residual above).

From round 4, two more rare-trigger residuals: when a moved occurrence lands on
a day that already has a materialized occurrence note (left by an earlier
recurrence rule), the Gantt draws that note and hands the parent the drawn day,
which TaskNotes 5.2.0 remaps to the moved occurrence's original day, so "open
or create occurrence note" can open or create the original day's note instead
(the fix to evaluate is opening the materialized note's own menu); and the
west-of-device e2e scenario refuses to run on a device already at UTC-12
(Etc/GMT+12), loudly rather than passing. The U5 recurring-drag e2e refuses the
same way where its zones share the device's day: the Etc/GMT+12 scenario on a
device at UTC-12, the Pacific/Kiritimati scenario on devices at UTC+13:30 or
later (from U5's reviews, 2026-12-11; its scheduled instant was moved so US
Pacific devices run it; the fix to evaluate is letting the DSL pick the zone
per run, as `todayLineDsl.ts` does).

Accepted by the maintainer on 2026-12-27, beyond the shared scratch directory
and the Kiritimati refusal (which covers the Chatham Islands in summer) above:
no spec drags a timed recurring task in a vault that has no zone of its own;
and the docs do not name the America/Nuuk daylight-saving edge, where a time in
the hour the device skips lands on the next day.

### P3 — One scratch-vault boot for the e2e drivers (2026-12-11)

Four e2e protocol drivers boot real Obsidian on a scratch copy of a fixture
vault with their own copy of the same code: `taskMenuDriver.ts`,
`todayLineDriver.ts`, `taskNotesApiDriver.ts` and `recurringDragDriver.ts`
each remove and copy a fixed `os.tmpdir()` directory and reload Obsidian on
it; three of them enable the Bases core plugin (not `taskNotesApiDriver.ts`)
and three wait for TaskNotes' API to be ready (not `todayLineDriver.ts`), so
a shared helper takes those two steps as options. A fifth spec would copy it
all again. Evaluate one shared scratch-vault helper beside `waitReady.ts`
that takes the fixture folder and the plugin list, makes a per-run directory
(`fs.mkdtempSync`), which also ends the fixed-path collision recorded in the
U4 residuals and the save-attribution entry, and returns the vault path for
the driver's own steps. The same pass can gather the other copies: the
recurring-note day helpers and builder (`compactDay`, `daysBetween`, the
`DTSTART`/`FREQ=DAILY`/`COUNT` note) in `taskMenuDriver.ts` and
`recurringDragDriver.ts`; `setVaultTimeZone`, which lives in
`todayLineDriver.ts` but serves three DSLs; the vault-day formatter
`recurringDragDsl.ts` repeats from `todayLineDsl.ts` (`calendarDayIn`); and
the starter-note heal that re-fronts the Gantt on every readiness poll,
which each spec writes for itself. Found while building the U5
recurring-drag spec, which added the fourth copy.

### P3 — One lookup for the running TaskNotes plugin (2026-12-10)

Five modules find TaskNotes through Obsidian's plugin registry on their own
(`register.ts` `getTaskNotesPluginHandle`, and module-level lookups in
`TaskNotesSource`, `taskNotesInteractions`, `taskNotesFieldTypes` and
`vaultTimeZone`'s `readAppVaultTimeZone`). Hoist one helper, or inject a
vault-zone reader from `register.ts` the way the today clock is injected, so
a change to how the plugin is found lands once. `register.ts` is a
ranked-defect file: a PR touching it cites its entry. Raised in layer-one
review of the vault-time-zone plan's U3.

### P2 — A dateless materialized child is drawn on its occurrence date (2026-12-09)

When a recurring series has a materialized child note and both its
`scheduled` and `due` are cleared, TaskNotes still suppresses the parent's
projection for that occurrence but has no date to draw the child on, so its
calendar shows nothing that day. The Gantt's `materializedFacts` in
`src/datasource/calendarItems/recurringModelCalendar.ts` falls back to the
child's `occurrence_date` and still draws a piece there. Check TaskNotes'
model source for its child placement rule at fix time rather than relying on
this copy. Raised in peer review of the TaskNotes 5.2.0 verification PR
(#564, round 4); kept out of that PR as a separate concern.

### P3 — The Gantt keeps only a series' latest 1,000 occurrence days (2026-12-04)

`MAX_OCCUPANCY_DAYS_PER_SERIES` in
`src/datasource/calendarItems/recurringModelCalendar.ts` keeps the latest
1,000 occurrence days of a recurring series in the derivation window and
drops older ones. A long-running daily series whose window holds more than
1,000 days therefore shows no occurrences on its earliest days in the Gantt,
while TaskNotes' calendar still shows them. The docs under
`#verified-tasknotes-version` state this limit; update that sentence if the
cap changes. The cap predates the 5.1.1 baseline. Raised in peer review of that PR; the
maintainer ruled on 2026-12-04 that it is a separate concern for its own PR.
Source: `docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md`.

The cap counts only days that hold an occurrence (`chooseFacts` slices the
sorted occupied days), not calendar days, so the span of days it keeps
depends on the series' frequency: under three years for a daily series,
about nineteen for a weekly one. The window runs at least a year ahead (to
the latest task end plus a margin, if later), so the reach back from today is
shorter by the future days kept. The 0.1.0-beta.12 notes and the docs say
"1,000 days that have an instance" and "1,000 occurrence days"; keep that
wording while the cap keeps the latest 1,000 occupied days, and update the
docs if the cap changes or goes. Raised as a
rare-trigger residual in peer review of the 0.1.0-beta.12 notes PR (#558).

### P2 — A filtered-out occurrence note may still mark its parent's day (2026-12-04)

Raised in peer review of the 5.1.1 baseline PR, not yet verified against
source: with a Base filter that keeps a weekly series but excludes one of its
materialized occurrence notes, TaskNotes' calendar suppresses the parent's
projected occurrence on that day (the child note exists) and then omits the
child (it fails the filter), so it shows nothing; the Gantt reads the full
TaskNotes task list and still marks that day on the parent. Confirm against
TaskNotes 5.1.1's calendar projection and the Gantt's recurring source
before fixing; if confirmed, list it with the known differences under
`#verified-tasknotes-version`. The maintainer ruled on 2026-12-04 that it is
a separate concern for its own PR. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md`.
Peer review of the TaskNotes 5.2.0 pin (2026-12-09) raised it again against
5.2.0's `CalendarView.ts`.

### P2 — A Gantt drag of a completion-anchored recurring task keeps its recorded instances (2026-12-03)

Gantt drags write through `api.tasks.update`, which TaskNotes routes to
`updateTask`. That path does not apply `updateProperty`'s reschedule-clear
rule (TaskNotes #2691), so a completion-anchored recurring task keeps
recorded instances that a scheduled-date change through `updateProperty`
would clear. This predates TaskNotes 5.1. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md`
(Scope Boundaries).

### P3 — Coalesce recomputes during a TaskNotes event burst (2026-12-03)

From TaskNotes 5.1, a blocker completed through TaskNotes' API update path,
the one the Gantt writes through, is followed by one update event per
dependent. The controller runs
a full recompute for every subscribed event it does not drop as an echo, the
latest winning, so a completion with many dependents costs many recomputes.
The view still hears about it at most once (unit-pinned). Take this up when
completing a blocker in the perf vault shows a measured wall-clock cost that
matters; a unit test's read count cannot serve as that trigger, since it is
fixed by construction. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md`
(Deferred to Follow-Up Work).

### P3 — Overlapping Gantt saves to the same task can still be credited to the wrong save (2026-12-08)

TaskNotes 5.1.2 fixed the cross-task case of
[callumalpass/tasknotes#2774](https://github.com/callumalpass/tasknotes/issues/2774),
which `test/specs/tasknotes-save-attribution.e2e.ts` pins. It did not fix the
same-task case: a blocker's dependent updates take the newest in-flight context
on the blocker's own path (`resolveMutationContextForPaths` in 5.1.2's
`TaskNotesAPI.ts` and `TaskUpdateService.ts`). If the Gantt completes a task and
saves another change to that same task before the completion finishes, the
blocker's and the dependent's updates can both carry the second save's
`correlationId`. In that sequence the timeline still refreshes: the blocker's
update consumes the id as an echo, so the dependent's update recomputes. What is
left is a misattributed id and the completion's id waiting out its TTL; no
sequence that leaves the timeline stale is known. Found by
the cross-model peer review of the 5.1.2 pin. Take it up when a user reports a
stale dependent after two quick edits to one task, or when TaskNotes changes how
it picks that context; re-check the upstream code first.
Re-checked on 2026-12-09 against TaskNotes 5.2.0: its fix for
[callumalpass/tasknotes#2807](https://github.com/callumalpass/tasknotes/issues/2807)
registers the context resolver on the first API write that carries a mutation
context (at startup the emitter does not exist yet), where stock 5.1.2 could
miss it and send a dependent's update with no `correlationId`. So on 5.2.0 the same-task
case above can actually occur. `test/specs/tasknotes-save-attribution.e2e.ts`
passes on 5.2.0, but it overlaps saves to other tasks, so it does not cover
this case.

### P3 — Make the save-attribution spec's red run independent of save timing (2026-12-08)

`test/specs/tasknotes-save-attribution.e2e.ts` was red 3 of 3 runs on TaskNotes
5.1.1, but it relies on the other saves finishing before the blocker's
dependent update fires. If the blocker's context stays on top of TaskNotes'
shared context stack, 5.1.1 would credit the right save by accident and the
spec would pass. A deterministic version needs a way to hold another save's
context active above the blocker's, which the public API does not offer.
Separately, the spec's scratch vault is a fixed path under the OS temp
directory, like its sibling specs, so two worktrees running it at the same time
can delete each other's notes; a `fs.mkdtempSync()` directory per run would end
that. The spec also has no save on the dependent itself: if a later TaskNotes
stopped attaching the blocker's context to the dependent's update, the update
would carry no credit and the spec would still pass, while a Gantt edit in
flight on the dependent would then be credited with it. Covering that needs a
save on the dependent, told apart from the dependent's update by its
before/after values. Nor does it check the other saves' own updates, so a swap
of credits between two directly edited tasks would pass; and its DSL gives one
id per task name, so two saves to one task share an id and it cannot pin the
same-task case above. Nor does it fail if a later TaskNotes stopped emitting
the blocker's own update while still crediting the dependent's update to the
completion: the Gantt would then consume that update as the completion's echo
and leave the timeline stale, and the spec would still pass. All of these came from the cross-model peer review of the 5.1.2 pin, and the
maintainer's ruling of 2026-12-05 settles rare-trigger findings as residuals.
Take it up if the spec ever passes on a TaskNotes release known to misattribute,
or on one that stops emitting the blocker's own update.

### P3 — Give the self-write burst fixture's events their task paths (2026-12-04)

In `test/unit/GanttController.write.test.ts`, the self-write burst case fires
its blocker and dependent events with no `taskPath`, while TaskNotes 5.1.1
sends a distinct path for each. Today's echo suppression keys on
`correlationId` alone, so the case is sound for the controller as written,
but an echo check that keyed on `(correlationId, taskPath)` and wrongly
dropped every dependent event would still pass it. Add each event's path when
that case is next touched. Raised in the final peer review of the 5.1.1
baseline PR; the maintainer ruled on 2026-12-04 that findings of this kind
are recorded, not fixed, in that PR. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md` (U2).

### P3 — Back the recurring-parity sentence with a day-by-day comparison (2026-12-04)

Under `#verified-tasknotes-version`, the docs say recurring days follow the
verified TaskNotes release's calendar rules. The recurring e2e
(`test/specs/gantt-calendar-items-recurring.e2e.ts`) asserts instance state
classes and fixed cases; it does not compare the Gantt's occurrence days
with TaskNotes' calendar for the same fixture. Either add that comparison or
narrow the sentence to the cases the suite checks. Raised in layer-one review
of the 5.1.1 baseline PR; the maintainer ruled on 2026-12-04 that findings of
this kind are recorded, not fixed, in that PR. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md` (U3).

### P2 — A materialized occurrence that names its parent by task ID (2026-12-04)

Raised in the final peer review of the 5.1.1 baseline PR, not yet verified
against source: TaskNotes 5.1.1 resolves a child's `recurrence_parent` by task
ID as well as by path (`src/bases/calendarModelEvents.ts` at tag 5.1.1) and
suppresses the parent's projection on the child's `occurrence_date`. The
Gantt's recurring source looks the parent up by path
(`src/datasource/calendarItems/recurringModelCalendar.ts`), so when the
reference is an ID that names no note, the Gantt can show an extra occurrence
on that day. Confirm against both sources before fixing; if confirmed, list it
with the known differences under `#verified-tasknotes-version`. The
maintainer ruled on 2026-12-04 that findings of this kind are recorded, not
fixed, in that PR. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md`.
Peer review of the TaskNotes 5.2.0 pin (2026-12-09) raised it again against
5.2.0's `calendarModelEvents.ts`.

### P3 — Make the self-write burst mock honour the forwarded path (2026-12-04)

In `test/unit/GanttController.write.test.ts`, the self-write burst case's
`mutate` mock ignores the path the controller forwards and always completes
`blocker.md`, so a controller that wrote to the wrong note would still pass
it. Apply the patch to the forwarded path when that case is next touched.
Raised in the final peer review of the 5.1.1 baseline PR; the maintainer
ruled on 2026-12-04 that findings of this kind are recorded, not fixed, in
that PR. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md` (U2).

### P2 — Give the external burst fixture's events a name and payload (2026-12-04)

In `test/unit/GanttController.test.ts`, the external burst cases (the
`a blocker completion followed by one update per dependent` block: a blocker
completed outside the Gantt, then its dependents updated) fire
`FakeSource.fireChange()`, which calls the subscribed handler with no
arguments. TaskNotes calls it as `(eventName, payload)`, and an external
completion arrives as `task.updated` with no mutation context. So a
controller that discarded `task.updated` events carrying no correlation
context would still pass these cases while missing every outside edit whose
only refresh signal is that event, such as a completion (an outside
reschedule also fires `task.scheduled.changed`, which still refreshes). Have
`fireChange` forward an event name and payload, and fire the burst cases'
events as `task.updated` without a `correlationId`, when that case is next
touched. Raised in the final peer review (round 15) of the 5.1.1 baseline PR
and recorded in that PR's body; the maintainer confirmed on 2026-12-04 that
it goes in the backlog. Source:
`docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md` (U2).

### ⭐ NEXT FEATURE — Availability: authoring (P2g) + hour granularity
The **day-level half shipped 2026-07-22 (#308)**: availability blocks now drive shading, conflicts, and the
real Gantt chart at day granularity via the shared `src/controller/calendar/workingDays.ts` seam ([[P2i]]
resolved). What remains, in order of user value:
- **P2g** — the calendar editor form still can't *edit* availability blocks (authored via raw YAML /
  markdown round-trip only). Now that availability actually does something, the nested block editor is the
  natural next user-facing step. Start it with a `ce-brainstorm`/`ce-plan` pass.
- **Hour granularity** — block `hours` are still ignored (sub-day rendering, hourly conflicts, RFC 9253
  working-time lag). Deferred until the Gantt renders hourly — see
  the bundled, day-granularity calendar decision.
- **P2b** — runtime-invalid block/pattern RRULEs are silently inert; a bad block contributes nothing rather
  than flagging (shared fail-visible wiring).

### P2b — Calendar: runtime-invalid RRULEs are silently inert (fail-visible gap)
Source: `docs/plans/2026-07-19-001-feat-multi-calendar-working-time-plan.md` (KTD11). Found during the
U10 review; pre-dates U10 (present since the S1 shading path).

A calendar `pattern` is validated at parse time only (`FREQ` present; anchored grammar needs
`pattern_start`). A pattern that passes those checks but still throws inside the rrule wrapper at
evaluation time — e.g. a malformed `BYDAY` code — yields a *valid* calendar whose pattern then
silently contributes nothing to shading, conflicts, or task blocking: no banner count, no flagged
picker row. That contradicts the documented fail-visible contract.

`validatePattern` (`src/controller/calendar/patternWindow.ts`) exists precisely to catch this and is
currently unused in production. Wiring it into `buildCalendarRegistry` so a runtime-invalid pattern
lands in `registry.invalid` (banner + disabled picker row with the reason) is the fix.

**Status (2026-07-24):** the *evaluator* half shipped in #323 (freeze/DoS + floating-rule guards, so
`validatePattern`/`evaluatePattern` reject those before expansion). This registry-propagation half was
split back out of #323 because an 8-round Codex review surfaced design decisions worth settling on
purpose rather than round-by-round. Resolve these before implementing:

1. **"Matches no days" policy.** `validatePattern` treats an evaluable rule that matches no day in the
   4-year probe as invalid ("pattern matches no days"). For a *working* pattern that's the right
   signal (a schedule working one day per decade isn't a schedule, and the preview already flags it),
   but a valid sparse recurrence (`FREQ=YEARLY;INTERVAL=10`, first occurrence beyond the probe) should
   NOT be flagged. Decide: keep "matches no days" for working rules (parity with the preview) and use
   an evaluable-only check for events, OR relax both (and change the preview to match).
2. **Working-rule vs display-event granularity** (per the `schema.ts` fail-granularity contract): an
   invalid working pattern/availability block invalidates the whole calendar; a runtime-invalid
   *recurring event* is a display entry and must be dropped-with-a-diagnostic, NOT suspend scheduling
   for every linked task.
3. **Event-diagnostic surfacing.** No production consumer reads calendar-*definition* diagnostics
   (only set flags + `registry.invalid` surface in the picker/banner). To make a dropped bad event
   actually fail-visible, add a registry field/flag the picker or banner renders — otherwise the
   diagnostic is silent.
4. **Startup cost.** Probing every calendar at registry build runs a 4-year `between()` per rule; the
   #323 guards cap the pathological cases, but confirm the aggregate cost is acceptable (or probe
   lazily / cache).

### P2c — Calendar: per-calendar colour for column shading (decide after U12/U13)
Source: `docs/plans/2026-07-19-001-feat-multi-calendar-working-time-plan.md`. Maintainer question
during S2 review: shaded columns all paint the same neutral colour regardless of each calendar's
configured `color`.

Current behaviour is deliberate — shading paints `--wx-gantt-holiday-background` so it matches the
weekend look in every theme. Calendar colour currently reaches only the picker's row swatches;
U11 (markers), U12 (bar colour source) and U13 (row tint) are where it reaches the chart.

**Mechanically cheap** (~30–60 lines + tests): the pipeline is already per-date — the frozen
`highlightTime` closure stamps a static `og-d-<date>` class and the injected stylesheet assigns
meaning, so `computeCalendarShadingCss` would group dates by owning calendar and emit one rule per
colour instead of one rule for all. It already holds the displayed records with their colours.

**Constraint:** SVAR renders one overlay cell per date column, so overlapping calendars share a
single paint surface — an overlap must resolve to one value (pick by order, `color-mix` blend, or a
new treatment; stripes are already spent on conflicts).

**Open decisions:** saturation (authored colours at full strength would swamp bars/text — wants a
low-percentage `color-mix` tint through the existing `isSafeColor` guard); overlap resolution; and
whether it applies at all below two displayed calendars.

**Why deferred:** U12 and U13 both encode calendar identity as colour (bars, rows). Adding columns
makes three surfaces competing on the same channel. Judge it once those are on screen. If wanted
then, the likely shape is a low-percentage tint applied only at 2+ displayed calendars, plus
conflict stripes upgraded to the two disagreeing calendars' colours.

### P2d — Calendar: per-task association problems have nowhere to surface
Source: `docs/plans/2026-07-19-001-feat-multi-calendar-working-time-plan.md` (R27, KTD11). Found while
answering a maintainer question about multi-calendar association.

`resolveTaskCalendar` produces flags per task — a dangling link, a link to a non-calendar or invalid
note, a set member dropped for being itself a set, and now "only the first entry of a multi-entry
list is used". Those flags are returned and then **discarded**: the calendar-status banner counts
invalid calendar *notes* and unresolved *display-selection* links, never per-task association
problems. So a task whose calendar link is broken silently renders as unassociated — dates unchanged
and scheduling suspended, with no notice anywhere.

KTD11 promises these are fail-visible. Options: fold an association-flag count into the banner
(cheapest, consistent with the existing notice), and/or a per-bar cue for the affected tasks. Needs a
decision on which, since the banner is view-level and the problem is task-level.

### P2e — Bar colouring: mode/source combinations render the wrong treatment
Maintainer-reported 2026-07-20 while testing the calendar work; raised for triage **after** plan
2026-07-19-001 completes, at the maintainer's request. Two symptoms, observed in a real vault:

1. **Strip + By status colours the whole bar** instead of only the left accent strip. Non-calendar,
   and predates the calendar work — `buildTreatmentStyle`'s strip path emits `stripBodyRule()` (a
   neutral body) plus a `::before` accent; something is filling the body with the accent instead.
2. **Fill + By calendar also draws a strip.** Calendar-scoped, so possibly a U12 regression: the
   calendar branch emits the default role rules as a base and then per-calendar rules on top, so a
   strip could leak in if the base is built for the wrong mode, or the observed "strip" may be the
   progress fill taking the default child colour rather than the calendar's.

Investigate together — they may share one cause in how the role base and per-value rules compose.
The maintainer's standing constraint: do not alter non-calendar bar styling as a side effect.

### P2f — Calendar: per-row shading (U13) DROPPED — what a future attempt must solve
Source: `docs/plans/2026-07-19-001-feat-multi-calendar-working-time-plan.md` (U13, R25, AE10). Dropped
2026-07-20 under the unit's own **pre-authorized drop rule** ("destabilizes virtualization → drop,
record the finding, waive AE10, continue"). **AE10 is waived.** Implemented, reviewed, then reverted;
nothing of it remains on `main`.

It was buildable — row geometry *is* reachable (`_tasks[].$y`/`.$h`, the same fields SVAR positions
its own bars from) and the pure geometry was straightforward (9 unit tests, e2e verified AE10 in real
Obsidian). Two defects found in review make the *design* wrong, not the code:

1. **It defeats virtualization.** `_tasks` is the FULL task array; SVAR virtualizes by slicing it
   with `state.area.start`/`.end` (see `Bars.svelte`'s `$rTasks.slice(...)`). An overlay built from
   the whole array is O(all rows × span days) and mounts one node per blocked run per row — tens of
   thousands of un-virtualized nodes at the ~3300-instance scale the perf harness already tracks.
   A future attempt must slice on `area` and re-measure at that scale.
2. **It silently desyncs from the rows it labels.** Row `$y` moves on expand/collapse, sort, filter
   and hide-top-level — all `api.exec` paths internal to SVAR that never touch the plugin's data
   store, so no recompute fires and the tint stays put while the bars move. But a reliable signal
   does exist: `api.getReactiveState()._tasks` is the collapse-aware visible-row set (the plugin
   already subscribes to it for the row count), and `_tasks[].$y`/`.$h` carry per-row geometry — so
   a future attempt can key the overlay off that reactive state rather than a bespoke geometry
   fingerprint or a mutation-path intercept. A tint sitting on the wrong row asserts something false
   about that task's non-working days — worse than no shading at all.

Two lesser findings to carry over: `buildTaskBlocking`'s single-slot memo thrashes when stretch and
row shading are both on (two call sites compute different windows and evict each other every pass —
give row shading its own slot or share one result); and the overlay was appended after `.wx-bars`,
so at equal stacking it painted *above* the bars rather than below.

**Prerequisite for revisiting:** the treatment-channel redesign in
`docs/brainstorms/2026-07-20-date-provenance-and-treatment-channels-requirements.md`. Row shading
would be a fourth surface encoding calendar identity by colour (after bars, columns and markers);
whether it earns that channel is a question that redesign should answer first.

### Migrated from GitHub Issues (2026-09-26)

The four entries below replace GitHub issues #53, #62, #63 and #86–#91, which were moved here and
then deleted from GitHub on 2026-09-26. Older plans still cite those numbers; read each one as the
entry that names it. Every entry was checked against `main` at `51267f37` on the day of the move:
**none of this work has started**. Two epics are folded in:
- **TaskNotes-companion epic (#53)**, plan `docs/plans/2026-06-16-001-feat-tasknotes-companion-gantt-plan.md`.
  Milestones 0–2 (#54–#61) shipped, except U9's read/query surface: the plan scheduled it in
  Milestone 1 and it never shipped. Its remaining work is the agent-parity and Tier-1
  scheduling entries.
- **RFC 9253 dependency epic (#91)**, requirements `docs/brainstorms/2026-06-18-gantt-dependency-types-and-scheduling-requirements.md`.
  M1 read fidelity (#81, #82) and M2 FS authoring (#83–#85) shipped. The chart renders all four
  reltypes and authors FS only. Its remaining milestones are the non-FS-authoring and
  dependency-aware-cascade entries.

### P3 — Agent parity: every controller operation as an Obsidian command and a JS API method (was #62)

Goal (plan `docs/plans/2026-06-16-001-feat-tasknotes-companion-gantt-plan.md` U9, R8–R11): one action layer. Every UI action has a matching Obsidian
command and JS API method that call the same `GanttController` operation. The plugin runs no HTTP
server of its own. In read-only mode every surface refuses mutations: it returns "unsupported" and
writes nothing. The read/query surface was meant to ship first and the mutating surface after the
write path. Tests: command/API/UI parity through the same controller operation; read-only
rejection on every surface; capability and version introspection on the API.

State on 2026-09-26: `src/commands/` and `src/api/` do not exist and the plugin exposes no public
API. The existing commands (release notes, focus task, calendars, source switcher) open views,
pickers or modals, or create and open notes, and none calls a controller operation. A controller exists only per Bases view
(`register.ts` constructs one per view), so the unit first needs a plugin-level route to a
controller. The read-only guard exists inside the controller (`capabilities.write`), but only the
UI reaches it.

### P3 — Tier-1 scheduling engine: parent roll-up and cascade to a fixed point (was #63)

Goal (plan `docs/plans/2026-06-16-001-feat-tasknotes-companion-gantt-plan.md` U10, R12, R13, R15):
- **Roll-up:** a parent's start and end are the min and max over its child **edges**. A
  multi-parent child counts toward every parent.
- **Cascade:** children and dependents shift when a parent or predecessor moves, across the combined
  hierarchy and dependency graph.
- **Convergence:** both run to a fixed point, with a max-iteration ceiling and a DAG-wide cycle
  guard.
- **Persistence:** results go through the controller write path, so a UI drag and an agent-triggered
  cascade converge.
- **Snapshot rules:** the engine's own correlation-tagged writes do not invalidate its snapshot. A
  genuine external change during a run aborts and retries a bounded number of times, and never
  livelocks.

Tests: AE5 (roll-up), AE4 (UI vs agent cascade parity), multi-parent edge iteration, fixed-point
convergence, snapshot abort-retry that ignores self-writes, the livelock bound, and read-only
rejection.

State on 2026-09-26: there is no `src/scheduling/` and no engine. What ships instead is the
**parent drag cascade**: subtree move, ancestor extend and shrink-fit, gated by the per-view
ask/auto/never option `tngantt_parentDateCascade` (`cascadeGate.ts`, `dragCascadeLane.ts`). It is
not a computed roll-up; parents render at their own dates.

**Open maintainer decision** (recorded on the old issues): whether this entry's dependency-cascade
half folds into the dependency-aware engine below (keeping only roll-up here), or stays separate
and runs first. Build one shared engine either way.

### P3 — Non-FS dependency authoring: create FF/SS/SF links and edit reltype and gap (was #86, #87)

Plan `docs/plans/2026-06-20-001-feat-gantt-non-fs-dependency-authoring-plan.md`; requirements R8
and R9 of `docs/brainstorms/2026-06-18-gantt-dependency-types-and-scheduling-requirements.md`.
- **Create (was #86):** map SVAR's start and end drag handles to FINISHTOFINISH, STARTTOSTART and
  STARTTOFINISH, and write the chosen reltype to TaskNotes `blockedBy`.
- **Edit (was #87):** change an existing link's reltype from the Gantt, set or clear its gap, and
  persist it through `blockedBy`. The issue said "lag/lead". The plan's KTD6 narrows this unit to
  lag (≥0) and clear, and exposes lead (a negative gap) only if the TaskNotes round-trip proves
  trivial. Otherwise lead stays the follow-up in "P6 — Dependency authoring residuals".

**Gate:** do not ship before upstream TaskNotes computes blocked state per reltype
(`renatomen/tasknotes#10`, still OPEN on 2026-09-26). Until then TaskNotes treats every edge as
Finish-to-Start.

State on 2026-09-26: authoring is FS-only.
- `classifyLinkCreate` (`cascadeGate.ts`) returns null for any non-`e2s` link.
- The add-link interceptor shows "Only Finish-to-Start links can be created for now."
- `GanttController.addDependency` hard-codes `FINISHTOSTART`.
- Unit tests pin the rejection.
- The data layer already accepts a reltype (`TaskNotesSource.addDependency`), but not a gap.
- There is no link editor and no update-dependency method. The gap is read-only on two render
  paths: the link tooltip shows it, and `renderLinkProduct` (`InstanceExpansion.ts`) converts a
  day-exact ISO duration into SVAR's numeric `lag` on the rendered link. Editing the gap must keep
  both paths in step.

### P3 — Dependency-aware cascade: reltype- and gap-aware engine, drag wiring, violation handling (was #88, #89, #90)

Requirements R10 and R11 of
`docs/brainstorms/2026-06-18-gantt-dependency-types-and-scheduling-requirements.md`. Unlike non-FS authoring, this work does not wait
for `tasknotes#10`: the Gantt's own engine is reltype-aware whatever TaskNotes does.
- **Engine (was #88):** a pure engine. Given the source graph and a moved task, it computes
  dependent reschedules that honour each reltype (FS/FF/SS/SF) and gap. It works over source
  tasks, never render instances, has a cycle guard, and is fully unit-tested with no UI. A
  completed predecessor never holds a dependent back (R11, AE6). Share it with the Tier-1 engine
  above.
- **Drag wiring (was #89):** run the engine on drag and resize commit. The brainstorm's key
  decision: gate it with the **existing** per-view ask/auto/never mode (`tngantt_parentDateCascade`)
  and its confirm modal, not a second control. `never` shows an advisory
  indicator and writes nothing, `auto` enforces, and `ask` confirms and then writes. Persist
  through the write path.
- **Violations (was #90):** when a manual drag breaks a reltype-and-gap constraint, surface it
  under that same gated model. A completed predecessor does not block or gate its dependents
  (cf. TaskNotes issue-1878).

State on 2026-09-26: nothing reschedules along dependency edges. The ask/auto/never option and
`CascadeConfirmModal` exist, but today they govern parent dates only.
Reltype and gap are parsed and rendered, never scheduled by.

## Deferred Codex review threads (2026-07-25 backlog resolution)

Left open deliberately during the Codex-backlog resolution pass — acknowledged, not fixed:

- **Refresh the evaluated-date stylesheet on viewport pan/zoom** (#266, plan-doc thread) — a
  viewport-driven refresh of the calendar shading sheet; acknowledged deferral.

Also deferred to their own units: fetched-bar calendar colour + its shading refresh (#281, U5d),
and the P3 timezone-offset DST-staleness recompute (#297).

### P2g — Calendar editor: availability-block editing
Source: `docs/plans/2026-07-19-001-feat-multi-calendar-working-time-plan.md` (U15). The editor form
edits every calendar field EXCEPT per-pattern `availability` blocks (pattern + hours per block). They
are **preserved** across a save (carried verbatim as `availabilityRaw`) and the form shows a
read-only "edit as markdown" row when present, so nothing is lost — but they are not yet editable in
the form. Deferred to keep the form PR small; add the nested block editor (pattern + hours list per
block) as its own unit. Flagged by Codex during U15 review.

### P2h — Calendar editor: slow `fileManager.renameFile` while the editor is open
Source: `docs/plans/2026-07-19-001-feat-multi-calendar-working-time-plan.md` (U15). Renaming an open
calendar note via `fileManager.renameFile` (backlink rewriting + open custom-view update) is very slow
— it exceeds WebDriver's script timeout in e2e; `vault.rename` is fast. Unsaved edits are already
preserved and the save retargets the new path (the U15 rename fix), so no data is lost, but the rename
itself may stutter for the user. Investigate the setViewState-routing interaction; likely a
`suspendRouting` window around the leaf update. Discovered during U15 review.

### ~~P2i — Calendar-set union preview: availability-only members ignored~~ — RESOLVED 2026-07-22 (day granularity)
Fixed: availability blocks now drive working/non-working **at day granularity** everywhere. A shared
`src/controller/calendar/workingDays.ts` (`workingComplement`) is the single source — a day is working if the
top-level `pattern` OR any availability block covers it — and `calendarDayFacts.blockingFacts`,
`calendarConflicts.dayFacts`, and `calendarShading.collectShadedDates` (the real chart) all read it. So an
availability-only member now blocks its off-days and conflicts correctly, and the previews match the chart.
Block **hours** are still ignored (day-granularity only, by decision — see the bundled, day-granularity calendar decision).

Remaining, deferred: the **hour-granularity** work (sub-day rendering, hourly conflicts, RFC 9253 working-time
lag) waits for Gantt hourly rendering; authoring availability in the form is [[P2g]]; and runtime-invalid
block patterns are still inert (P2b) — a bad block contributes nothing rather than flagging.

### P3 — Status-coloring follow-ups
Source: `docs/plans/2026-06-17-002-feat-gantt-status-coloring-plan.md` (Deferred to Follow-Up Work).
- Live config-change reactivity for status-palette changes (currently read on (re)mount only; no event subscription).
- Completed-status visual treatment beyond color (progress fill / muted / checkmark) — `isCompleted` is exposed but unused.
- Status-driven progress derivation; status legend/filter UI; priority coloring.

### P4 — Progress persistence (gated)
Progress is **read** today (`progressProperty` field mapping + `ganttSync`) but **not written back**.
Gated on a user-configured TaskNotes field mapping for progress.
- Sources: `docs/plans/2026-06-16-001-feat-tasknotes-companion-gantt-plan.md`,
  `docs/plans/2026-06-17-003-feat-gantt-tasknotes-field-mapping-plan.md`.

### P5 — Community plugin-store submission
The scorecard-compliance plan made the repo submission-ready; the actual PR to
`obsidianmd/obsidian-releases` is the separate, still-pending step.
- Source: `docs/plans/2026-06-20-002-chore-plugin-scorecard-compliance-plan.md`.

### P5b — Focus-on-task (search → reveal) — designed, gated on select-first
Crosshair button in the floating control stack **+** a "Gantt: Focus on task…" command → native
Obsidian `FuzzySuggestModal` listing every chart instance (matched **and** extended; search over
**name + path**, show path as secondary). On pick: **expand only the necessary ancestors** → step
the **best-fit zoom ladder** so the bar is fully visible and ≤50% of the chart width → **scroll x+y
into view** → **highlight** (navigation only, no note activation). Date-less/partial tasks
(milestone, no end, unscheduled) are revealed at the **current** zoom centred on `start`.
- **Design decisions (agreed 2026-06-29):** best-fit ladder, *not* continuous zoom; highlight-only
  (no activation); FuzzySuggestModal; dedupe results by source → target the primary instance; entry
  via floating crosshair **+** command-palette command; Lucide `crosshair` icon (not a `wxi-*` font
  icon — those render blank here).
- **Enabling primitive:** `docs/brainstorms/2026-06-29-gantt-bar-click-select-first-requirements.md`
  — once select-first ships, focus reuses "select = highlight without activation" and drops the
  earlier activation-suppression workaround.
- **Pure decision module to plan:** ancestor-chain + best-fit-level selection (`focusController`),
  unit-testable without SVAR/Obsidian. e2e mirrors `gantt-fullscreen.e2e.ts`.
- Source: focus-on-task brainstorm session (2026-06-29).

### Visual assets — the two U1 view-option panels, captured but unlandable (2026-09-20)
The Appearance and Timeline view-option panels were captured for plan
`2026-09-20-002` U1, from the committed `test/vaults/gantt-calendar` fixture, opened
and reviewed by eye — then **removed from the PR** because the peer gate refuses any
diff containing a binary file (see the P1 above). The text corrections landed without
them. Re-add both once that gate is fixed; nothing needs re-deciding, only re-running.

Recipe, measured and working: a gitignored `_local-*` probe drives the Bases toolbar's
view-name button, clicks the active entry's `.bases-toolbar-menu-item-icon` chevron to
open `.bases-toolbar-menu-form.view-config-menu`, expands one `.input-group` by its
`.input-group-header-text`, and takes an **element** screenshot of `.bases-toolbar-menu`
(a whole-window shot times out the renderer). Scope rows to `.input-group-container`,
not `.input-group` — the content is a sibling of the header, not a child. Run it as
`OBSIDIAN_TEST_VAULT="$(pwd)/.wdio-vault" npm run e2e:local -- --spec <spec>`; the
`--spec` flag lifts the `_local-*` exclusion in `test/wdio/wdio.conf.mts`. Name the
files without a theme suffix (`visual-assets.md`: single-theme assets omit it).

### Visual assets — capture for shipped features
These features shipped without a convention-compliant `docs/media/` asset; capture each via
`/tng-demo` against its e2e fixture and drop the pinned `![]()` into the release notes for the
version each shipped in. The capture mechanism is a `_local-*-shots` WDIO spec driving real
Obsidian against the fixture (see `/tng-demo` Step 3). Convention: `docs/conventions/visual-assets.md`.
- **Visual assets — capture for select-first task-bar click (0.1.0-beta.3)** — first click highlights,
  second click / double-click opens. Fixture: `test/specs/gantt-bar-click.e2e.ts`. Source: PR #188.
- **Visual assets — capture for focus-on-task (0.1.0-beta.3)** — crosshair → fuzzy search → expand →
  zoom → scroll → highlight. Fixture: `test/specs/gantt-focus-task.e2e.ts`. Source: PR #189.
  (The earlier #189 PR GIF was catbox-hosted, which the convention now bans.)
- **Visual assets — capture for markdown property cells (0.1.0-beta.8)** — wikilinks as clickable
  internal links, tag values as pills. Fixture: `test/specs/gantt-markdown-cells.e2e.ts`. Source: PR #222.
- **Visual assets — capture for chips list editor (0.1.0-beta.8)** — editing a list cell as removable
  chips with the `[[` suggester; read-mode count badge. Fixture: `gantt-inline-edit.e2e.ts`. Source: PR #236.
- **Visual assets — capture for Time Estimate ⇄ duration sync (0.1.0-beta.8)** — an estimate driving a
  dateless bar's length, and a resize writing the span back. Source: PR #221.
- **Visual assets — capture for working-time calendars (0.1.0-beta.11)** — non-working days shaded
  behind the chart, and a worked-out bar stretching over them. Fixture:
  `test/specs/gantt-calendar-stretch.e2e.ts` (stages exactly that behaviour; the shading-only scene
  is `gantt-calendar-shading.e2e.ts`). Source: PRs #271, #272.
- **Visual assets — capture for calendar items in the timeline (0.1.0-beta.11)** — a recurring task's
  authored row with its occupancy pieces, and the source switcher. Source: PR #386.
- **Visual assets — capture for independent Fill / Strip / Icon channels (0.1.0-beta.11)** — one view
  filled by status while striped by priority. Source: PR #312.
- **Visual assets — capture for the inferred-edge drag prompt (0.1.0-beta.11)** — dragging an
  estimate-derived bar and choosing grow-estimate vs write-dates. Fixture:
  `test/specs/gantt-inferred-drag-write.e2e.ts`. Source: PR #314.
- **Visual assets — RE-CAPTURE the overview and embedded-dashboard shots (TaskNotes 5 glyphs)** —
  `home-reno-overview-{light,dark}.png` and `embedded-dashboard-{light,dark}.png` still show the
  TaskNotes 4 ring/dot icons on bars; captured before the fixture-only rule from a Kitchen Reno
  vault that was never committed. Recapture needs a committed project-shaped fixture (parent task,
  nested phases, dependency arrows, priorities driving strips/icons) — `gantt-dependencies` is a
  dependency skeleton only. Found during the 2026-11-28 media refresh, which landed every other
  stale-and-missing asset.
- **Visual assets — RE-CAPTURE the context-aware legend (0.1.0-beta.11)** — `gantt-legend-right.png`
  and `gantt-legend-bottom.png` are STALE: captured 2026-08-08 (PR #391), they show a "Date border —
  A red border marks a task…" legend row that PRs #402 and #412 retired on 2026-08-10/11. They were
  pulled from the 0.1.0-beta.11 notes for that reason and must not be referenced by any release until
  re-captured. Fixture: `test/specs/gantt-legend.e2e.ts`. The committed bytes stay in place — older
  releases pin to their own tags (`docs/conventions/visual-assets.md`), so a re-capture lands under a
  new filename rather than overwriting these. `website/docs/features/legend.md` now uses the new
  captures `docs/media/gantt-legend-panel-{right,bottom}-{light,dark}.png`.
- **Extract the view-options assembly out of `register.ts` (ranked entry 2)** — `register.ts:1849-1875`
  assembles the registered option set by calling `calendarItemOptionsGroup()` and then mutating it with
  `externalCalendarOptionEntries(...)` / `externalCalendarDegradedEntry()` before returning it beside
  `ganttViewOptions(...)`. `scripts/check-settings-coverage.mjs` (added by `docs/plans/2026-09-20-002`
  U1) must mirror that assembly order from outside, so the two can drift. Extracting it into its own
  module is ranked entry 2's own prescribed remedy ("the ~20 option readers and the calendar/picker
  cluster are clean extract candidates", `docs/reports/2026-08-15-001-maintainability-rediagnosis.md:230`).
  Needs its own unit carrying the full ranked-file contract: ranking citation, touch argument, and a
  Definition of Done stating no ranked-file metric regresses. The coverage script then walks the
  extracted builder instead of re-composing. Until it lands, the parity test's finite input walk is a
  maintainer-accepted residual (2026-09-22): a callback control gated jointly on a mixed field-mapping
  subset and an uneven external-feed count falls between its two walks.
- **Route toolbar persistence through one typed persist port** — the settings-coverage guard's toolbar
  pins (`test/unit/settingsCoverageParity.test.ts`) guard `TOOLBAR_PERSISTED_CONTROLS` against
  `GanttToolbar.svelte` by label, change prop and the `$props()` destructuring, but a source-shape
  test cannot prove the absence of runtime side channels (dynamic imports, globals, storage, DOM
  events). Toolbar completeness is therefore a maintainer-accepted residual (2026-09-22). The
  structural fix: the toolbar persists only through an injected, typed port whose calls are
  enumerable, so the persisted controls are derived rather than pinned. Touches the toolbar's host
  (`GanttContainer.svelte`, a ranked-defect file), so it needs its own unit with the ranked-file
  contract.
- **Visual assets — README still renders the two stale legend PNGs (0.1.0-beta.11)** — `README.md:45`
  references both `gantt-legend-right.png` and `gantt-legend-bottom.png` pinned to `792e961f`, with
  alt text naming the retired *date-border* semantic that #402/#412 removed. The README is out of
  scope for the calendar-documentation campaign (`docs/plans/2026-09-20-002`, § Scope boundaries), so
  its campaign DoD is scoped to `website/docs/**` and `docs/releases/**` and this reference is parked
  here instead. Fix it when the legend is re-captured under its new filenames, above.
- **Docs — `settings/appearance.md` suggests moving a legend that cannot move (P3)** — the
  *Default legend position* section ends "moving it to the other side can seat it again". While the
  legend covers the chart (layout `full`, `legendLayout.ts:40-46`) the Position radiogroup is not
  rendered (`GanttLegend.svelte:113`) and the chart surface is inert, so there is no live move; reopening
  starts on the default again (`reduceLegendSession`). Found by U5's review (`docs/plans/2026-09-20-002`);
  `features/legend.md` does not repeat the claim. Fix: delete the clause, or say to Return and change
  the setting.

---

## Low priority

### P3 — Translate the plugin's interface, the way TaskNotes does (2026-12-08)  → #505

[#505](https://github.com/renatomen/tasknotes-gantt/issues/505) asks for
localisation support: every interface string behind a translation layer, with
Russian (`ru`) and Spanish (`es`) next to English, machine translation accepted
for a first pass. The maintainer parked it on 2026-12-08: backlog only, not now.
When it is picked up, work under #505 rather than opening a new issue.

Follow TaskNotes' approach rather than invent one. TaskNotes runs a plugin-owned
Lingui instance (`@lingui/core`, `src/i18n/I18nService.ts`). Its source catalogues
are gettext PO files under `src/i18n/locales/<lang>/messages.po` (de, en, es, fr,
it, ja, ko, pt, ru, zh), extracted from the source and compiled into the bundle.
Each string carries a context string at the call site. A "UI language" setting defaults to
"System default", which follows Obsidian's own language, falls back to English,
and lists each language by its native name. Translation happens only at the
display boundary: property names, stored values and user labels stay as they
are, which matches this repo's rule that adapters extract raw values and views
format them. Its downloadable language packs are off in ordinary builds; leave
them out here too, since this plugin promises no network access.

Things to settle when this is picked up:
- Inventory who owns each visible string before translating any, because the
  owner decides who translates it: this plugin, the Base (column names stay as
  written), TaskNotes (the menu and editor the Gantt opens), Obsidian (any
  menu left to the host) or SVAR. The inventory covers every surface the
  plugin registers (views, commands, settings, notices, modals), and its
  method belongs to the plan for this work; this list only names the owners.
  Decide whether the Gantt follows TaskNotes' chosen
  language so the two never disagree.
- For the SVAR share: `@svar-ui/core-locales` and `@svar-ui/editor-locales`
  ship es and ru, but the installed `@svar-ui/gantt-locales` 2.8.3 and
  `@svar-ui/grid-locales` ship only en and cn, so those strings would need our
  own catalogue or an upstream contribution.
- Dates keep the system's regional locale for display and entry, as the inline
  editing plan rules (`docs/plans/2026-07-11-001-feat-gantt-inline-cell-editing-plan.md`):
  the interface language translates words, never date order.

Source: TaskNotes `I18N_GUIDE.md` and `docs/development/translations.md`, read on
2026-12-08 at `4d960b20`.

### P3 — The Table width (px) docs still describe the pre-#542 automatic width (2026-12-08)

`website/docs/settings/appearance.md` (Table width (px)) says a blank width
falls back to the first (name) column's width. Since #542 the automatic width
is the rendered columns' combined width, bounded as `resolveInitialGridWidth`
in `src/bases/gridWidthPersist.ts` states, and only a dragged or entered width
is saved.
Found by the cross-model peer review of the 0.1.0-beta.12 notes, which state the
new behavior; the website fix is a separate concern. Take it up with the next
website docs change.

### P6 — Dependency authoring residuals  → nests under the migrated dependency entries (was epic #91); the command half of keyboard/command authoring is also covered by "Agent parity"
- Per-reltype visual styling (color/dash per reltype, beyond anchor geometry). Source:
  `docs/plans/2026-06-18-004-feat-gantt-dependency-read-fidelity-plan.md`.
- Lead (negative gap) support — M3 ships lag only. Source:
  `docs/plans/2026-06-20-001-feat-gantt-non-fs-dependency-authoring-plan.md`.
- Keyboard/command dependency authoring (SVAR authoring is drag-only). Sources:
  `docs/plans/2026-06-19-001-feat-gantt-fs-link-authoring-plan.md`,
  `docs/plans/2026-06-20-001-feat-gantt-non-fs-dependency-authoring-plan.md`.

### P7 — Viewport / grid persistence polish
- Persist user's current zoom as a view setting. Source:
  `docs/plans/2026-06-19-001-fix-gantt-default-scale-plan.md`.
- Persist per-view full-screen default; max-height in rows (vs px); animate full-screen transition.
  Source: `docs/plans/2026-06-21-003-feat-gantt-viewport-sizing-plan.md`.
- True divider min-width guard / tune SVAR's hard-coded 50–800px clamp (frozen-columns alternative).
  Source: `docs/plans/2026-06-18-002-feat-gantt-frozen-columns-and-divider-plan.md`.
- Column sorting persistence. Source:
  `docs/plans/2026-06-18-001-feat-gantt-grid-bases-columns-plan.md`.

### P8 — e2e / CI infra
- The scheduled #161 storm perf case "Show-undated tasks off still bounds evaluation under a noisy
  Base" fails unchanged before and after the maintainability refactor: `fireToggle` reports the
  setting and config changed, but the generated vault then has zero visible bars while the test
  expects at least one. Reproduced against unchanged `main` behavior on 2026-07-30. The
  maintainability campaign deliberately preserved it; promote diagnosis and any fix as a separate
  post-campaign unit rather than folding it into the closeout.
- `vault-as-code verify` does not inspect secret values when a captured TaskNotes `data.json` is
  malformed: extraction retains the raw bytes, generation writes the same bytes, and verification
  swallows the JSON parse failure after the round trip matches. This is nonurgent because the tool
  is manual/local, its private fixture is gitignored, and it is not shipped or CI-invoked. Promote
  a separate post-campaign unit to make extraction and verification fail closed before any fixture
  can be treated as redacted. Source: #354 verifier characterization, 2026-07-30.
- Commit the `vault-as-code` fixture (real frontmatter, secrets redacted) for CI, then wire the #161
  repro in as a gated job. Privacy decision the maintainer flagged as separate. Source:
  `docs/plans/2026-06-28-002-fix-gantt-diff-sync-bulk-reseed-plan.md`.
- Generalize the per-column readiness helper into shared e2e harness utils if other specs hit the
  property-column-header race. Source:
  `docs/plans/2026-06-29-001-fix-gantt-column-sort-e2e-flake-plan.md`.
- `gantt-legend` scale-label virtualization flake: the assertion reads the first `.wx-cell` of the
  last scale row, which can shift by one day-column between checkpoints after zoom plus programmatic
  scroll (`scaleLabel` "2" vs "3", confirmed in PR #543). Make the wait/assertion virtualization-aware
  rather than weakening or re-baselining it. Source:
  `docs/plans/2026-11-28-0036-chore-svar-2-8-bump-plan.md`.
- Recurring-series spine overshoots its host bar at month zoom (peer P2, PR #545): SVAR sizes
  the host to the exclusive boundary end while the occupancy spine percentage is computed from
  the decoded last-day instant (~4.5px on 100px month cells). Reconcile the spine's pixel basis
  with the host's boundary end. Then let `expectOnTheBar` in `test/probe/taskBarsDriver.ts` also
  check the left and right ends of a part; until then the spec for a series does not notice it.
  Source: `docs/plans/2026-11-28-0036-chore-svar-2-8-bump-plan.md`.
- CI `--check` index guard for release-index staleness. Source:
  `docs/plans/2026-06-23-001-feat-community-release-pipeline-plan.md`.
- Generate the in-app "What's New" bundle from release **tags** instead of the working tree, so the
  bundle is correct regardless of which notes files a branch happens to carry (the tags are the
  immutable source of truth). Would make the notes-to-`main`-first discipline belt-and-suspenders
  rather than load-bearing. Source:
  `docs/solutions/workflow-issues/release-notes-belong-on-main-not-release-branches.md`.

### P3 — `mkdocs build --strict` does not check in-page anchors (2026-09-23)
Found by the plan `2026-09-20-002` U6 review. `website/mkdocs.yml`'s `validation:` block sets
`links.absolute_links: warn` but not `links.anchors`, which MkDocs leaves at INFO, so `--strict`
builds green with a broken `page.md#anchor` link. Every docs unit in that campaign links into other
pages by anchor and has checked them by grepping the built site by hand. The reviewer measured the
fix: add `anchors: warn` under `validation.links`; the current tree still builds green, and a
deliberately broken anchor then fails the build. Not taken in U6 because `website/mkdocs.yml` is
outside that unit's files.

---

## Verify before promoting
These may already be shipped — confirm against current code before opening an issue.
- **U8b editor-modal Save/Delete** — code now delegates to TaskNotes' own modal via
  `openTaskEditModal` (`src/bases/taskNotesInteractions.ts`); may already be covered by #61/#71.
  Sources: `docs/plans/2026-06-17-003-feat-gantt-tasknotes-field-mapping-plan.md`, memory `gantt-u8-write-field-asymmetry`.
- **Add-Task-from-Gantt** — the toolbar "Add Task" was deliberately removed in PR #71, deferred until
  the write path matured. Source: `docs/plans/2026-06-17-004-feat-native-tasknotes-edit-interaction-plan.md`.

---

## Parked — revisit only on a trigger
Low-value or condition-gated; kept here so nothing is lost. Not actionable until the trigger fires.
- **Mechanical maintainability gate** — compute churn share and separable-concern
  count in CI instead of manual re-measures. Referenced by STRATEGY.md's
  maintainability metric. **Trigger fired 2026-08-21:** PR #446 grew the rank-1
  file (`src/bases/GanttContainer.svelte`) by a net 678 lines and 37 diagnostic
  call sites with every gate green, while the reliability plan's text had paused
  the trend report. Its churn-in-CI half lands as R8 of plan `2026-08-23-001`
  (the per-PR trend measurement: churn share, ranked-file sizes, at-ceiling
  count, ranked files touched — informs, never fails). The blocking half — a CI
  gate on concern counts — stays parked: concern counts cannot be mechanized
  (they are enumerated by the dated per-session report), and the informs/blocks
  decision (placement is the blocking invariant; size is feedback) and the
  2026-07-30 ruling "file length is not a quality gate" hold. Trigger for the
  remaining half: the trend artifact shows a regression that review missed.
- **Validate upgraded release Actions on the next real release** — confirm checkout/setup,
  provenance attestation, and release publication complete. The pre-upgrade workflow base was
  `e6a2e742cf58d0243cf8c41607a1993f24f3a84a`; PR validation covers the shared build path but cannot
  synthesize the tag-triggered publication sequence.
- **Validate upgraded perf Actions on the next scheduled/manual run** — confirm checkout/setup and
  performance artifact publication complete. The pre-upgrade workflow base was
  `e6a2e742cf58d0243cf8c41607a1993f24f3a84a`; PR validation covers the shared Windows build path but
  does not exercise this production workflow trigger.
- **manifest `minAppVersion` bump** (1.5.0 → 1.10.0+) vs keeping the runtime Bases version guard — `2026-06-16-001`.
- **Controller targeted-refresh → full diff-based update** if remount proves too coarse — `2026-06-16-001`.
- **Per-ancestor selection in extend dialog**; **auto-mode undo notice** — `2026-06-17-005`.
- **`columnSize` × overall grid-pane width** (`tableWidth`) / horizontal-scroll interaction — `2026-06-18-001`.
- **Multi-parent duplicate-bar de-duplication** / hide-top-level-subtasks default decision —
  `2026-06-17-001`, `docs/brainstorms/2026-06-22-gantt-bases-relationship-expansion-and-sorting-requirements.md`.
- **Multi-select rows** (Ctrl/Cmd-toggle and/or Shift-range) for highlighting several tasks at once —
  split out of the select-first click change where Ctrl/Cmd was kept as the new-tab modifier; needs
  a non-conflicting modifier (SVAR has native toggle/range selection) —
  `docs/brainstorms/2026-06-29-gantt-bar-click-select-first-requirements.md`.
- **Re-route value extraction through official `getValue()` API** once Bases Value subclasses are exported — `2026-06-21-001`.
- **Adopt newer Bases capabilities** (formula evaluation, sort config, summary values) — `2026-06-21-001`.
- **SVAR `onScroll` null-property crashes** — re-file upstream only if seen on normal use (not during freeze/rebuild) — `2026-06-24-001`.
- **`metadataCache.on('resolved')` readiness accelerant** + **"Loading relationships…" UX** during the readiness window — `2026-06-28-001`.
- **Collapse-toggle diff churn `untrack()` integration** — pull in only if load-bearing — `2026-06-22-002`.
- **CI job-split for release secret isolation**; **beta-notes lifecycle on promotion** (retain vs delete `-beta.N`) — `2026-06-23-001`.
- **SonarCloud project-key rename** (cosmetic) — `2026-06-20-004`.
- **Full plugin-guidelines code-pattern refactor** (sentence-case UI text); **mobile polish** — `2026-06-20-002`.
- **Dependabot deferred re-evaluations** — vite/svelte-plugin majors (#163), js-yaml 3.x istanbul instance — revisit when upstreams ship non-breaking patched lines — `2026-06-28-003`, `2026-06-29-002`.
- **Update #161 bug report** stale SVAR version refs (2.3.0 → 2.7.0) — `2026-06-25-001` (#161 closed; low value).
- **Tier-2 scheduling** (critical path/chain, capacity); **NLP task entry**; **webhook/calendar recompute triggers** — `2026-06-16-001` (the scope wall of the former TaskNotes-companion epic #53; long-horizon).
- **Visual assets — day-scale before/after** (0.1.0-beta.10, #252): a short before/after (wide vs compact day columns) for the "Day opens at its narrowest columns" change; skipped in the release-notes draft as marginal/subtle, capture with the deferred motion-GIF batch (maximized window).

### Whole-bar move of an inferred task silently materialises the derived edge
Source: the drag-path refactor plan's flow analysis (2026-07-27). Moving the whole
bar of a task with an inferred edge writes both dates and the estimate without the
prompt the resize gesture gets — the modal only covers resizes on the matching
inferred edge. Today's behaviour is pinned by the planner's test table (the refactor
preserves it); whether a move should route through the prompt gate is a product
decision. Wants a maintainer call before any behaviour change.

### Cascades that move a recurring successor create a moved occurrence
Source: `docs/plans/2026-11-26-001-feat-tasknotes-5-0-5-compatibility-plan.md`
(Deferred to Follow-Up Work). Under TaskNotes 4.15 and later, a dependency
cascade or subtree shift that moves a recurring successor writes a moved
occurrence on it — `scheduled` takes the new day, `recurrence_original_date`
keeps the rule day. Shipped releases already do this; whether the Gantt should
skip recurring successors or confirm before moving them is a product question.
Wants a maintainer call before any behavior change.

### Upstream glyph API for TaskNotes status/priority icons
Source: `docs/plans/2026-11-26-001-feat-tasknotes-5-0-5-compatibility-plan.md`
(Deferred to Follow-Up Work), KTD17. TaskNotes does not export its icon rule,
so `src/datasource/taskNotesIconState.ts` copies `statusGlyphState` and
`priorityGlyphState` — a copy that must be re-synced on every upstream change.
A companion glyph API offered upstream through the maintainer's TaskNotes fork
would let the Gantt call TaskNotes' rule instead. Revisit when the fork next
diverges for its own reasons, or when an icon-rule change upstream lands.

### Inferred-edge undo: authorship vs appearance
Source: the inferred-edge drag review. Undoing a shrink-cascade after an
**Estimate and dates** choice restores the pre-drag dates and (now) the pre-drag
estimate — but the pre-drag end of an inferred-end task was *derived*, so writing
it back authors a date that was not authored before. A fully faithful undo would
un-author the edge the choice materialised, which needs a patch path that can
clear a frontmatter field rather than set one. Deliberately deferred: the
alternative (dropping the date silently) is equally a guess, so this wants a
maintainer decision on what "undo" means for a derived edge.

The same applies to the estimate: a task with **no** authored estimate had its edge
derived from the view default, so the undo writes an explicit estimate equal to what
was implicit — the appearance is restored exactly, the authorship is not. Restoring
absence needs a patch path that can *clear* a field (today `applyEstimateWrite`
only writes numbers, and TaskNotes-field clearing semantics are unverified).

## The peer-review gate is roughly 7x the size its purpose needs

Measured on `main` at 018cbb0: **763 lines (473 shell + 290 node), 21 distinct
exit codes, 44 refusal points** — to run a reviewer over a diff, confirm it
actually read it, and record that it happened. Each round costs 9-15 minutes
against 30-45 for a GitHub round trip, so the loop does deliver the feedback
speed it was built for. The question is what the other 660 lines buy.

Sorting the refusals by the threat they answer is the argument:

- **Accident** — the review died, the reviewer never saw the diff, no verdict or
  a hedged one, the tree does not match the commit, HEAD moved. This is the real
  threat for a solo maintainer and it produced few defects, all cheap.
- **Distributed-git correctness** — ancestry, divergence, backwards resets,
  upstream freshness, tracking-remote validation, base-ahead-of-pushed-state.
  **Nearly every defect in this file came from here**: three separate tracking-ref
  corruptions, an inverted exit status that locked out any repo whose remote
  lacks `main`, and two fetch-fallback fail-opens. It defends force-push and
  multi-remote scenarios that a single maintainer with one origin does not have.
- **An adversary who owns the machine** — replace refs, submodule pointer moves,
  `-diff` gitattribute suppression, attestation forging. Unachievable by
  construction; the file's own header concedes that anyone who can set the env
  var can edit the script.

The bug density is empirical evidence, not taste: complexity that answers a
threat outside the system's context is where the defects live. A second signal
points the same way — repeated hand traces of the middle category were wrong,
twice contradicted by the comment sitting directly above the line. Code the
author cannot reason about is too complex whether or not it is correct.

**Proposal: delete rather than extend.** Keep the accident guards, drop the
other two categories, and move what survives into `check-review-receipts.mjs`
where it is natively testable — the shell exists only because `codex` is a CLI.
Estimate: ~100 lines and about six exit codes (review did not run, did not see
the diff, no verdict, tree does not match the commit, HEAD moved, recording
failed).

Deliberately NOT scheduled. It is more work on the tool, and a full session was
already lost to exactly that. The 28 tests in `test/unit/crossModelPeerReview.test.ts`
make the deletion safe whenever it is picked up.

## Peer-wrapper guards still without a test

Source: the clearance review of the wrapper's own suite. The suite pins 28
cases and no vacuous assertion survives mutation, but the wrapper has ~20 exit
codes and these are asserted nowhere. Listed so the gap is a decision rather
than an assumption:

- **exit 16, both directions** — the upstream moving forward past the reviewed
  commit, and the backwards reset a force-push would ride on. The comment
  calling the backwards case an escape the forward check misses is the strongest
  argument for testing it.
- **exit 11** — an explicit base ahead of the last pushed state, the guard
  against narrowing the reviewed range by hand.
- **exit 15** — a worktree already dirty when the review starts (only the
  mid-review sibling, exit 17, is covered).
- **exit 10 on the raw diff**, the capture-not-pipe defence, and the
  binary-hunks half of exit 14.
- **exit 20 as the wrapper reaches it** — `sha256_of` is tested in isolation but
  `digest=${digest_line%% *}` and the empty-digest refusal are not.
- **exits 8, 3, 21, 7, 12, 2**, and `--acknowledge` without `--record`.

Two prompt instructions are also unpinned — "begin your response with that
line" and the VERDICT-line instruction. Deleting either leaves the suite green
because the stub recovers both from elsewhere; the cost is a wasted model call
rather than a false pass, since both fail closed at runtime.

Related: the suite takes ~137s for one file and `sonar.yml` runs it on the
PR-gating path, so it is a candidate for the slow-suite budget. And the stub is
written under `os.tmpdir()` and executed, which a `noexec` /tmp would break
opaquely — not a GitHub runner today.

## Review receipts are not bound to the range they reviewed

Source: PR #419's own review, by both layers and the external reviewer, three
times over. A receipt names the commit that was reviewed. A review covers a
RANGE, and the tip alone cannot say which one.

So a receipt earned for `B..H` also satisfies a push of `H` to a remote sitting
at an earlier `A`, sending `A..B` along unread; and it satisfies a force-push
that discards whatever the remote gained since. Neither needs anything unusual
— another clone pushing while a review runs is enough.

`scripts/check-review-receipts.mjs` already has the missing input in its hand:
`parsePushedRefLines` validates `tokens[3]`, the destination sha git supplies on
the pre-push line, and then discards it. The fix is to record `BASE_SHA` beside
each receipt and, in `check`, refuse a push whose destination is not contained
in the reviewed base. A brand-new ref reports an all-zero destination and needs
`origin/main` as the honest stand-in.

Every base guard in `cross-model-peer-review.sh` is review-time defence around
this gap — the wrapper cannot see the push destination and the gate can. A first
attempt inside the mechanism branch broke 13 tests and could not record at all
in a repo with no upstream, so it wants its own branch and its own plan.

## Peer review reads the live worktree, not the commit

Source: the same review, twice. The wrapper checks worktree cleanliness before
and after Codex runs, but the review is deliberately backgrounded: a tracked
file saved during it and restored before it ends passes both checks, and the
receipt then blesses a verdict formed on content the reviewed commit does not
contain.

Running `codex exec` from a `git worktree add` pinned to the reviewed sha closes
it structurally — the tree cannot disagree with the commit if it IS the commit —
and deletes the whole dirty-check apparatus along with it, plus the residual
that a stray untracked file can reach the reviewer as context.

## Smaller accepted findings on the peer wrapper

All from PR #419, accepted rather than fixed so the review loop could terminate:

- ~~**Sentinel entropy is 15 bits** / **`.peer-review-diff.tmp` is not
  gitignored and its path is fixed**~~ — consolidated 2026-08-25 into the
  "Peer-gate hardening" entry below, which carries the current state: the
  staging files ARE gitignored now, while the fixed paths and the 15-bit
  sentinel remain open and parked there. Promote only that entry.
- ~~**`branch.<name>.remote = "."`**~~ — fixed: `tracking_remote` now accepts
  only a configured remote NAME, and `default_base` accepts an upstream only
  when it resolves under `refs/remotes/`. Left here as the record of what the
  first attempt got wrong: it refused the value at the FETCH, while the base is
  chosen in `default_base`, so the defect survived its own fix.
- **The refresh guarantees `main`, but `default_base` prefers `@{upstream}`.**
  So on a branch that HAS a remote-tracking upstream, the ref actually consumed
  is not the one the by-name fetch guaranteed fresh — a narrowed
  `remote.<name>.fetch` that excludes it leaves the same staleness the by-name
  fetch was added to close, one ref over. Re-fetch the resolved upstream by name
  too, with the same treatment: failure with a surviving local copy is a refusal.
- **`base_ref` is resolved twice per run**, once by `refresh_upstream` and once
  by `default_base`. With `fetch.prune` and the upstream branch deleted on the
  remote mid-run, the ref that was refreshed and the ref the base is read from
  can differ — the invariant the resolution was unified to establish. Resolve it
  once at top level and thread it through both.
- **The `sha256_of` fallback is tested in isolation, not through the recording
  path.** Codex proved it: reverting the wrapper's call site to a bare
  `sha256sum` leaves all tests green, because on Linux and Windows the
  end-to-end acknowledgement uses `sha256sum` while the direct tests exercise an
  orphaned helper — so a macOS acknowledgement could exit 20 again unnoticed.
  The honest test runs an acknowledged-findings flow with `sha256sum` absent,
  which needs a shim directory of real executables (git, node, shasum) plus
  spawning bash by absolute path, since `/usr/bin` holds both bash and
  sha256sum. Recorded rather than fixed because the fallback only matters on a
  platform nobody here develops on — the unbounded class by this repo's own
  rule.
- **Recording now needs the network** on branches that were previously
  offline-safe. The refusal is right, but it is a NEW exit 19 on that path, not
  a pre-existing one, and an offline maintainer who cannot push is the road to
  `--no-verify`. Either make the trade explicit or record a stale-base marker in
  the receipt instead of leaving an invisible bypass as the only way through.

## Accepted gate findings from PR #420's final-gate review (2026-08-14)

Recorded per the stopping rule in
`docs/solutions/workflow-issues/bound-work-on-the-review-tool-itself.md`;
both threads were resolved on the PR with this destination named. Neither
breaks the everyday path.

- **Layer-1 acknowledgements are recorded clean-shaped in practice.** The
  receipts script parses `--acknowledged <digest>` generically for any layer,
  and the start-up text and the hook's refusal both give that form for a P2
  left open, but no wrapper computes a layer-1 digest or checks that the flag
  was used — so an accepted layer-1 finding can still be recorded as what
  `acknowledgedFindings()` reads as clean, and later pushes will not announce
  it. In practice layer-1 findings have been fixed, not acknowledged. Fix
  belongs to any future scheduled gate work, not a side quest.
- **The peer wrapper's `[out-file]` accepts unprotected in-repo paths.** Only
  three root-level gitignore patterns guard review outputs; a legal path like
  `notes/codex.md` could be staged by a bulk add and then wedge later reviews
  at the final worktree check. The documented default (mktemp, outside the
  repo) and the stage-explicit-paths rule guard the everyday path.

## Candidate ratchet — import-boundary lint gate (parked; adopt on trigger)

A dependency-cruiser-class check enforcing module boundaries (e.g. views never
import the data layer directly) — "mechanism, not memory" for the layering the
governing docs now name. Deliberately NOT built with the docs port (no new
enforcement mechanisms shipped with it). **First instance landing:** the
lifecycle-capture placement boundary — the ranked junction files may not import
the debug-log module's lifecycle-capture names, or the seam module's non-public
names, in any import form — lands as R4 of plan `2026-08-23-001` (U2), expressed
with ESLint core `no-restricted-imports` + `no-restricted-syntax` in
registry-derived per-file overrides, no new script or plugin. The broader
candidate here — views never import the data layer — stays parked with its
existing **trigger:** adopt when the maintainability campaign's extractions
define stable module boundaries worth mechanically enforcing — likely after the
GanttController/register.ts slices.

## Per-calendar diagnostics are recorded but never surfaced

Found by the governing-docs port's peer review tracing the degradation
posture: `schema.ts` records diagnostics for dropped entries and unknown
timezones, but `resolveCalendars.ts` promotes only calendar-SET diagnostics to
resolved flags — a linked calendar with `timezone: Mars/Phobos` stays valid
with the timezone silently removed and the user never sees a flag. Product
defect candidate: propagate `calendar.definition.diagnostics` into resolved
flags. The architecture record documents this as a tracked gap against its
degradation posture.

## BasesDataAdapter still display-formats — adapter/view boundary lag

`BasesDataAdapter.ts` formats dates/booleans/arrays in
`convertGroupKeyToString` and returns display-formatted values from
`extractPropertyValue` — violating the adapters-extract/views-format boundary
the architecture record names as the norm. Queue as an extraction candidate in
the maintainability campaign (the file is already on the >500-line list);
fix by extract-and-test, moving display transforms to the view layer.

## Label-only edits are invisible to the entry signature (stale task names)

Found by the governing-docs port's exhaustive claim sweep: `BasesSource.ts`
builds the task label from `mappings.textProperty` (also used by
`sortKeyMapping.ts`), but `entrySignature.ts`'s `watchedMappingValues` never
includes it. With the title role mapped to a `note.*` frontmatter property,
editing only that property leaves the signature unchanged, the #161 gate
reuses cached tasks, and the bar/grid label stays stale until some other
watched field or the entry set changes. (`mappingSignatureTag` catches
re-mapping the role; the value edit is what is invisible.) Fix shape: add
`viewMappings.textProperty` to `watchedMappingValues`. Sibling nit for the
same entry: `progressProperty` is watched only on the view side, unlike
start/end/status/priority/calendar which watch view+resolved pairs.

## Calendar colour accepts values RFC 7986 COLOR does not permit

Found by the governing-docs follow-up review: the persisted calendar `color`
field maps to RFC 7986 `COLOR` per `docs/architecture/calendar-rfc-mapping.md`,
but RFC 7986 §5.9 requires a CSS3 colour NAME while the schema accepts any
non-empty string and `rfcMapping.ts` copies it verbatim — so every accepted
value that is not a CSS3 name (hex like `#2a9d8f`, functional forms like
`rgb()`/`rgba()`/`hsl()`/`hsla()`, anything else) round-trips as a
nonconforming COLOR value. Decide: constrain input to CSS3 names, or record
the any-string acceptance as a documented deviation in the mapping doc — a nearest-name mapping is off the table because it rewrites the stored
value irreversibly, which principle 6 forbids for stores. Until decided, the
mapping doc's lossless claim carries this known exception.

## Refine the unset-role resolution wording by role class

Acknowledged peer finding (receipt d6a20e99a4bb, PR #423): the glossary and
principle 1 state unset-role resolution as date/status-priority/standalone
cases, but some roles resolve without property mappings at all — name falls
back to `file.basename` (already tolerated in the same paragraph), progress
can derive from checklist computation, parents from project edges. If the
sentence family keeps attracting precision findings, restate it as a
per-role-class table instead of prose qualifiers.

## Mechanize the session-cadence guard

`docs/engineering/practices.md` § Session cadence is deliberately unmechanized:
repo gates cannot observe session identity, so the one-merge-per-session rule
is enforced by transcript inspection. Candidate mechanisms if it starts losing
to momentum: stamp a session identifier into the review-receipt metadata and
have the receipt checker refuse a second same-session merge receipt, or a
merge-time check comparing the receipt's session stamp against the last merged
one. Search the installed toolchain before building anything.

## Community-store submission — the distribution milestone, parked

The submission gate lives at
`docs/releases/obsidian-submission-checklist.md`: the must-pass code-rule
audit, the obsidian-releases listing prerequisites, and the open
confirmations. Parked until the maintainer schedules the submission. Known
state at parking time: the code-rule audit is dated **2026-06-20 and is
STALE** — it predates the maintainability campaign and every major merge
since, so it must be re-run before listing; the `minAppVersion` (`1.10.0`)
confirmation is still open. (The checklist's README-screenshot item was
stale — README.md already embeds Gantt screenshots; ticked 2026-08-16.)
The strategy track "Grow the standalone side" should point at this entry
when STRATEGY.md's tracks are next amended (maintainer-approved edit). When
picked up, promote to a GitHub issue and delete this entry.

## Scheduled perf job red since 2026-07-13: Show-undated storm chart-alive assertion

Discovered during U3 of the test-tree typecheck plan (2026-08-17): the weekly
`perf.yml` full-stack job has concluded `failure` on every run since at least
2026-07-13, and the 2026-08-10 run's log (SHA `2af3648`, predating the U3
branch) fails on exactly one test — `gantt-resultset-storm.perf.e2e.ts:248`,
"a Show-undated toggle does NOT ignite a re-render storm (#161 U5)", where the
post-toggle chart-alive check `expect(bars).toBeGreaterThan(0)` receives 0.
Reproduced locally at the U3 tip: deterministic (fails on same-SHA rerun, so
NOT the never-became-ready flake class), while the Hide-top twin test in the
same file and the fullstack spec's own storm test both pass. The recompute
bound itself passes — the chart renders zero bars after the Show-undated
toggle at storm scale, which may be a real presentation-layer regression of
the #161 U5 contract or a stale spec expectation. Diagnosis was out of scope
for U3 (pre-existing on main, unrelated to type repair). When picked up,
promote to a GitHub issue and delete this entry.

## Peer-gate hardening: per-run staging paths and a stronger read receipt

Two acknowledged findings from PR #454's cross-model peer review of the
staging-pattern learning, parked by maintainer call on 2026-08-25 (campaign
focus: finish the quality campaigns and return to feature work). Both are
deliberate-evasion or concurrent-operation residuals outside the gate's
operating model of a single maintainer running one review at a time:
(1) `scripts/cross-model-peer-review.sh` stages the reviewed diff and trend
block at fixed paths, so two overlapping invocations in one checkout could
cross-stamp — fix is per-run unique staging paths with an overlapping-run
regression test; (2) the diff-read sentinel uses bash `$RANDOM` (15 bits)
and is accepted anywhere in the reviewer's output — fix is a high-entropy
token and first-nonblank-line enforcement. The staging-pattern learning in
`docs/solutions/tooling-decisions/stage-peer-review-content-as-data-files.md`
records both at their honest strength. When picked up, promote to a GitHub
issue and delete this entry.

## Mechanize the trend block's path to the hosted reviewer as a CI-posted comment

Maintainer-settled on 2026-08-25: the hosted PR reviewer can read PR
comments when its instruction text explicitly directs it to, so the
author-paste ritual (copy the pre-push hook's trend print into the PR body)
can be replaced by mechanism. Implementation when picked up: the required
`build` job already publishes the trend output as an artifact; a separate
trusted `workflow_run`-triggered workflow posts it as the PR comment —
granting `pull-requests: write` on the build job itself would 403 on fork
and Dependabot PRs, whose `pull_request` runs get a read-only token, so the
artifact-then-publisher split is the shape GitHub documents for this
pattern. The privileged publisher must not republish PR-produced values:
it recomputes the trend with the default branch's script and registry
against the merge-base of the PR's head with main, and the head — the same
merge-base the CI trend step and the peer wrapper already compute, since a
tip-of-base two-dot range would misreport ranked-file deltas once main
advances past the branch point (and the same trusted-side rule the peer
wrapper's staging already applies), treating the PR-run artifact as a
presence signal at most. Ordering matters: a hosted review requested
before the publisher posts would settle without the trend context, so the
paste ritual retires only when the workflow guarantees the comment exists
before the review is solicited — solicit after the publisher completes, or
retrigger the review on publication. The AGENTS.md review-guidelines line that names
"the author's PR-body paste" as the hosted gate's trend source changes to
name the CI-posted comment, with an explicit read-the-trend-comment
direction for the hosted reviewer; the pre-push print stays for the human
author. Until then the paste ritual stands. When picked up, promote to a
GitHub issue and delete this entry.

## Campaign method: add a testability-pressure input to the maintainability ranking (2026-08-27)

From the Modern Software Engineering alignment audit (docs/reports/2026-08-27-001-farley-alignment-audit.md): the ranking
(churn × concerns × complexity pressure) lacks the book's primary early quality signal —
how hard a file is to test. The repo already names the proxy (principle 5: a behavior
reachable only through a >5-minute loop is a design defect): count behaviors per ranked
file provable only at the e2e tier. This scores relocation slices as zero-design-gain and
weld extractions (the `initGantt` closure set, diff-sync coordination) as the high-value
ones. Needs a maintainer ruling at the next re-measure.
Source: docs/plans/2026-08-27-001-refactor-ganttcontainer-style-extraction-plan.md (U2).

## Campaign method: tie one trend-report success claim to an outcome class (2026-08-27)

Same audit (docs/reports/2026-08-27-001-farley-alignment-audit.md): trend reports claim success via structural deltas (line counts, concern
counts, at-ceiling counts). The book's yardstick is stability/throughput — tie at least
one claim per future trend report to an outcome class: incident cost, measured flake
instances, or false-greens surfaced. Needs a maintainer ruling at the next re-measure.
Source: docs/plans/2026-08-27-001-refactor-ganttcontainer-style-extraction-plan.md (U2).

### P2 — Nothing compiles the TypeScript in `docs/solutions/`, so a durable learning can rot silently (2026-09-05)
Raised by two independent reviewers while reviewing the nominal-branding learning. That document's
central claims rest on two self-contained programs that were compiled by hand at TS 5.9.2 and are
not compiled by anything again. A TypeScript release that changed assertion comparability, or the
`null & object` reduction, would falsify the document with no build signal — and the same review
found a quoted source comment that had already drifted out of step with the file it quotes, caught
by a reader rather than by a mechanism. The repo's rule of the house is mechanism, not memory, and
this is an invariant with no guard.

Parked rather than built here under the standing ruling that code and bug fixes outrank tooling
unless the harness is the measured bottleneck; it is not. Whoever takes it should extract every
fenced `ts` block under `docs/solutions/` and typecheck it, treating a block's `@ts-expect-error`
directives as part of the assertion — and should decide whether quoted source snippets are worth
pinning to their files at the same time.

### P1 — Replace the type-level assertion tower with declaration assignability (2026-09-05)
Nine successive reviews found the same defect in `src/bases/ganttRenderContract.ts`, each inside
the fix for the one before: a guard that used `extends` where it meant equality, then a self-test
checking one direction, then helpers accepting `never`, then `boolean`/`unknown`/`any`, then an
unobserved `IsExactly`, then a tuple accepting an `any` answer, then a one-token widening of
`AssertTrue` that disabled every assertion then in the file, then `Exact` accepting `any` operands, and finally
an answer matrix that pinned every case but the empty type. Every level now self-detects under
mutation.

**Corrected 2026-09-05:** this entry previously said eight levels and repeated a reviewer's finding
that there was no ninth inside the tower. A later round in the same session found one — the matrix
gap above — so that closing claim was falsified and is withdrawn. The separate coverage finding of
the same session (a contract key with no fabricate case) is not a tower level and is not counted
here. The entry is left with its correction visible rather than silently renumbered, because a
confident closing claim disproven by later work is the exact failure this entry exists to remove.

The measured alternative asserts with the compiler's own assignability check on DECLARED VALUES
rather than by computing a boolean and asserting the boolean:

**Derive this set, do not copy it.** Two review rounds each found a different missing member of a
block I had twice called complete — first `UnbrandedException`, then `keyof GanttData` — which is the
evidence that an enumerated list is the wrong shape for this, exactly as
`workflow-issues/state-the-rule-derive-the-list` says. The procedure, which is what actually binds:

> For each declaration, take the EVALUATED type on each side — what that side actually resolves to,
> not every name spelled inside it. `keyof GanttData` is one operand, a key union; so is
> `InterchangeableFieldPairs<InterchangeabilityProbe>`, a tuple. The names within a type expression
> are not separate operands, because the declaration asserts nothing about them individually; they
> reach the assertion only through the type they evaluate to, and guarding a name whose evaluated
> form is an object is what would break the healthy build. Choose each sentinel by the kind of that
> evaluated type — `0 &` for a union of string literals, `null &` for a tuple. Each evaluated
> operand needs its own sentinel declaration, unless that side's
> expected type is `never`, which rejects the escape-hatch type unaided. That exemption is only from
> the sentinel: an expected `never` is SILENT on an operand that has collapsed to `never`, since the
> declaration then reads `never = never` — measured — so anything whose contract an always-empty
> implementation would violate still needs a positive probe naming something it must contain. A name
> can resolve to something other than what you read; a literal written in place cannot, and is the
> only exemption.

The block below is that procedure applied to the operands present today, compiled against the real
module at TS 5.9.2 — silent on the healthy build, with a planted canary confirming the build was
being checked. If the implementation adds, renames, or re-sites an operand, re-run the procedure
rather than pattern-matching against these names.

```ts
// The coverage assertion, both directions. Neither direction alone is enough: one accepts a
// derived set that is a strict subset, the other accepts a listed name that is no key at all.
const _derivedIsListed: UnbrandedException = null as unknown as UnbrandedInputFields;
const _listedIsDerived: UnbrandedInputFields = null as unknown as UnbrandedException;
// Both operands are type NAMES, so both carry a sentinel. Omitting either one leaves that side
// free to degenerate with all the mutual assignments still compiling.
const _derivationIsNotAny: never = null as unknown as (0 & UnbrandedInputFields);
const _exceptionIsNotAny: never = null as unknown as (0 & UnbrandedException);
// Neither the mutual pair nor either sentinel sees BOTH sets collapsing to the empty type: the
// assignments read `never = never` and each `0 & never` is already empty. A positive witness is the
// only thing that fires there — measured — and this pair is required to be non-empty, so the rule
// stated above for the key union applies here too.
const _exceptionIsNonEmpty: UnbrandedException = null as unknown as 'instances';

// No sentinel here, and this is the one real exception: an expectation of the empty type admits
// nothing, so it rejects a degenerate operand unaided.
const _noPairs: never = null as unknown as InterchangeableFieldPairs<RenderContractInput>;

// The pair derivation still needs a positive probe, and the key union still needs a
// non-emptiness check; both currently go through `IsExactly`, so both need a declaration
// form too or deleting it takes them with it.
const _probeFindsThePair: ['wide', 'narrow'] =
  null as unknown as InterchangeableFieldPairs<InterchangeabilityProbe>;
const _pairIsThatProbe: InterchangeableFieldPairs<InterchangeabilityProbe> =
  null as unknown as ['wide', 'narrow'];
// `null &`, not `0 &`: the operand is a tuple, and `0 &` does not reduce for one, so that
// sentinel would fail on the healthy build. Pick the sentinel by the operand's kind.
const _pairProbeIsNotAny: never =
  null as unknown as (null & InterchangeableFieldPairs<InterchangeabilityProbe>);

const _namedKeysAreContractFields: keyof GanttData = null as unknown as NamedContractKeys;
// `GanttData` is a name too, and it is the container on the EXPECTED side. Without this, widening
// it leaves the subset check, the witness and the key-union sentinel all green while the declared
// contract has gone: `keyof` of a degenerate container is `string | number | symbol`, which admits
// every key rather than none.
const _contractKeysAreNotAny: never = null as unknown as (0 & keyof GanttData);
// A witness, not a tautology: `NamedContractKeys = NamedContractKeys` compiles even when both
// sides are `never`, so the check has to name a key it must contain.
const _namedKeysAreNonEmpty: NamedContractKeys = null as unknown as 'links';
// The subset check and the witness both accept a degenerate operand, so this one is needed too.
const _namedKeysAreNotAny: never = null as unknown as (0 & NamedContractKeys);

// Referencing every declaration is what makes DELETING one an error. This array is itself a
// hand-maintained list, so it catches deletion of what it names and CANNOT force a new guard to be
// listed — that needs a check over the source, filed separately, not another declaration.
// Measured: without this,
// removing a guard leaves typecheck and lint green, because the declarations are unreferenced,
// `noUnusedLocals` is off and the lint config ignores `_`-prefixed names; with it, the same
// deletion is `TS2304: Cannot find name`. The anchor is part of the guard, not decoration.
// NOT exported. Every element is `null` at runtime while its inferred type says otherwise, so an
// exported anchor hands a consumer a lying type. Module-private is measured to work identically:
// silent on the healthy build, `TS2304` when a guard is removed.
const _guardAnchor = [
  _derivedIsListed, _listedIsDerived, _derivationIsNotAny, _exceptionIsNotAny,
  _exceptionIsNonEmpty,
  _noPairs, _probeFindsThePair, _pairIsThatProbe, _pairProbeIsNotAny,
  _namedKeysAreContractFields, _contractKeysAreNotAny, _namedKeysAreNonEmpty,
  _namedKeysAreNotAny,
];
```

`UnbrandedException` is the exception union, which is inlined in the guard today and would have to
be lifted to a named alias first.

The escape-hatch rejections above replace `IsAny`, which comes out with the rest. Keeping it would
leave one computed checker standing with nothing observing it — weaken it to a constant and the guard
is green while broken, which is the whole defect this entry exists to remove. The declaration form
asserts instead that the operand intersected with a disjoint sentinel is empty.

One of these per named operand, not one in total.

Residual risk, stated rather than claimed away. Deletion is caught only because of the anchor: on
its own a declaration is unreferenced, and removing it leaves the build green — measured, and the
reason the anchor is in the block. The anchor is a hand-maintained list and so cannot force a NEW
guard to be anchored: add one without listing it and the build stays green, and deleting it later
stays green too. That is the same list-is-not-a-rule failure this entry is built to avoid, and it is
not fixable with another declaration, because it is a property of the source rather than of any type.
It is filed as its own unit below.

Two further residues, named rather than patched, because each would add another hand-kept list. A
whole-tuple sentinel does not reach INSIDE the tuple, so a probe whose element degenerates passes;
per-element guards would be a list of elements. And the anchor changes the cost of removing a guard
rather than preventing it: with the anchor in place, deleting one takes three edits (the guard, the
anchor entry, and whatever the guard protected) instead of two, which is friction and not a barrier.
Neither is closable by a declaration; both need a check over the source, and what any such check
actually covers is for whoever builds it to measure rather than for this entry to promise. Weakening is not caught at all, because a sentinel declaration is
still a computed type expression —
changing the sentinel `0` to `never` leaves the healthy build green, and then a degenerated operand
satisfies `never & any` against a `never` target. That is the same deletion/weakening split the
learning records: declarations buy observability, not immunity. The mutation coverage is what closes
it, so re-run each sentinel's own mutation whenever one is edited. Each declaration above has two sides, and a
guard on one says nothing about the other: measured, if `UnbrandedException` degenerates instead,
both mutual assignments AND `_derivationIsNotAny` compile, and a removed brand goes undetected —
the same false-green by a different door. The rule, rather than the list: **every operand that is a
TYPE NAME carries its own sentinel-disjointness guard**, because the intersection tests exactly the operand it
names and nothing else.

Called a sentinel-disjointness guard, because that is what it tests: whether the operand still
intersects the sentinel to nothing. It rejects the escape-hatch type and the top type alike — with
an operand of the top type the intersection reduces to the sentinel itself, which is not empty —
and it does NOT detect emptiness, since an operand collapsed to the empty type intersects to empty
and passes. Rejecting
the escape-hatch type and proving a set still has members are two obligations, and this mechanism
discharges only the first — so an operand that must contain something needs a witness declaration
as well, naming a member it cannot lose. Name, not "computed" — the distinction that matters is whether the operand
can resolve to something other than what you read, and a hand-written union like the exception set
can, because someone can redefine it. Only a literal written in place is exempt, since there is
nothing to resolve.

Two things the rule does not excuse you from checking, both measured:

- **Guard the computed side, not the literal one.** For the pair probe that is
  `InterchangeableFieldPairs<InterchangeabilityProbe>`, never the expected tuple written beside it —
  a literal cannot degenerate, and a guard on it is silent while the derivation is `any`.
- **The sentinel must be disjoint from the operand's own kind.** `0 &` works for a union of string
  literals and is WRONG for a tuple: `0 & ['wide','narrow']` does not reduce, so that guard fails on
  the healthy build. Use `null &` for the tuple operands here. Pick the sentinel by what the
  operand is, then confirm the guard is silent on the healthy type before trusting it to speak on a
  degenerate one. **Object-valued operands are out of scope for this entry.** The guard set has
  none, and three attempts to specify a recipe for one were each measured false-green by the next
  review: a witness instead of the sentinel reopens the escape-hatch case; witness plus sentinel
  misses a dropped optional member, since an optional property is satisfiable by absence; the
  object and key-set assignability pairs together still miss a property whose value type
  degenerates. Two facts are worth keeping for whoever meets a real one. The sentinel does not
  apply: `0 & { ... }` does not reduce to the empty type, so that declaration fails on the HEALTHY
  build — which is why the procedure above is written for operands that are unions or tuples.
  And mutual assignability is the wrong primitive on objects for the reason just given. Design that
  case against a real operand, and measure it, rather than extending this recipe to it.

For a union of string-literal keys the intersection is `never` and the declaration holds; if the
derivation degenerates to `any` the intersection is `any`, which is not assignable to `never`, and
it fails. Measured. Mutual assignability alone does NOT supply this: if `UnbrandedInputFields` degenerates to `any`, both assignments
compile, because `any` is assignable in both directions. The `never` declaration protects only the
pairs derivation — which is why the `any` rejection above is needed, and why it is written as a
declaration. With `_derivationIsNotAny` in place, `IsAny` goes with everything else: keeping it
would leave one computed checker standing that nothing observes, which is the defect this entry
exists to remove. Delete `AssertTrue`, `IsExactly`, `Exact`, the tuple AND `IsAny`.

**Measured, 2026-09-05, TS 5.9.2 under the project `tsconfig`.** The guard set above was compiled
rather than reasoned about: a copy of the module with these declarations appended, mutated one axis
at a time. On the healthy build every declaration in the block is silent — including `null &` on the tuple
operand and `0 &` on the unions — while a planted `const _canary: number = "s"` errors, so the
silence is the guards holding and not the compiler idling. Each mutation then fired exactly the
declarations naming the operand it degenerated, and no others: the derivation degenerated to the escape-hatch type fired
`_derivationIsNotAny`; the exception union degenerated fired `_exceptionIsNotAny`; a removed brand
fired `_derivedIsListed`; the pair derivation degenerated fired `_noPairs` and `_pairProbeIsNotAny`;
the CONTAINER widened — `GanttData` itself, not its key union — fired `_contractKeysAreNotAny`, which
is the guard whose absence the review found.
The surviving tower fired on all of those EXCEPT the container widening, where it is silent:
`[NamedContractKeys] extends [keyof GanttData]` holds when the container is the escape-hatch type,
because `keyof` of it admits every key, and the non-emptiness assertion is unaffected. So the
replacement gives up no coverage and `_contractKeysAreNotAny` adds some — measured, not inferred.

Two limits on that result, both worth carrying into the implementation. The mutations exercised the
operands this guard set actually has, which are unions of string-literal keys and one tuple; the
object-operand case was measured separately, against a synthetic pair rather than a real operand,
and is the reason that case is scoped OUT above rather than given a recipe. And a passing declaration set is not the same as a deleted tower: removing
`AssertTrue`, `IsExactly`, `Exact` and `IsAny` is the change this entry asks for, and the measurement
covers only that the declarations catch what the tower caught, not that nothing else read them.

Every right-hand side must be a concrete expression, not a `declare const` binding. TypeScript erases
the declaration but emits the initialized constant, so `declare const x: T;` followed by
`const _a: U = x;` compiles and then throws `ReferenceError: x is not defined` the moment the module
is imported. Verified by reading the emitted JavaScript: the declared form emits
`export const _derivedIsListed = derivedUnbranded;`, the form above emits `= null`. A
typecheck-only `.d.ts` would also work, at the cost of splitting the guard from what it guards.

Measured RED for a removed brand, a stale exception name, an interchangeable pair, a derivation
degenerated to `never`, and one degenerated to all keys — and the `never` declaration rejects
`any` for free. What it deletes is listed once, above; this paragraph does not restate it, because a
second copy of that list is how the entry contradicted itself before. The reason it is safe to
delete them: every level of the tower stops existing, because
those levels existed only to reject a degenerate ANSWER and a variable declaration has no answer to
degenerate. It also produces actionable error text instead of "Type 'false' does not satisfy the
constraint 'true'".

Explicitly NOT the jest-plus-`tsc` mutation harness first proposed: that is a second mechanism for
what the `@ts-expect-error` cases already do (principle 4), costs a compiler subprocess per
mutation, and its mutation set would be a hand-kept list — reintroducing "a list is not a rule"
at the layer meant to end the regress.

What remains is stated once, above, with the anchor — this paragraph does not restate it, because a
second copy of a claim that later changes is exactly how this entry contradicted itself twice. One
fact belongs here and nowhere else: only `NamedContractKeys` is load-bearing on production code
today, so every other guard protects the contract rather than the shipped output.


### P2 — Enforce guard-anchor coverage with a lint rule, not a hand-kept array (2026-09-06)

Filed out of the entry above, where it cannot be solved. That entry's guard block ends with an
`_guardAnchor` array referencing every guard declaration, which is what makes DELETING a guard an
error (`TS2304`) instead of a silent green build — measured both ways. But the array is a
hand-maintained list of its own members, so it cannot force a NEW guard to be anchored: add a
declaration and forget the array, and typecheck and lint both stay green, because `noUnusedLocals` is
off and the lint config ignores `_`-prefixed names. The guard is then deletable in silence, which is
the failure the anchor exists to prevent.

This is not fixable with another type-level declaration, and three attempts to fix that class inside
the type system each produced a new hand-kept list. The property being checked — "every guard
declaration in this file appears in the anchor" — is a property of the SOURCE, not of any type the
compiler can express, so it needs a mechanism that reads the source.

The unit: a file-scoped ESLint rule over the guard module that fails when a `const` matching the
guard shape is not referenced by the anchor array. Derive both sets from the AST rather than listing
names, so a new guard is covered without editing the rule; a rule with its own member list would
reproduce the defect one layer up. Verify by mutation, not by the rule passing: add an unanchored
guard and confirm the rule fails, then anchor it and confirm the rule passes, and confirm the rule
stays silent on the healthy file.

Scope, stated because the entry above previously overstated it: this unit closes anchor OMISSION and
nothing else. It does not detect a guard deleted together with its anchor entry, a sentinel weakened
in place (`0` to `never` stays green, and a later degenerated operand satisfies `never & any`), or a
tuple whose element degenerates. Those need their own mechanisms and their own mutation cases; do not
read this unit as covering them.

Depends on the entry above being implemented, since there is no anchor to check until then.

### P1 — A nested boolean swap in the render-contract wiring compiles and passes (2026-09-05)
Pre-existing on `main`; the fields arrived with PR #480 and this is not a regression from the
branding work. Found by the cross-model peer while reviewing that branch.

`RenderContractInput` carries `calendarItems: { showRecurring: boolean }` and
`externalCalendars: { enabled: boolean; representativeColor: string | null }`. The two enclosing
object types differ, so the pairwise interchangeability guard correctly reports `never` — but the
guard is top-level only, and the two LEAF booleans are interchangeable. Swapping the values assigned
to them in `src/bases/register.ts` is a clean compile AND a green unit suite: measured, zero
typecheck diagnostics and 21/21 passing. With recurring enabled and external calendars disabled,
the legend then receives the opposite state and selects external-event treatment.

Two reasons nothing catches it. The brands protect top-level fields, and a value nested one level
down is outside the derivation — a limit the branding learning states but does not close. And the
projection fixture assigns `true` to both, so even a test that exercised the swap could not see it:
a fixture with identical values cannot detect a crossing.

Whoever takes it should do both halves: give the leaves distinguishing values in the fixture
(`true`/`false`), and add a register-level wiring assertion, since the projection's own test builds
its input directly and structurally cannot catch a miswire in the caller that assembles it. Branding
the leaf values, or having the reader mint the bundle, is the design fix behind both.

### P2 — An acknowledged review receipt does not say where its findings went (2026-09-07)

`scripts/cross-model-peer-review.sh --acknowledge` records a digest of the review text, which proves
a review happened and was accepted. Nothing ties that acceptance to a fix, a backlog entry or an
issue, so a deferred finding survives only in whatever prose the author wrote at the time — and the
next round rediscovers it. Measured on PR #484: the same shell-quoting finding was raised and
acknowledged three times across sixteen rounds before it was fixed, at a cost of five lines.

Since 2026-12-27 this covers P2 findings too: a review with only P2 findings is recorded without
asking anyone, and nothing checks that each one was fixed or reached this file.

Candidate: have `--acknowledge` take a disposition naming this file or an issue, and refuse a bare
acknowledgement. The cheap half is a convention; the mechanism half is the refusal.

### P2 — The heartbeat contract is prose an agent follows, not a mechanism (2026-09-07)

Every guard the SessionStart hook injects — arm exactly one heartbeat, wait in the background, never
merge a stale head, stop delivery after a compaction — is enforced only by the agent reading it. The
unit pins assert the text says the right thing; nothing asserts an agent did it. That is a deliberate
boundary for now (the hook cannot observe session identity, the same reason the charter's session
cadence is unmechanized), but it is the ceiling on what this hook can promise.

Candidate: a session-scoped check that fails when two HEARTBEAT jobs exist, or when a push lands with
a receipt older than HEAD.

### P3 — Deferred findings from the session-heartbeat hook (PR #484, 2026-09-07)

Acknowledged on both review layers' receipts and parked rather than fixed. Each names why, so a later
session can judge it against fresh evidence instead of rediscovering it.

- **The hook command is bash syntax.** On a Windows install without Git Bash, Claude Code runs hooks
  under PowerShell, where `${VAR:-$(...)}` does not expand and the session silently gets no contract.
  The same prerequisite every gate script here already carries, so it is consistent rather than new.
- **Two sessions on one checkout cannot see each other's heartbeat.** Cron jobs are per session and in
  memory, so "exactly one heartbeat" is per session, and two sessions can both push.
- **The heartbeat stays bound to the checkout the session started in.** After entering a worktree the
  root stays pinned to the original checkout. Following the worktree would reopen the
  resolve-at-fire-time defect this PR closed, and worktrees sit outside the one-session-one-PR cadence.
- **The refused branch does not name a round that died before writing a verdict.** The peer wrapper has
  thirteen exit paths that fire before its report exists, plus one that leaves it without a verdict;
  all present as "no verdict, nothing alive, no receipt", which no branch of the contract names.
- **The kill recipe should say the innermost wrapper bash.** The Bash tool wraps a launch in two shells
  that also carry the report path, so a naive match finds an outer shell first. The wrapper writing its
  own PID beside the report would remove the ambiguity entirely.
- **Step 1 prints an abbreviated sha where step 7 needs the full object name.** The record command
  refuses a short sha with a clear message, so this costs a round trip rather than correctness.
- **Zero unresolved threads cannot distinguish "reviewed clean" from "never reviewed".** Measured on
  this repo, three of fifteen CI-green heads had no hosted review at all.
- **A fresh clone can merge a reviewed head without local receipts.** Receipts gate the push and every
  pushed head passed both layers, so this is by design; it is recorded because the merge step's
  conditions read as if receipts were among them.

### P1 — `--acknowledge` re-runs the review and accepts whatever the new run finds (2026-09-07)

`scripts/cross-model-peer-review.sh --acknowledge` does not acknowledge the report you just read: it
runs Codex again and records the digest of *that* run. A finding that appears only in the second run
is stamped as accepted before anyone has read it, and the receipt gate then permits the push. Found
by the cross-model peer on PR #484 and true of every acknowledged round on that branch, including the
round that found it.

The receipt is still honest about one thing — a review demonstrably happened — but its acceptance
half is a claim nobody made. Two failure directions matter: a new finding rides in unread, and the
digest in the receipt does not identify the text a human actually accepted.

Candidate: split the flag. `--record` keeps its current meaning; acknowledgement becomes a separate
invocation that takes an existing report path, verifies its sentinel and its commit, and records that
report's digest without re-running the review. That also gives the disposition entry above something
concrete to point at.

### P2 — "A recorded maintainer acceptance" names no way to recognise one (2026-09-08)

Raised by layer one against `2ec7fd06`, which closed the hole where an agent could defer a blocking
finding to this file and merge over it on its own authority. The merge condition now demands a
recorded maintainer acceptance — but unlike the hosted-reviewer clause a few lines below it, which
pins `commit.oid` and says outright that your own review answers for nobody, it gives no criterion
for telling the maintainer's acceptance from an agent's account of one.

The reason it is hard is worth writing down: agents in this repo commit and comment under the
maintainer's own git identity, so authorship does not separate them. A later session working from a
ruling relayed in chat could post a PR comment paraphrasing it, and a session after that could read
the comment's presence as the acceptance. Nothing in the contract tells it not to.

Not blocking, and deliberately not answered with more prose: the same entry below applies, and the
mechanism candidate is the same one — a merge refusal that reads a store, where an acceptance is a
recorded artefact with a shape rather than a sentence someone can write.

### P1 — The heartbeat contract is prose where it should be a mechanism (2026-09-07)

Landed with PR #484 and recorded here as the design finding behind that PR's review history, not as one
more defect in it. Twenty-one cross-model rounds produced findings at a flat rate — 1, 2, 2, 1, 1, 3,
5, 1 across the last eight — and a flat rate is evidence about the design rather than the instances.

Almost every one of those findings was a sentence in the injected contract that was wrong, ambiguous
or contradicted another sentence. That is what the artifact is: a large block of prose whose
guarantees nothing enforces, since an agent chooses whether to follow it. Its tests can only assert
that particular strings appear, which is why several of them could not fail until a reviewer said so.
The cost of change is the giveaway — a one-line wording fix costs a full peer round plus a full suite.

The executable half converged and is sound: the hook fires, the project root is resolved once and
shell-quoted into every command, compaction is decided by parsing the transcript entry, and the
unreadable transcript, half-written marker line and unparseable event all fail closed, each
mutation-proven and measured against the real transcripts on this machine.

Candidate, as its own unit: move the guards that matter from sentences to checks. A pre-push refusal
when two HEARTBEAT jobs are armed or when a receipt predates HEAD; a merge refusal that reads the
receipt store rather than asking the agent to; a wrapper that records its own PID beside its report.
Each is testable in a way a paragraph is not, and each removes the sentence that currently stands in
for it. Do not extend the prose further first: that is the loop this entry exists to stop.

Evidence added by the layer-one review of `554f7184`, and accepted here rather than fixed, because
fixing each instance is the loop above. A reviewer asked to break the three string-pinned guards did
so three times by the same move: leave every asserted substring in place and add a sentence that
contradicts it. `ends the session on a successful merge` survives a clause re-arming the heartbeat
for queued work; `accepts only hosted-review evidence` survives a trailing clause accepting a bare
reaction; the `not.toContain` guard pins one literal phrasing and not the invariant behind it, so any
paraphrase carrying the same defect passes. The ordering assertion is the one guard that is
structural — it fails when the closeout moves back inside the `otherwise` branch — and it is
correspondingly the only one that does not depend on the wording surviving. That asymmetry is the
argument for the redesign above: the guard that checks a relationship held; the guards that check
strings did not.

The cross-model peer then reached the same conclusion independently on the next round, without
having seen layer one's report, and named the same remedy — replace the prose pins with executable
evidence and terminal-state predicates, then test the wrong-reviewer, prior-head, reaction-only,
re-arm and continuation cases. Two reviewers on different model families converging on one design
verdict, from different diffs, is the strongest evidence this entry has; it is no longer one
reviewer's opinion about wording. Accepted and deferred here rather than answered with more
assertions, which is the loop. The five cases the peer enumerated are the acceptance criteria for
the unit when it is picked up.

### P2 — Upgrade the wdio stack deliberately (wdio 9.x line) (2026-11-28)

Dependabot PRs #518 and #520 overlapped on `@wdio/mocha-framework` + `wdio-obsidian-service` and #520
failed build+test outright — the wdio stack does not bump safely piecemeal. Both PRs were closed during
the 0.1.0-beta.12 campaign dependabot sweep (consolidated in PR #543): e2e-infrastructure upgrades are
their own unit, not dependabot roulette. When picked up: bump `@wdio/*`, `webdriverio`,
`wdio-obsidian-service` and `basic-ftp` together on a fresh branch and run the full e2e suite locally
before pushing, since the e2e check is required on main.

### P2 — Re-land the GitHub Actions group bump (#513) on a fresh branch (2026-11-28)

Dependabot's github-actions group PR #513 was closed: its branch could not be updated and its `build`
check was already failing. The bumps are SHA-pin hygiene for CI workflows — recreate them manually
(`gh workflow`/`dependabot.yml` versions) in one PR and watch the build job. Part of the same lesson:
**dependabot can no longer update its own PRs in this repo** — the "All Branches protection" ruleset
enforces `non_fast_forward` on `~ALL`, so dependabot's rebase/recreate force-push is refused. Either
the ruleset gains a `dependabot/**` bypass actor for non-fast-forward (a security-settings decision,
not an agent's), or routine dependabot PRs should be expected to be recreated manually — which is what
PR #543 did for the security set.

### P2 — TaskNotes' public task menu takes no `occurrenceDate`, so Complete and Skip ignore the clicked occurrence (2026-12-11)

The Gantt hands TaskNotes' task menu the clicked occurrence's day as
`targetDate`, and the menu's occurrence-note item follows it. TaskNotes 5.2.0's
public `api.ui.taskMenu.show` builds its menu from `taskPath`, `event`,
`targetDate`, `promoteOccurrenceControls` and `onUpdate` only, while its
Complete and Skip items read `occurrenceDate`. So those items use TaskNotes'
own date resolution, not the occurrence the user clicked, and the vault time
zone can change the date that resolution picks. The fix is upstream: ask
TaskNotes to accept `occurrenceDate` in its public menu API, then pass it.
Check TaskNotes' source for each action's date rule at that time rather than
relying on a copy here.

A related parity gap, from the layer-one review of the time-zone plan's U4
(2026-12-11): TaskNotes' own calendar opens the menu with
`promoteOccurrenceControls` set for recurring tasks, and the public API
forwards that option, but the Gantt does not pass it. Without it, a task
recurring from its completion (`recurrence_anchor: completion`) has its
occurrence-note item use the task's `scheduled` day instead of the clicked
occurrence. Passing it also changes the menu's layout, so evaluate it with
the upstream change. Source:
`docs/plans/2026-12-09-001-feat-follow-tasknotes-vault-time-zone-plan.md` (U4).

### P2 — The repeat-run aggregation trusts what WDIO recorded in cases WDIO does not produce today (2026-12-27)

Found by the independent review of `scripts/aggregate-e2e-results.mjs`, each
with made-up artifacts or file names, and accepted as residuals under the
2026-12-05 ruling on tooling findings:

- A leg counts when it recorded as many distinct specs as the gate runs. A leg
  that swapped a gate spec for one outside the gate would still count, and two
  specs with the same file name in different folders would be read as one.
- The parts of a leg are combined before their sessions are checked. A session
  in one part for a spec only the other part's merged file lists would be
  accepted. WDIO clears the results folder before a run and merges the same
  files it uploads, so a part's sessions and merged file agree.
- A leg in which WDIO retried a spec would be excluded as `spec-recorded-twice`.
  No retries are configured, and `wdio.conf.mts` already fails such a run.
- `listGateSpecs` counts a spec file whose name, or a folder above it, starts with
  a dot, or whose `.perf.` is in capitals, and WDIO on Windows does not. It also
  counts one in an ignored local folder, which CI never has. Every leg would then
  be excluded, which shows in the report. The other way round, it misses a spec
  whose `.e2e.ts` is in capitals, which WDIO on Windows runs, so a leg without
  its second part could count as complete. No spec file has such a name today.
- An unsplit artifact and a part of the same leg are read as one leg. That takes
  an old and a new run downloaded into one folder, and the command asks for one
  folder per run.

To fix the first two, compare each part's sessions with its own merged file, and
the leg's recorded paths, decoded from their file URLs, with the gate's paths.
Keep the refusal of the same leg given twice.

## An error while a view opens or closes would escape instead of rejecting (2026-12-28)

`onOpen` and `onClose` in `src/editor/CalendarEditorView.ts`, and `onClose` in
`src/release/ReleaseNotesView.ts`, return a settled promise and are no longer
`async`, because they wait for nothing. An error thrown inside one is thrown at
the caller instead of rejecting the promise it gets back. Obsidian 1.16.2 awaits
both inside its own async functions, so it sees a rejection either way, and
nothing in this plugin calls them. Found by the independent review of PR 591 (P2).

If anything ever calls one of these without awaiting it, make them reject.

### P3 — The strip preview of a calendar set fails for very many events (2026-12-28)

`unionStripWindow` in `src/editor/ganttStripLayout.ts` passes every dated entry
of a member to one `points.push(...)` call. With one member that lists 50,000
events the strip builds; with 80,000 it throws a `RangeError` (measured in
Node). The Gantt strip tab of such a set then fails. So does opening the set
when neither the shown year nor the week preview has a conflict, because the
status line then reads the strip too. It did this before the preview decisions
moved into `src/editor/calendarSetPreview.ts`.

To fix it, collect the entries without spreading them into arguments, and add a
spec for a large set without a conflict in the shown year or the week preview.

### P3 — The calendar preview specs do not check that conflict stripes are painted (2026-12-28)

The browser specs in `test/probe/calendar-editor-previews.probe.ts` find the days
in conflict by their CSS class. If `.og-strip-conflict` lost its styling, those
days would look like any other day off and the specs would still pass. The colour
key has a similar gap: `nameColourOf` in `test/probe/calendarEditorDriver.ts`
calls every background image striped, so a see-through gradient passes too. Found
by the independent review of PR 600 (two P2s).

To fix both, read the painted pixels of a drawn conflict day and of its colour
key, and check that both show the same stripes.

### P3 — The calendar editor's lists repeat the form's styles (2026-12-28)

`DatedEntryList.svelte` and `WorkingPatternEditor.svelte` each repeat some of the
`.og-cal-*` styles of `CalendarEditorForm.svelte`, because Svelte scopes styles per
component. A change to the form's look must be made in each of them. The browser
specs in `test/probe/calendar-editor-days.probe.ts` compare the title, name field and
buttons of the non-working days and events with the form's own list, and check that
the days line up. They do not see the look of the date field, of the Marker choice or
of an entry that only the note can change, nor the narrow-screen layout. Found by the
review of the pull request that made the list a component (a P2).

To fix it, give the three components one shared source for these styles, which ends
the drift. The Marker choice and the narrow-screen layout still need a spec then.

### P3 — The calendar days specs see less than a user does (2026-12-28)

`test/probe/calendarEditorDriver.ts` reads the editor for the specs in
`test/probe/calendar-editor-days.probe.ts`. It has two known limits, both found by the
cross-model review of the pull request that made the list a component (two P2s):

- It names a day by its date, so a spec cannot act on one of two days that share a
  date, which a calendar allows. The driver fails such a spec with a message; it
  does not pick one of the days.
- It measures the Marker choice by its label. A checkbox moved out of its label by
  CSS alone would still count as in line.

If a spec needs two days on one date, name a day by its date and name. If the Marker
choice gets styles of its own, measure the checkbox as well as the label.

### P3 — The calendar editor's test driver misses a stretched name field and ties a period to one element (2026-12-28)

`test/probe/calendarEditorDriver.ts` has two more known limits, both found by the
cross-model review of the pull request that made the list a component (two P2s):

- `readOutOfLine` compares two days from top to bottom by their date fields only. A
  name field that is stretched over the next day would still count as in line.
- `readEntries` finds the entries of a list as the `div` elements after its title. If
  the message for a period became another element with the same text, the specs would
  fail although the user sees no difference.

To fix the first, compare every part of a day with the day above it. To fix the
second, find the entries in a way that does not name an element, once a change to the
list gives a reason to touch it.

### P3 — The calendar editor's test driver misses an edit during a save (2026-12-28)

`finishSaving` in `test/probe/calendarEditorDriver.ts` expects no unsaved changes. A spec
that edits the calendar during a save would fail although the editor rightly keeps that
edit as unsaved. No spec does that today. Found by the cross-model review of PR 602 (a P2).

To fix it, let the spec say whether a change is still unsaved after the save.

### P3 — A dropped working day that still looks selected would pass its spec (2026-12-28)

"a working day that is dropped should become a day off" in
`test/probe/calendar-editor-pattern.probe.ts` reads only the saved note. If the button of
the dropped day still looked selected, the spec would pass. Found by the cross-model
review of PR 611 (a P2).

To fix it, also expect `weekdays()` to be Monday to Thursday.

### P3 — A set preview that hides its days behind the request for calendars would pass its specs (2026-12-29)

`openPreview` in `test/probe/calendarEditorDriver.ts` accepts either the drawing of a preview
or the request to add member calendars, also for a set that has members. `readConflicts` there
also reads days the user cannot see. If the preview of a set with members hid its days and
showed the request instead, the specs about conflicts would pass. Found by the cross-model
review of PR 612 (a P2).

To fix it, expect the drawing for a set with members, and read only the conflicts a user sees.

### P3 — No test places a marker on the strip of a calendar with a working pattern (2026-12-29)

The cases of "places a named marker on $on where that day starts" in
`test/unit/ganttStripLayout.test.ts` all leave out the working pattern. A marker that is only
placed wrongly on a calendar with one would go unnoticed. Found by the cross-model review of
PR 612 (a P2).

To fix it, add a case with a weekly pattern.

### P2 — The fields and buttons of the calendar form have their look written several times (2026-12-29)

Svelte scopes styles per component, so these components in `src/editor/` repeat the same rules,
and a change to one copy has to be made in all of them:

- "+ Add" and "Remove": `DatedEntryList.svelte`, `CalendarFields.svelte`, `MemberCalendars.svelte`.
- The place and the input of a field: those three and `CalendarEditorForm.svelte`. The input also
  in `WorkingPatternEditor.svelte`.
- The label of a field: `CalendarEditorForm.svelte`, `CalendarFields.svelte` and
  `DatedEntryList.svelte`.
- The text of a mistake: `CalendarEditorForm.svelte` and `FieldError.svelte`.

Specs notice when working hours, the lists of days or the members stop looking alike. Found by
the review of the split of `CalendarEditorForm.svelte`.

To fix it, give the row of a list, with its Remove, and the "+ Add" button a component each,
or let them all share one style file, as `GanttContainer.svelte` takes its styles from a file.

### P3 — The previews of the calendar form could be a component of their own (2026-12-29)

`CalendarEditorForm.svelte` holds the form's fields, tabs and Save, and also chooses which
preview to draw and says why there is nothing to preview. The previews change for other
reasons than the fields. The form's template scores 17, over the limit of 15, and nobody has
shown that this is unavoidable. Left open by the split of the form's fields.

To fix it, move the choice of the preview and its notices into a component. Judge the split
by whether each part then has one reason to change, not by the score.

### P3 — No spec opens the calendar editor at a narrow width (2026-12-29)

Below 30rem the parts of a list entry stack in one column. `CalendarFields.svelte`,
`DatedEntryList.svelte` and `MemberCalendars.svelte` each have that rule, and no spec would
notice if one lost it. Found by the review of the split of `CalendarEditorForm.svelte`.

To fix it, open the editor in a narrow window and expect the parts of an entry below each
other, for the working hours, the days and events, and the members.

### P3 — No browser spec sees where the legend draws the corner dot, or how large (2026-12-28)

`test/probe/legend-samples.probe.ts` checks that the estimate override's sample has the
dot's element inside its bar. The dot gets its size and its corner from
`src/bases/GanttContainer.css`, which the browser specs of the legend do not load. So the
spec would still pass if that rule went or if the dot were hidden. Found by the
cross-model review of the pull request that added the spec (a P2).

To fix it, load the chart's stylesheet in the legend's specs and compare the dot's place
with the corner of the bar, or check it once in real Obsidian.

### P3 — Three details of the legend that no test measures (2026-12-28)

- **Where the estimate's sample bar ends.** Tests read only the variable
  `--og-legend-estimate-end-inset`. If the style rule in `src/bases/LegendSample.svelte`
  stopped using it, estimates in working days and in calendar days would look the same,
  and every test would pass. Found by the author's review of the pull request that added
  the component. To fix it, compare where the two bars end in a browser spec.
- **Whether the words on the legend's buttons can be seen.** `test/probe/legendDriver.ts`
  reads the text that is laid out, so words made transparent would pass. Found by the
  cross-model review of the same pull request (a P2). To fix it, also check that the
  words are visible.
- **Where the pieces of a split bar are drawn.** `test/unit/legendSampleDetails.test.ts`
  checks the start and width that `legendCatalog.ts` gives each piece, not what is drawn.
  Without `left:` in the pieces' style in `src/bases/LegendSample.svelte`, the pieces
  would lie on top of each other and every test would pass. Found by the final review of
  the same pull request (a P2). To fix it, compare in a browser spec where each piece
  starts and ends within its bar.

### P3 — The specs for the "Collapse all" button do not look at the task list (2026-12-28)

`test/specs/helpers/taskTreeDriver.ts` reads which tasks show, and a subtask's parent,
from the bars on the timeline. Two mistakes in the task list next to it would go
unnoticed. Both were found by the cross-model review of the pull request that added the
specs (two P2s):

- The rows of the subtasks stay in the list after "Collapse all", or the arrows of their
  parents still point down.
- `src/bases/ganttSync.ts` puts a subtask's row under another parent and keeps its id.

To fix both, read the tasks and their parents from the rows of the list, for example from
their order and indent, and check that they agree with the bars.

### P3 — The specs for the notices above the chart would pass if a notice were transparent (2026-12-28)

`test/probe/ganttNoticesDriver.ts` checks that every notice has words, takes up room and
stands above the chart. A notice with `opacity: 0` does all of that, and nobody can read
it. Found by the final review of the pull request that added the specs (a P2).

To fix it, let the driver also ask the browser whether each notice can be seen, with
`checkVisibility({ opacityProperty: true, visibilityProperty: true })`.

### P3 — The specs for the marker lines miss two ways a name can go wrong (2026-12-28)

Both are about `test/probe/chartMarkersDriver.ts`, and both were found by the cross-model
review of the pull request that added the specs (two P2s):

- **Names that share a day could stand beside each other.** `readNamesFromTopToBottom`
  checks only that each name starts below the one before it. To fix it, also compare the
  centres of the names, and of their lines.
- **A name squeezed to no width would pass.** With `max-width: 0` the name is still laid
  out, and `expectReadableName` does not look at its width. To fix it, compare the name's
  `scrollWidth` with its `clientWidth`.

### P3 — Three browser spec drivers each build the same stand-ins for a whole chart (2026-12-28)

`chartMarkersDriver.ts`, `ganttNoticesDriver.ts` and `taskBarsDriver.ts` in `test/probe/` each
keep their own inert `App` (`OBSIDIAN`) and empty graph parameters (`NOT_GENERATED`). Found by the
code review of the pull request that added the third. To fix it, move both into one module that the
three drivers import. A pull request of its own, because it changes drivers of three charts.

### P3 — The tests for the bar of a row miss seven ways it can go wrong (2026-12-28)

The code is right today; these are gaps in its tests. All seven were found by the local reviews
of the pull request that moved the decisions out of `BarContent.svelte` (seven P2s):

- **A series drawn as a solid line would pass.** `whatShows` in `test/probe/taskBarsDriver.ts`
  looks only at the style and colour of the border, so a background that fills the gaps between
  the dashes goes unnoticed. To fix it, also expect the background of a series to be invisible.
- **An occurrence only a few pixels wide would pass.** `readPart` in the same driver reads the
  first and last date from two points just inside the part, and both can lie in the same day. To
  fix it, compare the ends of a part with the edges of its columns, on a chart of days only: on a
  chart of months the known overshoot of a series would fail it.
- **Blocked days could be missing from a recurring task.** The unit test in
  `test/unit/barBody.test.ts` for a task with no occurrence in its time expects only the kind
  `stretched`. To fix it, also expect which pieces are blocked, and where.
- **An occurrence could get the wrong drag guard or open the wrong note.** No test notices if
  `BarContent.svelte` passes `Occurrences.svelte` the wrong `draggable` or `ownerPath`, or if
  `data-og-activate-path` is dropped. The label of the row covers most of an occurrence, so this is
  narrow. To fix it, let a browser spec press an occurrence where the label does not cover it, and
  double-click one that has its own note.
- **A strike or hatching that is fully transparent would pass.** `whatShows` in
  `test/probe/taskBarsDriver.ts` takes any gradient for the mark of a completed or skipped
  occurrence. To fix it, also expect the gradient to have a colour that shows.
- **Blocked days in transparent white would pass.** The same driver takes only
  `rgba(0, 0, 0, 0)` for invisible. To fix it, read the opacity of the colour, whatever the colour.
- **An occurrence on a chart of months could be missing.** The unit test in
  `test/unit/barBody.test.ts` for a chart of months would pass with no pieces at all. To fix it,
  also expect the occurrence, and that it has a width.
