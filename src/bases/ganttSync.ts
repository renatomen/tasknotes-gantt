/**
 * Pure transform + diff layer between the controller's render data and SVAR's
 * Gantt store (Bug B — preserve zoom/scroll/selection across data refreshes).
 *
 * SVAR's `<Gantt>` re-initialises its entire store whenever the `tasks`,
 * `links`, `taskTypes`, or `zoom` props change reference (its internal
 * `$effect(reinitStore)`), which resets the user's zoom level and scroll. The
 * official remedy (and what `RestDataProvider` does) is to seed those props
 * **once** and thereafter mutate the store through `api.exec("update-task" /
 * "add-task" / "move-task" / "delete-task")` actions, which never re-init.
 *
 * This module is dependency-free (no Obsidian, no Svelte, no SVAR) so the
 * SVAR-task shaping and the diff planning are unit-testable in isolation.
 * `GanttContainer.svelte` owns the SVAR `api` and simply executes the planned
 * ops. Mirrors the pure-module style of {@link ./barTreatment} and
 * {@link ./datePolicyConfig}.
 *
 * @module bases/ganttSync
 */

import type { RenderInstance, RenderLink, LinkRewriteMode } from '../controller/InstanceExpansion';
import { endToExclusiveBoundary, normalizeTaskDateSpan, type DateStatus } from '../controller/datePolicy';
import type { CalendarItemFamily } from '../datasource/calendarItems';
import type { OccupancyRunSpan } from '../render/segmentLayout';
import {
  occupancyRunsKey,
  recurringOccupancyFlag,
  resolveOccupancyDisplay,
} from './occupancyDisplay';
import type { PriorityColor, StatusColor } from '../datasource/types';
import { paletteGlyphKey } from '../datasource/taskNotesIconState';
import {
  resolveTreatmentClass,
  resolveIconSpec,
  isSafeColor,
  treatmentClassGroups,
  type BarChannelSource,
  type BarIconSource,
  type IconSpec,
  type Palettes,
} from './barTreatment';
import type { TypedValue } from './propertyValues';
import { cellRenderKey, type CellRender } from './cellRender';
import { fingerprintPropertyValue } from './propertyFormat';
import type { IncomingDep } from './dependencyTooltip';
import type { EstimateMeaning } from './viewOptions';
import type { EchoPayload, EchoRow } from './dragCommitPlan';
import {
  GANTT_VISUAL_CLASS_TOKENS,
  resolveDateStatusStateToken,
  type GanttVisualClassToken,
} from './visualSemantics';

/**
 * Custom SVAR task type flagging a bar whose start falls after its due. SVAR
 * emits a registered task `type` id as a bare class on the bar element, so this
 * doubles as the CSS hook (`.wx-bar.datestatus-flagged`).
 *
 * Swapped dates are the last state this colour treatment carries: the three
 * states describing an edge the user never authored say so with a torn edge cut
 * into the bar's own shape, which composes with any fill instead of repainting
 * over it, so they compose no state class at all.
 *
 * The per-state distinction rides `custom.dateStatusToken`, NOT a second type
 * id: SVAR matches a bar's whole `type` string against the registered set with a
 * linear scan per bar, so a per-state id would multiply that set by the number
 * of states across the whole treatment × cue cross-product.
 */
export const DATE_STATUS_TYPE = GANTT_VISUAL_CLASS_TOKENS.dateStatus;

/**
 * Custom SVAR task type marking a bar whose source task appears more than once
 * in the displayed tree (U6) — the same note shown under several parents, or as
 * both a top-level row and a nested descendant. Every duplicate carries this
 * cue uniformly (none is privileged as "the real one"), so the reader can tell a
 * replicated instance from a unique row. Emitted as a bare class (`.wx-bar.og-replicated`).
 */
export const REPLICATED_TYPE = GANTT_VISUAL_CLASS_TOKENS.replicated;

/**
 * Custom SVAR task type marking a bar pulled in only for *context* under Show-all
 * expansion (U6) — a descendant fetched from TaskNotes that does not itself match
 * the Base filter (`RenderInstance.isFetched`). Rendered muted so matched rows
 * stay visually dominant. Emitted as a bare class (`.wx-bar.og-context`).
 */
export const CONTEXT_TYPE = GANTT_VISUAL_CLASS_TOKENS.context;

/**
 * Custom SVAR task type marking a read-only calendar-item event row (calendar-view
 * union). Emitted as a bare class (`.wx-bar.og-event`) that drives the read-only
 * affordance CSS (hidden link handles / progress marker, honest cursor); the
 * behavioral refusal lives in the intercept guards (`eventRowGuards`).
 */
export const EVENT_TYPE = GANTT_VISUAL_CLASS_TOKENS.calendarEvent;

/**
 * Custom SVAR task type marking a task row rendered through its per-instance
 * occupancy (calendar-view union — the recurring family's envelope/pieces).
 * Emitted as a bare class (`.wx-bar.og-recurring`) hooking the occupancy CSS.
 */
export const RECURRING_TYPE = GANTT_VISUAL_CLASS_TOKENS.recurring;

/**
 * Instance-cue suffixes in the EXACT order {@link buildSvarTasks} appends them to
 * a bar's `type` string (replicated before context before recurring). SVAR
 * matches the *whole* type string against the registered task-type ids (see
 * `taskTypeCss` in SVAR's `Bars.svelte`), so {@link buildInstanceCueTaskTypes}
 * must register every composed form using this same order — the push order here
 * and the registration order there are a single coupled contract (pinned by a
 * unit test).
 */
const INSTANCE_CUE_SUFFIXES: readonly string[] = [
  REPLICATED_TYPE,
  CONTEXT_TYPE,
  `${REPLICATED_TYPE} ${CONTEXT_TYPE}`,
  // A recurring (occupancy-carrying) task row can also be replicated and/or
  // Show-all-fetched, so its cue composes with both.
  RECURRING_TYPE,
  `${REPLICATED_TYPE} ${RECURRING_TYPE}`,
  `${CONTEXT_TYPE} ${RECURRING_TYPE}`,
  `${REPLICATED_TYPE} ${CONTEXT_TYPE} ${RECURRING_TYPE}`,
  // Event rows carry the og-event cue alone: a calendar item's synthetic
  // sourcePath is unique (never replicated) and never Show-all-fetched. A
  // multi-occurrence series row DOES carry occupancy (pieced per occupied
  // day), but the recurring cue stays a task-row cue — og-event already
  // drives the read-only affordances — so no composition can occur.
  EVENT_TYPE,
];

/** The render-data inputs the SVAR-task shaping reads (subset of GanttData). */
export interface SvarTaskInputs {
  instances: RenderInstance[];
  links: RenderLink[];
  statusColors: StatusColor[];
  /** Priority→color palette (U4). Empty unless the companion exposes one. */
  priorityColors?: PriorityColor[];
  /**
   * Per-view Bar fill channel source (default `default`). Together with
   * {@link barStripSource} it decides which class(es) each bar carries — a bar
   * takes both its fill-value class and its strip-value class.
   */
  barFillSource?: BarChannelSource;
  /** Per-view Bar strip channel source (default `none`). */
  barStripSource?: BarChannelSource;
  /** The vault's calendars as a colour palette (id → colour). */
  calendarPalette?: ReadonlyArray<{ value: string; color: string }>;
  /** Each task note's resolved calendar identity, keyed by source path. */
  calendarBySource?: ReadonlyMap<string, string>;
  /** Per-view icon source (default `none`). Named `...Source` to disambiguate from
   * the resolved {@link SvarTask.custom.barIcon} ({@link IconSpec}) it produces. */
  barIconSource?: BarIconSource;
  showDateIndicators: boolean;
  arrowMode: LinkRewriteMode;
  /**
   * Per-view "Hide top-level subtasks" toggle (#161), read here so the
   * replicated cue counts only VISIBLE instances. When on, the `alsoTopLevel`
   * duplicate top-level placement is display-filtered out of the chart, so it
   * must NOT count toward replication — else a note shown once is miscounted as
   * shown twice and wrongly hatched. Defaults to `false` (hide-off: the twin is
   * a real second visible placement and counts). Read on the same stable instance
   * set the row-visibility filter (`rowVisibility.ts`) operates over.
   */
  hideTopLevelSubtasks?: boolean;
  /**
   * Per-task type-tagged values for the grid's visible property columns, keyed
   * by source path (U1/U4). Looked up per instance and attached to the SVAR
   * task's `custom.properties` so {@link import('./PropertyCell.svelte')} can
   * render them. Omitted in pure-task contexts (e.g. some tests).
   */
  propertyValues?: Map<string, Record<string, TypedValue>>;
  /**
   * Per-task render descriptors for the grid's visible property columns, keyed
   * by source path. Attached to `custom.cellRenders` so the grid cell can render
   * markdown (wikilinks, tag pills) or plain text. Omitted in pure-task contexts.
   */
  cellRenders?: Map<string, Record<string, CellRender>>;
  /**
   * Instance ids the user has collapsed (U7). A parent in this set seeds with
   * `open: false`. Threaded through here — not re-asserted only via `api.exec` —
   * so the seed, the id-keyed diff, and any full reseed (column/theme) all agree
   * on `open`, and the diff never fights a persisted collapse. Omitted → all open.
   */
  collapsedIds?: ReadonlySet<string>;
  /**
   * Source paths TaskNotes manages (inline cell editing). An instance whose
   * `sourcePath` is in the set renders editable (`custom.editable`); rows backed
   * by plain notes — and every row when omitted (TaskNotes absent, pure-task
   * test contexts) — render read-only.
   */
  managedPaths?: ReadonlySet<string>;
  /** Session-hidden source families that alter presentation-only geometry. */
  hiddenSources?: ReadonlySet<CalendarItemFamily>;
}

/** A SVAR task object as fed to the Gantt store (the shape `<Gantt tasks>` wants). */
export interface SvarTask {
  id: string;
  text: string;
  /** Resolved start; `undefined` only for an unscheduled task (SVAR convention). */
  start?: Date;
  /** Resolved end; `undefined` only for an unscheduled task (SVAR convention). */
  end?: Date;
  progress: number;
  type: string;
  parent?: string;
  open?: boolean;
  custom: {
    sourceTaskId: string;
    isVirtual: boolean;
    isCollapsed: boolean;
    /**
     * The source task is shown more than once in the displayed tree (U6). Drives
     * the `og-replicated` cue. Folded into the bar `type`, so {@link taskStateKey}
     * tracks it via `type` and need not list it separately.
     */
    isReplicated: boolean;
    /**
     * The instance was fetched for context under Show-all and does not match the
     * Base filter (U6). Drives the `og-context` cue. Also folded into `type`.
     */
    isContext: boolean;
    /**
     * The instance belongs to an also-top-level DUPLICATE placement (the extra
     * root copy of an already-nested task + its subtree). The view hides these via
     * SVAR `filter-tasks` when "Hide top-level subtasks" is on — a pure display
     * filter over a STABLE task set. Folded into {@link taskStateKey}.
     */
    isTopLevelPlacement: boolean;
    /**
     * The date-policy classification of this row's dates (#161). The composed
     * display filter reads it so "Show tasks with no dates" (`placeholder`) and
     * "Show tasks with only one date" (`inferred-*`) hide rows via SVAR
     * `filter-tasks` over the STABLE task set — never by re-deriving it. Folded
     * into {@link taskStateKey}, so the value the filter reads off the store can
     * never trail the value the policy resolves.
     */
    dateStatus: DateStatus;
    /**
     * The per-state class token for this row's date status, or `undefined` when
     * the dates are complete or indicators are off. The bar template stamps it
     * on the host bar so each state can be styled distinctly. Folded into
     * {@link taskStateKey} because two states can share one composed `type`.
     */
    dateStatusToken?: GanttVisualClassToken;
    showHasDeps: boolean;
    /**
     * The resolved icon-chip spec for this bar (U4), or `null` when no chip
     * renders (icon source `none`, or the value is absent from the palette).
     * Read by the `BarContent` template. Folded into {@link taskStateKey} so an
     * icon change re-issues the SVAR `update-task`.
     */
    barIcon: IconSpec | null;
    /**
     * Type-tagged values for the grid's visible property columns, keyed by
     * Bases property id. Read by the grid's PropertyCell. `{}` when no columns
     * are configured or the task's values weren't resolved.
     */
    properties?: Record<string, TypedValue>;
    /**
     * Per-column render descriptors keyed by Bases property id. Read by the grid's
     * PropertyCell to render markdown (wikilinks, tag pills) or plain text. `{}`
     * when no columns are configured or the task's values weren't resolved.
     */
    cellRenders?: Record<string, CellRender>;
    /**
     * Blocked-day runs inside a bar's final span (split rendering, any dated
     * span — not only a re-projected one), read by the `BarContent` ghost branch.
     * Absent = solid continuous bar. Folded into {@link taskStateKey} so a moved
     * holiday re-issues the task even when the span itself is unchanged.
     */
    ghostRuns?: ReadonlyArray<{ startDate: string; days: number }>;
    /**
     * The row's per-instance occupancy as whole-day runs with state classes
     * (calendar-view union), read by the `BarContent` occupancy branch. Absent
     * = no family occupies this task. Folded into {@link taskStateKey} so a
     * state flip on an unchanged span re-issues the task.
     */
    occupancyRuns?: readonly OccupancyRunSpan[];
    /**
     * The row's span IS an occupancy envelope: the host bar goes transparent
     * and only the pieces paint. Set when the plain scheduled→due bar is
     * suppressed (family on), and when the kept plain bar is joined by
     * occupied days OUTSIDE its span — then a synthetic `plain`-state run
     * stands in for the bar among the pieces. Absent when the plain bar stays
     * and any occupancy pieces simply overlay it.
     */
    occupancyEnvelope?: boolean;
    /**
     * The event row's calendar-item family, read by the source switcher's
     * display predicate. Absent on task rows. Not folded into
     * {@link taskStateKey}: the family is embedded in the row's synthetic id,
     * so a family change is an add/delete, never an update.
     */
    calendarItemFamily?: CalendarItemFamily;
    /**
     * A validated source-native color for a calendar-item event row. The bar
     * template threads it through SVAR's task-color custom property so plain
     * bars and split occupancy pieces share the same paint.
     */
    calendarItemColor?: string;
    /**
     * True when recurring-instance occupancy renders on this task row, so the
     * source switcher can hide it under the recurring source. Absent otherwise.
     */
    hasRecurringOccupancy?: boolean;
    /**
     * The rendered span came from the derivation authority's ceiling fallback
     * ({@link RenderInstance.stretchFlagged} provenance). Carried so an echoed
     * row's custom record stays indistinguishable from a refreshed one — no
     * renderer reads it yet. Absent when the span is a plain derivation.
     */
    stretchFlagged?: boolean;
    /**
     * The task's effective Estimate meaning when it overrides the view default
     * (R11), read by `BarContent` to draw the corner override dot and its
     * tooltip. Absent = the task follows the view default (no dot). Folded into
     * {@link taskStateKey} so a change re-issues the task.
     */
    interpretationOverridden?: EstimateMeaning;
    /**
     * The task's incoming dependency edges (it is blocked by these), resolved
     * for display. Read by the tooltip (U3). `[]` when the task has none.
     * SVAR's tooltip receives the task, not the link, so the per-task summary
     * must be precomputed here rather than read off the links at hover time.
     */
    incomingDeps: IncomingDep[];
    /**
     * The row's source note is TaskNotes-managed, so its cells may offer inline
     * editors (per-row half of the editability model). `false` for rows backed
     * by plain notes — the write path would refuse them.
     */
    editable: boolean;
  };
}

/**
 * Shape every render instance into a SVAR task. Parents render as ordinary task
 * bars at their own dates, NOT as SVAR summaries (see the rationale on the `type`
 * composition below); hierarchy comes from `parent`/`open`. Each bar's `type` is
 * composed from its state classes (date-status flag, color treatment). Pure; the
 * result order follows `instances`.
 */
export function buildSvarTasks(input: SvarTaskInputs): SvarTask[] {
  const {
    instances,
    links,
    statusColors,
    priorityColors = [],
    barFillSource = 'default',
    barStripSource = 'none',
    barIconSource = 'none',
    showDateIndicators,
    arrowMode,
    hideTopLevelSubtasks = false,
    propertyValues,
    cellRenders,
    collapsedIds,
    managedPaths,
    calendarPalette = [],
    calendarBySource,
    hiddenSources,
  } = input;
  const palettes: Palettes = {
    status: statusColors,
    priority: priorityColors,
    calendar: calendarPalette,
  };

  // Which instance ids are referenced as a parent → they render expanded (`open`).
  const parentIds = new Set<string>();
  for (const inst of instances) {
    if (inst.parent) parentIds.add(inst.parent);
  }

  // The primary (first-in-order) instance id for each source path.
  const primaryBySource = new Map<string, string>();
  // How many VISIBLE instances each source path has — >1 means the note is shown
  // in more than one place, which drives the uniform `og-replicated` cue (U6).
  // "Visible" excludes the `alsoTopLevel` duplicate top-level placement WHEN
  // "Hide top-level subtasks" is suppressing it: that twin is always present in the
  // stable instance set (#161 decoupling), but display-filtered out of the chart,
  // so counting it would wrongly hatch a note shown exactly once. Multi-parent
  // nested copies (isTopLevelPlacement=false) always count; with hide-top OFF the
  // twin is a real second visible placement and counts too. Collapse/scroll never
  // remove an instance, and date filters hide all copies of a note together — so
  // Hide-top is the only display state that can split a note's visible count.
  const countBySource = new Map<string, number>();
  for (const inst of instances) {
    if (!primaryBySource.has(inst.sourcePath)) {
      primaryBySource.set(inst.sourcePath, inst.id);
    }
    if (!(hideTopLevelSubtasks && inst.isTopLevelPlacement)) {
      countBySource.set(inst.sourcePath, (countBySource.get(inst.sourcePath) ?? 0) + 1);
    }
  }

  // Source paths that participate in any dependency link (either endpoint),
  // plus each target instance's incoming edges resolved for its tooltip (U3).
  const idToSource = new Map<string, string>();
  const idToText = new Map<string, string>();
  for (const inst of instances) {
    idToSource.set(inst.id, inst.sourcePath);
    idToText.set(inst.id, inst.text);
  }
  const linkedSourcePaths = new Set<string>();
  const incomingByTargetId = new Map<string, IncomingDep[]>();
  for (const link of links) {
    const s = idToSource.get(link.source);
    const t = idToSource.get(link.target);
    if (s) linkedSourcePaths.add(s);
    if (t) linkedSourcePaths.add(t);
    const list = incomingByTargetId.get(link.target) ?? [];
    list.push({
      reltype: link.reltype,
      gap: link.gap,
      predecessorName: idToText.get(link.source) ?? link.source,
      linkId: link.id,
    });
    incomingByTargetId.set(link.target, list);
  }

  return instances.map((inst) => {
    const isParent = parentIds.has(inst.id);
    const isPrimary = primaryBySource.get(inst.sourcePath) === inst.id;
    const hasDeps = linkedSourcePaths.has(inst.sourcePath);

    // Parents render as ordinary task bars at their OWN dates — NOT SVAR
    // summaries. A summary's length is derived from its children (so it can't
    // show the parent's own note dates) and, critically, SVAR rejects an
    // asymmetric date change on a summary — so an *extend* (one edge only)
    // wouldn't render. As ordinary tasks, parents show their note dates, a child
    // outside the window overflows, the bar is fully draggable (move + resize),
    // and date writes (extends, subtree shifts) apply cleanly. The parent-drag-
    // moves-children behavior is implemented in `GanttContainer` (shift the
    // subtree on drop), since a non-summary row doesn't auto-move its children.
    // Hierarchy (indent, expand/collapse) is driven by `parent`/`open`, not by
    // `type`.
    //
    // Compose the bar's `type` from its state classes (date-status flag + the
    // fill/strip treatment classes for the two channels). SVAR's taskTypeCss emits
    // each space-joined, registered type id as bare classes. A bar carries the
    // fill-value class then the strip-value class (0, 1, or 2, deduped when the two
    // channels coincide), in the fixed position between the date-status flag and
    // the instance cues.
    const flagged = showDateIndicators && inst.dateStatus === 'swapped';
    const isReplicated = (countBySource.get(inst.sourcePath) ?? 1) > 1;
    const isContext = inst.isFetched;
    let type = 'task';
    const classes: string[] = [];
    if (flagged) classes.push(DATE_STATUS_TYPE);
    // The calendar identity is per SOURCE NOTE, not per instance — a task
    // duplicated across parents follows the same calendar in every copy.
    const treatmentClasses = resolveTreatmentClass({
      fillSource: barFillSource,
      stripSource: barStripSource,
      instance: { ...inst, calendarId: calendarBySource?.get(inst.sourcePath) ?? null },
      isParent,
      palettes,
    });
    classes.push(...treatmentClasses);
    // Instance cues come AFTER the state classes, replicated before context
    // before recurring. This order must match INSTANCE_CUE_SUFFIXES so the
    // composed `type` is one of the ids buildInstanceCueTaskTypes registers
    // (SVAR whole-string-matches `type`).
    if (isReplicated) classes.push(REPLICATED_TYPE);
    if (isContext) classes.push(CONTEXT_TYPE);
    const occupancy = inst.occupancy ?? [];
    const displayedOccupancy = hiddenSources?.has('recurring-instance')
      ? occupancy.filter((entry) => entry.family !== 'recurring-instance')
      : occupancy;
    const { envelope, occupancyRuns } = resolveOccupancyDisplay(inst, displayedOccupancy);
    // The recurring cue hides the link handles and neutralizes the cursor
    // because the bar span is DERIVED geometry — an occupancy envelope. A row
    // whose occupancy stays within its authored scheduled→due span renders its
    // pieces over a normal editable bar, so it keeps its link affordances; only
    // an envelope row (not an event row) earns the affordance-hiding cue.
    if (envelope !== null && !inst.calendarItem) classes.push(RECURRING_TYPE);
    // Read-only calendar-item event row: the og-event cue drives the read-only
    // affordance CSS. Last, matching INSTANCE_CUE_SUFFIXES.
    if (inst.calendarItem) classes.push(EVENT_TYPE);
    if (classes.length > 0) type = classes.join(' ');

    const task: SvarTask = {
      id: inst.id,
      text: inst.text,
      // The date policy resolves concrete dates; `null` (genuinely unscheduled)
      // maps to SVAR's `undefined` so the bar is treated as unscheduled. Ends
      // cross the SVAR boundary as exclusive day boundaries (`inclusiveEnd`
      // semantics) — the domain stays inclusive instants.
      start: envelope?.start ?? inst.start ?? undefined,
      end: svarEnd(envelope?.end ?? inst.end),
      progress: inst.progress ?? 0,
      type,
      custom: {
        sourceTaskId: inst.sourcePath,
        isVirtual: inst.isVirtual,
        isCollapsed: inst.isCollapsed,
        isReplicated,
        isContext,
        isTopLevelPlacement: inst.isTopLevelPlacement,
        dateStatus: inst.dateStatus,
        dateStatusToken: publishedDateStatusToken(inst.dateStatus, showDateIndicators),
        ghostRuns: inst.ghostRuns,
        occupancyRuns,
        occupancyEnvelope: envelope ? true : undefined,
        calendarItemFamily: inst.calendarItem?.family,
        calendarItemColor: isSafeColor(inst.calendarItem?.color)
          ? inst.calendarItem?.color
          : undefined,
        hasRecurringOccupancy: recurringOccupancyFlag(inst, occupancy),
        stretchFlagged: inst.stretchFlagged === true ? true : undefined,
        interpretationOverridden: inst.interpretationOverridden,
        // In 'primary' mode, a non-primary instance of a task that owns a
        // dependency shows the "has dependencies" indicator (no arrow drawn).
        showHasDeps: arrowMode === 'primary' && hasDeps && !isPrimary,
        // The icon-chip spec for the active icon source (U4); `null` when no chip.
        barIcon: resolveIconSpec(barIconSource, inst, palettes),
        // Grid property-column values for this task (by source path); the grid
        // cell reads these. `{}` when no columns are configured.
        properties: propertyValues?.get(inst.sourcePath) ?? {},
        // Per-column render descriptors (markdown source / text) for the grid cell.
        cellRenders: cellRenders?.get(inst.sourcePath) ?? {},
        // Incoming dependency edges for the tooltip (U3). `[]` when none.
        incomingDeps: incomingByTargetId.get(inst.id) ?? [],
        editable: managedPaths?.has(inst.sourcePath) ?? false,
      },
    };
    if (inst.parent) task.parent = inst.parent;
    // Parents are open unless the user persisted this instance as collapsed (U7).
    if (isParent) task.open = !collapsedIds?.has(inst.id);
    return task;
  });
}

/** The SVAR-space end for an optional domain end: `undefined` stays unscheduled. */
function svarEnd(end: Date | null | undefined): Date | undefined {
  return end ? endToExclusiveBoundary(end) : undefined;
}

/**
 * The per-state date-status class a bar publishes for the template to stamp:
 * `undefined` when indicators are off or the dates are complete, gating the
 * per-state cue exactly as {@link DATE_STATUS_TYPE} gates the shared flag.
 */
function publishedDateStatusToken(
  dateStatus: DateStatus,
  showDateIndicators: boolean,
): GanttVisualClassToken | undefined {
  if (!showDateIndicators) return undefined;
  return resolveDateStatusStateToken(dateStatus) ?? undefined;
}

/** What an executor echo applies to one SVAR task (see {@link echoTaskPatch}). */
export type EchoTaskUpdate =
  | { progress: number }
  | { start: Date; end: Date; custom?: SvarTask['custom'] };

export interface PlannedEchoUpdate {
  instanceId: string;
  task: EchoTaskUpdate;
}

interface CurrentEchoTask {
  start?: unknown;
  end?: unknown;
  custom?: SvarTask['custom'];
}

/** SVAR's batched repaint must end with a geometry-changing update, if any. */
export function planEchoUpdates(
  rows: readonly EchoRow[],
  getTask: (id: string) => CurrentEchoTask | undefined,
): PlannedEchoUpdate[] {
  const unchanged: PlannedEchoUpdate[] = [];
  const changed: PlannedEchoUpdate[] = [];
  for (const row of rows) {
    const current = getTask(row.instanceId);
    const task = echoTaskPatch(row.payload, current?.custom);
    const changesGeometry = 'start' in task && (
      !(current?.start instanceof Date) || task.start.getTime() !== current.start.getTime() ||
      !(current?.end instanceof Date) || task.end.getTime() !== current.end.getTime()
    );
    (changesGeometry ? changed : unchanged).push({ instanceId: row.instanceId, task });
  }
  return [...unchanged, ...changed];
}

/**
 * Shape an executor echo payload into the `update-task` patch for one row. A
 * geometry echo carries the derivation authority's FULL render geometry, so the
 * patch advances `custom.ghostRuns` AND `custom.stretchFlagged` alongside
 * start/end (preserving the rest of the row's custom record) — an echoed split
 * or ceiling-flagged bar renders exactly as a refreshed one, with `undefined`
 * for an empty run list or an unflagged span just like {@link buildSvarTasks}.
 * Without the row's current custom record the patch stays span-only rather than
 * fabricating a partial record.
 *
 * A geometry echo also DROPS the derived-occupancy marks (`occupancyRuns` —
 * synthetic plain-run claim included — and `occupancyEnvelope`): a span an echo
 * writes is executor-owned display truth, by definition not the derived
 * envelope. Keeping the marks would make the cascade snapshot overlay refuse
 * the echoed span and seed a stacked cascade from the stale controller row,
 * writing the child backward. The accepted display consequence: after a
 * cascade write, a recurring row renders its echoed authored span as a plain
 * bar until the next genuine refresh re-derives its occupancy — display truth
 * follows the write, exactly as plain rows behave between echo and refresh.
 */
export function echoTaskPatch(
  payload: EchoPayload,
  currentCustom: SvarTask['custom'] | undefined,
): EchoTaskUpdate {
  if (payload.kind === 'progress') return { progress: payload.progress };
  const { geometry } = payload;
  const span = normalizeTaskDateSpan(geometry.start, geometry.end);
  // Same emit convention as buildSvarTasks: the echo stores SVAR-space
  // exclusive-boundary ends (see endToExclusiveBoundary).
  const svarSpan = { start: span.start, end: endToExclusiveBoundary(span.end) };
  if (!currentCustom) return svarSpan;
  return {
    ...svarSpan,
    custom: {
      ...currentCustom,
      ghostRuns: geometry.ghostRuns.length > 0 ? geometry.ghostRuns : undefined,
      stretchFlagged: geometry.flagged ? true : undefined,
      occupancyRuns: undefined,
      occupancyEnvelope: undefined,
    },
  };
}

/**
 * The stable superset of base task types across ALL fill/strip sources. Registers
 * the date-status flag plus, for every treatment class the palettes can produce
 * (status slugs, priority slugs, calendar slugs, and the `og-parent` role), the
 * class alone and composed with the date-status flag.
 *
 * A bar now carries TWO treatment classes at once when the Fill and Strip channels
 * resolve to distinct classes (fill class first — the order
 * {@link resolveTreatmentClass} returns). SVAR whole-string-matches the composed
 * `type`, so every ordered DISTINCT pair (and its date-status-flagged form) is
 * registered too — otherwise a two-channel bar would fall back to the plain `task`
 * type and lose its colours. Derived from the palettes (not the present tasks), so
 * the set is constant across data refreshes AND across a live source switch on
 * either channel (no re-register → no SVAR store re-init). The caller feeds this to
 * {@link buildInstanceCueTaskTypes} so the cue cross-product covers a bar carrying
 * treatment class(es) and a cue.
 */
export function buildTreatmentTaskTypes(palettes: Palettes): Array<{ id: string; label: string }> {
  const groups = treatmentClassGroups(palettes);
  const ids = new Set<string>([DATE_STATUS_TYPE]);
  for (const c of groups.flat()) {
    ids.add(c);
    ids.add(`${DATE_STATUS_TYPE} ${c}`);
  }
  for (const [fillClass, stripClass] of crossGroupClassPairs(groups)) {
    ids.add(`${fillClass} ${stripClass}`);
    ids.add(`${DATE_STATUS_TYPE} ${fillClass} ${stripClass}`);
  }
  return [...ids].map((id) => ({ id, label: id }));
}

/**
 * The ordered (fill, strip) class pairs a two-class bar can compose. A two-class
 * bar always draws its Fill class from one source group and its Strip class from
 * a DIFFERENT one (same-source channels collapse to a single class), so only
 * cross-group ordered pairs can occur. Pairing within a group — two calendars,
 * two statuses — is dead weight, and the calendar group makes that O(N^2) in the
 * calendar count; cross-group pairs keep it O(N).
 */
export function* crossGroupClassPairs(
  groups: ReadonlyArray<ReadonlyArray<string>>,
): Generator<[string, string]> {
  for (const fillGroup of groups) {
    for (const stripGroup of groups) {
      if (stripGroup === fillGroup) continue;
      yield* orderedClassPairs(fillGroup, stripGroup);
    }
  }
}

function* orderedClassPairs(
  fills: ReadonlyArray<string>,
  strips: ReadonlyArray<string>,
): Generator<[string, string]> {
  for (const fillClass of fills) {
    for (const stripClass of strips) {
      yield [fillClass, stripClass];
    }
  }
}

/**
 * Register the instance-cue task types (U6). SVAR matches a bar's *whole* `type`
 * string against the registered ids, so every composed form a bar can produce
 * must be registered: each cue suffix alone (a plain bar that is replicated
 * and/or context), and each `${base} ${suffix}` (a date-status/status bar that is
 * also replicated/context). `baseTypeIds` is the output of
 * {@link buildTreatmentTaskTypes} (date-status + treatment combos); pass it so the
 * cross-product covers a bar carrying both a treatment class and a cue.
 *
 * Derived from the static palette (not the present tasks), so the set is stable
 * across refreshes — a changing `taskTypes` reference would re-init SVAR's store.
 */
export function buildInstanceCueTaskTypes(
  baseTypeIds: ReadonlyArray<string>,
): Array<{ id: string; label: string }> {
  const ids = new Set<string>();
  for (const suffix of INSTANCE_CUE_SUFFIXES) {
    ids.add(suffix);
    for (const base of baseTypeIds) ids.add(`${base} ${suffix}`);
  }
  return [...ids].map((id) => ({ id, label: id }));
}

/** A content fingerprint of the fields a SVAR `update-task` would change. */
export function taskStateKey(t: SvarTask): string {
  return JSON.stringify([
    t.text,
    t.start ? t.start.getTime() : null,
    t.end ? t.end.getTime() : null,
    t.progress,
    t.type,
    t.parent ?? null,
    t.open ?? false,
    t.custom.showHasDeps,
    t.custom.isVirtual,
    t.custom.isCollapsed,
    // Hide-top's filter input, read off the STORE: the also-top-level duplicate
    // shares its row id with the genuine root it replaces, so a note that gains a
    // parent keeps its id and only this flag moves. Without the fold no
    // `update-task` carries the flip, and the filter goes on hiding nothing.
    t.custom.isTopLevelPlacement,
    // Icon-chip spec (U4): fold so toggling the icon source or a config icon
    // change re-issues the task (the chip would otherwise go stale).
    barIconKey(t.custom.barIcon),
    // Per-state date-status cue: `type` no longer distinguishes these states —
    // it carries the colour flag for inverted dates alone — so inferred-start→
    // inferred-end leaves it identical while the stamped state class must
    // change. Fold it or the row never
    // re-issues and the bar keeps the previous state's cue.
    t.custom.dateStatusToken ?? '',
    // The display filter reads the date policy itself, and with indicators off nothing
    // else carries it: the state token is `undefined` and `type` flags only a swapped
    // span. Authoring the span the policy had already inferred then leaves every other
    // folded field identical, so without this the row never re-issues and Show-partial
    // / Show-undated go on filtering it on the status it used to have.
    t.custom.dateStatus,
    // Ghost runs: a holiday moved inside an unchanged span alters only these —
    // without the fold the diff-sync would skip the update and the ghost would
    // render on the wrong days until an unrelated edit.
    ghostRunsKey(t.custom.ghostRuns),
    // Occupancy: an instance-state flip (projected→completed) or a suppression
    // toggle can leave the span untouched while every piece must redraw.
    occupancyRunsKey(t.custom.occupancyRuns),
    t.custom.occupancyEnvelope === true,
    // Source-switcher mapping: fold so a family recomposition that leaves the
    // day runs identical still re-issues the row for the display filter.
    t.custom.hasRecurringOccupancy === true,
    // Calendar feed/timeblock colors can change without altering the row span
    // or title; fold the paint token so the live diff re-issues the task.
    t.custom.calendarItemColor ?? '',
    // Override dot: an interpretation-override change alters only the corner dot
    // and its tooltip within an otherwise-unchanged span — fold it so the
    // task re-issues instead of the dot going stale (R11).
    t.custom.interpretationOverridden ?? '',
    // Displayed property values (visible columns only — `properties` is already
    // scoped to them). Fold the *fingerprint-formatted* strings, not the raw
    // values: a raw Date/ISO-string/wrapper serializes non-deterministically and
    // would make every refresh look like a change (re-render storm). The
    // canonical formatter is locale-independent, so the display locale can never
    // perturb this key; the locale-formatted cell text is folded separately via
    // cellRendersKey, which re-issues the task when the rendered text changes.
    propertiesKey(t.custom.properties),
    // Rendered cell descriptors: fold the markdown source / text so an external
    // edit that changes what the cell renders (e.g. a wikilink target) re-issues
    // the task even when the formatted display text is unchanged.
    cellRendersKey(t.custom.cellRenders),
    // Incoming dependency edges feed the tooltip; fold them so an external
    // reltype/gap edit re-issues the task (the tooltip would otherwise go
    // stale — the task-side analogue of the gap-in-link-id fix, KTD6).
    incomingDepsKey(t.custom.incomingDeps),
    // Row editability gates the inline editors; fold it so a note converted
    // to/from a TaskNotes task re-issues the row with the right affordance.
    t.custom.editable,
  ]);
}

/**
 * Deterministic fingerprint of a task's icon-chip spec (`''` when no chip). Folds
 * `kind` so a Status↔Priority toggle re-syncs even when the two values share a color
 * and neither has a glyph (status ring vs priority dot differ only by `kind`), and
 * `completed` so a status flipping completion re-syncs (hollow ring vs filled disc
 * differ only by that flag).
 */
function barIconKey(icon: IconSpec | null): string {
  if (!icon) return '';
  const completedFlag = icon.completed ? 'c' : '';
  const glyphFlag = icon.glyph ? paletteGlyphKey(icon.glyph) : '';
  return `${icon.kind}:${icon.iconName ?? ''}:${icon.color}:${completedFlag}:${glyphFlag}`;
}

/** Deterministic fingerprint of a bar's ghost runs (order-preserving). */
function ghostRunsKey(runs: ReadonlyArray<{ startDate: string; days: number }> | undefined): string {
  if (!runs?.length) return '';
  return runs.map((run) => `${run.startDate}~${run.days}`).join('|');
}

/** Deterministic fingerprint of a task's incoming dependency edges. */
function incomingDepsKey(deps: IncomingDep[]): string {
  // The edge id rides along because the tooltip matches on it: an edge whose id
  // moved but whose wording did not must still re-issue its row, or the bar
  // keeps an id no arrow carries and the hovered edge resolves to nothing.
  return deps
    .map((d) => `${d.linkId}:${d.predecessorName}:${d.reltype}:${d.gap ?? ''}`)
    .join('|');
}

/** Deterministic fingerprint of a task's displayed property values. */
function propertiesKey(properties: Record<string, TypedValue> | undefined): string {
  if (!properties) return '';
  return Object.keys(properties)
    .sort((a, b) => a.localeCompare(b))
    .map((k) => `${k}=${fingerprintPropertyValue(properties[k])}`)
    .join('|');
}

/** Deterministic fingerprint of a task's rendered cell descriptors. */
function cellRendersKey(renders: Record<string, CellRender> | undefined): string {
  if (!renders) return '';
  return Object.keys(renders)
    .sort((a, b) => a.localeCompare(b))
    .map((k) => `${k}=${cellRenderKey(renders[k])}`)
    .join('|');
}

/** Normalise a parent ref for comparison (root/undefined collapse together). */
function parentKey(parent: string | undefined): string {
  return parent ?? '';
}

/**
 * The minimal set of SVAR actions to bring the store from `prev` (last applied)
 * to `next`, split by kind so the caller can sequence them safely against link
 * ops. Ordering guarantees:
 * - `deletes` are **leaf-first** (a parent `delete-task` cascades to children in
 *   SVAR, so children must be removed — or recognised as already gone — first).
 * - `adds` are **parent-first** (`add-task` requires the parent to already
 *   exist); a task whose parent is itself a new add is emitted after it.
 * - `moves` reparent in place via `move-task` (preserves the row's links),
 *   issued before updates so subsequent field updates land on the moved row.
 */
export interface TaskSyncPlan {
  moves: Array<{ id: string; parent: string | 0 }>;
  updates: Array<{ id: string; task: SvarTask }>;
  deletes: string[];
  adds: SvarTask[];
}

export function planTaskSync(prev: ReadonlyMap<string, SvarTask>, next: ReadonlyArray<SvarTask>): TaskSyncPlan {
  const nextById = new Map<string, SvarTask>();
  for (const t of next) nextById.set(t.id, t);

  const moves: TaskSyncPlan['moves'] = [];
  const updates: TaskSyncPlan['updates'] = [];
  const adds: SvarTask[] = [];

  for (const t of next) {
    const before = prev.get(t.id);
    if (!before) {
      adds.push(t);
      continue;
    }
    if (parentKey(before.parent) !== parentKey(t.parent)) {
      // Reparent in place (keeps the row + its links), then update fields.
      moves.push({ id: t.id, parent: t.parent ?? 0 });
    }
    if (taskStateKey(before) !== taskStateKey(t)) {
      updates.push({ id: t.id, task: t });
    }
  }

  // Deletes: ids present before but gone now, ordered leaf-first using the
  // pre-state parent chain (deeper rows — children — removed before parents).
  const goneIds: string[] = [];
  for (const id of prev.keys()) {
    if (!nextById.has(id)) goneIds.push(id);
  }
  const depthOf = (id: string): number => {
    let depth = 0;
    let cur = prev.get(id);
    const seen = new Set<string>();
    while (cur?.parent && prev.has(cur.parent) && !seen.has(cur.parent)) {
      seen.add(cur.parent);
      depth += 1;
      cur = prev.get(cur.parent);
    }
    return depth;
  };
  const deletes = [...goneIds].sort((a, b) => depthOf(b) - depthOf(a));

  return { moves, updates, deletes, adds: orderAddsParentFirst(adds) };
}

/** A sibling reorder step: place `id` immediately after `after` (same parent). */
export interface ReorderMove {
  id: string;
  after: string;
}

/**
 * Plan the minimal `move-task` (mode `after`) steps to put each parent's
 * children into `next`'s order. The diff-sync (`planTaskSync`) is keyed by id
 * and cannot reorder existing rows, so a pure reorder (e.g. a Base toolbar sort
 * change with the same task set) needs explicit moves. Within each parent
 * branch, chaining `move after the previous sibling` left-to-right yields the
 * target order regardless of the current order (moving a later sibling after an
 * earlier one pulls it out of its old slot). `move-task` with mode `after`
 * keeps the task under the same parent, so zoom/scroll survive (no re-init).
 *
 * Pure (no SVAR/DOM): the caller execs each step. Tree-preserving — siblings are
 * grouped by parent and only reordered within their branch.
 */
export function planReorder(
  next: ReadonlyArray<{ id: string; parent?: string }>,
): ReorderMove[] {
  const byParent = new Map<string, string[]>();
  for (const t of next) {
    const key = t.parent ?? '';
    let ids = byParent.get(key);
    if (!ids) {
      ids = [];
      byParent.set(key, ids);
    }
    ids.push(t.id);
  }
  const moves: ReorderMove[] = [];
  for (const ids of byParent.values()) {
    for (let i = 1; i < ids.length; i++) {
      moves.push({ id: ids[i]!, after: ids[i - 1]! });
    }
  }
  return moves;
}

/**
 * Order a set of to-add tasks so any task whose parent is also being added comes
 * after that parent. Tasks whose parent already exists (or is root) can go in
 * any order; a stable pass preserves the input order among ready tasks. An
 * orphan (parent neither pre-existing nor in the add set — should not happen for
 * well-formed instance trees) is re-parented to root so the add still applies.
 */
function orderAddsParentFirst(adds: ReadonlyArray<SvarTask>): SvarTask[] {
  const addIds = new Set(adds.map((t) => t.id));
  const emitted = new Set<string>();
  const ordered: SvarTask[] = [];
  let pending = [...adds];

  // Parent is "ready" if it isn't part of this add batch (pre-existing/root) or
  // it has already been emitted in an earlier round.
  const ready = (parent: string | undefined): boolean =>
    parent == null || !addIds.has(parent) || emitted.has(parent);

  let progressed = true;
  while (pending.length && progressed) {
    progressed = false;
    const stillPending: SvarTask[] = [];
    for (const t of pending) {
      if (ready(t.parent)) {
        ordered.push(t);
        emitted.add(t.id);
        progressed = true;
      } else {
        stillPending.push(t);
      }
    }
    pending = stillPending;
  }
  // Any remaining (cycle/orphan) — add at root so they are not silently dropped.
  for (const t of pending) {
    ordered.push({ ...t, parent: undefined });
  }
  return ordered;
}

/** A single Base sort entry (the structural subset of Obsidian's `BasesSortConfig`). */
export interface BaseSortEntry {
  property: string;
  direction: string;
}

/**
 * Fold the Base toolbar sort (`config.getSort()`) into a stable descriptor string
 * (plan 2026-06-22-002, U4/U5, KTD4). While an ephemeral column sort is active the
 * sync `$effect` compares this descriptor across refreshes to tell two cases apart:
 * the user re-sorted the Base toolbar (descriptor CHANGED → clear the ephemeral
 * override, R6) versus a plain data refresh (descriptor UNCHANGED → keep and
 * re-assert the ephemeral sort, R8).
 *
 * Folding the `{property, direction}` pairs — not a matched-row position
 * fingerprint — is the deliberate fix (KTD4): a position fingerprint
 * false-positives when a row is merely added to or removed from the Base result
 * (the matched sequence shifts with no toolbar-sort change), which would wrongly
 * clear the user's sort. The descriptor only changes when the sort key or
 * direction changes. Order is significant (compound sort), so the pairs are joined
 * in `getSort()` order. An empty/absent sort yields `''`.
 *
 * Pure (no Obsidian import — `ganttSync` is dependency-free); takes the structural
 * {@link BaseSortEntry} subset of `BasesSortConfig`.
 */
export function baseSortDescriptor(sort: ReadonlyArray<BaseSortEntry> | undefined): string {
  if (!sort || sort.length === 0) return '';
  return sort.map((s) => `${s.property}:${s.direction}`).join('|');
}

/**
 * Link diff. Link ids are deterministic from endpoints+type, so an endpoint or
 * type change yields a new id — handled as a delete of the old + add of the new.
 * `deletes` should be applied **before** task deletes (so a removed link goes
 * before its endpoint tasks), and `adds` **after** task adds (so both endpoints
 * exist). No id is preserved across an endpoint change, so there is no in-place
 * link update.
 */
export interface LinkSyncPlan {
  deletes: string[];
  adds: RenderLink[];
}

export function planLinkSync(prev: ReadonlyMap<string, RenderLink>, next: ReadonlyArray<RenderLink>): LinkSyncPlan {
  const nextIds = new Set(next.map((l) => l.id));
  const deletes: string[] = [];
  for (const id of prev.keys()) {
    if (!nextIds.has(id)) deletes.push(id);
  }
  const adds: RenderLink[] = [];
  for (const l of next) {
    if (!prev.has(l.id)) adds.push(l);
  }
  return { deletes, adds };
}

/**
 * Default structural-op threshold above which a sync should BULK-RESEED the SVAR
 * store instead of applying the diff instance-by-instance (#161 U6).
 *
 * Rationale (plan 2026-06-28-002, KTD3): a per-instance `api.exec` diff preserves
 * SVAR view state (zoom/scroll) and is the right tool for SMALL changes — an
 * interactive drag is 1–3 structural ops, a row-visibility toggle is 0 (it is a
 * display filter, not a task-set change). But a wholesale set replacement (search
 * clear / filter change re-expands the whole companion tree → hundreds–thousands
 * of adds/deletes) costs ~one DOM mutation storm per swing; a burst of those is the
 * ~25s #161 churn. Above this count, a single virtualized re-init (reseed) is both
 * cheaper and correct, and the lost zoom/scroll is meaningless because the displayed
 * set changed entirely. The value sits well above any realistic interactive edit and
 * well below a full set swap; it is intentionally one tunable constant.
 */
export const BULK_RESEED_OP_THRESHOLD = 150;

/**
 * Count the STRUCTURAL ops in a sync diff — task `adds + deletes + moves` plus link
 * `adds + deletes` (the ops that materialise or remove rows). In-place field
 * `updates` are EXCLUDED: a value-only refresh of a stable row set is cheap
 * incrementally and must keep its view state (a bulk field refresh stays incremental).
 *
 * Single source of truth for "how big is this diff" — shared by {@link shouldBulkReseed}
 * (the decision) and the caller's diagnostics, so the two can never diverge on what
 * counts as a structural op. Pure (no SVAR/DOM) → unit-testable in isolation.
 */
export function structuralOpCount(plan: TaskSyncPlan, linkPlan: LinkSyncPlan): number {
  return plan.adds.length + plan.deletes.length + plan.moves.length + linkPlan.adds.length + linkPlan.deletes.length;
}

/**
 * Decide whether a sync's diff is large enough to BULK-RESEED rather than apply
 * incrementally (#161 U6) — true when {@link structuralOpCount} strictly exceeds the
 * threshold. The caller (`GanttContainer`) asks the question and branches.
 *
 * @param plan - the task sync plan from {@link planTaskSync}.
 * @param linkPlan - the link sync plan from {@link planLinkSync}.
 * @param threshold - structural-op threshold; defaults to {@link BULK_RESEED_OP_THRESHOLD}.
 */
export function shouldBulkReseed(
  plan: TaskSyncPlan,
  linkPlan: LinkSyncPlan,
  threshold: number = BULK_RESEED_OP_THRESHOLD,
): boolean {
  return structuralOpCount(plan, linkPlan) > threshold;
}
