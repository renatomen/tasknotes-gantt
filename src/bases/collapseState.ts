/**
 * Collapse-all / expand-all helper (U7).
 *
 * Collapse state is *ephemeral session state* — the user collapses/expands with
 * the floating toggle or the row chevrons and re-adjusts as needed. It is
 * deliberately NOT persisted to per-view config (storing instance ids in the
 * view proved fragile: ids drift as the tree changes, and every toggle churned
 * the `.base` file). This module holds just the pure decisions for the toggle
 * button: what it offers and what a click does.
 *
 * @module bases/collapseState
 */

/** What the collapse-all / expand-all button says, and its Lucide icon. */
export interface CollapseAllButton {
  label: string;
  icon: string;
}

/** The button for the current tree, or null when there is no parent to collapse. */
export function describeCollapseAllButton(
  parentIds: ReadonlySet<string>,
  collapsed: ReadonlySet<string>,
): CollapseAllButton | null {
  if (parentIds.size === 0) return null;
  return isEveryParentCollapsed(parentIds, collapsed)
    ? { label: 'Expand all', icon: 'chevrons-up-down' }
    : { label: 'Collapse all', icon: 'chevrons-down-up' };
}

/**
 * Decide the next collapsed-id set for a collapse-all / expand-all toggle. When
 * every collapsible (parent) id is already collapsed, expand all (empty set);
 * otherwise collapse all parents. A view with no parents can't collapse, so the
 * toggle always resolves to expand-all (empty).
 */
export function toggleCollapseAll(
  parentIds: ReadonlySet<string>,
  collapsed: ReadonlySet<string>,
): Set<string> {
  return isEveryParentCollapsed(parentIds, collapsed) ? new Set() : new Set(parentIds);
}

function isEveryParentCollapsed(
  parentIds: ReadonlySet<string>,
  collapsed: ReadonlySet<string>,
): boolean {
  return [...parentIds].every((id) => collapsed.has(id));
}
