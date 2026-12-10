/**
 * Cell editor resolver — decides which inline editor (if any) a grid property
 * column offers.
 *
 * Editable columns are exactly the properties TaskNotes can persist: the mapped
 * canonical fields (start/end/status/priority/progress/estimate) and registered
 * TaskNotes custom user fields. Everything else resolves to no editor —
 * computed columns (`file.*`/`formula.*`), the name column (the write bridge
 * cannot attribute name edits; title edits stay with the modal), and
 * unregistered `note.*` properties (TaskNotes' frontmatter writer silently
 * drops unknown keys). Status/priority/progress/estimate editors are additionally
 * gated on a resolved write target, mirroring
 * {@link import('../controller/propertyPatchResolution')} so an editor is never
 * offered where the write path would refuse.
 *
 * Pure and dependency-free (no Obsidian/SVAR): lookups are injected, matching
 * {@link ./cellRenderType}.
 *
 * @module bases/cellEditability
 */

import { bareProperty } from '../datasource/dateFieldMapping';
import type { TaskNotesFieldMeta } from './cellRenderType';
import {
  matchMappedFieldRole,
  completeMappedRolePrecedence,
  type BarDateRole,
  type MappedFieldRole,
} from '../datasource/mappedFieldRole';
import type { FieldMappings } from './types/field-mapping';
import { readFieldOwnership, refusesGenericWrite } from '../controller/fieldOwnership';
import type { RoleWritability } from '../controller/fieldMappingResolution';

/** The inline editor families a cell can resolve to. */
export type CellEditorKind =
  | 'date'
  | 'text'
  | 'number'
  | 'boolean'
  | 'list'
  | 'choice-status'
  | 'choice-priority'
  | 'suggest';

/** A resolved editor for one column: its kind plus TaskNotes' suggest scope. */
export interface CellEditorDescriptor {
  kind: CellEditorKind;
  /** TaskNotes `FileFilterConfig` scoping a `suggest` editor; opaque here. */
  autosuggestFilter?: unknown;
  /**
   * Whether a `suggest` column's underlying field is list-shaped. List commits
   * APPEND an entry through the direct write path (never the grid bridge, whose
   * display-form diffing cannot represent wikilink lists); single-value commits
   * ride the bridge with text semantics.
   */
  isList?: boolean;
  /**
   * Which mapped date role a `date` column carries. Only the mapped start/end
   * columns have one — it keys the cross-field start≤end validation; a custom
   * TaskNotes date field is order-free and carries none.
   */
  dateRole?: BarDateRole;
}

/** Injected lookups + writability the editor resolution decides against. */
export interface CellEditorDeps {
  /** TaskNotes custom-field meta for a bare frontmatter key, or `null`. */
  taskNotesFieldType(propertyKey: string): TaskNotesFieldMeta | null;
  /** The view's resolved field mappings (mapped fields take precedence). */
  mappings: FieldMappings;
  /** Whether a progress write target is resolved (Property mode with a key). */
  progressWritable: boolean;
  /** Whether a Time Estimate write target is resolved (mode ≠ `dont-update`). */
  estimateWritable: boolean;
  /**
   * Per-role answer for status and priority. An editor is offered only when the
   * view reads the property TaskNotes persists, so the column and the write agree.
   */
  roleWritability: RoleWritability;
  /** `true` for the name/hierarchy column (never editable inline). */
  isNameColumn: boolean;
}

/**
 * Resolve the editor for the column identified by `propId`, or `null` for a
 * read-only column. Mapped canonical fields win over a registered user field
 * of the same key; matching normalizes the `note.` prefix on both sides,
 * mirroring the write path's `resolvePropertyPatch`.
 */
export function resolveCellEditor(propId: string, deps: CellEditorDeps): CellEditorDescriptor | null {
  if (/^(file|formula)[.:]/.test(propId)) return null;
  if (deps.isNameColumn) return null;
  const key = bareProperty(propId);
  if (!key) return null;

  const role = matchMappedFieldRole(key, deps.mappings, EDITOR_ROLE_PRECEDENCE);
  if (role) return editorForMappedField(role, deps);
  // An owned field that no role claims has no editor, including when ownership
  // itself could not be read: offering one would write a field TaskNotes owns.
  if (refusesGenericWrite(key, readFieldOwnership(deps.roleWritability))) return null;

  const field = deps.taskNotesFieldType(key);
  return field ? editorForUserField(field) : null;
}

/**
 * The editor resolver's mapped-field precedence. Text ranks LAST — the write
 * path ranks it ahead of status, and both orders are pinned by tests.
 */
const EDITOR_ROLE_PRECEDENCE: readonly MappedFieldRole[] = completeMappedRolePrecedence([
  'start',
  'end',
  'status',
  'priority',
  'assignees',
  'progress',
  'estimate',
  'text',
]);

type MappedFieldWritability = Pick<
  CellEditorDeps,
  'roleWritability' | 'progressWritable' | 'estimateWritable'
>;

function editorForMappedField(
  role: MappedFieldRole,
  writability: MappedFieldWritability,
): CellEditorDescriptor | null {
  switch (role) {
    case 'start':
      return { kind: 'date', dateRole: 'start' };
    case 'end':
      return { kind: 'date', dateRole: 'end' };
    case 'status':
      return writability.roleWritability.status ? { kind: 'choice-status' } : null;
    case 'priority':
      return writability.roleWritability.priority ? { kind: 'choice-priority' } : null;
    case 'assignees':
      return writability.roleWritability.assignees ? { kind: 'list' } : null;
    case 'progress':
      return writability.progressWritable ? { kind: 'number' } : null;
    case 'estimate':
      return writability.estimateWritable ? { kind: 'number' } : null;
    case 'text':
      return null;
  }
}

/** A grid column the editor resolution is applied to. */
export interface EditableColumn {
  id: string;
  propId: string;
  isName: boolean;
}

/** The two mapping views the grid resolution decides against, plus the writability gates. */
export interface GridCellEditorDeps extends Omit<CellEditorDeps, 'mappings' | 'isNameColumn'> {
  /**
   * The RESOLVED mappings — which property IS each field. A field the user left unset
   * resolves to the backing system's own property, so its column offers the same editor
   * as an explicitly selected one.
   */
  mappings: FieldMappings;
}

/**
 * Resolve every grid column's inline editor, keyed by column id; a column absent from
 * the result is read-only.
 *
 * The caller must pass the RESOLVED mappings for `mappings` (identity: which property
 * is this field) but derive the progress/estimate writability gates from the RAW view
 * config. The two differ deliberately: the resolved estimate property is a read-only
 * fallback with no write target, so gating on it would offer an editor the write path
 * then refuses. Keeping that pairing here — rather than in the view — is what makes it
 * testable instead of a comment.
 */
export function resolveGridCellEditors(
  columns: ReadonlyArray<EditableColumn>,
  deps: GridCellEditorDeps,
): Map<string, CellEditorDescriptor> {
  const editors = new Map<string, CellEditorDescriptor>();
  for (const column of columns) {
    const descriptor = resolveCellEditor(column.propId, {
      ...deps,
      isNameColumn: column.isName,
    });
    if (descriptor) editors.set(column.id, descriptor);
  }
  return editors;
}

/** Map a registered TaskNotes user field's type to its editor descriptor. */
function editorForUserField(field: TaskNotesFieldMeta): CellEditorDescriptor {
  switch (field.type) {
    case 'date':
      return { kind: 'date' };
    case 'boolean':
      return { kind: 'boolean' };
    case 'number':
      return { kind: 'number' };
    case 'list':
    case 'text':
      if (field.autosuggestFilter) {
        return {
          kind: 'suggest',
          autosuggestFilter: field.autosuggestFilter,
          isList: field.type === 'list',
        };
      }
      return { kind: field.type };
    default:
      return { kind: 'text' };
  }
}
