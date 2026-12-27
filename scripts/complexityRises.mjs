/**
 * Finds the code a pull request made too complex, by comparing the scores
 * before and after it.
 *
 * @module scripts/complexityRises
 */
import { takeFirst } from './takeFirst.mjs';

/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

export const LIMIT = 15;

/**
 * How to recognise a piece of code after a change, the surest way first.
 * Unchanged code comes first, so namesakes in one file may change places, and
 * the namesakes left over are taken in the order they are written. A piece has
 * moved only when its decisions came along: every template has the same name, so
 * by name alone a removed one would make room for any other.
 */
const SAME_CODE = [
  ({ file, name, decisions }) => [file, name, decisions].join('\0'),
  ({ file, name }) => [file, name].join('\0'),
  ({ name, decisions }) => [name, decisions].join('\0'),
];

/** Gives each piece of code the score it had before. Each earlier piece answers for one piece at most. */
function withEarlierScore(before, after) {
  const unclaimed = [...before];
  const scoreBefore = new Map();
  for (const identityOf of SAME_CODE) {
    for (const code of after.filter((piece) => !scoreBefore.has(piece))) {
      const earlier = takeFirst(unclaimed, (piece) => identityOf(piece) === identityOf(code));
      if (earlier) scoreBefore.set(code, earlier.score);
    }
  }
  return after.map((code) => ({ ...code, was: scoreBefore.get(code) }));
}

/**
 * The code that newly goes over the limit, or was over it and got worse.
 * @param {ScoredCode[]} before
 * @param {ScoredCode[]} after
 * @returns {(ScoredCode & {was?:number})[]} `was` is missing for code that is new
 */
export function risesOverLimit(before, after) {
  return withEarlierScore(before, after).filter(({ score, was = 0 }) => score > LIMIT && score > was);
}
