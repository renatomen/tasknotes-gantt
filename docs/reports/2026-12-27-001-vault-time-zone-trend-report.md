# TaskNotes vault time-zone plan trend report — 2026-12-27

Closes plan [`2026-12-09-001`](../plans/2026-12-09-001-feat-follow-tasknotes-vault-time-zone-plan.md), whose Definition of Done asks for a dated report and allows ranked files to grow only by their call-hook lines. Measured on main at `bcc83836` against `c4da8544`, the commit before the plan's TaskNotes 5.2.0 baseline (#564). The plan's last unit, [#577](https://github.com/renatomen/tasknotes-gantt/pull/577), changes tests and docs only, so it moves none of these figures.

## Ranked files over the plan's window

| File | Lines before | Lines after | Added | Deleted | Concerns |
|---|---:|---:|---:|---:|---:|
| `src/bases/GanttContainer.svelte` (rank 1) | 2,536 | 2,537 | 6 | 5 | 28, unchanged |
| `src/bases/register.ts` (rank 2) | 1,897 | 1,915 | 44 | 26 | 14, unchanged |
| `src/controller/GanttController.ts` (rank 4) | 2,449 | 2,449 | 2 | 2 | 14, unchanged |
| `src/bases/entrySignature.ts` (rank 8) | 262 | 290 | 29 | 1 | not enumerated |
| `src/bases/types/gantt-view-data.ts` (rank 10) | 323 | 325 | 2 | 0 | not enumerated |

`src/bases/services/BasesDataAdapter.ts` (rank 5), which the plan expected to touch for U3, did not change: the zone reaches bar dates in `src/datasource/BasesSource.ts`. No other ranked file changed.

The cognitive-complexity sweep (`sonarjs/cognitive-complexity` at warn threshold 10, over `src`, `scripts` and `test`, counted at exactly 15) reads **17 functions at the ceiling and 0 above**, the same count as the 2026-11-28 report.

Reproduce from the repository root in Git Bash:

```bash
git diff --numstat c4da8544..bcc83836 -- src/bases src/controller
git log --numstat --format='%h %s' c4da8544..bcc83836 -- src/bases/register.ts
node scripts/maintainability-trend.mjs
```

## Where each line came from

- **U1, today line (#565):** the container reads a supplied clock (+1/−1), `register.ts` builds it (+2/−1), and the display contract gains one read accessor (+2).
- **U3, bar dates (#568):** the vault zone joins the entry signature (`entrySignature.ts` +7/−1, `register.ts` +2/−1), so a zone change re-reads the tasks.
- **Grid date cells (#569, #570):** `register.ts` hands the cells the vault zone, the view's mappings and the bar's snapshot (+19/−6 together). The rules live in `cellRender.ts` and `src/datasource/noteCacheEntry.ts`.
- **One snapshot per mount (#571):** `register.ts` +20/−18 and `entrySignature.ts` +22. The note read moved out to the new `src/bases/cachedNotes.ts`; the signature module gained the pure capture that freezes what a mount read.
- **Undated tasks (#573):** the controller receives the vault's day through its existing `now` option (`register.ts` +3/−2). The controller's own change is a comment.
- **U4, task menu (#574):** the container passes the clicked occurrence's day (+5/−4) and `register.ts` forwards it (+2/−2).
- **U2 (#566), tracked time and calendar events (#572):** no ranked file.

The new behaviour sits in three modules outside the ranked list: `src/datasource/vaultTimeZone.ts` (125 lines), `src/datasource/noteCacheEntry.ts` (65) and `src/bases/cachedNotes.ts` (46).

## Concern enumeration

**`src/bases/GanttContainer.svelte`: 28**, as in the 2026-09-20 report. The today line and the bar context menu were already there; each takes one more input.

**`src/bases/register.ts`: 14**, as in the 2026-11-28 report. The clocks land in mount orchestration and render-data assembly, the note snapshot in refresh-storm governance, the cell context in grid cells, and the occurrence day in TaskNotes interaction delegation. The snapshot's note read left the file, but the concern it served stays, so no concern is counted as removed.

**`src/controller/GanttController.ts`: 14**, as in the 2026-11-28 report. No behaviour changed.

## Ranked-file statement

No concern count grew, no diagnostics entered a ranked file and no seam boundary moved. Growth in `GanttContainer.svelte`, `register.ts` and `gantt-view-data.ts` is the call hooks the plan allowed.

One growth falls outside that allowance and is named here: `entrySignature.ts` gained 28 lines. Seven key the vault zone, without which a zone change would keep stale days. The rest are the capture that lets a mount seed its signature from the notes it actually read, which fixes a chart that kept an outdated bar when a note was edited while the chart opened. Both belong to that module's one job, deciding whether cached tasks can be reused.
