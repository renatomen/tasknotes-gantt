<script lang="ts">
  /**
   * One list of days in the calendar form, such as its events. An entry the form
   * cannot take apart, such as a period, is only announced, so it stays as the
   * author wrote it.
   */
  import type { DatedEntry } from './calendarEditorState';

  interface Props {
    entries: DatedEntry[];
    label: string;
    /** What one entry is called on the Add and Remove buttons. */
    entryName: string;
    /** Whether an entry can be made a marker on the chart. */
    canBeMarker?: boolean;
  }

  let { entries = $bindable(), label, entryName, canBeMarker = false }: Props = $props();
</script>

<fieldset class="og-cal-field">
  <legend class="og-cal-label">{label}</legend>
  {#each entries as entry, i (i)}
    {#if entry.raw === undefined}
      <div class={['og-cal-entry', canBeMarker && 'og-cal-entry-event']}>
        <input class="og-cal-control og-cal-narrow" type="date" bind:value={entry.date} />
        <input class="og-cal-control" type="text" bind:value={entry.name} placeholder="Name (optional)" />
        {#if canBeMarker}
          <label class="og-cal-check">
            <input type="checkbox" bind:checked={entry.marker} /> Marker
          </label>
        {/if}
        <button
          type="button"
          class="og-cal-remove"
          aria-label="Remove {entryName}"
          onclick={() => entries.splice(i, 1)}
        >Remove</button>
      </div>
    {:else}
      <div class="og-cal-readonly">Advanced entry — edit as markdown</div>
    {/if}
  {/each}
  <button
    type="button"
    class="og-cal-add"
    onclick={() => entries.push({ date: '', name: '' })}
  >+ Add {entryName}</button>
</fieldset>

<style>
  /* The form's own look, repeated here because Svelte scopes styles per
     component. The specs compare this list with one the form draws itself. */
  .og-cal-field {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    border: none;
    margin: 0;
    padding: 0;
    min-inline-size: 0;
  }

  .og-cal-label {
    font-size: var(--font-ui-small, 0.8125rem);
    font-weight: 500;
    color: var(--text-normal);
    padding: 0;
  }

  .og-cal-control {
    inline-size: 100%;
    box-sizing: border-box;
    padding: 0.4rem 0.55rem;
    font-size: var(--font-ui-small, 0.8125rem);
    color: var(--text-normal);
    background: var(--background-primary);
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--radius-s, 4px);
  }
  .og-cal-control:hover {
    border-color: var(--background-modifier-border-hover);
  }
  .og-cal-control:focus {
    outline: none;
    border-color: var(--interactive-accent);
    box-shadow: 0 0 0 2px var(--background-modifier-border-focus, transparent);
  }

  .og-cal-narrow {
    inline-size: auto;
    min-inline-size: 9rem;
    max-inline-size: 12rem;
  }

  /* Aligned entry grid — date · name · (marker) · remove line up down the
     list so multiple exceptions read as rows of one table. */
  .og-cal-entry {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr) max-content;
    align-items: center;
    gap: 0.5rem;
  }
  .og-cal-entry-event {
    grid-template-columns: max-content minmax(0, 1fr) max-content max-content;
  }

  .og-cal-check {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-muted);
    white-space: nowrap;
  }

  .og-cal-add {
    align-self: flex-start;
    margin-top: 0.15rem;
    padding: 0.3rem 0.6rem;
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-muted);
    background: transparent;
    border: 1px dashed var(--background-modifier-border);
    border-radius: var(--radius-s, 4px);
    cursor: pointer;
  }
  .og-cal-add:hover {
    color: var(--text-normal);
    border-color: var(--background-modifier-border-hover);
  }
  .og-cal-remove {
    padding: 0.3rem 0.5rem;
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-muted);
    background: transparent;
    border: none;
    cursor: pointer;
  }
  .og-cal-remove:hover {
    color: var(--text-error);
  }

  .og-cal-readonly {
    padding: 0.4rem 0.55rem;
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-faint);
    font-style: italic;
    background: var(--background-secondary);
    border-radius: var(--radius-s, 4px);
  }

  @media (max-width: 30rem) {
    .og-cal-entry,
    .og-cal-entry-event {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
