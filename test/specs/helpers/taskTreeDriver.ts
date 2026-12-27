import { browser, $, $$ } from "@wdio/globals";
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
const SUBTASK_BAR = `${BAR}[data-id*="#parent-"]`;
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

export async function openGantt({ expectedBars }: { expectedBars: number }): Promise<void> {
  await browser.executeObsidian(async ({ app }, basePath) => {
    const file = app.vault.getFileByPath(basePath);
    if (!file) throw new Error(`the vault has no ${basePath}`);
    await app.workspace.getLeaf(true).openFile(file);
  }, GANTT_BASE);
  await waitForBars(BAR, expectedBars, "the Gantt's tasks", LOAD_TIMEOUT_MS);
  await $(`${CONTROLS} .zoom-in`).waitForDisplayed({
    timeout: SETTLE_TIMEOUT_MS,
    timeoutMsg: "the Gantt shows no floating controls",
  });
}

export async function collapseAll(): Promise<void> {
  const offer = await readOffer();
  if (offer !== "collapse") throw new Error(`the Gantt does not offer to collapse the tasks; its offer: ${offer}`);
  await $(COLLAPSE_BUTTON).click();
  await waitForBars(SUBTASK_BAR, 0, "the subtasks after collapsing", SETTLE_TIMEOUT_MS);
}

export async function readOffer(): Promise<Offer> {
  const button = $(COLLAPSE_BUTTON);
  if (!(await button.isExisting())) return "neither";
  if (!(await button.isDisplayed())) throw new Error("the button to collapse or expand the tasks is there but cannot be seen");
  const icon = /lucide-chevrons-[\w-]+/.exec((await button.$("svg").getAttribute("class")) ?? "")?.[0];
  const signs = [await button.getAttribute("aria-label"), await button.getAttribute("title"), icon].join(" | ");
  const offer = SIGNS[signs];
  if (!offer) throw new Error(`the button's name, tooltip and icon make no offer together: ${signs}`);
  return offer;
}

async function waitForBars(selector: string, expected: number, what: string, timeout: number): Promise<void> {
  let drawn = -1;
  await waitUntilOrExplain(
    async () => {
      drawn = await $$(selector).length;
      return drawn === expected;
    },
    () => `${what} should have ${expected} bars, but ${drawn} are drawn`,
    { timeout },
  );
}
