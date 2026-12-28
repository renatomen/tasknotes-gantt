import { describe, expect, test } from 'vitest';
import { editCalendarSet } from './calendarEditorDsl';

describe('The members of a set in the calendar editor', () => {
  test('a calendar added to a set should be saved after the others', async () => {
    const editor = await editCalendarSet({ members: { Auckland: 'Monday to Friday' } });

    await editor.members.add('Cairo', 'Sunday to Thursday');
    await editor.save();

    expect(editor.members.saved()).toEqual(['Auckland', 'Cairo']);
  });

  test('a calendar removed from a set should leave the others in it', async () => {
    const editor = await editCalendarSet({
      members: {
        Auckland: 'Monday to Friday',
        Cairo: 'Sunday to Thursday',
        Lisbon: 'Monday to Friday',
      },
    });

    await editor.members.remove('Cairo');
    await editor.save();

    expect(editor.members.saved()).toEqual(['Auckland', 'Lisbon']);
  });
});
