import { readDeviceDay } from "../../helpers/deviceDay";
import * as driver from "./recurringDragDriver";
import { setVaultTimeZone } from "./todayLineDriver";

/**
 * DSL for specs about moving a recurring task on the Gantt in real Obsidian.
 * Specs speak of calendar days ("YYYY-MM-DD") and of the instant the task is
 * scheduled at. TaskNotes keeps the occurrence a task was moved from; a spec
 * reads that day back, or null when TaskNotes recorded no move.
 */

export interface GanttWithTimedRecurringTask {
  /**
   * Fails unless TaskNotes holds the task as the scenario wrote it, or as the
   * last move left it, before the drag, and then holds it on its vault day
   * and its due day, both shifted by `days`.
   */
  moveTheTaskByDays(days: number): Promise<void>;
  /** Moves the task likewise, and fails unless TaskNotes recorded the occurrence it was moved from. */
  moveTheTaskOffItsOccurrenceByDays(days: number): Promise<void>;
  /**
   * The occurrence TaskNotes held as moved when the last move landed, or null
   * when it recorded no move. Fails when the task was not moved.
   */
  occurrenceRecordedAsMoved(): Promise<string | null>;
}

export interface TimedRecurringTask {
  recursDaily: { from: string; to: string };
  /** An instant written in UTC, such as "2026-03-11T11:00:00Z". */
  scheduledAt: driver.UtcInstant;
  /**
   * TaskNotes' vault time zone (an IANA name). It must put `scheduledAt` on
   * another day than this device does, or the spec could not tell the vault's
   * day from the device's.
   */
  vaultTimeZone: string;
}

function vaultDayOf(instantIso: string, zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(instantIso));
}

export async function openGanttWithTimedRecurringTask(task: TimedRecurringTask): Promise<GanttWithTimedRecurringTask> {
  const zone = task.vaultTimeZone;
  if (vaultDayOf(task.scheduledAt, zone) === readDeviceDay(task.scheduledAt)) {
    throw new Error(`${zone} puts ${task.scheduledAt} on this device's day, so the spec cannot tell the two apart`);
  }
  driver.prepareScratchVault(driver.taskRecurringDailyAt(task.recursDaily.from, task.recursDaily.to, task.scheduledAt));
  await driver.launchScratchVault();
  await setVaultTimeZone(zone);
  await driver.openGantt();
  let vaultDay = vaultDayOf(task.scheduledAt, zone);
  let landed: driver.RecordedTask | undefined;
  const moveTheTaskByDays = async (days: number): Promise<void> => {
    const landsOn = driver.dayShiftedBy(vaultDay, days);
    const from = landed ?? driver.recordAsWrittenAt(task.scheduledAt);
    landed = await driver.moveTaskByDays(days, { from, landsOn });
    vaultDay = landsOn;
  };
  const occurrenceRecordedAsMoved = async (): Promise<string | null> => {
    if (!landed) throw new Error("the task was not moved, so TaskNotes had no move to record");
    return landed.recurrenceOriginalDate;
  };
  return {
    moveTheTaskByDays,
    moveTheTaskOffItsOccurrenceByDays: async (days) => {
      const occurrence = vaultDay;
      await moveTheTaskByDays(days);
      const recorded = await occurrenceRecordedAsMoved();
      if (recorded !== occurrence) {
        throw new Error(`TaskNotes recorded the task as moved from ${recorded}, not from ${occurrence}`);
      }
    },
    occurrenceRecordedAsMoved,
  };
}
