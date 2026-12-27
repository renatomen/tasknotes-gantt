#!/usr/bin/env node
/**
 * Refuses a test file that is added or changed without an ATDD record, which is
 * exactly this line, one per file:
 *
 *   - `test/unit/bars.test.ts`: atdd-build: used; atdd-review: clean
 *
 * On a pull request, the description has to hold the records:
 *
 *   PR_DESCRIPTION=<text> node scripts/check-atdd-record.mjs --base <sha> --head <sha>
 *
 * Before a push there is no description yet, so each test is recorded in the
 * message of the commit that last changed it:
 *
 *   node scripts/check-atdd-record.mjs --pushed    # reads the refs git gives the pre-push hook
 *
 * With nothing on stdin, `--pushed` checks HEAD, for a run by hand.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { recordOf, testsLackingARecord } from './atddRecord.mjs';
import { messageOfLastChange } from './changedPaths.mjs';
import { parsePushedRefLines } from './check-review-receipts.mjs';

const MAIN = 'refs/remotes/origin/main';

function pushedCommits() {
  const refLines = process.stdin.isTTY ? '' : readFileSync(0, 'utf8');
  if (refLines.trim() === '') return ['HEAD'];
  const { shas, invalid } = parsePushedRefLines(refLines);
  if (invalid.length > 0) throw new Error('git named a pushed ref in a form this script does not know');
  return shas;
}

/** A record holds until the test is changed again, so an earlier commit's never covers a later change. */
function lackingInPush() {
  return pushedCommits().flatMap((head) => {
    const range = { base: MAIN, head };
    return testsLackingARecord(range, (path) => messageOfLastChange(range, path));
  });
}

function lackingInPullRequest(range) {
  const description = process.env.PR_DESCRIPTION ?? '';
  return testsLackingARecord(range, () => description);
}

function refuse(reason, details = []) {
  console.log([`::error::${reason}`, ...details].join('\n'));
  process.exitCode = 1;
}

const { values } = parseArgs({
  options: { base: { type: 'string' }, head: { type: 'string' }, pushed: { type: 'boolean' } },
});
const recordedIn = values.pushed ? 'the message of the commit that last changes it' : 'the pull request description';
try {
  const lacking = values.pushed ? lackingInPush() : lackingInPullRequest(values);
  if (lacking.length > 0) {
    refuse(`Some of the tests added or changed have no ATDD record. Each needs one in ${recordedIn}.`, [
      'Once a test is written with the ATDD build skill and its ATDD review is clean, add its line there:',
      ...lacking.map(recordOf),
    ]);
  }
} catch (error) {
  refuse(`Could not read the changed files, so the ATDD record cannot be checked: ${error.message.split('\n')[0]}`);
}
