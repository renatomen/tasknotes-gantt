import type { BasesEntry, CachedMetadata, MetadataCache } from 'obsidian';
import { asPropertyId, type BasesEntryLike } from '../bases/types/bases-entry';
import { noteFrontmatterKey } from './dateFieldMapping';
import type { FieldMappings } from './fieldMappings';

/**
 * A Bases entry whose note properties are read from Obsidian's metadata cache,
 * the note as it is now: the entry a Base retains can lag a write to the note.
 * Computed properties still come from the Base. Without a cache, the entry as is.
 */
export function readEntryThroughNoteCache(entry: BasesEntry, cache: CachedMetadata | null): BasesEntryLike {
  if (!cache) return entry;
  return {
    file: entry.file,
    frontmatter: cache.frontmatter ?? {},
    getValue: (property) => {
      const key = noteFrontmatterKey(property);
      return key === null ? entry.getValue(asPropertyId(property)) : { data: cache.frontmatter?.[key] ?? null };
    },
  } satisfies Required<Omit<BasesEntryLike, 'properties'>>;
}

/** Where a matched note's bar dates are read from, and the Base's view mappings that decide it. */
export interface MatchedNoteSnapshot {
  metadataCache: Pick<MetadataCache, 'getFileCache'>;
  mappings: Pick<FieldMappings, 'startProperty' | 'endProperty'>;
}

/**
 * The note a bar's dates are read from. When the Base computes either edge, both
 * edges come from the Base's own entry, so a computed edge and a note edge stay
 * one coherent snapshot; otherwise the note as Obsidian's metadata cache holds it.
 */
export function readBarDateSnapshot(entry: BasesEntry, snapshot: MatchedNoteSnapshot): BasesEntryLike {
  const { startProperty, endProperty } = snapshot.mappings;
  const computesABarDate = [startProperty, endProperty].some((property) => property?.startsWith('formula.'));
  return computesABarDate ? entry : readEntryThroughNoteCache(entry, snapshot.metadataCache.getFileCache(entry.file));
}
