import * as editor from './calendarEditorDriver';
import type {
  CalendarContents,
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
  /** What breaks the table of entries, such as "Remove of 2026-04-03 is on another line". */
  outOfLine(): string[];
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
  /** The entries in the calendar's note, as of the last save. */
  saved(): DatedEntry[];
}

/** The hours the open calendar works on a working day, such as "09:00-17:00". */
export interface WorkingHoursInEditor extends ListInEditor {
  add(hours: string): Promise<void>;
  remove(hours: string): Promise<void>;
  /** The hours in the calendar's note, as of the last save. */
  saved(): string[];
}

/** The timezone of the open calendar, such as "Pacific/Auckland". */
export interface TimezoneInEditor {
  change(timezone: string): Promise<void>;
  /** How far the editor says the timezone is from UTC right now, such as "UTC+12:00". */
  offset(): string | undefined;
  /** Whether the editor follows the time to keep the offset right. For a spec that stops the time. */
  followsTime(): boolean;
  /** The timezone in the calendar's note, as of the last save. */
  saved(): unknown;
}

/** The calendars in the open set, by name. */
export interface MembersInEditor {
  /** Adds a calendar that is in the vault to the set. */
  add(name: string, workingDays: WorkingDays): Promise<void>;
  remove(name: string): Promise<void>;
  /** The calendars in the set's note, as of the last save. */
  saved(): string[];
  /** How the members are painted, to compare them with the entries of another list. */
  look(): ReturnType<typeof editor.readEntriesLook>;
  /** What breaks the table of members, such as "Remove of [[Cairo]] is on another line". */
  outOfLine(): string[];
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
  /** Makes a pattern count its weeks from a "YYYY-MM-DD" date. */
  startOn(date: string): Promise<void>;
  /**
   * The pattern in the calendar's note, as of the last save, such as "every second Monday", or
   * "every second Monday from 2026-03-02" once it counts from another week than it opened with.
   */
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
  readonly workingHours: WorkingHoursInEditor;
  readonly workingPattern: WorkingPatternInEditor;
  readonly timezone: TimezoneInEditor;
  /** Whether the editor tells the user of availability blocks, which only the note can change. */
  mentionsAvailability(): boolean;
  /** The availability blocks in the calendar's note, as of the last save. */
  savedAvailability(): unknown;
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
  readonly members: MembersInEditor;
  /** What the editor asks the user to do before there is anything to preview. */
  guidance(): string[];
  /** Why a preview draws no days, such as "Can’t preview — pattern must be a literal RRULE string". */
  problems(): string[];
  /** What the editor says each colour of a preview means, in the order it explains them. */
  explainedColours(): ColourKey[];
  /** What the editor suggests for which field, such as "calendars for Auckland". */
  suggestions(): string[];
  /** The names of the calendars the editor looked up in the vault, once for each time it did. */
  calendarsLookedUp(): string[];
  /** The "YYYY-MM-DD" dates of the days a preview marks as in conflict. */
  conflicts(): string[];
  /** The year the year preview says it shows. */
  yearShown(): number;
  /** The "YYYY-MM-DD" dates of the days the year preview draws. */
  daysDrawn(): string[];
}

const listInEditor = (list: Exclude<List, 'members'>): ListInEditor => ({
  look: () => editor.readLook(list),
  outOfLine: () => editor.readOutOfLine(list),
});

const daysInEditor = (list: DatedList): DaysInEditor => ({
  ...listInEditor(list),
  add: ({ date, name }) => editor.addDay(list, date, name),
  remove: (date) => editor.removeDay(list, date),
  makeMarker: (date) => editor.makeMarker(list, date),
  stopBeingMarker: (date) => editor.stopBeingMarker(list, date),
  canHaveMarkers: () => editor.readMarkerChoices(list) > 0,
  shown: () => editor.readEntries(list),
  saved: () => editor.readNote(list),
});

const openEditor: CalendarEditor = {
  rename: editor.rename,
  toFix: editor.readMistakes,
  nonWorkingDays: daysInEditor('nonWorkingDays'),
  events: daysInEditor('events'),
  workingHours: {
    ...listInEditor('workingHours'),
    add: (hours) => editor.addText('workingHours', hours),
    remove: (hours) => editor.removeText('workingHours', hours),
    saved: () => editor.readSavedTexts('workingHours'),
  },
  workingPattern: {
    dropDay: editor.askToDropDay,
    weekdays: editor.readWorkingWeekdays,
    repeatEvery: editor.repeatEvery,
    repeatMonthlyOn: editor.repeatMonthlyOn,
    startOn: editor.startPatternOn,
    saved: editor.readSavedPattern,
  },
  timezone: {
    change: editor.changeTimezone,
    offset: editor.readTimezoneOffset,
    followsTime: editor.readFollowsTime,
    saved: editor.readSavedTimezone,
  },
  mentionsAvailability: editor.readMentionsAvailability,
  savedAvailability: editor.readSavedAvailability,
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
  members: {
    add: editor.addMember,
    remove: editor.removeMember,
    saved: editor.readSavedMembers,
    look: () => editor.readEntriesLook('members'),
    outOfLine: () => editor.readOutOfLine('members'),
  },
  guidance: editor.readGuidance,
  problems: editor.readProblems,
  explainedColours: editor.readColourKeys,
  suggestions: editor.readSuggestions,
  calendarsLookedUp: editor.readLookups,
  conflicts: editor.readConflicts,
  yearShown: editor.readYear,
  daysDrawn: editor.readDaysOfYear,
};

/** Stops the time for this spec, just before the clocks of Auckland go forward from UTC+12:00. */
export const stopTimeBeforeSummerTimeInAuckland = editor.stopTimeBeforeSummerTime;

/** Lets the time pass until the clocks of Auckland have gone forward to UTC+13:00. */
export const startSummerTimeInAuckland = editor.startSummerTime;

/**
 * Opens a calendar that works from nine to five, Monday to Friday, in no timezone and without
 * availability blocks, unless the spec says otherwise.
 */
export async function editCalendar(contents: Partial<CalendarContents> = {}): Promise<CalendarEditor> {
  await editor.openCalendar({
    workingDays: 'Monday to Friday',
    workingHours: ['09:00-17:00'],
    timezone: '',
    nonWorkingDays: [],
    events: [],
    ...contents,
  });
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

/** The dates of all days in a period, earliest first. */
export function everyDay({ from, to }: Period): string[] {
  const dates: string[] = [];
  for (const day = new Date(from); day <= new Date(to); day.setUTCDate(day.getUTCDate() + 1)) {
    dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

/** The dates of all Fridays and Sundays in a period, earliest first. */
export const fridaysAndSundays = (period: Period): string[] =>
  everyDay(period).filter((date) => [5, 0].includes(new Date(date).getUTCDay()));
