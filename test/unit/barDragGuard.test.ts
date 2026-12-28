/* global Event, EventTarget */
import { describe, expect, it } from '@jest/globals';
import { stopDragEvents } from '../../src/bases/barDragGuard';

/** What starts or carries on a drag of a bar, by pointer, mouse or finger. */
const DRAGS = ['pointerdown', 'mousedown', 'touchstart', 'touchmove'];

/** Whether an event at a guarded part of a bar still reaches the bar. */
function reachesTheBar(part: EventTarget, happening: string): boolean {
  const event = new Event(happening, { bubbles: true });
  part.dispatchEvent(event);
  return !event.cancelBubble;
}

describe('stopDragEvents', () => {
  it.each(DRAGS)('should keep a drag that starts on a part of the bar from the bar: %s', (drag) => {
    const part = new EventTarget();

    stopDragEvents(part);

    expect(reachesTheBar(part, drag)).toBe(false);
  });

  it('should let a click through, so the row can still be selected and opened', () => {
    const part = new EventTarget();

    stopDragEvents(part);

    expect(reachesTheBar(part, 'click')).toBe(true);
  });

  it.each(DRAGS)('should let a drag through again once the guard is taken away: %s', (drag) => {
    const part = new EventTarget();

    stopDragEvents(part)();

    expect(reachesTheBar(part, drag)).toBe(true);
  });
});
