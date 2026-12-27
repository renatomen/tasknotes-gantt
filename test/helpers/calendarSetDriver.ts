import { classifyMember, type ResolvedMemberNote } from '../../src/editor/unionPreview';
import { previewCalendarSet } from '../../src/editor/calendarSetPreview';

/** The notes a set's member links lead to, by link. */
export type NotesByLink = Map<string, Record<string, unknown>>;

export function workWeekCalendar(): Record<string, unknown> {
  return { tngantt: 'calendar', pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' };
}

export function holidayCalendar(holidays: readonly string[]): Record<string, unknown> {
  return { tngantt: 'calendar', non_working: [...holidays] };
}

/** A calendar that only lists events, one on each of `days` days from 2000 on. */
export function eventCalendar(days: number): Record<string, unknown> {
  const firstDay = Date.UTC(2000, 0, 1);
  const events = Array.from({ length: days }, (_, day) => ({
    date: new Date(firstDay + day * 86_400_000).toISOString().slice(0, 10),
    name: 'Event',
  }));
  return { tngantt: 'calendar', events };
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
