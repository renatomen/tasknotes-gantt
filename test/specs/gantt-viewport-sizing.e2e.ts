import { expect } from "@wdio/globals";
import { openGanttWith } from "./helpers/taskTreeDsl";

describe("The height of the chart", () => {
  it("should stop at the max height when the tasks need more", async () => {
    const gantt = await openGanttWith({ subtasks: true, maxHeight: 300 });

    expect(await gantt.chartHeight()).toBe(300);
  });

  it("should shrink to the min height once a single task is left", async () => {
    const gantt = await openGanttWith({ topTasks: "one", subtasks: true, minHeight: 150, maxHeight: 300 });

    await gantt.collapseAll();

    expect(await gantt.chartHeight()).toBe(150);
  });

  it("should grow from the min height back to the max height once the subtasks are expanded again", async () => {
    const gantt = await openGanttWith({ topTasks: "one", subtasks: true, minHeight: 150, maxHeight: 300 });
    await gantt.collapseAll();
    const collapsed = await gantt.chartHeight();

    await gantt.expandAll();

    expect([collapsed, await gantt.chartHeight()]).toEqual([150, 300]);
  });
});
