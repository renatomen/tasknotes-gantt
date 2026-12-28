<script lang="ts">
  /** A titled group of fields in the calendar form. */
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    children: Snippet;
  }

  const { title, children }: Props = $props();
</script>

<section class="og-cal-group">
  <h3 class="og-cal-group-title">{title}</h3>
  {@render children()}
</section>

<style>
  .og-cal-group {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  /* Eyebrow section labels — quiet, so the fields are the focus. */
  .og-cal-group-title {
    margin: 0;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid var(--background-modifier-border);
    font-size: var(--font-ui-smaller, 0.75rem);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
</style>
