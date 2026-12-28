import { describe, expect, test } from 'vitest';
import { openReadOnlyGantt } from './ganttNoticesDsl';

describe('Notices above the chart', () => {
  test('a Gantt should show everything there is to tell about it, one notice below the other', async () => {
    const gantt = await openReadOnlyGantt({
      keepsUndatedParent: true,
      aboutCalendars: 'Displaying 2 calendars',
      aboutDateMapping: 'Using "due" for the end date.',
    });

    expect(gantt.notices()).toEqual([
      { says: 'Read-only — install TaskNotes to edit', icon: 'lock' },
      { says: 'Displaying 2 calendars — click to manage', icon: 'calendar-days' },
      { says: 'Using "due" for the end date.', icon: 'alert-triangle' },
      { says: '1 undated parent kept to show their dated subtasks.', icon: 'info' },
    ]);
  });

  test('the notice about the calendars should lead to the calendar picker', async () => {
    const gantt = await openReadOnlyGantt({ aboutCalendars: 'Displaying 2 calendars' });

    await gantt.follow('Displaying 2 calendars');

    expect(gantt.opened()).toBe('the calendar picker');
  });
});
