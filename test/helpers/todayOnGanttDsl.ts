import * as taskNotesDriver from './taskNotesVaultZoneDriver';
import * as driver from './todayOnGanttDriver';

/**
 * DSL for specs about where the Gantt puts "today". Specs say which vault time
 * zone TaskNotes holds and read today back as the wall clock
 * "YYYY-MM-DD HH:mm" at a given instant.
 */
export interface VaultSetup {
  taskNotes?: 'installed' | 'absent';
  /** TaskNotes' own "Vault time zone" setting. */
  taskNotesVaultTimeZone?: string;
  /** A zone set in the vault's mdbase.yaml. */
  mdbaseTimeZone?: string;
}

export interface GanttOnVault {
  todayAt(instantIso: string): string;
}

/** The device's own wall clock at an instant, for specs where the vault zone must not apply. */
export function deviceClockAt(instantIso: string): string {
  return driver.readDeviceClock(instantIso);
}

export function ganttOnVault(setup: VaultSetup = {}): GanttOnVault {
  const taskNotes =
    setup.taskNotes === 'absent'
      ? taskNotesDriver.noTaskNotes()
      : taskNotesDriver.startTaskNotes({
          settingTimeZone: setup.taskNotesVaultTimeZone ?? '',
          mdbaseTimeZone: setup.mdbaseTimeZone,
        });
  return {
    todayAt: (instantIso) => driver.readTodayLine(taskNotes, instantIso),
  };
}
