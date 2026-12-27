import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * Every test a pull request adds or changes is written and reviewed with the
 * ATDD skills, and its description says so. A pull request that does not say so
 * is refused.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const A_TEST = 'test/unit/bars.test.ts';

const pullRequestChanging = pullRequestRepository.changing;
const pullRequestChangingInTurn = pullRequestRepository.changingInTurn;
const pullRequestEditing = pullRequestRepository.editing;
const pullRequestMoving = pullRequestRepository.moving;
const pullRequestRemoving = pullRequestRepository.removing;
const pullRequestWithUnreadableChanges = pullRequestRepository.withUnreadableChanges;

const recordOf = (test: string, { build = 'used', review = 'clean' } = {}) => driver.record(test, build, review);

const describedAs = (...lines: string[]) => ['## Why', 'Bars overlap.', ...lines, 'Closes nothing.'].join('\r\n');
const WITHOUT_RECORDS = describedAs();

const verdictOn = (pullRequest: PullRequest, description: string) =>
  driver.check(pullRequest, description).accepted ? 'accepted' : 'refused';

const testsLackingARecord = (pullRequest: PullRequest, description: string) => driver.check(pullRequest, description).lacking;

const recordsAskedOf = (pullRequest: PullRequest) => driver.check(pullRequest, WITHOUT_RECORDS).asksFor;

// ---- Specifications ----

describe('ATDD record check', () => {
  beforeEach(() => pullRequestRepository.start());
  afterEach(() => pullRequestRepository.remove());

  it('should accept a pull request that records its changed test as built and reviewed with ATDD', () => {
    expect(verdictOn(pullRequestChanging(A_TEST), describedAs(recordOf(A_TEST)))).toBe('accepted');
  });

  it('should refuse a pull request that says nothing about its changed test', () => {
    expect(verdictOn(pullRequestChanging(A_TEST), WITHOUT_RECORDS)).toBe('refused');
  });

  it('should refuse a pull request that has no description', () => {
    expect(verdictOn(pullRequestChanging(A_TEST), '')).toBe('refused');
  });

  it('should refuse a test that was not built with ATDD', () => {
    expect(verdictOn(pullRequestChanging(A_TEST), describedAs(recordOf(A_TEST, { build: 'not used' })))).toBe('refused');
  });

  it.each(['pending', 'cleanup pending', 'clean-up pending'])('should refuse a test whose ATDD review is %s', (review) => {
    expect(verdictOn(pullRequestChanging(A_TEST), describedAs(recordOf(A_TEST, { review })))).toBe('refused');
  });

  it.each([
    ['before', ['pending', 'clean']],
    ['after', ['clean', 'pending']],
  ])('should refuse a test with a pending record %s its clean one', (_order, reviews) => {
    const records = reviews.map((review) => recordOf(A_TEST, { review }));

    expect(verdictOn(pullRequestChanging(A_TEST), describedAs(...records))).toBe('refused');
  });

  it('should ask for a line per test when two records share one', () => {
    const helper = 'test/helpers/bars.ts';
    const sharedLine = `${recordOf(helper)} ${recordOf(A_TEST)}`;

    expect(testsLackingARecord(pullRequestChanging(A_TEST, helper), describedAs(sharedLine))).toEqual([helper, A_TEST]);
  });

  it('should not take the record of one test for another whose name starts the same', () => {
    expect(verdictOn(pullRequestChanging(A_TEST), describedAs(recordOf(`${A_TEST}x`)))).toBe('refused');
  });

  it('should name every changed test that lacks a record', () => {
    const pullRequest = pullRequestChanging(A_TEST, 'test/unit/legend.test.ts', 'test/unit/tooltip.test.ts');

    expect(testsLackingARecord(pullRequest, describedAs(recordOf('test/unit/legend.test.ts')))).toEqual([
      A_TEST,
      'test/unit/tooltip.test.ts',
    ]);
  });

  it('should accept the records it asks for once the description has them', () => {
    const pullRequest = pullRequestChanging(A_TEST, 'test/specs/gantt-bars.e2e.ts');

    expect(verdictOn(pullRequest, describedAs(...recordsAskedOf(pullRequest)))).toBe('accepted');
  });

  it('should ask for the record of a test that was there before the pull request', () => {
    expect(testsLackingARecord(pullRequestEditing(A_TEST), WITHOUT_RECORDS)).toEqual([A_TEST]);
  });

  it('should ask for the record of a test when other files change after it', () => {
    expect(testsLackingARecord(pullRequestChangingInTurn(A_TEST, 'src/main.ts'), WITHOUT_RECORDS)).toEqual([A_TEST]);
  });

  it.each([
    'test/specs/gantt-bars.e2e.ts',
    'test/specs/helpers/barsDsl.ts',
    'test/probe/bars.probe.ts',
    'test/probe/BarsHost.svelte',
    'test/probe/bars.css',
    'test/perf/isolated/bars.perf.ts',
    'test/wdio/wdio.conf.mts',
    'test/a-new-kind/bars.check.js',
    'src/render/bars.test.ts',
  ])('should ask for the record of %s, whatever runs it', (path) => {
    expect(testsLackingARecord(pullRequestChanging(path), WITHOUT_RECORDS)).toEqual([path]);
  });

  it('should ask for the record of a file moved in among the tests', () => {
    const pullRequest = pullRequestMoving('scripts/helper.sh', 'test/helpers/helper.ts');

    expect(testsLackingARecord(pullRequest, WITHOUT_RECORDS)).toEqual(['test/helpers/helper.ts']);
  });

  it.each(['src/main.ts', 'docs/conventions/testing.md', 'test/vaults/gantt-dates/A task.md', 'test/wdio/tasknotes-pin.json'])(
    'should ask for no record of %s, which is not a test',
    (path) => {
      expect(verdictOn(pullRequestChanging(path), WITHOUT_RECORDS)).toBe('accepted');
    },
  );

  it('should ask for no record of a removed test', () => {
    expect(verdictOn(pullRequestRemoving(A_TEST), WITHOUT_RECORDS)).toBe('accepted');
  });

  it('should refuse a pull request whose changes cannot be read', () => {
    expect(verdictOn(pullRequestWithUnreadableChanges(), describedAs(recordOf(A_TEST)))).toBe('refused');
  });
});

// ---- Protocol driver ----

const driver = {
  record: (test: string, build: string, review: string) => `- \`${test}\`: atdd-build: ${build}; atdd-review: ${review}`,
  check(pullRequest: PullRequest, description: string): { accepted: boolean; asksFor: string[]; lacking: string[] } {
    const { status, output } = pullRequestRepository.runCheck('scripts/check-atdd-record.mjs', pullRequest, {
      PR_DESCRIPTION: description,
    });
    if (status !== 0 && !output.includes('::error::')) throw new Error(`the check crashed: ${output}`);
    const asksFor = output.split('\n').filter((line) => line.startsWith('- `'));
    return { accepted: status === 0, asksFor, lacking: asksFor.map((line) => line.split('`')[1]) };
  },
};
