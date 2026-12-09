import * as driver from './todayOnGanttDriver';

/**
 * DSL for specs about where the Gantt puts "today". Specs say which vault time
 * zone TaskNotes holds and read today back as the wall clock
 * "YYYY-MM-DD HH:mm" at a given instant.
 */
export interface VaultSetup {
  /** TaskNotes' own "Vault time zone" setting. */
  taskNotesVaultTimeZone?: string;
  /** A zone set in the vault's mdbase.yaml. */
  mdbaseTimeZone?: string;
}

export interface GanttOnVault {
  todayAt(instantIso: string): string;
}

export function ganttOnVault(setup: VaultSetup = {}): GanttOnVault {
  const taskNotes = driver.startTaskNotes({
    settingTimeZone: setup.taskNotesVaultTimeZone ?? '',
    mdbaseTimeZone: setup.mdbaseTimeZone,
  });
  return {
    todayAt: (instantIso) => driver.readTodayLine(taskNotes, instantIso),
  };
}
