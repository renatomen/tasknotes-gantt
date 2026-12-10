import * as driver from "./taskMenuDriver";

/**
 * DSL for specs about TaskNotes' task menu opened from the Gantt in real
 * Obsidian. Specs speak of calendar days ("YYYY-MM-DD"): the days a task
 * recurs on, the occurrence the menu is opened on, and the day the menu acts on.
 */

export interface GanttWithRecurringTask {
  openTaskMenuOnOccurrence(day: string): Promise<void>;
  /** The day TaskNotes' menu acts on, or null when the Gantt left the day to TaskNotes. */
  dayTheTaskMenuActsOn(): Promise<string | null>;
}

export async function openGanttWithTaskRecurringDaily(days: { from: string; to: string }): Promise<GanttWithRecurringTask> {
  driver.prepareScratchVault(driver.taskRecurringDaily(days.from, days.to));
  await driver.launchScratchVault();
  await driver.openGantt(days.from);
  await driver.recordTaskMenuRequests();
  return {
    openTaskMenuOnOccurrence: (day) => driver.openTaskMenuOnOccurrence(day),
    dayTheTaskMenuActsOn: () => driver.readTaskMenuDay(),
  };
}
