import * as editor from './calendarEditorDriver';
import type {
  ColourKey,
  DatedEntry,
  DatedList,
  List,
  Mistake,
  Preview,
  Weekday,
  WorkingDays,
} from './calendarEditorDriver';

export interface ListInEditor {
  /** How the list is painted, to compare it with another list. */
  look(): ReturnType<typeof editor.readLook>;
}

/** A list of days in the open calendar. A day is named by its "YYYY-MM-DD" date. */
export interface DaysInEditor extends ListInEditor {
  add(day: { date: string; name: string }): Promise<void>;
  remove(date: string): Promise<void>;
  /** Shows the day on the chart as a marker. */
  makeMarker(date: string): Promise<void>;
  /** Shows a day that is a marker as an ordinary day again. */
  stopBeingMarker(date: string): Promise<void>;
  /** Whether the editor lets the user make any of the days a marker. */
  canHaveMarkers(): boolean;
  /** What the editor shows for each entry: "2026-04-14 Release", or why it can't be edited here. */
  shown(): string[];
  /** What breaks the table of days, such as "Remove of 2026-04-03 is on another line". */
  outOfLine(): string[];
  /** The entries in the calendar's note, as of the last save. */
  saved(): DatedEntry[];
}

/** When the open calendar works. */
export interface WorkingPatternInEditor {
  /** Asks for a working day to become a day off. */
  dropDay(day: Weekday): Promise<void>;
  /** The days of the week the editor shows as working. */
  weekdays(): Weekday[];
  /** Asks for the pattern to repeat every so many weeks. */
  repeatEvery(weeks: number): Promise<void>;
  /** Asks for a pattern that works on one day of each month. */
  repeatMonthlyOn(day: number): Promise<void>;
  /** The pattern in the calendar's note, as of the last save, such as "every second Monday". */
  saved(): string;
}

/** DSL for specs about editing a calendar, or a set of calendars, and previewing it. */
export interface CalendarEditor {
  /** The views the editor offers, in order, with "(open)" after the one it shows. */
  views(): string[];
  /** Opens a preview that has days to draw, or that asks for calendars first. */
  preview(preview: Preview): Promise<void>;
  /** Opens a preview of a calendar that has a mistake, so the preview can only say what is wrong. */
  tryToPreview(preview: Preview): Promise<void>;
  /** Leaves a preview for the form. */
  returnToForm(): Promise<void>;
  rename(name: string): Promise<void>;
  /** What the editor tells the user to fix, from top to bottom, such as "Name: Name cannot be empty". */
  toFix(): string[];
  readonly nonWorkingDays: DaysInEditor;
  readonly events: DaysInEditor;
  readonly workingHours: ListInEditor;
  readonly workingPattern: WorkingPatternInEditor;
  /** Whether the editor offers a save, by its button and to the view around it. */
  canBeSaved(): Promise<boolean>;
  /** Whether the editor warns of edits a user could lose, on screen and to the view around it. */
  hasUnsavedEdits(): Promise<boolean>;
  save(): Promise<void>;
  /** Starts a save that lasts until `finishSaving`. */
  startSaving(): Promise<void>;
  finishSaving(): Promise<void>;
  /** Asks for a save without the Save button, whether or not one is on offer. */
  askForSave(): Promise<void>;
  /** How often the calendar's note was written since the editor opened. */
  timesSaved(): number;
  /** Moves the year preview on by one year. */
  showNextYear(): Promise<void>;
  /** Adds a calendar that is in the vault to the set. */
  addMember(name: string, workingDays: WorkingDays): Promise<void>;
  /** What the editor asks the user to do before there is anything to preview. */
  guidance(): string[];
  /** Why a preview draws no days, such as "Can’t preview — pattern must be a literal RRULE string". */
  problems(): string[];
  /** What the editor says each colour of a preview means, in the order it explains them. */
  explainedColours(): ColourKey[];
  /** The names of the calendars the editor looked up in the vault, once for each time it did. */
  calendarsLookedUp(): string[];
  /** The "YYYY-MM-DD" dates of the days a preview marks as in conflict. */
  conflicts(): string[];
  /** The year the year preview says it shows. */
  yearShown(): number;
}

const listInEditor = (list: List): ListInEditor => ({ look: () => editor.readLook(list) });

const daysInEditor = (list: DatedList): DaysInEditor => ({
  ...listInEditor(list),
  add: ({ date, name }) => editor.addDay(list, date, name),
  remove: (date) => editor.removeDay(list, date),
  makeMarker: (date) => editor.makeMarker(list, date),
  stopBeingMarker: (date) => editor.stopBeingMarker(list, date),
  canHaveMarkers: () => editor.readMarkerChoices(list) > 0,
  shown: () => editor.readEntries(list),
  outOfLine: () => editor.readOutOfLine(list),
  saved: () => editor.readNote(list),
});

const openEditor: CalendarEditor = {
  rename: editor.rename,
  toFix: editor.readMistakes,
  nonWorkingDays: daysInEditor('nonWorkingDays'),
  events: daysInEditor('events'),
  workingHours: listInEditor('workingHours'),
  workingPattern: {
    dropDay: editor.askToDropDay,
    weekdays: editor.readWorkingWeekdays,
    repeatEvery: editor.repeatEvery,
    repeatMonthlyOn: editor.repeatMonthlyOn,
    saved: editor.readSavedPattern,
  },
  canBeSaved: editor.readCanBeSaved,
  hasUnsavedEdits: editor.readHasUnsavedEdits,
  save: editor.save,
  startSaving: editor.startSaving,
  finishSaving: editor.finishSaving,
  askForSave: editor.askForSave,
  timesSaved: editor.readTimesSaved,
  views: editor.readViews,
  preview: editor.openPreview,
  tryToPreview: editor.openPreviewWithProblem,
  returnToForm: editor.openForm,
  showNextYear: editor.showNextYear,
  addMember: editor.addMember,
  guidance: editor.readGuidance,
  problems: editor.readProblems,
  explainedColours: editor.readColourKeys,
  calendarsLookedUp: editor.readLookups,
  conflicts: editor.readConflicts,
  yearShown: editor.readYear,
};

/** Opens a calendar that works from nine to five, Monday to Friday unless the spec says otherwise. */
export async function editCalendar({
  workingDays = 'Monday to Friday',
  nonWorkingDays = [],
  events = [],
}: Partial<Record<DatedList, DatedEntry[]>> & { workingDays?: WorkingDays } = {}): Promise<CalendarEditor> {
  await editor.openCalendar(workingDays, { nonWorkingDays, events });
  return openEditor;
}

/** Opens a calendar, or a set of calendars, whose note has one mistake. */
export async function editCalendarWith(mistake: Mistake): Promise<CalendarEditor> {
  await editor.openCalendarWith(mistake);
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
