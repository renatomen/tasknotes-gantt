import { describe, expect, it } from '@jest/globals';
import { toggleWorkingDay } from '../../src/editor/workingPatternModel';

describe('the working days a pattern can have', () => {
  it('should add a day in the order of the week', () => {
    expect(toggleWorkingDay(['MO', 'FR'], 'WE')).toEqual(['MO', 'WE', 'FR']);
  });

  it('should drop a day that is already working', () => {
    expect(toggleWorkingDay(['MO', 'WE', 'FR'], 'WE')).toEqual(['MO', 'FR']);
  });

  it('should refuse to drop the only working day', () => {
    expect(toggleWorkingDay(['WE'], 'WE')).toBeNull();
  });

  it('should refuse to drop the only working day when a rule names it twice', () => {
    expect(toggleWorkingDay(['WE', 'WE'], 'WE')).toBeNull();
  });
});
