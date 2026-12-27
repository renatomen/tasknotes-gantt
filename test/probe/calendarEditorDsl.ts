import * as editor from './calendarEditorDriver';
import type { Preview, ShownDay, WorkingDays } from './calendarEditorDriver';

type HowOften = 'always' | 'sometimes';

/** DSL for specs about editing a calendar, or a set of calendars, and previewing it. */
export interface CalendarEditor {
  preview(preview: Preview): Promise<void>;
  /** Moves the year preview on by one year. */
  showNextYear(): Promise<void>;
  /** Adds a calendar that is in the vault to the set. */
  addMember(name: string, workingDays: WorkingDays): Promise<void>;
  /** What the editor asks the user to do before there is anything to preview. */
  guidance(): string[];
  /** The colours the editor explains with a preview. */
  explainedColours(): string[];
  /** The names of the calendars the editor looked up in the vault, once for each time it did. */
  calendarsLookedUp(): string[];
  /** The weekdays a preview marks as in conflict, and whether it marks each one it shows. */
  conflicts(): Record<string, HowOften>;
}

function conflicts(): Record<string, HowOften> {
  const days = editor.readDays();
  const weekdaysOf = (some: ShownDay[]): string[] => some.map((day) => day.weekday);
  const agreed = new Set(weekdaysOf(days.filter((day) => !day.inConflict)));
  return Object.fromEntries(
    weekdaysOf(days.filter((day) => day.inConflict)).map((weekday) => [
      weekday,
      agreed.has(weekday) ? 'sometimes' : 'always',
    ]),
  );
}

const openEditor: CalendarEditor = {
  preview: editor.openPreview,
  showNextYear: editor.showNextYear,
  addMember: editor.addMember,
  guidance: editor.readGuidance,
  explainedColours: editor.readColourKey,
  calendarsLookedUp: editor.readLookups,
  conflicts,
};

/** Opens a calendar that works Monday to Friday. */
export async function editCalendar(): Promise<CalendarEditor> {
  await editor.openCalendar('Monday to Friday');
  return openEditor;
}

/**
 * `members` names the calendars in the set and the days each one works.
 * `brokenLinks` names members of the set that the vault has no calendar for.
 */
export async function editCalendarSet({
  members,
  brokenLinks = [],
}: {
  members: Record<string, WorkingDays>;
  brokenLinks?: string[];
}): Promise<CalendarEditor> {
  await editor.openCalendarSet(members, brokenLinks);
  return openEditor;
}
