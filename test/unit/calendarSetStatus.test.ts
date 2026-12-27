import { describe, expect, it } from '@jest/globals';
import { calendarSet } from '../helpers/calendarSetDsl';

describe('What the calendar editor says about a calendar set', () => {
  it('should say how many calendars the set combines when they agree', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addWorkWeek('Factory');

    expect(set.statusLine({ year: 2026 })).toEqual({ text: 'Displaying 2 calendars', warns: false });
  });

  it('should say nothing about a set with one calendar', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');

    expect(set.statusLine({ year: 2026 })).toEqual({ text: null, warns: false });
  });

  it('should warn how many days of the shown year the calendars disagree on', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addHolidays('2026-07-10', '2026-07-13');

    expect(set.statusLine({ year: 2026 })).toEqual({ text: '2 days in conflict in 2026', warns: true });
  });

  it('should count no days of the years around the shown one', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addHolidays('2025-12-30', '2026-07-10', '2027-01-01');

    expect(set.statusLine({ year: 2026 })).toEqual({ text: '1 day in conflict in 2026', warns: true });
  });

  it('should warn when the calendars disagree only in another year', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addHolidays('2020-01-06');

    expect(set.statusLine({ year: 2026 })).toEqual({ text: 'conflicts exist in other years', warns: true });
  });

  it('should warn when only the week preview shows the calendars disagree', () => {
    // Office starts on a Wednesday, so it disagrees with Factory on the two days before.
    // The event keeps the strip preview in 2030, away from that week.
    const set = calendarSet();
    set.addWorkWeek('Office', { from: '2028-01-05' });
    set.addWorkWeek('Factory');
    set.addEvents('2030-06-03');

    expect(set.statusLine({ year: 2030 })).toEqual({ text: 'conflicts exist in other years', warns: true });
  });

  it('should warn about conflicts in the shown year of a set with a hundred thousand events', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addHolidays('2026-07-10', '2026-07-13');
    set.addDailyEvents(100_000);

    expect(set.statusLine({ year: 2026 })).toEqual({ text: '2 days in conflict in 2026', warns: true });
  });

  it('should warn about a member link that leads to no note', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addLinkToMissingNote();

    expect(set.statusLine({ year: 2026 })).toEqual({ text: '1 selected link unresolved', warns: true });
  });

  it('should warn about a member note that is no calendar', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addNoteThatIsNoCalendar();

    expect(set.statusLine({ year: 2026 })).toEqual({ text: '1 invalid calendar note', warns: true });
  });

  it('should leave out how many calendars it combines while it warns', () => {
    const set = calendarSet();
    set.addWorkWeek('Office');
    set.addWorkWeek('Factory');
    set.addLinkToMissingNote();

    expect(set.statusLine({ year: 2026 })).toEqual({ text: '1 selected link unresolved', warns: true });
  });
});
