import { describe, expect, it } from '@jest/globals';
import {
  buildLegendCatalog,
  type LegendEntry,
  type LegendSampleDescriptor,
  type LegendSampleKind,
} from '../../src/bases/legendCatalog';
import type { GanttLegendContext } from '../../src/bases/types/gantt-view-data';

interface Detail {
  flag: keyof LegendSampleDescriptor;
  /** The kinds of sample that can show the detail; without it, every kind can. */
  shownOn?: LegendSampleKind[];
}

const BARS: LegendSampleKind[] = ['bar', 'decoration'];

const DETAILS = {
  'day cells': { flag: 'dayCells', shownOn: ['shading'] },
  'a corner dot': { flag: 'cornerDot', shownOn: BARS },
  'shading behind the bar': { flag: 'shadedBehind' },
  'torn edges': { flag: 'tornEdges', shownOn: BARS },
  'the fill for dates in the wrong order': { flag: 'wrongOrderFill', shownOn: BARS },
} satisfies Record<string, Detail>;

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

function entriesWith(detail: keyof typeof DETAILS, settings: Partial<GanttLegendContext> = {}): string[] {
  const { flag, shownOn }: Detail = DETAILS[detail];
  return legendEntries(settings)
    .filter(({ sample }) => sample[flag])
    .map(({ name, sample }) => {
      if (shownOn && !shownOn.includes(sample.kind)) {
        throw new Error(`"${name}" should show ${detail}, but a sample of kind "${sample.kind}" is not known to show that`);
      }
      return name;
    });
}

/** How each piece of the entry's bar is drawn, from its left end to its right end. */
function piecesOf(name: string, settings: Partial<GanttLegendContext>): string[] {
  const entry = legendEntries(settings).find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`The legend has no entry "${name}"`);
  if (entry.sample.kind !== 'pieces') throw new Error(`The sample of "${name}" is not drawn in pieces`);
  const pieces = entry.sample.pieces ?? [];
  const fillTheBar =
    pieces[0]?.start === 0 &&
    pieces.every(({ start, width }, index) => {
      const nextStart = pieces[index + 1]?.start ?? 1;
      return width > 0 && Math.abs(start + width - nextStart) < 0.001;
    });
  if (!fillTheBar) throw new Error(`The pieces of "${name}" overlap or leave part of its bar empty`);
  return pieces.map((piece) => piece.treatment);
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

  it('should draw a bar split at non-working time as a blocked piece between two painted ones', () => {
    const pieces = piecesOf('Split non-working time', { nonWorkingRendering: 'split' });

    expect(pieces).toEqual(['painted', 'blocked', 'painted']);
  });
});
