import { describe, expect, it } from '@jest/globals';
import { describeBarBody } from '../../src/bases/barBody';
import type { ScaleSnapshot } from '../../src/render/segmentLayout';

const MS_PER_DAY = 86_400_000;

const DAY_COLUMNS: ScaleSnapshot = {
  diff: (a, b) => Math.round((a.getTime() - b.getTime()) / MS_PER_DAY),
  lengthUnit: 'day',
  minUnit: 'day',
  durationUnit: 'day',
};

/** A row planned for the four days from 6 to 9 April 2026, on a chart of days. */
const FOUR_DAYS = { start: new Date(2026, 3, 6), end: new Date(2026, 3, 10) };

const bodyOf = (custom: object, scale: ScaleSnapshot | null = DAY_COLUMNS) =>
  describeBarBody({ ...FOUR_DAYS, custom }, () => scale);

describe('describeBarBody', () => {
  it('should leave the bar of an ordinary task whole', () => {
    expect(bodyOf({})).toEqual({ kind: 'whole' });
  });

  it('should part the bar of a task with blocked days where work stops and goes on', () => {
    expect(bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] })).toEqual({
      kind: 'stretched',
      pieces: [
        { left: 0, width: 0.25, blocked: false },
        { left: 0.25, width: 0.5, blocked: true },
        { left: 0.75, width: 0.25, blocked: false },
      ],
    });
  });

  it('should leave a bar with blocked days whole on columns too coarse to place them', () => {
    const monthColumns = { ...DAY_COLUMNS, minUnit: 'month' };

    expect(bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] }, monthColumns)).toEqual({ kind: 'whole' });
  });

  it('should leave a bar with blocked days whole when the scale of the chart is unknown', () => {
    expect(bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] }, null)).toEqual({ kind: 'whole' });
  });
});
