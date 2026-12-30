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
  /** In pixels, without the notices above the chart. */
  chartHeight(): Promise<number>;
}

export interface TaskTree {
  /** The tasks that are left once all are collapsed. */
  topTasks?: "one" | "two" | "several";
  subtasks: boolean;
  /** The options of these names, in pixels. */
  minHeight?: number;
  maxHeight?: number;
}

const TASK_TREES = {
  one: {
    topTasks: ["Build"],
    subtasks: ["Foundations", "Walls", "Roof", "Windows", "Doors"].map((name) => ({ name, parent: "Build" })),
  },
  two: {
    topTasks: ["Build", "Test"],
    subtasks: [
      { name: "Foundations", parent: "Build" },
      { name: "Trial run", parent: "Test" },
    ],
  },
  several: {
    topTasks: ["Build", "Test", "Review", "Release", "Handover"],
    subtasks: [
      { name: "Foundations", parent: "Build" },
      { name: "Trial run", parent: "Test" },
    ],
  },
};

export async function openGanttWith({
  topTasks: count = "several",
  subtasks,
  minHeight,
  maxHeight,
}: TaskTree): Promise<GanttOfTasks> {
  const tree = TASK_TREES[count];
  const topTasks = tree.topTasks.map((name) => ({ name }));
  const tasks = subtasks ? [...topTasks, ...tree.subtasks] : topTasks;
  await driver.launchVaultWithTasks(tasks, { minHeight, maxHeight });
  await driver.openGantt({ expected: tasks });
  return {
    collapseAll: () => driver.takeOffer("collapse", { shownAfter: topTasks }),
    expandAll: () => driver.takeOffer("expand", { shownAfter: tasks }),
    offered: driver.readOffer,
    chartHeight: driver.readChartHeight,
  };
}
