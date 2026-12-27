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
  const tasks = subtasks
    ? [{ name: "Build" }, { name: "Test" }, { name: "Foundations", parent: "Build" }, { name: "Trial run", parent: "Test" }]
    : [{ name: "Build" }, { name: "Test" }];
  await driver.launchVaultWithTasks(tasks);
  await driver.openGantt({ expectedBars: tasks.length });
  return { collapseAll: driver.collapseAll, offered: driver.readOffer };
}
