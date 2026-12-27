import { describe, expect, it } from '@jest/globals';
import { buildLegendCatalog, type LegendSampleDescriptor } from '../../src/bases/legendCatalog';
import type { GanttLegendContext } from '../../src/bases/types/gantt-view-data';

const DETAILS = {
  'day cells': (sample: LegendSampleDescriptor) => sample.dayCells,
  'a corner dot': (sample: LegendSampleDescriptor) => sample.cornerDot,
  'shading behind the bar': (sample: LegendSampleDescriptor) => sample.shadedBehind,
};

/** The names of the entries whose sample has the detail, in the legend of a Gantt that draws every cue. */
function entriesWith(
  detail: keyof typeof DETAILS,
  settings: Partial<GanttLegendContext> = {},
): string[] {
  const groups = buildLegendCatalog({
    taskNotesPresent: true,
    barFillSource: 'default',
    barStripSource: 'none',
    barIconSource: 'none',
    statusColors: [],
    priorityColors: [],
    calendarPalette: [],
    calendarMarkerColor: undefined,
    hasRecordedRecurringOccurrences: true,
    showDateIndicators: true,
    hasNonAuthoredEdges: true,
    calendarEventColor: null,
    externalOccurrenceColor: null,
    estimateMeaning: 'calendar-days',
    nonWorkingRendering: 'shaded',
    calendarItems: { showRecurring: true },
    externalCalendarsEnabled: true,
    ...settings,
  });
  return groups
    .flatMap((group) => group.entries)
    .filter((entry) => DETAILS[detail](entry.sample))
    .map((entry) => entry.name);
}

describe('Details of the legend samples', () => {
  it('should show a tinted day next to days without the tint', () => {
    expect(entriesWith('day cells')).toEqual(['Weekend', 'Calendar shading']);
  });

  it('should mark only the estimate override with the corner dot', () => {
    expect(entriesWith('a corner dot')).toEqual(['Estimate override']);
  });

  it('should shade the time behind a bar that runs on through non-working time', () => {
    const shaded = entriesWith('shading behind the bar', { nonWorkingRendering: 'shaded' });

    expect(shaded).toEqual(['Shaded non-working time']);
  });

  it('should shade nothing behind a bar that is split at non-working time', () => {
    const shaded = entriesWith('shading behind the bar', { nonWorkingRendering: 'split' });

    expect(shaded).toEqual([]);
  });
});
