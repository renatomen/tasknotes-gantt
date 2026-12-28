/**
 * What the body of a bar is drawn as: whole, parted where work stops for
 * blocked days, or as the occurrences of a recurring task or calendar series.
 *
 * @module bases/barBody
 */

import { endFromExclusiveBoundary } from '../controller/datePolicy';
import {
  canTileSubSpans,
  fitsOverrunSquare,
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
    /** The row spans its occurrences instead of the task's own dates. */
    occupancyEnvelope?: boolean;
    calendarItemFamily?: string;
  };
}

/** A stretch of worked or blocked days, as fractions of the bar. */
export interface StretchPiece {
  left: number;
  width: number;
  blocked: boolean;
}

type BarParts = { kind: 'stretched'; pieces: StretchPiece[] } | OccupancyRender;

export type BarBody = ({ kind: 'whole' } | BarParts) & {
  /** Whether the bar of the row's own dates is painted, alone or under its occurrences. */
  showsPlainBar: boolean;
};

/**
 * Occurrences win over blocked days. `readScale` is asked only for a bar that
 * has parts to place, and a bar whose parts cannot be placed stays whole.
 */
export function describeBarBody(bar: BarFacts, readScale: () => ScaleSnapshot | null): BarBody {
  const parts = partsOf(bar, readScale);
  if (!parts) return { kind: 'whole', showsPlainBar: true };
  const overlaysPlainBar = parts.kind !== 'stretched' && bar.custom?.occupancyEnvelope !== true;
  return { ...parts, showsPlainBar: overlaysPlainBar };
}

function partsOf({ start, end, custom = {} }: BarFacts, readScale: () => ScaleSnapshot | null): BarParts | null {
  const { occupancyRuns = [], ghostRuns = [], calendarItemFamily } = custom;
  if (occupancyRuns.length === 0 && ghostRuns.length === 0) return null;
  if (!(start instanceof Date) || !(end instanceof Date)) return null;
  const snapshot = readScale();
  if (!snapshot) return null;
  const lastInstant = endFromExclusiveBoundary(end);
  const seriesSpine = calendarItemFamily !== undefined;
  return (
    occupancyRender(occupancyRuns, start, lastInstant, { snapshot, seriesSpine }) ??
    stretchedParts(ghostRuns, start, lastInstant, snapshot)
  );
}

/** Null when nothing is blocked, or when the columns are too coarse to place blocked days. */
function stretchedParts(
  ghostRuns: readonly GhostRunSpan[],
  start: Date,
  end: Date,
  scale: ScaleSnapshot,
): BarParts | null {
  if (ghostRuns.length === 0 || !canTileSubSpans(scale)) return null;
  const segments = ghostRunSegments(ghostRuns, start, end);
  const pieces = segmentPieces(segments, start, end, 0, scale).map(({ left, width }, index) => ({
    left,
    width,
    blocked: segments[index]!.blocked,
  }));
  return { kind: 'stretched', pieces };
}

/** The first cut end that holds an overrun square, as a fraction of the bar: the label stops short of it. */
export function labelLimitOf(body: BarBody, barWidthPx: number): number | null {
  if (body.kind !== 'pieces') return null;
  const first = body.pieces.find(({ width, overrun }) => overrun && fitsOverrunSquare(width, barWidthPx));
  return first ? first.left + first.width : null;
}

/** A fraction of the bar as a CSS length, so the parts follow the bar when it is resized. */
export const asPercent = (fraction: number): string => `${(fraction * 100).toFixed(4)}%`;
