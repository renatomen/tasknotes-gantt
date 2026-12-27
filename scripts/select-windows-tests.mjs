#!/usr/bin/env node
/**
 * Decides whether the Windows CI job may leave out the peer-review wrapper's
 * suite, which takes minutes there. The Linux coverage job always runs it.
 *
 *   node scripts/select-windows-tests.mjs --base <sha> --head <sha>
 *
 * Writes `jest_args` to $GITHUB_OUTPUT: empty runs every test. The suite is left
 * out only when every changed path is known not to reach it, so anything
 * unrecognised or unreadable runs it.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const REVIEW_SUITE = 'test/unit/crossModelPeerReview.test.ts';

const CANNOT_REACH_THE_SUITE = [
  /^(src|docs|website)\//,
  /^test\/(specs|vaults|perf|probe)\//,
  /^test\/.+\.test\.ts$/,
];

const LEAVE_SUITE_OUT = `--testPathIgnorePatterns ${REVIEW_SUITE}$`;

const cannotReachTheSuite = (path) => path !== REVIEW_SUITE && CANNOT_REACH_THE_SUITE.some((rule) => rule.test(path));

/** Both sides of a rename are listed, so a file moved out of reach still counts. */
function changedPaths(base, head) {
  const names = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', `${base}...${head}`], {
    encoding: 'utf8',
    stdio: 'pipe',
  });
  return names.split('\0').filter(Boolean);
}

function selectJestArgs(base, head) {
  try {
    const paths = changedPaths(base, head);
    if (paths.length > 0 && paths.every(cannotReachTheSuite)) {
      console.log(`::notice::Leaving ${REVIEW_SUITE} out on Windows: no changed path reaches it. The Linux coverage job runs it.`);
      return LEAVE_SUITE_OUT;
    }
  } catch (error) {
    console.log(`::warning::Could not read the changed files, so every test runs: ${error.message.split('\n')[0]}`);
  }
  return '';
}

const { values } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
appendFileSync(process.env.GITHUB_OUTPUT, `jest_args=${selectJestArgs(values.base, values.head)}\n`);
