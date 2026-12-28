/**
 * The notices above the chart: what there is to tell the user about this Gantt.
 *
 * @module bases/ganttNotices
 */

export interface GanttNotice {
  id: 'read-only' | 'calendars' | 'date-mapping';
  /** Its Lucide icon. */
  icon: string;
  text: string;
  /** What pressing it does. A notice without this is a plain line of text. */
  onPress?: () => void;
}

export interface GanttNoticeFacts {
  readOnly: boolean;
  taskNotesPresent: boolean | undefined;
  aboutCalendars: string | null;
  openCalendarPicker: (() => void) | undefined;
  aboutDateMapping: string | undefined;
}

/** The notices to show, from top to bottom. */
export function listGanttNotices({
  readOnly,
  taskNotesPresent,
  aboutCalendars,
  openCalendarPicker,
  aboutDateMapping,
}: GanttNoticeFacts): GanttNotice[] {
  const notices: GanttNotice[] = [];
  if (readOnly) {
    notices.push({
      id: 'read-only',
      icon: 'lock',
      text: taskNotesPresent
        ? 'Read-only — TaskNotes write access unavailable'
        : 'Read-only — install TaskNotes to edit',
    });
  }
  if (aboutCalendars && openCalendarPicker) {
    notices.push({
      id: 'calendars',
      icon: 'calendar-days',
      text: `${aboutCalendars} — click to manage`,
      onPress: openCalendarPicker,
    });
  }
  if (aboutDateMapping) {
    notices.push({ id: 'date-mapping', icon: 'alert-triangle', text: aboutDateMapping });
  }
  return notices;
}
