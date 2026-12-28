import { describe, expect, it } from '@jest/globals';
import { asPercent, describeBarBody, labelLimitOf } from '../../src/bases/barBody';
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

const MONTH_COLUMNS: ScaleSnapshot = { ...DAY_COLUMNS, minUnit: 'month' };

const bodyOf = (custom: object, scale: ScaleSnapshot | null = DAY_COLUMNS) =>
  describeBarBody({ ...FOUR_DAYS, custom }, () => scale);

describe('describeBarBody', () => {
  it('should leave the bar of an ordinary task whole', () => {
    expect(bodyOf({})).toMatchObject({ kind: 'whole' });
  });

  it('should part the bar of a task with blocked days where work stops and goes on', () => {
    expect(bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] })).toMatchObject({
      kind: 'stretched',
      pieces: [
        { left: 0, width: 0.25, blocked: false },
        { left: 0.25, width: 0.5, blocked: true },
        { left: 0.75, width: 0.25, blocked: false },
      ],
    });
  });

  it('should leave a bar with blocked days whole on columns too coarse to place them', () => {
    expect(bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] }, MONTH_COLUMNS)).toMatchObject({ kind: 'whole' });
  });

  it('should leave a bar with blocked days whole when the scale of the chart is unknown', () => {
    expect(bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] }, null)).toMatchObject({ kind: 'whole' });
  });

  it('should part the bar of a recurring task into its occurrences, blocked days or not', () => {
    const occurrences = [
      { startDate: '2026-04-06', days: 1, stateClass: 'completed' },
      { startDate: '2026-04-08', days: 2, stateClass: 'next' },
    ];

    expect(bodyOf({ occupancyRuns: occurrences, ghostRuns: [{ startDate: '2026-04-07', days: 2 }] })).toMatchObject({
      kind: 'pieces',
      indicative: false,
      pieces: [
        { day: '2026-04-06', stateClass: 'completed', left: 0, width: 0.25 },
        { day: '2026-04-08', stateClass: 'next', left: 0.5, width: 0.5 },
      ],
    });
  });

  it('should show the blocked days of a recurring task that has no occurrence in its time', () => {
    const longAgo = [{ startDate: '2025-04-06', days: 1 }];

    expect(bodyOf({ occupancyRuns: longAgo, ghostRuns: [{ startDate: '2026-04-07', days: 2 }] })).toMatchObject({
      kind: 'stretched',
    });
  });

  it('should only indicate where the occurrences of a recurring task are on a chart of months', () => {
    const occurrences = [{ startDate: '2026-04-06', days: 1 }];

    expect(bodyOf({ occupancyRuns: occurrences }, MONTH_COLUMNS)).toMatchObject({
      kind: 'pieces',
      indicative: true,
    });
  });

  it('should draw a series of calendar events from its first to its last on a chart of months', () => {
    const series = {
      calendarItemFamily: 'external-event',
      occupancyRuns: [
        { startDate: '2026-04-06', days: 1 },
        { startDate: '2026-04-08', days: 1 },
      ],
    };

    expect(bodyOf(series, MONTH_COLUMNS)).toMatchObject({ kind: 'spine', left: 0, width: 0.75 });
  });

  it('should leave the bar of a recurring task whole when the scale of the chart is unknown', () => {
    expect(bodyOf({ occupancyRuns: [{ startDate: '2026-04-06', days: 1 }] }, null)).toMatchObject({ kind: 'whole' });
  });

  it("should keep a task's own bar in view under occurrences that lie inside its dates", () => {
    const { showsPlainBar } = bodyOf({ occupancyRuns: [{ startDate: '2026-04-06', days: 1 }] });

    expect(showsPlainBar).toBe(true);
  });

  it("should show the occurrences alone when the row spans them instead of the task's own dates", () => {
    const { showsPlainBar } = bodyOf({
      occupancyRuns: [{ startDate: '2026-04-06', days: 1 }],
      occupancyEnvelope: true,
    });

    expect(showsPlainBar).toBe(false);
  });

  it('should show the parts of a bar with blocked days alone', () => {
    const { showsPlainBar } = bodyOf({ ghostRuns: [{ startDate: '2026-04-07', days: 2 }] });

    expect(showsPlainBar).toBe(false);
  });

  it('should show the plain bar when none of its parts can be placed', () => {
    const { showsPlainBar } = bodyOf(
      { occupancyRuns: [{ startDate: '2026-04-06', days: 1 }], occupancyEnvelope: true },
      null,
    );

    expect(showsPlainBar).toBe(true);
  });
});

describe('labelLimitOf', () => {
  /** Two occurrences of one day each that were due later, so each has a mark at its end. */
  const cutShort = bodyOf({
    occupancyRuns: [
      { startDate: '2026-04-07', days: 1, overrunEnd: '2026-04-09' },
      { startDate: '2026-04-08', days: 1, overrunEnd: '2026-04-09' },
    ],
  });

  it('should end the name of a row before the mark of the first occurrence that was cut short', () => {
    expect(labelLimitOf(cutShort, 400)).toBe(0.5);
  });

  it('should not limit the name when the occurrences are too narrow for a mark', () => {
    expect(labelLimitOf(cutShort, 40)).toBeNull();
  });

  it('should not limit the name when no occurrence was cut short', () => {
    expect(labelLimitOf(bodyOf({ occupancyRuns: [{ startDate: '2026-04-07', days: 1 }] }), 400)).toBeNull();
  });

  it('should not limit the name of an ordinary task', () => {
    expect(labelLimitOf(bodyOf({}), 400)).toBeNull();
  });
});

describe('asPercent', () => {
  it('should place a part of a bar to a ten-thousandth of a percent', () => {
    expect(asPercent(1 / 3)).toBe('33.3333%');
  });
});
