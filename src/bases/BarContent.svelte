<script lang="ts">
  // SVAR `taskTemplate` component: renders a bar's content — the task text, plus
  // an optional neutral icon chip (status/priority) seated left of the text. It
  // reproduces SVAR's default `.wx-content` verbatim (so the date-status CSS
  // hooks and text styling are preserved) and adds the chip only when the icon
  // spec is present. When `custom.barIcon` is null (icon source `none`, or the
  // value is absent from the palette) it renders exactly the pristine content.
  //
  // A working-time-stretched bar (custom.ghostRuns present) instead renders as
  // pieces on the shared bar-as-ruler substrate: working stretches solid,
  // blocked stretches at 15% opacity so the shaded background reads through.
  // The host bar gets SVAR's own `wx-split` class stamped, which satisfies the
  // library's transparency condition instead of fighting its fill rule. When
  // the scale snapshot is unavailable the bar degrades to its continuous form.
  //
  // A row with occurrences (custom.occupancyRuns) renders on the same substrate,
  // drawn by Occurrences. Which of these a bar is, is decided in barBody.ts.
  //
  // Passed once as a stable prop to `<Gantt>` (see GanttContainer) — SVAR's
  // reinitStore does not read taskTemplate, so this never re-inits the store.
  /* global Element, HTMLElement */
  import type { IInnerApi } from '@svar-ui/svelte-gantt';
  import Occurrences from './Occurrences.svelte';
  import PaletteMark from './PaletteMark.svelte';
  import { asPercent, describeBarBody, labelLimitOf, type BarFacts } from './barBody';
  import { stopDragEvents } from './barDragGuard';
  import type { IconSpec } from './barTreatment';
  import { drawnIcon } from './paletteIcon';
  import type { EstimateMeaning } from './viewOptions';
  import { scaleSnapshot } from '../render/svarContract';
  import { findHostBar, stampOnHostBar } from './hostBarStamp';
  import {
    GANTT_VISUAL_CLASS_TOKENS as visualClasses,
    isNonAuthoredEdgeToken,
  } from './visualSemantics';

  // SVAR's taskTemplate is typed Component<{data, api, onaction}>; declare all
  // three so the assignment typechecks. Fields are optional/loose so SVAR's
  // ITask is assignable to `data`. `custom.barIcon` / `custom.ghostRuns` are
  // attached by ganttSync.buildSvarTasks.
  interface Props {
    data: BarFacts & {
      text?: string;
      /** SVAR's rendered bar width in pixels. */
      $w?: number;
      custom?: {
        sourceTaskId?: string;
        barIcon?: IconSpec | null;
        calendarItemColor?: string;
        dateStatusToken?: string;
        interpretationOverridden?: EstimateMeaning;
      };
    };
    api?: IInnerApi;
    onaction?: (ev: { action: string; data: Record<string, unknown> }) => void;
  }
  let { data, api }: Props = $props();

  const spec = $derived(data?.custom?.barIcon ?? null);

  // The torn-edge treatment cuts an alpha mask out of the bar's painted body.
  // The host cannot carry that mask: SVAR hangs the dependency link handles,
  // the link-delete buttons and the hover/selection feedback off it, and a
  // host-level mask would clip them all away. So a torn bar goes wx-split (the
  // host stops painting by SVAR's own rule) and renders one extra layer that
  // paints the bar's effective fill and takes the cut in its place.
  const tornBody = $derived(isNonAuthoredEdgeToken(data?.custom?.dateStatusToken));

  // The per-task override dot (R11): a tooltip only when this task's effective
  // Estimate meaning differs from the view default, else null (no dot). It names
  // both the effective interpretation and the default it overrides — direction
  // lives in the tooltip, never a second on-bar glyph.
  const overrideTooltip = $derived.by((): string | null => {
    switch (data?.custom?.interpretationOverridden) {
      case 'working-days':
        return "Estimate meaning: working days — overrides the view's calendar-days default";
      case 'calendar-days':
        return "Estimate meaning: calendar days — overrides the view's working-days default";
      default:
        return null;
    }
  });

  // Recurring rows draw their occurrences at every zoom, with only indicative
  // edges past day/hour; an external series row falls back to a dashed spine
  // there, never a solid continuous claim.
  const body = $derived(describeBarBody(data, () => (api ? scaleSnapshot(api) : null)));
  const showsPlainBar = $derived(body.showsPlainBar);

  const barWidthPx = $derived(data.$w ?? 0);
  const labelLimit = $derived(labelLimitOf(body, barWidthPx));

  /**
   * Stamp SVAR's own `wx-split` class on the host bar so its
   * `.wx-task:not(.wx-split)` fill rule steps aside and its transparent rule
   * applies — no `!important` contest with the library's scoped styles.
   *
   * The wrapper is a direct child of the bar here, and the stricter walk is
   * deliberate: it is the pieces' own host that must go split, never some
   * ancestor bar a future nesting change might introduce.
   */
  function markBarSplit(node: Element): (() => void) | undefined {
    const bar = node.parentElement;
    if (!bar?.classList.contains(visualClasses.bar)) return undefined;
    return stampOnHostBar(bar, ['wx-split']);
  }

  /**
   * Conditional {@link markBarSplit}: an occupancy ENVELOPE goes transparent so
   * only its pieces paint (the plain scheduled→due bar is suppressed); with the
   * family off the host bar keeps its fill and the recorded pieces overlay it.
   */
  function markBarSplitWhen(enabled: boolean) {
    return (node: Element): (() => void) | undefined =>
      enabled ? markBarSplit(node) : undefined;
  }

  function colorCalendarItemBar(color: string | undefined) {
    return (node: Element): (() => void) | undefined => {
      if (!color) return undefined;
      // Narrowed here, not in findHostBar: this attachment is the only one that
      // needs `.style`, and a realm-bound instanceof in the shared walk would
      // no-op every caller inside an Obsidian pop-out window.
      const bar = findHostBar(node, visualClasses.bar);
      if (!(bar instanceof HTMLElement)) return undefined;
      const eventColor = bar.style.getPropertyValue('--og-event-color');
      const ghostFill = bar.style.getPropertyValue('--og-ghost-fill');
      const wasSourceColored = bar.hasAttribute('data-og-source-colored');
      bar.style.setProperty('--og-event-color', color);
      bar.style.setProperty('--og-ghost-fill', color);
      bar.setAttribute('data-og-source-colored', '');
      return () => {
        eventColor
          ? bar.style.setProperty('--og-event-color', eventColor)
          : bar.style.removeProperty('--og-event-color');
        ghostFill
          ? bar.style.setProperty('--og-ghost-fill', ghostFill)
          : bar.style.removeProperty('--og-ghost-fill');
        if (!wasSourceColored) bar.removeAttribute('data-og-source-colored');
      };
    };
  }

  /**
   * Stamp the row's per-state date-status class on the host bar, so each
   * inferred/placeholder/swapped state can be styled distinctly. The state rides
   * per-instance `custom` rather than the bar's `type`, which SVAR
   * whole-string-matches against a pre-registered set — a per-state type id
   * would multiply that set.
   *
   * A torn token also stamps SVAR's own `wx-split` — the host stops painting by
   * the library's rule and the torn `.og-bar-body` paints the cut body instead.
   * Both classes ride one stamp, so they are re-asserted together; on a bar
   * that is also stretched or enveloped, `wx-split` is co-owned with
   * {@link markBarSplit} (see the stamping module for why that converges).
   */
  function markBarDateStatus(token: string | undefined) {
    return (node: Element): (() => void) | undefined => {
      if (!token) return undefined;
      const bar = findHostBar(node, visualClasses.bar);
      if (!bar) return undefined;
      const tokens = isNonAuthoredEdgeToken(token) ? [token, 'wx-split'] : [token];
      return stampOnHostBar(bar, tokens);
    };
  }

  /**
   * Attach the upper-left corner override dot to the host bar (R11). Mirrors
   * {@link markBarSplit} but walks to the nearest `.wx-bar` ancestor (the dot
   * must anchor to the bar in both the plain and ghost-run branches) and appends
   * a real dot element carrying its own `title`, so hovering the dot — not the
   * whole bar — names the interpretation, coexisting with the bar's SVAR tooltip.
   * A `null` tooltip (task not overridden) is a no-op.
   */
  function markBarOverridden(tooltip: string | null) {
    return (node: Element): (() => void) | undefined => {
      if (!tooltip) return undefined;
      const bar = findHostBar(node, visualClasses.bar);
      if (!bar) return undefined;
      const dot = document.createElement('span');
      dot.className = visualClasses.overrideDot;
      dot.title = tooltip;
      // The dot sits on the bar's top-left corner — SVAR's start-resize zone —
      // so inspecting the indicator (including a long-press on touch) must not
      // move the start date.
      const removeDragStops = stopDragEvents(dot);
      bar.appendChild(dot);
      return () => {
        removeDragStops();
        dot.remove();
      };
    };
  }
</script>

{#snippet barContent()}
  <div
    class="wx-content"
    class:og-ghost-label={body.kind !== 'whole'}
    class:og-label-limited={labelLimit !== null}
    style:--og-label-limit={labelLimit === null ? undefined : asPercent(labelLimit)}
    {@attach colorCalendarItemBar(data?.custom?.calendarItemColor)}
    {@attach markBarDateStatus(data?.custom?.dateStatusToken)}
    {@attach markBarOverridden(overrideTooltip)}
  >
    {#if spec}
      <span class="og-bar-chip">
        <PaletteMark drawn={drawnIcon(spec)} color={spec.color} />
      </span>
    {/if}<span class="og-bar-text">{data.text ?? ''}</span>
  </div>
{/snippet}

{#if tornBody && showsPlainBar}
  <!-- Painted only where the bar has no piece surfaces of its own: on a plain
       torn bar it IS the body; on an occupancy overlay it is the plain span the
       recorded pieces sit on. Ghost/envelope pieces carry their own paints — an
       opaque body under them would flood the piece gaps. -->
  <div class="og-bar-body"></div>
{/if}
{#if body.kind === 'whole'}
  {@render barContent()}
{:else}
  <div
    class="og-ghost-runs"
    class:og-occupancy-overlay={showsPlainBar}
    {@attach markBarSplitWhen(!showsPlainBar)}
  >
    {#if body.kind === 'stretched'}
      {#each body.pieces as piece, index (index)}
        <div
          class="og-ghost-run"
          class:og-ghost-blocked={piece.blocked}
          class:og-piece-first={index === 0}
          class:og-piece-last={index === body.pieces.length - 1}
          style="left:{asPercent(piece.left)};width:{asPercent(piece.width)};"
        ></div>
      {/each}
    {:else}
      <Occurrences
        drawn={body}
        draggable={showsPlainBar}
        {barWidthPx}
        ownerPath={data.custom?.sourceTaskId}
      />
    {/if}
    {@render barContent()}
  </div>
{/if}
