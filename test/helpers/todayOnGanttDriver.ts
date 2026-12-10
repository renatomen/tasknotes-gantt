import { applyDatePolicy } from '../../src/controller/datePolicy';
import { createVaultClocks, type VaultClocks } from '../../src/datasource/vaultTimeZone';
import { deviceDayOf } from './deviceDay';

/**
 * Protocol driver for the today specs: the only place that knows how the
 * Gantt asks for "now" (the view's vault clocks, which find TaskNotes through
 * Obsidian's plugin registry) and how the controller places a task with no
 * dates on the clock it is given. TaskNotes' side lives in the vault-zone driver.
 */
export function readTodayLine(taskNotesPlugin: unknown, instantIso: string): string {
  return wallClockOf(viewClocksAt(taskNotesPlugin, instantIso).todayLine());
}

export function readUndatedTaskDay(taskNotesPlugin: unknown, instantIso: string): string {
  const today = viewClocksAt(taskNotesPlugin, instantIso).controllerToday();
  const { start } = applyDatePolicy({ start: null, end: null }, { defaultDuration: 1, today });
  return deviceDayOf(start);
}

export { readDeviceDay } from './deviceDay';

export function readDeviceClock(instantIso: string): string {
  return wallClockOf(new Date(instantIso));
}

/** The clocks the view builds, with the system clock stopped at the spec's instant. */
function viewClocksAt(taskNotesPlugin: unknown, instantIso: string): VaultClocks {
  return createVaultClocks(obsidianAppWith(taskNotesPlugin), () => new Date(instantIso));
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
