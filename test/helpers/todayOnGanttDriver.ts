import { readVaultNow } from '../../src/datasource/vaultTimeZone';

/**
 * Protocol driver for the today-line specs: the only place that knows how the
 * Gantt asks for "now". TaskNotes' side lives in the vault-zone driver.
 */
export { noTaskNotes, startTaskNotes } from './taskNotesVaultZoneDriver';

export function readTodayLine(taskNotesPlugin: unknown, instantIso: string): string {
  return wallClockOf(readVaultNow(taskNotesPlugin, new Date(instantIso)));
}

export function readDeviceClock(instantIso: string): string {
  return wallClockOf(new Date(instantIso));
}

function wallClockOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
