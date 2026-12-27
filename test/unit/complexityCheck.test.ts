import { reasonLineOf, unexplainedRises } from '../../scripts/complexityReason.mjs';
import { pullRequestRepository, type PullRequest } from '../helpers/pullRequestRepository';

/**
 * Code that is hard to follow has to earn its place, in a function, in a Svelte
 * template or at the top level of a file. A pull request that makes code more
 * complex is refused, and so is one that adds code over the complexity limit. Code
 * that was already over it may stay, as long as it gets no worse and keeps its file
 * and its name. A written reason in the pull request description lets the rest
 * through, for a reviewer to judge. The check also reports what rose, and which files
 * rose as a whole; a file's total needs no reason.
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
  /** What its decisions are about, so that code can differ and still be as complex. */
  decidesOn: string;
  /** A function written inside this one. */
  inner?: Code;
  /** What the other code on its first and last line is about. */
  besideIt?: string;
}

interface Change {
  before: Code[];
  after: Code[];
}

/** What the check reports about a file, or a piece of code in it, that got more complex. */
interface Rise {
  of: string;
  from: number;
  to: number;
}

type Details = Partial<Omit<Code, 'kind'>>;

const A_SIMPLE_DECISION = { complexity: 1, decidesOn: 'ready' };

const aFunction = (details: Details = {}): Code => ({ kind: 'function', file: 'src/bars.ts', name: 'drawBars', ...A_SIMPLE_DECISION, ...details });
const aTemplate = (details: Details = {}): Code => ({ kind: 'template', file: 'src/Legend.svelte', ...A_SIMPLE_DECISION, ...details });
const topLevelCode = (details: Details = {}): Code => ({ kind: 'top-level code', file: 'scripts/measure.mjs', ...A_SIMPLE_DECISION, ...details });

/** Two functions of one name, as methods of two classes in one file are. */
const drawingBars = (details: Details = {}) => aFunction({ name: 'draw', decidesOn: 'bar', ...details });
const drawingLabels = (details: Details = {}) => aFunction({ name: 'draw', decidesOn: 'label', ...details });

const codeOfEachKind = (details: Details) => [topLevelCode(details), aTemplate(details), aFunction(details)];

const taking = (before: Code[], after: Code[]): Change => ({ before, after });
const adding = (...added: Code[]): Change => taking([], added);

const describedAs = (...lines: string[]) => ['## Why', 'Bars overlap.', ...lines, 'Closes nothing.'].join('\r\n');
const WITHOUT_REASONS = describedAs();

const reasonFor = (code: Code, because = 'Each bar shape is one flat case.') => writtenReason(code, because);

const verdictOn = (change: Change, description = WITHOUT_REASONS) => rule.judge(change, description).verdict;
const reasonsAskedOf = (change: Change, description = WITHOUT_REASONS) => rule.judge(change, description).asksFor;

const aPullRequest = (change: Change) => command.pullRequestMaking(change);
const afterMainMovesTo = (codebase: Code[], pullRequest: PullRequest) => command.moveMainTo(codebase, pullRequest);
const aPullRequestWithBrokenCode = (file = 'src/bars.ts') => pullRequestRepository.rewriting({}, { [file]: 'function drawBars( {' });
const aPullRequestChanging = pullRequestRepository.changing;
const aPullRequestWithUnreadableChanges = pullRequestRepository.withUnreadableChanges;
const aPullRequestWithALargeFile = () => pullRequestRepository.rewriting({}, { 'src/shapes.ts': `// ${'x'.repeat(2 * 1024 * 1024)}\n` });
const resultOf = (pullRequest: PullRequest, description = WITHOUT_REASONS) => command.run(pullRequest, description).verdict;
const explanationOf = (pullRequest: PullRequest) => command.run(pullRequest, WITHOUT_REASONS).explanation;
const filesReportedAsRisenIn = (pullRequest: PullRequest) => command.run(pullRequest, WITHOUT_REASONS).risenFiles;
const codeReportedAsRisenIn = (pullRequest: PullRequest, description = WITHOUT_REASONS) => command.run(pullRequest, description).risenCode;
const riseOf = (code: Code, { from }: { from: number }): Rise => ({ of: `${code.file} ${labelOf(code)}`, from, to: code.complexity });
const reasonsAskedByTheCheckOn = (pullRequest: PullRequest) => command.run(pullRequest, WITHOUT_REASONS).asksFor.sort();

// ---- Specifications ----

describe('Rise in complexity', () => {
  it('should be refused, even when the code stays below the limit', () => {
    expect(verdictOn(taking([aFunction({ complexity: 1 })], [aFunction({ complexity: 2 })]))).toBe('refused');
  });

  it('should be accepted when its reason is in the description', () => {
    const risen = aFunction({ complexity: 2 });

    expect(verdictOn(taking([aFunction({ complexity: 1 })], [risen]), describedAs(reasonFor(risen)))).toBe('accepted');
  });
});

describe('Complexity limit', () => {
  it('should accept new code at the limit', () => {
    expect(verdictOn(adding(aFunction({ complexity: LIMIT })))).toBe('accepted');
  });

  it('should refuse new code over the limit', () => {
    expect(verdictOn(adding(aFunction({ complexity: LIMIT + 1 })))).toBe('refused');
  });

  it('should refuse a rise that takes code over the limit', () => {
    expect(verdictOn(taking([aFunction({ complexity: LIMIT })], [aFunction({ complexity: LIMIT + 1 })]))).toBe('refused');
  });

  it('should refuse a rise in code that was already over the limit', () => {
    expect(verdictOn(taking([aFunction({ complexity: LIMIT + 5 })], [aFunction({ complexity: LIMIT + 6 })]))).toBe('refused');
  });

  it('should accept a fall that still leaves code over the limit', () => {
    expect(verdictOn(taking([aFunction({ complexity: LIMIT + 5 })], [aFunction({ complexity: LIMIT + 4 })]))).toBe('accepted');
  });

  it('should accept a change to code over the limit that leaves it as complex', () => {
    const tangled = aFunction({ complexity: LIMIT + 5 });

    expect(verdictOn(taking([tangled], [{ ...tangled, decidesOn: 'visible' }]))).toBe('accepted');
  });

  it('should accept an unchanged function over the limit when its namesake in the same file changes', () => {
    const tangled = drawingBars({ complexity: LIMIT + 5 });

    expect(verdictOn(taking([tangled, drawingLabels()], [tangled, drawingLabels({ complexity: 2 })]))).toBe('accepted');
  });

  it('should refuse a changed function over the limit that has a namesake in the same file, even when it got simpler', () => {
    const before = [drawingBars({ complexity: LIMIT + 5 }), drawingLabels()];
    const after = [drawingBars({ complexity: LIMIT + 4 }), drawingLabels()];

    expect(verdictOn(taking(before, after))).toBe('refused');
  });

  it('should refuse a second copy of a function over the limit in the same file', () => {
    const tangled = drawingBars({ complexity: LIMIT + 5 });

    expect(verdictOn(taking([tangled], [tangled, tangled]))).toBe('refused');
  });

  it('should not let a removed function make up for its namesake in the same file', () => {
    const before = [drawingBars({ complexity: LIMIT + 5 }), drawingLabels()];
    const after = [drawingLabels({ complexity: LIMIT + 1 })];

    expect(verdictOn(taking(before, after))).toBe('refused');
  });

  it('should not let a function over the limit make room for a new namesake in the same file', () => {
    const before = [drawingBars({ complexity: LIMIT + 5 })];
    const after = [drawingBars({ complexity: LIMIT }), drawingLabels({ complexity: LIMIT + 1 })];

    expect(verdictOn(taking(before, after))).toBe('refused');
  });

  it.each([
    ['moves to another file', { file: 'src/shapes.ts' }],
    ['gets another name', { name: 'drawShapes' }],
  ])('should refuse code over the limit that %s, even as it is', (_change, difference) => {
    const tangled = aFunction({ complexity: LIMIT + 5 });

    expect(verdictOn(taking([tangled], [{ ...tangled, ...difference }]))).toBe('refused');
  });

  it('should not let code made simpler in one file make up for its namesake in another', () => {
    const barsAndLabelsAt = (bars: number, labels: number) => [
      aFunction({ file: 'src/bars.ts', name: 'draw', complexity: bars }),
      aFunction({ file: 'src/labels.ts', name: 'draw', complexity: labels }),
    ];

    expect(verdictOn(taking(barsAndLabelsAt(LIMIT + 5, 1), barsAndLabelsAt(1, LIMIT + 5)))).toBe('refused');
  });
});

describe('Written reason for complexity', () => {
  it.each([
    ['a function', aFunction],
    ['a Svelte template', aTemplate],
    ["a file's top-level code", topLevelCode],
  ])('should let %s go over the limit', (_kind, code) => {
    const tangled = code({ complexity: LIMIT + 1 });

    expect(verdictOn(adding(tangled), describedAs(reasonFor(tangled)))).toBe('accepted');
  });

  it('should not count when it is left blank', () => {
    const tangled = aFunction({ complexity: LIMIT + 1 });

    expect(verdictOn(adding(tangled), describedAs(reasonFor(tangled, '  ')))).toBe('refused');
  });

  it.each([
    ['a lower complexity', { complexity: LIMIT + 1 }],
    ['another function', { name: 'drawLabels' }],
    ['another file', { file: 'src/labels.ts' }],
  ])('should not count when it was given for %s', (_other, difference) => {
    const tangled = aFunction({ complexity: LIMIT + 2 });

    expect(verdictOn(adding(tangled), describedAs(reasonFor({ ...tangled, ...difference })))).toBe('refused');
  });

  it('should not count when it was given for a file whose name differs only in its spaces', () => {
    const tangled = aFunction({ file: 'src/my  bars.ts', complexity: LIMIT + 1 });

    expect(verdictOn(adding(tangled), describedAs(reasonFor({ ...tangled, file: 'src/my bars.ts' })))).toBe('refused');
  });

  it.each([
    ['a function', { name: 'draw\nbars' }, { name: 'draw bars' }],
    ['a file', { file: 'src/my\nbars.ts' }, { file: 'src/my bars.ts' }],
  ])('should count for %s whose name has a line break in it', (_what, name, nameOnOneLine) => {
    const tangled = aFunction({ ...name, complexity: LIMIT + 1 });

    expect(verdictOn(adding(tangled), describedAs(reasonFor({ ...tangled, ...nameOnOneLine })))).toBe('accepted');
  });

  it('should be asked for once for each function, when two share a name and a complexity', () => {
    const tangled = aFunction({ name: 'draw', complexity: LIMIT + 1 });

    expect(reasonsAskedOf(adding(tangled, tangled), describedAs(reasonFor(tangled)))).toEqual([reasonFor(tangled, '')]);
  });

  it('should be asked for only where one is still missing', () => {
    const explained = aFunction({ name: 'drawBars', complexity: LIMIT + 1 });
    const unexplained = aFunction({ name: 'drawLabels', complexity: LIMIT + 2 });
    const simple = aFunction({ name: 'drawGrid' });

    expect(reasonsAskedOf(adding(explained, unexplained, simple), describedAs(reasonFor(explained)))).toEqual([reasonFor(unexplained, '')]);
  });
});

describe('Complexity check of a pull request', () => {
  beforeEach(() => pullRequestRepository.start());
  afterEach(() => pullRequestRepository.remove());

  it('should hold functions, Svelte templates and top-level code to the limit', () => {
    const atTheLimit = codeOfEachKind({ complexity: LIMIT });
    const overTheLimit = codeOfEachKind({ complexity: LIMIT + 1 });

    expect(reasonsAskedByTheCheckOn(aPullRequest(taking(atTheLimit, overTheLimit)))).toEqual(
      overTheLimit.map((code) => reasonFor(code, '')),
    );
  });

  it('should ask a reason for a rise below the limit in functions, Svelte templates and top-level code', () => {
    const before = codeOfEachKind({ complexity: 1 });
    const after = codeOfEachKind({ complexity: 2 });

    expect(reasonsAskedByTheCheckOn(aPullRequest(taking(before, after)))).toEqual(after.map((code) => reasonFor(code, '')));
  });

  it('should judge a function that makes a decision together with the function inside it', () => {
    const inner = aFunction({ name: 'drawEdge', complexity: LIMIT + 1 });
    const outer = aFunction({ name: 'drawBars', complexity: 1, inner });

    expect(reasonsAskedByTheCheckOn(aPullRequest(adding(outer)))).toEqual([reasonFor({ ...outer, complexity: LIMIT + 2 }, '')]);
  });

  it('should judge a function on its own when the one around it makes no decision', () => {
    const inner = aFunction({ name: 'drawEdge', complexity: LIMIT + 1 });
    const outer = aFunction({ name: 'drawBars', complexity: 0, inner });

    expect(reasonsAskedByTheCheckOn(aPullRequest(adding(outer)))).toEqual([reasonFor(inner, '')]);
  });

  it('should accept a change elsewhere in a file with code over the limit', () => {
    const tangled = aTemplate({ complexity: LIMIT + 5 });
    const simple = aFunction({ file: tangled.file, name: 'drawLabels' });

    expect(resultOf(aPullRequest(taking([tangled], [tangled, simple])))).toBe('accepted');
  });

  it('should accept functions of one name in one file that only change places', () => {
    const bars = drawingBars({ complexity: LIMIT + 5 });
    const labels = drawingLabels({ complexity: LIMIT + 1 });

    expect(resultOf(aPullRequest(taking([bars, labels], [labels, bars])))).toBe('accepted');
  });

  it('should accept a function with a namesake in the same file when only the code beside it changes', () => {
    const tangled = drawingBars({ complexity: LIMIT + 5 });
    const before = [{ ...tangled, besideIt: 'red' }, drawingLabels()];
    const after = [{ ...tangled, besideIt: 'blue' }, drawingLabels()];

    expect(resultOf(aPullRequest(taking(before, after)))).toBe('accepted');
  });

  it('should not let a function made simpler make up for its namesake in the same file', () => {
    const before = [drawingBars({ complexity: LIMIT + 5 }), drawingLabels()];
    const after = [drawingBars(), drawingLabels({ complexity: LIMIT + 5 })];

    expect(resultOf(aPullRequest(taking(before, after)))).toBe('refused');
  });

  it('should not blame a pull request for what main has changed since', () => {
    const tangled = aFunction({ complexity: LIMIT + 5 });
    const pullRequest = aPullRequest(taking([tangled], [tangled, aFunction({ name: 'drawLabels' })]));

    expect(resultOf(afterMainMovesTo([aFunction({ complexity: 1 })], pullRequest))).toBe('accepted');
  });

  it('should accept code over the limit whose reason is in the description', () => {
    const tangled = aFunction({ complexity: LIMIT + 1 });

    expect(resultOf(aPullRequest(adding(tangled)), describedAs(reasonFor(tangled)))).toBe('accepted');
  });

  it('should hold every code file to the limit, whatever its type and wherever it is', () => {
    const files = ['a-new-folder/bars.js', 'src/bars.cjs', 'src/bars.mts', 'src/bars.tsx', 'version-bump.mjs'];
    const tangled = files.map((file) => aFunction({ file, complexity: LIMIT + 1 }));

    expect(reasonsAskedByTheCheckOn(aPullRequest(adding(...tangled)))).toEqual(tangled.map((code) => reasonFor(code, '')));
  });

  it('should accept a simple file, however large it is', () => {
    expect(resultOf(aPullRequestWithALargeFile())).toBe('accepted');
  });

  it('should accept the removal of code over the limit', () => {
    expect(resultOf(aPullRequest(taking([aFunction({ complexity: LIMIT + 5 })], [])))).toBe('accepted');
  });

  it('should leave the complexity of tests to their own review', () => {
    const tests = ['test/specs/helpers/barsDsl.ts', 'src/render/bars.test.ts'];
    const tangled = tests.map((file) => aFunction({ file, complexity: LIMIT + 1 }));

    expect(resultOf(aPullRequest(adding(...tangled)))).toBe('accepted');
  });

  it('should accept changes to files that are not code', () => {
    expect(resultOf(aPullRequestChanging('docs/conventions/testing.md', 'styles.css', 'scripts/helper.sh'))).toBe('accepted');
  });

  it('should say how complex the code was before', () => {
    const pullRequest = aPullRequest(taking([aFunction({ complexity: LIMIT + 5 })], [aFunction({ complexity: LIMIT + 6 })]));

    expect(explanationOf(pullRequest)).toContain(`was ${LIMIT + 5}`);
  });

  it('should refuse a pull request with code that cannot be read', () => {
    expect(resultOf(aPullRequestWithBrokenCode())).toBe('refused as unreadable');
  });

  it('should say which file cannot be read', () => {
    expect(explanationOf(aPullRequestWithBrokenCode('src/labels.ts'))).toContain('src/labels.ts');
  });

  it('should refuse a pull request whose changes cannot be read', () => {
    expect(resultOf(aPullRequestWithUnreadableChanges())).toBe('refused as unreadable');
  });
});

describe('Complexity report of a pull request', () => {
  beforeEach(() => pullRequestRepository.start());
  afterEach(() => pullRequestRepository.remove());

  it('should name each file that rose, whatever kind of code rose in it', () => {
    const before = codeOfEachKind({ complexity: 1 });
    const after = codeOfEachKind({ complexity: 3 });

    expect(filesReportedAsRisenIn(aPullRequest(taking(before, after)))).toEqual(after.map(({ file }) => ({ of: file, from: 1, to: 3 })));
  });

  it('should add up all the code in a file', () => {
    const before = [aFunction({ name: 'drawBars', complexity: 2 })];
    const after = [aFunction({ name: 'drawBars', complexity: 1 }), aFunction({ name: 'drawLabels', complexity: 3 })];

    expect(filesReportedAsRisenIn(aPullRequest(taking(before, after)))).toEqual([{ of: 'src/bars.ts', from: 2, to: 4 }]);
  });

  it.each([
    ['is as complex as before', 2],
    ['got simpler', 1],
  ])('should not name a file that %s', (_change, complexity) => {
    const pullRequest = aPullRequest(taking([aFunction({ complexity: 2 })], [aFunction({ complexity, decidesOn: 'visible' })]));

    expect(filesReportedAsRisenIn(pullRequest)).toEqual([]);
  });

  it('should not name a new file', () => {
    expect(filesReportedAsRisenIn(aPullRequest(adding(aFunction())))).toEqual([]);
  });

  it('should name the code that rose, also when its reason is in the description', () => {
    const risen = aFunction({ complexity: 3 });
    const pullRequest = aPullRequest(taking([aFunction({ complexity: 1 })], [risen]));

    expect(codeReportedAsRisenIn(pullRequest, describedAs(reasonFor(risen)))).toEqual([riseOf(risen, { from: 1 })]);
  });

  it('should not name new code as risen, even over the limit', () => {
    expect(codeReportedAsRisenIn(aPullRequest(adding(aFunction({ complexity: LIMIT + 1 }))))).toEqual([]);
  });
});

// ---- Protocol drivers ----

const labelOf = ({ kind, name }: Code) => (kind === 'function' ? `\`${name}\`` : kind);

function writtenReason(code: Code, because: string): string {
  return `- \`${code.file}\` ${labelOf(code)}: complexity ${code.complexity}; reason: ${because}`;
}

/** Asks the rule itself, with the complexity given, so a spec takes no time. */
const rule = {
  judge({ before, after }: Change, description: string): { verdict: Verdict; asksFor: string[] } {
    const scored = (codebase: Code[]) =>
      codebase.map((code) => ({ file: code.file, name: labelOf(code), score: code.complexity, source: sourceOf[code.kind](code) }));
    const unexplained = unexplainedRises({ before: scored(before), after: scored(after) }, description);
    return { verdict: unexplained.length > 0 ? 'refused' : 'accepted', asksFor: unexplained.map(reasonLineOf) };
  },
};

/** Each adds exactly one to a score. An `if` would add two in an inner function, so that one gets `&&`. */
const decisions = (count: number, about: string) => `if (${about}) go();\n`.repeat(count);
const innerDecisions = (count: number, about: string) => `go(${about} && steady);\n`.repeat(count);

const isTyped = (file: string) => /\.([cm]?tsx?|svelte)$/.test(file);
const functionOf = ({ file, name }: Code, body: string) => `function ${name}()${isTyped(file) ? ': void' : ''} {\n${body}}`;
const innerFunctionOf = (inner?: Code) => (inner ? functionOf(inner, innerDecisions(inner.complexity, inner.decidesOn)) : '');

const sourceOf: Record<Kind, (code: Code) => string> = {
  function: (code) => functionOf(code, decisions(code.complexity, code.decidesOn) + innerFunctionOf(code.inner)),
  'top-level code': ({ complexity, decidesOn }) => decisions(complexity, decidesOn),
  template: ({ complexity, decidesOn }) => `{#if ${decidesOn}}<p>Ready</p>{/if}\n`.repeat(complexity),
};

const sharingItsLines = (source: string, besideIt?: string) =>
  besideIt ? `const fill = '${besideIt}'; ${source} const edge = '${besideIt}';` : source;

const riseIn = (line: string): Rise | undefined => {
  const [, of, to, from] = /^(.+): (\d+), was (\d+)$/.exec(line) ?? [];
  return of === undefined ? undefined : { of, from: Number(from), to: Number(to) };
};

/** The rises listed under a heading that counts them, as in `Files that rose: 2`. */
function risesUnder(heading: string, output: string): Rise[] {
  const [, report = ''] = output.split(`${heading}: `);
  const [count, ...linesBelow] = report.split('\n');
  const rises = linesBelow.map(riseIn);
  const listed = rises.slice(0, rises.indexOf(undefined)).filter((rise) => rise !== undefined);
  if (String(listed.length) !== count) throw new Error(`the check does not list what it counts under "${heading}": ${output}`);
  return listed;
}

/** Runs the check as CI does, on real code in a real repository, so it scores the code itself. */
const command = {
  pullRequestMaking: ({ before, after }: Change): PullRequest =>
    pullRequestRepository.rewriting(command.sourcesOf(before), command.sourcesOf(after)),
  moveMainTo: (codebase: Code[], pullRequest: PullRequest): PullRequest =>
    pullRequestRepository.behindMain(pullRequest, command.sourcesOf(codebase)),
  sourcesOf(codebase: Code[]): Record<string, string> {
    const files = [...new Set(codebase.map(({ file }) => file))];
    return Object.fromEntries(files.map((file) => [file, command.fileOf(file, codebase.filter((code) => code.file === file))]));
  },
  fileOf(file: string, contents: Code[]): string {
    const markup = contents.filter(({ kind }) => kind === 'template').map((code) => sourceOf.template(code));
    const script = contents.filter(({ kind }) => kind !== 'template').map((code) => sharingItsLines(sourceOf[code.kind](code), code.besideIt));
    return file.endsWith('.svelte') ? ['<script lang="ts">', ...script, '</script>', ...markup].join('\n') : script.join('\n');
  },
  run(pullRequest: PullRequest, description: string) {
    const { status, output } = pullRequestRepository.runCheck('scripts/check-complexity.mjs', pullRequest, {
      PR_DESCRIPTION: description,
    });
    const refused = status !== 0;
    const asksFor = output.split('\n').filter((line) => line.startsWith('- `'));
    const saysItRefuses = output.includes('::error::') || asksFor.length > 0;
    if (refused !== saysItRefuses) throw new Error(`the check ended with ${status}, which is not what it says: ${output}`);
    const refusal = asksFor.length > 0 ? 'refused' : 'refused as unreadable';
    const verdict: Verdict = refused ? refusal : 'accepted';
    return {
      verdict,
      asksFor,
      explanation: output,
      get risenFiles() { return risesUnder('Files that rose in complexity', output); },
      get risenCode() { return risesUnder('Code that rose in complexity', output); },
    };
  },
};
