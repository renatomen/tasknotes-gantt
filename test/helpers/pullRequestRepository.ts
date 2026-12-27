import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { throwawayRepository } from './throwawayRepository';

/** The commits a pull request spans, as CI hands them to the scripts that decide which tests run. */
export interface PullRequest {
  base: string;
  head: string;
}

/** A throwaway git repository in which a spec makes pull requests and runs a CI decision script on them. */
export const pullRequestRepository = (() => {
  const { commit, git, isolatedEnv, pathTo, write } = throwawayRepository;

  /** How CI starts a script on a pull request. */
  const invocation = (script: string, { base, head }: PullRequest): string[] => [resolve(script), '--base', base, '--head', head];

  const writeAll = (contents: Record<string, string>): void =>
    Object.entries(contents).forEach(([path, content]) => write(path, content));

  const pullRequestWith = (change: () => void): PullRequest => {
    const base = commit();
    change();
    return { base, head: commit() };
  };

  /** Takes the files from the contents in `before` to those in `after`; a file only in `before` is removed. */
  const rewriting = (before: Record<string, string>, after: Record<string, string>): PullRequest => {
    writeAll(before);
    return pullRequestWith(() => {
      Object.keys(before).forEach((path) => rmSync(pathTo(path)));
      writeAll(after);
    });
  };

  return {
    start() {
      throwawayRepository.start();
      write('scripts/helper.sh', 'echo helper\n');
    },
    remove: throwawayRepository.remove,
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
        mkdirSync(dirname(pathTo(to)), { recursive: true });
        git('mv', from, to);
      }),
    /** Changes a file that the base already has. */
    editing: (path: string): PullRequest => rewriting({ [path]: 'as it was\n' }, { [path]: `changed ${path}\n` }),
    removing: (path: string): PullRequest => rewriting({ [path]: 'about to go\n' }, {}),
    rewriting,
    /** The same pull request once main has moved on, with changes of its own that the branch doesn't have. */
    behindMain({ base, head }: PullRequest, changedOnMain: Record<string, string>): PullRequest {
      git('checkout', '-q', '--detach', base);
      writeAll(changedOnMain);
      return { base: commit(), head };
    },
    withUnreadableChanges: (): PullRequest => ({ base: 'f'.repeat(40), head: 'HEAD' }),
    /** The value a CI decision script hands to the workflow under `name`. */
    decisionOf(script: string, name: string, pullRequest: PullRequest): string {
      const output = pathTo('.git', 'step-output');
      writeFileSync(output, '');
      execFileSync(process.execPath, invocation(script, pullRequest), {
        cwd: pathTo(),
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
        cwd: pathTo(),
        env: { ...isolatedEnv(), ...env },
        encoding: 'utf8',
      });
      return { status, output: stdout + stderr };
    },
  };
})();
