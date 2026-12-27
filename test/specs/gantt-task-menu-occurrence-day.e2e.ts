import { expect } from "@wdio/globals";
import { openGanttWithTaskRecurringDaily } from "./helpers/taskMenuDsl";

describe("TaskNotes' task menu opened from the Gantt", () => {
  it("should open the note of the occurrence the menu was opened on", async () => {
    const gantt = await openGanttWithTaskRecurringDaily({ from: "2026-03-10", to: "2026-03-12" });

    await gantt.openOccurrenceNoteFromTheTaskMenuOn("2026-03-11");

    expect(await gantt.occurrenceOfTheOpenNote()).toBe("2026-03-11");
  });

  it("should open the note of the occurrence the menu was opened on when the vault's time zone is west of the device", async () => {
    const gantt = await openGanttWithTaskRecurringDaily({
      from: "2026-03-10",
      to: "2026-03-12",
      vaultTimeZoneWestOfDevice: "Etc/GMT+12",
    });

    await gantt.openOccurrenceNoteFromTheTaskMenuOn("2026-03-11");

    expect(await gantt.occurrenceOfTheOpenNote()).toBe("2026-03-11");
  });

  it("should open the note of the occurrence the menu was opened on when the vault's time zone is east of UTC", async () => {
    const gantt = await openGanttWithTaskRecurringDaily({
      from: "2026-03-10",
      to: "2026-03-12",
      vaultTimeZoneEastOfUtc: "Pacific/Auckland",
    });

    await gantt.openOccurrenceNoteFromTheTaskMenuOn("2026-03-11");

    expect(await gantt.occurrenceOfTheOpenNote()).toBe("2026-03-11");
  });

  it("should hand the menu a moved occurrence's own day when it is opened where that occurrence is drawn", async () => {
    const gantt = await openGanttWithTaskRecurringDaily({
      from: "2026-03-10",
      to: "2026-03-12",
      movingOccurrence: { on: "2026-03-10", to: "2026-03-08" },
    });

    await gantt.openTaskMenuOnOccurrenceDrawnOn("2026-03-08");

    expect(await gantt.dayHandedToTheTaskMenu()).toBe("2026-03-10");
  });

  it("should leave the day to TaskNotes when the menu is opened on a task that does not recur", async () => {
    const gantt = await openGanttWithTaskRecurringDaily({ from: "2026-03-10", to: "2026-03-12" });

    await gantt.openTaskMenuOnTaskThatDoesNotRecur();

    expect(await gantt.dayHandedToTheTaskMenu()).toBeNull();
  });
});
