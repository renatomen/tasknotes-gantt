#!/usr/bin/env node
/**
 * Refuses a pull request that takes code over the complexity limit, or makes
 * code that was already over it worse, unless the description gives a reason:
 *
 *   - `src/bars.ts` `drawBars`: complexity 16; reason: each bar shape is one flat case
 *
 *   PR_DESCRIPTION=<text> node scripts/check-complexity.mjs --base <sha> --head <sha>
 */
import { parseArgs } from 'node:util';
import { changedContents } from './changedPaths.mjs';
import { reasonLineOf, unexplainedRises } from './complexityReason.mjs';
import { LIMIT } from './complexityRises.mjs';
import { isScored, scoredCodeOf } from './complexityScores.mjs';

function refuse(reason, details = []) {
  console.log([`::error::${reason}`, ...details].join('\n'));
  process.exitCode = 1;
}

const { values: range } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
const description = process.env.PR_DESCRIPTION ?? '';

/** The code the pull request changes, scored as it was and as it is now. */
function scoredChange() {
  const { before, after } = changedContents(range, isScored);
  return { before: before.flatMap(scoredCodeOf), after: after.flatMap(scoredCodeOf) };
}

try {
  const unexplained = unexplainedRises(scoredChange(), description);
  if (unexplained.length > 0) {
    refuse(`Some code newly goes over the complexity limit of ${LIMIT}, or was over it and got worse.`, [
      ...unexplained.map(({ file, name, score, was }) => `${file} ${name}: ${score}, ${was === undefined ? 'new' : `was ${was}`}`),
      'Make it simpler. If it is clearer as it is, add its line to the pull request description, with the reason:',
      ...unexplained.map(reasonLineOf),
    ]);
  }
} catch (error) {
  refuse(`Could not read the changed code, so its complexity cannot be checked: ${error.message.split('\n')[0]}`);
}
