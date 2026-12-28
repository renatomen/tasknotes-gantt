import { describe, expect, test } from 'vitest';
import { openChart } from './chartMarkersDsl';

describe('Marker lines on the chart', () => {
  test('a marked calendar event should stand on its day in the colour of its calendar', async () => {
    const chart = await openChart({
      marked: [
        { event: 'Easter', on: '2026-04-05', calendar: 'Holidays', colour: 'crimson' },
        { event: 'Release', on: '2026-04-14', calendar: 'Work', colour: 'teal' },
      ],
    });

    expect(await chart.lines()).toEqual([
      { says: 'Easter', at: '2026-04-05', colour: 'crimson' },
      { says: 'Release', at: '2026-04-14', colour: 'teal' },
    ]);
  });

  test('events marked on the same day should be named one below the other', async () => {
    const chart = await openChart({
      marked: [
        { event: 'Audit', on: '2026-04-14' },
        { event: 'Board meeting', on: '2026-04-14' },
        { event: 'Release', on: '2026-04-14' },
      ],
    });

    expect(chart.namesFromTopToBottom()).toEqual(['Audit', 'Board meeting', 'Release']);
  });

  test('a count of crowded events should tell which events it stands for', async () => {
    const chart = await openChart({
      marked: [
        { event: 'Audit', on: '2026-04-14', calendar: 'Work' },
        { event: 'Easter', on: '2026-04-15', calendar: 'Holidays' },
      ],
    });

    expect(await chart.hintOn('2 markers')).toEqual(['Audit — Work', 'Easter — Holidays']);
  });

  test('the today line should stand at the start of the current day', async () => {
    const chart = await openChart({ now: '2026-04-16 15:40' });

    expect(await chart.placeOf('Today')).toBe('2026-04-16');
  });

  test('the today line should stand at the start of the current hour on a chart of hours', async () => {
    const chart = await openChart({ now: '2026-04-16 15:40', columns: 'hours' });

    expect(await chart.placeOf('Today')).toBe('2026-04-16 15:00');
  });

  test('today should stay readable when an event is marked on the same day', async () => {
    const chart = await openChart({ now: '2026-04-16 15:40', marked: [{ event: 'Audit', on: '2026-04-16' }] });

    expect(await chart.nameSeenWhereItSays('Audit')).toBe('Today');
  });

  test('a marker should stay on its day when the user scrolls through time', async () => {
    const chart = await openChart({ marked: [{ event: 'Release', on: '2026-05-14' }] });

    await chart.scrollThroughTime();

    expect(await chart.placeOf('Release')).toBe('2026-05-14');
  });

  test('a marker should stay on its day when the theme changes', async () => {
    const chart = await openChart({ marked: [{ event: 'Release', on: '2026-04-14' }] });

    await chart.changeTheme();

    expect(await chart.placeOf('Release')).toBe('2026-04-14');
  });

  test('a task should stay in reach under a marker line', async () => {
    const chart = await openChart({
      tasks: [{ task: 'Paint walls', from: '2026-04-10', to: '2026-04-20' }],
      marked: [{ event: 'Release', on: '2026-04-14' }],
    });

    expect(await chart.taskInReachUnder('Release')).toBe('Paint walls');
  });
});
