import { browser, $$ } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { waitUntilOrExplain } from "./waitReady";

/**
 * Protocol driver for the today line in real Obsidian with TaskNotes. It is
 * the only layer that knows where TaskNotes 5.2 keeps the vault time zone
 * (mdbase.yaml, resolved by its VaultTimeZoneService) and how the line is
 * drawn. Code inside `executeObsidian` runs in the page, so it cannot call
 * this module's functions.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-calendar");
const SCRATCH_VAULT = path.join(os.tmpdir(), "og-today-vault-zone-e2e");
const GANTT_BASE = "Calendar.base";
const TODAY_LINE = '.og-bases-gantt .og-marker[data-og-marker="today"]';
const LOAD_TIMEOUT_MS = 60000;
const SETTLE_TIMEOUT_MS = 15000;

function isoDayFromToday(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

/** A copy of the calendar fixture with a task spanning today, so the line is in view. */
export function prepareScratchVault(): void {
  fs.rmSync(SCRATCH_VAULT, { recursive: true, force: true });
  fs.cpSync(FIXTURE_VAULT, SCRATCH_VAULT, { recursive: true });
  fs.writeFileSync(
    path.join(SCRATCH_VAULT, "Task Spanning Today.md"),
    `---\nstart: ${isoDayFromToday(-3)}\ndue: ${isoDayFromToday(3)}\n---\n`,
    "utf8",
  );
}

export async function launchScratchVault(): Promise<void> {
  await browser.reloadObsidian({ vault: SCRATCH_VAULT, plugins: ["tasknotes-gantt", "tasknotes"] });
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

/** Opens the Gantt afresh, so it reads the vault clock as it renders. */
export async function openGantt(): Promise<void> {
  await browser.executeObsidian(async ({ app }, basePath) => {
    app.workspace.detachLeavesOfType("bases");
    const file = app.vault.getAbstractFileByPath(basePath);
    if (file) await app.workspace.getLeaf(true).openFile(file as never);
  }, GANTT_BASE);
  await waitUntilOrExplain(
    async () => (await $$(TODAY_LINE).length) > 0,
    () => `the Gantt on ${GANTT_BASE} drew no today line`,
    { timeout: LOAD_TIMEOUT_MS },
  );
}

/** The day ("YYYY-MM-DD") of the timeline header cell the today line stands in. */
export async function readTodayLineDay(): Promise<string> {
  let day = "";
  // The header renders only the cells in view, so each try brings the line into view.
  await waitUntilOrExplain(
    async () => {
      const found = await browser.execute((lineSelector) => {
        const marker = document.querySelector(lineSelector);
        if (!marker) return null;
        marker.scrollIntoView({ inline: "center", block: "nearest" });
        const line = marker.getBoundingClientRect();
        const x = line.left + line.width / 2;
        for (const cell of Array.from(document.querySelectorAll(".og-bases-gantt .wx-scale [class*='og-d-']"))) {
          const box = cell.getBoundingClientRect();
          if (box.left <= x && x < box.right) {
            return /og-d-(\d{4}-\d{2}-\d{2})/.exec(cell.className)?.[1] ?? null;
          }
        }
        return null;
      }, TODAY_LINE);
      day = found ?? "";
      return day !== "";
    },
    () => "no timeline day cell under the today line",
    { timeout: SETTLE_TIMEOUT_MS },
  );
  return day;
}

/**
 * Sets mdbase.yaml's zone, as a user would, and waits until TaskNotes holds it.
 * TaskNotes 5.2 writes the vault's mdbase.yaml, zone line included, when it
 * starts; the step edits that line and never writes a config of its own.
 */
export async function setVaultTimeZone(zone: string): Promise<void> {
  await waitUntilOrExplain(
    async () =>
      browser.executeObsidian(async ({ app }, wanted) => {
        const adapter = app.vault.adapter;
        if (!(await adapter.exists("mdbase.yaml"))) return false;
        const current = await adapter.read("mdbase.yaml");
        const zoneLine = /^(\s*)timezone:.*$/m;
        if (!zoneLine.test(current)) return false;
        await adapter.write("mdbase.yaml", current.replace(zoneLine, `$1timezone: ${wanted}`));
        return true;
      }, zone),
    () => "TaskNotes wrote no mdbase.yaml with a timezone line to edit",
    { timeout: SETTLE_TIMEOUT_MS },
  );
  let held: unknown = null;
  await waitUntilOrExplain(
    async () => {
      held = await browser.executeObsidian(async ({ app }) => {
        const tasknotes = (app as unknown as {
          plugins: { getPlugin(id: string): { vaultTimeZoneService?: { refresh(): Promise<void>; collectionTimeZone?: string } } | null };
        }).plugins.getPlugin("tasknotes");
        await tasknotes?.vaultTimeZoneService?.refresh();
        return tasknotes?.vaultTimeZoneService?.collectionTimeZone ?? null;
      });
      return held === zone;
    },
    () => `TaskNotes holds vault zone ${JSON.stringify(held)}, not ${zone}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}
