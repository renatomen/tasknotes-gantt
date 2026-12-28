/**
 * What the body of a bar is drawn as: whole, or parted where work stops for
 * blocked days.
 *
 * @module bases/barBody
 */

import { endFromExclusiveBoundary } from '../controller/datePolicy';
import {
  canTileSubSpans,
  ghostRunSegments,
  segmentPieces,
  type GhostRunSpan,
  type ScaleSnapshot,
} from '../render/segmentLayout';

/** What SVAR and the sync layer say about a bar, as far as its body goes. */
export interface BarFacts {
  start?: Date | null;
  /** SVAR's exclusive end: the start of the day after the last one. */
  end?: Date | null;
  custom?: {
    ghostRuns?: readonly GhostRunSpan[];
  };
}

/** A stretch of worked or blocked days, as fractions of the bar. */
export interface StretchPiece {
  left: number;
  width: number;
  blocked: boolean;
}

export type BarBody = { kind: 'whole' } | { kind: 'stretched'; pieces: StretchPiece[] };

const WHOLE: BarBody = { kind: 'whole' };

/**
 * `readScale` is asked only for a bar that has parts to place. Without a scale,
 * or with columns too coarse to place blocked days, the bar stays whole.
 */
export function describeBarBody(
  { start, end, custom }: BarFacts,
  readScale: () => ScaleSnapshot | null,
): BarBody {
  const ghostRuns = custom?.ghostRuns;
  if (!ghostRuns?.length || !(start instanceof Date) || !(end instanceof Date)) return WHOLE;
  const scale = readScale();
  if (!scale || !canTileSubSpans(scale)) return WHOLE;
  return { kind: 'stretched', pieces: stretchPieces(ghostRuns, start, endFromExclusiveBoundary(end), scale) };
}

function stretchPieces(
  ghostRuns: readonly GhostRunSpan[],
  start: Date,
  end: Date,
  scale: ScaleSnapshot,
): StretchPiece[] {
  const segments = ghostRunSegments(ghostRuns, start, end);
  return segmentPieces(segments, start, end, 0, scale).map(({ left, width }, index) => ({
    left,
    width,
    blocked: segments[index]!.blocked,
  }));
}
