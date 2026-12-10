/**
 * The notes a Gantt view's entry signature reads: each Bases entry's note as
 * Obsidian's metadata cache holds it now, never through the Bases value system.
 */

import { TFile } from 'obsidian';
import { readLiveNotesFromCache, type CachedNotesApp } from '../../src/bases/cachedNotes';
import type { SignatureEntry } from '../../src/bases/entrySignature';

interface CachedNote {
  frontmatter?: Record<string, unknown>;
  listItems?: Array<{ task?: string }>;
}

interface VaultContents {
  notes?: Record<string, CachedNote>;
  /** Files the vault holds that Obsidian has not indexed yet. */
  unindexed?: string[];
  folders?: string[];
}

function vaultWith({ notes = {}, unindexed = [], folders = [] }: VaultContents): CachedNotesApp {
  const fileAt = (path: string) => Object.assign(new TFile(), { path });
  return {
    vault: {
      getAbstractFileByPath: (path: string) => {
        if (typeof path !== 'string' || path === '') throw new TypeError('a lookup needs a path');
        if (folders.includes(path)) return { path };
        return path in notes || unindexed.includes(path) ? fileAt(path) : null;
      },
    },
    metadataCache: {
      getFileCache: (file: TFile) => notes[file.path] ?? null,
    },
  };
}

const noTaskNotes = null;
const entryAt = (path?: string): SignatureEntry => ({ file: path === undefined ? {} : { path } });

describe('readLiveNotesFromCache', () => {
  it("should read an entry's note frontmatter and checklist from the metadata cache", () => {
    const app = vaultWith({
      notes: { 'Plan.md': { frontmatter: { scheduled: '2026-03-01' }, listItems: [{ task: ' ' }] } },
    });
    const entry = entryAt('Plan.md');

    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    expect(notes.noteCacheOf(entry)).toEqual({
      frontmatter: { scheduled: '2026-03-01' },
      listItems: [{ task: ' ' }],
    });
  });

  it('should read the note as it stands when asked, not when the notes were read', () => {
    const plan: CachedNote = { frontmatter: { scheduled: '2026-03-01' } };
    const app = vaultWith({ notes: { 'Plan.md': plan } });
    const entry = entryAt('Plan.md');
    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    plan.frontmatter = { scheduled: '2026-03-09' };

    expect(notes.noteCacheOf(entry)?.frontmatter).toEqual({ scheduled: '2026-03-09' });
  });

  it('should read a note without frontmatter as having none', () => {
    const app = vaultWith({ notes: { 'Bare.md': {} } });
    const entry = entryAt('Bare.md');

    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    expect(notes.noteCacheOf(entry)?.frontmatter).toBeNull();
  });

  it('should read a note Obsidian has not indexed yet as having no frontmatter', () => {
    const app = vaultWith({ unindexed: ['New.md'] });
    const entry = entryAt('New.md');

    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    expect(notes.noteCacheOf(entry)?.frontmatter).toBeNull();
  });

  it('should read no note for an entry without a path', () => {
    const app = vaultWith({ notes: { 'Plan.md': { frontmatter: { scheduled: '2026-03-01' } } } });
    const entry = entryAt();

    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    expect(notes.noteCacheOf(entry)).toBeNull();
  });

  it('should read no note for an entry whose path is a folder', () => {
    const app = vaultWith({ folders: ['Projects'] });
    const entry = entryAt('Projects');

    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    expect(notes.noteCacheOf(entry)).toBeNull();
  });

  it('should read no note for an entry whose file no longer exists', () => {
    const app = vaultWith({});
    const entry = entryAt('Deleted.md');

    const notes = readLiveNotesFromCache(app, [entry], noTaskNotes);

    expect(notes.noteCacheOf(entry)).toBeNull();
  });

  it('should keep the entries the Base matched', () => {
    const app = vaultWith({ notes: { 'A.md': {}, 'B.md': {} } });
    const entries = [entryAt('A.md'), entryAt('B.md')];

    const notes = readLiveNotesFromCache(app, entries, noTaskNotes);

    expect(notes.entries).toEqual(entries);
  });

  it('should read no entries before the Base has matched any', () => {
    const app = vaultWith({});

    const notes = readLiveNotesFromCache(app, undefined, noTaskNotes);

    expect(notes.entries).toEqual([]);
  });

  it("should carry TaskNotes' vault time zone", () => {
    const taskNotes = { settings: { vaultTimeZone: 'Pacific/Pago_Pago' } };

    const notes = readLiveNotesFromCache(vaultWith({}), [], taskNotes);

    expect(notes.vaultTimeZone).toBe('Pacific/Pago_Pago');
  });

  it('should carry no vault time zone without TaskNotes', () => {
    const notes = readLiveNotesFromCache(vaultWith({}), [], noTaskNotes);

    expect(notes.vaultTimeZone).toBeUndefined();
  });
});
