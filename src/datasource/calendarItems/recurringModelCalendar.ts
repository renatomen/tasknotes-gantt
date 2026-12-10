/**
 * Recurring occupancy from the model calendar.
 *
 * One call per task. Dates the model cannot parse are dropped field by field
 * so one bad value cannot hide the rest of the task. The task id is the note
 * path. Placement is the local civil day of the entry start; the occurrence
 * identity is what the item id carries, because a moved occurrence is drawn
 * on its new day and still names its original day.
 *
 * @module datasource/calendarItems/recurringModelCalendar
 */

import {
  buildCalendarEntries,
  calendarDateToInstant,
  calendarInstantToDate,
  type CalendarEntry,
  type CalendarTask,
} from '@tasknotes/model/calendar';
import { normalizeTaskReference } from '@tasknotes/model/operations';
import { parseLinkToPath } from '@tasknotes/model/mapping';
import type { TaskNotesTaskInfo, TaskNotesTimeEntry } from '../TaskNotesSource';
import type { CalendarDerivationWindow, CalendarOccupancy, LocalDay } from './types';
import { makeCalendarItemId } from './types';
import { isRealCalendarDay, shiftLocalDay } from './normalizers';
import type { RecurringInstanceState, TaskReferenceResolver } from './recurringSource';

export interface RecurringModelInput {
  tasks: readonly TaskNotesTaskInfo[];
  window: CalendarDerivationWindow;
  toggles: {
    showRecurring: boolean;
    showCompletedRecurringInstances: boolean;
    showSkippedRecurringInstances: boolean;
  };
  resolveTaskReference?: TaskReferenceResolver;
  timezone?: string;
  now?: string;
}

const MAX_OCCUPANCY_DAYS_PER_SERIES = 1_000;

/** How far past each window edge an instance's own days are still read; a longer span is cut at that margin. */
const MAX_INSTANCE_MARGIN_DAYS = 366;

const MS_PER_DAY = 86_400_000;

const STATE_PRECEDENCE: Record<RecurringInstanceState, number> = {
  projected: 1,
  next: 2,
  materialized: 3,
  skipped: 4,
  completed: 5,
};

interface OccupancyFact {
  day: LocalDay;
  /** The first day the fact's instance occupies; on a shared day the later start wins. */
  start: LocalDay;
  /** The instance's real due day; past its last owned day when a later instance cuts it. */
  due: LocalDay;
  state: RecurringInstanceState;
  identity: string;
  notePath?: string;
}

function defaultCalendarTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function defaultCalendarNow(): string {
  return new Date().toISOString();
}

function asDateString(value: Date | string | null | undefined): string | undefined {
  if (value == null || value === '') return undefined;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  return value;
}

function calendarDate(value: string | undefined, timezone: string): string | undefined {
  if (typeof value !== 'string' || value === '') return undefined;
  const trimmed = value.trim().replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, '$1T');
  for (const candidate of [value, trimmed]) {
    try {
      calendarDateToInstant(candidate, timezone);
      return candidate;
    } catch {
      // Try the next spelling.
    }
  }
  return undefined;
}

function validDateList(values: readonly string[] | null | undefined, timezone: string): string[] | undefined {
  if (!Array.isArray(values)) return undefined;
  return values.flatMap((value) => {
    const parsed = calendarDate(value, timezone);
    return parsed ? [parsed] : [];
  });
}

function recurrenceAnchor(
  value: string | null | undefined,
): 'scheduled' | 'completion' | undefined {
  return value === 'scheduled' || value === 'completion' ? value : undefined;
}

function optionalText(value: string | null | undefined): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * An impossible scheduled day is not an anchor. Dropping it avoids rolling the
 * series onto the next month.
 */
function scheduledForModel(value: Date | string | null | undefined, timezone: string): string | undefined {
  const parsed = calendarDate(asDateString(value), timezone);
  const day = parsed?.slice(0, 10);
  return parsed && day && isRealCalendarDay(day) ? parsed : undefined;
}

function projectTask(task: TaskNotesTaskInfo, timezone: string): CalendarTask {
  const timeEntries = Array.isArray(task.timeEntries)
    ? task.timeEntries.flatMap((entry) => {
        if (typeof entry?.startTime !== 'string') return [];
        const startTime = calendarDate(entry.startTime, timezone);
        const endTime = typeof entry.endTime === 'string' ? calendarDate(entry.endTime, timezone) : undefined;
        if (!startTime) return [];
        if (typeof entry.endTime === 'string' && !endTime) return [];
        const projected: TaskNotesTimeEntry = { ...entry, startTime, ...(endTime ? { endTime } : {}) };
        return [projected];
      })
    : undefined;
  return {
    path: task.path,
    title: task.title ?? '',
    status: task.status ?? undefined,
    scheduled: scheduledForModel(task.scheduled, timezone),
    due: calendarDate(asDateString(task.due), timezone),
    timeEstimate: task.timeEstimate ?? undefined,
    recurrence: optionalText(task.recurrence),
    recurrence_anchor: recurrenceAnchor(task.recurrence_anchor),
    recurrence_original_date: optionalText(task.recurrence_original_date),
    recurrence_parent: optionalText(task.recurrence_parent),
    occurrence_date: optionalText(task.occurrence_date),
    complete_instances: validDateList(task.complete_instances, timezone),
    skipped_instances: validDateList(task.skipped_instances, timezone),
    timeEntries,
    // A rejected calendar date does not throw here; the prefix is compared as text.
    googleCalendarMovedOriginalDates: Array.isArray(task.googleCalendarMovedOriginalDates)
      ? task.googleCalendarMovedOriginalDates.filter((value): value is string => typeof value === 'string')
      : undefined,
    googleCalendarExceptionOriginalScheduled: optionalText(task.googleCalendarExceptionOriginalScheduled),
  };
}

function placementDay(start: string, timezone: string): LocalDay {
  const instant = calendarDateToInstant(start, timezone);
  return calendarInstantToDate(instant, timezone, true).slice(0, 10);
}

function stateOf(entry: CalendarEntry): RecurringInstanceState {
  if (entry.isCompleted) return 'completed';
  if (entry.isSkipped) return 'skipped';
  if (entry.recurringKind === 'next-scheduled') return 'next';
  return 'projected';
}

function parentPath(task: TaskNotesTaskInfo, resolve: RecurringModelInput['resolveTaskReference']): string {
  const raw = task.recurrence_parent ?? '';
  const resolved = resolve?.(parseLinkToPath(raw), task.path) ?? raw;
  return resolved;
}

function occurrenceIdentity(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const day = value.slice(0, 10);
  return isRealCalendarDay(day) ? day : undefined;
}

interface ResolvedMaterializedChild {
  parentKey: string;
  identity: string;
  task: TaskNotesTaskInfo;
}

/** One failing parent lookup drops that child. The resolved key is reused later. */
function resolvedMaterializedChildren(
  tasks: readonly TaskNotesTaskInfo[],
  resolve: RecurringModelInput['resolveTaskReference'],
): ResolvedMaterializedChild[] {
  const children: ResolvedMaterializedChild[] = [];
  for (const task of tasks) {
    try {
      const identity = occurrenceIdentity(task.occurrence_date);
      if (!task.recurrence_parent || !identity) continue;
      const parentKey = normalizeTaskReference(parentPath(task, resolve));
      if (!parentKey) continue;
      children.push({ parentKey, identity, task });
    } catch {
      // A resolver that throws drops this child, not the batch.
    }
  }
  return children;
}

function materializedForModel(children: readonly ResolvedMaterializedChild[]): Record<string, string[]> {
  const occurrences: Record<string, string[]> = Object.create(null);
  for (const child of children) {
    const dates = occurrences[child.parentKey] ?? [];
    dates.push(child.identity);
    occurrences[child.parentKey] = dates;
  }
  return occurrences;
}

function materializedFacts(
  children: readonly ResolvedMaterializedChild[],
  parent: TaskNotesTaskInfo,
  window: CalendarDerivationWindow,
  timezone: string,
): OccupancyFact[] {
  const parentKey = normalizeTaskReference(parent.path);
  const facts: OccupancyFact[] = [];
  for (const child of children) {
    if (child.parentKey !== parentKey) continue;
    const scheduled = scheduledForModel(child.task.scheduled, timezone);
    const placed = scheduled ? placementDay(scheduled, timezone) : child.identity;
    if (!isRealCalendarDay(placed)) continue;
    const due = childDueDay(child.task, placed, timezone);
    for (const day of windowDaysThrough(placed, due, window)) {
      facts.push({ day, start: placed, due, state: 'materialized', identity: child.identity, notePath: child.task.path });
    }
  }
  return facts;
}

/** The child's own due day; a missing due, or one before `placed`, leaves the single day `placed`. */
function childDueDay(task: TaskNotesTaskInfo, placed: LocalDay, timezone: string): LocalDay {
  const due = calendarDate(asDateString(task.due), timezone);
  const day = due ? placementDay(due, timezone) : undefined;
  return day !== undefined && day > placed ? day : placed;
}

/** The in-window days from `first` through `end` inclusive; the window bounds the walk, so a far-off due date cannot run it long. */
function windowDaysThrough(first: LocalDay, end: LocalDay, window: CalendarDerivationWindow): LocalDay[] {
  const days: LocalDay[] = [];
  const from = first > window.startDate ? first : window.startDate;
  for (let day = from; day <= end && day < window.endDateExclusive; day = shiftLocalDay(day, 1)) days.push(day);
  return days;
}

/** On a shared day the later-starting instance wins; instances starting together fall back to state precedence. */
function outranks(fact: OccupancyFact, current: OccupancyFact): boolean {
  if (fact.start !== current.start) return fact.start > current.start;
  const precedence = STATE_PRECEDENCE[fact.state] - STATE_PRECEDENCE[current.state];
  if (precedence !== 0) return precedence > 0;
  return fact.identity < current.identity;
}

function chooseFacts(facts: readonly OccupancyFact[]): OccupancyFact[] {
  const byDay = new Map<LocalDay, OccupancyFact>();
  for (const fact of facts) {
    const current = byDay.get(fact.day);
    if (!current || outranks(fact, current)) byDay.set(fact.day, fact);
  }
  return [...byDay.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-MAX_OCCUPANCY_DAYS_PER_SERIES);
}

/** An all-day span entry runs through the day before its exclusive end; any other entry covers its start day. */
function entryLastDay(entry: CalendarEntry, first: LocalDay): LocalDay {
  if (entry.type !== 'scheduledToDueSpan' || !entry.allDay || !entry.end) return first;
  const last = shiftLocalDay(entry.end.slice(0, 10), -1);
  return last > first ? last : first;
}

/**
 * A single-day entry keeps its day even outside the window, because a timed
 * span's days arrive as separate entries that set the instance's start and due
 * together; an all-day span lists only its in-window days.
 */
function entryFacts(entry: CalendarEntry, timezone: string, window: CalendarDerivationWindow): OccupancyFact[] {
  if (!entry.recurringKind) return [];
  const first = placementDay(entry.start, timezone);
  const identity = entry.instanceDate ?? first;
  const due = entryLastDay(entry, first);
  const days = due === first ? [first] : windowDaysThrough(first, due, window);
  return days
    .filter((day) => isRealCalendarDay(day))
    .map((day) => ({ day, start: first, due, state: stateOf(entry), identity }));
}

function inWindow(fact: OccupancyFact, window: CalendarDerivationWindow): boolean {
  return fact.day >= window.startDate && fact.day < window.endDateExclusive;
}

/**
 * A timed span arrives as one entry per day; every fact of an instance takes
 * the instance's earliest start and latest due.
 */
function withInstanceSpans(facts: readonly OccupancyFact[]): OccupancyFact[] {
  const spans = new Map<string, { start: LocalDay; due: LocalDay }>();
  for (const fact of facts) {
    const span = spans.get(fact.identity);
    spans.set(fact.identity, {
      start: span === undefined || fact.start < span.start ? fact.start : span.start,
      due: span === undefined || fact.due > span.due ? fact.due : span.due,
    });
  }
  return facts.map((fact) => ({ ...fact, ...spans.get(fact.identity) }));
}

function daysFrom(first: LocalDay, last: LocalDay): number {
  const utc = (day: LocalDay) => {
    const [year = 0, month = 0, dayOfMonth = 0] = day.split('-').map(Number);
    return Date.UTC(year, month - 1, dayOfMonth);
  };
  return Math.round((utc(last) - utc(first)) / MS_PER_DAY);
}

/**
 * A timed span arrives one entry per in-range day, so an instance crossing a
 * window edge would look as if it began or ended there. Reading one series
 * span past each edge keeps each instance's own start and due.
 */
function instanceMarginDays(task: CalendarTask, timezone: string): number {
  if (!task.scheduled || !task.due) return 0;
  const span = daysFrom(placementDay(task.scheduled, timezone), placementDay(task.due, timezone));
  return Math.min(Math.max(span, 0), MAX_INSTANCE_MARGIN_DAYS);
}

function toOccupancy(taskPath: string, facts: readonly OccupancyFact[]): CalendarOccupancy[] {
  return facts.map((fact) => ({
    family: 'recurring-instance' as const,
    itemId: makeCalendarItemId('recurring-instance', taskPath, fact.identity),
    day: fact.day,
    minutes: null,
    stateClass: fact.state,
    occurrenceDay: fact.identity,
    ...(fact.notePath === undefined ? {} : { notePath: fact.notePath }),
    ...(fact.due > fact.start ? { instanceDue: fact.due } : {}),
  }));
}

/** Recurring occupancy for one derivation window. A bad task drops out of the batch. */
export function deriveRecurringOccupancy(input: RecurringModelInput): {
  occupancyByTaskPath: Map<string, readonly CalendarOccupancy[]>;
  plainBarSuppressedTaskPaths: Set<string>;
} {
  const timezone = input.timezone ?? defaultCalendarTimezone();
  const now = input.now ?? defaultCalendarNow();
  const materializedChildren = resolvedMaterializedChildren(input.tasks, input.resolveTaskReference);
  const materializedOccurrences = materializedForModel(materializedChildren);
  const occupancyByTaskPath = new Map<string, readonly CalendarOccupancy[]>();
  const plainBarSuppressedTaskPaths = new Set<string>();

  for (const task of input.tasks) {
    if (typeof task.recurrence !== 'string' || task.recurrence === '') continue;
    try {
      const projected = projectTask(task, timezone);
      if (!projected.scheduled) continue;
      const margin = instanceMarginDays(projected, timezone);
      const entries = buildCalendarEntries({
        tasks: [projected],
        range: {
          start: shiftLocalDay(input.window.startDate, -margin),
          end: shiftLocalDay(input.window.endDateExclusive, margin),
        },
        timezone,
        now,
        settings: {
          showScheduled: false,
          showDue: false,
          showTimeEntries: false,
          showScheduledToDueSpan: true,
          showOverdueOnToday: false,
          showRecurring: input.toggles.showRecurring,
          showCompletedRecurringInstances: input.toggles.showCompletedRecurringInstances,
          showSkippedRecurringInstances: input.toggles.showSkippedRecurringInstances,
        },
        materializedOccurrences,
      });
      const facts = [
        ...withInstanceSpans(entries.flatMap((entry) => entryFacts(entry, timezone, input.window))).filter((fact) =>
          inWindow(fact, input.window),
        ),
        ...materializedFacts(materializedChildren, task, input.window, timezone),
      ];
      const chosen = chooseFacts(facts);
      if (chosen.length > 0) occupancyByTaskPath.set(task.path, toOccupancy(task.path, chosen));
      if (input.toggles.showRecurring) plainBarSuppressedTaskPaths.add(task.path);
    } catch {
      // One unreadable task drops its occurrences, not the batch.
    }
  }
  return { occupancyByTaskPath, plainBarSuppressedTaskPaths };
}
