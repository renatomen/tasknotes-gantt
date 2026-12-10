/**
 * Shared per-family day-attribution normalizers.
 *
 * Offset-stamped timestamps (an explicit UTC offset or `Z`) are absolute
 * instants: they convert to the observer's local time before day attribution,
 * unlike naive/floating date fields whose date part is read verbatim. The
 * observer is TaskNotes' vault zone when a caller passes one and the device
 * otherwise; external calendar events do not pass it yet.
 *
 * @module datasource/calendarItems/normalizers
 */

import type { CalendarDerivationWindow, LocalDay } from './types';
import { carriesUtcOffset, UTC_OFFSET_SUFFIX } from '../dateValue';
import { toVaultWallClock } from '../vaultTimeZone';

/** An inclusive observer-local day span. */
export interface LocalDaySpan {
  startDay: LocalDay;
  endDay: LocalDay;
}

/**
 * Whether a day span overlaps the derivation window (start inclusive, end
 * exclusive). Structural in the span so both a built `CalendarItem` and an
 * in-progress candidate share one window predicate rather than each imitating it.
 */
export function intersectsWindow(
  span: { startDay: LocalDay; endDay: LocalDay },
  window: CalendarDerivationWindow,
): boolean {
  return span.endDay >= window.startDate && span.startDay < window.endDateExclusive;
}

function formatLocalDay(date: Date): LocalDay {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// An ISO datetime with an optional zone (Z or ±HH:MM). Captures the date and
// clock parts so an impossible one (2026-02-30T12:00Z, T24:00) is rejected
// BEFORE `Date` silently rolls it into the next month/day.
const ISO_INSTANT_PATTERN = new RegExp(
  String.raw`^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?${UTC_OFFSET_SUFFIX}?$`,
);

/**
 * The observer-local calendar day an absolute instant falls on, or `null`
 * when the value is not a parseable timestamp string. Accepts `unknown` so
 * callers can feed raw external data and treat `null` as "skip this fact".
 * With TaskNotes' vault `zone`, the observer is that zone's wall clock.
 */
export function localDayOfInstant(instant: unknown, zone?: string): LocalDay | null {
  if (typeof instant !== 'string' || instant.trim() === '') return null;
  const trimmed = instant.trim();
  // Validate ISO-shaped components first; a non-ISO but Date-parseable string
  // keeps its prior behavior, so no valid format regresses.
  const iso = ISO_INSTANT_PATTERN.exec(trimmed);
  if (iso !== null) {
    const [, day = '', hour, minute, second] = iso;
    if (!isRealCalendarDay(day) || !isRealWallClockTime(hour, minute, second)) return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatLocalDay(toObserverWallClock(parsed, trimmed, zone));
}

// Only a time written with its own offset is an instant to project; any other
// spelling the host parser accepts is floating and keeps its written clock.
function toObserverWallClock(instant: Date, written: string, zone: string | undefined): Date {
  return zone !== undefined && carriesUtcOffset(written) ? toVaultWallClock(instant, zone) : instant;
}

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FLOATING_DATE_TIME_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const ISO_DATE_PREFIX_PATTERN = /^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/;
// A whole-day (midnight) boundary for an all-day event: a bare date, OR a
// datetime at exactly midnight in ANY zone (floating, `Z`, or ±HH:MM). Google/
// Microsoft serialize all-day DTSTART/DTEND this way; every such boundary is the
// same exclusive whole-day edge regardless of the (irrelevant) zone.
const ALL_DAY_MIDNIGHT_PATTERN = new RegExp(
  String.raw`^\d{4}-\d{2}-\d{2}(?:T00:00(?::00(?:\.0+)?)?${UTC_OFFSET_SUFFIX}?)?$`,
);

/** Whether a value is an all-day whole-day (midnight) boundary in any zone. */
export function isAllDayMidnightBoundary(value: unknown): boolean {
  return typeof value === 'string' && ALL_DAY_MIDNIGHT_PATTERN.test(value.trim());
}

/**
 * The floating calendar day an all-day boundary names — its date part read
 * VERBATIM, never zone-converted. An all-day event means "this date wherever the
 * observer is", so an offset-stamped midnight (`…T00:00:00Z`) must not shift to
 * the previous local day the way an absolute instant would. `null` when the
 * value is not a date-prefixed string or names an impossible day.
 */
export function floatingDayOf(value: unknown): LocalDay | null {
  if (typeof value !== 'string') return null;
  const match = ISO_DATE_PREFIX_PATTERN.exec(value.trim());
  if (match === null) return null;
  const day = match[1] ?? '';
  return isRealCalendarDay(day) ? day : null;
}

/** Whether a value is a floating date-only string (`YYYY-MM-DD`). */
export function isLocalDayString(value: unknown): value is LocalDay {
  return typeof value === 'string' && DATE_ONLY_PATTERN.test(value);
}

const CALENDAR_DAY_PATTERN = /^(\d{1,4})-(\d{2})-(\d{2})$/;

// Pure arithmetic, no Date construction: engines ROLL OVER impossible dates
// (2026-02-30 → Mar 2) rather than failing, and a Date round-trip drags in the
// observer's zone (rejecting real dates a zone skips, e.g. 2011-12-30 in
// Pacific/Apia) plus the 0–99 year remap. The shape gate rejects a trailing
// suffix while allowing the unpadded early years formatDateForStorage can emit.
export function isRealCalendarDay(day: LocalDay): boolean {
  const match = CALENDAR_DAY_PATTERN.exec(day);
  if (match === null) return false;
  const [, yearText = '', monthText = '', dayText = ''] = match;
  const month = Number(monthText);
  const dayOfMonth = Number(dayText);
  if (month < 1 || month > 12 || dayOfMonth < 1) return false;
  return dayOfMonth <= daysInMonth(Number(yearText), month);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
}

// The date-only check can't see an impossible wall clock (T99:99), so validate
// the clock parts too. They are two-digit, hence non-negative; seconds allow 60
// for a positive leap second (RFC 5545 time-second).
function isRealWallClockTime(hour?: string, minute?: string, second?: string): boolean {
  return (
    Number(hour) <= 23 &&
    Number(minute) <= 59 &&
    (second === undefined || Number(second) <= 60)
  );
}

/**
 * The calendar day a written date value names. A date-only string and an
 * offset-less datetime (`T`, `t` or space before the clock) are floating:
 * they mean "this date wherever the observer is", so their date part is read
 * verbatim, since routing them through `Date` would shift dates (the engine
 * parses bare dates as UTC midnight). An offset-stamped value is an absolute
 * instant and lands on the observer's day (the vault `zone`'s when given).
 * `null` for anything unparseable.
 */
export function localDayOfWallClock(value: unknown, zone?: string): LocalDay | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return isRealCalendarDay(trimmed) ? trimmed : null;
  }
  const floating = FLOATING_DATE_TIME_PATTERN.exec(trimmed);
  if (floating !== null) {
    const [, floatingDay = '', hour, minute, second] = floating;
    if (!isRealCalendarDay(floatingDay) || !isRealWallClockTime(hour, minute, second)) {
      return null;
    }
    return floatingDay;
  }
  return localDayOfInstant(trimmed, zone);
}

/** The local day `deltaDays` away from `day` (calendar arithmetic, DST-safe). */
export function shiftLocalDay(day: LocalDay, deltaDays: number): LocalDay {
  const [year = 0, month = 0, dayOfMonth = 0] = day.split('-').map(Number);
  return formatLocalDay(new Date(year, month - 1, dayOfMonth + deltaDays));
}

// A floating value's midnight is read off its written clock: projecting it
// through the device clock would shift it under a vault zone.
function isWrittenMidnight(floating: RegExpExecArray): boolean {
  const [, , hour, minute, second = '00'] = floating;
  return hour === '00' && minute === '00' && second === '00' && !/\.\d*[1-9]/.test(floating[0]);
}

function isObserverLocalMidnight(value: unknown, zone: string | undefined): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  const floating = FLOATING_DATE_TIME_PATTERN.exec(trimmed);
  if (floating !== null) return isWrittenMidnight(floating);
  const instant = new Date(trimmed);
  if (Number.isNaN(instant.getTime())) return false;
  const parsed = toObserverWallClock(instant, trimmed, zone);
  return (
    parsed.getHours() === 0 &&
    parsed.getMinutes() === 0 &&
    parsed.getSeconds() === 0 &&
    parsed.getMilliseconds() === 0
  );
}

/**
 * The inclusive observer-local day span a timed start/end pair occupies.
 * Offset-stamped values convert as instants and floating values keep their
 * wall-clock days; with TaskNotes' vault `zone`, the observer is that zone's
 * wall clock. An end exactly at local midnight is exclusive, clamped so
 * zero-duration and sub-day ranges keep a one-day minimum. A reversed pair
 * normalizes to an ordered span rather than throwing.
 */
export function localDaySpanOfInstants(
  startInstant: unknown,
  endInstant: unknown,
  zone?: string,
): LocalDaySpan | null {
  const startDay = localDayOfWallClock(startInstant, zone);
  const endDay = localDayOfWallClock(endInstant, zone);
  if (startDay === null || endDay === null) return null;
  if (startDay > endDay) return { startDay: endDay, endDay: startDay };
  const inclusiveEndDay =
    endDay > startDay && isObserverLocalMidnight(endInstant, zone)
      ? shiftLocalDay(endDay, -1)
      : endDay;
  return { startDay, endDay: inclusiveEndDay };
}
