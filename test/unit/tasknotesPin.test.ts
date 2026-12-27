import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPinnedModelMatchesTaskNotesRelease, readTaskNotesPin } from '../wdio/tasknotesPin';

/**
 * The plugin, the e2e pin and the pinned TaskNotes release all use the same version of
 * the model. The Obsidian tests ask GitHub about the release before they start. GitHub
 * fails now and then for a moment, and that must not cost a whole test run.
 */

// ---- DSL ----

const PINNED_MODEL = '0.3.1';

type Answer = 'unavailable' | 'no connection' | { model: string };

type Verdict = 'passed' | 'failed because GitHub is unavailable' | 'failed because the release ships another model';

const releaseWith = (model: string): Answer => ({ model });
const gitHubAnswers = (...answers: Answer[]) => gitHub.willAnswer(answers);
const checkOfTheRelease = () => setup.checkRelease(PINNED_MODEL);

// ---- Specifications ----

describe('TaskNotes model pin', () => {
  it('should name the exact version the plugin depends on', () => {
    expect(project.pinnedModel()).toBe(project.modelThePluginDependsOn());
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

  it('should fail when GitHub stays unavailable', async () => {
    gitHubAnswers('unavailable');

    expect(await checkOfTheRelease()).toBe('failed because GitHub is unavailable');
  });

  it('should fail when the release ships another model', async () => {
    gitHubAnswers(releaseWith('0.4.0'));

    expect(await checkOfTheRelease()).toBe('failed because the release ships another model');
  });
});

// ---- Protocol drivers ----

const project = {
  /** Throws when the pin is a range instead of an exact version. */
  pinnedModel: () => readTaskNotesPin('test/wdio').modelVersion,
  modelThePluginDependsOn(): string | undefined {
    const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
    return dependencies['@tasknotes/model'];
  },
};

/** Stands in for GitHub. The last answer is repeated for as long as it is asked. */
const gitHub = {
  willAnswer(answers: Answer[]): void {
    const waiting = [...answers];
    jest.spyOn(globalThis, 'fetch').mockImplementation(() => gitHub.respond((waiting.length > 1 ? waiting.shift() : waiting[0]) as Answer));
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
  async checkRelease(modelVersion: string): Promise<Verdict> {
    writeFileSync(join(setup.folder, 'tasknotes-pin.json'), JSON.stringify({ tasknotesVersion: '5.1.1', modelVersion }));
    try {
      await assertPinnedModelMatchesTaskNotesRelease(setup.folder, { pauseMs: 0 });
      return 'passed';
    } catch (error) {
      return setup.verdictOf(error as Error);
    }
  },
  verdictOf(error: Error): Verdict {
    if (error.message.includes('returned 503')) return 'failed because GitHub is unavailable';
    if (error.message.includes('does not match')) return 'failed because the release ships another model';
    throw error;
  },
};
