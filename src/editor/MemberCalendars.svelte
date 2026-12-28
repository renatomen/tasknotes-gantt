<script lang="ts">
  /** What the calendar form asks of a calendar set: the calendars it combines. */
  /* global HTMLInputElement */
  import FieldError from './FieldError.svelte';
  import FormSection from './FormSection.svelte';

  interface Props {
    members: string[];
    error: string | undefined;
    /**
     * Attach the vault `[[` suggester to a member input once it mounts,
     * returning a disposer that tears the suggester down when the input goes.
     */
    attachMemberSuggest?: (input: HTMLInputElement, index: number) => (() => void) | void;
  }

  let { members = $bindable(), error, attachMemberSuggest }: Props = $props();

  /** Svelte action: wire the vault `[[` suggester onto a member input, and
      close it when the input unmounts so no popover or keymap scope lingers. */
  function memberSuggest(node: HTMLInputElement, index: number) {
    const dispose = attachMemberSuggest?.(node, index);
    return {
      destroy() {
        dispose?.();
      },
    };
  }
</script>

<FormSection title="Member calendars">
  <fieldset class="og-cal-field">
    {#each members as _member, i (i)}
      <div class="og-cal-entry og-cal-entry-member">
        <input
          class="og-cal-control"
          type="text"
          bind:value={members[i]}
          placeholder="[[Calendar note]]"
          use:memberSuggest={i}
        />
        <button
          type="button"
          class="og-cal-remove"
          aria-label="Remove member"
          onclick={() => members.splice(i, 1)}
        >Remove</button>
      </div>
    {/each}
    <button type="button" class="og-cal-add" onclick={() => members.push('')}>
      + Add member
    </button>
    <FieldError message={error} />
  </fieldset>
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

  /* Aligned entry grid, so that a list reads as the rows of one table. */
  .og-cal-entry {
    display: grid;
    align-items: center;
    gap: 0.5rem;
  }
  .og-cal-entry-member {
    grid-template-columns: minmax(0, 1fr) max-content;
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

  @media (max-width: 30rem) {
    .og-cal-entry-member {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
