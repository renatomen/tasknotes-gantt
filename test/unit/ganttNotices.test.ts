import { describe, it, expect } from '@jest/globals';
import { listGanttNotices, type GanttNoticeFacts } from '../../src/bases/ganttNotices';

/** A Gantt the user can edit, with nothing to tell about it. */
const ORDINARY: GanttNoticeFacts = {
  readOnly: false,
  taskNotesPresent: true,
  aboutCalendars: null,
  openCalendarPicker: () => {},
  aboutDateMapping: undefined,
};

const noticesOf = (facts: Partial<GanttNoticeFacts>) => listGanttNotices({ ...ORDINARY, ...facts });
const wordsOf = (facts: Partial<GanttNoticeFacts>) => noticesOf(facts).map(({ text }) => text);

describe('listGanttNotices', () => {
  it('should have no notice for a Gantt with nothing to tell', () => {
    expect(noticesOf({})).toEqual([]);
  });

  it('should tell the user to install TaskNotes when that is what editing takes', () => {
    expect(noticesOf({ readOnly: true, taskNotesPresent: false })).toEqual([
      { id: 'read-only', icon: 'lock', text: 'Read-only — install TaskNotes to edit' },
    ]);
  });

  it('should not ask for TaskNotes when it is there but cannot write', () => {
    expect(wordsOf({ readOnly: true, taskNotesPresent: true })).toEqual([
      'Read-only — TaskNotes write access unavailable',
    ]);
  });

  it('should offer the calendar picker with what there is to tell about the calendars', () => {
    const openCalendarPicker = () => {};

    expect(noticesOf({ aboutCalendars: 'Displaying 2 calendars', openCalendarPicker })).toEqual([
      {
        id: 'calendars',
        icon: 'calendar-days',
        text: 'Displaying 2 calendars — click to manage',
        onPress: openCalendarPicker,
      },
    ]);
  });

  it('should keep quiet about the calendars when there is no picker to manage them', () => {
    expect(wordsOf({ aboutCalendars: 'Displaying 2 calendars', openCalendarPicker: undefined })).toEqual([]);
  });

  it('should warn about a date mapping that is not used', () => {
    expect(noticesOf({ aboutDateMapping: 'Using "due" for the end date.' })).toEqual([
      { id: 'date-mapping', icon: 'alert-triangle', text: 'Using "due" for the end date.' },
    ]);
  });
});
