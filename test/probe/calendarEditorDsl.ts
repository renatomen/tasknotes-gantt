import * as editor from './calendarEditorDriver';
import type { ColourKey, Preview, WorkingDays } from './calendarEditorDriver';

/** DSL for specs about editing a calendar, or a set of calendars, and previewing it. */
export interface CalendarEditor {
  preview(preview: Preview): Promise<void>;
  /** Moves the year preview on by one year. */
  showNextYear(): Promise<void>;
  /** Adds a calendar that is in the vault to the set. */
  addMember(name: string, workingDays: WorkingDays): Promise<void>;
  /** What the editor asks the user to do before there is anything to preview. */
  guidance(): string[];
  /** What the editor says each colour of a preview means, in the order it explains them. */
  explainedColours(): ColourKey[];
  /** The names of the calendars the editor looked up in the vault, once for each time it did. */
  calendarsLookedUp(): string[];
  /** The "YYYY-MM-DD" dates of the days a preview marks as in conflict. */
  conflicts(): string[];
  /** The year the year preview says it shows. */
  yearShown(): number;
}

const openEditor: CalendarEditor = {
  preview: editor.openPreview,
  showNextYear: editor.showNextYear,
  addMember: editor.addMember,
  guidance: editor.readGuidance,
  explainedColours: editor.readColourKeys,
  calendarsLookedUp: editor.readLookups,
  conflicts: editor.readConflicts,
  yearShown: editor.readYear,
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

/** Days from one "YYYY-MM-DD" date to another, both included. */
export interface Period {
  from: string;
  to: string;
}

export const wholeYear = (year: number): Period => ({ from: `${year}-01-01`, to: `${year}-12-31` });

/** The dates of all Fridays and Sundays in a period, earliest first. */
export function fridaysAndSundays({ from, to }: Period): string[] {
  const dates: string[] = [];
  for (const day = new Date(from); day <= new Date(to); day.setUTCDate(day.getUTCDate() + 1)) {
    if (day.getUTCDay() === 5 || day.getUTCDay() === 0) dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}
