<script lang="ts">
  import type { LegendIconSample, LegendSampleDescriptor } from './legendCatalog';
  import PaletteMark from './PaletteMark.svelte';
  import { drawnIcon } from './paletteIcon';
  import { GANTT_VISUAL_CLASS_TOKENS as classes } from './visualSemantics';

  let { sample }: { sample: LegendSampleDescriptor } = $props();

  function descriptorStyle(descriptor: LegendSampleDescriptor): string {
    return Object.entries(descriptor.cssVariables ?? {})
      .map(([name, value]) => `${name}:${value}`)
      .join(';');
  }

  const className = (tokens: string[]): string => tokens.join(' ');
  const percentage = (value: number): string => `${value * 100}%`;
</script>

<div
  class="og-legend-sample"
  class:og-legend-icon-sample={sample.kind === 'icon-set'}
  class:og-legend-non-working-shaded={sample.shadedBehind}
  style={descriptorStyle(sample)}
  aria-hidden="true"
>
  {@render drawing(sample)}
</div>

{#snippet icon(descriptor: LegendIconSample)}
  <span class={classes.iconChip} aria-hidden="true">
    <PaletteMark drawn={drawnIcon(descriptor)} color={descriptor.color} />
  </span>
{/snippet}

{#snippet drawing(descriptor: LegendSampleDescriptor)}
  {#if descriptor.kind === 'bar' || descriptor.kind === 'decoration'}
    <div
      class={`og-legend-bar ${className(descriptor.classTokens)}`}
      class:og-legend-torn-edges={descriptor.tornEdges}
      class:og-legend-wrong-order-fill={descriptor.wrongOrderFill}
      style={descriptorStyle(descriptor)}
    >
      {#if descriptor.icons?.[0]}{@render icon(descriptor.icons[0])}{/if}
      {#if descriptor.cornerDot}<span class={classes.overrideDot}></span>{/if}
    </div>
  {:else if descriptor.kind === 'icon-set'}
    <div class="og-legend-icons">
      {#each descriptor.icons ?? [] as item, index (`${item.kind}-${item.color}-${index}`)}
        {@render icon(item)}
      {/each}
    </div>
  {:else if descriptor.kind === 'progress'}
    <div class={`og-legend-bar ${className(descriptor.classTokens)}`} style={descriptorStyle(descriptor)}>
      <div class={classes.progressWrapper}><div class={classes.progressFill}></div></div>
    </div>
  {:else if descriptor.kind === 'link'}
    <div class={`og-legend-link ${className(descriptor.classTokens)}`}>
      <span class="og-legend-link-node"></span><span class={classes.dependencyLine}></span><span class="og-legend-link-arrow"></span>
    </div>
  {:else if descriptor.kind === 'shading'}
    <div
      class={`og-legend-shading ${className(descriptor.classTokens)}`}
      class:og-legend-shading-cells={descriptor.dayCells}
      style={descriptorStyle(descriptor)}
    ></div>
  {:else if descriptor.kind === 'marker'}
    <div class="og-legend-marker-frame" style={descriptorStyle(descriptor)}>
      <span class={className(descriptor.classTokens)}></span>
    </div>
  {:else if descriptor.kind === 'pieces'}
    <div class={`${className(descriptor.classTokens)} og-legend-pieces`} style={descriptorStyle(descriptor)}>
      {#each descriptor.pieces ?? [] as piece, index (index)}
        <span
          class={`${className(piece.classTokens)} og-piece-${piece.treatment}`}
          style={`left:${percentage(piece.start)};width:${percentage(piece.width)}`}
        ></span>
      {/each}
      {#if descriptor.pieceEnvelopeClassTokens?.length}
        <span
          class={`${className(descriptor.pieceEnvelopeClassTokens)} og-legend-piece-envelope`}
        ></span>
      {/if}
    </div>
  {:else if descriptor.kind === 'line'}
    <div class="og-legend-line-frame" style={descriptorStyle(descriptor)}>
      <span class={className(descriptor.classTokens)}></span>
    </div>
  {:else if descriptor.kind === 'overrun'}
    <div class="og-legend-overrun-frame" style={descriptorStyle(descriptor)}>
      <div class="og-legend-overrun-bar">
        <span class={className(descriptor.classTokens)}></span>
        <span class={classes.overrunSquare}></span>
        <span class={classes.overrunLine}></span>
      </div>
    </div>
  {/if}
{/snippet}

<style>
  .og-legend-sample {
    position: relative;
    height: 34px;
    overflow: visible;
  }
  .og-legend-non-working-shaded {
    background: linear-gradient(
      to right,
      transparent 0 32%,
      var(--og-legend-shading-background) 32% 56%,
      transparent 56%
    );
  }
  .og-legend-icon-sample { height: auto; min-height: 34px; }

  .og-legend-sample :global(.wx-bar),
  .og-legend-bar {
    position: absolute;
    inset: 7px 2px;
    inset-inline-end: var(--og-legend-estimate-end-inset, 2px);
    box-sizing: border-box;
    display: flex;
    align-items: center;
    min-width: 0;
    background-color: var(--wx-gantt-task-color, #3d8de6);
    border-radius: var(--wx-gantt-bar-border-radius, 2px);
  }
  .og-legend-sample > .og-legend-bar:global(.og-instance) {
    top: 7px;
    height: 20px;
  }
  .og-legend-bar :global(.og-bar-chip) { margin-left: 8px; }
  /*
   * The torn swatch consumes the chart's own teeth variables so any tuning of
   * the production cut re-shapes this sample with it; the fallbacks mirror the
   * chart's values for a legend rendered outside one. Both edges are torn
   * because the entry's copy explains both, and the torn sides shed their
   * corner radius exactly as production bars do.
   */
  .og-legend-sample .og-legend-bar.og-legend-torn-edges {
    --og-legend-tooth: min(
      var(--og-zigzag-depth, 4px),
      var(--og-zigzag-surface-ceiling, 40%)
    );
    border-radius: 0;
    -webkit-mask-image:
      var(--og-zigzag-teeth-start, conic-gradient(from 0deg at 0px 50%, #0000 0deg 45deg, #000 45deg 135deg, #0000 135deg 360deg)),
      var(--og-zigzag-teeth-end, conic-gradient(from 0deg at 100% 50%, #0000 0deg 225deg, #000 225deg 315deg, #0000 315deg 360deg)),
      var(--og-zigzag-middle, linear-gradient(#000, #000));
    mask-image:
      var(--og-zigzag-teeth-start, conic-gradient(from 0deg at 0px 50%, #0000 0deg 45deg, #000 45deg 135deg, #0000 135deg 360deg)),
      var(--og-zigzag-teeth-end, conic-gradient(from 0deg at 100% 50%, #0000 0deg 225deg, #000 225deg 315deg, #0000 315deg 360deg)),
      var(--og-zigzag-middle, linear-gradient(#000, #000));
    -webkit-mask-size:
      var(--og-legend-tooth) var(--og-zigzag-period, 8px),
      var(--og-legend-tooth) var(--og-zigzag-period, 8px),
      calc(100% - var(--og-legend-tooth) * 2) 100%;
    mask-size:
      var(--og-legend-tooth) var(--og-zigzag-period, 8px),
      var(--og-legend-tooth) var(--og-zigzag-period, 8px),
      calc(100% - var(--og-legend-tooth) * 2) 100%;
    -webkit-mask-position:
      left top,
      right top,
      center top;
    mask-position:
      left top,
      right top,
      center top;
    -webkit-mask-repeat: repeat-y, repeat-y, no-repeat;
    mask-repeat: repeat-y, repeat-y, no-repeat;
  }
  /*
   * The strip accent is a host-level `::before` that would paint straight over
   * the leading teeth — the same collision production resolves by starting the
   * accent at the tooth depth and capping it between the teeth.
   */
  .og-legend-sample .og-legend-bar.og-legend-torn-edges::before {
    left: var(--og-zigzag-depth, 4px) !important;
    max-width: calc(100% - var(--og-zigzag-depth, 4px) * 2) !important;
  }

  .og-legend-sample .og-legend-bar.og-legend-wrong-order-fill {
    background-color: var(--og-date-status-fill, #e67e22) !important;
    border: 0 !important;
  }

  .og-legend-sample :global(.wx-progress-wrapper) { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; }
  .og-legend-sample :global(.wx-progress-percent) { width: 58%; height: 100%; background: var(--wx-gantt-task-fill-color, rgba(0,0,0,.25)); }

  .og-legend-icons {
    min-height: 34px;
    display: flex;
    flex-wrap: wrap;
    align-content: center;
    align-items: center;
    gap: 5px;
    overflow: visible;
  }
  .og-legend-link { height: 100%; display: flex; align-items: center; color: var(--wx-gantt-link-color, var(--interactive-accent)); }
  .og-legend-link-node { width: 12px; height: 12px; border: 2px solid currentColor; border-radius: 2px; }
  .og-legend-link :global(.wx-line) { flex: 1; height: 2px; background: currentColor; }
  .og-legend-link-arrow { width: 0; height: 0; border-block: 5px solid transparent; border-left: 7px solid currentColor; }

  .og-legend-shading {
    height: 100%;
    border: 1px solid var(--background-modifier-border);
    background: var(--og-legend-shading-background, var(--background-secondary));
  }

  /*
   * A tint only reads next to untinted neighbours, so these swatches are a
   * strip of four day cells whose middle pair carries the chart's own shading
   * over the chart's own canvas — a miniature of the chart in any theme,
   * instead of a lone tinted box whose visibility depends on the card behind
   * it. The conflict swatch keeps its stripes and is untouched. The class is a
   * class: directive rather than part of the dynamic class string, which some
   * compile pipelines cannot see through and prune the selector for.
   */
  .og-legend-shading-cells {
    background-color: var(--wx-background, var(--background-primary, #ffffff));
    background-image:
      repeating-linear-gradient(
        to right,
        transparent 0 calc(25% - 1px),
        var(--background-modifier-border, rgba(128, 128, 128, 0.35)) calc(25% - 1px) 25%
      ),
      linear-gradient(
        to right,
        transparent 0 25%,
        var(--og-legend-shading-background, var(--background-secondary, rgba(128, 128, 128, 0.2))) 25% 75%,
        transparent 75%
      );
  }

  .og-legend-marker-frame,
  .og-legend-line-frame,
  .og-legend-pieces { position: relative; height: 100%; }
  .og-legend-marker-frame :global(.og-marker) { position: absolute; left: 50%; top: 0; width: 2px; height: 100%; background: var(--og-marker-color, var(--interactive-accent)); }
  .og-legend-line-frame :global(.og-series-spine) { left: 5%; width: 90%; }
  .og-legend-overrun-frame { position: relative; height: 100%; }
  .og-legend-overrun-bar { position: absolute; top: 7px; left: 0; right: 0; height: 20px; }
  .og-legend-overrun-bar :global(.og-instance) { position: absolute; top: 0; left: 5%; width: 55%; height: 100%; }
  .og-legend-overrun-bar :global(:is(.og-overrun-square, .og-overrun-line)) { left: 60%; }
  .og-legend-overrun-bar :global(.og-overrun-line) { width: 30%; }
  .og-legend-pieces :global(.og-ghost-run),
  .og-legend-pieces :global(.og-instance) { position: absolute; top: 7px; height: 20px; }
  .og-legend-pieces :global(.og-piece-painted)::before { content: none !important; }
  .og-legend-pieces :global(.og-piece-painted.og-instance) { border: 0 !important; }
  .og-legend-pieces.og-legend-strip-only :global(.og-piece-painted.og-instance) {
    background-color: var(
      --og-effective-fill,
      var(--og-ghost-fill, var(--wx-gantt-task-color, #3d8de6))
    ) !important;
  }
  .og-legend-pieces .og-legend-piece-envelope {
    position: absolute;
    inset: auto;
    left: 0;
    top: 7px;
    width: 100%;
    height: 20px;
    box-sizing: border-box;
    background-color: transparent !important;
    border: 0 !important;
    box-shadow: none !important;
    z-index: 2;
    pointer-events: none;
  }
  .og-legend-pieces .og-piece-gap { background: transparent; }
</style>
