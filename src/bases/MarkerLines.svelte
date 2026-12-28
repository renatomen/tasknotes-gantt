<script lang="ts">
  /**
   * The calendar markers and the today line, drawn over the chart. Which lines
   * there are, and where they stand, is decided in markerOverlay.ts.
   */
  /* global Element, HTMLElement */
  import type { MarkerOverlayEntry } from './markerOverlay';

  interface Props {
    entries: readonly MarkerOverlayEntry[];
    /** The Gantt view whose chart the lines belong to. */
    ganttRoot: HTMLElement | undefined;
  }

  let { entries, ganttRoot }: Props = $props();

  /** One label and the gap under it, for markers that share a position. */
  const LABEL_ROW_PX = 26;

  /** Host the overlay inside SVAR's own content area so it scrolls with it. */
  function hostInChartArea(node: Element): (() => void) | undefined {
    const area = ganttRoot?.querySelector('.wx-area');
    if (!area || node.parentElement === area) return undefined;
    const origin = node.parentElement;
    area.appendChild(node);
    return () => {
      if (origin && node.parentElement === area) origin.appendChild(node);
    };
  }
</script>

{#if entries.length > 0}
  <div class="og-marker-overlay" {@attach hostInChartArea}>
    {#each entries as entry (entry.id)}
      <div
        class="og-marker"
        class:og-marker-today={entry.isToday}
        style="left:{entry.xFraction * 100}%; --og-marker-color:{entry.color};"
        title={entry.title}
        data-og-marker={entry.isToday ? 'today' : entry.label}
      >
        <span class="og-marker-label" style="top:{entry.stackIndex * LABEL_ROW_PX}px">{entry.label}</span>
      </div>
    {/each}
  </div>
{/if}

<style>
  /* Marker overlay: absolutely positioned inside SVAR's chart content area
     (reparented there on mount), so lines track content scroll and full width.
     Non-interactive — it must never intercept a bar drag or a cell click. */
  /* Matches SVAR's own marker treatment (2px filled line, chip inheriting the
     line's colour, marker font/colour from its theme variables) so the
     hand-rolled overlay is indistinguishable from the library's. The one
     deliberate difference: SVAR extends its chip leftward from the line via a
     double scaleX(-1); ours centres on the line instead. */
  .og-marker-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    /* SVAR draws its own markers at 4 — above the bars. */
    z-index: 4;
  }

  .og-marker {
    position: absolute;
    top: 0;
    height: 100%;
    width: 2px;
    user-select: none;
    background: var(--og-marker-color, var(--wx-gantt-marker-color));
  }

  /* The generated today line rides above authored markers when they collide. */
  .og-marker-today {
    z-index: 1;
  }

  .og-marker-label {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    padding: 4px 8px;
    border-radius: 4px;
    font: var(--wx-gantt-marker-font);
    color: var(--wx-gantt-marker-font-color, #fff);
    /* Inherited from the line, so chip and line always share one colour. */
    background-color: inherit;
    white-space: nowrap;
    /* The layer is inert so it can never swallow a bar drag, but the label
       itself must be hoverable — its title is the only place a collapsed
       group's members are listed. */
    pointer-events: auto;
    /* Tooltips carry the full text, so a label may be clipped, never wrapped. */
    max-width: 200px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
