import { browser, $ } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/** Protocol driver for a calendar note that is open in the calendar editor in real Obsidian. */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-calendar");
const SCRATCH_VAULT = path.join(os.tmpdir(), "og-calendar-note-e2e");
const NOTE = "Support team.md";
const EDITOR_VIEW = "tngantt-calendar-editor";
const DESCRIPTION_FIELD = ".og-cal-form textarea";
const CLOSE_TAB = ".mod-root .workspace-tab-header.is-active .workspace-tab-header-inner-close-button";
const LOAD_TIMEOUT_MS = 20000;
const SETTLE_TIMEOUT_MS = 10000;

export function prepareScratchVault(description: string): void {
  fs.rmSync(SCRATCH_VAULT, { recursive: true, force: true });
  fs.cpSync(FIXTURE_VAULT, SCRATCH_VAULT, { recursive: true });
  const note = ["---", "tngantt: calendar", `description: ${description}`, "---", ""].join("\n");
  fs.writeFileSync(path.join(SCRATCH_VAULT, NOTE), note, "utf8");
}

export async function launchScratchVault(): Promise<void> {
  await browser.reloadObsidian({ vault: SCRATCH_VAULT, plugins: ["tasknotes-gantt"] });
}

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
  const note = await browser.executeObsidian(async ({ app }, notePath) => {
    const file = app.vault.getFileByPath(notePath);
    if (!file) throw new Error(`the vault has no ${notePath}`);
    return app.vault.read(file);
  }, NOTE);
  return /^description: (.*)$/m.exec(note)?.[1];
}
