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

  it("should read the bar's end as the note holds it now", () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid(
      { due: '2026-03-08T10:30:00Z' },
      { due: '2026-03-07T10:30:00Z' },
    );

    const row = readMatchedRow(entry, { metadataCache, mappings: NOTE_BAR_DATES });

    expect(adapter.extractValue(row, 'note.due')).toBe('2026-03-07T10:30:00Z');
  });

  it("should show no start for a bar whose start was just removed from the note, though the Base still holds it", () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid({ scheduled: '2026-03-08T10:30:00Z' }, {});

    const row = readMatchedRow(entry, { metadataCache, mappings: NOTE_BAR_DATES });

    expect(adapter.extractValue(row, 'note.scheduled')).toBeNull();
  });

  it("should leave the Base's own copy of the note as the Base holds it", () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid(
      { scheduled: '2026-03-08T10:30:00Z' },
      { scheduled: '2026-03-07T10:30:00Z' },
    );

    readMatchedRow(entry, { metadataCache, mappings: NOTE_BAR_DATES });

    expect(adapter.extractValue(entry, 'note.scheduled')).toBe('2026-03-08T10:30:00Z');
  });

  it('should read a bar start mapped to a property named __proto__ as the note holds it now', () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid({}, JSON.parse('{"__proto__": "2026-03-07"}'));

    const row = readMatchedRow(entry, { metadataCache, mappings: { startProperty: 'note.__proto__', endProperty: 'note.due' } });

    expect(adapter.extractValue(row, 'note.__proto__')).toBe('2026-03-07');
  });

  it('should show no start for a bar mapped to a property named __proto__ once the note no longer holds it', () => {
    const { entry, metadataCache } = noteChangedOutsideTheGrid(JSON.parse('{"__proto__": "2026-03-07"}'), {});

    const row = readMatchedRow(entry, { metadataCache, mappings: { startProperty: 'note.__proto__', endProperty: 'note.due' } });

    expect(adapter.extractValue(row, 'note.__proto__')).toBeNull();
  });
});
