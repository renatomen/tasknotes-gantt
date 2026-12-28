import { describe, expect, test } from 'vitest';
import { editCalendar } from './calendarEditorDsl';

describe('The working schedule in the calendar editor', () => {
  test('working hours added to a calendar should be saved after the others', async () => {
    const editor = await editCalendar({ workingHours: ['09:00-12:00'] });

    await editor.workingHours.add('13:00-17:00');
    await editor.save();

    expect(editor.workingHours.saved()).toEqual(['09:00-12:00', '13:00-17:00']);
  });

  test('working hours removed from a calendar should leave the others as they are', async () => {
    const editor = await editCalendar({
      workingHours: ['08:00-10:00', '11:00-13:00', '14:00-17:00'],
    });

    await editor.workingHours.remove('11:00-13:00');
    await editor.save();

    expect(editor.workingHours.saved()).toEqual(['08:00-10:00', '14:00-17:00']);
  });
});
