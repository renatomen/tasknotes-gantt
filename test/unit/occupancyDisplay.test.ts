/**
 * Occupancy-display pure-module tests: piece-level click routing for the
 * occupancy runs the `BarContent` occupancy branch renders. The envelope and
 * run shaping are pinned at the ganttSync seam (ganttSyncOccupancy.test.ts),
 * where they compose with the SVAR task build.
 */

import { describe, it, expect } from '@jest/globals';
import {
  OCCURRENCE_DAY_ATTRIBUTE,
  PLAIN_OCCUPANCY_STATE,
  type PointedNode,
  occupancyPieceTitle,
  occurrenceDayAt,
  occurrenceDayOf,
  resolveOccupancyActivationPath,
} from '../../src/bases/occupancyDisplay';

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

  /** A bar in a window of its own, whose window lists `underPointer` (top first) at every point. */
  function barInItsWindow(ownElements: readonly PointedNode[], underPointer: readonly PointedNode[] = ownElements) {
    return {
      ownerDocument: { elementsFromPoint: () => underPointer },
      contains: (node: PointedNode) => ownElements.includes(node),
    };
  }

  it('should read the day of the occurrence right-clicked in its own window', () => {
    const piece = { day: '2026-03-11', stateClass: 'projected' };

    const bar = barInItsWindow([elementInside(occurrenceDayOf(piece))]);

    expect(occurrenceDayAt(bar, 120, 40)).toBe('2026-03-11');
  });

  it("should read the occurrence under the bar's label when the label covers it", () => {
    const bar = barInItsWindow([elementInside(), elementInside('2026-03-11')]);

    expect(occurrenceDayAt(bar, 120, 40)).toBe('2026-03-11');
  });

  it('should ignore an occurrence of another bar under the pointer', () => {
    const label = elementInside();

    const bar = barInItsWindow([label], [label, elementInside('2026-03-11')]);

    expect(occurrenceDayAt(bar, 120, 40)).toBeUndefined();
  });

  it('should name no occurrence for the plain stretch of a recurring bar', () => {
    expect(occurrenceDayOf({ day: '2026-03-11', stateClass: PLAIN_OCCUPANCY_STATE })).toBeUndefined();
  });

  it('should name no occurrence for a click outside every occurrence', () => {
    expect(occurrenceDayAt(barInItsWindow([elementInside()]), 120, 40)).toBeUndefined();
  });
});
