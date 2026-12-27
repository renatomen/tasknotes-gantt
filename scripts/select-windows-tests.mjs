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
import { appendFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { everyChangedPath } from './changedPaths.mjs';

const REVIEW_SUITE = 'test/unit/crossModelPeerReview.test.ts';

const CANNOT_REACH_THE_SUITE = [
  /^(src|docs|website)\//,
  /^test\/(specs|vaults|perf|probe)\//,
  /^test\/.+\.test\.ts$/,
];

const LEAVE_SUITE_OUT = `--testPathIgnorePatterns ${REVIEW_SUITE}$`;

const cannotReachTheSuite = (path) => path !== REVIEW_SUITE && CANNOT_REACH_THE_SUITE.some((rule) => rule.test(path));

function selectJestArgs(range) {
  if (!everyChangedPath(range, cannotReachTheSuite)) return '';
  console.log(`::notice::Leaving ${REVIEW_SUITE} out on Windows: no changed path reaches it. The Linux coverage job runs it.`);
  return LEAVE_SUITE_OUT;
}

const { values } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
appendFileSync(process.env.GITHUB_OUTPUT, `jest_args=${selectJestArgs(values)}\n`);
