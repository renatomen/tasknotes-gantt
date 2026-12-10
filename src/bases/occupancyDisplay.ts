/**
 * Occupancy-display shaping (calendar-view union): how a row's per-instance
 * whole-day occupancy renders — the envelope span that replaces a suppressed
 * plain bar, the union envelope with its synthetic plain run when occupied
 * days overflow the plain span, the whole-day runs the `BarContent` occupancy
 * branch pieces, and piece-level click routing.
 *
 * Dependency-free of Svelte/SVAR/Obsidian (mirrors the pure-module style of
 * {@link ./barTreatment}); `ganttSync` consumes it while building SVAR tasks.
 *
 * @module bases/occupancyDisplay
 */

import type { RenderInstance } from '../controller/InstanceExpansion';
import { isoToLocalDate, isoToLocalEndOfDay, localIso } from '../controller/calendar/stretch';
import type { CalendarOccupancy } from '../datasource/calendarItems';
import {
  PLAIN_OCCUPANCY_STATE,
  isoDayUtcMs,
  nextDayIso,
  type OccupancyPiece,
  type OccupancyRunSpan,
} from '../render/segmentLayout';

export { PLAIN_OCCUPANCY_STATE };

/** How one row renders its occupancy: an envelope span (or null) plus the runs. */
export interface OccupancyDisplay {
  envelope: { start: Date; end: Date } | null;
  occupancyRuns: readonly OccupancyRunSpan[] | undefined;
}

/**
 * Resolve a row's occupancy display. While the family suppresses the plain
 * scheduled→due bar, the row's span becomes the occupancy envelope: earliest
 * occupied day 00:00 to the latest occupied day's END-of-day (a midnight end
 * draws one column short); a suppressed task with NO occupancy keeps its plain
 * bar untouched. With the family off, the plain span stays and the recorded
 * pieces overlay it — but a piece can only be placed as a fraction of its host
 * bar, so an occupied day OUTSIDE the plain span would be clipped to nothing.
 * That row switches to the UNION envelope (plain span + every occupied day)
 * and the plain bar rides along as a synthetic full-span `plain` run. The
 * plain run comes FIRST: the piece layer resolves days last-write-wins, so a
 * day claimed by an instance state keeps that state and the plain piece paints
 * only the unclaimed days.
 */
export function resolveOccupancyDisplay(
  inst: RenderInstance,
  occupancy: readonly CalendarOccupancy[],
): OccupancyDisplay {
  if (occupancy.length === 0) return { envelope: null, occupancyRuns: undefined };
  const runs = toOccupancyRuns(occupancy);
  if (inst.plainBarSuppressed === true) {
    return { envelope: occupancyEnvelope(occupancy, runs), occupancyRuns: runs };
  }
  if (!(inst.start instanceof Date) || !(inst.end instanceof Date)) {
    return { envelope: null, occupancyRuns: runs };
  }
  const plainStart = localIso(inst.start);
  const plainEnd = localIso(inst.end);
  const occupied = occupancyDayBounds(occupancy, runs);
  if (occupied.first >= plainStart && occupied.last <= plainEnd) {
    return { envelope: null, occupancyRuns: runs };
  }
  const firstDay = occupied.first < plainStart ? occupied.first : plainStart;
  const lastDay = occupied.last > plainEnd ? occupied.last : plainEnd;
  return {
    envelope: { start: isoToLocalDate(firstDay), end: isoToLocalEndOfDay(lastDay) },
    occupancyRuns: [
      {
        startDate: plainStart,
        days: inclusiveDayCount(plainStart, plainEnd),
        stateClass: PLAIN_OCCUPANCY_STATE,
      },
      ...runs,
    ],
  };
}

/**
 * `true` only when occupancy renders on a TASK row (per-task occupancy is the
 * recurring family's channel); else absent. An event row's occupancy belongs
 * to its own family — flagging it would let the switcher's recurring key
 * wrongly hide external series rows.
 */
export function recurringOccupancyFlag(
  inst: RenderInstance,
  occupancy: readonly CalendarOccupancy[],
): true | undefined {
  return occupancy.length > 0 && !inst.calendarItem ? true : undefined;
}

/**
 * Earliest occupied day and latest occupied-or-overrun day (local-day ISO keys
 * order chronologically). An overrun reaches past the cut run's last day, and
 * the bar is the ruler it is measured against, so the bar spans it too.
 */
function occupancyDayBounds(
  occupancy: readonly CalendarOccupancy[],
  runs: readonly OccupancyRunSpan[],
): {
  first: string;
  last: string;
} {
  let first = occupancy[0]!.day;
  let last = first;
  for (const entry of occupancy) {
    if (entry.day < first) first = entry.day;
    if (entry.day > last) last = entry.day;
  }
  for (const run of runs) {
    if (run.overrunEnd !== undefined && run.overrunEnd > last) last = run.overrunEnd;
  }
  return { first, last };
}

/** The occupancy envelope: earliest occupied day 00:00 → latest occupied-or-overrun day end-of-day. */
function occupancyEnvelope(
  occupancy: readonly CalendarOccupancy[],
  runs: readonly OccupancyRunSpan[],
): { start: Date; end: Date } {
  const { first, last } = occupancyDayBounds(occupancy, runs);
  return { start: isoToLocalDate(first), end: isoToLocalEndOfDay(last) };
}

/** Whole days from `startIso` to `endIso` inclusive (UTC math — no DST drift). */
function inclusiveDayCount(startIso: string, endIso: string): number {
  return Math.round((isoDayUtcMs(endIso) - isoDayUtcMs(startIso)) / 86_400_000) + 1;
}


/**
 * Whole-day runs for the piece layer. Consecutive days of one recurring
 * instance in one state merge into a single run, so the instance draws as one
 * bar; every other fact stays a one-day run.
 */
function toOccupancyRuns(occupancy: readonly CalendarOccupancy[]): OccupancyRunSpan[] {
  const runs: OccupancyRunSpan[] = [];
  let previous: CalendarOccupancy | undefined;
  for (const entry of occupancy) {
    const current = runs[runs.length - 1];
    if (current && previous && continuesInstance(previous, entry)) {
      current.days += 1;
    } else {
      if (current && previous && cutsShort(previous, entry)) current.overrunEnd = previous.instanceDue;
      runs.push({ startDate: entry.day, days: 1, stateClass: entry.stateClass, notePath: entry.notePath });
    }
    previous = entry;
  }
  return runs;
}

/** `entry` is another instance taking over the day after `previous`, whose own due day lies further on. */
function cutsShort(previous: CalendarOccupancy, entry: CalendarOccupancy): boolean {
  return (
    previous.instanceDue !== undefined &&
    previous.instanceDue > previous.day &&
    entry.family === 'recurring-instance' &&
    entry.itemId !== previous.itemId &&
    entry.day === nextDayIso(previous.day)
  );
}

function continuesInstance(previous: CalendarOccupancy, entry: CalendarOccupancy): boolean {
  return (
    entry.family === 'recurring-instance' &&
    previous.family === entry.family &&
    previous.itemId === entry.itemId &&
    previous.stateClass === entry.stateClass &&
    previous.notePath === entry.notePath &&
    entry.day === nextDayIso(previous.day)
  );
}

/**
 * Where a click on an occupancy piece routes: a materialized piece
 * opens its backing note; every other piece — and a materialized one whose
 * note is unresolved — routes to the owning recurring task.
 */
export function resolveOccupancyActivationPath(
  piece: { stateClass?: string; notePath?: string },
  taskSourcePath: string,
): string {
  return piece.stateClass === 'materialized' && piece.notePath ? piece.notePath : taskSourcePath;
}

/** The attribute an occupancy piece carries its occurrence's day on. */
export const OCCURRENCE_DAY_ATTRIBUTE = 'data-og-occurrence-day';

/** The day of the occurrence a piece draws; the plain stretch of a recurring bar draws none. */
export function occurrenceDayOf(piece: { day: string; stateClass?: string }): string | undefined {
  return piece.stateClass === PLAIN_OCCUPANCY_STATE ? undefined : piece.day;
}

/** An element under the pointer, as far as finding its occurrence piece goes; a DOM Element is one. */
export interface PointedNode {
  closest(selector: string): { getAttribute(name: string): string | null } | null;
}

/** A right-clicked bar, as far as finding the occurrence under the pointer goes; a DOM Element is one. */
export interface PointedBar<Node extends PointedNode> {
  readonly ownerDocument: { elementsFromPoint(x: number, y: number): readonly Node[] };
  contains(node: NoInfer<Node>): boolean;
}

/**
 * The day of the occurrence piece at `x`,`y` inside `bar`. The search asks the
 * bar's own window (a pop-out has its own document) and keeps to the bar's own
 * elements. It reads the whole stack, not just the top element, because the
 * bar's label is drawn over the pieces.
 */
export function occurrenceDayAt<Node extends PointedNode>(
  bar: PointedBar<Node>,
  x: number,
  y: number,
): string | undefined {
  const selector = `[${OCCURRENCE_DAY_ATTRIBUTE}]`;
  for (const node of bar.ownerDocument.elementsFromPoint(x, y)) {
    if (!bar.contains(node)) continue;
    const day = node.closest(selector)?.getAttribute(OCCURRENCE_DAY_ATTRIBUTE);
    if (day) return day;
  }
  return undefined;
}

/** What hovering an occupancy piece shows: its day and state, and the real due date of a cut instance. */
export function occupancyPieceTitle(piece: Pick<OccupancyPiece, 'day' | 'stateClass' | 'overrun'>): string {
  const parts = [piece.day];
  if (piece.stateClass) parts.push(piece.stateClass);
  if (piece.overrun) parts.push(`due ${piece.overrun.due}`);
  return parts.join(' — ');
}

/** Deterministic fingerprint of a bar's occupancy runs (order-preserving). */
export function occupancyRunsKey(runs: readonly OccupancyRunSpan[] | undefined): string {
  if (!runs?.length) return '';
  return runs
    .map((run) => `${run.startDate}~${run.days}~${run.stateClass ?? ''}~${run.notePath ?? ''}~${run.overrunEnd ?? ''}`)
    .join('|');
}
