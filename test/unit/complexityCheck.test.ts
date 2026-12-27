import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * Code that is hard to follow has to earn its place, in a function, in a Svelte
 * template or at the top level of a file. A pull request that takes code over the
 * complexity limit is refused. Code that was already over it may stay, as long as
 * it gets no worse. A written reason in the pull request description lets the
 * rest through, for a reviewer to judge.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const LIMIT = 15;

type Verdict = 'accepted' | 'refused' | 'refused as unreadable';

type Kind = 'function' | 'template' | 'top-level code';

interface Code {
  kind: Kind;
  file: string;
  name?: string;
  complexity: number;
  /** A function written inside this one. */
  inner?: Code;
}

type Details = Partial<Omit<Code, 'kind'>>;

const aFunction = (details: Details = {}): Code => ({ kind: 'function', file: 'src/bars.ts', name: 'drawBars', complexity: 1, ...details });
const aTemplate = (details: Details = {}): Code => ({ kind: 'template', file: 'src/Legend.svelte', complexity: 1, ...details });
const topLevelCode = (details: Details = {}): Code => ({ kind: 'top-level code', file: 'scripts/measure.mjs', complexity: 1, ...details });

const pullRequestAdding = (...added: Code[]) => pullRequestTaking([], added);

const pullRequestTaking = (before: Code[], after: Code[]) =>
  pullRequestRepository.rewriting(driver.sourcesOf(before), driver.sourcesOf(after));

const describedAs = (...lines: string[]) => ['## Why', 'Bars overlap.', ...lines, 'Closes nothing.'].join('\r\n');
const WITHOUT_REASONS = describedAs();

const reasonFor = (code: Code, because = 'Each bar shape is one flat case.') => driver.reason(code, because);

const verdictOn = (pullRequest: PullRequest, description = WITHOUT_REASONS) => driver.check(pullRequest, description).verdict;

const reasonsAskedOf = (pullRequest: PullRequest, description = WITHOUT_REASONS) => driver.check(pullRequest, description).asksFor;

const filesNeedingAReason = (pullRequest: PullRequest) => driver.check(pullRequest, WITHOUT_REASONS).files.sort();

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

  it('should accept a fall that still leaves code over the limit', () => {
    expect(verdictOn(pullRequestTaking([aFunction({ complexity: LIMIT + 5 })], [aFunction({ complexity: LIMIT + 4 })]))).toBe('accepted');
  });

  it('should count an inner function towards the function around it', () => {
    const outer = aFunction({ complexity: 1, inner: aFunction({ name: 'drawEdge', complexity: LIMIT }) });

    expect(verdictOn(pullRequestAdding(outer))).toBe('refused');
  });

  it('should accept functions of one name in one file that only change places', () => {
    const tangled = aFunction({ name: 'draw', complexity: LIMIT + 5 });
    const lessTangled = aFunction({ name: 'draw', complexity: LIMIT + 1 });

    expect(verdictOn(pullRequestTaking([tangled, lessTangled], [lessTangled, tangled]))).toBe('accepted');
  });

  describe.each([
    ['a function', aFunction],
    ['a Svelte template', aTemplate],
    ["a file's top-level code", topLevelCode],
  ])('for %s', (_kind, code) => {
    it('should refuse a rise that takes code over the limit', () => {
      expect(verdictOn(pullRequestTaking([code({ complexity: LIMIT })], [code({ complexity: LIMIT + 1 })]))).toBe('refused');
    });

    it('should refuse a rise in code that was already over the limit', () => {
      expect(verdictOn(pullRequestTaking([code({ complexity: LIMIT + 5 })], [code({ complexity: LIMIT + 6 })]))).toBe('refused');
    });

    it('should accept a change elsewhere in the file of code over the limit', () => {
      const tangled = code({ complexity: LIMIT + 5 });
      const simple = aFunction({ file: tangled.file, name: 'drawLabels' });

      expect(verdictOn(pullRequestTaking([tangled], [tangled, simple]))).toBe('accepted');
    });

    it('should accept code over the limit that has a written reason', () => {
      const tangled = code({ complexity: LIMIT + 1 });

      expect(verdictOn(pullRequestAdding(tangled), describedAs(reasonFor(tangled)))).toBe('accepted');
    });
  });

  it.each([
    ['a function', aFunction, 'src/shapes.ts'],
    ['a Svelte template', aTemplate, 'src/Key.svelte'],
  ])('should accept %s over the limit that moves to another file as it is', (_kind, code, newFile) => {
    const tangled = code({ complexity: LIMIT + 5 });

    expect(verdictOn(pullRequestTaking([tangled], [{ ...tangled, file: newFile }]))).toBe('accepted');
  });

  it('should refuse code over the limit that gets worse as it moves', () => {
    const before = aFunction({ file: 'src/bars.ts', complexity: LIMIT + 5 });
    const after = aFunction({ file: 'src/shapes.ts', complexity: LIMIT + 6 });

    expect(verdictOn(pullRequestTaking([before], [after]))).toBe('refused');
  });

  it('should not let code made simpler in one file make up for its namesake in another', () => {
    const barsAndLabelsAt = (bars: number, labels: number) => [
      aFunction({ file: 'src/bars.ts', name: 'draw', complexity: bars }),
      aFunction({ file: 'src/labels.ts', name: 'draw', complexity: labels }),
    ];

    expect(verdictOn(pullRequestTaking(barsAndLabelsAt(LIMIT + 5, 1), barsAndLabelsAt(1, LIMIT + 5)))).toBe('refused');
  });

  it('should refuse a reason left blank', () => {
    const tangled = aFunction({ complexity: LIMIT + 1 });

    expect(verdictOn(pullRequestAdding(tangled), describedAs(reasonFor(tangled, '  ')))).toBe('refused');
  });

  it.each([
    ['a lower complexity', { complexity: LIMIT + 1 }],
    ['another function', { name: 'drawLabels' }],
    ['another file', { file: 'src/labels.ts' }],
  ])('should not take the reason given for %s', (_other, difference) => {
    const tangled = aFunction({ complexity: LIMIT + 2 });

    expect(verdictOn(pullRequestAdding(tangled), describedAs(reasonFor({ ...tangled, ...difference })))).toBe('refused');
  });

  it('should ask for a reason only where one is still missing', () => {
    const explained = aFunction({ name: 'drawBars', complexity: LIMIT + 1 });
    const unexplained = aFunction({ name: 'drawLabels', complexity: LIMIT + 2 });
    const simple = aFunction({ name: 'drawGrid' });

    expect(reasonsAskedOf(pullRequestAdding(explained, unexplained, simple), describedAs(reasonFor(explained)))).toEqual([
      reasonFor(unexplained, ''),
    ]);
  });

  it('should hold every code file to the limit, whatever its type and wherever it is', () => {
    const files = ['a-new-folder/bars.js', 'src/bars.cjs', 'src/bars.mts', 'src/bars.tsx', 'version-bump.mjs'];
    const pullRequest = pullRequestAdding(...files.map((file) => aFunction({ file, complexity: LIMIT + 1 })));

    expect(filesNeedingAReason(pullRequest)).toEqual(files);
  });

  it('should leave the complexity of tests to their own review', () => {
    const tests = ['test/specs/helpers/barsDsl.ts', 'src/render/bars.test.ts'];
    const pullRequest = pullRequestAdding(...tests.map((file) => aFunction({ file, complexity: LIMIT + 1 })));

    expect(verdictOn(pullRequest)).toBe('accepted');
  });

  it('should accept changes to files that are not code', () => {
    expect(verdictOn(pullRequestRepository.changing('docs/conventions/testing.md', 'styles.css', 'scripts/helper.sh'))).toBe('accepted');
  });

  it('should refuse a pull request with code that cannot be read', () => {
    expect(verdictOn(pullRequestRepository.changing('src/bars.ts'))).toBe('refused as unreadable');
  });

  it('should refuse a pull request whose changes cannot be read', () => {
    expect(verdictOn(pullRequestRepository.withUnreadableChanges())).toBe('refused as unreadable');
  });
});

// ---- Protocol driver ----

/** Each decision adds exactly one to a score, because none is nested in another. */
const decisions = (count: number) => 'if (ready) go();\n'.repeat(count);

const sourceOf: Record<Kind, (code: Code) => string> = {
  function: ({ name, complexity, inner }) =>
    `function ${name}(ready, go) {\n${decisions(complexity)}${inner ? sourceOf.function(inner) : ''}}\n`,
  'top-level code': ({ complexity }) => decisions(complexity),
  template: ({ complexity }) => '{#if ready}<p>Ready</p>{/if}\n'.repeat(complexity),
};

const driver = {
  sourcesOf(codebase: Code[]): Record<string, string> {
    const files = [...new Set(codebase.map(({ file }) => file))];
    return Object.fromEntries(files.map((file) => [file, driver.fileOf(file, codebase.filter((code) => code.file === file))]));
  },
  fileOf(file: string, contents: Code[]): string {
    const markup = contents.filter(({ kind }) => kind === 'template').map((code) => sourceOf.template(code));
    const script = contents.filter(({ kind }) => kind !== 'template').map((code) => sourceOf[code.kind](code));
    return file.endsWith('.svelte') ? ['<script lang="ts">', ...script, '</script>', ...markup].join('\n') : script.join('\n');
  },
  reason({ kind, file, name, complexity }: Code, because: string): string {
    const code = kind === 'function' ? `\`${name}\`` : kind;
    return `- \`${file}\` ${code}: complexity ${complexity}; reason: ${because}`;
  },
  check(pullRequest: PullRequest, description: string): { verdict: Verdict; asksFor: string[]; files: string[] } {
    const { status, output } = pullRequestRepository.runCheck('scripts/check-complexity.mjs', pullRequest, {
      PR_DESCRIPTION: description,
    });
    if (status !== 0 && !output.includes('::error::')) throw new Error(`the check crashed: ${output}`);
    const asksFor = output.split('\n').filter((line) => line.startsWith('- `'));
    const refusal = asksFor.length > 0 ? 'refused' : 'refused as unreadable';
    return { verdict: status === 0 ? 'accepted' : refusal, asksFor, files: asksFor.map((line) => line.split('`')[1]) };
  },
};
