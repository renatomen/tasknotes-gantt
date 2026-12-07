import { browser } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { waitUntilOrExplain } from "./waitReady";

/**
 * Protocol driver for saves made through TaskNotes' runtime API in real
 * Obsidian. It is the only layer that knows how a save is made and how its
 * change events are observed. Code inside `executeObsidian` runs in the page,
 * so it cannot call this module's functions; it shares only erased types.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_VAULT = path.resolve(__dirname, "../../vaults/gantt-readonly");
const SCRATCH_VAULT = path.join(os.tmpdir(), "og-tasknotes-save-attribution-e2e");
const RECORDER_KEY = "__tngSaveAttributionRecorder";
const LOAD_TIMEOUT_MS = 60000;
const SETTLE_TIMEOUT_MS = 15000;

const OPEN_STATUS = "open";
const COMPLETED_STATUS = "done";
const RAISED_PRIORITY = "high";
const FINISH_TO_START = "FINISHTOSTART";

type SaveAction = "complete" | "edit";

export interface TaskNotesSave {
  path: string;
  action: SaveAction;
  correlationId: string;
}

const PATCH_FOR: Record<SaveAction, Record<string, string>> = {
  complete: { status: COMPLETED_STATUS },
  edit: { priority: RAISED_PRIORITY },
};

interface PendingSave {
  path: string;
  patch: Record<string, string>;
  correlationId: string;
}

interface TaskUpdatedPayload {
  taskPath?: string;
  correlationId?: string;
  context?: { correlationId?: string } | null;
}

interface RecordedUpdate {
  taskPath: string | null;
  correlationId: string | null;
}

interface TaskNotesApi {
  lifecycle?: { ready?: () => Promise<unknown> };
  tasks: {
    update(path: string, patch: Record<string, unknown>, context: Record<string, string>): Promise<unknown>;
  };
  events: {
    on(event: string, handler: (payload: TaskUpdatedPayload) => void): unknown;
    off(ref: unknown): void;
  };
}

interface TaskNotesHost {
  plugins: {
    getPlugin(id: string): {
      api: TaskNotesApi;
      cacheManager?: { getDependentTaskPaths?: (path: string) => string[] };
    } | null;
  };
}

export function prepareScratchVault(): void {
  fs.rmSync(SCRATCH_VAULT, { recursive: true, force: true });
  fs.cpSync(FIXTURE_VAULT, SCRATCH_VAULT, { recursive: true });
}

/**
 * Writes a task note before TaskNotes starts, so its startup scan indexes the
 * dependency. A dependency created while TaskNotes runs was missed by its
 * dependents index in most fresh-vault runs.
 */
export function writeTaskNote(title: string, blockedByTitle?: string): string {
  const frontmatter = ["---", "tags: [task]", `status: ${OPEN_STATUS}`];
  if (blockedByTitle) {
    frontmatter.push("blockedBy:", `  - uid: "[[${blockedByTitle}]]"`, `    reltype: ${FINISH_TO_START}`);
  }
  frontmatter.push("---", "");
  const notePath = `${title}.md`;
  fs.writeFileSync(path.join(SCRATCH_VAULT, notePath), frontmatter.join("\n"), "utf8");
  return notePath;
}

export async function launchScratchVault(): Promise<void> {
  await browser.reloadObsidian({ vault: SCRATCH_VAULT, plugins: ["tasknotes-gantt", "tasknotes"] });
  await browser.waitUntil(
    async () =>
      browser.executeObsidian(async ({ app }) => {
        const api = (app as unknown as TaskNotesHost).plugins.getPlugin("tasknotes")?.api;
        if (!api?.tasks) return false;
        await api.lifecycle?.ready?.();
        return true;
      }),
    { timeout: LOAD_TIMEOUT_MS, timeoutMsg: "TaskNotes did not become ready" },
  );
}

export async function waitUntilBlocking(blockerPath: string, dependentPath: string): Promise<void> {
  let blocked: string[] = [];
  await waitUntilOrExplain(
    async () => {
      // TaskNotes announces dependents' changes from its dependents index, which
      // can lag its public relationships API on a fresh vault, so wait on the index.
      blocked = await browser.executeObsidian(
        ({ app }, blocker: string) =>
          (app as unknown as TaskNotesHost).plugins
            .getPlugin("tasknotes")
            ?.cacheManager?.getDependentTaskPaths?.(blocker) ?? [],
        blockerPath,
      );
      return blocked.includes(dependentPath);
    },
    () => `TaskNotes does not yet know ${blockerPath} blocks ${dependentPath}; it blocks [${blocked.join(", ")}]`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

/** Credits follow the Gantt's own rule: the top-level correlationId, else the context's. */
export async function startRecordingUpdates(): Promise<void> {
  await browser.executeObsidian(({ app }, key: string) => {
    const api = (app as unknown as TaskNotesHost).plugins.getPlugin("tasknotes")!.api;
    const store = window as unknown as Record<string, { ref: unknown; updates: RecordedUpdate[] } | undefined>;
    const previous = store[key];
    if (previous) api.events.off(previous.ref);
    const updates: RecordedUpdate[] = [];
    const ref = api.events.on("task.updated", (payload) => {
      updates.push({
        taskPath: payload.taskPath ?? null,
        correlationId: payload.correlationId ?? payload.context?.correlationId ?? null,
      });
    });
    store[key] = { ref, updates };
  }, RECORDER_KEY);
}

export async function stopRecordingUpdates(): Promise<void> {
  await browser.executeObsidian(({ app }, key: string) => {
    const store = window as unknown as Record<string, { ref: unknown } | undefined>;
    const recorder = store[key];
    if (!recorder) return;
    (app as unknown as TaskNotesHost).plugins.getPlugin("tasknotes")?.api.events.off(recorder.ref);
    delete store[key];
  }, RECORDER_KEY);
}

/** Starts every save in order without waiting for any, then waits for all. */
export async function runOverlappingSaves(saves: TaskNotesSave[]): Promise<void> {
  const pending: PendingSave[] = saves.map(({ path: taskPath, action, correlationId }) => ({
    path: taskPath,
    patch: PATCH_FOR[action],
    correlationId,
  }));
  const failures = await browser.executeObsidian(async ({ app }, queued: PendingSave[]) => {
    const api = (app as unknown as TaskNotesHost).plugins.getPlugin("tasknotes")!.api;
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

async function readRecordedUpdates(): Promise<RecordedUpdate[]> {
  return browser.executeObsidian((_obsidian, key: string) => {
    const store = window as unknown as Record<string, { updates: RecordedUpdate[] } | undefined>;
    return store[key]?.updates ?? [];
  }, RECORDER_KEY);
}
