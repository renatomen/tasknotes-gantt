import { describe, expect, test } from 'vitest';
import { editCalendar, editCalendarWith } from './calendarEditorDsl';

describe('Mistakes in the calendar editor', () => {
  test('a calendar without mistakes should have nothing to fix', async () => {
    const editor = await editCalendar();

    expect(editor.toFix()).toEqual([]);
  });

  test.each([
    ['an unknown colour', 'Colour: Use a CSS3 colour name or a hex'],
    [
      'a pattern that does not say how often it repeats',
      'Working pattern: Pattern is not a valid RRULE: missing FREQ',
    ],
    [
      'a pattern of every second week without its first week',
      'Anchor date: INTERVAL/COUNT/UNTIL needs a pattern_start anchor date',
    ],
    [
      'working hours that end before they start',
      'Working hours: Expected HH:MM-HH:MM with start before end',
    ],
    ['an unknown timezone', 'Timezone: Unknown IANA zone: Mars/Olympus'],
    [
      'a member that is not a link',
      'Member calendars: Every member must be a [[wikilink]] to a calendar note',
    ],
  ] as const)('%s should be explained at its own field, and nowhere else', async (mistake, advice) => {
    const editor = await editCalendarWith(mistake);

    expect(editor.toFix()).toEqual([advice]);
  });

  test.each(['nonWorkingDays', 'events'] as const)(
    'a day without a date among the %s should be explained with the exceptions',
    async (list) => {
      const editor = await editCalendar();

      await editor[list].add({ date: '', name: 'Release' });

      expect(editor.toFix()).toEqual(['Exceptions: Every entry needs a date']);
    }
  );

  test('days without a date in both lists should be explained once for all exceptions', async () => {
    const editor = await editCalendar();

    await editor.nonWorkingDays.add({ date: '', name: 'Team day' });
    await editor.events.add({ date: '', name: 'Release' });

    expect(editor.toFix()).toEqual(['Exceptions: Every entry needs a date']);
  });

  test('a calendar without a name should be explained at its name', async () => {
    const editor = await editCalendar();

    await editor.rename('');

    expect(editor.toFix()).toEqual(['Name: Name cannot be empty']);
  });

  test('a mistake should not be explained any longer once it is fixed', async () => {
    const editor = await editCalendar();

    await editor.rename('');
    await editor.rename('Support team');

    expect(editor.toFix()).toEqual([]);
  });
});
