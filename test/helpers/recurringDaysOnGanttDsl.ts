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
  /** How many days the series runs; one unless a spec needs later occurrences. */
  occurrences?: number;
}

export interface GanttOnVault {
  addDailyTask(task: DailyTask): void;
  firstOccurrenceDay(): Promise<string>;
  /** Every occurrence's day, earliest first. */
  occurrenceDays(): Promise<string[]>;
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
    addDailyTask: (task) => chart.addDailyTask(task.firstAt, task.occurrences ?? 1),
    firstOccurrenceDay: async () => {
      const [first] = await chart.readOccurrenceDays();
      if (first === undefined) throw new Error('The recurring task has no occurrence in the window');
      return first;
    },
    occurrenceDays: () => chart.readOccurrenceDays(),
    show: () => chart.draw(),
    changeVaultTimeZone: (zone) => taskNotes.changeSettingTimeZone(plugin, zone),
  };
}
