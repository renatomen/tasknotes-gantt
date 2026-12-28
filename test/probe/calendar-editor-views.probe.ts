import { describe, expect, test } from 'vitest';
import { editCalendar, editCalendarSet, editCalendarWith } from './calendarEditorDsl';

describe('Views of the calendar editor', () => {
  test('a calendar should open in its form, with each preview on offer', async () => {
    const editor = await editCalendar();

    expect(editor.views()).toEqual(['Edit (open)', 'Week', 'Gantt strip', 'Year']);
  });

  test.each([
    ['week', ['Edit', 'Week (open)', 'Gantt strip', 'Year']],
    ['Gantt strip', ['Edit', 'Week', 'Gantt strip (open)', 'Year']],
    ['year', ['Edit', 'Week', 'Gantt strip', 'Year (open)']],
  ] as const)('the %s preview should be the only view open once chosen', async (preview, views) => {
    const editor = await editCalendar();

    await editor.preview(preview);

    expect(editor.views()).toEqual(views);
  });

  test('a preview should be the only view open, also when a set has no calendars to draw', async () => {
    const editor = await editCalendarSet({ members: {} });

    await editor.preview('week');

    expect(editor.views()).toEqual(['Edit', 'Week (open)', 'Gantt strip', 'Year']);
  });

  test('a preview should be the only view open, also when it can only say what is wrong', async () => {
    const editor = await editCalendarWith('a pattern that does not say how often it repeats');

    await editor.tryToPreview('week');

    expect(editor.views()).toEqual(['Edit', 'Week (open)', 'Gantt strip', 'Year']);
  });

  test('the form should be the only view open once the user returns to it', async () => {
    const editor = await editCalendar();

    await editor.preview('week');
    await editor.returnToForm();

    expect(editor.views()).toEqual(['Edit (open)', 'Week', 'Gantt strip', 'Year']);
  });
});
