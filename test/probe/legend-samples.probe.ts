import { describe, expect, test } from 'vitest';
import { openLegend } from './legendDsl';

describe('Samples in the legend', () => {
  test('only the estimate override should be drawn with a dot in its corner', async () => {
    const legend = await openLegend({ at: 'right' });

    expect(legend.entriesDrawnWithCornerDot()).toEqual(['Estimate override']);
  });
});
