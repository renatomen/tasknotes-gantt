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
  occurrenceDayOf,
  occurrenceDayUnderPointer,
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

describe('occurrenceDayUnderPointer — which occurrence a click landed on', () => {
  /** An element under the pointer whose nearest carrier of `attribute` holds `value`. */
  function elementInside(attribute: string, value: string): PointedNode {
    const piece = { getAttribute: (name: string) => (name === attribute ? value : null) };
    return { closest: (selector: string) => (selector === `[${attribute}]` ? piece : null) };
  }

  const outsideEveryOccurrence: PointedNode = { closest: () => null };

  it('should read the day of the occurrence under the pointer', () => {
    const piece = { day: '2026-03-11', stateClass: 'projected' };

    const underPointer = [elementInside(OCCURRENCE_DAY_ATTRIBUTE, occurrenceDayOf(piece) ?? '')];

    expect(occurrenceDayUnderPointer(underPointer)).toBe('2026-03-11');
  });

  it("should read the occurrence under the bar's label when the label covers it", () => {
    const underPointer = [outsideEveryOccurrence, elementInside(OCCURRENCE_DAY_ATTRIBUTE, '2026-03-11')];

    expect(occurrenceDayUnderPointer(underPointer)).toBe('2026-03-11');
  });

  it('should name no occurrence for the plain stretch of a recurring bar', () => {
    expect(occurrenceDayOf({ day: '2026-03-11', stateClass: PLAIN_OCCUPANCY_STATE })).toBeUndefined();
  });

  it('should name no occurrence for a click outside every occurrence', () => {
    expect(occurrenceDayUnderPointer([outsideEveryOccurrence])).toBeUndefined();
  });
});
