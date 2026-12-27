import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';

/**
 * The Windows CI job leaves out the peer-review wrapper's suite, which takes
 * minutes there, when a pull request cannot affect it. The Linux coverage job
 * still runs it on every pull request.
 */

jest.setTimeout(60_000);

// ---- DSL ----

const REVIEW_SUITE = 'test/unit/crossModelPeerReview.test.ts';

const pullRequestChanging = (...paths: string[]) => driver.commitChanges(paths);
const pullRequestMoving = (from: string, to: string) => driver.commitMove(from, to);
const pullRequestWithUnreadableChanges = () => ({ base: 'f'.repeat(40), head: 'HEAD' });

/** The tests the Windows job would not run for a pull request, out of every test there is. */
const testsLeftOutOf = (pullRequest: Range) => {
  const run = driver.testsRunWith(driver.selectFor(pullRequest));
  return driver.testsRunWith([]).filter((test) => !run.includes(test));
};

// ---- Specifications ----

describe('Windows CI test selection', () => {
  beforeEach(() => driver.startRepository());
  afterEach(() => driver.removeRepository());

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

interface Range {
  base: string;
  head: string;
}

const driver = (() => {
  const selector = resolve('scripts/select-windows-tests.mjs');
  const jestBin = join(dirname(createRequire(resolve('package.json')).resolve('jest/package.json')), 'bin/jest.js');
  const listed = new Map<string, string[]>();
  let root = '';

  /** A git hook's variables and the developer's git settings would redirect or alter the repository under test. */
  const isolatedEnv = () => ({
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_'))),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(root, '.git', 'no-developer-config'),
  });

  const git = (...args: string[]): string =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: root,
      env: isolatedEnv(),
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();

  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };

  const commit = (): string => {
    git('add', '-A');
    git('commit', '-q', '--no-verify', '--allow-empty', '-m', 'change');
    return git('rev-parse', 'HEAD');
  };

  const commitRange = (change: () => void): Range => {
    const base = commit();
    change();
    return { base, head: commit() };
  };

  return {
    startRepository() {
      root = mkdtempSync(join(tmpdir(), 'windows-selection-'));
      git('init', '-q');
      write('scripts/helper.sh', 'echo helper\n');
    },
    removeRepository() {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    },
    commitChanges: (paths: string[]): Range => commitRange(() => paths.forEach((path) => write(path, `changed ${path}\n`))),
    commitMove: (from: string, to: string): Range =>
      commitRange(() => {
        mkdirSync(dirname(join(root, to)), { recursive: true });
        git('mv', from, to);
      }),
    /** The extra test runner arguments the CI step would pass for this range. */
    selectFor({ base, head }: Range): string[] {
      const output = join(root, '.git', 'step-output');
      writeFileSync(output, '');
      execFileSync(process.execPath, [selector, '--base', base, '--head', head], {
        cwd: root,
        env: { ...isolatedEnv(), GITHUB_OUTPUT: output },
        stdio: 'pipe',
      });
      const line = /^jest_args=(.*)$/m.exec(readFileSync(output, 'utf8'));
      if (!line) throw new Error('the selection step wrote no jest_args output');
      return (line[1] as string).split(' ').filter(Boolean);
    },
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
