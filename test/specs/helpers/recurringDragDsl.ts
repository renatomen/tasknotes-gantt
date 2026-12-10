import * as driver from "./recurringDragDriver";
import { isWestOfDevice } from "./taskMenuDriver";
import { setVaultTimeZone } from "./todayLineDriver";

/**
 * DSL for specs about moving a recurring task on the Gantt in real Obsidian.
 * Specs speak of calendar days ("YYYY-MM-DD") and of the instant the task is
 * scheduled at. TaskNotes keeps the occurrence a task was moved from; a spec
 * reads that day back, or null when TaskNotes recorded no move.
 */

export interface GanttWithTimedRecurringTask {
  moveTheTaskByDays(days: number): Promise<void>;
  /** The occurrence TaskNotes holds as moved, or null when it recorded no move. */
  occurrenceRecordedAsMoved(): Promise<string | null>;
}

export interface TimedRecurringTask {
  recursDaily: { from: string; to: string };
  /** An instant with an offset, such as "2026-03-11T06:00:00Z". */
  scheduledAt: string;
  /** TaskNotes' vault time zone (an IANA name), west of this device; none by default. */
  vaultTimeZoneWestOfDevice?: string;
}

export async function openGanttWithTimedRecurringTask(task: TimedRecurringTask): Promise<GanttWithTimedRecurringTask> {
  driver.prepareScratchVault(driver.taskRecurringDailyAt(task.recursDaily.from, task.recursDaily.to, task.scheduledAt));
  await driver.launchScratchVault();
  const zone = task.vaultTimeZoneWestOfDevice;
  if (zone) {
    if (!isWestOfDevice(zone, task.recursDaily.from)) throw new Error(`${zone} is not west of this device's time zone`);
    await setVaultTimeZone(zone);
  }
  await driver.openGantt();
  return {
    moveTheTaskByDays: (days) => driver.moveTaskByDays(days),
    occurrenceRecordedAsMoved: () => driver.readOccurrenceRecordedAsMoved(),
  };
}
