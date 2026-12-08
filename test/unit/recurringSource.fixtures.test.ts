/**
 * Occupancy for the model's shipped calendar fixtures.
 *
 * Expected recurring entries yield one fact for every day they cover, then
 * collapse to one fact per day, owned by the instance that starts later. The
 * model has no materialized entry kind, so a child note or a fixture
 * materialized-occurrence list adds that fact from the inputs before the
 * per-day collapse.
 *
 * The Gantt always draws scheduled-to-due spans. A fixture that turns spans off
 * while a recurring task has a due after its scheduled date describes TaskNotes'
 * calendar default, which the Gantt departs from on purpose, so it is not a
 * parity reference.
 */

import { describe, expect, it } from '@jest/globals';
import type { TaskInfo } from '@tasknotes/model';
import {
  calendarDateToInstant,
  calendarInstantToDate,
  type CalendarEntry,
} from '@tasknotes/model/calendar';
import { calendarFixtures, type CalendarFixture } from '@tasknotes/model/calendar/fixtures';
import { parseLinkToPath } from '@tasknotes/model/mapping';
import { normalizeTaskReference } from '@tasknotes/model/operations';
import { makeCalendarItemId } from '../../src/datasource/calendarItems';
import { expandRecurringOccupancy } from '../../src/datasource/calendarItems/recurringSource';
import { isRealCalendarDay } from '../../src/datasource/calendarItems/normalizers';
import type { TaskNotesTaskInfo } from '../../src/datasource/TaskNotesSource';

const NATIVE_FIXTURE_COUNT = 11;

type OccupancyState = 'projected' | 'next' | 'materialized' | 'skipped' | 'completed';

interface OccupancyFact {
  taskPath: string;
  day: string;
  state: OccupancyState;
  identity: string;
}

/** An expected fact plus the first day its instance occupies, which decides who owns a shared day. */
interface InstanceFact extends OccupancyFact {
  start: string;
}

const STATE_PRECEDENCE: Record<OccupancyState, number> = {
  projected: 1,
  next: 2,
  materialized: 3,
  skipped: 4,
  completed: 5,
};

function isRecurringFixture(fixture: CalendarFixture): boolean {
  return (
    fixture.name.startsWith('native-') ||
    fixture.expectedEntries.some((entry) => entry.recurringKind !== undefined)
  );
}

function hasSpanEligibleRecurringTask(fixture: CalendarFixture): boolean {
  return fixture.input.tasks.some(
    (task) =>
      !!task.recurrence &&
      !!task.scheduled &&
      !!task.due &&
      calendarDateToInstant(task.due, fixture.input.timezone) >
        calendarDateToInstant(task.scheduled, fixture.input.timezone),
  );
}

function departsFromGanttSpans(fixture: CalendarFixture): boolean {
  return fixture.input.settings?.showScheduledToDueSpan !== true && hasSpanEligibleRecurringTask(fixture);
}

function recurringFixtures(): CalendarFixture[] {
  return calendarFixtures.filter(isRecurringFixture);
}

function parityFixtures(): CalendarFixture[] {
  return recurringFixtures().filter((fixture) => !departsFromGanttSpans(fixture));
}

function civilDay(start: string, timezone: string): string {
  const instant = calendarDateToInstant(start, timezone);
  return calendarInstantToDate(instant, timezone, true).slice(0, 10);
}

function nextDay(day: string): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** An all-day span covers its start through the day before its exclusive end; any other entry covers its start day. */
function coveredDays(entry: CalendarEntry, timezone: string): string[] {
  const first = civilDay(entry.start, timezone);
  if (entry.type !== 'scheduledToDueSpan' || !entry.allDay || !entry.end) return [first];
  const days: string[] = [];
  for (let day = first; day < entry.end.slice(0, 10); day = nextDay(day)) days.push(day);
  return days;
}

function acceptedScheduledDay(value: string | undefined, timezone: string): string | undefined {
  if (!value) return undefined;
  const spaced = value.trim().replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, '$1T');
  for (const candidate of [value, spaced]) {
    try {
      calendarDateToInstant(candidate, timezone);
      if (!isRealCalendarDay(candidate.slice(0, 10))) return undefined;
      const day = civilDay(candidate, timezone);
      return isRealCalendarDay(day) ? day : undefined;
    } catch {
      // Try the next spelling.
    }
  }
  return undefined;
}

function stateOf(entry: CalendarEntry): OccupancyState {
  if (entry.isCompleted) return 'completed';
  if (entry.isSkipped) return 'skipped';
  if (entry.recurringKind === 'next-scheduled') return 'next';
  return 'projected';
}

function pathForTaskId(fixture: CalendarFixture, taskId: string): string {
  const task = fixture.input.tasks.find((candidate) => (candidate.id || candidate.path) === taskId);
  if (!task) throw new Error(`${fixture.name} has no task ${taskId}`);
  return task.path;
}

function parentPathOf(task: TaskInfo, tasks: readonly TaskInfo[]): string | undefined {
  if (!task.recurrence_parent) return undefined;
  const key = normalizeTaskReference(parseLinkToPath(task.recurrence_parent));
  const parent = tasks.find(
    (candidate) =>
      normalizeTaskReference(candidate.path) === key ||
      (candidate.id !== undefined && normalizeTaskReference(candidate.id) === key),
  );
  return parent?.path;
}

function inWindow(day: string, fixture: CalendarFixture): boolean {
  const start = fixture.input.range.start.slice(0, 10);
  const end = fixture.input.range.end.slice(0, 10);
  return day >= start && day < end;
}

function recurringFacts(fixture: CalendarFixture): InstanceFact[] {
  const byInstanceDay = new Map<string, InstanceFact>();
  const instanceStarts = new Map<string, string>();
  for (const entry of fixture.expectedEntries) {
    if (!entry.recurringKind) continue;
    const taskPath = pathForTaskId(fixture, entry.taskId);
    const first = civilDay(entry.start, fixture.input.timezone);
    const identity = entry.instanceDate ?? first;
    const instanceKey = `${taskPath}\0${identity}`;
    const knownStart = instanceStarts.get(instanceKey);
    if (knownStart === undefined || first < knownStart) instanceStarts.set(instanceKey, first);
    for (const day of coveredDays(entry, fixture.input.timezone)) {
      if (!inWindow(day, fixture)) continue;
      byInstanceDay.set(`${instanceKey}\0${day}`, { taskPath, day, state: stateOf(entry), identity, start: first });
    }
  }
  return [...byInstanceDay.values()].map((fact) => ({
    ...fact,
    start: instanceStarts.get(`${fact.taskPath}\0${fact.identity}`) ?? fact.start,
  }));
}

function tasksWithContextOccurrences(fixture: CalendarFixture): TaskInfo[] {
  const tasks = [...fixture.input.tasks];
  for (const [parentId, dates] of Object.entries(fixture.input.materializedOccurrences ?? {})) {
    const parent = tasks.find((task) => (task.id || task.path) === parentId);
    const parentPath = parent?.path ?? parentId;
    for (const date of dates) {
      const identity = date.slice(0, 10);
      const present = tasks.some(
        (task) =>
          task.occurrence_date?.slice(0, 10) === identity && parentPathOf(task, tasks) === parentPath,
      );
      if (present) continue;
      tasks.push({
        id: `${parentId}-${identity}`,
        path: `${parentPath}#${identity}`,
        title: identity,
        status: 'open',
        priority: 'normal',
        archived: false,
        recurrence_parent: parentPath,
        occurrence_date: identity,
      });
    }
  }
  return tasks;
}

function materializedFacts(fixture: CalendarFixture, tasks: readonly TaskInfo[]): InstanceFact[] {
  const facts: InstanceFact[] = [];
  for (const task of tasks) {
    const parent = parentPathOf(task, tasks);
    const identity = task.occurrence_date?.slice(0, 10);
    if (!parent || !identity || !isRealCalendarDay(identity)) continue;
    const scheduled = acceptedScheduledDay(task.scheduled, fixture.input.timezone);
    const day = scheduled ?? identity;
    if (!isRealCalendarDay(day) || !inWindow(day, fixture)) continue;
    facts.push({ taskPath: parent, day, state: 'materialized', identity, start: day });
  }
  return facts;
}

/** On a shared day the instance that starts later wins; a shared start falls back to state precedence. */
function outranks(fact: InstanceFact, current: InstanceFact): boolean {
  if (fact.start !== current.start) return fact.start > current.start;
  const precedence = STATE_PRECEDENCE[fact.state] - STATE_PRECEDENCE[current.state];
  if (precedence !== 0) return precedence > 0;
  return fact.identity < current.identity;
}

function collapseDays(facts: readonly InstanceFact[]): OccupancyFact[] {
  const byDay = new Map<string, InstanceFact>();
  for (const fact of facts) {
    const key = `${fact.taskPath}\0${fact.day}`;
    const current = byDay.get(key);
    if (!current || outranks(fact, current)) byDay.set(key, fact);
  }
  return [...byDay.values()].map(({ taskPath, day, state, identity }) => ({ taskPath, day, state, identity }));
}

function sortFacts(facts: readonly OccupancyFact[]): OccupancyFact[] {
  return [...facts].sort(
    (a, b) =>
      a.taskPath.localeCompare(b.taskPath) ||
      a.day.localeCompare(b.day) ||
      a.identity.localeCompare(b.identity),
  );
}

function toInputTask(task: TaskInfo): TaskNotesTaskInfo {
  return {
    path: task.path,
    title: task.title,
    status: task.status,
    scheduled: task.scheduled,
    due: task.due,
    recurrence: task.recurrence,
    recurrence_anchor: task.recurrence_anchor,
    recurrence_original_date: task.recurrence_original_date,
    complete_instances: task.complete_instances,
    skipped_instances: task.skipped_instances,
    recurrence_parent: task.recurrence_parent,
    occurrence_date: task.occurrence_date,
    timeEstimate: task.timeEstimate,
    timeEntries: task.timeEntries,
    googleCalendarMovedOriginalDates: task.googleCalendarMovedOriginalDates,
    googleCalendarExceptionOriginalScheduled: task.googleCalendarExceptionOriginalScheduled,
  };
}

function identityFromItemId(itemId: string, taskPath: string): string {
  const base = makeCalendarItemId('recurring-instance', taskPath);
  if (!itemId.startsWith(`${base}@`)) throw new Error(`unexpected item id ${itemId}`);
  return decodeURIComponent(itemId.slice(base.length + 1));
}

function adapterFacts(fixture: CalendarFixture, tasks: readonly TaskInfo[]): OccupancyFact[] {
  const settings = fixture.input.settings;
  const batch = expandRecurringOccupancy({
    tasks: tasks.map(toInputTask),
    window: {
      startDate: fixture.input.range.start.slice(0, 10),
      endDateExclusive: fixture.input.range.end.slice(0, 10),
    },
    toggles: {
      showRecurring: settings?.showRecurring !== false,
      showCompletedRecurringInstances: settings?.showCompletedRecurringInstances !== false,
      showSkippedRecurringInstances: settings?.showSkippedRecurringInstances !== false,
    },
    timezone: fixture.input.timezone,
    now: fixture.input.now,
  });
  const facts: OccupancyFact[] = [];
  for (const [taskPath, occupancy] of batch.occupancyByTaskPath) {
    for (const entry of occupancy) {
      facts.push({
        taskPath,
        day: entry.day,
        state: entry.stateClass as OccupancyState,
        identity: identityFromItemId(entry.itemId, taskPath),
      });
    }
  }
  return facts;
}

function expectedFacts(fixture: CalendarFixture, tasks: readonly TaskInfo[]): OccupancyFact[] {
  return sortFacts(collapseDays([...recurringFacts(fixture), ...materializedFacts(fixture, tasks)]));
}

describe('recurringSource — shipped calendar fixtures', () => {
  it('includes every moved-occurrence fixture', () => {
    const native = calendarFixtures.filter((fixture) => fixture.name.startsWith('native-'));
    expect(native).toHaveLength(NATIVE_FIXTURE_COUNT);
    expect(recurringFixtures().filter((fixture) => fixture.name.startsWith('native-'))).toHaveLength(
      NATIVE_FIXTURE_COUNT,
    );
  });

  it('should leave parity only for fixtures whose span setting the Gantt overrides', () => {
    expect(recurringFixtures().filter(departsFromGanttSpans).map((fixture) => fixture.name)).toEqual([
      'recurring-due-remains-standalone-deadline',
    ]);
  });

  it.each(parityFixtures())('$name', (fixture) => {
    const tasks = tasksWithContextOccurrences(fixture);
    expect(sortFacts(adapterFacts(fixture, tasks))).toEqual(expectedFacts(fixture, tasks));
  });
});
