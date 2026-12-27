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
  week: WeekPreviewLayout;
  strip: GanttStripLayout;
  year: YearGridLayout;
}

export interface CalendarSetStatus {
  /** The status line, or null when the set has nothing to say. */
  notice: string | null;
  needsAttention: boolean;
}

export interface CalendarSetPreview extends CombinedLayouts {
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
  const layouts = {
    week: buildWeekPreviewUnion(definitions, names),
    strip: buildGanttStripUnion(definitions, names),
    year: buildYearGridUnion(definitions, year, names),
  };
  return { ...layouts, calendarCount: calendars.length, status: describeStatus(members, layouts) };
}

/**
 * The conflict count comes from the layout the Year tab renders, so the number
 * and the striped days can never drift. The Week and Strip tabs span other days
 * than that year, so a conflict only they show still warns: the line never reads
 * "all clear" while a stripe is visible.
 */
function describeStatus(
  members: readonly MemberResolution[],
  { week, strip, year }: CombinedLayouts,
): CalendarSetStatus {
  const countOf = (kind: MemberResolution['kind']): number =>
    members.filter((member) => member.kind === kind).length;
  const attention = {
    conflictCount: year.cells.filter((cell) => cell.dayClass === 'conflict').length,
    conflictsElsewhere: [...week.days, ...strip.cells].some((day) => day.conflict),
    invalidCount: countOf('invalid'),
    flaggedCount: countOf('unresolved'),
  };
  const needsAttention = Object.values(attention).some(Boolean);
  return {
    needsAttention,
    notice: buildCalendarNotice({
      ...attention,
      conflictYear: year.year,
      // How many calendars are combined only matters while nothing needs attention.
      displayedCount: needsAttention ? 0 : countOf('ok'),
    }),
  };
}
