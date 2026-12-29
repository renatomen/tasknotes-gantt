import { describe, expect, test } from 'vitest';
import {
  editCalendar,
  startSummerTimeInAuckland,
  stopTimeBeforeSummerTimeInAuckland,
} from './calendarEditorDsl';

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

  test('the working hours should line up like the rows of a table', async () => {
    const editor = await editCalendar({ workingHours: ['09:00-12:00', '13:00-17:00'] });

    expect(editor.workingHours.outOfLine()).toEqual([]);
  });

  test('a pattern of every second week should be saved with the week it starts in', async () => {
    const editor = await editCalendar({ workingDays: 'every second Monday' });

    await editor.workingPattern.startOn('2026-03-02');
    await editor.save();

    expect(editor.workingPattern.saved()).toBe('every second Monday from 2026-03-02');
  });

  test('a timezone given to a calendar should be saved', async () => {
    const editor = await editCalendar();

    await editor.timezone.change('Asia/Tokyo');
    await editor.save();

    expect(editor.timezone.saved()).toBe('Asia/Tokyo');
  });

  test('a timezone given to a calendar should show its offset', async () => {
    const editor = await editCalendar();

    await editor.timezone.change('Asia/Tokyo');

    expect(editor.timezone.offset()).toBe('UTC+09:00');
  });

  test('the timezone of a calendar should get suggestions of timezones', async () => {
    const editor = await editCalendar({ timezone: 'Asia/Tokyo' });

    expect(editor.suggestions()).toEqual(['timezones for Asia/Tokyo']);
  });

  test('a preview of a calendar should end the suggestions for its timezone', async () => {
    const editor = await editCalendar({ timezone: 'Asia/Tokyo' });

    await editor.preview('week');

    expect(editor.suggestions()).toEqual([]);
  });

  test('a calendar without a timezone should show no offset', async () => {
    const editor = await editCalendar({ timezone: '' });

    expect(editor.timezone.offset()).toBeUndefined();
  });

  test('the offset of a timezone should be the one before summer time until that starts', async () => {
    stopTimeBeforeSummerTimeInAuckland();

    const editor = await editCalendar({ timezone: 'Pacific/Auckland' });

    expect(editor.timezone.offset()).toBe('UTC+12:00');
  });

  test('the offset of a timezone should change when summer time starts', async () => {
    stopTimeBeforeSummerTimeInAuckland();
    const editor = await editCalendar({ timezone: 'Pacific/Auckland' });

    await startSummerTimeInAuckland();

    expect(editor.timezone.offset()).toBe('UTC+13:00');
  });

  test('the offset of a timezone should follow summer time that started during a preview', async () => {
    stopTimeBeforeSummerTimeInAuckland();
    const editor = await editCalendar({ timezone: 'Pacific/Auckland' });

    await editor.preview('week');
    await startSummerTimeInAuckland();
    await editor.returnToForm();

    expect(editor.timezone.offset()).toBe('UTC+13:00');
  });

  test('a preview of a calendar should not follow the time for its timezone', async () => {
    stopTimeBeforeSummerTimeInAuckland();
    const editor = await editCalendar({ timezone: 'Pacific/Auckland' });

    await editor.preview('week');

    expect(editor.timezone.followsTime()).toBe(false);
  });

  test('a calendar with availability blocks should mention them to the user', async () => {
    const editor = await editCalendar({
      availability: [{ workingDays: 'every Friday', hours: '10:00-14:00' }],
    });

    expect(editor.mentionsAvailability()).toBe(true);
  });

  test('a calendar without availability blocks should mention none', async () => {
    const editor = await editCalendar();

    expect(editor.mentionsAvailability()).toBe(false);
  });

  test('a calendar with an empty list of availability blocks should mention none', async () => {
    const editor = await editCalendar({ availability: [] });

    expect(editor.mentionsAvailability()).toBe(false);
  });

  test('an empty list of availability blocks should stay in the note after a save', async () => {
    const editor = await editCalendar({ availability: [] });

    await editor.timezone.change('Asia/Tokyo');
    await editor.save();

    expect({
      timezone: editor.timezone.saved(),
      availability: editor.savedAvailability(),
    }).toEqual({ timezone: 'Asia/Tokyo', availability: [] });
  });
});
