/**
 * The ATDD record: the line that states, for one test file, that the ATDD build
 * skill was used and the ATDD review was clean.
 *
 * It proves that the record exists, not that the review was good.
 *
 * @module scripts/atddRecord
 */
import { pathsAddedOrChanged } from './changedPaths.mjs';

const isTestData = (path) => path.startsWith('test/vaults/') || path.endsWith('.json');

/** Everything under test/ but its data, so a new kind of test is covered, and the unit tests Jest also finds elsewhere. */
const isTestFile = (path) => (path.startsWith('test/') && !isTestData(path)) || path.endsWith('.test.ts');

/** The one accepted record of a test file, a line of its own. */
export const recordOf = (path) => `- \`${path}\`: atdd-build: used; atdd-review: clean`;

/** Every line that records the file has to agree, so a clean one never hides a pending one. */
function isRecorded(path, text) {
  const lines = text.split('\n').map((line) => line.trim());
  const records = lines.filter((line) => line.startsWith(`- \`${path}\`: atdd-build:`));
  return records.length > 0 && records.every((line) => line === recordOf(path));
}

/**
 * The test files the range adds or changes that have no record.
 * Throws when the changes cannot be read.
 * @param {{base:string, head:string}} range
 * @param {(path:string) => string} textRecording the text in which that file has to be recorded
 * @returns {string[]}
 */
export function testsLackingARecord(range, textRecording) {
  return pathsAddedOrChanged(range).filter((path) => isTestFile(path) && !isRecorded(path, textRecording(path)));
}
