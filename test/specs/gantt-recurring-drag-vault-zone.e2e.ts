import { expect } from "@wdio/globals";
import { openGanttWithTimedRecurringTask } from "./helpers/recurringDragDsl";

describe("moving a recurring task on the Gantt under TaskNotes' vault time zone", () => {
  it("should record the occurrence it was moved from when the vault's time zone puts its scheduled time on the day before the one it is written on", async () => {
    const gantt = await openGanttWithTimedRecurringTask({
      recursDaily: { from: "2026-03-08", to: "2026-03-14" },
      scheduledAt: "2026-03-11T11:00:00Z",
      vaultTimeZone: "Etc/GMT+12",
    });

    await gantt.moveTheTaskByDays(-1);

    expect(await gantt.occurrenceRecordedAsMoved()).toBe("2026-03-10");
  });

  it("should record the occurrence it was moved from when the vault's time zone puts its scheduled time on the day after the one it is written on", async () => {
    const gantt = await openGanttWithTimedRecurringTask({
      recursDaily: { from: "2026-03-08", to: "2026-03-14" },
      scheduledAt: "2026-03-10T10:30:00Z",
      vaultTimeZone: "Pacific/Kiritimati",
    });

    await gantt.moveTheTaskByDays(1);

    expect(await gantt.occurrenceRecordedAsMoved()).toBe("2026-03-11");
  });

  it("should record no move once the task is dragged back to the occurrence it was moved from under the vault's time zone", async () => {
    const gantt = await openGanttWithTimedRecurringTask({
      recursDaily: { from: "2026-03-08", to: "2026-03-14" },
      scheduledAt: "2026-03-11T11:00:00Z",
      vaultTimeZone: "Etc/GMT+12",
    });
    await gantt.moveTheTaskOffItsOccurrenceByDays(-1);

    await gantt.moveTheTaskByDays(1);

    expect(await gantt.occurrenceRecordedAsMoved()).toBeNull();
  });
});
