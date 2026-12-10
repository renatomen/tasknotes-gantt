/**
 * Pure matcher from a bare frontmatter key to the mapped canonical field it
 * addresses — the shared core of the view's editor resolver and the
 * controller's write path, so the two sides can never drift on HOW a key
 * matches a mapping (`note.` prefix normalized on both sides, first match
 * wins). Layer-neutral: it reads only the mapping configuration.
 *
 * Precedence is caller-owned: the two sides deliberately rank `text`
 * differently (the editor resolver last, the write path ahead of status), so
 * each passes its own ordered role list rather than inheriting one here.
 *
 * Dependency-free (no Obsidian/SVAR).
 *
 * @module datasource/mappedFieldRole
 */

import { bareProperty } from './dateFieldMapping';
import type { FieldMappings } from './fieldMappings';

/** A mapped canonical field a bare frontmatter key can address. */
export type MappedFieldRole =
  | 'start'
  | 'end'
  | 'text'
  | 'status'
  | 'priority'
  | 'assignees'
  | 'progress'
  | 'estimate';

const ROLE_PROPERTY: Readonly<
  Record<MappedFieldRole, (mappings: FieldMappings) => string | undefined>
> = {
  start: (mappings) => mappings.startProperty,
  end: (mappings) => mappings.endProperty,
  text: (mappings) => mappings.textProperty,
  status: (mappings) => mappings.statusProperty,
  priority: (mappings) => mappings.priorityProperty,
  assignees: (mappings) => mappings.assigneesProperty,
  progress: (mappings) => mappings.progressProperty,
  estimate: (mappings) => mappings.timeEstimateProperty,
};

/** The mapped roles a bar draws its dates from, the only ones a date editor carries. */
export type BarDateRole = Extract<MappedFieldRole, 'start' | 'end'>;

const IS_BAR_DATE_ROLE: Readonly<Record<BarDateRole, true>> = { start: true, end: true };

/** Every {@link BarDateRole}, derived from a record the type keeps complete. */
export const BAR_DATE_ROLES = Object.keys(IS_BAR_DATE_ROLE) as BarDateRole[];

/**
 * Match a bare frontmatter key against the mapped canonical fields, trying the
 * given roles in order — the first whose mapped property has the same bare form
 * wins. An unset or empty mapping never matches. Returns `null` when the key
 * addresses no mapped field.
 */
export function matchMappedFieldRole(
  key: string,
  mappings: FieldMappings,
  precedence: ReadonlyArray<MappedFieldRole>,
): MappedFieldRole | null {
  for (const role of precedence) {
    if (key === bareProperty(ROLE_PROPERTY[role](mappings))) return role;
  }
  return null;
}

/**
 * A precedence list names every mapped role. A role added to {@link MappedFieldRole}
 * and left off the list is not assignable here, so it cannot stay unmatched.
 */
export function completeMappedRolePrecedence<const T extends readonly MappedFieldRole[]>(
  roles: Exclude<MappedFieldRole, T[number]> extends never ? T : never,
): readonly MappedFieldRole[] {
  return roles;
}
