import * as driver from "./taskNotesApiDriver";

/**
 * DSL for specs about how TaskNotes credits change events to saves. Specs
 * name tasks and saves in plain words; the DSL aliases each task name so runs
 * never collide, and gives each save its own correlation id.
 */

const runAlias = Date.now().toString(36);
const taskPaths = new Map<string, string>();
const blockers = new Map<string, string>();

function alias(name: string): string {
  return `${name} ${runAlias}`;
}

function pathOf(name: string): string {
  const found = taskPaths.get(name);
  if (!found) throw new Error(`The spec never created the task "${name}"`);
  return found;
}

function saveIdFor(name: string): string {
  return `save-of-${alias(name)}`;
}

function writeTaskNamed(name: string, blockedBy?: string): void {
  const blockerTitle = blockedBy === undefined ? undefined : alias(blockedBy);
  taskPaths.set(name, driver.writeTaskNote(alias(name), blockerTitle));
}

function newVault(): void {
  taskPaths.clear();
  blockers.clear();
  driver.prepareScratchVault();
}

/** Starts TaskNotes on the vault, once it knows every blocker the spec gave it. */
async function startTaskNotes(): Promise<void> {
  await driver.launchScratchVault();
  for (const [dependent, blocker] of blockers) {
    await driver.waitUntilBlocking(pathOf(blocker), pathOf(dependent));
  }
}

async function stopWatchingSaves(): Promise<void> {
  await driver.stopRecordingUpdates();
}

function givenTasks(names: string[]): void {
  for (const name of names) {
    writeTaskNamed(name);
  }
}

function givenTaskBlocking({ blocker, dependent }: { blocker: string; dependent: string }): void {
  writeTaskNamed(blocker);
  writeTaskNamed(dependent, blocker);
  blockers.set(dependent, blocker);
}

/** The other saves start first, so the completion overlaps every one of them. */
async function completeDuringOtherSaves({ task, otherSaves }: { task: string; otherSaves: string[] }): Promise<void> {
  await driver.startRecordingUpdates();
  const others: driver.TaskNotesSave[] = otherSaves.map((name) => ({
    path: pathOf(name),
    action: "edit",
    correlationId: saveIdFor(name),
  }));
  const completion: driver.TaskNotesSave = { path: pathOf(task), action: "complete", correlationId: saveIdFor(task) };
  await driver.runOverlappingSaves([...others, completion]);
}

/** Names the saves, other than the one that caused it, credited with a change to `task`. */
async function otherSavesCreditedWithChangeTo({ task, causedBy }: { task: string; causedBy: string }): Promise<string[]> {
  const namesById = new Map([...taskPaths.keys()].map((name) => [saveIdFor(name), name]));
  const credits = await driver.waitForSaveCredits(pathOf(task));
  return credits
    .map((id) => namesById.get(id) ?? `a save the spec never made (${id})`)
    .filter((name) => name !== causedBy);
}

export const taskNotesSaves = {
  newVault,
  startTaskNotes,
  stopWatchingSaves,
  givenTasks,
  givenTaskBlocking,
  completeDuringOtherSaves,
  otherSavesCreditedWithChangeTo,
};
