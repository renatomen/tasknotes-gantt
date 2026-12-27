import { describe, expect, it } from '@jest/globals';
import { buildLegendCatalog, type LegendEntry, type LegendSampleDescriptor } from '../../src/bases/legendCatalog';
import type { GanttLegendContext } from '../../src/bases/types/gantt-view-data';

const DETAILS = {
  'day cells': (sample: LegendSampleDescriptor) => sample.dayCells,
  'a corner dot': (sample: LegendSampleDescriptor) => sample.cornerDot,
  'shading behind the bar': (sample: LegendSampleDescriptor) => sample.shadedBehind,
  'torn edges': (sample: LegendSampleDescriptor) => sample.tornEdges,
  'the fill for dates in the wrong order': (sample: LegendSampleDescriptor) => sample.wrongOrderFill,
  'separate pieces': (sample: LegendSampleDescriptor) => sample.pieces?.length,
};

type Detail = keyof typeof DETAILS;

/** The entries in the legend of a Gantt that draws every cue. */
function legendEntries(settings: Partial<GanttLegendContext>): LegendEntry[] {
  return buildLegendCatalog({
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
  }).flatMap((group) => group.entries);
}

function entriesWith(detail: Detail, settings: Partial<GanttLegendContext> = {}): string[] {
  return legendEntries(settings)
    .filter((entry) => DETAILS[detail](entry.sample))
    .map((entry) => entry.name);
}

function detailsOf(name: string, settings: Partial<GanttLegendContext>): Detail[] {
  const entry = legendEntries(settings).find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`The legend has no entry "${name}"`);
  return (Object.keys(DETAILS) as Detail[]).filter((detail) => DETAILS[detail](entry.sample));
}

describe('Details of the legend samples', () => {
  it('should show a tinted day next to days without the tint', () => {
    expect(entriesWith('day cells')).toEqual(['Weekend', 'Calendar shading']);
  });

  it('should mark only the estimate override with the corner dot', () => {
    expect(entriesWith('a corner dot')).toEqual(['Estimate override']);
  });

  it('should tear the edges of only the bar with an empty date', () => {
    expect(entriesWith('torn edges')).toEqual(['Torn edge']);
  });

  it('should fill only the bar that starts after its due date in the colour for that mistake', () => {
    expect(entriesWith('the fill for dates in the wrong order')).toEqual(['Date fill']);
  });

  it('should shade the time behind a bar that runs on through non-working time', () => {
    const shaded = entriesWith('shading behind the bar', { nonWorkingRendering: 'shaded' });

    expect(shaded).toEqual(['Shaded non-working time']);
  });

  it('should shade nothing behind any bar when bars are split at non-working time', () => {
    const shaded = entriesWith('shading behind the bar', { nonWorkingRendering: 'split' });

    expect(shaded).toEqual([]);
  });

  it('should draw a bar split at non-working time in pieces, with nothing shaded behind it', () => {
    const details = detailsOf('Split non-working time', { nonWorkingRendering: 'split' });

    expect(details).toEqual(['separate pieces']);
  });
});
