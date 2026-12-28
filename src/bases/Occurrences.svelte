<script lang="ts">
  /**
   * The occurrences of a recurring task or calendar series on its bar: one piece
   * each, the marks of an occurrence that the next one cut short, or a dashed
   * line where the columns are too coarse. What to draw is decided in barBody.ts.
   */
  /* global Element */
  import { fitsOverrunSquare, type OccupancyPiece, type OccupancyRender } from '../render/segmentLayout';
  import { asPercent } from './barBody';
  import { stopDragEvents } from './barDragGuard';
  import {
    OCCURRENCE_DAY_ATTRIBUTE,
    occupancyPieceTitle,
    resolveOccupancyActivationPath,
  } from './occupancyDisplay';
  import { GANTT_VISUAL_CLASS_TOKENS, OCCURRENCE_STATE_CLASS_TOKENS } from './visualSemantics';

  interface Props {
    drawn: OccupancyRender;
    /** False where the row spans its occurrences, so a drag has no date of the task to move. */
    draggable: boolean;
    barWidthPx: number;
    /** The note of the task or series the occurrences belong to. */
    ownerPath: string | undefined;
  }

  let { drawn, draggable, barWidthPx, ownerPath }: Props = $props();

  const pieceClass = ({ stateClass }: OccupancyPiece): string => {
    const occurrence = GANTT_VISUAL_CLASS_TOKENS.occurrence;
    if (!stateClass) return occurrence;
    const stateToken =
      OCCURRENCE_STATE_CLASS_TOKENS[stateClass as keyof typeof OCCURRENCE_STATE_CLASS_TOKENS] ??
      `og-instance-${stateClass}`;
    return `${occurrence} ${stateToken}`;
  };

  /** Its own note once it has one, else the owning task's. */
  const activatePath = (piece: OccupancyPiece): string | undefined =>
    ownerPath ? resolveOccupancyActivationPath(piece, ownerPath) : undefined;

  const guardFromDrag = $derived(draggable ? undefined : (node: Element) => stopDragEvents(node));
</script>

{#if drawn.kind === 'spine'}
  <div
    class="og-series-spine"
    style="left:{asPercent(drawn.left)};width:{asPercent(drawn.width)};"
    {@attach guardFromDrag}
  ></div>
{:else}
  {#each drawn.pieces as piece, index (piece.day)}
    <div
      class={pieceClass(piece)}
      class:og-piece-first={index === 0}
      class:og-piece-last={index === drawn.pieces.length - 1}
      class:og-indicative={drawn.indicative}
      title={occupancyPieceTitle(piece)}
      data-og-instance={piece.day}
      data-og-activate-path={activatePath(piece)}
      {...{ [OCCURRENCE_DAY_ATTRIBUTE]: piece.occurrenceDay }}
      style="left:{asPercent(piece.left)};width:{asPercent(piece.width)};"
      {@attach guardFromDrag}
    ></div>
    {#if piece.overrun}
      {@const squareFits = fitsOverrunSquare(piece.width, barWidthPx)}
      {#if squareFits}
        <div
          class="og-overrun-square"
          data-og-overrun-of={piece.day}
          style="left:{asPercent(piece.overrun.left)};"
        ></div>
      {/if}
      <div
        class="og-overrun-line"
        class:og-overrun-bare={!squareFits}
        data-og-overrun-of={piece.day}
        style="left:{asPercent(piece.overrun.left)};width:{asPercent(piece.overrun.width)};"
      ></div>
    {/if}
  {/each}
{/if}
