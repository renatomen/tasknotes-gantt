import { describe, expect, test } from 'vitest';
import {
  editCalendar,
  editCalendarSet,
  editCalendarWith,
  everyDay,
  fridaysAndSundays,
  wholeYear,
} from './calendarEditorDsl';

describe('Previews in the calendar editor', () => {
  test.each([
    ['week', { from: '2026-01-05', to: '2026-01-11' }],
    ['Gantt strip', { from: '2026-01-05', to: '2026-04-12' }],
  ] as const)(
    'the %s preview of a set should mark every day its calendars disagree on, and no other',
    async (preview, period) => {
      const editor = await editCalendarSet({
        members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
      });

      await editor.preview(preview);

      expect(editor.conflicts()).toEqual(fridaysAndSundays(period));
    },
  );

  test('the year preview of a set should mark every day its calendars disagree on, and no other', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    await editor.preview('year');

    expect(editor.conflicts()).toEqual(fridaysAndSundays(wholeYear(editor.yearShown())));
  });

  test('the year preview of a set should mark the conflicts of the next year when it shows that year', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    await editor.preview('year');
    await editor.showNextYear();

    expect(editor.conflicts()).toEqual(fridaysAndSundays(wholeYear(editor.yearShown())));
  });

  test('the year preview of a single calendar should draw the days of the next year when it shows that year', async () => {
    const editor = await editCalendar();

    await editor.preview('year');
    await editor.showNextYear();

    expect(editor.daysDrawn()).toEqual(everyDay(wholeYear(editor.yearShown())));
  });

  test('the year preview should still show the year the user chose after a visit to the form', async () => {
    const editor = await editCalendar();
    await editor.preview('year');
    await editor.showNextYear();
    const chosenYear = editor.yearShown();

    await editor.returnToForm();
    await editor.preview('year');

    expect({ year: editor.yearShown(), days: editor.daysDrawn() }).toEqual({
      year: chosenYear,
      days: everyDay(wholeYear(chosenYear)),
    });
  });

  test.each(['week', 'Gantt strip', 'year'] as const)(
    'the %s preview of a set without calendars should ask for some',
    async (preview) => {
      const editor = await editCalendarSet({ members: {} });

      await editor.preview(preview);

      expect(editor.guidance()).toEqual([
        'Add member calendars to preview the set’s combined working time.',
      ]);
    },
  );

  test('a set whose only link leads to no calendar should ask for some', async () => {
    const editor = await editCalendarSet({ members: {}, brokenLinks: ['Lisbon'] });

    await editor.preview('week');

    expect(editor.guidance()).toEqual([
      'Add member calendars to preview the set’s combined working time.',
    ]);
  });

  test('a set without calendars should stop asking once it has its first one', async () => {
    const editor = await editCalendarSet({ members: {} });

    await editor.members.add('Auckland', 'Monday to Friday');
    await editor.preview('week');

    expect(editor.guidance()).toEqual([]);
  });

  test.each(['week', 'Gantt strip', 'year'] as const)(
    'the %s preview of a single calendar should ask for no calendars',
    async (preview) => {
      const editor = await editCalendar();

      await editor.preview(preview);

      expect(editor.guidance()).toEqual([]);
    },
  );

  test.each([
    ['week', 'Can’t preview the week — pattern is not a valid RRULE: missing FREQ'],
    ['Gantt strip', 'Can’t preview — pattern is not a valid RRULE: missing FREQ'],
    ['year', 'Can’t preview this year — pattern is not a valid RRULE: missing FREQ'],
  ] as const)(
    'the %s preview of a calendar with a pattern nobody can follow should say why it draws no days',
    async (preview, problem) => {
      const editor = await editCalendarWith('a pattern that does not say how often it repeats');

      await editor.tryToPreview(preview);

      expect(editor.problems()).toEqual([problem]);
    },
  );

  test.each(['week', 'Gantt strip'] as const)(
    'the %s preview of a set should explain its colours, conflicts included',
    async (preview) => {
      const editor = await editCalendarSet({
        members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
      });

      await editor.preview(preview);

      expect(editor.explainedColours()).toEqual([
        { meaning: 'Working', colour: 'grey' },
        { meaning: 'Non-working', colour: 'red' },
        { meaning: 'Conflict', colour: 'striped red' },
      ]);
    },
  );

  test('the year preview of a set should explain each of its colours once', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    await editor.preview('year');

    expect(editor.explainedColours()).toEqual([
      { meaning: 'Working', colour: 'grey' },
      { meaning: 'Non-working', colour: 'red' },
      { meaning: 'Event', colour: 'blue' },
      { meaning: 'Marker', colour: 'yellow' },
      { meaning: 'Conflict', colour: 'striped red' },
    ]);
  });

  test('the editor should look up each calendar of a set once, also when it shows another year', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    await editor.preview('year');
    await editor.showNextYear();

    expect(editor.calendarsLookedUp()).toEqual(['Auckland', 'Cairo']);
  });

  test.each(['week', 'Gantt strip'] as const)(
    'the %s preview of a single calendar should explain no colours, because nothing can conflict',
    async (preview) => {
      const editor = await editCalendar();

      await editor.preview(preview);

      expect(editor.explainedColours()).toEqual([]);
    },
  );
});
