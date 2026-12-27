/**
 * Reads what a pull request or a push changes, for the scripts that decide by it
 * which tests to run or what to ask of the change.
 *
 * @module scripts/changedPaths
 */
import { execFileSync } from 'node:child_process';

/**
 * Reads what a push sends: `git replace` shows other content on one machine only.
 * Without a limit of its own, Node stops at 1 MB, which a changed file may exceed.
 */
const git = (...args) =>
  execFileSync('git', ['--no-replace-objects', ...args], { encoding: 'utf8', stdio: 'pipe', maxBuffer: Infinity });

/**
 * Both sides of a rename are listed, so a file moved out of reach still counts.
 * A rename on the base branch shows only once the pull request is up to date,
 * which GitHub requires here before a merge.
 */
function changedPaths({ base, head }, ...filter) {
  return git('diff', '--name-only', '--no-renames', '-z', ...filter, `${base}...${head}`).split('\0').filter(Boolean);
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

const contentsAt = (commit, paths) => paths.map((path) => ({ path, content: git('show', `${commit}:${path}`) }));

/**
 * The changed files that pass `rule`, as they were where the range branched off
 * and as they are at its head. An added file is only in `after`, a removed one
 * only in `before`. Throws when the changes cannot be read.
 * @param {{base:string, head:string}} range
 * @param {(path:string) => boolean} rule
 * @returns {{before:{path:string, content:string}[], after:{path:string, content:string}[]}}
 */
export function changedContents(range, rule) {
  const branchPoint = git('merge-base', range.base, range.head).trim();
  return {
    before: contentsAt(branchPoint, changedPaths(range, '--diff-filter=a').filter(rule)),
    after: contentsAt(range.head, pathsAddedOrChanged(range).filter(rule)),
  };
}

/**
 * The message of the range's last commit that changed `path`. A merge counts only
 * when it was edited beyond what git merges by itself: `--remerge-diff` shows that
 * edit alone, and the filter drops a commit with nothing to show.
 * @param {{base:string, head:string}} range
 * @param {string} path
 * @returns {string}
 */
export function messageOfLastChange({ base, head }, path) {
  const editsOnly = ['--remerge-diff', '--diff-filter=AMDT', '--name-only'];
  const shown = git('log', '-1', ...editsOnly, '--format=%B%x00', `${base}..${head}`, '--', `:(top,literal)${path}`);
  return shown.split('\0')[0];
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
