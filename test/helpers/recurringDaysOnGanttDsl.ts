import * as gantt from './recurringDaysOnGanttDriver';
import * as taskNotes from './taskNotesVaultZoneDriver';

/**
 * DSL for specs about which day the Gantt puts a recurring occurrence on.
 * Specs say which vault time zone TaskNotes holds, add a daily task by its
 * first scheduled value, and read the first occurrence's day "YYYY-MM-DD".
 */
export interface VaultSetup {
  /** TaskNotes' own "Vault time zone" setting. */
  taskNotesVaultTimeZone?: string;
}

export interface DailyTask {
  /** The first occurrence's `scheduled` value: a date, or a time with an offset. */
  firstAt: string;
}

export interface GanttOnVault {
  addDailyTask(task: DailyTask): void;
  firstOccurrenceDay(): Promise<string>;
  /** The chart draws its tasks, as when the user opens the view. */
  show(): Promise<void>;
  changeVaultTimeZone(zone: string): void;
}

/** The device's own calendar day at an instant, for specs where the vault zone must not apply. */
export function deviceDayOf(instantIso: string): string {
  return gantt.readDeviceDay(instantIso);
}

export function ganttOnVault(setup: VaultSetup = {}): GanttOnVault {
  const plugin = taskNotes.startTaskNotes({
    settingTimeZone: setup.taskNotesVaultTimeZone ?? '',
    mdbaseTimeZone: undefined,
  });
  const chart = gantt.openGantt(plugin);
  return {
    addDailyTask: (task) => chart.addDailyTask(task.firstAt),
    firstOccurrenceDay: () => chart.readFirstOccurrenceDay(),
    show: () => chart.draw(),
    changeVaultTimeZone: (zone) => taskNotes.changeSettingTimeZone(plugin, zone),
  };
}
