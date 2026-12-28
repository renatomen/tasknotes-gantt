import { describe, expect, test } from 'vitest';
import { editCalendar, editCalendarSet } from './calendarEditorDsl';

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

  test('each member of a set should get suggestions of calendars', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    expect(editor.suggestions()).toEqual(['calendars for Auckland', 'calendars for Cairo']);
  });

  test('a member removed from a set should take its suggestions with it', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    await editor.members.remove('Auckland');

    expect(editor.suggestions()).toEqual(['calendars for Cairo']);
  });

  test('a preview of a set should end the suggestions for its members', async () => {
    const editor = await editCalendarSet({ members: { Auckland: 'Monday to Friday' } });

    await editor.preview('week');

    expect(editor.suggestions()).toEqual([]);
  });

  test('the members of a set should line up like the rows of a table', async () => {
    const editor = await editCalendarSet({
      members: { Auckland: 'Monday to Friday', Cairo: 'Sunday to Thursday' },
    });

    expect(editor.members.outOfLine()).toEqual([]);
  });

  test('the members of a set should look like the working hours of a calendar', async () => {
    const set = await editCalendarSet({ members: { Auckland: 'Monday to Friday' } });
    const members = set.members.look();

    const calendar = await editCalendar();

    expect(calendar.workingHours.look()).toMatchObject(members);
  });
});
