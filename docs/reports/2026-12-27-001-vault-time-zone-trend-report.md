# TaskNotes vault time-zone plan trend report — 2026-12-27

Closes plan [`2026-12-09-001`](../plans/2026-12-09-001-feat-follow-tasknotes-vault-time-zone-plan.md), whose Definition of Done asks for a dated report and allows ranked files to grow only by their call-hook lines. Measured on main at `642b8e0f`, the merge of the plan's last unit ([#577](https://github.com/renatomen/tasknotes-gantt/pull/577)), against `c4da8544`, the commit before the plan's TaskNotes 5.2.0 baseline (#564).

## Ranked files over the plan's window

| File | Lines before | Lines after | Added | Deleted | Commits touching it (of 11) | Concerns |
|---|---:|---:|---:|---:|---:|---:|
| `src/bases/GanttContainer.svelte` (rank 1) | 2,536 | 2,537 | 6 | 5 | 2 | 28, unchanged |
| `src/bases/register.ts` (rank 2) | 1,897 | 1,915 | 44 | 26 | 7 | 14, unchanged |
| `src/controller/GanttController.ts` (rank 4) | 2,449 | 2,449 | 2 | 2 | 1 | 14, unchanged |
| `src/bases/entrySignature.ts` (rank 8) | 262 | 290 | 29 | 1 | 2 | **5, was 4** |
| `src/bases/types/gantt-view-data.ts` (rank 10) | 323 | 325 | 2 | 0 | 1 | 3, unchanged |

`src/bases/services/BasesDataAdapter.ts` (rank 5), which the plan expected to touch for U3, did not change: the zone reaches bar dates in `src/datasource/BasesSource.ts`. No other ranked file changed. The eleven commits are the ones in the window that touch `src`, `test` or `scripts`.

Churn share since the 2026-08-15 baseline, as the trend script reports it (119 commits): `GanttContainer.svelte` 12.6%, `register.ts` 11.8%, `GanttController.ts` 5.0%, `entrySignature.ts` 1.7%, `BasesDataAdapter.ts` 0.8%, `gantt-view-data.ts` 0.8%. In this plan's window `register.ts` was the busiest: seven of the eleven commits passed through it.

The cognitive-complexity sweep (`sonarjs/cognitive-complexity` at warn threshold 10, over `src`, `scripts` and `test`, counted at exactly 15) reads **17 functions at the ceiling and 0 above**, the same count as the [TaskNotes 5.0.5 campaign report](2026-11-28-001-tasknotes-505-trend-report.md).

The functions of each ranked file in the pressure band (11 to 15) are the same at `c4da8544` and at `642b8e0f`:

| File | Functions in the band, before and after | At the 2026-08-15 baseline |
|---|---|---|
| `src/bases/GanttContainer.svelte` | 2, at 11 and 15 | 4 |
| `src/controller/GanttController.ts` | 4, at 12, 13, 13 and 14 | 4, at 12 to 14 |
| `src/bases/services/BasesDataAdapter.ts` | 3, at 12 | 3, at 12 |
| `src/bases/register.ts`, `src/bases/entrySignature.ts`, `src/bases/types/gantt-view-data.ts` | none | none recorded |

Reproduce from the repository root in Git Bash:

```bash
git diff --numstat c4da8544..642b8e0f -- src/bases src/controller
git log --numstat --format='%h %s' c4da8544..642b8e0f -- src/bases/register.ts
# churn share since the baseline
node scripts/maintainability-trend.mjs --base 642b8e0f --head 642b8e0f
# complexity: the sweep reads the checked-out tree
git switch --detach 642b8e0f
node scripts/maintainability-trend.mjs --base c4da8544 --head 642b8e0f --at-ceiling
# the band per ranked file; repeat with c4da8544 checked out for the figures before
npx eslint --rule '{"sonarjs/cognitive-complexity":["warn",10]}' src/bases/GanttContainer.svelte src/bases/register.ts src/controller/GanttController.ts src/bases/entrySignature.ts src/bases/types/gantt-view-data.ts src/bases/services/BasesDataAdapter.ts
```

## Where each line came from

- **U1, today line (#565):** the container reads a supplied clock (+1/−1), `register.ts` builds it (+2/−1), and the display contract gains one read accessor (+2).
- **U3, bar dates (#568):** the vault zone joins the entry signature (`entrySignature.ts` +7/−1, `register.ts` +2/−1), so a zone change re-reads the tasks.
- **Grid date cells (#569, #570):** `register.ts` hands the cells the vault zone, the view's mappings and the bar's snapshot (+19/−6 together). The rules live in `cellRender.ts` and `src/datasource/noteCacheEntry.ts`.
- **One snapshot per mount (#571):** `register.ts` +20/−18 and `entrySignature.ts` +22. The note read moved out to the new `src/bases/cachedNotes.ts`; the signature module gained the pure capture that freezes what a mount read.
- **Undated tasks (#573):** the controller receives the vault's day through its existing `now` option (`register.ts` +3/−2). The controller's own change is a comment.
- **U4, task menu (#574):** the container passes the clicked occurrence's day (+5/−4) and `register.ts` forwards it (+2/−2).
- **U2 (#566), tracked time and calendar events (#572), U5 (#577):** no ranked file.

The new behaviour sits in three modules outside the ranked list: `src/datasource/vaultTimeZone.ts` (125 lines), `src/datasource/noteCacheEntry.ts` (65) and `src/bases/cachedNotes.ts` (46).

## Concern enumeration

**`src/bases/GanttContainer.svelte`: 28**, as in the 2026-09-20 report. The today line and the bar context menu were already there; each takes one more input.

**`src/bases/register.ts`: 14**, as in the [TaskNotes 5.0.5 campaign report](2026-11-28-001-tasknotes-505-trend-report.md). The clocks land in mount orchestration and render-data assembly, the note snapshot in refresh-storm governance, the cell context in grid cells, and the occurrence day in TaskNotes interaction delegation. The snapshot's note read left the file, but the concern it served stays, so no concern is counted as removed.

**`src/controller/GanttController.ts`: 14**, as in the same report. No behaviour changed. (The U8 report of the same date counts 13, because it takes the field-mapping concern as gone where the campaign report keeps its remaining wiring.)

**`src/bases/entrySignature.ts`: 5, up from the 4 of the 2026-08-15 baseline.** The four remain: per-entry value signatures; the watched-mapping slice; entry composition and the note-cache contract, where the vault-zone tag landed; and the set-level signature. The fifth is new: `captureNotesAsRead` freezes the entries, note caches and zone that a mount read. It changes for a different reason from the rest, which is when Obsidian mutates its live objects around a mount, not what counts as a changed task.

**`src/bases/types/gantt-view-data.ts`: 3**, as in the baseline: the render contract, which gained the `todayClock` accessor; the legend input; and the write-path callbacks.

## Ranked-file statement

One concern count grew: `entrySignature.ts`, from 4 to 5. The other four files' counts are flat, no diagnostics entered a ranked file and no seam boundary moved. Growth in `GanttContainer.svelte`, `register.ts` and `gantt-view-data.ts` is the call hooks the plan allowed.

The `entrySignature.ts` growth, 28 lines and one concern, falls outside that allowance and is named here with its reason. Seven lines key the vault zone, without which a zone change would keep stale days. The rest are the capture that lets a mount seed its signature from the notes it actually read, which fixes a chart that kept an outdated bar when a note was edited while the chart opened. It sits in this module because it freezes exactly the inputs the signature is composed from; if it grows, a module of its own is the first slice to evaluate.
