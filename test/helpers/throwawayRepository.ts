import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A git repository in the temporary folder, for specs of the scripts that read one. */
export const throwawayRepository = (() => {
  let root = '';

  const pathTo = (...parts: string[]): string => join(root, ...parts);

  /** A git hook's variables and the developer's git settings would redirect or alter the repository under test. */
  const isolatedEnv = () => ({
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_'))),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: pathTo('.git', 'no-developer-config'),
  });

  const git = (...args: string[]): string =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: root,
      env: isolatedEnv(),
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();

  return {
    pathTo,
    isolatedEnv,
    git,
    start() {
      root = mkdtempSync(join(tmpdir(), 'throwaway-repository-'));
      git('init', '-q');
    },
    remove() {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    },
    write(path: string, content: string) {
      mkdirSync(dirname(pathTo(path)), { recursive: true });
      writeFileSync(pathTo(path), content);
    },
    commit(message = 'change'): string {
      git('add', '-A');
      git('commit', '-q', '--no-verify', '--allow-empty', '-m', message);
      return git('rev-parse', 'HEAD');
    },
  };
})();
