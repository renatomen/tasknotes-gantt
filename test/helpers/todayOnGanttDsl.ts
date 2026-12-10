import * as taskNotesDriver from './taskNotesVaultZoneDriver';
import * as driver from './todayOnGanttDriver';

/**
 * DSL for specs about where the Gantt puts "today". Specs say which vault time
 * zone TaskNotes holds and read today back as the wall clock
 * "YYYY-MM-DD HH:mm" at a given instant, or the day "YYYY-MM-DD" a task with
 * no dates is placed on.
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
  /** The day a task with neither a start nor a due date is placed on at that instant. */
  undatedTaskDayAt(instantIso: string): string;
}

/** The device's own wall clock at an instant, for specs where the vault zone must not apply. */
export function deviceClockAt(instantIso: string): string {
  return driver.readDeviceClock(instantIso);
}

/** The device's own calendar day "YYYY-MM-DD" at an instant, for specs where the vault zone must not apply. */
export function deviceDayAt(instantIso: string): string {
  return driver.readDeviceDay(instantIso);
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
    undatedTaskDayAt: (instantIso) => driver.readUndatedTaskDay(taskNotes, instantIso),
  };
}
