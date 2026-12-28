import { describe, expect, it } from '@jest/globals';
import {
  buildGanttStrip,
  buildGanttStripUnion,
  ganttStripLayoutFor,
} from '../../src/editor/ganttStripLayout';
import { collectShadedDates } from '../../src/bases/calendarShading';
import type { CalendarDefinition } from '../../src/controller/calendar/schema';

const base = (over: Partial<CalendarDefinition> = {}): CalendarDefinition => ({
  kind: 'calendar',
  description: undefined,
  color: undefined,
  pattern: undefined,
  patternStart: undefined,
  timezone: undefined,
  workingHours: [],
  availability: [],
  nonWorking: [],
  events: [],
  recurringEvents: [],
  markers: [],
  diagnostics: [],
  ...over,
});

const span = (startDate: string, endDate: string, name?: string) => ({
  startDate,
  endDateExclusive: endDate,
  name,
});

describe('buildGanttStrip', () => {
  it('shades exactly the dates the shared chart classifier shades', () => {
    const definition = base({
      pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
      nonWorking: [span('2026-02-16', '2026-02-17', 'Holiday')],
    });
    const strip = buildGanttStrip(definition);
    const stripShaded = new Set(strip.cells.filter((c) => c.shaded).map((c) => c.date));
    const chartShaded = new Set(collectShadedDates([definition], strip.window));
    expect(stripShaded).toEqual(chartShaded);
    expect(stripShaded.size).toBeGreaterThan(0);
  });

  it('emits one cell per day across the window', () => {
    const { cells, window } = buildGanttStrip(base());
    const fourteenWeeks = Array.from({ length: 98 }, (_, day) =>
      new Date(Date.UTC(2026, 0, 5 + day)).toISOString().slice(0, 10),
    );
    expect(window).toEqual({ startDate: '2026-01-05', endDateExclusive: '2026-04-13' });
    expect(cells.map((c) => c.date)).toEqual(fourteenWeeks);
  });

  // The holiday makes every strip start on 2026-02-16, a Monday.
  it.each([
    { on: 'the first day of a strip', date: '2026-02-16', day: 0, stripDays: 98 },
    { on: 'a day in the middle of a week', date: '2026-02-18', day: 2, stripDays: 98 },
    { on: 'a late day of a longer strip', date: '2026-06-10', day: 114, stripDays: 119 },
  ])('places a named marker on $on where that day starts', ({ date, day, stripDays }) => {
    const strip = buildGanttStrip(
      base({
        nonWorking: [span('2026-02-16', '2026-02-17', 'Holiday')],
        markers: [{ date, name: 'Launch' }],
      }),
    );
    expect(strip.markers).toMatchObject([{ name: 'Launch', xFraction: day / stripDays }]);
  });

  it('keeps multiple markers that share a date and stacks them by slot', () => {
    const strip = buildGanttStrip(
      base({
        markers: [
          { date: '2026-02-16', name: 'Launch' },
          { date: '2026-02-16', name: 'Freeze' },
        ],
      }),
    );
    expect(strip.markers).toHaveLength(2);
    expect(strip.markers.map((m) => m.name)).toEqual(['Launch', 'Freeze']);
    // Same x position, distinct stack slots so the labels do not overlap.
    expect(strip.markers[0]?.xFraction).toBe(strip.markers[1]?.xFraction);
    expect(strip.markers.map((m) => m.stackIndex)).toEqual([0, 1]);
  });

  it.each([
    { on: 'one named marker', names: ['Launch'], rows: 0 },
    { on: 'two named markers', names: ['Launch', 'Freeze'], rows: 1 },
    { on: 'two unnamed markers, which draw no label', names: [undefined, undefined], rows: 0 },
  ])('reserves $rows extra label rows for a day with $on', ({ names, rows }) => {
    const strip = buildGanttStrip(
      base({ markers: names.map((name) => ({ date: '2026-02-16', name })) }),
    );
    expect(strip.labelStackDepth).toBe(rows);
  });

  it('counts a named marker in a later slot even behind an unnamed one', () => {
    const strip = buildGanttStrip(
      base({
        markers: [
          { date: '2026-02-16', name: undefined },
          { date: '2026-02-16', name: 'Freeze' },
        ],
      }),
    );
    // The named marker lands in slot 1, so a label row is needed for that slot.
    expect(strip.labelStackDepth).toBe(1);
  });

  it('threads a paintable calendar colour onto its markers', () => {
    const strip = buildGanttStrip(
      base({ color: '#2a9d8f', markers: [{ date: '2026-02-16', name: 'Launch' }] }),
    );
    expect(strip.markers[0]?.color).toBe('#2a9d8f');
  });

  it('drops an unpaintable marker colour to undefined (theme-accent fallback), never the raw value', () => {
    // Untrusted frontmatter must not reach the marker's inline style.
    const strip = buildGanttStrip(
      base({ color: 'url(https://attacker.example/x)', markers: [{ date: '2026-02-16', name: 'Launch' }] }),
    );
    expect(strip.markers[0]?.color).toBeUndefined();
  });

  it('spans the calendar content so a mid-year marker is visible', () => {
    const strip = buildGanttStrip(
      base({
        pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
        nonWorking: [span('2026-01-05', '2026-01-06', 'New Year')],
        markers: [{ date: '2026-06-15', name: 'Mid-year' }],
      }),
    );
    expect(strip.markers.map((m) => m.name)).toContain('Mid-year');
  });

  it('spans a multi-day range through to its end', () => {
    const strip = buildGanttStrip(
      base({ nonWorking: [span('2026-01-05', '2026-06-30', 'Long shutdown')] }),
    );
    // The window reaches the span's June end, not just its January start.
    expect(strip.cells.some((c) => c.date >= '2026-06-01')).toBe(true);
  });

  it('caps the window but anchors on the latest content so recent markers stay visible', () => {
    const strip = buildGanttStrip(
      base({
        nonWorking: [span('2026-01-05', '2026-01-06', 'Old anchor')],
        markers: [{ date: '2030-06-01', name: 'Far future' }],
      }),
    );
    // Content spans four years — wider than the cap. The window stays capped but
    // anchors on the latest content, so the recent marker is visible and the old
    // anchor is the end that falls off, not the marker.
    expect(strip.cells.length).toBeLessThanOrEqual(371);
    expect(strip.markers.map((m) => m.name)).toContain('Far future');
    expect(strip.cells.some((c) => c.date === '2026-01-05')).toBe(false);
  });

  it('pins the window to the 4-digit-year ceiling, keeping the last representable day', () => {
    // Latest content at the ISO ceiling would push the anchored window past
    // 9999-12-31 into a five-digit year that no longer round-trips. The window
    // pins to end exactly at the ceiling: every cell stays a valid four-digit
    // date and the last representable day (9999-12-30) is in view. Only a point
    // on 9999-12-31 itself is unreachable (its exclusive end is unrepresentable).
    const strip = buildGanttStrip(
      base({
        nonWorking: [span('2026-01-05', '2026-01-06', 'Old anchor')],
        markers: [{ date: '9999-12-31', name: 'End of days' }],
      }),
    );
    expect(strip.window.endDateExclusive).toBe('9999-12-31');
    expect(strip.cells.every((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date))).toBe(true);
    expect(strip.cells.some((c) => c.date === '9999-12-30')).toBe(true);
    expect(strip.cells.length).toBeLessThanOrEqual(371);
  });

  it('clamps a short window whose only content sits near the ceiling', () => {
    // A lone marker near the ceiling spans well under the cap, but its minimum
    // ~14-week window would still overflow year 9999 — the ceiling clamp applies
    // to the short-content branch too, not only the wide one.
    const strip = buildGanttStrip(base({ markers: [{ date: '9999-12-30', name: 'Almost the end' }] }));
    expect(strip.window.endDateExclusive).toBe('9999-12-31');
    expect(strip.cells.every((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date))).toBe(true);
    expect(strip.markers.map((m) => m.name)).toContain('Almost the end');
  });

  it('flags an invalid pattern instead of rendering a strip', () => {
    const strip = buildGanttStrip(base({ pattern: 'FREQ=NONSENSE' }));
    expect(strip.invalid).toBeDefined();
    expect(strip.cells).toHaveLength(0);
  });

  it('marks every single-calendar cell as non-conflicting', () => {
    const strip = buildGanttStrip(base({ pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' }));
    expect(strip.cells.every((c) => c.conflict === false)).toBe(true);
  });
});

describe('buildGanttStripUnion', () => {
  it('spans the earliest and latest dated content across all members', () => {
    const early = base({ nonWorking: [span('2026-03-02', '2026-03-03', 'Kickoff')] });
    const late = base({ markers: [{ date: '2026-08-15', name: 'Ship' }] });
    const strip = buildGanttStripUnion([early, late]);
    expect(strip.window.startDate).toBe('2026-03-02');
    expect(strip.cells.some((c) => c.date === '2026-03-02')).toBe(true);
    expect(strip.cells.some((c) => c.date === '2026-08-15')).toBe(true);
  });

  it('marks a conflict day where one member blocks a day another works', () => {
    const worker = base({ pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' });
    const holiday = base({ nonWorking: [span('2026-02-17', '2026-02-18', 'Holiday')] });
    const strip = buildGanttStripUnion([worker, holiday]);
    // 2026-02-17 is a Tuesday: the worker covers it, the holiday blocks it.
    expect(strip.cells.find((c) => c.date === '2026-02-17')?.conflict).toBe(true);
    // 2026-02-18 (Wed) is worked by both, blocked by neither — no conflict.
    expect(strip.cells.find((c) => c.date === '2026-02-18')?.conflict).toBe(false);
  });

  it('includes union markers from every member', () => {
    const first = base({ markers: [{ date: '2026-03-10', name: 'Alpha' }] });
    const second = base({ markers: [{ date: '2026-03-20', name: 'Beta' }] });
    const strip = buildGanttStripUnion([first, second]);
    expect(strip.markers.map((m) => m.name)).toEqual(expect.arrayContaining(['Alpha', 'Beta']));
  });

  it('dedupes union markers that share a date across members', () => {
    const first = base({ markers: [{ date: '2026-03-10', name: 'Alpha' }] });
    const second = base({ markers: [{ date: '2026-03-10', name: 'Beta' }] });
    const strip = buildGanttStripUnion([first, second]);
    expect(strip.markers.filter((m) => m.date === '2026-03-10')).toHaveLength(1);
  });

  it('falls back to the clamped default window when no member has dated content', () => {
    const strip = buildGanttStripUnion([base(), base()]);
    expect(strip.invalid).toBeUndefined();
    expect(strip.window.startDate).toBe('2026-01-05');
    expect(strip.cells).toHaveLength(98);
  });

  it('renders an empty member set without error', () => {
    const strip = buildGanttStripUnion([]);
    expect(strip.invalid).toBeUndefined();
    expect(strip.cells.length).toBeGreaterThan(0);
  });
});

describe('ganttStripLayoutFor', () => {
  it('builds a strip for a calendar', () => {
    expect(ganttStripLayoutFor(base()).cells.length).toBeGreaterThan(0);
  });

  it('surfaces an invalid definition as a flagged layout', () => {
    const layout = ganttStripLayoutFor({ kind: 'invalid', reasons: ['missing FREQ'] });
    expect(layout.invalid).toBe('missing FREQ');
    expect(layout.cells).toHaveLength(0);
  });
});

describe('buildGanttStripUnion conflict attribution', () => {
  it('names the disagreeing members, using the blocking calendar label', () => {
    const holidays = base({ nonWorking: [span('2026-01-02', '2026-01-03', 'NYD')] });
    const weekdays = base({ pattern: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' }); // covers Fri 2026-01-02
    const strip = buildGanttStripUnion([weekdays, holidays], ['Weekdays', 'Holidays']);
    const cell = strip.cells.find((c) => c.date === '2026-01-02');
    expect(cell?.conflict).toBe(true);
    expect(cell?.conflictSources).toEqual([
      { calendar: 'Weekdays', description: undefined },
      { calendar: 'Holidays', description: 'NYD' },
    ]);
  });
});
