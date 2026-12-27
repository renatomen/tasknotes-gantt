# Calendar items

If you use the TaskNotes calendar, your day is bigger than tasks with
`scheduled`/`due` dates: recurring routines, tracked time, timeblocks, notes
carrying date properties, and subscribed external calendars all show up there.
TaskNotes Gantt can bring every one of those families into the timeline too —
as flat, **read-only** bars, day by day, using the same toggle vocabulary you
already know from the calendar.

!!! tip "Opt-in, not automatic"

    Every family starts **off** in a fresh view, even ones the calendar shows
    by default. Turn on what you want under
    [Settings → Calendar items](../settings/calendar-items.md). One exception —
    see [Recurring task instances](#recurring-task-instances).

## Recurring task instances

*(Companion only.)* Turn on **Show recurring tasks** and the task's row grows a
bar per instance instead of one plain scheduled→due span, using the same
`@tasknotes/model` expansion engine the calendar itself uses.

| State | Look | Meaning |
| --- | --- | --- |
| **Next** | Solid accent bar | The next upcoming occurrence — the row's anchor. |
| **Projected** | Hollow dashed outline | A future pattern occurrence — the pattern's prediction, not a claim. |
| **Completed** | Dimmed, struck through | A recorded completed instance. |
| **Skipped** | Dimmed, hatched | A recorded skipped instance. |
| **Materialized** | Outlined, clickable | Its own occurrence note exists and matches this view's Base query. |

Hover a piece for its date and state. Clicking a **materialized** piece opens
its own note; any other piece opens the parent recurring task.

!!! note "Recorded and materialized instances ignore the master toggle"

    Completed, skipped, and materialized instances render **even with "Show
    recurring tasks" off** — the calendar shows those regardless of its own
    recurring toggle, and the Gantt matches it. The
    [completed/skipped sub-toggles](../settings/calendar-items.md#show-completed-instances)
    still gate them independently.

A materialized note also matches your Base query in its own right, so it
appears **twice** — its own task row, plus the marked piece on the parent's
row. Intentional, not a duplicate. The piece on the parent sits on the child's
**scheduled** day, falling back to its occurrence date when that scheduled
value is missing or unparseable.

When two occurrences of one task start on the same day, the Gantt draws **one
piece** in the higher-precedence state — completed, then skipped, then
materialized, then next, then projected. Hover and click reach that piece.

**Each instance runs its full length.** An instance lasts as long as the task's
scheduled→due span: a task scheduled Monday and due Thursday draws every
weekly instance Monday to Thursday. A task with no due date draws one-day
instances. A materialized instance uses its own note's scheduled→due span.

**When instances overlap, the later one wins the shared days.** A weekly task
whose instances last ten days would otherwise stack on itself, so each instance
gives up its last days to the next one. The instance that was cut short keeps
a mark of how long it really runs:

- a small **square** inside its right end, and
- an **overrun line** that drops below the bar and runs on to the end of its
  real due day.

Hover the cut instance to read that due date. A bar too narrow to hold the
square shows the line alone. The row stretches far enough to show the last
overrun line.

![A weekly task due ten days after it starts: each instance is cut short by the next, with a square at the cut end and a line running on to its real due day](https://raw.githubusercontent.com/renatomen/tasknotes-gantt/main/docs/media/recurring-overrun.png)

**Every zoom draws the instances.** At **hour** and **day** zoom the pieces sit
on exact day edges. At **week** and **month** zoom the same pieces stay, with
edges accurate to about a day. An external calendar series is different: at
week and month zoom it falls back to a **dashed spine** across its first-to-last
occurrence.

**Turning the family off** restores the plain scheduled→due bar; a recorded
instance outside that span still renders alongside it, not instead of it.

## Time entries

*(Companion only.)* One row per **finished** tracked time entry — a still-running
entry (no end time) never renders. An entry crossing local midnight becomes a
two-day bar.

## Timeblocks

Daily-note timeblocks (core **Daily Notes** plugin), one bar per valid block,
day-attributed to its note's own date. A block needs a valid `id` and `HH:MM`
start/end; a malformed one is skipped. Untitled blocks show as
*(untitled block)*.

## Property-based events

Any note matched by **this view's Base query** becomes an event bar, driven by
three property pickers you map — start, end, title — never a hardcoded name.
Start-only is a one-day bar; start+end spans the days between; a blank title
property falls back to the file name.

!!! info "Scoped by the view's own query"

    Property events are rows from this view's Base result, not a separate
    feed. Parity with the calendar holds only when both look at the same set
    of notes.

## External calendars

*(Companion only.)* TaskNotes' own ICS subscriptions and Google/Microsoft
calendar connections, each with its own toggle, listed live under
[Settings → External calendars](../settings/calendar-items.md#external-calendars)
once TaskNotes has at least one configured.

Each provider only ever caches a bounded sync window — the Gantt inherits
whatever's already synced, nothing more:

| Provider | Window | Notes |
| --- | --- | --- |
| **ICS** | Each event's own start to ~1 year ahead | Capped at 3,000 instances per recurring series. |
| **Google** | ~6 months back / 3 ahead | Initial-sync default — incremental sync may add more. |
| **Microsoft** | ~1 month back / 3 ahead | Initial-sync default — incremental sync may add more. |

An event outside its provider's synced window isn't there yet — expected, not
data loss. Each toggle group states its own window on the panel.

A **recurring** external event (an ICS/Google/Microsoft series) collapses to
**one row** spanning its first-to-last occurrence, with only the actual
occupied days piece-marked — the same occupancy rendering
[recurring task instances](#recurring-task-instances) use, gaps included.
It's still one plain read-only bar underneath, not a task: see
[Everything here is read-only](#everything-here-is-read-only).

!!! warning "When a service is unreachable"

    A missing/reshaped TaskNotes calendar service degrades quietly: that
    family's events don't render, the rest of the view keeps working, and you
    get a one-time notice — *"TaskNotes Gantt: some external-calendar services
    are unavailable — their events are not shown."* A gray line also stays
    under **External calendars** for the rest of the session.

    A cold cache instead shows *"Fetching external events…"* in the toolbar
    until the first sync lands — normal startup, not the degrade case. That
    clears on the first completed refresh signal for the visible feeds, even
    when a calendar turns out to be empty; it's a "have we heard back yet?"
    indicator, not an emptiness check.

## Everything here is read-only

Non-task items, a recurring row's instance pieces and overrun lines, and an
external series' spine never drag,
resize, or write back — their geometry is derived, not editable. Edit the
underlying task, time entry, timeblock, or note the usual way — through
[the editor](editing.md), the grid, or the note itself.

## Quick source switcher

Hide/show active families instantly, without touching settings. Open with the
**"Quick source switcher…"** command, or the **Sources** button in the
[toolbar](../settings/appearance.md#show-toolbar) (enable **Show toolbar**
first). Keyboard-operable: arrows move, Space/Enter toggles, Escape closes.

It covers **recurring tasks, time entries, timeblocks, property-based events,
and external-calendar events** — an external family counts as active whenever
at least one per-subscription/per-calendar feed is visible in the view, and it
hides/shows instantly through the switcher, exactly like every other source.
Switcher state is **per view, per session**: it survives a refresh of the same
view, resets on reopen, and is never written to the view's settings.

## Requirements

| Family | Needs TaskNotes? |
| --- | --- |
| Recurring task instances, Time entries, External calendars | Yes |
| Timeblocks | No — core Daily Notes plugin only |
| Property-based events | No — reads this view's Base query |

## Verified TaskNotes version { #verified-tasknotes-version }

The Gantt is **verified against stock TaskNotes 5.2.0**. Recurring days
follow that release's calendar rules with its scheduled-to-due spans turned on, under the same show-recurring,
show-completed, and show-skipped toggles. The Gantt always draws those spans,
whatever the calendar's own span setting says. Known
differences include a limited date range: the Gantt derives occurrences only
over a window around its tasks and the coming year, and keeps at most 1,000
occurrence days of a series, so very distant or very long-running series can
show fewer days than TaskNotes. Reading, editing,
and dependencies keep working on TaskNotes 4.11 through 4.x; the Gantt's only
hard version check is TaskNotes' general compatibility gate.

TaskNotes 5.1 can give the vault its own time zone. The Gantt's today line,
recurring days, tracked time, timed events from external calendars, the
placeholder bar of a task with no dates, and bar dates and property-based
events written as a time with an explicit
offset follow it: with TaskNotes installed and a vault zone set, the line,
each occurrence, each tracked session, each external event, the
placeholder, and such a bar's or
event's start or end sit on the vault's day, as in TaskNotes' calendar. The
grid's date cells show the same day as the bar,
so picking that day again keeps the note's time. That holds even when
Obsidian or TaskNotes types the bar's start or end property as Text: its
grid cell still shows the bar's day as a date. A date without a time, or a time without an offset,
keeps its written day, and an all-day external event keeps its own day.
TaskNotes reads its own date fields, so a Base
that points the dates at a formula reads TaskNotes' scheduled and due
instead; only without TaskNotes' field settings does a formula date keep
the device's day. Without TaskNotes, or with no vault zone, they follow the
device clock. TaskNotes' task menu, opened on an occurrence, opens the note
of the occurrence drawn on that day, with or without a vault zone; on
TaskNotes 5.2.0 a task that recurs from its completion is the exception, and
Complete and Skip still use TaskNotes' own day. For a task that recurs from
its scheduled date, moving the bar so that its `scheduled` day moves off its
rule day records a
[moved occurrence](editing.md#rescheduling-a-recurring-task) with its
original rule day, also when the vault zone puts its scheduled time on
another day than the one it is written on.

Recurring **placement** follows that release's rules on every TaskNotes, so a 4.x
calendar may show different days than the Gantt. The usual gaps:

- **TaskNotes 4.11–4.14** predate the model calendar. They have no moved
  occurrences, do not suppress Google-calendar original days after a move, and
  may place a `scheduled` time that carries a timezone offset on a different
  local day. The Gantt no longer looks a year ahead for a yearly rule — it uses
  the visible window.
- **TaskNotes 4.15 through 4.x** already record moved occurrences, but they ship
  an earlier model release, so small placement differences remain possible.

[Editing a recurring task's dates](editing.md#rescheduling-a-recurring-task)
records a moved occurrence on TaskNotes 4.15 and later. Status and priority
[icons](appearance.md#task-icons) follow TaskNotes 5's task list when TaskNotes
5 is installed, and keep the older ring, disc, and dot on TaskNotes 4.

## Related

- [Settings → Calendar items](../settings/calendar-items.md)
- [Core Concepts → The two modes](../core-concepts.md#the-two-modes)
