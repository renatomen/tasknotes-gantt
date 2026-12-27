import * as editor from './calendarEditorDriver';
import type { Preview, WorkingDays } from './calendarEditorDriver';

/**
 * DSL for specs about editing a calendar, or a set of calendars, and previewing
 * it. A calendar works Monday to Friday unless a spec says otherwise.
 */
export interface CalendarEditor {
  preview(preview: Preview): Promise<void>;
  addMember(name: string): Promise<void>;
  /** What the editor asks the user to do before there is anything to preview. */
  guidance(): string[];
  /** The colours the editor explains with a preview. */
  explainedColours(): string[];
  /** The weekdays a preview marks as in conflict, from Monday on. */
  weekdaysInConflict(): string[];
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const weekdayOf = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });

function weekdaysInConflict(): string[] {
  const marked = new Set(editor.readConflictDates().map(weekdayOf));
  return [...marked].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b));
}

const openEditor: CalendarEditor = {
  preview: editor.openPreview,
  addMember: editor.addMember,
  guidance: editor.readGuidance,
  explainedColours: editor.readColourKey,
  weekdaysInConflict,
};

export function editCalendar(): CalendarEditor {
  editor.openCalendar('Monday to Friday');
  return openEditor;
}

/** `members` names the calendars in the set and the days each one works. */
export function editCalendarSet({
  members,
}: {
  members: Record<string, WorkingDays>;
}): CalendarEditor {
  editor.openCalendarSet(members);
  return openEditor;
}
