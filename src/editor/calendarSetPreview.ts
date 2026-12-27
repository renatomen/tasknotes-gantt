/**
 * What the calendar editor shows for a calendar set: the preview layouts of its
 * member calendars combined, and the status line above them.
 *
 * @module editor/calendarSetPreview
 */

import { buildCalendarNotice } from '../bases/calendarConflicts';
import { buildGanttStripUnion, type GanttStripLayout } from './ganttStripLayout';
import type { MemberResolution } from './unionPreview';
import { buildWeekPreviewUnion, type WeekPreviewLayout } from './weekPreviewLayout';
import { buildYearGridUnion, type YearGridLayout } from './yearGridLayout';

interface CombinedLayouts {
  readonly week: WeekPreviewLayout;
  readonly strip: GanttStripLayout;
  readonly year: YearGridLayout;
}

interface CalendarSetStatus {
  /** The status line, or null when the set has nothing to say. */
  notice: string | null;
  needsAttention: boolean;
}

export interface CalendarSetPreview {
  layouts: CombinedLayouts;
  /** The members that resolved to a calendar; the others only count in the status. */
  calendarCount: number;
  status: CalendarSetStatus;
}

export function previewCalendarSet(
  members: readonly MemberResolution[],
  year: number,
): CalendarSetPreview {
  const calendars = members.filter((member) => member.kind === 'ok');
  const definitions = calendars.map((calendar) => calendar.definition);
  const names = calendars.map((calendar) => calendar.name);
  const layouts: CombinedLayouts = {
    // Built only when read, because building the strip fails for very many events.
    get week() {
      return buildWeekPreviewUnion(definitions, names);
    },
    get strip() {
      return buildGanttStripUnion(definitions, names);
    },
    year: buildYearGridUnion(definitions, year, names),
  };
  return { layouts, calendarCount: calendars.length, status: describeStatus(members, layouts) };
}

/**
 * The conflict count comes from the layout the Year tab renders, so the number
 * and the striped days can never drift. The Week and Strip tabs span other days
 * than that year, so a conflict only they show still warns: the line never reads
 * "all clear" while a stripe is visible.
 */
function describeStatus(
  members: readonly MemberResolution[],
  layouts: CombinedLayouts,
): CalendarSetStatus {
  const countOf = (kind: MemberResolution['kind']): number =>
    members.filter((member) => member.kind === kind).length;
  const conflictCount = layouts.year.cells.filter((cell) => cell.dayClass === 'conflict').length;
  const attention = {
    conflictCount,
    conflictsElsewhere:
      conflictCount === 0 &&
      (layouts.week.days.some((day) => day.conflict) ||
        layouts.strip.cells.some((cell) => cell.conflict)),
    invalidCount: countOf('invalid'),
    flaggedCount: countOf('unresolved'),
  };
  const needsAttention = Object.values(attention).some(Boolean);
  return {
    needsAttention,
    notice: buildCalendarNotice({
      ...attention,
      conflictYear: layouts.year.year,
      displayedCount: needsAttention ? 0 : countOf('ok'),
    }),
  };
}
