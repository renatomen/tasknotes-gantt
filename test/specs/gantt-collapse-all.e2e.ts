import { expect } from "@wdio/globals";
import { openGanttWith } from "./helpers/taskTreeDsl";

describe("Collapsing or expanding every task at once", () => {
  it("should offer to collapse the tasks while their subtasks show", async () => {
    const gantt = await openGanttWith({ subtasks: true });

    expect(await gantt.offered()).toBe("collapse");
  });

  it("should offer to expand the tasks once all of them are collapsed", async () => {
    const gantt = await openGanttWith({ subtasks: true });

    await gantt.collapseAll();

    expect(await gantt.offered()).toBe("expand");
  });

  it("should offer to collapse the tasks again once all of them are expanded", async () => {
    const gantt = await openGanttWith({ subtasks: true });
    await gantt.collapseAll();

    await gantt.expandAll();

    expect(await gantt.offered()).toBe("collapse");
  });

  it("should expand the tasks again even when only two were left", async () => {
    const gantt = await openGanttWith({ topTasks: "two", subtasks: true });
    await gantt.collapseAll();

    await gantt.expandAll();

    expect(await gantt.offered()).toBe("collapse");
  });

  it("should offer neither when no task has subtasks", async () => {
    const gantt = await openGanttWith({ subtasks: false });

    expect(await gantt.offered()).toBe("neither");
  });
});
