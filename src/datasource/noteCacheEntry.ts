import type { BasesEntry, CachedMetadata } from 'obsidian';
import { asPropertyId, type BasesEntryLike } from '../bases/types/bases-entry';
import { noteFrontmatterKey } from './dateFieldMapping';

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
