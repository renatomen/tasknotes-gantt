import { describe, expect, test } from 'vitest';
import { editCalendar } from './calendarEditorDsl';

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

  test('the form should be the only view open once the user returns to it', async () => {
    const editor = await editCalendar();

    await editor.preview('week');
    await editor.returnToForm();

    expect(editor.views()).toEqual(['Edit (open)', 'Week', 'Gantt strip', 'Year']);
  });
});
