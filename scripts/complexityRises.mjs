/**
 * Finds the code a pull request made too complex, by comparing the scores
 * before and after it.
 *
 * @module scripts/complexityRises
 */
import { takeFirst } from './takeFirst.mjs';

/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

export const LIMIT = 15;

const highestFirst = (code) => [...code].sort((one, other) => other.score - one.score);

/** Pairs each piece of code with its earlier self, highest first, and returns what is left without one. */
function pairUp(before, after, identityOf) {
  const unpaired = highestFirst(before);
  const earlierSelfOf = (code) => takeFirst(unpaired, (earlier) => identityOf(earlier) === identityOf(code));
  const paired = highestFirst(after).map((code) => ({ ...code, was: earlierSelfOf(code)?.score }));
  return {
    known: paired.filter(({ was }) => was !== undefined),
    unknown: paired.filter(({ was }) => was === undefined),
    gone: unpaired,
  };
}

/**
 * Gives each piece of code the score it had before. Its own file comes first,
 * and only what is left on both sides can have moved, so code made simpler in
 * one file never makes up for its namesake in another. Moved code has kept its
 * shape: every template has the same name, so the name alone would let a removed
 * one make room for any other.
 */
function withEarlierScore(before, after) {
  const inItsFile = pairUp(before, after, ({ file, name }) => `${file}\0${name}`);
  const moved = pairUp(inItsFile.gone, inItsFile.unknown, ({ name, shape }) => `${name}\0${shape}`);
  return [...inItsFile.known, ...moved.known, ...moved.unknown];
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
