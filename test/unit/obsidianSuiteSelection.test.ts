import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * The tests that drive real Obsidian are the slowest CI job that a documentation
 * change cannot affect. A pull request that changes nothing else skips them.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const pullRequestChanging = pullRequestRepository.changing;
const pullRequestChangingInTurn = pullRequestRepository.changingInTurn;
const pullRequestMoving = pullRequestRepository.moving;
const pullRequestWithUnreadableChanges = pullRequestRepository.withUnreadableChanges;

const obsidianTestsFor = (pullRequest: PullRequest) => (driver.skipsObsidianTests(pullRequest) ? 'skipped' : 'run');

// ---- Specifications ----

describe('Obsidian test selection', () => {
  beforeEach(() => pullRequestRepository.start());
  afterEach(() => pullRequestRepository.remove());

  it('should skip the Obsidian tests when only documentation changes', () => {
    const pullRequest = pullRequestChanging('README.md', 'docs/plans/a-plan.md', 'docs/media/a-picture.png', 'website/docs/index.md');

    expect(obsidianTestsFor(pullRequest)).toBe('skipped');
  });

  it('should run the Obsidian tests when plugin code changes beside documentation', () => {
    expect(obsidianTestsFor(pullRequestChanging('docs/plans/a-plan.md', 'src/main.ts'))).toBe('run');
  });

  it('should run the Obsidian tests when documentation is the last thing changed after plugin code', () => {
    expect(obsidianTestsFor(pullRequestChangingInTurn('src/main.ts', 'docs/plans/a-plan.md'))).toBe('run');
  });

  it('should run the Obsidian tests when release notes change, because the plugin shows them', () => {
    expect(obsidianTestsFor(pullRequestChanging('docs/releases/1.2.0.md'))).toBe('run');
  });

  it('should run the Obsidian tests when release notes change in a folder Windows reads as the same one', () => {
    expect(obsidianTestsFor(pullRequestChanging('docs/Releases/1.2.0.md'))).toBe('run');
  });

  it.each(['package-lock.json', '.github/workflows/e2e.yml', 'test/vaults/tasks/A task.md', 'somewhere-new/notes.md'])(
    'should run the Obsidian tests when %s changes, which is not known to be documentation',
    (path) => {
      expect(obsidianTestsFor(pullRequestChanging(path))).toBe('run');
    },
  );

  it('should run the Obsidian tests when a file is moved into the documentation', () => {
    expect(obsidianTestsFor(pullRequestMoving('scripts/helper.sh', 'docs/helper.sh'))).toBe('run');
  });

  it('should run the Obsidian tests when the changes cannot be read', () => {
    expect(obsidianTestsFor(pullRequestWithUnreadableChanges())).toBe('run');
  });

  it('should run the Obsidian tests when nothing appears to have changed', () => {
    expect(obsidianTestsFor(pullRequestChanging())).toBe('run');
  });
});

// ---- Protocol driver ----

const driver = {
  skipsObsidianTests(pullRequest: PullRequest): boolean {
    const docsOnly = pullRequestRepository.decisionOf('scripts/select-obsidian-tests.mjs', 'docs_only', pullRequest);
    if (docsOnly !== 'true' && docsOnly !== 'false') throw new Error(`the workflow cannot read docs_only=${docsOnly}`);
    return docsOnly === 'true';
  },
};
