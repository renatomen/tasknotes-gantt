import { browser, $ } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { waitUntilOrExplain } from "./waitReady";

/**
 * Protocol driver for opening TaskNotes' task menu from the Gantt in real
 * Obsidian. A recorder wraps TaskNotes' task menu: it keeps the day each
 * request hands the menu, then opens the real menu. TaskNotes 5.2 reads a
 * menu's `targetDate` as a calendar day through its UTC fields
 * (`formatDateForStorage`), so that is the day this driver reports. Code
 * inside `executeObsidian` runs in the page, so it cannot call this module's
 * functions.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-task-menu");
const SCRATCH_VAULT = path.join(os.tmpdir(), "og-task-menu-e2e");
const GANTT_BASE = "TaskMenu.base";
const RECURRING_TASK = "Recurring.md";
const TASK_THAT_DOES_NOT_RECUR = "Span.md";
const OCCURRENCE_NOTE_MENU_ITEM = ".menu .menu-item:has(svg.lucide-file-plus)";
const LOAD_TIMEOUT_MS = 90000;
const SETTLE_TIMEOUT_MS = 15000;
const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;

function occurrenceSelector(day: string): string {
  return `.og-bases-gantt .wx-bar[data-id$="${RECURRING_TASK}"] .og-instance[data-og-instance="${day}"]`;
}

function compactDay(day: string): string {
  return day.replaceAll("-", "");
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}

/**
 * A one-day task note recurring every day from `from` through `to`. A moved
 * occurrence is TaskNotes' pending one: `scheduled` holds the day it is drawn
 * on and `recurrence_original_date` the day it recurs on.
 */
export function taskRecurringDaily(from: string, to: string, moved?: { on: string; to: string }): string {
  const count = daysBetween(from, to) + 1;
  if (count < 1) throw new Error(`a task cannot recur from ${from} to the earlier ${to}`);
  const pendingDay = moved?.to ?? from;
  return [
    "---",
    "tags: [task]",
    `scheduled: ${pendingDay}`,
    `due: ${pendingDay}`,
    `recurrence: DTSTART:${compactDay(from)};FREQ=DAILY;COUNT=${count}`,
    ...(moved ? [`recurrence_original_date: ${moved.on}`] : []),
    "---",
    "",
  ].join("\n");
}

export function prepareScratchVault(recurringTask: string): void {
  fs.rmSync(SCRATCH_VAULT, { recursive: true, force: true });
  fs.cpSync(FIXTURE_VAULT, SCRATCH_VAULT, { recursive: true });
  fs.writeFileSync(path.join(SCRATCH_VAULT, RECURRING_TASK), recurringTask, "utf8");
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
  await waitUntilOrExplain(
    async () =>
      browser.executeObsidian(async ({ app }) => {
        const tasknotes = (app as unknown as {
          plugins: { getPlugin(id: string): { api?: { lifecycle?: { ready?: () => Promise<void> } } } | null };
        }).plugins.getPlugin("tasknotes");
        if (!tasknotes?.api) return false;
        await tasknotes.api.lifecycle?.ready?.();
        return true;
      }),
    () => "TaskNotes' API did not become ready",
    { timeout: LOAD_TIMEOUT_MS },
  );
}

/** Opens the Gantt afresh and waits until the occurrence on `day` is drawn. */
export async function openGantt(day: string): Promise<void> {
  await browser.executeObsidian(async ({ app }, basePath) => {
    app.workspace.detachLeavesOfType("bases");
    const file = app.vault.getAbstractFileByPath(basePath);
    if (file) await app.workspace.getLeaf(true).openFile(file as never);
  }, GANTT_BASE);
  await waitUntilOrExplain(
    async () => $(occurrenceSelector(day)).isExisting(),
    () => `the Gantt on ${GANTT_BASE} drew no occurrence of ${RECURRING_TASK} on ${day}`,
    { timeout: LOAD_TIMEOUT_MS },
  );
}

/** Wraps TaskNotes' task menu in a recorder of the day each request hands it; the real menu still opens. */
export async function recordTaskMenuRequests(): Promise<void> {
  const replaced = await browser.executeObsidian(({ app }) => {
    const taskMenu = (app as unknown as {
      plugins: { getPlugin(id: string): { api?: { ui?: { taskMenu?: { show?: unknown } } } } | null };
    }).plugins.getPlugin("tasknotes")?.api?.ui?.taskMenu;
    if (!taskMenu) return false;
    if (typeof taskMenu.show !== "function") return false;
    const show = taskMenu.show as (options: { targetDate?: unknown }) => Promise<void>;
    const requests: Array<{ carriedTargetDate: boolean; targetDate: string | null }> = [];
    (window as unknown as { ogTaskMenuRequests: typeof requests }).ogTaskMenuRequests = requests;
    const recorder = async (options: { targetDate?: unknown }): Promise<void> => {
      requests.push({
        carriedTargetDate: Object.prototype.hasOwnProperty.call(options, "targetDate"),
        targetDate: options.targetDate instanceof Date ? options.targetDate.toISOString() : null,
      });
      await show(options);
    };
    taskMenu.show = recorder;
    return taskMenu.show === recorder;
  });
  if (!replaced) throw new Error("TaskNotes offers no task menu to record");
}

type TaskMenuRequest = { carriedTargetDate: boolean; targetDate: string | null };

function recordedTaskMenuRequests(): Promise<TaskMenuRequest[]> {
  return browser.execute(
    () => (window as unknown as { ogTaskMenuRequests?: TaskMenuRequest[] }).ogTaskMenuRequests ?? [],
  );
}

async function openTaskMenuOn(selector: string, what: string): Promise<void> {
  const asked = (await recordedTaskMenuRequests()).length;
  const target = $(selector);
  await target.scrollIntoView({ block: "center", inline: "center" });
  await target.click({ button: "right" });
  await waitUntilOrExplain(
    async () => (await recordedTaskMenuRequests()).length > asked,
    () => `opening the menu on ${what} never asked TaskNotes to show its task menu`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

/** Opens the task menu on the occurrence drawn on `day`, and passes only once TaskNotes was asked to show it. */
export async function openTaskMenuOnOccurrence(day: string): Promise<void> {
  await openTaskMenuOn(occurrenceSelector(day), `the ${day} occurrence`);
}

/** Opens the task menu on the bar of the task that does not recur, and passes only once TaskNotes was asked to show it. */
export async function openTaskMenuOnTaskThatDoesNotRecur(): Promise<void> {
  await openTaskMenuOn(`.og-bases-gantt .wx-bar[data-id$="${TASK_THAT_DOES_NOT_RECUR}"]`, TASK_THAT_DOES_NOT_RECUR);
}

/** Chooses the open task menu's occurrence-note item. */
export async function chooseOccurrenceNoteInTaskMenu(): Promise<void> {
  const item = $(OCCURRENCE_NOTE_MENU_ITEM);
  await waitUntilOrExplain(
    async () => item.isDisplayed(),
    () => "TaskNotes' task menu showed no occurrence-note item",
    { timeout: SETTLE_TIMEOUT_MS },
  );
  await item.click();
}

/** The occurrence day of the note TaskNotes opened, once it has opened one. */
export async function readOccurrenceOfOpenNote(): Promise<string> {
  let occurrence: string | null = null;
  await waitUntilOrExplain(
    async () => {
      occurrence = await browser.executeObsidian(async ({ app }, parentNote) => {
        const file = app.workspace.getActiveFile();
        if (!file || file.path === parentNote) return null;
        const tasks = (app as unknown as {
          plugins: { getPlugin(id: string): { api?: { tasks?: { get?(path: string): unknown } } } | null };
        }).plugins.getPlugin("tasknotes")?.api?.tasks;
        const task = (await tasks?.get?.(file.path)) as { occurrence_date?: unknown } | null | undefined;
        return typeof task?.occurrence_date === "string" ? task.occurrence_date.slice(0, 10) : null;
      }, RECURRING_TASK);
      return occurrence !== null;
    },
    () => "TaskNotes opened no occurrence note",
    { timeout: SETTLE_TIMEOUT_MS },
  );
  return occurrence!;
}

/** The UTC day of the last menu request's `targetDate`, or null when it carried none. */
export async function readTaskMenuDay(): Promise<string | null> {
  const requests = await recordedTaskMenuRequests();
  const last = requests[requests.length - 1];
  if (!last) throw new Error("TaskNotes was never asked to show its task menu");
  if (!last.carriedTargetDate) return null;
  if (last.targetDate === null) throw new Error("TaskNotes' task menu was handed a targetDate that is not a Date");
  return last.targetDate.slice(0, 10);
}

/** Whether `zone` is behind this device's zone at noon UTC on `day`. */
export function isWestOfDevice(zone: string, day: string): boolean {
  const instant = new Date(`${day}T12:00:00Z`);
  const wallClockIn = (timeZone?: string): number => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(instant);
    const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
  };
  return wallClockIn(zone) < wallClockIn(undefined);
}

/** Whether `day` has already started in `zone` in the last minute before it starts in UTC. */
export function startsBeforeUtc(zone: string, day: string): boolean {
  const utcMidnight = new Date(`${day}T00:00:00Z`);
  const lastMinuteBefore = new Date(utcMidnight.getTime() - MS_PER_MINUTE);
  const dayIn = (timeZone: string, instant: Date): string =>
    new Intl.DateTimeFormat("en-CA", { timeZone }).format(instant);
  return dayIn(zone, lastMinuteBefore) === dayIn("UTC", utcMidnight);
}
