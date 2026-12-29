import * as driver from "./embeddedGanttDriver";

/** How many notices stand above the chart. */
export type Notices = "none" | "one" | "several";

/** What a vertical scroll bar in the embed moves. */
export type ScrollBar = "the tasks" | "the whole Gantt" | "a part of the Gantt that should not scroll";

/** The Gantt in the note. Unless a spec says otherwise, it is as crowded as it gets. */
export interface Embed {
  tasks?: "all fit" | "too many to fit";
  notices?: Notices;
}

/** DSL for specs about a Gantt embedded in a note in real Obsidian. */
export interface EmbeddedGantt {
  scrollBars(): Promise<ScrollBar[]>;
  /** The names of the buttons that do not show whole. */
  buttonsCutOff(): Promise<string[]>;
  scrollTasksToTheirEnd(): Promise<void>;
  /** The lowest task that shows whole. */
  lastTaskInView(): Promise<string>;
  lastTask: string;
}

const TASK_COUNT = { "all fit": 5, "too many to fit": 20 };

export async function embedGanttInNote({
  tasks = "too many to fit",
  notices = "several",
}: Embed = {}): Promise<EmbeddedGantt> {
  const taskNames = Array.from({ length: TASK_COUNT[tasks] }, (_, index) => `Task ${index + 1}`);
  const lastTask = taskNames.at(-1)!;
  await driver.launchVaultWithEmbed({ taskNames, notices });
  await driver.openNote({ notices });
  return {
    scrollBars: driver.readScrollBars,
    buttonsCutOff: driver.readButtonsCutOff,
    scrollTasksToTheirEnd: () => driver.scrollTasksToEnd({ lastTask }),
    lastTaskInView: driver.readLastTaskInView,
    lastTask,
  };
}
