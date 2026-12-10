import { describe, expect, it } from '@jest/globals';
import type { BasesEntry, CachedMetadata } from 'obsidian';
import { BasesDataAdapter } from '../../src/bases/services/BasesDataAdapter';
import { readMatchedRow } from '../../src/datasource/noteCacheEntry';

const adapter = new BasesDataAdapter();
const NOTE_BAR_DATES = { startProperty: 'note.scheduled', endProperty: 'note.due' };

/** A note the Base still holds as `retained` while Obsidian's metadata cache already holds `current`. */
function noteChangedOutsideTheGrid(retained: Record<string, unknown>, current: Record<string, unknown>) {
  const entry = { file: { path: 'tasks/a.md' }, frontmatter: retained, getValue: () => null } as unknown as BasesEntry;
  const metadataCache = { getFileCache: () => ({ frontmatter: current }) as CachedMetadata };
  return { entry, metadataCache };
}

describe('A matched row read for the grid', () => {
  it("should read the bar's start as the note holds it now", () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid(
      { scheduled: '2026-03-08T10:30:00Z', hours: 2 },
      { scheduled: '2026-03-07T10:30:00Z', hours: 3 },
    );

    const row = readMatchedRow(entry, { metadataCache, mappings: NOTE_BAR_DATES });

    expect(adapter.extractValue(row, 'note.scheduled')).toBe('2026-03-07T10:30:00Z');
  });

  it('should read a property the bar does not use as the Base holds it, the version its formulas were computed from', () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid(
      { scheduled: '2026-03-08T10:30:00Z', hours: 2 },
      { scheduled: '2026-03-07T10:30:00Z', hours: 3 },
    );

    const row = readMatchedRow(entry, { metadataCache, mappings: NOTE_BAR_DATES });

    expect(adapter.extractValue(row, 'note.hours')).toBe(2);
  });
});
