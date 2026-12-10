/**
 * TaskNotes' vault time zone, read off the running TaskNotes plugin (it has no
 * public API for it), and "now" on that zone's wall clock.
 */
import { calendarInstantToDate } from '@tasknotes/model/calendar';
import { asRecord } from './calendarItems/types';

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
 * The vault's "now" as a Date whose LOCAL fields hold the vault wall clock, so
 * it lands on the vault day of the Gantt's device-local day grid. It is not the
 * real instant: never read it back through getTime() or toISOString().
 */
export function readVaultNow(taskNotesPlugin: unknown, instant: Date): Date {
  const zone = readVaultTimeZone(taskNotesPlugin);
  return zone === undefined ? new Date(instant.getTime()) : onVaultClock(instant, zone);
}

/** The instant as a Date whose LOCAL fields hold `zone`'s wall clock (see {@link readVaultNow}). */
export function onVaultClock(instant: Date, zone: string): Date {
  return new Date(calendarInstantToDate(instant.getTime(), zone));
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

/** A written time that names its own offset ("Z", "+02:00", "-0800"); dates and floating times do not. */
export function carriesUtcOffset(value: unknown): boolean {
  return typeof value === 'string' && /T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim());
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
