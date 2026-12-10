import { readAppVaultNow } from '../../src/datasource/vaultTimeZone';

/**
 * Protocol driver for the today-line specs: the only place that knows how the
 * Gantt asks for "now" (through Obsidian's plugin registry, as the view does).
 * TaskNotes' side lives in the vault-zone driver.
 */
export function readTodayLine(taskNotesPlugin: unknown, instantIso: string): string {
  return wallClockOf(readAppVaultNow(obsidianAppWith(taskNotesPlugin), new Date(instantIso)));
}

export function readDeviceClock(instantIso: string): string {
  return wallClockOf(new Date(instantIso));
}

/** The slice of Obsidian's app the Gantt looks TaskNotes up in; a null plugin means not installed. */
function obsidianAppWith(taskNotesPlugin: unknown): unknown {
  return { plugins: { getPlugin: (id: string) => (id === 'tasknotes' ? taskNotesPlugin : null) } };
}

function wallClockOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
