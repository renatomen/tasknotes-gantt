#!/usr/bin/env node
/**
 * Refuses a pull request that takes code over the complexity limit, or makes
 * code that was already over it worse, unless the description gives a reason.
 * Code over the limit that moves or gets another name needs one too. So does a
 * function that changes and shares its name with another in its file, or that is
 * scored on its own only since the one around it got simpler:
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
import { refuse } from './refusal.mjs';

const { values: range } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
const description = process.env.PR_DESCRIPTION ?? '';

function scoredChange() {
  const { before, after } = changedContents(range, isScored);
  return { before: before.flatMap(scoredCodeOf), after: after.flatMap(scoredCodeOf) };
}

const earlierScore = ({ was }) => (was === undefined ? 'no earlier score' : `was ${was}`);

try {
  const unexplained = unexplainedRises(scoredChange(), description);
  if (unexplained.length > 0) {
    refuse(`Some code newly goes over the complexity limit of ${LIMIT}, or was over it and got worse.`, [
      ...unexplained.map((code) => `${code.file} ${code.name}: ${code.score}, ${earlierScore(code)}`),
      'Code has no earlier score when it is new, moved or renamed, when it changed and shares its name with other code in the file, or when it was scored as part of another function before.',
      'Make it simpler, or say why it should stay as it is, by adding its line to the pull request description with the reason:',
      ...unexplained.map(reasonLineOf),
    ]);
  }
} catch (error) {
  refuse(`Could not read the changed code, so its complexity cannot be checked: ${error.message.split('\n')[0]}`);
}
