import { expect } from "@wdio/globals";
import { embedGanttInNote } from "./helpers/embeddedGanttDsl";

describe("A Gantt embedded in a note", () => {
  for (const notices of ["none", "one", "several"] as const) {
    it(`should have a scroll bar for its tasks alone (notices above the chart: ${notices})`, async () => {
      const gantt = await embedGanttInNote({ notices });

      expect(await gantt.scrollBars()).toEqual(["the tasks"]);
    });
  }

  it("should have no scroll bar when all its tasks fit", async () => {
    const gantt = await embedGanttInNote({ tasks: "all fit" });

    expect(await gantt.scrollBars()).toEqual([]);
  });

  it("should show all its buttons whole", async () => {
    const gantt = await embedGanttInNote();

    expect(await gantt.buttonsCutOff()).toEqual([]);
  });

  it("should show its last task once the tasks are scrolled to their end", async () => {
    const gantt = await embedGanttInNote();

    await gantt.scrollTasksToTheirEnd();

    expect(await gantt.lastTaskInView()).toBe(gantt.lastTask);
  });
});
