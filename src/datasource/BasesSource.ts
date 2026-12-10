/**
 * BasesSource — read-only `DataSource` over an Obsidian Bases query result.
 *
 * Wraps the existing Bases extraction layer ({@link BasesDataAdapter}) behind
 * the capability-typed {@link DataSource} contract. It produces raw
 * {@link SourceTask} values (native `Date`/`number`/`string`/`null` — never
 * formatted strings, per `.augment/rules/data-formatting-separation.md`) and
 * resolves raw parent references (wikilinks, markdown links, paths) to vault
 * paths in the same namespace as `SourceTask.path`, so the instance-expansion
 * layer can map a child to its parent unambiguously.
 *
 * Bases has no dependency model, so {@link BasesSource.getDependencies} always
 * returns `[]` and `capabilities.write` is hardcoded to `false` — read-only is
 * expressed structurally by the absence of `mutate`/`deleteTask`.
 *
 * @module datasource/BasesSource
 */

import type { App, BasesEntry, CachedMetadata } from 'obsidian';
import type { FieldMappings } from './fieldMappings';
import { BasesDataAdapter } from '../bases/services/BasesDataAdapter';
import { checklistProgressPercent } from '../bases/checklistProgress';
import { bareProperty, noteFrontmatterKey } from './dateFieldMapping';
import { coerceEstimateMinutes } from './noteEstimate';
import { asPropertyId, type BasesEntryLike } from '../bases/types/bases-entry';
import { onVaultClock, readAppVaultTimeZone } from './vaultTimeZone';
import { carriesUtcOffset } from './dateValue';
import type {
  DataSource,
  DataSourceCapabilities,
  SourceDependency,
  SourceTask,
} from './types';

/**
 * Read-only data source backed by an Obsidian Bases query result.
 */
export class BasesSource implements DataSource {
  /** Bases is read-only: the single source of read-only truth (R5). */
  public readonly capabilities: DataSourceCapabilities = { write: false };

  private readonly app: App;
  private readonly entries: BasesEntry[];
  private readonly mappings: FieldMappings;
  private readonly adapter: BasesDataAdapter;

  /**
   * @param app - Obsidian app, used for current note data and parent resolution.
   * @param entries - Bases query entries (e.g. `basesView.data.data`).
   * @param mappings - Property→field mapping configuration.
   */
  constructor(app: App, entries: BasesEntry[], mappings: FieldMappings) {
    this.app = app;
    this.entries = entries;
    this.mappings = mappings;
    this.adapter = new BasesDataAdapter();
  }

  /**
   * List all source tasks with raw values and resolved parent paths.
   *
   * Uses the existing two-tier extraction discipline: cheap frontmatter/file
   * access via {@link BasesDataAdapter}, no expensive bulk `getValue` calls.
   */
  public async getTasks(): Promise<SourceTask[]> {
    const vaultTimeZone = readAppVaultTimeZone(this.app);
    return this.entries.map((entry) => this.toSourceTask(entry, vaultTimeZone));
  }

  /**
   * Bases has no dependency model, so there are never any dependency edges.
   *
   * @param _path - Ignored; present to satisfy the {@link DataSource} contract.
   */
  public async getDependencies(_path: string): Promise<SourceDependency[]> {
    return [];
  }

  /**
   * A bar date as the note wrote it. A time that names its own offset is an
   * instant, so it lands on TaskNotes' vault day, as TaskNotes' calendar puts
   * it; dates, floating times and computed values keep their local day.
   */
  private extractBarDate(values: BasesEntryLike, property: string, vaultTimeZone: string | undefined): Date | null {
    const date = this.adapter.extractDate(values, property);
    if (date === null || vaultTimeZone === undefined || noteFrontmatterKey(property) === null) return date;
    return carriesUtcOffset(this.adapter.extractValue(values, property)) ? onVaultClock(date, vaultTimeZone) : date;
  }

  /**
   * Convert a single Bases entry into a raw {@link SourceTask}.
   */
  private toSourceTask(entry: BasesEntry, vaultTimeZone: string | undefined): SourceTask {
    const path = entry.file.path;
    const cache = this.app.metadataCache.getFileCache(entry.file);
    // The refresh fingerprint reads this cache; retained query entries can lag a write.
    const values: BasesEntryLike = cache ? {
      file: entry.file,
      frontmatter: cache.frontmatter ?? {},
      getValue: property => {
        const key = noteFrontmatterKey(property);
        return key === null ? entry.getValue(asPropertyId(property)) : { data: cache.frontmatter?.[key] ?? null };
      },
    } satisfies Required<Omit<BasesEntryLike, 'properties'>> : entry;
    const hasComputedDate = [this.mappings.startProperty, this.mappings.endProperty]
      .some(property => property?.startsWith('formula.'));
    const dateValues = hasComputedDate ? entry : values;

    return {
      path,
      text: this.adapter.extractText(values, this.mappings.textProperty),
      start: this.extractBarDate(dateValues, this.mappings.startProperty, vaultTimeZone),
      end: this.extractBarDate(dateValues, this.mappings.endProperty, vaultTimeZone),
      progress:
        this.mappings.progressMode === 'tasknotes'
          ? this.computeChecklistProgress(cache)
          : this.adapter.extractProgress(values, this.mappings.progressProperty),
      estimate: this.extractEstimateMinutes(cache),
      status: this.adapter.extractOptionalString(values, this.mappings.statusProperty),
      // Priority value comes from the mapped Base property. The color palette still
      // comes from the TaskNotes companion (getPriorityColors); a value with no
      // palette entry simply gets no color. Unmapped → null.
      priority: this.adapter.extractOptionalString(values, this.mappings.priorityProperty),
      parents: this.resolveParents(values),
    };
  }

  /**
   * Compute the note's checklist progress (0–100), mirroring the value TaskNotes
   * shows on its task card: `round(completed / total * 100)` over **top-level**
   * markdown checklist items (`- [ ]` / `- [x]`), excluding nested items. Returns
   * `null` when the note has no checklist items (→ the bar renders 0 via
   * `ganttSync`'s `progress ?? 0`).
   *
   * Read cache-safely from `metadataCache.getFileCache(...).listItems` — the same
   * source data TaskNotes uses — with no `entry.getValue` call (which would re-poke
   * the #161 refresh storm). Lives here rather than on `BasesDataAdapter` because
   * that adapter is constructed without an `App`/`metadataCache` (KTD1).
   */
  private computeChecklistProgress(cache: CachedMetadata | null): number | null {
    return checklistProgressPercent(cache?.listItems);
  }

  /**
   * Read the note's Time Estimate (minutes) from its frontmatter, or `null`
   * (U4/R4). `mappings.timeEstimateProperty` is the effective read key resolved by
   * the controller (the view "Time Estimate" property, else TaskNotes' configured
   * `timeEstimate` field, note-prefixed). Read cache-safely from frontmatter (no
   * `entry.getValue`), mirroring {@link computeChecklistProgress}; a non-frontmatter
   * (`formula.*`) mapping bares to `undefined` and yields `null` (falls back to the
   * Default duration).
   */
  private extractEstimateMinutes(cache: CachedMetadata | null): number | null {
    const bareKey = bareProperty(this.mappings.timeEstimateProperty);
    if (!bareKey) return null;
    return coerceEstimateMinutes(cache?.frontmatter?.[bareKey]);
  }

  /**
   * Extract raw parent references and resolve each to a vault path.
   *
   * `BasesDataAdapter.extractParents` returns *raw* references (wikilinks,
   * markdown links, relative paths); the `DataSource` contract requires
   * `parents` to be resolved vault paths in the same namespace as `path`.
   * References that do not resolve to a vault file are dropped.
   */
  private resolveParents(entry: BasesEntryLike): string[] {
    const parentProperty = this.mappings.parentProperty;
    if (!parentProperty) {
      return [];
    }

    const rawRefs = this.adapter.extractParents(entry, parentProperty);
    const sourcePath = entry.file.path;
    const resolved: string[] = [];

    for (const ref of rawRefs) {
      const path = this.resolveParentLink(ref, sourcePath);
      if (path !== null) {
        resolved.push(path);
      }
    }

    return resolved;
  }

  /**
   * Resolve a parent link reference to an actual vault path.
   *
   * Handles wikilinks `[[Page]]`/`[[Page|alias]]`, markdown links
   * `[text](path)`, and direct paths, via `metadataCache.getFirstLinkpathDest`
   * — mirroring the shared `resolveParentLink` resolver.
   *
   * @param parentRef - The raw parent reference string.
   * @param sourcePath - The path of the note containing the reference (for
   *   relative-path resolution).
   * @returns The resolved vault path, or `null` if not resolvable.
   */
  private resolveParentLink(parentRef: string, sourcePath: string): string | null {
    if (!parentRef) {
      return null;
    }

    const trimmed = parentRef.trim();

    // Extract link path from wikilink format [[path]] or [[path|alias]]
    let linkPath = trimmed;
    if (trimmed.startsWith('[[') && trimmed.endsWith(']]')) {
      const inner = trimmed.slice(2, -2).trim();
      const pipeIndex = inner.indexOf('|');
      linkPath = pipeIndex !== -1 ? inner.substring(0, pipeIndex) : inner;
    }
    // Extract from markdown link format [text](path)
    else {
      const mdMatch = /^\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
      if (mdMatch?.[2]) {
        linkPath = mdMatch[2].trim();
      }
    }

    // Resolve via Obsidian's metadata cache (handles relative paths, aliases).
    const resolvedFile = this.app.metadataCache.getFirstLinkpathDest(linkPath, sourcePath);
    if (resolvedFile) {
      return resolvedFile.path;
    }

    // Fall back to treating an unmodified value as a direct vault path.
    if (linkPath === trimmed && this.app.vault.getAbstractFileByPath(trimmed)) {
      return trimmed;
    }

    return null;
  }
}
