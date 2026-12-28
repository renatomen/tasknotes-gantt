import * as driver from "./taskTreeDriver";

/** What the Gantt offers to do with every task that has subtasks. */
export type Offer = "collapse" | "expand" | "neither";

/** DSL for specs about tasks and their subtasks in a Gantt in real Obsidian. */
export interface GanttOfTasks {
  /** Takes the offer to collapse, so that no subtask shows. */
  collapseAll(): Promise<void>;
  /** Takes the offer to expand, so that every subtask shows. */
  expandAll(): Promise<void>;
  offered(): Promise<Offer>;
}

export async function openGanttWith({ subtasks }: { subtasks: boolean }): Promise<GanttOfTasks> {
  // Collapsing leaves these five. With only two or three, the Gantt is so short that another button covers the offer to expand.
  const topTasks = ["Build", "Test", "Review", "Release", "Handover"].map((name) => ({ name }));
  const tasks = subtasks
    ? [...topTasks, { name: "Foundations", parent: "Build" }, { name: "Trial run", parent: "Test" }]
    : topTasks;
  await driver.launchVaultWithTasks(tasks);
  await driver.openGantt({ expected: tasks });
  return {
    collapseAll: () => driver.takeOffer("collapse", { shownAfter: topTasks }),
    expandAll: () => driver.takeOffer("expand", { shownAfter: tasks }),
    offered: driver.readOffer,
  };
}
