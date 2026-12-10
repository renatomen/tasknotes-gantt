import { expect } from "@wdio/globals";
import { openGanttWithTaskRecurringDaily } from "./helpers/taskMenuDsl";

describe("TaskNotes' task menu opened from the Gantt acts on the clicked occurrence", () => {
  it("should act on an occurrence's day when the task menu is opened on that occurrence", async () => {
    const gantt = await openGanttWithTaskRecurringDaily({ from: "2026-03-10", to: "2026-03-12" });

    await gantt.openTaskMenuOnOccurrence("2026-03-11");

    expect(await gantt.dayTheTaskMenuActsOn()).toBe("2026-03-11");
  });
});
