import { browser, $ } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { Offer } from "./taskTreeDsl";
import { waitUntilOrExplain } from "./waitReady";

/** Protocol driver for tasks and their subtasks in a Gantt in real Obsidian. */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_BASE = path.resolve(__dirname, "../../vaults/gantt-readonly/Gantt.base");
const GANTT_BASE = "Gantt.base";
const BAR = ".og-bases-gantt .wx-bar";
const CONTROLS = ".og-bases-gantt .zoom-controls-stack";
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

/** Starts Obsidian on a vault that holds only these tasks. Obsidian runs on a copy, so the vault made here is only its source. */
export async function launchVaultWithTasks(tasks: readonly TaskNote[]): Promise<void> {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), "og-task-tree-"));
  try {
    fs.copyFileSync(FIXTURE_BASE, path.join(vault, GANTT_BASE));
    for (const { name, parent } of tasks) {
      const parentLines = parent ? ["parent:", `  - "[[${parent}]]"`] : [];
      const note = ["---", "start: 2026-04-02", "due: 2026-04-10", ...parentLines, "---", ""].join("\n");
      fs.writeFileSync(path.join(vault, `${name}.md`), note, "utf8");
    }
    await browser.reloadObsidian({ vault, plugins: ["tasknotes-gantt"] });
  } finally {
    fs.rmSync(vault, { recursive: true, force: true });
  }
  await browser.executeObsidian(async ({ app }) => {
    const plugins = (app as unknown as {
      internalPlugins?: {
        getPluginById?: (id: string) => { enabled?: boolean } | undefined;
        enablePluginAndSave?: (id: string) => Promise<void>;
      };
    }).internalPlugins;
    const bases = plugins?.getPluginById?.("bases");
    if (bases && !bases.enabled) await plugins?.enablePluginAndSave?.("bases");
  });
}

export async function openGantt({ expected }: { expected: readonly TaskNote[] }): Promise<void> {
  await browser.executeObsidian(async ({ app }, basePath) => {
    const file = app.vault.getFileByPath(basePath);
    if (!file) throw new Error(`the vault has no ${basePath}`);
    await app.workspace.getLeaf(true).openFile(file);
  }, GANTT_BASE);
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
