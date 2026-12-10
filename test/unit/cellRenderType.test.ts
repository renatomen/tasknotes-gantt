/**
 * cellRenderType unit tests (grid markdown cell rendering, U3).
 *
 * Verifies the TaskNotes -> Obsidian widget -> Bases value-shape precedence,
 * the tag-pill trigger (only the `tags` widget, never a TaskNotes field), and
 * the prefix-strip / lowercase key handling.
 */

import { describe, it, expect } from '@jest/globals';
import {
  resolveCellRenderType,
  type RenderTypeDeps,
  type TaskNotesFieldMeta,
} from '../../src/bases/cellRenderType';
import type { TypedValueKind } from '../../src/bases/propertyValues';
import type { EffectiveFieldMappings, FieldMappings, RawFieldMappings } from '../../src/bases/types/field-mapping';

const NO_MAPPINGS: FieldMappings = { textProperty: '', startProperty: '', endProperty: '', progressProperty: '' };

function resolvedMappings(mapped: Partial<FieldMappings> = {}): EffectiveFieldMappings {
  return { ...NO_MAPPINGS, ...mapped } as EffectiveFieldMappings;
}

function deps(overrides: Partial<RenderTypeDeps> = {}): RenderTypeDeps {
  return {
    taskNotesFieldType: () => null,
    obsidianWidget: () => null,
    valueKind: 'text',
    mappings: resolvedMappings(),
    ...overrides,
  };
}

describe('resolveCellRenderType — TaskNotes precedence', () => {
  it('uses TaskNotes text type -> markdown, even when the widget map says tags (AE3)', () => {
    const tn: TaskNotesFieldMeta = { type: 'text' };
    const result = resolveCellRenderType('note.assignee', {
      ...deps({ obsidianWidget: () => 'tags' }),
      taskNotesFieldType: (key) => (key === 'assignee' ? tn : null),
    });
    expect(result).toEqual({ display: 'markdown', tags: false });
  });

  it('maps TaskNotes list -> markdown and number/date/boolean -> conventional', () => {
    const mk = (type: string) =>
      resolveCellRenderType('note.f', deps({ taskNotesFieldType: () => ({ type }) }));
    expect(mk('list').display).toBe('markdown');
    expect(mk('number').display).toBe('conventional');
    expect(mk('date').display).toBe('conventional');
    expect(mk('boolean').display).toBe('conventional');
  });
});

describe('resolveCellRenderType — Obsidian widget', () => {
  it('renders the tags widget as markdown with tag injection on', () => {
    expect(resolveCellRenderType('note.tags', deps({ obsidianWidget: () => 'tags' }))).toEqual({
      display: 'markdown',
      tags: true,
    });
  });

  it('renders text/multitext/aliases widgets as markdown without tag injection', () => {
    for (const w of ['text', 'multitext', 'aliases']) {
      expect(resolveCellRenderType('note.x', deps({ obsidianWidget: () => w }))).toEqual({
        display: 'markdown',
        tags: false,
      });
    }
  });

  it('renders date/datetime/number/checkbox widgets as conventional', () => {
    for (const w of ['date', 'datetime', 'number', 'checkbox']) {
      expect(resolveCellRenderType('note.x', deps({ obsidianWidget: () => w })).display).toBe(
        'conventional',
      );
    }
  });
});

describe('resolveCellRenderType — value-shape fallback', () => {
  it('renders link/text/list value kinds as markdown when no type source decides', () => {
    for (const kind of ['link', 'text', 'list'] as TypedValueKind[]) {
      expect(resolveCellRenderType('note.x', deps({ valueKind: kind })).display).toBe('markdown');
    }
  });

  it('renders date/number/boolean/empty value kinds as conventional', () => {
    for (const kind of ['date', 'number', 'boolean', 'empty'] as TypedValueKind[]) {
      expect(resolveCellRenderType('note.x', deps({ valueKind: kind })).display).toBe(
        'conventional',
      );
    }
  });
});

describe('resolveCellRenderType — non-frontmatter columns', () => {
  it('ignores TaskNotes/widget for a formula.* column that name-collides with a frontmatter field', () => {
    const result = resolveCellRenderType(
      'formula.assignee',
      deps({ taskNotesFieldType: () => ({ type: 'text' }), obsidianWidget: () => 'tags', valueKind: 'number' }),
    );
    // Value shape wins — a computed number must not inherit the frontmatter renderer.
    expect(result).toEqual({ display: 'conventional', tags: false });
  });

  it('ignores TaskNotes/widget for a file.* column, resolving by value shape', () => {
    const result = resolveCellRenderType(
      'file.name',
      deps({ taskNotesFieldType: () => ({ type: 'text' }), obsidianWidget: () => 'tags', valueKind: 'link' }),
    );
    expect(result).toEqual({ display: 'markdown', tags: false });
  });
});

describe('resolveCellRenderType — key handling', () => {
  it('strips the property-id prefix before lookup (note.assignee -> assignee)', () => {
    const seen: string[] = [];
    resolveCellRenderType('note.assignee', deps({ taskNotesFieldType: (k) => { seen.push(k); return null; } }));
    expect(seen).toContain('assignee');
  });

  it('handles an unprefixed property id', () => {
    const seen: string[] = [];
    resolveCellRenderType('assignee', deps({ obsidianWidget: (k) => { seen.push(k); return null; } }));
    expect(seen).toContain('assignee');
  });
});

describe("resolveCellRenderType — the bar's dates", () => {
  const textEverywhere = { taskNotesFieldType: () => ({ type: 'text' }), obsidianWidget: () => 'text' };

  it('renders a column mapped to the bar start as a date, even when TaskNotes and Obsidian type it as text', () => {
    const result = resolveCellRenderType(
      'note.scheduled',
      deps({ ...textEverywhere, mappings: resolvedMappings({ startProperty: 'note.scheduled' }) }),
    );
    expect(result).toEqual({ display: 'conventional', tags: false });
  });

  it('leaves a computed column named like the bar start to its value shape', () => {
    const result = resolveCellRenderType(
      'formula.scheduled',
      deps({ valueKind: 'text', mappings: resolvedMappings({ startProperty: 'note.scheduled' }) }),
    );
    expect(result.display).toBe('markdown');
  });

  it('leaves a column mapped to another role to its own type', () => {
    const result = resolveCellRenderType(
      'note.status',
      deps({ ...textEverywhere, mappings: resolvedMappings({ statusProperty: 'note.status' }) }),
    );
    expect(result.display).toBe('markdown');
  });
});

/**
 * A miswire no runtime tier can observe, rejected at compile time: `npm run
 * typecheck` fails when the directive stops matching. The raw view mappings leave
 * a start or end the user did not set empty, so that column would lose the rule
 * while its editor, fed the resolved set, still offers a date picker.
 */
const _rawMappings: RenderTypeDeps = {
  ...deps(),
  // @ts-expect-error the render type reads the resolved mappings, never the raw view set
  mappings: NO_MAPPINGS as RawFieldMappings,
};
