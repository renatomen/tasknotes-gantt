import { describe, expect, test } from 'vitest';
import { editCalendar } from './calendarEditorDsl';

describe('The working pattern in the calendar editor', () => {
  test('a working day that is dropped should become a day off', async () => {
    const editor = await editCalendar({ workingDays: 'Monday to Friday' });

    await editor.workingPattern.dropDay('Friday');
    await editor.save();

    expect(editor.workingPattern.saved()).toBe('Monday to Thursday');
  });

  test('the only working day should stay a working day', async () => {
    const editor = await editCalendar({ workingDays: 'every Friday' });

    await editor.workingPattern.dropDay('Friday');

    expect(editor.workingPattern.weekdays()).toEqual(['Friday']);
  });

  test('an attempt to drop the only working day should leave no unsaved edits', async () => {
    const editor = await editCalendar({ workingDays: 'every Friday' });

    await editor.workingPattern.dropDay('Friday');

    expect(await editor.hasUnsavedEdits()).toBe(false);
  });

  test('a pattern should repeat after a whole number of weeks', async () => {
    const editor = await editCalendar({ workingDays: 'every third Monday' });

    await editor.workingPattern.repeatEvery(1.6);
    await editor.save();

    expect(editor.workingPattern.saved()).toBe('every second Monday');
  });

  test('a monthly pattern should fall on the 31st at the latest', async () => {
    const editor = await editCalendar();

    await editor.workingPattern.repeatMonthlyOn(45);
    await editor.save();

    expect(editor.workingPattern.saved()).toBe('the 31st of every month');
  });
});
