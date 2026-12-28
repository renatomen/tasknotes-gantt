import { describe, expect, it } from '@jest/globals';
import {
  toggleWorkingDay,
  wholeInterval,
  wholeMonthDay,
} from '../../src/editor/workingPatternModel';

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

describe('how often a pattern can repeat', () => {
  it.each([
    { entered: 2, interval: 2, why: 'a whole number stays as it is' },
    { entered: 2.4, interval: 2, why: 'a fraction below the half is rounded down' },
    { entered: 2.6, interval: 3, why: 'a fraction above the half is rounded up' },
    { entered: 0, interval: 1, why: 'it repeats every period at the most often' },
    { entered: 1000, interval: 999, why: 'it repeats every 999 periods at the least often' },
    { entered: null, interval: 1, why: 'an empty field means every period' },
  ])('should repeat every $interval for $entered, because $why', ({ entered, interval }) => {
    expect(wholeInterval(entered)).toBe(interval);
  });
});

describe('the day of the month a pattern can fall on', () => {
  it.each([
    { entered: 15, day: 15, why: 'a day that a month has stays as it is' },
    { entered: 14.4, day: 14, why: 'a fraction below the half is rounded down' },
    { entered: 14.6, day: 15, why: 'a fraction above the half is rounded up' },
    { entered: 0, day: 1, why: 'a month starts on day 1' },
    { entered: 32, day: 31, why: 'no month is longer than 31 days' },
    { entered: null, day: 1, why: 'an empty field means the first day' },
  ])('should fall on day $day for $entered, because $why', ({ entered, day }) => {
    expect(wholeMonthDay(entered)).toBe(day);
  });
});
