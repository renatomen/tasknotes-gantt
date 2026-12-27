import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * The Windows CI job leaves out the peer-review wrapper's suite, which takes
 * minutes there, when a pull request cannot affect it. The Linux coverage job
 * still runs it on every pull request.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const REVIEW_SUITE = 'test/unit/crossModelPeerReview.test.ts';

const pullRequestChanging = pullRequestRepository.changing;
const pullRequestMoving = pullRequestRepository.moving;
const pullRequestWithUnreadableChanges = pullRequestRepository.withUnreadableChanges;

/** The tests the Windows job would not run for a pull request, out of every test there is. */
const testsLeftOutOf = (pullRequest: PullRequest) => {
  const run = driver.testsRunWith(driver.selectFor(pullRequest));
  return driver.testsRunWith([]).filter((test) => !run.includes(test));
};

// ---- Specifications ----

describe('Windows CI test selection', () => {
  beforeEach(() => pullRequestRepository.start());
  afterEach(() => pullRequestRepository.remove());

  it('should leave the review suite out when only plugin source changes', () => {
    expect(testsLeftOutOf(pullRequestChanging('src/bases/register.ts'))).toEqual([REVIEW_SUITE]);
  });

  it('should leave the review suite out when only documentation and other tests change', () => {
    const pullRequest = pullRequestChanging(
      'docs/plans/a-plan.md',
      'website/docs/index.md',
      'test/unit/other.test.ts',
      'test/specs/other.e2e.ts',
    );

    expect(testsLeftOutOf(pullRequest)).toEqual([REVIEW_SUITE]);
  });

  it('should run the review suite when the review script changes', () => {
    expect(testsLeftOutOf(pullRequestChanging('src/bases/register.ts', 'scripts/cross-model-peer-review.sh'))).toEqual([]);
  });

  it('should run the review suite when its own tests change', () => {
    expect(testsLeftOutOf(pullRequestChanging(REVIEW_SUITE))).toEqual([]);
  });

  it.each(['package-lock.json', 'jest.config.mjs', 'AGENTS.md', '.github/workflows/ci.yml', 'test/__mocks__/obsidian.ts', 'somewhere-new/file.txt'])(
    'should run the review suite when %s changes, which it cannot rule out',
    (path) => {
      expect(testsLeftOutOf(pullRequestChanging(path))).toEqual([]);
    },
  );

  it('should run the review suite when a file it may depend on is moved into the documentation', () => {
    expect(testsLeftOutOf(pullRequestMoving('scripts/helper.sh', 'docs/helper.sh'))).toEqual([]);
  });

  it('should run the review suite when the changes cannot be read', () => {
    expect(testsLeftOutOf(pullRequestWithUnreadableChanges())).toEqual([]);
  });

  it('should run the review suite when nothing appears to have changed', () => {
    expect(testsLeftOutOf(pullRequestChanging())).toEqual([]);
  });
});

// ---- Protocol driver ----

const driver = (() => {
  const jestBin = join(dirname(createRequire(resolve('package.json')).resolve('jest/package.json')), 'bin/jest.js');
  const listed = new Map<string, string[]>();

  return {
    /** The extra test runner arguments the CI step would pass for this pull request. */
    selectFor: (pullRequest: PullRequest): string[] =>
      pullRequestRepository.decisionOf('scripts/select-windows-tests.mjs', 'jest_args', pullRequest).split(' ').filter(Boolean),
    testsRunWith(testArgs: string[]): string[] {
      const key = testArgs.join(' ');
      const cached = listed.get(key);
      if (cached) return cached;
      const files = execFileSync(process.execPath, [jestBin, '--listTests', ...testArgs], { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean)
        .map((file) => relative(process.cwd(), file.trim()).split(sep).join('/'));
      listed.set(key, files);
      return files;
    },
  };
})();
