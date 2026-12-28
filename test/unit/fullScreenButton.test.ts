import { describe, it, expect } from '@jest/globals';
import { describeFullScreenButton } from '../../src/bases/fullScreenButton';

describe('describeFullScreenButton', () => {
  it('should offer full screen while the Gantt is in its tab', () => {
    expect(describeFullScreenButton({ inFullScreen: false })).toEqual({
      label: 'Full screen',
      icon: 'maximize',
    });
  });

  it('should offer to leave full screen while the Gantt is in it', () => {
    expect(describeFullScreenButton({ inFullScreen: true })).toEqual({
      label: 'Exit full screen',
      icon: 'minimize',
    });
  });
});
