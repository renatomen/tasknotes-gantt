import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

/** The commits a pull request spans, as CI hands them to the scripts that decide which tests run. */
export interface PullRequest {
  base: string;
  head: string;
}

/** A throwaway git repository in which a spec makes pull requests and runs a CI decision script on them. */
export const pullRequestRepository = (() => {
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

  /** How CI starts a script on a pull request. */
  const invocation = (script: string, { base, head }: PullRequest): string[] => [resolve(script), '--base', base, '--head', head];

  const pullRequestWith = (change: () => void): PullRequest => {
    const base = commit();
    change();
    return { base, head: commit() };
  };

  return {
    start() {
      root = mkdtempSync(join(tmpdir(), 'pull-request-'));
      git('init', '-q');
      write('scripts/helper.sh', 'echo helper\n');
    },
    remove() {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    },
    changing: (...paths: string[]): PullRequest => pullRequestWith(() => paths.forEach((path) => write(path, `changed ${path}\n`))),
    /** One commit per path, in the order given. */
    changingInTurn(...paths: string[]): PullRequest {
      const base = commit();
      const commits = paths.map((path) => {
        write(path, `changed ${path}\n`);
        return commit();
      });
      return { base, head: commits.at(-1) ?? base };
    },
    moving: (from: string, to: string): PullRequest =>
      pullRequestWith(() => {
        mkdirSync(dirname(join(root, to)), { recursive: true });
        git('mv', from, to);
      }),
    /** Changes a file that the base already has. */
    editing(path: string): PullRequest {
      write(path, 'as it was\n');
      return pullRequestWith(() => write(path, `changed ${path}\n`));
    },
    removing(path: string): PullRequest {
      write(path, 'about to go\n');
      return pullRequestWith(() => rmSync(join(root, path)));
    },
    withUnreadableChanges: (): PullRequest => ({ base: 'f'.repeat(40), head: 'HEAD' }),
    /** The value a CI decision script hands to the workflow under `name`. */
    decisionOf(script: string, name: string, pullRequest: PullRequest): string {
      const output = join(root, '.git', 'step-output');
      writeFileSync(output, '');
      execFileSync(process.execPath, invocation(script, pullRequest), {
        cwd: root,
        env: { ...isolatedEnv(), GITHUB_OUTPUT: output },
        stdio: 'pipe',
      });
      const prefix = `${name}=`;
      const line = readFileSync(output, 'utf8').split('\n').find((written) => written.startsWith(prefix));
      if (line === undefined) throw new Error(`${script} wrote no ${name} output`);
      return line.slice(prefix.length);
    },
    /** How a CI check that passes or fails the pull request ended, and everything it printed. */
    runCheck(script: string, pullRequest: PullRequest, env: Record<string, string>): { status: number | null; output: string } {
      const { status, stdout, stderr } = spawnSync(process.execPath, invocation(script, pullRequest), {
        cwd: root,
        env: { ...isolatedEnv(), ...env },
        encoding: 'utf8',
      });
      return { status, output: stdout + stderr };
    },
  };
})();
