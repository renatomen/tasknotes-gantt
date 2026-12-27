/**
 * The committed pin pairs a TaskNotes release with the model version it ships.
 * Both WDIO configs read it with fs. The setup check compares the pin with
 * that release's own package.json on GitHub.
 */

import fs from 'node:fs';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

export interface TaskNotesPin {
  tasknotesVersion: string;
  modelVersion: string;
}

interface TaskNotesPackage {
  dependencies?: Record<string, string>;
}

export function readTaskNotesPin(configDir: string): TaskNotesPin {
  const pinPath = path.join(configDir, 'tasknotes-pin.json');
  const raw: unknown = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('tasknotesVersion' in raw) ||
    typeof raw.tasknotesVersion !== 'string' ||
    raw.tasknotesVersion.length === 0 ||
    !('modelVersion' in raw) ||
    typeof raw.modelVersion !== 'string' ||
    raw.modelVersion.length === 0 ||
    raw.modelVersion.startsWith('^')
  ) {
    throw new Error(`${pinPath} must name a TaskNotes release and an exact model version`);
  }
  return { tasknotesVersion: raw.tasknotesVersion, modelVersion: raw.modelVersion };
}

const DOWNLOAD_ATTEMPTS = 3;

async function downloadPackageOf(tasknotesVersion: string): Promise<TaskNotesPackage> {
  const response = await globalThis.fetch(`https://raw.githubusercontent.com/callumalpass/tasknotes/${tasknotesVersion}/package.json`);
  if (!response.ok) throw new Error(`TaskNotes ${tasknotesVersion} package.json returned ${response.status}`);
  return (await response.json()) as TaskNotesPackage;
}

/** GitHub fails now and then for a moment, so a failed download gets another try. */
async function patiently<T>(download: () => Promise<T>, pauseMs: number, attemptsLeft = DOWNLOAD_ATTEMPTS): Promise<T> {
  try {
    return await download();
  } catch (error) {
    if (attemptsLeft === 1) throw error;
    await setTimeout(pauseMs);
    return patiently(download, pauseMs, attemptsLeft - 1);
  }
}

export async function assertPinnedModelMatchesTaskNotesRelease(configDir: string, { pauseMs = 5_000 } = {}): Promise<void> {
  const pin = readTaskNotesPin(configDir);
  const packaged = await patiently(() => downloadPackageOf(pin.tasknotesVersion), pauseMs);
  const declared = packaged.dependencies?.['@tasknotes/model'];
  if (declared !== pin.modelVersion) {
    throw new Error(
      `pin model ${pin.modelVersion} does not match TaskNotes ${pin.tasknotesVersion} dependency ${declared}`,
    );
  }
}
