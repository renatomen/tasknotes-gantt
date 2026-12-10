/**
 * TaskNotes' vault time zone, read off the running TaskNotes plugin (it has no
 * public API for it), and "now" on that zone's wall clock.
 */
import { calendarInstantToDate } from '@tasknotes/model/calendar';
import { asRecord } from './calendarItems/types';
import { noteFrontmatterKey } from './dateFieldMapping';
import { carriesUtcOffset } from './dateValue';

const TASKNOTES_PLUGIN_ID = 'tasknotes';

/** mdbase.yaml's zone wins over TaskNotes' own setting, as in TaskNotes 5.2.0. */
export function readVaultTimeZone(taskNotesPlugin: unknown): string | undefined {
  const plugin = asRecord(taskNotesPlugin);
  return (
    namedTimeZone(asRecord(plugin?.vaultTimeZoneService)?.collectionTimeZone) ??
    namedTimeZone(asRecord(plugin?.settings)?.vaultTimeZone)
  );
}

/**
 * The vault's "now", with TaskNotes found through Obsidian's plugin registry,
 * as a Date whose LOCAL fields hold the vault wall clock, so it lands on the
 * vault day of the Gantt's device-local day grid. It is not the real instant:
 * never read it back through getTime() or toISOString().
 */
export function readAppVaultNow(app: unknown, instant: Date): Date {
  const zone = readAppVaultTimeZone(app);
  return zone === undefined ? new Date(instant.getTime()) : toVaultWallClock(instant, zone);
}

/** Noon never falls in a daylight-saving gap, so a Date built there keeps its calendar day. */
const DAY_KEEPING_HOUR = 12;

/**
 * The vault's calendar day as a device-local Date at noon, for callers that
 * need only the day (the controller's placeholder bar and data window).
 * Unlike {@link readAppVaultNow}, it keeps the vault's day when the device
 * clock skips the hour the vault's wall clock is in.
 */
export function readAppVaultToday(app: unknown, instant: Date): Date {
  const zone = readAppVaultTimeZone(app);
  if (zone === undefined) {
    return new Date(instant.getFullYear(), instant.getMonth(), instant.getDate(), DAY_KEEPING_HOUR);
  }
  const [year, month, day] = calendarInstantToDate(instant.getTime(), zone, true).split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return new Date(year, month - 1, day, DAY_KEEPING_HOUR);
}

/** The view's two vault clocks; each reads the instant from `readInstant`, the system clock by default. */
export interface VaultClocks {
  /** The controller's `now`: only its calendar day is read (see {@link readAppVaultToday}). */
  controllerToday(): Date;
  /** The today line's wall clock (see {@link readAppVaultNow}). */
  todayLine(): Date;
}

export function createVaultClocks(app: unknown, readInstant: () => Date = () => new Date()): VaultClocks {
  return {
    controllerToday: () => readAppVaultToday(app, readInstant()),
    todayLine: () => readAppVaultNow(app, readInstant()),
  };
}

/** The instant as a Date whose LOCAL fields hold `zone`'s wall clock (see {@link readAppVaultNow}). */
export function toVaultWallClock(instant: Date, zone: string): Date {
  return new Date(calendarInstantToDate(instant.getTime(), zone));
}

/**
 * A task date placed as TaskNotes' calendar places it: a time written with its
 * own offset is an instant, so it moves to the vault's wall clock; dates and
 * floating times keep their day. `written` is the value as the note holds it.
 */
export function placeTaskDateOnVaultDay(date: Date | null, written: unknown, zone: string | undefined): Date | null {
  return date === null ? null : placeInstantOnVaultDay(date, written, zone);
}

/** An instant parsed from `written`, on the vault's wall clock only when `written` carries its own offset. */
export function placeInstantOnVaultDay(instant: Date, written: unknown, zone: string | undefined): Date {
  return zone !== undefined && carriesUtcOffset(written) ? toVaultWallClock(instant, zone) : instant;
}

/**
 * A date read from `property` placed by {@link placeTaskDateOnVaultDay} when the
 * property is the note's own frontmatter; a computed value keeps its local day.
 * `readWritten` is called only for frontmatter, so a formula is never evaluated again.
 */
export function placeNoteDateOnVaultDay(
  property: string,
  date: Date | null,
  readWritten: () => unknown,
  zone: string | undefined,
): Date | null {
  return noteFrontmatterKey(property) === null ? date : placeTaskDateOnVaultDay(date, readWritten(), zone);
}

/** The running TaskNotes plugin's vault zone, found through Obsidian's plugin registry. */
export function readAppVaultTimeZone(app: unknown): string | undefined {
  try {
    const plugins = asRecord(asRecord(app)?.plugins);
    const getPlugin = plugins?.getPlugin;
    return typeof getPlugin === 'function'
      ? readVaultTimeZone(getPlugin.call(plugins, TASKNOTES_PLUGIN_ID))
      : undefined;
  } catch {
    return undefined;
  }
}

/** Mirrors TaskNotes' namedTimeZone: "local", blanks, offsets and unknown names mean no zone. */
function namedTimeZone(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^[A-Za-z]/.test(value) || value.toLowerCase() === 'local') {
    return undefined;
  }
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}
