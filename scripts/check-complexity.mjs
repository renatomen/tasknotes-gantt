#!/usr/bin/env node
/**
 * Refuses a pull request that takes code over the complexity limit.
 *
 *   node scripts/check-complexity.mjs --base <sha> --head <sha>
 */
import { parseArgs } from 'node:util';
import { contentsAfter } from './changedPaths.mjs';
import { scoredCodeOf } from './complexityScores.mjs';

const LIMIT = 15;

function refuse(reason, details = []) {
  console.log([`::error::${reason}`, ...details].join('\n'));
  process.exitCode = 1;
}

const { values: range } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
const tooComplex = contentsAfter(range)
  .flatMap(scoredCodeOf)
  .filter(({ score }) => score > LIMIT);
if (tooComplex.length > 0) {
  refuse(
    `Some code goes over the complexity limit of ${LIMIT}.`,
    tooComplex.map(({ file, name, score }) => `${file} ${name}: ${score}`),
  );
}
