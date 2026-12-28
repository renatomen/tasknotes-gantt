/**
 * What the body of a bar is drawn as: whole, parted where work stops for
 * blocked days, or as the occurrences of a recurring task or calendar series.
 *
 * @module bases/barBody
 */

import { endFromExclusiveBoundary } from '../controller/datePolicy';
import {
  canTileSubSpans,
  ghostRunSegments,
  occupancyRender,
  segmentPieces,
  type GhostRunSpan,
  type OccupancyRender,
  type OccupancyRunSpan,
  type ScaleSnapshot,
} from '../render/segmentLayout';

/** What SVAR and the sync layer say about a bar, as far as its body goes. */
export interface BarFacts {
  start?: Date | null;
  /** SVAR's exclusive end: the start of the day after the last one. */
  end?: Date | null;
  custom?: {
    ghostRuns?: readonly GhostRunSpan[];
    occupancyRuns?: readonly OccupancyRunSpan[];
    calendarItemFamily?: string;
  };
}

/** A stretch of worked or blocked days, as fractions of the bar. */
export interface StretchPiece {
  left: number;
  width: number;
  blocked: boolean;
}

export type BarBody = { kind: 'whole' } | { kind: 'stretched'; pieces: StretchPiece[] } | OccupancyRender;

const WHOLE: BarBody = { kind: 'whole' };

/**
 * Occurrences win over blocked days. `readScale` is asked only for a bar that
 * has parts to place, and a bar whose parts cannot be placed stays whole.
 */
export function describeBarBody(
  { start, end, custom = {} }: BarFacts,
  readScale: () => ScaleSnapshot | null,
): BarBody {
  const { occupancyRuns = [], ghostRuns = [], calendarItemFamily } = custom;
  if (occupancyRuns.length === 0 && ghostRuns.length === 0) return WHOLE;
  if (!(start instanceof Date) || !(end instanceof Date)) return WHOLE;
  const snapshot = readScale();
  if (!snapshot) return WHOLE;
  const lastInstant = endFromExclusiveBoundary(end);
  const seriesSpine = calendarItemFamily !== undefined;
  return (
    occupancyRender(occupancyRuns, start, lastInstant, { snapshot, seriesSpine }) ??
    stretchedBody(ghostRuns, start, lastInstant, snapshot) ??
    WHOLE
  );
}

/** Null when nothing is blocked, or when the columns are too coarse to place blocked days. */
function stretchedBody(
  ghostRuns: readonly GhostRunSpan[],
  start: Date,
  end: Date,
  scale: ScaleSnapshot,
): BarBody | null {
  if (ghostRuns.length === 0 || !canTileSubSpans(scale)) return null;
  const segments = ghostRunSegments(ghostRuns, start, end);
  const pieces = segmentPieces(segments, start, end, 0, scale).map(({ left, width }, index) => ({
    left,
    width,
    blocked: segments[index]!.blocked,
  }));
  return { kind: 'stretched', pieces };
}
