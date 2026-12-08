import { describe, it, expect } from '@jest/globals';
import {
  connectorRun,
  isSegmentSpan,
  segmentEnd,
  segmentPieces,
  type DiffFn,
  type ScaleSnapshot,
} from '../../src/render/segmentLayout';
import {
  canTileSubSpans,
  fitsOverrunSquare,
  ghostRunSegments,
  occupancyRender,
  occupancySegments,
  type OccupancyRunSpan,
} from '../../src/render/segmentLayout';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/**
 * Two diff doubles with DIFFERENT semantics. SVAR's `inclusive` flag is not
 * publicly documented, so the geometry must not depend on what it means — the
 * invariant tests below run under both.
 */
const plainDiff: DiffFn = (a, b, unit) => {
  const ms = a.getTime() - b.getTime();
  // Day counts are rounded because calendar diffs are DST-immune; a raw ms
  // division drifts by an hour across a DST boundary.
  return unit === 'hour' ? ms / MS_PER_HOUR : Math.round(ms / MS_PER_DAY);
};
const inclusivePlusOneDiff: DiffFn = (a, b, unit, inclusive) =>
  plainDiff(a, b, unit) + (inclusive ? 1 : 0);

const snap = (diff: DiffFn): ScaleSnapshot => ({
  diff,
  lengthUnit: 'day',
  minUnit: 'day',
  durationUnit: 'day',
});

const d = (day: number): Date => new Date(2026, 3, day); // April 2026

describe('segmentEnd', () => {
  it('advances by calendar days, crossing month boundaries', () => {
    expect(segmentEnd(new Date(2026, 3, 28), 5, 'day')).toEqual(new Date(2026, 4, 3));
  });

  it('advances by hours when the duration unit is hour', () => {
    expect(segmentEnd(d(2), 6, 'hour')).toEqual(new Date(d(2).getTime() + 6 * MS_PER_HOUR));
  });
});

describe('isSegmentSpan', () => {
  it('accepts SVAR-shaped segments and rejects malformed ones', () => {
    expect(isSegmentSpan({ start: d(2), duration: 3 })).toBe(true);
    expect(isSegmentSpan({ start: '2026-04-02', duration: 3 })).toBe(false);
    expect(isSegmentSpan({ start: d(2) })).toBe(false);
    expect(isSegmentSpan(null)).toBe(false);
  });
});

describe('ghostRunSegments — stretched-bar decomposition', () => {
  const local = (month: number, day: number): Date => new Date(2026, month - 1, day);
  const endOfDay = (month: number, day: number): Date =>
    new Date(2026, month - 1, day, 23, 59, 59, 999);

  it('decomposes a stretched span into alternating working/blocked runs (inclusive end day)', () => {
    const runs = ghostRunSegments(
      [{ startDate: '2026-04-11', days: 2 }],
      local(4, 10),
      endOfDay(4, 14),
    );
    expect(runs.map((run) => [run.start.getDate(), run.duration, run.blocked])).toEqual([
      [10, 1, false],
      [11, 2, true],
      [13, 2, false],
    ]);
  });

  it('should keep a one-day bar in a three-digit year to its one day', () => {
    const day = new Date(500, 2, 2);
    const endOfThatDay = new Date(500, 2, 2, 23, 59, 59, 999);

    const runs = ghostRunSegments([{ startDate: '500-03-02', days: 1 }], day, endOfThatDay);

    expect(runs.map((run) => [run.duration, run.blocked])).toEqual([[1, true]]);
  });

  it('handles a blocked anchor (run starts blocked)', () => {
    const runs = ghostRunSegments(
      [{ startDate: '2026-04-10', days: 3 }],
      local(4, 10),
      endOfDay(4, 15),
    );
    expect(runs.map((run) => [run.start.getDate(), run.duration, run.blocked])).toEqual([
      [10, 3, true],
      [13, 3, false],
    ]);
  });

  it('total duration equals the inclusive day count of the span', () => {
    const runs = ghostRunSegments(
      [{ startDate: '2026-04-11', days: 2 }],
      local(4, 10),
      endOfDay(4, 14),
    );
    expect(runs.reduce((sum, run) => sum + run.duration, 0)).toBe(5);
  });

  it('a span with no ghosts is one working run', () => {
    const runs = ghostRunSegments([], local(4, 10), endOfDay(4, 12));
    expect(runs).toHaveLength(1);
    expect(runs[0]?.blocked).toBe(false);
    expect(runs[0]?.duration).toBe(3);
  });

  it('sub-span tiling is gated on the RENDERED cell unit, not the config length unit', () => {
    // Shapes transcribed from the live SVAR store: the config-level lengthUnit
    // stays 'day' at every zoom whose min unit can be measured in days (SVAR's
    // isCorrectLengthUnit), so only `minUnit` tracks the visible scale.
    const snap = (minUnit: string, lengthUnit: string) => ({
      diff: () => 0,
      lengthUnit,
      minUnit,
      durationUnit: 'day' as const,
    });
    expect(canTileSubSpans(snap('day', 'day'))).toBe(true);
    expect(canTileSubSpans(snap('hour', 'hour'))).toBe(true);
    // The month-zoom live-store shape: minUnit 'month', lengthUnit STILL 'day'.
    expect(canTileSubSpans(snap('month', 'day'))).toBe(false);
    expect(canTileSubSpans(snap('week', 'day'))).toBe(false);
    expect(canTileSubSpans(snap('quarter', 'day'))).toBe(false);
    // A non-linear measurement unit refuses tiling even over day cells.
    expect(canTileSubSpans(snap('day', 'week'))).toBe(false);
  });
});

describe('occupancySegments — occupied days only', () => {
  const local = (month: number, day: number): Date => new Date(2026, month - 1, day);
  const endOfDay = (month: number, day: number): Date =>
    new Date(2026, month - 1, day, 23, 59, 59, 999);

  it('emits one whole-day segment per occupied day and nothing for the gaps', () => {
    const segments = occupancySegments(
      [
        { startDate: '2026-04-03', days: 1, stateClass: 'next' },
        { startDate: '2026-04-07', days: 1, stateClass: 'projected' },
      ],
      local(4, 2),
      endOfDay(4, 10),
    );
    expect(segments.map((s) => [s.day, s.duration, s.stateClass])).toEqual([
      ['2026-04-03', 1, 'next'],
      ['2026-04-07', 1, 'projected'],
    ]);
  });

  it('keeps adjacent same-state days from different runs as separate segments (per-instance identity)', () => {
    const segments = occupancySegments(
      [
        { startDate: '2026-04-03', days: 1, stateClass: 'projected' },
        { startDate: '2026-04-04', days: 1, stateClass: 'projected' },
      ],
      local(4, 2),
      endOfDay(4, 6),
    );
    expect(segments.map((s) => [s.day, s.duration])).toEqual([
      ['2026-04-03', 1],
      ['2026-04-04', 1],
    ]);
  });

  it('merges the consecutive days of one run into a single segment (per-run identity)', () => {
    const segments = occupancySegments(
      [{ startDate: '2026-04-03', days: 3, stateClass: 'plain' }],
      local(4, 2),
      endOfDay(4, 10),
    );
    expect(segments.map((s) => [s.day, s.duration, s.stateClass])).toEqual([
      ['2026-04-03', 3, 'plain'],
    ]);
  });

  it('splits an earlier run around a day a later run claims (last write wins)', () => {
    const segments = occupancySegments(
      [
        { startDate: '2026-04-03', days: 4, stateClass: 'plain' },
        { startDate: '2026-04-04', days: 1, stateClass: 'completed' },
      ],
      local(4, 2),
      endOfDay(4, 10),
    );
    expect(segments.map((s) => [s.day, s.duration, s.stateClass])).toEqual([
      ['2026-04-03', 1, 'plain'],
      ['2026-04-04', 1, 'completed'],
      ['2026-04-05', 2, 'plain'],
    ]);
  });

  it('clips occupied days outside the bar span', () => {
    const segments = occupancySegments(
      [
        { startDate: '2026-03-28', days: 1, stateClass: 'completed' },
        { startDate: '2026-04-04', days: 1, stateClass: 'completed' },
      ],
      local(4, 2),
      endOfDay(4, 6),
    );
    expect(segments.map((s) => s.day)).toEqual(['2026-04-04']);
  });

  it('carries the materialized note path onto its segment', () => {
    const segments = occupancySegments(
      [{ startDate: '2026-04-04', days: 1, stateClass: 'materialized', notePath: 'routines/x.md' }],
      local(4, 2),
      endOfDay(4, 6),
    );
    expect(segments).toHaveLength(1);
    expect(segments[0]!.notePath).toBe('routines/x.md');
  });
});

describe('occupancyRender — tiling vs series spine', () => {
  const local = (month: number, day: number): Date => new Date(2026, month - 1, day);
  const endOfDay = (month: number, day: number): Date =>
    new Date(2026, month - 1, day, 23, 59, 59, 999);
  const runs: OccupancyRunSpan[] = [
    { startDate: '2026-04-02', days: 1, stateClass: 'next' },
    { startDate: '2026-04-09', days: 1, stateClass: 'projected' },
  ];
  const seriesRuns: OccupancyRunSpan[] = [
    { startDate: '2026-04-02', days: 1, stateClass: 'external' },
    { startDate: '2026-04-09', days: 1, stateClass: 'external' },
  ];
  // Bar: Apr 2 00:00 → Apr 11 end-of-day = 10 inclusive days under plainDiff.
  const barStart = local(4, 2);
  const barEnd = endOfDay(4, 11);
  // Week-zoom live-store shape: cell unit 'week', config lengthUnit still 'day'.
  const weekSnap: ScaleSnapshot = {
    diff: plainDiff,
    lengthUnit: 'day',
    minUnit: 'week',
    durationUnit: 'day',
  };

  it('tiles per-day pieces at day zoom with hand-computed fractions', () => {
    const render = occupancyRender(runs, barStart, barEnd, { snapshot: snap(plainDiff), seriesSpine: false });

    expect(render?.kind).toBe('pieces');
    if (render?.kind !== 'pieces') return;
    expect(render.indicative).toBe(false);
    expect(render.pieces).toHaveLength(2);
    const [first, second] = render.pieces;
    expect(first!.left).toBeCloseTo(0);
    expect(first!.width).toBeCloseTo(0.1);
    expect(first!.day).toBe('2026-04-02');
    expect(first!.stateClass).toBe('next');
    expect(second!.left).toBeCloseTo(0.7);
    expect(second!.width).toBeCloseTo(0.1);
    expect(second!.stateClass).toBe('projected');
  });

  it('should degrade an external series to a dashed spine spanning first→last occurrence at coarser zooms', () => {
    const render = occupancyRender(seriesRuns, barStart, barEnd, { snapshot: weekSnap, seriesSpine: true });

    expect(render?.kind).toBe('spine');
    if (render?.kind !== 'spine') return;
    expect(render.left).toBeCloseTo(0);
    // Ends at the last occurrence's right edge, NOT the bar end — never a solid
    // claim of continuous occupancy across the whole span.
    expect(render.left + render.width).toBeCloseTo(0.8);
  });

  it('should render an external series as the spine, never tiled pieces, under the month-zoom live-store shape', () => {
    // The exact state the live store reports at month zoom: the rendered cell
    // unit is 'month' while the config lengthUnit remains 'day' (SVAR keeps a
    // length unit measurable within the min unit).
    const monthSnap: ScaleSnapshot = {
      diff: plainDiff,
      lengthUnit: 'day',
      minUnit: 'month',
      durationUnit: 'day',
    };

    const render = occupancyRender(seriesRuns, barStart, barEnd, { snapshot: monthSnap, seriesSpine: true });

    expect(render?.kind).toBe('spine');
  });

  it('yields nothing when no occupied day falls inside the bar span', () => {
    const render = occupancyRender(
      [{ startDate: '2026-05-01', days: 1, stateClass: 'projected' }],
      barStart,
      barEnd,
      { snapshot: snap(plainDiff), seriesSpine: false },
    );
    expect(render).toBeNull();
  });
});

describe('occupancyRender — recurring rows at every zoom', () => {
  // Bar: Apr 2 00:00 → Apr 11 end-of-day = 10 inclusive days under plainDiff.
  const barStart = new Date(2026, 3, 2);
  const barEnd = new Date(2026, 3, 11, 23, 59, 59, 999);
  const monthSnap: ScaleSnapshot = { diff: plainDiff, lengthUnit: 'day', minUnit: 'month', durationUnit: 'day' };

  it('should draw recurring instances as indicative pieces at month zoom', () => {
    const render = occupancyRender(
      [
        { startDate: '2026-04-02', days: 4, stateClass: 'next' },
        { startDate: '2026-04-09', days: 3, stateClass: 'projected' },
      ],
      barStart,
      barEnd,
      { snapshot: monthSnap, seriesSpine: false },
    );

    expect(render).toEqual({
      kind: 'pieces',
      indicative: true,
      pieces: [
        expect.objectContaining({ left: 0, width: 0.4, stateClass: 'next' }),
        expect.objectContaining({ left: 0.7, width: 0.3, stateClass: 'projected' }),
      ],
    });
  });
});

describe('occupancyRender — overrun of a cut instance', () => {
  // Bar: Apr 2 00:00 → Apr 11 end-of-day = 10 inclusive days under plainDiff.
  const barStart = new Date(2026, 3, 2);
  const barEnd = new Date(2026, 3, 11, 23, 59, 59, 999);

  it("should run a cut instance's overrun from its piece's right edge to the end of its due day", () => {
    const render = occupancyRender(
      [
        { startDate: '2026-04-02', days: 4, stateClass: 'next', overrunEnd: '2026-04-07' },
        { startDate: '2026-04-06', days: 6, stateClass: 'projected' },
      ],
      barStart,
      barEnd,
      { snapshot: snap(plainDiff), seriesSpine: false },
    );

    const overruns = render?.kind === 'pieces' ? render.pieces.map((piece) => piece.overrun) : [];
    expect(overruns).toEqual([{ left: 0.4, width: 0.2, due: '2026-04-07' }, undefined]);
  });
});

describe('fitsOverrunSquare — the cut end holds the square', () => {
  // A 200px bar: a fraction of 0.06 is 12px.
  it('should fit the square in a cut piece at least 12px wide', () => {
    expect(fitsOverrunSquare(0.06, 200)).toBe(true);
  });

  it('should leave the square out of a cut piece narrower than 12px', () => {
    expect(fitsOverrunSquare(0.055, 200)).toBe(false);
  });
});

describe('segmentPieces — geometry', () => {
  it('a segment spanning the whole task fills the whole bar under EITHER diff semantics', () => {
    // The semantics-independence proof: numerator and denominator share the
    // inclusive flag, so the ratio is exactly 1 whatever the flag means.
    for (const diff of [plainDiff, inclusivePlusOneDiff]) {
      const [piece] = segmentPieces(
        [{ start: d(2), duration: 8 }],
        d(2),
        d(10),
        0,
        snap(diff),
      );
      expect(piece!.left).toBe(0);
      expect(piece!.width).toBe(1);
    }
  });

  it('offsets a later segment by its fraction of the span', () => {
    const [piece] = segmentPieces([{ start: d(7), duration: 2 }], d(2), d(12), 0, snap(plainDiff));
    expect(piece!.left).toBeCloseTo(0.5); // 5 days into a 10-day span
  });

  it('sizes a segment by its own span, not its raw duration number', () => {
    // durationUnit day, chart scaled in hours: a 1-day segment must occupy
    // 24 hour-units of a 48-hour span = half the bar.
    const hourSnap: ScaleSnapshot = {
      diff: plainDiff,
      lengthUnit: 'hour',
      minUnit: 'hour',
      durationUnit: 'day',
    };
    const [piece] = segmentPieces(
      [{ start: d(2), duration: 1 }],
      d(2),
      d(4),
      0,
      hourSnap,
    );
    expect(piece!.width).toBeCloseTo(0.5);
  });

  it('leaves a visible gap between spaced segments', () => {
    const pieces = segmentPieces(
      [
        { start: d(2), duration: 4 },
        { start: d(16), duration: 6 },
      ],
      d(2),
      d(24),
      0,
      snap(plainDiff),
    );
    expect(pieces).toHaveLength(2);
    expect(pieces[1]!.left).toBeGreaterThan(pieces[0]!.left + pieces[0]!.width);
  });

  it('honours an explicit end over the duration', () => {
    const [piece] = segmentPieces(
      [{ start: d(2), duration: 99, end: d(4) }],
      d(2),
      d(12),
      0,
      snap(plainDiff),
    );
    expect(piece!.width).toBeCloseTo(0.2); // 2 of 10 days, duration ignored
  });

  it('yields finite zeros for a zero-length task span', () => {
    const [piece] = segmentPieces([{ start: d(2), duration: 1 }], d(2), d(2), 50, snap(plainDiff));
    expect(piece!.left).toBe(0);
    expect(piece!.width).toBe(0);
    expect(Number.isFinite(piece!.fill)).toBe(true);
  });

  it('never yields a negative width', () => {
    const [piece] = segmentPieces(
      [{ start: d(10), duration: 0, end: d(8) }],
      d(2),
      d(24),
      0,
      snap(plainDiff),
    );
    expect(piece!.width).toBeGreaterThanOrEqual(0);
  });
});

describe('connectorRun', () => {
  it('spans first segment start to last segment end, not the whole bar', () => {
    // The task runs Apr 2..24 but its segments stop at Apr 22 — the connector
    // must not trail a bare dash across the leftover span.
    const pieces = segmentPieces(
      [
        { start: d(2), duration: 4 },
        { start: d(16), duration: 6 },
      ],
      d(2),
      d(24),
      0,
      snap(plainDiff),
    );
    const run = connectorRun(pieces);
    const last = pieces[1]!;

    expect(run.left).toBeCloseTo(pieces[0]!.left);
    expect(run.left + run.width).toBeCloseTo(last.left + last.width);
    expect(run.left + run.width).toBeLessThan(1); // stops short of the bar end
  });

  it('spans the full bar when the task span matches its segments', () => {
    const pieces = segmentPieces([{ start: d(2), duration: 8 }], d(2), d(10), 0, snap(plainDiff));
    const run = connectorRun(pieces);
    expect(run.left).toBe(0);
    expect(run.width).toBeCloseTo(1);
  });

  it('is empty for no segments', () => {
    expect(connectorRun([])).toEqual({ left: 0, width: 0 });
  });
});

describe('segmentPieces — progress spend', () => {
  const segments = [
    { start: d(2), duration: 4 },
    { start: d(14), duration: 6 },
  ];
  const fills = (progress: number): number[] =>
    segmentPieces(segments, d(2), d(24), progress, snap(plainDiff)).map((p) => p.fill);

  it('is zero everywhere when the task has no progress', () => {
    expect(fills(0)).toEqual([0, 0]);
  });

  it('fills the earlier segment before the later one', () => {
    expect(fills(40)).toEqual([100, 0]); // 40% of 10 units = exactly segment one
  });

  it('partially fills the later segment once the earlier one is complete', () => {
    expect(fills(70)).toEqual([100, 50]); // 7 units: 4 full + 3 of 6
  });

  it('caps every segment at fully complete', () => {
    expect(fills(100)).toEqual([100, 100]);
  });

  it('treats a zero-duration segment as unfilled rather than dividing by zero', () => {
    const withEmpty = [{ start: d(2), duration: 0 }, ...segments];
    const result = segmentPieces(withEmpty, d(2), d(24), 50, snap(plainDiff)).map((p) => p.fill);
    expect(result[0]).toBe(0);
    expect(result.every((n) => Number.isFinite(n))).toBe(true);
  });
});
