import { readVaultNow } from '../../src/datasource/vaultTimeZone';

/**
 * Protocol driver for the today-line specs: the only place that knows how
 * TaskNotes 5.2 holds its vault time zone and how the Gantt asks for "now".
 */
export interface TaskNotesZoneState {
  settingTimeZone: string;
  mdbaseTimeZone: string | undefined;
}

/**
 * The raw plugin handle, shaped as TaskNotes 5.2.0 exposes it: the setting as
 * typed, and the mdbase.yaml zone already resolved by its VaultTimeZoneService.
 */
export function startTaskNotes(state: TaskNotesZoneState): unknown {
  return {
    settings: { vaultTimeZone: state.settingTimeZone },
    vaultTimeZoneService: { collectionTimeZone: state.mdbaseTimeZone },
  };
}

/** What the Gantt's plugin lookup returns when TaskNotes is not installed. */
export function noTaskNotes(): unknown {
  return null;
}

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
