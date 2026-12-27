#!/usr/bin/env node
/**
 * Refuses a pull request that makes code more complex, even below the complexity
 * limit, unless the description gives a reason. Code over the limit needs one too
 * when it is new, moves or gets another name. So does a function over it that
 * changes and shares its name with another in its file, or that is scored on its
 * own only since the one around it got simpler. The line that gives the reason:
 *
 *   - `src/bars.ts` `drawBars`: complexity 16; reason: each bar shape is one flat case
 *
 * It also reports the code that rose and the files that rose as a whole. A file's
 * total needs no reason.
 *
 *   PR_DESCRIPTION=<text> node scripts/check-complexity.mjs --base <sha> --head <sha>
 */
import { parseArgs } from 'node:util';
import { changedContents } from './changedPaths.mjs';
import { reasonLineOf, unexplainedRises } from './complexityReason.mjs';
import { codeOwingAReason, filesThatRose, LIMIT } from './complexityRises.mjs';
import { isScored, scoredCodeOf } from './complexityScores.mjs';
import { refuse } from './refusal.mjs';

const { values: range } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
const description = process.env.PR_DESCRIPTION ?? '';

function scoredChange() {
  const { before, after } = changedContents(range, isScored);
  return { before: before.flatMap(scoredCodeOf), after: after.flatMap(scoredCodeOf) };
}

/** The first line is a notice, so GitHub shows it on the run's page. */
function reportRises({ before, after }) {
  const files = filesThatRose(before, after);
  const code = codeOwingAReason(before, after).filter(({ was }) => was !== undefined);
  console.log([
    `::notice::Files that rose in complexity: ${files.length}`,
    ...files.map(({ file, score, was }) => `${file}: ${score}, was ${was}`),
    `Code that rose in complexity: ${code.length}`,
    ...code.map(({ file, name, score, was }) => `${file} ${name}: ${score}, was ${was}`),
  ].join('\n'));
}

const earlierScore = ({ was }) => (was === undefined ? 'no earlier score' : `was ${was}`);

try {
  const change = scoredChange();
  reportRises(change);
  const unexplained = unexplainedRises(change, description);
  if (unexplained.length > 0) {
    refuse(`Some code got more complex, or is over the complexity limit of ${LIMIT} with no earlier score to compare with.`, [
      ...unexplained.map((code) => `${code.file} ${code.name}: ${code.score}, ${earlierScore(code)}`),
      'Code has no earlier score when it is new, moved or renamed, when it changed and shares its name with other code in the file, or when it was scored as part of another function before.',
      'Make it simpler, or say why it should stay as it is, by adding its line to the pull request description with the reason:',
      ...unexplained.map(reasonLineOf),
    ]);
  }
} catch (error) {
  refuse(`Could not read the changed code, so its complexity cannot be checked: ${error.message.split('\n')[0]}`);
}
