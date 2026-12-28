/**
 * What the floating full-screen button offers. The state behind it lives in
 * {@link import('./maximizeController').createMaximizeController}.
 *
 * @module bases/fullScreenButton
 */

/** What the full-screen button says, and its Lucide icon. */
export interface FullScreenButton {
  label: string;
  icon: string;
}

/**
 * The button for the current state. It says "full screen", although the Gantt
 * fills the Obsidian window and not the whole display.
 */
export function describeFullScreenButton({ inFullScreen }: { inFullScreen: boolean }): FullScreenButton {
  return inFullScreen
    ? { label: 'Exit full screen', icon: 'minimize' }
    : { label: 'Full screen', icon: 'maximize' };
}
