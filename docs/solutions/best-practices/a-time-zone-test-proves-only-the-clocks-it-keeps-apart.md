---
title: "A time-zone test proves only the clocks it keeps apart"
date: 2026-12-27
category: docs/solutions/best-practices
module: testing / vault time zone
problem_type: best_practice
component: testing_framework
severity: medium
related_components:
  - testing_framework
  - datasource/vaultTimeZone
applies_when:
  - "Writing or reviewing a test about which calendar day something lands on in a vault, device or external time zone"
  - "Choosing the zone, instant or device clock for a time-zone scenario"
  - "A time-zone test passes on one machine and says nothing about another, such as a UTC CI runner"
tags: [testing, timezone, vault-time-zone, mutation-testing, e2e, tasknotes, ci]
---

# A time-zone test proves only the clocks it keeps apart

## Context

A day in the Gantt can be read on three clocks: the **device's**, the **vault's** (TaskNotes' vault time zone) and **UTC**, which TaskNotes uses when it reads the `targetDate` of its task menu. A test can only catch code that reads the wrong clock when the right and wrong clocks give different days in that scenario. When they agree, the wrong code passes.

The plan that made the Gantt follow the vault zone said to hand TaskNotes' task menu the *vault's midnight* of the clicked occurrence. TaskNotes reads that date through its UTC fields, so the right value is the day's *UTC midnight*. The code was right, and the suite already had a scenario with a vault zone, on `Etc/GMT+12`, well away from most devices. It still could not tell the two apart:

| Clicked day 2026-03-11, vault zone | Vault midnight, in UTC | Day TaskNotes reads |
|---|---|---|
| `Etc/GMT+12` (west of UTC) | 2026-03-11 12:00 | 2026-03-11, so the wrong code passes |
| `Pacific/Auckland` (east of UTC) | 2026-03-10 11:00 | 2026-03-10, so the wrong code fails |

With the code changed to vault midnight, on a UTC device, the four older scenarios of `test/specs/gantt-task-menu-occurrence-day.e2e.ts` passed and only the Auckland one failed. On an Auckland device the same wrong code also failed two scenarios that set no zone, because the vault there had taken the device's zone. A developer in New Zealand would have seen red and CI green.

## Guidance

1. **Name the wrong clocks first.** For the value under test, list each clock the code could read by mistake: device, vault, UTC.
2. **Choose a zone and an instant that separate the right day from every one of them.** One zone may not do it. West of UTC and east of UTC fail in opposite directions, so a rule about midnight usually needs one scenario on each side.
3. **Make the test refuse a setup that cannot tell.** A developer's own zone can make two clocks agree. The DSL should throw instead of passing. `taskMenuDsl.ts` refuses to open the menu on a day that does not start in the vault before it starts in UTC (it checks the clicked day, since daylight saving can move a zone onto UTC partway through a series), `recurringDragDsl.ts` rejects a vault zone that puts the instant on the device's day, and `todayLineDsl.ts` picks a zone on another day and checks that it stayed there.
4. **Prove it with the wrong code on a UTC device.** CI runs on UTC, so a red run on your own machine does not show that CI would catch it. Plant the wrong clock and run with `TZ=UTC`. Check that Node took it (`Intl.DateTimeFormat().resolvedOptions().timeZone`): set the variable from PowerShell, because Git Bash can drop it for a native Windows Node. For Jest, name the file `*.timezone.test.ts` and `npm run test:timezones` runs it under four device zones.
5. **Assert the literal day.** Comparing two values the code produced passes when both are wrong the same way.

## Why This Matters

These tests look thorough because they mention a time zone. The name says "in the vault's time zone", while the scenario proves only that the code did not read one particular other clock. The gap is invisible from a green run, and on some developers' machines the failure even shows up by luck.

## When to Apply

- Any test about today, a recurring day, a bar's date, a tracked session, a calendar event or a date handed to another plugin.
- Any review of such a test: ask which wrong clock would still pass.

## Related

- [`a-test-name-is-a-claim-verify-the-mutation.md`](a-test-name-is-a-claim-verify-the-mutation.md): the general rule about test names and mutations that this one applies to clocks.
- [`all-day-event-boundaries-floating-not-instant.md`](../logic-errors/all-day-event-boundaries-floating-not-instant.md): which boundaries are dates and which are instants.
- `src/datasource/vaultTimeZone.ts` and `src/bases/taskNotesInteractions.ts`: the vault-day placement and the UTC-midnight `targetDate`.
