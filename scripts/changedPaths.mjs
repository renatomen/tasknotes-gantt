/**
 * Reads what a pull request changes, for the CI scripts that decide by it which
 * tests to run or what to ask of the pull request.
 *
 * @module scripts/changedPaths
 */
import { execFileSync } from 'node:child_process';

/**
 * Both sides of a rename are listed, so a file moved out of reach still counts.
 * A rename on the base branch shows only once the pull request is up to date,
 * which GitHub requires here before a merge.
 */
function changedPaths({ base, head }, ...filter) {
  const names = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', ...filter, `${base}...${head}`], {
    encoding: 'utf8',
    stdio: 'pipe',
  });
  return names.split('\0').filter(Boolean);
}

/**
 * The changed paths that still exist at the head: a removed file is left out.
 * Throws when the changes cannot be read.
 * @param {{base:string, head:string}} range
 * @returns {string[]}
 */
export function pathsAddedOrChanged(range) {
  return changedPaths(range, '--diff-filter=d');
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
