import * as driver from "./taskTreeDriver";

/** What the Gantt offers to do with every task that has subtasks. */
export type Offer = "collapse" | "expand" | "neither";

/** DSL for specs about tasks and their subtasks in a Gantt in real Obsidian. */
export interface GanttOfTasks {
  /** Takes the offer to collapse, so that no subtask shows. */
  collapseAll(): Promise<void>;
  offered(): Promise<Offer>;
}

export async function openGanttWith({ subtasks }: { subtasks: boolean }): Promise<GanttOfTasks> {
  const topTasks = [{ name: "Build" }, { name: "Test" }];
  const tasks = subtasks
    ? [...topTasks, { name: "Foundations", parent: "Build" }, { name: "Trial run", parent: "Test" }]
    : topTasks;
  await driver.launchVaultWithTasks(tasks);
  await driver.openGantt({ expected: tasks });
  return { collapseAll: () => driver.collapseAll({ remaining: topTasks }), offered: driver.readOffer };
}
