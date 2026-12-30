import { browser, $ } from "@wdio/globals";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as chart from "./chartHeight";
import type { Offer } from "./taskTreeDsl";
import { launchVault, note, openInNewTab } from "./vaultLauncher";
import { waitUntilOrExplain } from "./waitReady";

/** Protocol driver for tasks and their subtasks in a Gantt in real Obsidian. */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_BASE = path.resolve(__dirname, "../../vaults/gantt-readonly/Gantt.base");
const GANTT_BASE = "Gantt.base";
const GANTT = ".og-bases-gantt";
const BAR = `${GANTT} .wx-bar`;
const CONTROLS = `${GANTT} .zoom-controls-stack`;
const COLLAPSE_BUTTON = `${CONTROLS} .collapse-all`;
const LOAD_TIMEOUT_MS = 60000;
const SETTLE_TIMEOUT_MS = 10000;

/** The button says what it does in its name, its tooltip and its icon. */
const SIGNS: Record<string, Offer> = {
  "Collapse all | Collapse all | lucide-chevrons-down-up": "collapse",
  "Expand all | Expand all | lucide-chevrons-up-down": "expand",
};

export interface TaskNote {
  name: string;
  parent?: string;
}

/** Starts Obsidian on a vault that holds only these tasks. */
export async function launchVaultWithTasks(
  tasks: readonly TaskNote[],
  { minHeight, maxHeight }: { minHeight?: number; maxHeight?: number } = {},
): Promise<void> {
  const viewOptions = Object.entries({ tngantt_minHeight: minHeight, tngantt_maxHeight: maxHeight })
    .filter(([, height]) => height !== undefined)
    .map(([option, height]) => `    ${option}: ${height}\n`)
    .join("");
  const files: Record<string, string> = { [GANTT_BASE]: fs.readFileSync(FIXTURE_BASE, "utf8") + viewOptions };
  for (const { name, parent } of tasks) {
    const parentLines = parent ? ["parent:", `  - "[[${parent}]]"`] : [];
    files[`${name}.md`] = note("start: 2026-04-02", "due: 2026-04-10", ...parentLines);
  }
  await launchVault({ files });
}

export async function openGantt({ expected }: { expected: readonly TaskNote[] }): Promise<void> {
  await openInNewTab(GANTT_BASE);
  await waitForTasks(expected, LOAD_TIMEOUT_MS);
  await $(`${CONTROLS} .zoom-in`).waitForDisplayed({
    timeout: SETTLE_TIMEOUT_MS,
    timeoutMsg: "the Gantt shows no floating controls",
  });
}

/** Presses the button if it offers what is wanted, and waits until exactly these tasks show. */
export async function takeOffer(
  wanted: "collapse" | "expand",
  { shownAfter }: { shownAfter: readonly TaskNote[] },
): Promise<void> {
  const offer = await readOffer();
  if (offer !== wanted) throw new Error(`the Gantt does not offer to ${wanted} the tasks; its offer: ${offer}`);
  await $(COLLAPSE_BUTTON).click();
  await waitForTasks(shownAfter, SETTLE_TIMEOUT_MS);
}

export async function readOffer(): Promise<Offer> {
  const button = $(COLLAPSE_BUTTON);
  if (!(await button.isExisting())) return "neither";
  if (!(await button.isDisplayed())) throw new Error("the button to collapse or expand the tasks is there but cannot be seen");
  if (!(await button.isEnabled())) throw new Error("the button to collapse or expand the tasks is there but cannot be used");
  const drawing = button.$("svg");
  if (!(await drawing.isDisplayed())) throw new Error("the button to collapse or expand the tasks shows no icon");
  const icon = /lucide-chevrons-[\w-]+/.exec((await drawing.getAttribute("class")) ?? "")?.[0];
  const signs = [await button.getAttribute("aria-label"), await button.getAttribute("title"), icon].join(" | ");
  const offer = SIGNS[signs];
  if (!offer) throw new Error(`the button's name, tooltip and icon make no offer together: ${signs}`);
  return offer;
}

export const readChartHeight = (): Promise<number> => chart.readChartHeight(GANTT);

/** Waits until the Gantt draws a bar for exactly these tasks, a subtask once for its parent. */
async function waitForTasks(tasks: readonly TaskNote[], timeout: number): Promise<void> {
  const expected = tasks.map(({ name, parent }) => (parent ? `${parent} > ${name}` : name)).sort();
  let drawn: string[] = [];
  await waitUntilOrExplain(
    async () => {
      drawn = (await readBarIds()).map(placeInTree).sort();
      return drawn.join() === expected.join();
    },
    () => `the Gantt should draw ${expected.join(", ")}, but it draws ${drawn.join(", ") || "nothing"}`,
    { timeout },
  );
}

/** The ids of the bars a user can see. */
const readBarIds = (): Promise<string[]> =>
  browser.execute(
    (bar) =>
      Array.from(document.querySelectorAll<HTMLElement>(bar))
        .filter((el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
        .map((el) => el.dataset.id ?? ""),
    BAR,
  );

/** A bar's id names its note and then the note's parents: ":Trial run.md#parent-Test.md" is "Test > Trial run". */
function placeInTree(barId: string): string {
  return barId
    .replace(/^:/, "")
    .split("#parent-")
    .map((note) => note.replace(/\.md$/, ""))
    .reverse()
    .join(" > ");
}
