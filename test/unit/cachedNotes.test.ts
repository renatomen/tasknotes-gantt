/**
 * The notes a Gantt view's entry signature reads: each Bases entry's note as
 * Obsidian's metadata cache holds it now, never through the Bases value system.
 */

import { TFile } from 'obsidian';
import { readCachedNotes, type CachedNotesApp } from '../../src/bases/cachedNotes';
import type { SignatureEntry } from '../../src/bases/entrySignature';

interface CachedNote {
  frontmatter?: Record<string, unknown>;
  listItems?: Array<{ task?: string }>;
}

function vaultWith(notes: Record<string, CachedNote>, folders: string[] = []): CachedNotesApp {
  const fileAt = (path: string) => Object.assign(new TFile(), { path });
  return {
    vault: {
      getAbstractFileByPath: (path: string) => {
        if (folders.includes(path)) return { path };
        return path in notes ? fileAt(path) : null;
      },
    },
    metadataCache: {
      getFileCache: (file: TFile) => notes[file.path] ?? null,
    },
  };
}

const entryAt = (path?: string): SignatureEntry => ({ file: path === undefined ? {} : { path } });

describe('readCachedNotes', () => {
  it("should read an entry's note frontmatter and checklist from the metadata cache", () => {
    const app = vaultWith({
      'Plan.md': { frontmatter: { scheduled: '2026-03-01' }, listItems: [{ task: ' ' }] },
    });
    const entry = entryAt('Plan.md');

    const notes = readCachedNotes(app, [entry], 'UTC');

    expect(notes.noteCacheOf(entry)).toEqual({
      frontmatter: { scheduled: '2026-03-01' },
      listItems: [{ task: ' ' }],
    });
  });

  it('should read a note without frontmatter as having none', () => {
    const app = vaultWith({ 'Bare.md': {} });
    const entry = entryAt('Bare.md');

    const notes = readCachedNotes(app, [entry], 'UTC');

    expect(notes.noteCacheOf(entry)?.frontmatter).toBeNull();
  });

  it('should read no note for an entry without a path', () => {
    const app = vaultWith({ 'Plan.md': { frontmatter: { scheduled: '2026-03-01' } } });
    const entry = entryAt();

    const notes = readCachedNotes(app, [entry], 'UTC');

    expect(notes.noteCacheOf(entry)).toBeNull();
  });

  it('should read no note for an entry whose path is a folder', () => {
    const app = vaultWith({}, ['Projects']);
    const entry = entryAt('Projects');

    const notes = readCachedNotes(app, [entry], 'UTC');

    expect(notes.noteCacheOf(entry)).toBeNull();
  });

  it('should read no note for an entry whose file no longer exists', () => {
    const app = vaultWith({});
    const entry = entryAt('Deleted.md');

    const notes = readCachedNotes(app, [entry], 'UTC');

    expect(notes.noteCacheOf(entry)).toBeNull();
  });

  it('should keep the entries the Base matched', () => {
    const app = vaultWith({ 'A.md': {}, 'B.md': {} });
    const entries = [entryAt('A.md'), entryAt('B.md')];

    const notes = readCachedNotes(app, entries, 'UTC');

    expect(notes.entries).toEqual(entries);
  });

  it("should carry the vault's time zone", () => {
    const app = vaultWith({});

    const notes = readCachedNotes(app, [], 'Pacific/Pago_Pago');

    expect(notes.vaultTimeZone).toBe('Pacific/Pago_Pago');
  });
});
