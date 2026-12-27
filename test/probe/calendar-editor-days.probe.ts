import { describe, expect, test } from 'vitest';
import { editCalendar } from './calendarEditorDsl';

const LISTS = [
  ['non-working days', 'nonWorkingDays'],
  ['events', 'events'],
] as const;

describe('Non-working days and events in the calendar editor', () => {
  test.each(LISTS)('a day added to the %s should be saved after the others', async (_, list) => {
    const editor = await editCalendar({ [list]: [{ date: '2026-12-25', name: 'Christmas' }] });

    await editor[list].add({ date: '2026-04-03', name: 'Good Friday' });
    await editor.save();

    expect(editor[list].saved()).toEqual([
      { date: '2026-12-25', name: 'Christmas' },
      { date: '2026-04-03', name: 'Good Friday' },
    ]);
  });

  test.each(LISTS)(
    'a day removed from the %s should leave the others as they are',
    async (_, list) => {
      const editor = await editCalendar({
        [list]: [
          { from: '2026-07-06', to: '2026-07-10', name: 'Office move' },
          { date: '2026-04-03', name: 'Good Friday' },
          { date: '2026-12-25', name: 'Christmas' },
        ],
      });

      await editor[list].remove('2026-04-03');
      await editor.save();

      expect(editor[list].saved()).toEqual([
        { from: '2026-07-06', to: '2026-07-10', name: 'Office move' },
        { date: '2026-12-25', name: 'Christmas' },
      ]);
    }
  );

  test('an event made a marker should be saved as a marker', async () => {
    const editor = await editCalendar({
      events: [
        { date: '2026-04-14', name: 'Release' },
        { date: '2026-05-06', name: 'Offsite' },
      ],
    });

    await editor.events.makeMarker('2026-05-06');
    await editor.save();

    expect(editor.events.saved()).toEqual([
      { date: '2026-04-14', name: 'Release' },
      { date: '2026-05-06', name: 'Offsite', marker: true },
    ]);
  });

  test('an event that stops being a marker should be saved as an ordinary event', async () => {
    const editor = await editCalendar({
      events: [
        { date: '2026-04-14', name: 'Release', marker: true },
        { date: '2026-05-06', name: 'Offsite', marker: true },
      ],
    });

    await editor.events.stopBeingMarker('2026-05-06');
    await editor.save();

    expect(editor.events.saved()).toEqual([
      { date: '2026-04-14', name: 'Release', marker: true },
      { date: '2026-05-06', name: 'Offsite' },
    ]);
  });

  test('a non-working day should not be able to become a marker', async () => {
    const editor = await editCalendar({
      nonWorkingDays: [{ date: '2026-12-25', name: 'Christmas' }],
    });

    expect(editor.nonWorkingDays.canHaveMarkers()).toBe(false);
  });

  test.each(LISTS)(
    'a period among the %s should send the user to the note itself',
    async (_, list) => {
      const editor = await editCalendar({
        [list]: [
          { date: '2026-04-03', name: 'Good Friday' },
          { from: '2026-07-06', to: '2026-07-10', name: 'Office move' },
        ],
      });

      expect(editor[list].shown()).toEqual([
        '2026-04-03 Good Friday',
        'Advanced entry — edit as markdown',
      ]);
    }
  );

  test.each(LISTS)('the %s should line up like the rows of a table', async (_, list) => {
    const editor = await editCalendar({
      [list]: [
        { date: '2026-04-03', name: 'Good Friday' },
        { date: '2026-12-25', name: 'Christmas' },
      ],
    });

    expect(editor[list].outOfLine()).toEqual([]);
  });

  test.each(LISTS)('the %s should look like the other lists of the form', async (_, list) => {
    const editor = await editCalendar({ [list]: [{ date: '2026-12-25', name: 'Christmas' }] });

    expect(editor[list].look()).toEqual(editor.workingHours.look());
  });
});
