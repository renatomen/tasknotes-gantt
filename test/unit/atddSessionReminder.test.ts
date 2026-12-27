import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pushRepository } from '../helpers/pushRepository';

/**
 * An agent starts every session without memory of the last one, so each start
 * tells it the first rule: every test is written and reviewed with the ATDD
 * skills. The push gate then finds nothing to refuse.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const A_TEST = 'test/unit/bars.test.ts';

const BOTH_SKILLS = /msec:atdd-build[\s\S]*msec:atdd-review/;
const INSTRUCTION_TO_STOP = 'stop before you write or change a test and before any push or merge';

/** Claude Code shows a session the whole text up to this length, and of a longer text only a short preview from its start. */
const MOST_CHARACTERS_SHOWN = 10_000;
const CHARACTERS_IN_A_PREVIEW = 2_000;
const A_LONG_PROJECT_PATH = 'C:/projects/'.padEnd(110, 'x');

interface Session {
  start: 'startup' | 'resume' | 'clear' | 'compact' | 'fork';
  unattended: boolean;
  project: string;
}

const shownOf = (text: string) => (text.length > MOST_CHARACTERS_SHOWN ? text.slice(0, CHARACTERS_IN_A_PREVIEW) : text);

const reminderGivenTo = (session: Partial<Session> = {}) =>
  driver.reminderIn(shownOf(driver.textGivenTo({ start: 'startup', unattended: false, project: resolve('.'), ...session })));

const textAtStart = ({ project }: { project: string }) =>
  driver.textGivenTo({ start: 'startup', unattended: false, project: resolve('.') }).replaceAll(resolve('.').replaceAll('\\', '/'), project);

const recordShownFor = (test: string) => driver.recordExampleIn(reminderGivenTo()).replace('<path>', test);

const pushOfATestRecordedAs = (record: string) =>
  pushRepository.push(pushRepository.branch('feature', [{ changes: [A_TEST], message: `test: bars\n\n${record}` }]));

const branchWithAnUnrecordedTest = () => pushRepository.branch('feature', [{ changes: [A_TEST], message: 'test: bars' }]);

const checkItNames = () => driver.checkIn(reminderGivenTo({ project: pushRepository.root() }));

// ---- Specifications ----

describe('ATDD reminder at session start', () => {
  it.each(['startup', 'resume', 'clear', 'compact', 'fork'] as const)(
    'should name both ATDD skills to a session that begins by %s',
    (start) => {
      expect(reminderGivenTo({ start })).toMatch(BOTH_SKILLS);
    },
  );

  it('should name both ATDD skills to a session that nobody attends', () => {
    expect(reminderGivenTo({ unattended: true })).toMatch(BOTH_SKILLS);
  });

  it('should tell a session to stop when it cannot use the skills', () => {
    expect(reminderGivenTo()).toContain(INSTRUCTION_TO_STOP);
  });

  it('should leave the text of an attended start short enough to be shown whole', () => {
    expect(textAtStart({ project: A_LONG_PROJECT_PATH }).length).toBeLessThanOrEqual(MOST_CHARACTERS_SHOWN);
  });

  describe('in a repository with work to push', () => {
    beforeEach(() => pushRepository.start());
    afterEach(() => pushRepository.remove());

    it('should show a record that lets a push through', () => {
      expect(pushOfATestRecordedAs(recordShownFor(A_TEST)).accepted).toBe(true);
    });

    it('should name a check that finds a missing record, wherever the shell is', () => {
      branchWithAnUnrecordedTest();

      expect(pushRepository.runFromElsewhere(checkItNames()).output).toContain(recordShownFor(A_TEST));
    });
  });
});

// ---- Protocol driver ----

const driver = {
  /** What the session-start hook of the project's Claude Code settings prints. */
  textGivenTo({ start, unattended, project }: Session): string {
    const settings = JSON.parse(readFileSync(resolve('.claude/settings.json'), 'utf8')) as {
      hooks: { SessionStart: { hooks: { command: string }[] }[] };
    };
    const [{ command }] = settings.hooks.SessionStart.flatMap((group) => group.hooks);
    return execFileSync('bash', ['-c', command], {
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: project, TNG_UNATTENDED: unattended ? '1' : '' },
      input: JSON.stringify({ source: start }),
    });
  },
  /** The rule's own paragraph, because other parts of the text name the skills too. */
  reminderIn(text: string): string {
    const paragraph = text.split('\n\n').find((part) => part.startsWith('THE FIRST RULE: ATDD'));
    if (paragraph === undefined) throw new Error('the session is not reminded of the ATDD rule');
    return paragraph;
  },
  recordExampleIn(text: string): string {
    const example = text.split('\n').find((line) => line.includes('`<path>`'));
    if (example === undefined) throw new Error('the reminder shows no record');
    return example.trim();
  },
  checkIn(text: string): string {
    const command = text.split('\n').find((line) => line.includes('check-atdd-record.mjs'));
    if (command === undefined) throw new Error('the reminder names no check');
    return command.trim();
  },
};
