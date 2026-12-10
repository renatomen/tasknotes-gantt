import { describe, expect, it } from '@jest/globals';
import { carriesUtcOffset } from '../../src/datasource/dateValue';

describe('Which written dates name their own UTC offset', () => {
  it.each([
    '2026-03-08T10:30:00Z',
    '2026-03-08T00:00:00Z',
    '2026-03-08T10:30+02:00',
    '2026-03-08T10:30:00-00:00',
    '2026-03-08T10:30:00.250-0800',
    '2026-03-08 10:30:00Z',
    '2026-03-08 23:30+13:00',
    '2026-03-08t10:30:00z',
    '2026-03-08 10:30:00 +00:00',
  ])('should read %s as a time with its own offset', (written) => {
    expect(carriesUtcOffset(written)).toBe(true);
  });

  it.each(['2026-03-08', '2026-03-08T10:30', '2026-03-08 10:30:00', '2026-03-08T10:30:00 Z', 'tomorrow', 1789057800000, null])(
    'should not read %p as a time with its own offset',
    (written) => {
      expect(carriesUtcOffset(written)).toBe(false);
    },
  );
});
