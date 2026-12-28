/* global Event, EventTarget */
/**
 * Keeps a press on a part of a bar from dragging the bar.
 *
 * @module bases/barDragGuard
 */

/** SVAR starts a bar drag from pointer, mouse and touch alike. */
const DRAG_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'touchmove'] as const;

/**
 * Swallow the events that start a drag, so pressing `part` (an occurrence or the
 * override dot) can never move the bar's dates. Clicks still bubble, so
 * selection, hover tooltips and opening the note keep working.
 *
 * @returns a teardown that lets drags through again.
 */
export function stopDragEvents(part: EventTarget): () => void {
  const stop = (event: Event): void => event.stopPropagation();
  for (const name of DRAG_EVENTS) part.addEventListener(name, stop);
  return () => {
    for (const name of DRAG_EVENTS) part.removeEventListener(name, stop);
  };
}
