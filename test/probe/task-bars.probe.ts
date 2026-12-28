import { describe, expect, test } from 'vitest';
import { openChart } from './taskBarsDsl';

describe('What the bar of a row shows', () => {
  test('a task should show which of its days are blocked', async () => {
    const chart = await openChart({
      tasks: [
        { task: 'Paint walls', from: '2026-04-09', to: '2026-04-14', blocked: ['2026-04-11', '2026-04-12'] },
      ],
    });

    expect(chart.barOf('Paint walls')).toEqual([
      { shows: 'work', from: '2026-04-09', to: '2026-04-10' },
      { shows: 'blocked', from: '2026-04-11', to: '2026-04-12' },
      { shows: 'work', from: '2026-04-13', to: '2026-04-14' },
    ]);
  });

  test('a recurring task should show its occurrences rather than its blocked days', async () => {
    const chart = await openChart({
      tasks: [
        {
          task: 'Water plants',
          from: '2026-04-09',
          to: '2026-04-14',
          blocked: ['2026-04-11', '2026-04-12'],
          occurrences: { '2026-04-09': 'completed', '2026-04-14': 'skipped' },
        },
      ],
    });

    expect(chart.barOf('Water plants')).toEqual([
      { shows: 'completed', from: '2026-04-09', to: '2026-04-09' },
      { shows: 'skipped', from: '2026-04-14', to: '2026-04-14' },
    ]);
  });

  test('a series of calendar events should only tell when it starts and ends on a chart of months', async () => {
    const chart = await openChart({
      columns: 'months',
      series: [{ event: 'Board meeting', on: ['2026-02-10', '2026-03-10', '2026-05-12'] }],
    });

    expect(chart.barOf('Board meeting')).toEqual([{ shows: 'series', from: 'Feb', to: 'May' }]);
  });
});
