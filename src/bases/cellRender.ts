/**
 * Per-cell render descriptors for the Gantt grid.
 *
 * A {@link CellRender} tells {@link import('./PropertyCell.svelte')} how to draw
 * a cell: either plain `text` (the conventional formatter's output, for
 * dates/numbers/booleans) or a `markdown` `source` string fed to Obsidian's
 * `MarkdownRenderer` (for wikilinks, tag pills, emphasis, lists).
 *
 * Descriptors are computed at `GanttData` assembly time in a single extraction
 * pass that also yields the type-tagged {@link TypedValue} map (kept for the
 * diff-sync fingerprint). Critically, the markdown `source` is built from the
 * **raw** extracted value — the classified `TypedValue` for a link keeps only
 * display text, which `MarkdownRenderer` could not turn back into a link.
 *
 * Pure and dependency-free: the render-type decision is injected as a callback
 * so this stays unit-testable without Obsidian or TaskNotes.
 *
 * @module bases/cellRender
 */

import type { Branded } from '../brandedValue';
import type { PaletteGlyph } from '../datasource/types';
import { paletteGlyphKey } from '../datasource/taskNotesIconState';
import type { BasesEntry, CachedMetadata } from 'obsidian';
import { readEntryThroughNoteCache } from '../datasource/noteCacheEntry';
import { placeNoteDateOnVaultDay } from '../datasource/vaultTimeZone';
import { buildCellMarkdownSource } from './cellMarkdownSource';
import type { CellRenderType } from './cellRenderType';
import { formatPropertyValue } from './propertyFormat';
import {
  classifyTypedValue,
  type PropertyExtractor,
  type TypedValue,
  type TypedValueKind,
  type FetchedFileMeta,
} from './propertyValues';

/**
 * A status or priority mark drawn before a mapped cell's value. A configured
 * icon wins over the glyph. Absent on every other column, and on releases
 * whose palette entries carry no glyph.
 */
export type CellPaletteMark =
  | { kind: 'configured'; iconName: string; color: string }
  | { kind: 'glyph'; glyph: PaletteGlyph; color: string };

/** How a grid cell renders: conventional text, or a markdown source string. */
export type CellRender =
  | { mode: 'text'; text: string; storedText?: string; paletteMark?: CellPaletteMark }
  | { mode: 'markdown'; source: string; storedText?: string; paletteMark?: CellPaletteMark };

/** Resolve a column's render directive from its id and classified value kind. */
export type ResolveRenderType = (propId: string, valueKind: TypedValueKind) => CellRenderType;

/** The paired output of one extraction pass: display descriptors + typed values. */
interface CellDataFields {
  /** `sourcePath → { propId: CellRender }` — drives cell rendering. */
  cellRenders: Map<string, Record<string, CellRender>>;
  /** `sourcePath → { propId: TypedValue }` — kept for the diff-sync fingerprint. */
  propertyValues: Map<string, Record<string, TypedValue>>;
  /**
   * The display locale every date in {@link cellRenders} was formatted with —
   * the pass's own locale, carried out on its result rather than published
   * separately. The render contract republishes this value, so only one locale
   * exists in a pass and no second one can disagree with it: formatting in one
   * locale while publishing another leaves the date editor rejecting valid
   * local input, and passes every gate.
   */
  dateLocale: string;
}

/**
 * One assembly pass's cell data. Branded so it can only come from
 * {@link buildCellData}: a caller that assembled the maps and a locale itself
 * would re-create the very pair the carried locale exists to remove.
 */
export type CellData = Branded<CellDataFields, 'cellRender.cellData'>;

/**
 * The single mint for {@link CellData}. Taking the unbranded shape as a
 * parameter is what keeps the literal completeness-checked: casting an object
 * literal straight to a branded type would not catch a missing field, so one
 * added to {@link CellDataFields} could be dropped at a single return site with
 * no diagnostic.
 */
function toCellData(fields: CellDataFields): CellData {
  return fields as CellData;
}

/**
 * Build one cell's render descriptor from its raw value, classified value, and
 * resolved render type. A markdown descriptor whose source is empty degrades to
 * an empty text cell (nothing to render, and MarkdownRenderer on `''` is noise).
 */
/**
 * Wrap a bare link path as a wikilink so it renders clickable. A link value can
 * arrive as an already-formed `[[...]]` (frontmatter) or as a bare path like
 * `folder/Note.md` (a computed/FileValue column unwrapped to its path). Applied
 * to both scalar `link` values and each item of a `list` (a `ListValue<FileValue>`
 * classifies as `list`): only `.md` paths are wrapped, so plain-text list items
 * are left untouched.
 */
function toWikilinkSource(raw: unknown): unknown {
  const wrapOne = (item: unknown): unknown => {
    if (typeof item !== 'string') return item;
    const trimmed = item.trim();
    if (trimmed === '' || trimmed.startsWith('[[')) return item;
    return trimmed.endsWith('.md') ? `[[${trimmed}]]` : item;
  };
  return Array.isArray(raw) ? raw.map(wrapOne) : wrapOne(raw);
}

export function buildCellRender(
  rawValue: unknown,
  typedValue: TypedValue,
  renderType: CellRenderType,
  dateLocale: string,
): CellRender {
  if (renderType.display === 'markdown') {
    // A link (scalar or list item) may be a bare path (computed column) — wrap it
    // so it stays clickable; plain-text list items are left untouched.
    const rawForSource =
      typedValue.kind === 'link' || typedValue.kind === 'list'
        ? toWikilinkSource(rawValue)
        : rawValue;
    const source = buildCellMarkdownSource(rawForSource, renderType);
    return source === '' ? { mode: 'text', text: '' } : { mode: 'markdown', source };
  }
  return { mode: 'text', text: formatPropertyValue(typedValue, dateLocale) };
}

/** The shared per-pass inputs of a cell-data build (beyond the entries/columns). */
export interface CellDataContext {
  extractor: PropertyExtractor;
  resolveRenderType: ResolveRenderType;
  /** The display locale snapshot for this data-assembly pass (dates in text cells). */
  dateLocale: string;
  /** TaskNotes' vault time zone, or `undefined` without one: offset-carrying note dates drawn as dates show on its day. */
  vaultTimeZone: string | undefined;
}

/**
 * Extract, classify, and build render descriptors for the visible columns in a
 * single pass over `entries`. Returns both the render descriptors and the
 * type-tagged values (the latter still feeds the fingerprint). Empty maps when
 * no columns are visible.
 */
export function buildCellData(
  entries: readonly unknown[],
  visiblePropIds: readonly string[],
  context: CellDataContext,
): CellData {
  const { extractor, resolveRenderType, dateLocale, vaultTimeZone } = context;
  const cellRenders = new Map<string, Record<string, CellRender>>();
  const propertyValues = new Map<string, Record<string, TypedValue>>();
  if (visiblePropIds.length === 0) return toCellData({ cellRenders, propertyValues, dateLocale });

  for (const entry of entries) {
    const path = (entry as { file?: { path?: unknown } })?.file?.path;
    if (typeof path !== 'string') continue;

    const renders: Record<string, CellRender> = {};
    const typed: Record<string, TypedValue> = {};
    for (const propId of visiblePropIds) {
      const raw = extractor.extractValue(entry, propId);
      const classified = classifyTypedValue(raw);
      const renderType = resolveRenderType(propId, classified.kind);
      const tv = placeDateCellOnShownDay(classified, { raw, propId, renderType, vaultTimeZone });
      typed[propId] = tv;
      renders[propId] = withStoredText(buildCellRender(raw, tv, renderType, dateLocale), raw);
    }
    cellRenders.set(path, renders);
    propertyValues.set(path, typed);
  }
  return toCellData({ cellRenders, propertyValues, dateLocale });
}

/**
 * {@link buildCellData} for the Base's matched rows, each note read from
 * Obsidian's metadata cache as the bars read it: the Base's retained entry can
 * lag a write to the note, and a cell built from it would disagree with its bar.
 */
export function buildMatchedCellData(
  entries: readonly BasesEntry[],
  readNoteCache: (entry: BasesEntry) => CachedMetadata | null,
  visiblePropIds: readonly string[],
  context: CellDataContext,
): CellData {
  const notes = entries.map((entry) => readEntryThroughNoteCache(entry, readNoteCache(entry)));
  return buildCellData(notes, visiblePropIds, context);
}

interface DateCellSource {
  raw: unknown;
  propId: string;
  renderType: CellRenderType;
  vaultTimeZone: string | undefined;
}

/**
 * A cell drawn as a date holds the day it shows, the day a bar reading the same
 * property would use, so a re-pick of that day is no change. A cell drawn as the
 * note's text keeps the instant it names: it is edited as text, where a retyped
 * offset is the change it reads as.
 */
function placeDateCellOnShownDay(typed: TypedValue, cell: DateCellSource): TypedValue {
  if (typed.kind !== 'date' || cell.renderType.display !== 'conventional') return typed;
  return {
    kind: 'date',
    value: placeNoteDateOnVaultDay(cell.propId, typed.value as Date, () => cell.raw, cell.vaultTimeZone),
  };
}

/** Keep the extracted string on the descriptor. Display classification can drop it. */
function withStoredText(render: CellRender, raw: unknown): CellRender {
  if (typeof raw !== 'string') return render;
  return { ...render, storedText: raw };
}

/**
 * Build render descriptors for fetched (out-of-result) context rows from their
 * synthetic entries (frontmatter + minimal file + a `getValue` returning null),
 * mirroring `buildFetchedEntryProperties`. `note.*`/`file.*` columns resolve
 * from the note; genuine formula columns fall back to empty.
 */
export function buildFetchedCellData(
  metas: readonly FetchedFileMeta[],
  visiblePropIds: readonly string[],
  context: CellDataContext,
): CellData {
  const entries = metas.map((m) => ({
    file: {
      path: m.path,
      basename: m.basename,
      name: `${m.basename}.${m.extension ?? 'md'}`,
      extension: m.extension ?? 'md',
    },
    frontmatter: m.frontmatter ?? {},
    getValue: () => null,
  }));
  return buildCellData(entries, visiblePropIds, context);
}

/** Deterministic fingerprint of one cell's render descriptor (for diff-sync). */
function paletteMarkKey(mark: CellPaletteMark | undefined): string {
  if (!mark) return '';
  if (mark.kind === 'configured') return `|i:${mark.iconName}:${mark.color}`;
  return `|g:${paletteGlyphKey(mark.glyph)}:${mark.color}`;
}

export function cellRenderKey(render: CellRender | undefined): string {
  if (!render) return '';
  const body = render.mode === 'markdown' ? `m:${render.source}` : `t:${render.text}`;
  return `${body}${paletteMarkKey(render.paletteMark)}`;
}
