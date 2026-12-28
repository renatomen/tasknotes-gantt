/**
 * Unit tests for the collapse-all / expand-all button: what it offers, and
 * what taking the offer does.
 *
 * Collapse state is ephemeral session state (not persisted), so only the pure
 * decisions are covered here.
 */
import { describe, it, expect } from '@jest/globals';
import { describeCollapseAllButton, toggleCollapseAll } from '../../src/bases/collapseState';

describe('toggleCollapseAll', () => {
  const parents = new Set(['p1', 'p2', 'p3']);

  it('collapses all parents when some are still expanded', () => {
    expect(toggleCollapseAll(parents, new Set(['p1']))).toEqual(parents);
  });

  it('expands all (empty) when every parent is already collapsed', () => {
    expect(toggleCollapseAll(parents, new Set(['p1', 'p2', 'p3']))).toEqual(new Set());
  });

  it('collapses all when nothing is collapsed yet', () => {
    expect(toggleCollapseAll(parents, new Set())).toEqual(parents);
  });

  it('resolves to expand-all when there are no collapsible parents', () => {
    expect(toggleCollapseAll(new Set(), new Set())).toEqual(new Set());
  });
});

describe('describeCollapseAllButton', () => {
  const parents = new Set(['p1', 'p2', 'p3']);

  it('should offer to collapse while a parent is still open', () => {
    expect(describeCollapseAllButton(parents, new Set(['p1', 'p3']))).toEqual({
      label: 'Collapse all',
      icon: 'chevrons-down-up',
    });
  });

  it('should offer to expand once every parent is collapsed', () => {
    expect(describeCollapseAllButton(parents, new Set(['p1', 'p2', 'p3']))).toEqual({
      label: 'Expand all',
      icon: 'chevrons-up-down',
    });
  });

  it('should offer nothing when there is no parent', () => {
    expect(describeCollapseAllButton(new Set(), new Set())).toBeNull();
  });
});
