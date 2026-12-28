<script lang="ts">
  /** What is wrong with one field, or with one section, of the calendar form. */
  interface Props {
    message: string | null | undefined;
  }

  const { message }: Props = $props();
</script>

{#if message}<span class="og-cal-error">{message}</span>{/if}

<style>
  .og-cal-error {
    font-size: var(--font-ui-smaller, 0.75rem);
    color: var(--text-error);
  }
</style>
