import * as editor from './calendarSetDriver';

/**
 * DSL for specs about a calendar set: several calendars shown as one. Specs add
 * member calendars and read the status line the calendar editor shows for the
 * set while a given year is on view.
 */
export interface CalendarSet {
  /** A calendar whose working days are Monday to Friday. */
  addWorkWeek(name: string): void;
  /** A calendar that only lists days off, as "YYYY-MM-DD". */
  addHolidays(...holidays: string[]): void;
  /** A calendar that only lists events, one on each of `days` days in a row. */
  addDailyEvents(days: number): void;
  addLinkToMissingNote(): void;
  addNoteThatIsNoCalendar(): void;
  statusLine(shown: { year: number }): StatusLine;
}

export interface StatusLine {
  /** Null when the set has nothing to say. */
  text: string | null;
  warns: boolean;
}

export function calendarSet(): CalendarSet {
  const links: string[] = [];
  const notes: editor.NotesByLink = new Map();
  const linkTo = (name: string): string => {
    const link = `${name} ${links.length + 1}`;
    links.push(link);
    return link;
  };
  return {
    addWorkWeek: (name) => {
      notes.set(linkTo(name), editor.workWeekCalendar());
    },
    addHolidays: (...holidays) => {
      notes.set(linkTo('Holidays'), editor.holidayCalendar(holidays));
    },
    addDailyEvents: (days) => {
      notes.set(linkTo('Events'), editor.eventCalendar(days));
    },
    addLinkToMissingNote: () => {
      linkTo('Missing note');
    },
    addNoteThatIsNoCalendar: () => {
      notes.set(linkTo('Meeting notes'), editor.noteThatIsNoCalendar());
    },
    statusLine: ({ year }) => editor.readStatusLine(links, notes, year),
  };
}
