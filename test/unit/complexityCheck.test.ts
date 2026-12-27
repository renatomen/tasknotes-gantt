import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * Code that is hard to follow has to earn its place. A pull request that takes
 * code over the complexity limit is refused. Code that was already over it may
 * stay, as long as it gets no worse.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const LIMIT = 15;

interface Code {
  file: string;
  name: string;
  complexity: number;
}

const aFunction = ({ complexity, file = 'src/bars.ts', name = 'drawBars' }: Partial<Code> & { complexity: number }): Code => ({
  file,
  name,
  complexity,
});

const pullRequestAdding = (...added: Code[]) => pullRequestTaking([], added);

const pullRequestTaking = (before: Code[], after: Code[]) =>
  pullRequestRepository.rewriting(driver.sourcesOf(before), driver.sourcesOf(after));

/** The same function before and after a pull request. */
const from = (complexity: number) => [aFunction({ complexity })];
const to = from;

const verdictOn = (pullRequest: PullRequest) => (driver.check(pullRequest).accepted ? 'accepted' : 'refused');

// ---- Specifications ----

describe('Complexity check', () => {
  beforeEach(() => pullRequestRepository.start());
  afterEach(() => pullRequestRepository.remove());

  it('should accept new code at the limit', () => {
    expect(verdictOn(pullRequestAdding(aFunction({ complexity: LIMIT })))).toBe('accepted');
  });

  it('should refuse new code over the limit', () => {
    expect(verdictOn(pullRequestAdding(aFunction({ complexity: LIMIT + 1 })))).toBe('refused');
  });

  it('should refuse a rise that takes code over the limit', () => {
    expect(verdictOn(pullRequestTaking(from(LIMIT), to(LIMIT + 1)))).toBe('refused');
  });

  it('should refuse a rise in code that was already over the limit', () => {
    expect(verdictOn(pullRequestTaking(from(LIMIT + 5), to(LIMIT + 6)))).toBe('refused');
  });

  it('should accept a change that leaves code as far over the limit as it was', () => {
    const tangled = aFunction({ name: 'drawBars', complexity: LIMIT + 5 });
    const simple = aFunction({ name: 'drawLabels', complexity: 1 });

    expect(verdictOn(pullRequestTaking([tangled], [tangled, simple]))).toBe('accepted');
  });

  it('should accept a fall that still leaves code over the limit', () => {
    expect(verdictOn(pullRequestTaking(from(LIMIT + 5), to(LIMIT + 4)))).toBe('accepted');
  });
});

// ---- Protocol driver ----

/** Each decision that is not nested in another adds exactly one to a score. */
const decisions = (count: number) => 'if (ready) go();\n'.repeat(count);

const driver = {
  sourcesOf(codebase: Code[]): Record<string, string> {
    const sources: Record<string, string> = {};
    for (const { file, name, complexity } of codebase) {
      sources[file] = `${sources[file] ?? ''}export function ${name}(ready: boolean, go: () => void) {\n${decisions(complexity)}}\n`;
    }
    return sources;
  },
  check(pullRequest: PullRequest): { accepted: boolean } {
    const { status, output } = pullRequestRepository.runCheck('scripts/check-complexity.mjs', pullRequest, {});
    if (status !== 0 && !output.includes('::error::')) throw new Error(`the check crashed: ${output}`);
    return { accepted: status === 0 };
  },
};
