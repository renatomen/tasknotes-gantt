import { describe, expect, test } from 'vitest';
import { editCalendar, editCalendarWith } from './calendarEditorDsl';

const RELEASE = { date: '2026-04-14', name: 'Release' };

describe('Saving in the calendar editor', () => {
  test('a calendar without changes should have nothing to save', async () => {
    const editor = await editCalendar();

    expect(await editor.canBeSaved()).toBe(false);
  });

  test('a changed calendar should be ready to be saved', async () => {
    const editor = await editCalendar();

    await editor.events.add(RELEASE);

    expect(await editor.canBeSaved()).toBe(true);
  });

  test('a changed calendar with a mistake should not be ready to be saved', async () => {
    const editor = await editCalendarWith('an unknown colour');

    await editor.events.add(RELEASE);

    expect(await editor.canBeSaved()).toBe(false);
  });

  test('a changed calendar without a name should not be ready to be saved', async () => {
    const editor = await editCalendar();

    await editor.rename('');

    expect(await editor.canBeSaved()).toBe(false);
  });

  test('a calendar should not be ready to be saved again while it is being saved', async () => {
    const editor = await editCalendar();

    await editor.events.add(RELEASE);
    await editor.startSaving();

    expect(await editor.canBeSaved()).toBe(false);
  });

  test('a saved calendar should have nothing to save', async () => {
    const editor = await editCalendar();

    await editor.events.add(RELEASE);
    await editor.save();

    expect(await editor.canBeSaved()).toBe(false);
  });

  test('a saved calendar should be ready to be saved again once it is changed again', async () => {
    const editor = await editCalendar();

    await editor.events.add(RELEASE);
    await editor.save();
    await editor.events.add({ date: '2026-05-06', name: 'Offsite' });

    expect(await editor.canBeSaved()).toBe(true);
  });

  test('a change should be saved when the user saves on closing the editor', async () => {
    const editor = await editCalendar();

    await editor.events.add(RELEASE);
    await editor.saveOnClosing();

    expect(editor.events.saved()).toEqual([RELEASE]);
  });

  test('a change should be saved once, also when the user closes the editor during the save', async () => {
    const editor = await editCalendar();

    await editor.events.add(RELEASE);
    await editor.startSaving();
    await editor.saveOnClosing();
    await editor.finishSaving();

    expect(editor.timesSaved()).toBe(1);
  });

  test('a calendar with a mistake should not be saved on closing the editor', async () => {
    const editor = await editCalendarWith('an unknown colour');

    await editor.events.add(RELEASE);
    await editor.saveOnClosing();

    expect(editor.timesSaved()).toBe(0);
  });
});
