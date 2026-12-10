import { parseDateToLocal } from '@tasknotes/model/date';

/** The zone suffix of a written ISO time ("Z", "+02:00" or "-0800"), as one non-capturing group a quantifier can follow. */
export const UTC_OFFSET_SUFFIX = String.raw`(?:Z|[+-]\d{2}:?\d{2})`;

// The host parser also reads a numeric offset set off by a space ("2026-03-08 10:30:00 +00:00").
// The capture is the written wall clock, the time without its offset.
const TIME_WITH_UTC_OFFSET = new RegExp(String.raw`^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:Z|\s?[+-]\d{2}:?\d{2})$`, 'i');

/** A written time that names its own offset, in either letter case as parseDateValue reads it; dates and floating times do not. */
export function carriesUtcOffset(value: unknown): boolean {
  return typeof value === 'string' && TIME_WITH_UTC_OFFSET.test(value.trim());
}

/** A time written with its own offset, read as the wall clock it was written in; `null` for any other value. */
export function readWrittenWallClock(value: unknown): Date | null {
  const wallClock = typeof value === 'string' ? TIME_WITH_UTC_OFFSET.exec(value.trim())?.[1] : undefined;
  return wallClock === undefined ? null : parseDateValue(wallClock);
}

/** Calendar dates use local midnight; datetimes, timestamps and Dates keep their instant. */
export function parseDateValue(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' && typeof value !== 'number') return null;

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    try {
      return parseDateToLocal(value);
    } catch {
      return null;
    }
  }

  // Keep the host's accepted datetime forms, including times without seconds.
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
