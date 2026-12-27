import { describe, expect, test } from 'vitest';
import { openLegend } from './legendDsl';

describe('Placement of the legend', () => {
  test.each([
    ['right', ['Right (chosen)', 'Bottom']],
    ['bottom', ['Right', 'Bottom (chosen)']],
  ] as const)('a legend at the %s should offer both sides, with its own chosen', async (side, sides) => {
    const legend = await openLegend({ at: side });

    expect(legend.sidesOffered()).toEqual(sides);
  });

  test('a legend should move to the side the user picks', async () => {
    const legend = await openLegend({ at: 'right' });

    await legend.pick('bottom');

    expect(legend.place()).toBe('bottom');
  });

  test.each([
    ['right', 'bottom'],
    ['bottom', 'right'],
  ] as const)('an arrow key should move a legend at the %s to the %s', async (side, otherSide) => {
    const legend = await openLegend({ at: side });

    await legend.pressOnChosenSide('ArrowDown');

    expect(legend.place()).toBe(otherSide);
  });

  test('the focus should go with a legend that a key moved, ready for the next key', async () => {
    const legend = await openLegend({ at: 'right' });

    await legend.pressOnChosenSide('ArrowDown');

    expect(legend.inFocus()).toBe('Bottom');
  });

  test('Tab should lead on from the sides to closing the legend', async () => {
    const legend = await openLegend({ at: 'right' });

    await legend.pressOnChosenSide('Tab');

    expect(legend.inFocus()).toBe('Close legend');
  });

  test('a legend that covers the chart should offer the way back instead of a side', async () => {
    const legend = await openLegend({ at: 'full' });

    expect(legend.controls()).toEqual(['Return to Gantt']);
  });

  test.each([
    ['right', ['Right', 'Bottom', 'Close']],
    ['bottom', ['Right', 'Bottom', 'Close']],
    ['full', ['Return']],
  ] as const)('a legend at "%s" should show on each control what it does', async (place, captions) => {
    const legend = await openLegend({ at: place });

    expect(legend.captions()).toEqual(captions);
  });

  test.each([
    ['right', 'Legend entries, vertical scrolling'],
    ['bottom', 'Legend entries, horizontal and vertical scrolling'],
    ['full', 'Legend entries'],
  ] as const)('a legend at "%s" should tell a screen reader how its entries scroll', async (place, name) => {
    const legend = await openLegend({ at: place });

    expect(legend.entriesAnnouncedAs()).toBe(name);
  });
});
