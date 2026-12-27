#!/usr/bin/env node
/**
 * Refuses a pull request that takes code over the complexity limit, or makes
 * code that was already over it worse.
 *
 *   node scripts/check-complexity.mjs --base <sha> --head <sha>
 */
import { parseArgs } from 'node:util';
import { changedContents } from './changedPaths.mjs';
import { LIMIT, risesOverLimit } from './complexityRises.mjs';
import { scoredCodeOf } from './complexityScores.mjs';

function refuse(reason, details = []) {
  console.log([`::error::${reason}`, ...details].join('\n'));
  process.exitCode = 1;
}

const { values: range } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
const { before, after } = changedContents(range);
const rises = risesOverLimit(before.flatMap(scoredCodeOf), after.flatMap(scoredCodeOf));
if (rises.length > 0) {
  refuse(
    `Some code newly goes over the complexity limit of ${LIMIT}, or was over it and got worse.`,
    rises.map(({ file, name, score, was }) => `${file} ${name}: ${score}, ${was === undefined ? 'new' : `was ${was}`}`),
  );
}
