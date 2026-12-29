<script lang="ts">
  /** What the calendar form asks of a calendar: when it works, and its exceptions. */
  /* global HTMLInputElement */
  import { hasAvailabilityBlocks, type EditorFormState, type FieldErrors } from './calendarEditorState';
  import { formatUtcOffset, scheduleMinutelyOffsetRefresh } from './timezoneOffset';
  import DatedEntryList from './DatedEntryList.svelte';
  import FieldError from './FieldError.svelte';
  import FormSection from './FormSection.svelte';
  import WorkingPatternEditor from './WorkingPatternEditor.svelte';

  interface Props {
    form: EditorFormState;
    errors: FieldErrors;
    /** Attach the searchable IANA-timezone picker to the timezone input. */
    attachTimezoneSuggest?: (input: HTMLInputElement) => (() => void) | void;
  }

  let { form = $bindable(), errors, attachTimezoneSuggest }: Props = $props();

  // Live, DST-aware offset for the chosen zone — computed offline via Intl, a
  // hint only; the note always persists the IANA name, never the offset.
  //
  // The hint says "Currently", so it must not fossilise: a form left open across
  // a DST transition would otherwise show the pre-transition offset forever,
  // because the derivation had no time dependency. A minutely tick is ample —
  // offsets only ever change on whole-minute boundaries.
  let offsetClock = $state(0);
  $effect(() =>
    scheduleMinutelyOffsetRefresh(() => {
      offsetClock++;
    }),
  );
  const timezoneOffset = $derived.by(() => {
    void offsetClock;
    return form.timezone.trim() === '' ? null : formatUtcOffset(form.timezone);
  });

  /** Svelte action: attach the searchable timezone picker, closing it on unmount. */
  function timezoneSuggest(node: HTMLInputElement) {
    const dispose = attachTimezoneSuggest?.(node);
    return {
      destroy() {
        dispose?.();
      },
    };
  }
</script>

<FormSection title="Working schedule">
  <div class="og-cal-field">
    <span class="og-cal-label">Working pattern</span>
    <WorkingPatternEditor bind:value={form.pattern} />
    <FieldError message={errors.pattern} />
  </div>

  <label class="og-cal-field">
    <span class="og-cal-label">Anchor date</span>
    <input class="og-cal-control og-cal-narrow" type="date" bind:value={form.patternStart} />
    <small class="og-cal-hint">Only needed when the pattern repeats by interval or count.</small>
    <FieldError message={errors.patternStart} />
  </label>

  <fieldset class="og-cal-field">
    <legend class="og-cal-label">Working hours</legend>
    {#each form.workingHours as _hours, i (i)}
      <div class="og-cal-entry og-cal-entry-hours">
        <input
          class="og-cal-control"
          type="text"
          bind:value={form.workingHours[i]}
          placeholder="09:00-17:00"
        />
        <button
          type="button"
          class="og-cal-remove"
          aria-label="Remove hours"
          onclick={() => form.workingHours.splice(i, 1)}
        >Remove</button>
      </div>
    {/each}
    <button
      type="button"
      class="og-cal-add"
      onclick={() => form.workingHours.push('09:00-17:00')}
    >+ Add hours</button>
    <FieldError message={errors.workingHours} />
  </fieldset>

  <label class="og-cal-field">
    <span class="og-cal-label">Timezone</span>
    <input
      class="og-cal-control"
      type="text"
      bind:value={form.timezone}
      placeholder="Search a timezone (e.g. Pacific/Auckland)"
      use:timezoneSuggest
    />
    <small class="og-cal-hint">
      {#if timezoneOffset}Currently {timezoneOffset} · {/if}Recorded now; honoured once hour-level
      scheduling ships.
    </small>
    <FieldError message={errors.timezone} />
  </label>
</FormSection>

<FormSection title="Exceptions">
  <DatedEntryList bind:entries={form.nonWorking} label="Non-working days" entryName="non-working day" />
  <DatedEntryList bind:entries={form.events} label="Events" entryName="event" canBeMarker />
  <FieldError message={errors.dates} />

  {#if hasAvailabilityBlocks(form)}
    <div class="og-cal-readonly">
      Availability blocks are set on this calendar — edit them as markdown for now.
    </div>
  {/if}
</FormSection>

<style>
  /* The form's own look, repeated here because Svelte scopes styles per
     component. */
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
  /* Date and short-range fields do not need the full line width. */
  .og-cal-narrow {
    inline-size: auto;
    min-inline-size: 9rem;
    max-inline-size: 12rem;
  }

  .og-cal-hint {
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-faint);
  }

  /* Aligned entry grid, so that a list reads as the rows of one table. */
  .og-cal-entry {
    display: grid;
    align-items: center;
    gap: 0.5rem;
  }
  /* A single short field keeps Remove adjacent, not stranded across the row. */
  .og-cal-entry-hours {
    grid-template-columns: minmax(9rem, 12rem) max-content;
    justify-content: start;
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
    .og-cal-entry-hours {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
