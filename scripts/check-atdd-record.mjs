#!/usr/bin/env node
/**
 * Fails a pull request whose description does not record, for every test file it
 * adds or changes, that the ATDD build skill was used and the ATDD review was clean.
 *
 *   PR_DESCRIPTION=<text> node scripts/check-atdd-record.mjs --base <sha> --head <sha>
 *
 * A record is exactly this line, one per file:
 *
 *   - `test/unit/bars.test.ts`: atdd-build: used; atdd-review: clean
 *
 * It proves that the record exists, not that the review was good.
 */
import { parseArgs } from 'node:util';
import { pathsAddedOrChanged } from './changedPaths.mjs';

const isTestData = (path) => path.startsWith('test/vaults/') || path.endsWith('.json');

/** Everything under test/ but its data, so a new kind of test is covered, and the unit tests Jest also finds elsewhere. */
const isTestFile = (path) => (path.startsWith('test/') && !isTestData(path)) || path.endsWith('.test.ts');

const recordOf = (path) => `- \`${path}\`: atdd-build: used; atdd-review: clean`;

/** Every line that records the file has to agree, so a clean one never hides a pending one. */
function isRecorded(path, lines) {
  const records = lines.filter((line) => line.startsWith(`- \`${path}\`: atdd-build:`));
  return records.length > 0 && records.every((line) => line === recordOf(path));
}

function testsLackingARecord(range, description) {
  const lines = description.split('\n').map((line) => line.trim());
  return pathsAddedOrChanged(range).filter((path) => isTestFile(path) && !isRecorded(path, lines));
}

function refuse(reason, details = []) {
  console.log([`::error::${reason}`, ...details].join('\n'));
  process.exitCode = 1;
}

const { values } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
try {
  const lacking = testsLackingARecord(values, process.env.PR_DESCRIPTION ?? '');
  if (lacking.length > 0) {
    refuse('The pull request description has no ATDD record for some of the tests it adds or changes.', [
      'Once each test is written with the ATDD build skill and its ATDD review is clean, add these lines to the description:',
      ...lacking.map(recordOf),
    ]);
  }
} catch (error) {
  refuse(`Could not read the changed files, so the ATDD record cannot be checked: ${error.message.split('\n')[0]}`);
}
