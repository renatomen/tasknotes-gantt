import * as driver from "./taskMenuDriver";

/**
 * DSL for specs about TaskNotes' task menu opened from the Gantt in real
 * Obsidian. Specs speak of calendar days ("YYYY-MM-DD"): the days a task
 * recurs on, the occurrence the menu is opened on, and the day the Gantt
 * hands the menu. The chart also holds a task that does not recur.
 */

export interface GanttWithRecurringTask {
  openOccurrenceNoteFromTheTaskMenuOn(day: string): Promise<void>;
  /** The occurrence day of the note TaskNotes opened. */
  occurrenceOfTheOpenNote(): Promise<string>;
  openTaskMenuOnTaskThatDoesNotRecur(): Promise<void>;
  /** The day the Gantt handed TaskNotes' menu, or null when it left the day to TaskNotes. */
  dayHandedToTheTaskMenu(): Promise<string | null>;
}

export async function openGanttWithTaskRecurringDaily(days: { from: string; to: string }): Promise<GanttWithRecurringTask> {
  driver.prepareScratchVault(driver.taskRecurringDaily(days.from, days.to));
  await driver.launchScratchVault();
  await driver.openGantt(days.from);
  await driver.recordTaskMenuRequests();
  return {
    openOccurrenceNoteFromTheTaskMenuOn: async (day) => {
      await driver.openTaskMenuOnOccurrence(day);
      await driver.chooseOccurrenceNoteInTaskMenu();
    },
    occurrenceOfTheOpenNote: () => driver.readOccurrenceOfOpenNote(),
    openTaskMenuOnTaskThatDoesNotRecur: () => driver.openTaskMenuOnTaskThatDoesNotRecur(),
    dayHandedToTheTaskMenu: () => driver.readTaskMenuDay(),
  };
}
