import { pushRepository, type Commit, type PushOutcome, type Review } from '../helpers/pushRepository';

/**
 * Work leaves this machine only when both local reviews are done and every test
 * it adds or changes is recorded, in the commit that last changed it, as written
 * and reviewed with the ATDD skills.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const A_TEST = 'test/unit/bars.test.ts';
const ANOTHER_TEST = 'test/specs/gantt-legend.e2e.ts';

const recordOf = (test: string) => `- \`${test}\`: atdd-build: used; atdd-review: clean`;

const commitOf = (changes: string[], ...body: string[]): Commit => ({ changes, message: ['test: bars', '', ...body].join('\n') });
const recordedChange = (...tests: string[]) => commitOf(tests, ...tests.map(recordOf));
const unrecordedChange = (...paths: string[]) => commitOf(paths);

const branchWith = (...commits: Commit[]) => pushRepository.branch('feature', commits);
const branchReviewedOnlyBy = (review: Review) => pushRepository.branch('feature', [recordedChange(A_TEST)], [review]);
const branchLackingRecordAndReviews = () => pushRepository.branch('feature', [unrecordedChange(A_TEST)], []);
const anotherBranchWith = (...commits: Commit[]) => pushRepository.branch('another', commits);
const anotherBranchReviewedOnlyBy = (review: Review) => pushRepository.branch('another', [recordedChange(ANOTHER_TEST)], [review]);
const addRecordOnThisMachineOnly = (test: string) => pushRepository.showLocally(recordedChange(test).message);
const landOnMain = pushRepository.landOnMain;
const restoreFromMain = pushRepository.restoreFromMain;
const mergeMainAfter = pushRepository.mergeMainAfter;
const publishWithoutChecks = pushRepository.publishWithoutChecks;
const forgetWhatMainHas = pushRepository.forgetMain;
const makeTheMaintainabilityReport = pushRepository.replaceTrendReport;

const pushOf = pushRepository.push;
const removalOf = pushRepository.pushRemovalOf;
const checkByHand = pushRepository.checkByHand;

const verdictOn = ({ accepted }: PushOutcome) => (accepted ? 'accepted' : 'refused');
const recordsAskedBy = ({ accepted, output }: PushOutcome) =>
  accepted ? [] : [...output.matchAll(/- `.*$/gm)].map(([line]) => line.trimEnd());

const reviewsAskedBy = ({ output }: PushOutcome) => output.includes('missing clean review receipts');

// ---- Specifications ----

beforeEach(() => pushRepository.start());
afterEach(() => pushRepository.remove());

describe('Before a push', () => {
  it('should accept a branch whose changed test is recorded and whose reviews are done', () => {
    expect(verdictOn(pushOf(branchWith(recordedChange(A_TEST))))).toBe('accepted');
  });

  it.each(['ce-code-review', 'cross-model-peer'] as const)('should refuse a branch that only %s has reviewed', (review) => {
    expect(verdictOn(pushOf(branchReviewedOnlyBy(review)))).toBe('refused');
  });

  it('should refuse a branch whose changed test has no record', () => {
    expect(verdictOn(pushOf(branchWith(unrecordedChange(A_TEST))))).toBe('refused');
  });

  it('should ask for the record of each test that lacks one', () => {
    const branch = branchWith(recordedChange(A_TEST), unrecordedChange(ANOTHER_TEST));

    expect(recordsAskedBy(pushOf(branch))).toEqual([recordOf(ANOTHER_TEST)]);
  });

  it('should ask for a new record when a recorded test is changed again', () => {
    const branch = branchWith(recordedChange(A_TEST), unrecordedChange(A_TEST));

    expect(recordsAskedBy(pushOf(branch))).toEqual([recordOf(A_TEST)]);
  });

  it('should accept a test that is recorded when it is last changed', () => {
    const branch = branchWith(unrecordedChange(A_TEST), recordedChange(A_TEST), unrecordedChange('src/bars.ts'));

    expect(verdictOn(pushOf(branch))).toBe('accepted');
  });

  it('should ask for a record that is seen on this machine but not in what is pushed', () => {
    const branch = branchWith(unrecordedChange(A_TEST));
    addRecordOnThisMachineOnly(A_TEST);

    expect(recordsAskedBy(pushOf(branch))).toEqual([recordOf(A_TEST)]);
  });

  it('should ask for no record of a test that came from main', () => {
    const branch = branchWith(recordedChange(A_TEST));
    mergeMainAfter(unrecordedChange(ANOTHER_TEST));

    expect(verdictOn(pushOf(branch))).toBe('accepted');
  });

  it('should ask for no new record when main has changed another part of a recorded test', () => {
    landOnMain(unrecordedChange(A_TEST));
    const branch = branchWith(recordedChange(A_TEST));
    mergeMainAfter(unrecordedChange(A_TEST));

    expect(verdictOn(pushOf(branch))).toBe('accepted');
  });

  it('should ask for a new record when a recorded test is edited while main is merged', () => {
    const branch = branchWith(recordedChange(A_TEST));
    mergeMainAfter(unrecordedChange('src/bars.ts'), { editing: A_TEST });

    expect(recordsAskedBy(pushOf(branch))).toEqual([recordOf(A_TEST)]);
  });

  it("should ask for a new record when a merge drops main's change to a recorded test", () => {
    landOnMain(unrecordedChange(A_TEST));
    const branch = branchWith(recordedChange(A_TEST));
    mergeMainAfter(unrecordedChange(A_TEST), { keeping: A_TEST });

    expect(recordsAskedBy(pushOf(branch))).toEqual([recordOf(A_TEST)]);
  });

  it('should not ask for reviews while a record is missing', () => {
    expect(reviewsAskedBy(pushOf(branchLackingRecordAndReviews()))).toBe(false);
  });

  it('should ask for no record of a test that the branch puts back as main has it', () => {
    landOnMain(unrecordedChange(A_TEST));
    const branch = branchWith(unrecordedChange(A_TEST));
    publishWithoutChecks(branch);
    restoreFromMain(A_TEST);

    expect(verdictOn(pushOf(branch))).toBe('accepted');
  });

  it('should ask for the records of every branch that is pushed at once', () => {
    const branches = [branchWith(unrecordedChange(A_TEST)), anotherBranchWith(unrecordedChange(ANOTHER_TEST))];

    expect(recordsAskedBy(pushOf(...branches)).sort()).toEqual([recordOf(ANOTHER_TEST), recordOf(A_TEST)]);
  });

  it.each([
    ['first', () => [branchReviewedOnlyBy('ce-code-review'), anotherBranchWith(recordedChange(ANOTHER_TEST))]],
    ['last', () => [branchWith(recordedChange(A_TEST)), anotherBranchReviewedOnlyBy('ce-code-review')]],
  ])('should refuse branches pushed at once when the %s one is not reviewed', (_position, branches) => {
    expect(verdictOn(pushOf(...branches()))).toBe('refused');
  });

  it('should refuse an unreviewed branch while a reviewed one is checked out', () => {
    const pushed = branchReviewedOnlyBy('ce-code-review');
    anotherBranchWith(recordedChange(A_TEST));

    expect(verdictOn(pushOf(pushed))).toBe('refused');
  });

  it('should ask for the records of the branch that is pushed, not of the one checked out', () => {
    const pushed = branchWith(unrecordedChange(A_TEST));
    anotherBranchWith(recordedChange(A_TEST));

    expect(recordsAskedBy(pushOf(pushed))).toEqual([recordOf(A_TEST)]);
  });

  it('should accept a complete branch while an incomplete one is checked out', () => {
    const pushed = branchWith(recordedChange(A_TEST));
    anotherBranchWith(unrecordedChange(A_TEST));

    expect(verdictOn(pushOf(pushed))).toBe('accepted');
  });

  it('should accept the removal of a branch', () => {
    const removed = branchWith(unrecordedChange(A_TEST));
    publishWithoutChecks(removed);

    expect(verdictOn(removalOf(removed))).toBe('accepted');
  });

  it('should refuse a branch when it cannot tell what main already has', () => {
    const branch = branchWith(recordedChange(A_TEST));
    forgetWhatMainHas();

    expect(verdictOn(pushOf(branch))).toBe('refused');
  });

  it('should show the maintainability report', () => {
    const branch = branchWith(recordedChange(A_TEST));
    makeTheMaintainabilityReport({ say: 'two files grew' });

    expect(pushOf(branch).output).toContain('two files grew');
  });

  it('should leave the maintainability report out when it refuses', () => {
    const branch = branchReviewedOnlyBy('ce-code-review');
    makeTheMaintainabilityReport({ say: 'two files grew' });

    expect(pushOf(branch).output).not.toContain('two files grew');
  });

  it('should accept a complete branch when the maintainability report fails', () => {
    const branch = branchWith(recordedChange(A_TEST));
    makeTheMaintainabilityReport({ fail: true });

    expect(verdictOn(pushOf(branch))).toBe('accepted');
  });
});

describe('Before the reviews', () => {
  it('should ask by hand for the records the checked-out branch lacks', () => {
    branchWith(unrecordedChange(A_TEST));

    expect(recordsAskedBy(checkByHand())).toEqual([recordOf(A_TEST)]);
  });

  it('should refuse when it cannot read which branches are pushed', () => {
    branchWith(recordedChange(A_TEST));

    expect(verdictOn(checkByHand('not a pushed branch'))).toBe('refused');
  });
});
