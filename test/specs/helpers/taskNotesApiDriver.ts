import { browser } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { waitUntilOrExplain } from "./waitReady";

/**
 * Protocol driver for saves made through TaskNotes' runtime API in real
 * Obsidian. It is the only layer that knows how a save is made and how its
 * change events are observed.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-readonly");
const SCRATCH_VAULT = path.join(os.tmpdir(), "og-tasknotes-save-attribution-e2e");
const RECORDER_KEY = "__tngSaveAttributionRecorder";
const LOAD_TIMEOUT_MS = 60000;
const SETTLE_TIMEOUT_MS = 15000;

const COMPLETED_STATUS = "done";
const RAISED_PRIORITY = "high";

export type SaveAction = "complete" | "edit";

export interface TaskNotesSave {
  path: string;
  action: SaveAction;
  correlationId: string;
}

const PATCH_FOR: Record<SaveAction, Record<string, string>> = {
  complete: { status: COMPLETED_STATUS },
  edit: { priority: RAISED_PRIORITY },
};

export async function openScratchVault(): Promise<void> {
  fs.rmSync(SCRATCH_VAULT, { recursive: true, force: true });
  fs.cpSync(FIXTURE_VAULT, SCRATCH_VAULT, { recursive: true });
  await browser.reloadObsidian({ vault: SCRATCH_VAULT, plugins: ["tasknotes-gantt", "tasknotes"] });
  await browser.waitUntil(
    async () =>
      browser.executeObsidian(({ app }) => {
        const plugin = (app as unknown as {
          plugins?: { getPlugin?: (id: string) => { api?: { tasks?: object } } | null };
        }).plugins?.getPlugin?.("tasknotes");
        return typeof plugin?.api?.tasks === "object";
      }),
    { timeout: LOAD_TIMEOUT_MS, timeoutMsg: "TaskNotes did not load its runtime API" },
  );
}

export async function createTask(title: string, blockedByTitle?: string): Promise<string> {
  const created = await browser.executeObsidian(
    async ({ app }, taskTitle: string, blocker: string | null) => {
      const api = (app as unknown as {
        plugins: { getPlugin: (id: string) => { api: TaskNotesApi } };
      }).plugins.getPlugin("tasknotes").api;
      const data: Record<string, unknown> = { title: taskTitle, status: "open" };
      if (blocker) {
        data.blockedBy = [{ uid: `[[${blocker}]]`, reltype: "FINISHTOSTART" }];
      }
      const task = await api.tasks.create(data);
      return task.path;
    },
    title,
    blockedByTitle ?? null,
  );
  if (typeof created !== "string" || created.length === 0) {
    throw new Error(`TaskNotes did not create the task "${title}"`);
  }
  await waitUntilLinkResolves(title, created);
  return created;
}

/** A task created before Obsidian resolves links to it is not indexed as anyone's blocker. */
async function waitUntilLinkResolves(title: string, taskPath: string): Promise<void> {
  let resolved: string | null = null;
  await waitUntilOrExplain(
    async () => {
      resolved = await browser.executeObsidian(
        ({ app }, linkText: string) => app.metadataCache.getFirstLinkpathDest(linkText, "")?.path ?? null,
        title,
      );
      return resolved === taskPath;
    },
    () => `Obsidian resolves [[${title}]] to ${resolved ?? "nothing"}, not ${taskPath}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

export async function waitUntilBlocking(blockerPath: string, dependentPath: string): Promise<void> {
  let blocked: string[] = [];
  await waitUntilOrExplain(
    async () => {
      // TaskNotes announces dependents' changes from its dependents index, which
      // can lag `relationships.blocking` on a fresh vault, so wait on the index.
      blocked = await browser.executeObsidian(({ app }, blocker: string) => {
        const plugin = (app as unknown as {
          plugins: {
            getPlugin: (id: string) => { cacheManager?: { getDependentTaskPaths?: (path: string) => string[] } };
          };
        }).plugins.getPlugin("tasknotes");
        return plugin.cacheManager?.getDependentTaskPaths?.(blocker) ?? [];
      }, blockerPath);
      return blocked.includes(dependentPath);
    },
    () => `TaskNotes does not yet know ${blockerPath} blocks ${dependentPath}; it blocks [${blocked.join(", ")}]`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

export async function startRecordingUpdates(): Promise<void> {
  await browser.executeObsidian(({ app }, key: string) => {
    const api = (app as unknown as {
      plugins: { getPlugin: (id: string) => { api: TaskNotesApi } };
    }).plugins.getPlugin("tasknotes").api;
    const store = window as unknown as Record<string, unknown>;
    const previous = store[key] as { ref: unknown } | undefined;
    if (previous) api.events.off(previous.ref);
    const updates: Array<{ taskPath: string | null; correlationId: string | null }> = [];
    const ref = api.events.on("task.updated", (payload: { taskPath?: string; correlationId?: string }) => {
      updates.push({ taskPath: payload.taskPath ?? null, correlationId: payload.correlationId ?? null });
    });
    store[key] = { ref, updates };
  }, RECORDER_KEY);
}

/** Starts every save in order without waiting for any, then waits for all. */
export async function runOverlappingSaves(saves: TaskNotesSave[]): Promise<void> {
  const pending = saves.map(({ path: taskPath, action, correlationId }) => ({
    path: taskPath,
    patch: PATCH_FOR[action],
    correlationId,
  }));
  const failures = await browser.executeObsidian(async ({ app }, queued: PendingSave[]) => {
    const api = (app as unknown as {
      plugins: { getPlugin: (id: string) => { api: TaskNotesApi } };
    }).plugins.getPlugin("tasknotes").api;
    const results = await Promise.allSettled(
      queued.map((save) =>
        api.tasks.update(save.path, save.patch, { source: "tng-e2e", correlationId: save.correlationId }),
      ),
    );
    return results.flatMap((result, index) =>
      result.status === "rejected" ? [`${queued[index].path}: ${String(result.reason)}`] : [],
    );
  }, pending);
  if (failures.length > 0) {
    throw new Error(`TaskNotes refused overlapping saves: ${failures.join("; ")}`);
  }
}

/**
 * Waits until TaskNotes announces a change to `taskPath`, then returns every
 * save credited with a change to it. Changes credited to no save are left
 * out: the Gantt treats them as outside edits and always shows them.
 */
export async function waitForSaveCredits(taskPath: string): Promise<string[]> {
  let updates: RecordedUpdate[] = [];
  let credits: Array<string | null> = [];
  await waitUntilOrExplain(
    async () => {
      updates = await readRecordedUpdates();
      credits = updates.filter((update) => update.taskPath === taskPath).map((update) => update.correlationId);
      return credits.length > 0;
    },
    () =>
      `TaskNotes announced no change to ${taskPath}; changes seen: ` +
      updates.map((update) => `${update.taskPath} <- ${update.correlationId}`).join("; "),
    { timeout: SETTLE_TIMEOUT_MS },
  );
  return [...new Set(credits.filter((credit): credit is string => credit !== null))];
}

interface PendingSave {
  path: string;
  patch: Record<string, string>;
  correlationId: string;
}

interface RecordedUpdate {
  taskPath: string | null;
  correlationId: string | null;
}

async function readRecordedUpdates(): Promise<RecordedUpdate[]> {
  return browser.executeObsidian((_obsidian, key: string) => {
    const store = window as unknown as Record<string, { updates: RecordedUpdate[] } | undefined>;
    return store[key]?.updates ?? [];
  }, RECORDER_KEY);
}

interface TaskNotesApi {
  tasks: {
    create(data: Record<string, unknown>): Promise<{ path: string }>;
    update(path: string, patch: Record<string, unknown>, context: Record<string, string>): Promise<unknown>;
  };
  relationships: { blocking(path: string): Promise<Array<{ path: string }>> };
  events: {
    on(event: string, handler: (payload: { taskPath?: string; correlationId?: string }) => void): unknown;
    off(ref: unknown): void;
  };
}
