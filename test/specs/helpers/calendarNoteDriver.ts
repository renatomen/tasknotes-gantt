import { browser, $ } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/** Protocol driver for a calendar note that is open in the calendar editor in real Obsidian. */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-calendar");
const NOTE = "Support team.md";
const EDITOR_VIEW = "tngantt-calendar-editor";
const DESCRIPTION_FIELD = ".og-cal-form textarea";
const CLOSE_TAB = ".mod-root .workspace-tab-header.is-active .workspace-tab-header-inner-close-button";
const LOAD_TIMEOUT_MS = 20000;
const SETTLE_TIMEOUT_MS = 10000;

/** Starts Obsidian on a vault that holds the calendar. Obsidian runs on a copy, so the vault made here is only its source. */
export async function launchVaultWithCalendar(description: string): Promise<void> {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), "og-calendar-note-"));
  try {
    fs.cpSync(FIXTURE_VAULT, vault, { recursive: true });
    const note = ["---", "tngantt: calendar", `description: ${JSON.stringify(description)}`, "---", ""].join("\n");
    fs.writeFileSync(path.join(vault, NOTE), note, "utf8");
    await browser.reloadObsidian({ vault, plugins: ["tasknotes-gantt"] });
  } finally {
    fs.rmSync(vault, { recursive: true, force: true });
  }
  await browser.waitUntil(isIndexedAsCalendar, {
    timeout: LOAD_TIMEOUT_MS,
    timeoutMsg: "Obsidian did not index the note as a calendar",
  });
}

/** A note opens in the calendar editor only once Obsidian has read its frontmatter. */
const isIndexedAsCalendar = (): Promise<boolean> =>
  browser.executeObsidian(
    ({ app }, notePath) => app.metadataCache.getCache(notePath)?.frontmatter?.tngantt === "calendar",
    NOTE,
  );

export async function openEditor(): Promise<void> {
  await browser.executeObsidian(async ({ app }, notePath) => {
    const file = app.vault.getFileByPath(notePath);
    if (!file) throw new Error(`the vault has no ${notePath}`);
    await app.workspace.getLeaf(true).openFile(file);
  }, NOTE);
  await $(DESCRIPTION_FIELD).waitForClickable({
    timeout: LOAD_TIMEOUT_MS,
    timeoutMsg: "the calendar did not open in its editor",
  });
}

export async function fillInDescription(description: string): Promise<void> {
  await $(DESCRIPTION_FIELD).setValue(description);
  await $(".og-cal-unsaved").waitForDisplayed({
    timeout: SETTLE_TIMEOUT_MS,
    timeoutMsg: "the editor did not take the new description as a change",
  });
}

export async function closeEditorTab(): Promise<void> {
  await $(CLOSE_TAB).click();
  await $(".modal").waitForDisplayed({
    timeout: SETTLE_TIMEOUT_MS,
    timeoutMsg: "the editor did not ask what to do with the change",
  });
}

export async function chooseToSave(): Promise<void> {
  await $(".modal").$("button=Save").click();
  await browser.waitUntil(async () => !(await isEditorOpen()), {
    timeout: SETTLE_TIMEOUT_MS,
    timeoutMsg: "the editor did not close after the user chose to save",
  });
}

const isEditorOpen = (): Promise<boolean> =>
  browser.executeObsidian(({ app }, view) => app.workspace.getLeavesOfType(view).length > 0, EDITOR_VIEW);

export async function readSavedDescription(): Promise<string | undefined> {
  return browser.executeObsidian(async ({ app, obsidian }, notePath) => {
    const file = app.vault.getFileByPath(notePath);
    if (!file) throw new Error(`the vault has no ${notePath}`);
    const { frontmatter } = obsidian.getFrontMatterInfo(await app.vault.read(file));
    return (obsidian.parseYaml(frontmatter) as { description?: string } | null)?.description;
  }, NOTE);
}
