import { applyDatePolicy } from '../../src/controller/datePolicy';
import { readAppVaultNow, readAppVaultToday } from '../../src/datasource/vaultTimeZone';

/**
 * Protocol driver for the today specs: the only place that knows how the
 * Gantt asks for "now" (through Obsidian's plugin registry, as the view does)
 * and how the controller places a task with no dates on the clock it is given.
 * TaskNotes' side lives in the vault-zone driver.
 */
export function readTodayLine(taskNotesPlugin: unknown, instantIso: string): string {
  return wallClockOf(readAppVaultNow(obsidianAppWith(taskNotesPlugin), new Date(instantIso)));
}

/** Mirrors the view: the controller's clock is the one register.ts passes as `now`. */
export function readUndatedTaskDay(taskNotesPlugin: unknown, instantIso: string): string {
  const today = readAppVaultToday(obsidianAppWith(taskNotesPlugin), new Date(instantIso));
  const { start } = applyDatePolicy({ start: null, end: null }, { defaultDuration: 1, today });
  return wallClockOf(start).slice(0, 'YYYY-MM-DD'.length);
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
