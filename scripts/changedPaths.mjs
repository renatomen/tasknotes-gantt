/**
 * Reads what a pull request changes, for the CI scripts that leave tests out
 * when no changed path can affect them.
 *
 * @module scripts/changedPaths
 */
import { execFileSync } from 'node:child_process';

/**
 * Both sides of a rename are listed, so a file moved out of reach still counts.
 * A rename on the base branch shows only once the pull request is up to date,
 * which GitHub requires here before a merge.
 */
function changedPaths({ base, head }) {
  const names = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', `${base}...${head}`], {
    encoding: 'utf8',
    stdio: 'pipe',
  });
  return names.split('\0').filter(Boolean);
}

/**
 * Whether every changed path passes `rule`. False when the changes cannot be
 * read or there are none, so a caller that leaves tests out only on true runs
 * them whenever it cannot tell.
 * @param {{base:string, head:string}} range
 * @param {(path:string) => boolean} rule
 * @returns {boolean}
 */
export function everyChangedPath(range, rule) {
  try {
    const paths = changedPaths(range);
    return paths.length > 0 && paths.every(rule);
  } catch (error) {
    console.log(`::warning::Could not read the changed files, so every test runs: ${error.message.split('\n')[0]}`);
    return false;
  }
}
