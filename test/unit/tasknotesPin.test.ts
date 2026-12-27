import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { assertPinnedModelMatchesTaskNotesRelease, readTaskNotesPin, type TaskNotesPin } from '../wdio/tasknotesPin';

/**
 * The plugin, the e2e pin and the pinned TaskNotes release all use the same version of
 * the model. The Obsidian tests ask GitHub about the release before they start. GitHub
 * fails now and then for a moment, and that must not cost a whole test run.
 */

// ---- DSL ----

const PINNED_RELEASE = '98.7.6';
const PINNED_MODEL = '54.3.2';

type Answer = 'unavailable' | 'no connection' | { model: string };

type Verdict = 'passed' | 'failed because GitHub is unavailable' | 'failed because the release ships another model';

const releaseWith = (model: string): Answer => ({ model });
const gitHubAnswers = (...answers: Answer[]) => gitHub.willAnswer(answers);
const checkOfTheRelease = () => setup.checkRelease({ tasknotesVersion: PINNED_RELEASE, modelVersion: PINNED_MODEL });

// ---- Specifications ----

describe('TaskNotes model pin', () => {
  it('should name the version the plugin depends on', () => {
    expect(project.pinnedModel()).toBe(project.modelThePluginDependsOn());
  });

  it('should name the version that is installed', () => {
    expect(project.pinnedModel()).toBe(project.installedModel());
  });
});

describe('Check of the pinned TaskNotes release', () => {
  beforeEach(() => setup.start());
  afterEach(() => setup.remove());

  it.each<[string, Answer]>([
    ['is unavailable', 'unavailable'],
    ['drops the connection', 'no connection'],
  ])('should pass when GitHub %s for a moment', async (_trouble, trouble) => {
    gitHubAnswers(trouble, trouble, releaseWith(PINNED_MODEL));

    expect(await checkOfTheRelease()).toBe('passed');
  });

  it.each<[string, Answer]>([
    ['stays unavailable', 'unavailable'],
    ['keeps dropping the connection', 'no connection'],
  ])('should fail when GitHub %s', async (_trouble, trouble) => {
    gitHubAnswers(trouble);

    expect(await checkOfTheRelease()).toBe('failed because GitHub is unavailable');
  });

  it('should give up after three tries, even if GitHub would answer the fourth', async () => {
    gitHubAnswers('unavailable', 'unavailable', 'unavailable', releaseWith(PINNED_MODEL));

    expect(await checkOfTheRelease()).toBe('failed because GitHub is unavailable');
  });

  it('should fail when the release ships another model', async () => {
    gitHubAnswers(releaseWith('54.3.3'));

    expect(await checkOfTheRelease()).toBe('failed because the release ships another model');
  });
});

// ---- Protocol drivers ----

const packageIn = (folder: string) =>
  JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { version: string; dependencies: Record<string, string> };

const project = {
  pinnedModel: () => readTaskNotesPin('test/wdio').modelVersion,
  modelThePluginDependsOn: () => packageIn('.').dependencies['@tasknotes/model'],
  installedModel: () => packageIn(project.folderOfTheInstalledModel()).version,
  /** The model's exports leave out its package.json, so the way there starts at its entry point, dist/cjs/index.cjs. */
  folderOfTheInstalledModel: () => resolve(dirname(createRequire(resolve('package.json')).resolve('@tasknotes/model')), '../..'),
};

/** Stands in for GitHub, for the pinned release only. The last answer is repeated for as long as it is asked. */
const gitHub = {
  addressOfTheRelease: `https://raw.githubusercontent.com/callumalpass/tasknotes/${PINNED_RELEASE}/package.json`,
  willAnswer(answers: Answer[]): void {
    const waiting = [...answers];
    jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url !== gitHub.addressOfTheRelease) throw new Error(`the check asked for ${String(url)}, not for the pinned release`);
      return gitHub.respond((waiting.length > 1 ? waiting.shift() : waiting[0]) as Answer);
    });
  },
  async respond(answer: Answer) {
    if (answer === 'no connection') throw new TypeError('fetch failed');
    if (answer === 'unavailable') return new globalThis.Response('', { status: 503 });
    return globalThis.Response.json({ dependencies: { '@tasknotes/model': answer.model } });
  },
};

/** Runs the check on a pin of its own, without the pause between two attempts. */
const setup = {
  folder: '',
  start(): void {
    setup.folder = mkdtempSync(join(tmpdir(), 'tasknotes-pin-'));
  },
  remove(): void {
    jest.restoreAllMocks();
    rmSync(setup.folder, { recursive: true });
  },
  async checkRelease(pin: TaskNotesPin): Promise<Verdict> {
    writeFileSync(join(setup.folder, 'tasknotes-pin.json'), JSON.stringify(pin));
    try {
      await assertPinnedModelMatchesTaskNotesRelease(setup.folder, { pauseMs: 0 });
      return 'passed';
    } catch (error) {
      return setup.verdictOf(error as Error);
    }
  },
  verdictOf(error: Error): Verdict {
    if (/returned 503|fetch failed/.test(error.message)) return 'failed because GitHub is unavailable';
    if (error.message.includes('does not match')) return 'failed because the release ships another model';
    throw error;
  },
};
