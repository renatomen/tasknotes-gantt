<script lang="ts">
  /** One preview of a calendar or of a calendar set, or what the set needs before it has one. */
  import type { ParsedCalendar } from '../controller/calendar/schema';
  import type { CalendarSetPreview } from './calendarSetPreview';
  import { ganttStripLayoutFor } from './ganttStripLayout';
  import GanttStripPreview from './GanttStripPreview.svelte';
  import { weekLayoutFor } from './weekPreviewLayout';
  import WeekPreview from './WeekPreview.svelte';
  import { yearLayoutFor } from './yearGridLayout';
  import YearGrid from './YearGrid.svelte';

  interface Props {
    preview: 'week' | 'strip' | 'year';
    definition: ParsedCalendar;
    /** The member calendars of a set combined, or null for a single calendar. */
    setPreview: CalendarSetPreview | null;
    /** The year the year preview shows. */
    year: number;
  }

  let { preview, definition, setPreview, year = $bindable() }: Props = $props();

  const weekLayout = $derived(setPreview?.layouts.week ?? weekLayoutFor(definition));
  const stripLayout = $derived(setPreview?.layouts.strip ?? ganttStripLayoutFor(definition));
  const yearLayout = $derived(setPreview?.layouts.year ?? yearLayoutFor(definition, year));

  function stepYear(delta: number): void {
    year += delta;
  }
</script>

{#snippet setLegend()}
  {#if setPreview}
    <div class="og-cal-legend">
      <span class="og-cal-legend-key"><i class="og-cal-legend-swatch og-cal-legend-working"></i> Working</span>
      <span class="og-cal-legend-key"><i class="og-cal-legend-swatch og-cal-legend-off"></i> Non-working</span>
      <span class="og-cal-legend-key"><i class="og-cal-legend-swatch og-cal-legend-conflict"></i> Conflict</span>
    </div>
  {/if}
{/snippet}

{#if setPreview?.calendarCount === 0}
  <p class="og-cal-empty">Add member calendars to preview the set’s combined working time.</p>
{:else if preview === 'week'}
  <WeekPreview layout={weekLayout} />
  {@render setLegend()}
{:else if preview === 'strip'}
  <GanttStripPreview layout={stripLayout} />
  {@render setLegend()}
{:else}
  <YearGrid layout={yearLayout} {year} onYear={stepYear} />
{/if}

<style>
  /* Guidance shown for a set with no resolved members, instead of an all-working
     union grid that would masquerade as a real calendar. */
  .og-cal-empty {
    margin: 0;
    font-size: var(--font-ui-small, 0.8125rem);
    color: var(--text-muted);
  }

  /* Always-visible legend for the set previews (the year grid carries its own). */
  .og-cal-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1rem;
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-muted);
  }
  .og-cal-legend-key {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .og-cal-legend-swatch {
    inline-size: 0.75rem;
    block-size: 0.75rem;
    border-radius: 2px;
  }
  .og-cal-legend-working {
    background: var(--background-modifier-border);
  }
  .og-cal-legend-off {
    background: color-mix(in srgb, var(--color-red, #d9534f) 55%, var(--background-primary));
  }
  .og-cal-legend-conflict {
    background:
      repeating-linear-gradient(
        -45deg,
        var(--background-modifier-error, #e5534b) 0,
        var(--background-modifier-error, #e5534b) 2px,
        transparent 2px,
        transparent 4px
      ),
      color-mix(in srgb, var(--background-modifier-error, #e5534b) 40%, var(--background-primary));
  }
</style>
