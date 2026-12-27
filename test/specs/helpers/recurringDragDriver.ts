import { browser, $ } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { performGanttGesture } from "../../helpers/ganttGesture";
import { waitUntilOrExplain } from "./waitReady";

/**
 * Protocol driver for moving a recurring task on the Gantt in real Obsidian.
 * The chart shows the task's own scheduled-to-due bar: recurring pieces are
 * hidden, because a bar drawn as an occurrence envelope refuses a drag. What
 * TaskNotes recorded is read back through its API. Code inside
 * `executeObsidian` runs in the page, so it cannot call this module's
 * functions.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-recurring-drag");
const SCRATCH_VAULT = path.join(os.tmpdir(), "og-recurring-drag-e2e");
const GANTT_BASE = "RecurringDrag.base";
const RECURRING_TASK = "Recurring.md";
const BAR_SELECTOR = `.og-bases-gantt .wx-bars > .wx-bar[data-id$="${RECURRING_TASK}"]`;
const LOAD_TIMEOUT_MS = 90000;
const SETTLE_TIMEOUT_MS = 20000;
const MS_PER_DAY = 86_400_000;

export type UtcInstant = `${string}Z`;
/** What TaskNotes holds for the task; null stands for an absent value. */
export type RecordedTask = { scheduled: string | null; due: string | null; recurrenceOriginalDate: string | null };

function compactDay(day: string): string {
  return day.replaceAll("-", "");
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}

export function dayShiftedBy(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** What TaskNotes holds for the task `taskRecurringDailyAt` writes, before any move. */
export function recordAsWrittenAt(scheduledAt: UtcInstant): RecordedTask {
  return { scheduled: scheduledAt, due: dayShiftedBy(scheduledAt.slice(0, 10), 1), recurrenceOriginalDate: null };
}

/**
 * A task note recurring every day from `from` through `to`, scheduled at the
 * instant `scheduledAt` and due the day after the one that instant is written
 * on, so its bar spans its scheduled day whichever zone places it: no zone
 * puts an instant written in UTC more than one day later.
 */
export function taskRecurringDailyAt(from: string, to: string, scheduledAt: UtcInstant): string {
  const count = daysBetween(from, to) + 1;
  if (count < 1) throw new Error(`a task cannot recur from ${from} to the earlier ${to}`);
  return [
    "---",
    "tags: [task]",
    `scheduled: ${scheduledAt}`,
    `due: ${recordAsWrittenAt(scheduledAt).due}`,
    `recurrence: DTSTART:${compactDay(from)};FREQ=DAILY;COUNT=${count}`,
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

/** Opens the Gantt afresh and waits until the recurring task's bar is drawn. */
export async function openGantt(): Promise<void> {
  await browser.executeObsidian(async ({ app }, basePath) => {
    app.workspace.detachLeavesOfType("bases");
    const file = app.vault.getAbstractFileByPath(basePath);
    if (file) await app.workspace.getLeaf(true).openFile(file as never);
  }, GANTT_BASE);
  await waitUntilOrExplain(
    async () => {
      await frontGantt();
      return $(BAR_SELECTOR).isExisting();
    },
    () => `the Gantt on ${GANTT_BASE} drew no bar for ${RECURRING_TASK}`,
    { timeout: LOAD_TIMEOUT_MS },
  );
}

/**
 * TaskNotes can open a starter note in a fresh vault at any moment, which
 * takes the active leaf and unmounts the Gantt; every readiness poll puts the
 * Gantt back in front.
 */
async function frontGantt(): Promise<void> {
  await browser.executeObsidian(({ app }) => {
    const leaf = app.workspace.getLeavesOfType("bases")[0];
    if (leaf) app.workspace.setActiveLeaf(leaf, { focus: true });
  });
}

async function bringGanttToFront(): Promise<void> {
  await waitUntilOrExplain(
    async () => {
      await frontGantt();
      return $(BAR_SELECTOR).isDisplayed();
    },
    () => `the Gantt on ${GANTT_BASE} does not show the bar of ${RECURRING_TASK}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

async function readRecordedTask(): Promise<RecordedTask> {
  return await browser.executeObsidian(async ({ app }, taskPath) => {
    const tasks = (app as unknown as {
      plugins: { getPlugin(id: string): { api?: { tasks?: { get?(path: string): unknown } } } | null };
    }).plugins.getPlugin("tasknotes")?.api?.tasks;
    const task = (await tasks?.get?.(taskPath)) as
      | { scheduled?: unknown; due?: unknown; recurrence_original_date?: unknown }
      | null
      | undefined;
    const text = (value: unknown): string | null => {
      if (value === undefined || value === null || value === "") return null;
      return typeof value === "string" ? value : `an unexpected ${JSON.stringify(value)}`;
    };
    return {
      scheduled: text(task?.scheduled),
      due: text(task?.due),
      recurrenceOriginalDate: text(task?.recurrence_original_date),
    };
  }, RECURRING_TASK);
}

/**
 * Drags the task's bar by whole days, starting once TaskNotes holds the task
 * exactly as `from`: a chart that rewrote its dates or recorded a move before
 * the drag fails here. Passes only once TaskNotes holds a new scheduled value,
 * and only if that value is the day `landsOn` (the Gantt writes a date-only
 * value) and the due day shifted by as many days: a bar drawn on any other
 * day, or a gesture that moved it another distance or moved one edge, fails
 * here. Returns the read that confirmed the landing.
 */
export async function moveTaskByDays(
  days: number,
  move: { from: RecordedTask; landsOn: string },
): Promise<RecordedTask> {
  const { from, landsOn } = move;
  let before: RecordedTask = { scheduled: null, due: null, recurrenceOriginalDate: null };
  await waitUntilOrExplain(
    async () => {
      before = await readRecordedTask();
      return (
        before.scheduled === from.scheduled &&
        before.due === from.due &&
        before.recurrenceOriginalDate === from.recurrenceOriginalDate
      );
    },
    () => `before the move TaskNotes held ${RECURRING_TASK} as ${JSON.stringify(before)}, not as ${JSON.stringify(from)}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
  await bringGanttToFront();
  await $(BAR_SELECTOR).scrollIntoView({ block: "center", inline: "center" });
  await browser.execute(performGanttGesture, { notePath: RECURRING_TASK, edge: "move" as const, days });
  let after = before;
  await waitUntilOrExplain(
    async () => {
      after = await readRecordedTask();
      return after.scheduled !== null && after.scheduled !== before.scheduled;
    },
    () => `moving ${RECURRING_TASK} by ${days} days left TaskNotes' scheduled at ${JSON.stringify(after.scheduled)}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
  if (after.scheduled !== landsOn) {
    throw new Error(`moving ${RECURRING_TASK} ${days} day(s) put it on ${after.scheduled}, not on ${landsOn}`);
  }
  const landsDue = from.due && dayShiftedBy(from.due, days);
  if (after.due !== landsDue) {
    throw new Error(`moving ${RECURRING_TASK} ${days} day(s) left it due on ${after.due}, not on ${landsDue}`);
  }
  return after;
}
