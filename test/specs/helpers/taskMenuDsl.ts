import * as driver from "./taskMenuDriver";
import { setVaultTimeZone } from "./todayLineDriver";

/**
 * DSL for specs about TaskNotes' task menu opened from the Gantt in real
 * Obsidian. Specs speak of calendar days ("YYYY-MM-DD"): the days a task
 * recurs on, the occurrence the menu is opened on, and the day the Gantt
 * hands the menu. The chart also holds a task that does not recur. A task can
 * have one occurrence moved: drawn on another day, it keeps its own day.
 */

export interface GanttWithRecurringTask {
  openOccurrenceNoteFromTheTaskMenuOn(day: string): Promise<void>;
  openTaskMenuOnOccurrenceDrawnOn(day: string): Promise<void>;
  /** The occurrence day of the note TaskNotes opened. */
  occurrenceOfTheOpenNote(): Promise<string>;
  openTaskMenuOnTaskThatDoesNotRecur(): Promise<void>;
  /** The day the Gantt handed TaskNotes' menu, or null when it left the day to TaskNotes. */
  dayHandedToTheTaskMenu(): Promise<string | null>;
}

export interface RecurringDaily {
  from: string;
  to: string;
  /** Moves the occurrence that recurs `on` one day to be drawn on another, `to`. */
  movingOccurrence?: { on: string; to: string };
  /** TaskNotes' vault time zone (an IANA name), west of this device; none by default. */
  vaultTimeZoneWestOfDevice?: string;
}

export async function openGanttWithTaskRecurringDaily(days: RecurringDaily): Promise<GanttWithRecurringTask> {
  driver.prepareScratchVault(driver.taskRecurringDaily(days.from, days.to, days.movingOccurrence));
  await driver.launchScratchVault();
  const zone = days.vaultTimeZoneWestOfDevice;
  if (zone) {
    if (!driver.isWestOfDevice(zone, days.from)) throw new Error(`${zone} is not west of this device's time zone`);
    await setVaultTimeZone(zone);
  }
  await driver.openGantt(days.movingOccurrence?.to ?? days.from);
  await driver.recordTaskMenuRequests();
  return {
    openOccurrenceNoteFromTheTaskMenuOn: async (day) => {
      await driver.openTaskMenuOnOccurrence(day);
      await driver.chooseOccurrenceNoteInTaskMenu();
    },
    openTaskMenuOnOccurrenceDrawnOn: (day) => driver.openTaskMenuOnOccurrence(day),
    occurrenceOfTheOpenNote: () => driver.readOccurrenceOfOpenNote(),
    openTaskMenuOnTaskThatDoesNotRecur: () => driver.openTaskMenuOnTaskThatDoesNotRecur(),
    dayHandedToTheTaskMenu: () => driver.readTaskMenuDay(),
  };
}
