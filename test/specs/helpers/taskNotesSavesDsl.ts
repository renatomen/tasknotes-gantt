import * as driver from "./taskNotesApiDriver";

/**
 * DSL for specs about how TaskNotes credits change events to saves. Specs
 * name tasks and saves in plain words; the DSL aliases each task name so runs
 * never collide, and mints one correlation id per save.
 */

const runAlias = `${Date.now().toString(36)}`;
const taskPaths = new Map<string, string>();
const saveIds = new Map<string, string>();

function alias(name: string): string {
  return `${name} ${runAlias}`;
}

function pathOf(name: string): string {
  const found = taskPaths.get(name);
  if (!found) throw new Error(`The spec never created the task "${name}"`);
  return found;
}

function saveIdFor(name: string): string {
  const id = `save-of-${alias(name)}`;
  saveIds.set(name, id);
  return id;
}

async function openVault(): Promise<void> {
  await driver.openScratchVault();
}

async function givenTasks(names: string[]): Promise<void> {
  for (const name of names) {
    taskPaths.set(name, await driver.createTask(alias(name)));
  }
}

async function givenTaskBlocking({ blocker, dependent }: { blocker: string; dependent: string }): Promise<void> {
  taskPaths.set(blocker, await driver.createTask(alias(blocker)));
  taskPaths.set(dependent, await driver.createTask(alias(dependent), alias(blocker)));
  await driver.waitUntilBlocking(pathOf(blocker), pathOf(dependent));
}

/** The other saves start first, so the completion overlaps every one of them. */
async function completeDuringOtherSaves({ task, otherSaves }: { task: string; otherSaves: string[] }): Promise<void> {
  await driver.startRecordingUpdates();
  const others = otherSaves.map((name) => ({
    path: pathOf(name),
    action: "edit" as const,
    correlationId: saveIdFor(name),
  }));
  const completion = { path: pathOf(task), action: "complete" as const, correlationId: saveIdFor(task) };
  await driver.runOverlappingSaves([...others, completion]);
}

/** Names the saves, other than the one that caused it, credited with a change to `task`. */
async function otherSavesCreditedWithChangeTo({ task, causedBy }: { task: string; causedBy: string }): Promise<string[]> {
  const namesById = new Map([...saveIds.entries()].map(([name, id]) => [id, name]));
  const credits = await driver.waitForSaveCredits(pathOf(task));
  return credits
    .map((id) => namesById.get(id) ?? `a save the spec never made (${id})`)
    .filter((name) => name !== causedBy);
}

export const taskNotesSaves = {
  openVault,
  givenTasks,
  givenTaskBlocking,
  completeDuringOtherSaves,
  otherSavesCreditedWithChangeTo,
};
