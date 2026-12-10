/**
 * Occupancy-display pure-module tests: piece-level click routing for the
 * occupancy runs the `BarContent` occupancy branch renders. The envelope and
 * run shaping are pinned at the ganttSync seam (ganttSyncOccupancy.test.ts),
 * where they compose with the SVAR task build.
 */

import { describe, it, expect } from '@jest/globals';
import type { RenderInstance } from '../../src/controller/InstanceExpansion';
import { makeCalendarItemId, type CalendarOccupancy } from '../../src/datasource/calendarItems';
import {
  OCCURRENCE_DAY_ATTRIBUTE,
  type PointedNode,
  occupancyPieceTitle,
  occurrenceDayAt,
  resolveOccupancyActivationPath,
  resolveOccupancyDisplay,
} from '../../src/bases/occupancyDisplay';
import { occupancyRender, type OccupancyPiece, type ScaleSnapshot } from '../../src/render/segmentLayout';

const STANDUP_PATH = 'routines/standup.md';

describe('resolveOccupancyActivationPath — piece click routing', () => {
  it('routes a materialized piece to its backing note', () => {
    expect(
      resolveOccupancyActivationPath(
        { stateClass: 'materialized', notePath: 'routines/standup 2026-01-13.md' },
        STANDUP_PATH,
      ),
    ).toBe('routines/standup 2026-01-13.md');
  });

  it('routes every other piece to the parent recurring task', () => {
    expect(resolveOccupancyActivationPath({ stateClass: 'projected' }, STANDUP_PATH)).toBe(
      STANDUP_PATH,
    );
    expect(resolveOccupancyActivationPath({ stateClass: 'completed' }, STANDUP_PATH)).toBe(
      STANDUP_PATH,
    );
  });

  it('falls back to the parent when a materialized piece lost its note path', () => {
    expect(resolveOccupancyActivationPath({ stateClass: 'materialized' }, STANDUP_PATH)).toBe(
      STANDUP_PATH,
    );
  });
});

describe('occupancyPieceTitle — what hovering an instance shows', () => {
  it('should name the real due date of an instance the next one cut short', () => {
    expect(
      occupancyPieceTitle({
        day: '2026-03-02',
        stateClass: 'next',
        overrun: { left: 0.4, width: 0.2, due: '2026-03-12' },
      }),
    ).toBe('2026-03-02 — next — due 2026-03-12');
  });
});

describe('occurrenceDayAt — which occurrence a right-click on a bar landed on', () => {
  /** An element under the pointer; one inside an occurrence piece carries that occurrence's day. */
  function elementInside(occurrenceDay?: string): PointedNode {
    const piece = { getAttribute: (name: string) => (name === OCCURRENCE_DAY_ATTRIBUTE ? (occurrenceDay ?? null) : null) };
    return {
      closest: (selector: string) =>
        occurrenceDay !== undefined && selector.includes(OCCURRENCE_DAY_ATTRIBUTE) ? piece : null,
    };
  }

  const CLICKED = { x: 120, y: 40 };

  /** A bar in a window of its own, whose window lists `underPointer` (top first) at the clicked point only. */
  function barInItsWindow(ownElements: readonly PointedNode[], underPointer: readonly PointedNode[] = ownElements) {
    return {
      ownerDocument: {
        elementsFromPoint: (x: number, y: number) => (x === CLICKED.x && y === CLICKED.y ? underPointer : []),
      },
      contains: (node: PointedNode) => ownElements.includes(node),
    };
  }

  it('should read the day of the occurrence right-clicked in its own window', () => {
    const bar = barInItsWindow([elementInside('2026-03-11')]);

    expect(occurrenceDayAt(bar, CLICKED.x, CLICKED.y)).toBe('2026-03-11');
  });

  it("should read the occurrence under the bar's label when the label covers it", () => {
    const bar = barInItsWindow([elementInside(), elementInside('2026-03-11')]);

    expect(occurrenceDayAt(bar, CLICKED.x, CLICKED.y)).toBe('2026-03-11');
  });

  it('should ignore an occurrence of another bar under the pointer', () => {
    const label = elementInside();

    const bar = barInItsWindow([label], [label, elementInside('2026-03-11')]);

    expect(occurrenceDayAt(bar, CLICKED.x, CLICKED.y)).toBeUndefined();
  });

  it('should name no occurrence for a click outside every occurrence', () => {
    expect(occurrenceDayAt(barInItsWindow([elementInside()]), CLICKED.x, CLICKED.y)).toBeUndefined();
  });
});

describe('the occurrence each drawn day of a recurring bar names', () => {
  const MS_PER_DAY = 86_400_000;
  const dayScale: ScaleSnapshot = {
    diff: (a, b) => Math.round((a.getTime() - b.getTime()) / MS_PER_DAY),
    lengthUnit: 'day',
    minUnit: 'day',
    durationUnit: 'day',
  };

  function recurringTask(span: { from: Date; to: Date }, plainBarSuppressed: boolean): RenderInstance {
    return {
      id: STANDUP_PATH,
      sourcePath: STANDUP_PATH,
      text: 'Standup',
      start: span.from,
      end: span.to,
      progress: 0,
      isVirtual: false,
      isCollapsed: false,
      dateStatus: 'complete',
      estimateMinutes: null,
      status: null,
      priority: null,
      isFetched: false,
      isTopLevelPlacement: false,
      plainBarSuppressed,
    };
  }

  function occurrenceDrawnOn(day: string, occurrenceDay: string): CalendarOccupancy {
    return {
      family: 'recurring-instance',
      itemId: makeCalendarItemId('recurring-instance', STANDUP_PATH, occurrenceDay),
      day,
      minutes: null,
      stateClass: 'next',
      occurrenceDay,
    };
  }

  function piecesDrawn(task: RenderInstance, occupancy: readonly CalendarOccupancy[]): readonly OccupancyPiece[] {
    const display = resolveOccupancyDisplay(task, occupancy);
    const span = display.envelope ?? { start: task.start!, end: task.end! };
    const render = occupancyRender(display.occupancyRuns ?? [], span.start, span.end, {
      snapshot: dayScale,
      seriesSpine: false,
    });
    return render?.kind === 'pieces' ? render.pieces : [];
  }

  it('should name an occurrence moved to another day by its own day', () => {
    const task = recurringTask({ from: new Date(2026, 2, 12), to: new Date(2026, 2, 12, 23, 59) }, true);

    const pieces = piecesDrawn(task, [occurrenceDrawnOn('2026-03-12', '2026-03-18')]);

    expect(pieces.map((piece) => [piece.day, piece.occurrenceDay])).toEqual([['2026-03-12', '2026-03-18']]);
  });

  it('should name no occurrence on the plain stretch of a recurring bar', () => {
    const task = recurringTask({ from: new Date(2026, 2, 1), to: new Date(2026, 2, 2, 23, 59) }, false);

    const pieces = piecesDrawn(task, [occurrenceDrawnOn('2026-03-04', '2026-03-04')]);

    expect(pieces.map((piece) => [piece.day, piece.occurrenceDay])).toEqual([
      ['2026-03-01', undefined],
      ['2026-03-04', '2026-03-04'],
    ]);
  });
});
