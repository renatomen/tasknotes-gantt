import { expect } from "@wdio/globals";
import { openGanttWith } from "./helpers/taskTreeDsl";

describe("The height of the chart", () => {
  it("should stop at the max height when the tasks need more", async () => {
    const gantt = await openGanttWith({ subtasks: true, maxHeight: 300 });

    expect(await gantt.chartHeight()).toBe(300);
  });

  it("should shrink with the tasks once their subtasks are collapsed", async () => {
    const gantt = await openGanttWith({ subtasks: true, maxHeight: 300 });

    await gantt.collapseAll();

    expect(await gantt.chartHeight()).toBeLessThan(300);
  });

  it("should grow back to the max height once the subtasks are expanded again", async () => {
    const gantt = await openGanttWith({ subtasks: true, maxHeight: 300 });
    await gantt.collapseAll();

    await gantt.expandAll();

    expect(await gantt.chartHeight()).toBe(300);
  });
});
