import { expect } from "@wdio/globals";
import { openGanttWithTaskNotes } from "./helpers/todayLineDsl";

describe("The Gantt's today line follows TaskNotes' vault time zone", () => {
  it("should move the today line to the vault's day when the vault time zone is on another day", async () => {
    const gantt = await openGanttWithTaskNotes();

    const vaultDay = await gantt.setVaultTimeZoneOnAnotherDay();

    expect(await gantt.todayLineShift()).toBe(vaultDay);
  });
});
