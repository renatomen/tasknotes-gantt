import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { throwawayRepository } from './throwawayRepository';

/** One commit of a branch: the files it changes and what its message says. */
export interface Commit {
  changes: string[];
  message: string;
}

export interface PushOutcome {
  accepted: boolean;
  output: string;
}

const REVIEWS = ['ce-code-review', 'cross-model-peer'] as const;
export type Review = (typeof REVIEWS)[number];

const RECEIPTS: Record<Review, unknown> = {
  'ce-code-review': '2026-01-01T00:00:00.000Z',
  'cross-model-peer': { at: '2026-01-01T00:00:00.000Z', family: 'codex', authors: ['claude'] },
};

/** How the checks say no, so that a crash is never taken for a refusal. */
const REFUSALS = ['::error::', 'missing clean review receipts'];

/** A throwaway clone with this repository's push hook, in which a spec makes branches and really pushes them. */
export const pushRepository = (() => {
  const { commit, git, isolatedEnv, pathTo, write } = throwawayRepository;
  const receiptsFile = () => pathTo('.git', 'review-receipts.json');

  const recordReviews = (sha: string, reviews: readonly Review[]) => {
    const store = JSON.parse(readFileSync(receiptsFile(), 'utf8')) as { receipts: Record<string, unknown> };
    store.receipts[sha] = Object.fromEntries(reviews.map((review) => [review, RECEIPTS[review]]));
    writeFileSync(receiptsFile(), JSON.stringify(store));
  };

  const run = (command: string, args: string[], { cwd = pathTo(), input = '' } = {}): PushOutcome => {
    const { status, stdout, stderr } = spawnSync(command, args, { cwd, env: isolatedEnv(), encoding: 'utf8', input });
    const output = stdout + stderr;
    if (status !== 0 && !REFUSALS.some((refusal) => output.includes(refusal))) throw new Error(`it failed without refusing: ${output}`);
    return { accepted: status === 0, output };
  };

  /** Main and a branch each edit their own part of a file, with lines between them, so git merges both edits by itself. */
  const edit = (path: string, part: 'main' | 'branch', text: string) => {
    const lines = existsSync(pathTo(path)) ? readFileSync(pathTo(path), 'utf8').split('\n') : ['', '1', '2', '3', '4', ''];
    lines[part === 'main' ? 0 : lines.length - 1] = text;
    write(path, lines.join('\n'));
  };

  const landOnMain = ({ changes, message }: Commit) => {
    git('checkout', '-q', 'main');
    const version = git('rev-list', '--count', 'main');
    changes.forEach((path) => edit(path, 'main', `main, version ${version}`));
    commit(message);
    git('push', '-q', '--no-verify', 'origin', 'main');
  };

  /** Husky starts the hook the same way: `sh -e`, from the top of the repository. */
  const installHook = () => {
    write('.git/hooks/pre-push', '#!/bin/sh\nexec sh -e .husky/pre-push "$@"\n');
    chmodSync(pathTo('.git/hooks/pre-push'), 0o755);
  };

  return {
    start() {
      throwawayRepository.start();
      cpSync(resolve('.husky/pre-push'), pathTo('.husky/pre-push'));
      cpSync(resolve('scripts'), pathTo('scripts'), { recursive: true });
      installHook();
      writeFileSync(receiptsFile(), JSON.stringify({ receipts: {} }));
      commit();
      git('branch', '-M', 'main');
      git('init', '-q', '--bare', '.git/remote.git');
      git('remote', 'add', 'origin', '.git/remote.git');
      git('push', '-q', '--no-verify', 'origin', 'main');
    },
    remove: throwawayRepository.remove,
    /** A branch off main, checked out, with these commits; its last one has these reviews. */
    branch(name: string, commits: Commit[], reviews: readonly Review[] = REVIEWS): string {
      git('checkout', '-q', '-b', name, 'main');
      commits.forEach(({ changes, message }, position) => {
        changes.forEach((path) => edit(path, 'branch', `${name}, version ${position + 1}`));
        commit(message);
      });
      recordReviews(git('rev-parse', 'HEAD'), reviews);
      return name;
    },
    landOnMain,
    /** Commits, on the checked-out branch, the file as main has it. */
    restoreFromMain(path: string) {
      git('checkout', '-q', 'main', '--', path);
      commit();
      recordReviews(git('rev-parse', 'HEAD'), REVIEWS);
    },
    /** Lands a commit on the remote's main, then merges that main into the checked-out branch, by hand when it edits a file too or keeps the branch's whole version of one. */
    mergeMainAfter(landed: Commit, { editing, keeping }: { editing?: string; keeping?: string } = {}) {
      const branch = git('branch', '--show-current');
      landOnMain(landed);
      git('checkout', '-q', branch);
      git('merge', '-q', '--no-verify', '--no-commit', 'main');
      if (editing !== undefined) edit(editing, 'branch', 'edited in the merge');
      if (keeping !== undefined) git('checkout', '-q', branch, '--', keeping);
      commit("Merge branch 'main'");
      recordReviews(git('rev-parse', 'HEAD'), REVIEWS);
    },
    /** Gives the checked-out branch's last commit another message that git shows on this machine only: a push sends the original. */
    showLocally(message: string) {
      const shown = git('commit-tree', 'HEAD^{tree}', '-p', 'HEAD^', '-m', message);
      git('replace', 'HEAD', shown);
    },
    publishWithoutChecks: (branch: string) => git('push', '-q', '--no-verify', 'origin', branch),
    forgetMain: () => git('update-ref', '-d', 'refs/remotes/origin/main'),
    replaceTrendReport: ({ say = 'nothing grew', fail = false }: { say?: string; fail?: boolean }) =>
      write('scripts/maintainability-trend.mjs', `console.log(${JSON.stringify(say)});\nprocess.exitCode = ${fail ? 1 : 0};\n`),
    push: (...branches: string[]): PushOutcome => run('git', ['push', 'origin', ...branches]),
    pushRemovalOf: (branch: string): PushOutcome => run('git', ['push', 'origin', '--delete', branch]),
    root: () => pathTo(),
    /** A command line that an agent runs while its shell is outside the repository. */
    runFromElsewhere: (commandLine: string): PushOutcome => run('bash', ['-c', commandLine], { cwd: tmpdir() }),
    /** The ATDD check as an author starts it by hand, before the reviews. */
    checkByHand: (refs = ''): PushOutcome => run(process.execPath, ['scripts/check-atdd-record.mjs', '--pushed'], { input: refs }),
  };
})();
