import { describe, expect, it } from '@jest/globals';
import { asPercent, describeBarBody, labelLimitOf, type BarFacts } from '../../src/bases/barBody';
import type { ScaleSnapshot } from '../../src/render/segmentLayout';

const MS_PER_DAY = 86_400_000;

const DAY_COLUMNS: ScaleSnapshot = {
  diff: (a, b) => Math.round((a.getTime() - b.getTime()) / MS_PER_DAY),
  lengthUnit: 'day',
  minUnit: 'day',
  durationUnit: 'day',
};
const MONTH_COLUMNS: ScaleSnapshot = { ...DAY_COLUMNS, minUnit: 'month' };
const UNKNOWN_COLUMNS = null;

/** A row planned for the four days from 6 to 9 April 2026. */
const FOUR_DAYS = { start: new Date(2026, 3, 6), end: new Date(2026, 3, 10) };

interface Occurrence {
  on: string;
  days?: number;
  state?: string;
  /** Its real due day, when the next occurrence cut it short. */
  wasDue?: string;
}

const ORDINARY_TASK = {};
const CALENDAR_SERIES = { calendarItemFamily: 'external-event' };
const ROW_SPANS_ITS_OCCURRENCES = { occupancyEnvelope: true };

const blockedDays = ({ from, days }: { from: string; days: number }) => ({
  ghostRuns: [{ startDate: from, days }],
});

const occurrences = (...list: Occurrence[]) => ({
  occupancyRuns: list.map(({ on, days = 1, state, wasDue }) => ({
    startDate: on,
    days,
    stateClass: state,
    overrunEnd: wasDue,
  })),
});

const bodyOf = (row: BarFacts['custom'], columns: ScaleSnapshot | null = DAY_COLUMNS) =>
  describeBarBody({ ...FOUR_DAYS, custom: row }, () => columns);

describe('describeBarBody', () => {
  it('should leave the bar of an ordinary task whole', () => {
    expect(bodyOf(ORDINARY_TASK)).toMatchObject({ kind: 'whole' });
  });

  it('should part the bar of a task with blocked days where work stops and goes on', () => {
    expect(bodyOf(blockedDays({ from: '2026-04-07', days: 2 }))).toMatchObject({
      kind: 'stretched',
      pieces: [
        { left: 0, width: 0.25, blocked: false },
        { left: 0.25, width: 0.5, blocked: true },
        { left: 0.75, width: 0.25, blocked: false },
      ],
    });
  });

  it('should leave a bar with blocked days whole on columns too coarse to place them', () => {
    expect(bodyOf(blockedDays({ from: '2026-04-07', days: 2 }), MONTH_COLUMNS)).toMatchObject({ kind: 'whole' });
  });

  it('should leave a bar with blocked days whole when the scale of the chart is unknown', () => {
    expect(bodyOf(blockedDays({ from: '2026-04-07', days: 2 }), UNKNOWN_COLUMNS)).toMatchObject({ kind: 'whole' });
  });

  it('should leave the bar of a row without dates whole', () => {
    const row = { start: null, end: null, custom: blockedDays({ from: '2026-04-07', days: 2 }) };

    expect(describeBarBody(row, () => DAY_COLUMNS)).toMatchObject({ kind: 'whole' });
  });

  it('should part the bar of a recurring task into its occurrences', () => {
    const row = occurrences(
      { on: '2026-04-06', state: 'completed' },
      { on: '2026-04-08', days: 2, state: 'next' },
    );

    expect(bodyOf(row)).toMatchObject({
      kind: 'pieces',
      indicative: false,
      pieces: [
        { day: '2026-04-06', stateClass: 'completed', left: 0, width: 0.25 },
        { day: '2026-04-08', stateClass: 'next', left: 0.5, width: 0.5 },
      ],
    });
  });

  it('should show the occurrences of a recurring task instead of its blocked days', () => {
    const row = { ...occurrences({ on: '2026-04-06' }), ...blockedDays({ from: '2026-04-07', days: 2 }) };

    expect(bodyOf(row)).toMatchObject({ kind: 'pieces', pieces: [{ day: '2026-04-06' }] });
  });

  it('should show the blocked days of a recurring task that has no occurrence in its time', () => {
    const row = { ...occurrences({ on: '2025-04-06' }), ...blockedDays({ from: '2026-04-07', days: 2 }) };

    expect(bodyOf(row)).toMatchObject({ kind: 'stretched' });
  });

  it('should only indicate where the occurrences of a recurring task are on a chart of months', () => {
    expect(bodyOf(occurrences({ on: '2026-04-06' }), MONTH_COLUMNS)).toMatchObject({
      kind: 'pieces',
      indicative: true,
    });
  });

  it('should draw a series of calendar events from its first to its last on a chart of months', () => {
    const row = { ...CALENDAR_SERIES, ...occurrences({ on: '2026-04-06' }, { on: '2026-04-08' }) };

    expect(bodyOf(row, MONTH_COLUMNS)).toMatchObject({ kind: 'spine', left: 0, width: 0.75 });
  });

  it('should leave the bar of a recurring task whole when the scale of the chart is unknown', () => {
    expect(bodyOf(occurrences({ on: '2026-04-06' }), UNKNOWN_COLUMNS)).toMatchObject({ kind: 'whole' });
  });

  it("should keep a task's own bar in view under occurrences that lie inside its dates", () => {
    expect(bodyOf(occurrences({ on: '2026-04-06' })).showsPlainBar).toBe(true);
  });

  it("should show the occurrences alone when the row spans them instead of the task's own dates", () => {
    const row = { ...occurrences({ on: '2026-04-06' }), ...ROW_SPANS_ITS_OCCURRENCES };

    expect(bodyOf(row).showsPlainBar).toBe(false);
  });

  it('should show the parts of a bar with blocked days alone', () => {
    expect(bodyOf(blockedDays({ from: '2026-04-07', days: 2 })).showsPlainBar).toBe(false);
  });

  it('should show the plain bar when none of its parts can be placed', () => {
    const row = { ...occurrences({ on: '2026-04-06' }), ...ROW_SPANS_ITS_OCCURRENCES };

    expect(bodyOf(row, UNKNOWN_COLUMNS).showsPlainBar).toBe(true);
  });
});

describe('labelLimitOf', () => {
  /** On this bar, an occurrence of one day has room for the mark that it was cut short. */
  const WIDE_BAR_PX = 400;
  /** On this bar, only an occurrence of two days or more has room for the mark. */
  const NARROW_BAR_PX = 40;

  it('should end the name of a row before the mark of the first occurrence that was cut short', () => {
    const row = occurrences(
      { on: '2026-04-06' },
      { on: '2026-04-07', wasDue: '2026-04-09' },
      { on: '2026-04-08', wasDue: '2026-04-09' },
    );

    expect(labelLimitOf(bodyOf(row), WIDE_BAR_PX)).toBe(0.5);
  });

  it('should pass over a cut-short occurrence that is too narrow for the mark', () => {
    const row = occurrences(
      { on: '2026-04-06', wasDue: '2026-04-08' },
      { on: '2026-04-07', days: 2, wasDue: '2026-04-09' },
    );

    expect(labelLimitOf(bodyOf(row), NARROW_BAR_PX)).toBe(0.75);
  });

  it('should not limit the name when every cut-short occurrence is too narrow for the mark', () => {
    const row = occurrences({ on: '2026-04-07', wasDue: '2026-04-09' });

    expect(labelLimitOf(bodyOf(row), NARROW_BAR_PX)).toBeNull();
  });

  it('should not limit the name when no occurrence was cut short', () => {
    expect(labelLimitOf(bodyOf(occurrences({ on: '2026-04-07' })), WIDE_BAR_PX)).toBeNull();
  });

  it('should not limit the name of an ordinary task', () => {
    expect(labelLimitOf(bodyOf(ORDINARY_TASK), WIDE_BAR_PX)).toBeNull();
  });
});

describe('asPercent', () => {
  it('should place a part of a bar to a ten-thousandth of a percent', () => {
    expect(asPercent(1 / 3)).toBe('33.3333%');
  });
});
