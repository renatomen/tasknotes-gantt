/* global Event, EventTarget */
import { describe, expect, it } from '@jest/globals';
import { stopDragEvents } from '../../src/bases/barDragGuard';

/** Whether an event at a guarded part of a bar still reaches the bar. */
function reachesTheBar(part: EventTarget, happening: string): boolean {
  const event = new Event(happening, { bubbles: true });
  part.dispatchEvent(event);
  return !event.cancelBubble;
}

describe('stopDragEvents', () => {
  it.each(['pointerdown', 'mousedown', 'touchstart', 'touchmove'])(
    'should keep the start of a drag from the bar: %s',
    (startOfDrag) => {
      const part = new EventTarget();

      stopDragEvents(part);

      expect(reachesTheBar(part, startOfDrag)).toBe(false);
    },
  );

  it('should let a click through, so the row can still be selected and opened', () => {
    const part = new EventTarget();

    stopDragEvents(part);

    expect(reachesTheBar(part, 'click')).toBe(true);
  });

  it('should let drags through again once the guard is taken away', () => {
    const part = new EventTarget();

    stopDragEvents(part)();

    expect(reachesTheBar(part, 'pointerdown')).toBe(true);
  });
});
