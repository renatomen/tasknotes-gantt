import { describe, expect, it } from '@jest/globals';
import { legendPositionForKey } from '../../src/bases/legendLayout';

describe('Moving the legend by keyboard', () => {
  it.each(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'])(
    '%s should move the legend to the other side, from either side',
    (key) => {
      const reached = [legendPositionForKey(key, 'right'), legendPositionForKey(key, 'bottom')];

      expect(reached).toEqual(['bottom', 'right']);
    },
  );

  it.each([
    ['Home', 'right'],
    ['End', 'bottom'],
  ])('%s should move the legend to the %s, from either side', (key, side) => {
    const reached = [legendPositionForKey(key, 'right'), legendPositionForKey(key, 'bottom')];

    expect(reached).toEqual([side, side]);
  });

  it.each([
    ['Enter', 'Enter'],
    ['Space', ' '],
  ])('%s should pick the side in focus', (_name, key) => {
    const reached = [legendPositionForKey(key, 'right'), legendPositionForKey(key, 'bottom')];

    expect(reached).toEqual(['right', 'bottom']);
  });

  it.each(['Tab', 'Escape', 'r'])('%s should be left to do what it does elsewhere', (key) => {
    expect(legendPositionForKey(key, 'right')).toBeNull();
  });
});
