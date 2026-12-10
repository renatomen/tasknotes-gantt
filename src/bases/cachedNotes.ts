/**
 * The notes a Gantt view's entry signature reads, as Obsidian's metadata cache
 * holds them now. Read straight from the cache, never through the Bases value
 * system, which would re-poke the re-notify storm the signature exists to stop.
 *
 * @module bases/cachedNotes
 */

import { TFile } from 'obsidian';
import type { ChecklistItemLike } from './checklistProgress';
import type { NotesAsRead, SignatureEntry } from './entrySignature';

/** The slice of Obsidian's app the notes are read from; the real `App` satisfies it. */
export interface CachedNotesApp {
  vault: { getAbstractFileByPath(path: string): unknown };
  metadataCache: {
    getFileCache(file: TFile): {
      frontmatter?: Record<string, unknown>;
      listItems?: ReadonlyArray<ChecklistItemLike>;
    } | null;
  };
}

export function readCachedNotes(
  app: CachedNotesApp,
  entries: ReadonlyArray<SignatureEntry>,
  vaultTimeZone: string | undefined,
): NotesAsRead {
  return {
    entries,
    noteCacheOf: (entry) => {
      const path = entry.file?.path;
      if (!path) return null;
      const file = app.vault.getAbstractFileByPath(path);
      if (!(file instanceof TFile)) return null;
      const cache = app.metadataCache.getFileCache(file);
      return { frontmatter: cache?.frontmatter ?? null, listItems: cache?.listItems };
    },
    vaultTimeZone,
  };
}
