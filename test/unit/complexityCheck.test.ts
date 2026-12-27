import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * Code that is hard to follow has to earn its place. A pull request that takes
 * code over the complexity limit is refused.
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
