import { classifyMember, type ResolvedMemberNote } from '../../src/editor/unionPreview';
import { previewCalendarSet } from '../../src/editor/calendarSetPreview';

/** The notes a set's member links lead to, by link. */
export type NotesByLink = Map<string, Record<string, unknown>>;

export function workWeekCalendar(startDate?: string): Record<string, unknown> {
  const calendar = { tngantt: 'calendar', pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' };
  return startDate === undefined ? calendar : { ...calendar, pattern_start: startDate };
}

export function holidayCalendar(holidays: readonly string[]): Record<string, unknown> {
  return { tngantt: 'calendar', non_working: [...holidays] };
}

export function eventCalendar(dates: readonly string[]): Record<string, unknown> {
  return { tngantt: 'calendar', events: dates.map((date) => ({ date, name: 'Event' })) };
}

/** `count` dates in a row, from 2000 on. */
export function daysInARow(count: number): string[] {
  const firstDay = Date.UTC(2000, 0, 1);
  return Array.from({ length: count }, (_, day) =>
    new Date(firstDay + day * 86_400_000).toISOString().slice(0, 10),
  );
}

export function noteThatIsNoCalendar(): Record<string, unknown> {
  return { title: 'Meeting notes' };
}

/** What the calendar editor says about a set whose members are `links`. */
export function readStatusLine(
  links: readonly string[],
  notes: NotesByLink,
  year: number,
): { text: string | null; warns: boolean } {
  const findNote = (link: string): ResolvedMemberNote | null => {
    const frontmatter = notes.get(link);
    return frontmatter === undefined ? null : { name: link, frontmatter };
  };
  const members = links.map((link) => classifyMember(link, findNote));
  const { status } = previewCalendarSet(members, year);
  return { text: status.notice, warns: status.needsAttention };
}
