/**
 * Finds the code a pull request made too complex, by comparing the scores
 * before and after it.
 *
 * @module scripts/complexityRises
 */
/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

export const LIMIT = 15;

const highestFirst = (code) => [...code].sort((one, other) => other.score - one.score);

/** Pairs each piece of code with its earlier self, highest first, and returns what is left without one. */
function pairUp(before, after, identityOf) {
  const earlier = Map.groupBy(highestFirst(before), identityOf);
  const paired = highestFirst(after).map((code) => ({ ...code, was: earlier.get(identityOf(code))?.shift()?.score }));
  return {
    known: paired.filter(({ was }) => was !== undefined),
    unknown: paired.filter(({ was }) => was === undefined),
    gone: [...earlier.values()].flat(),
  };
}

/**
 * Gives each piece of code the score it had before. Its own file comes first,
 * and only what is left on both sides counts as moved, so code made simpler in
 * one file never makes up for its namesake in another.
 */
function withEarlierScore(before, after) {
  const inItsFile = pairUp(before, after, ({ file, name }) => `${file}\0${name}`);
  const moved = pairUp(inItsFile.gone, inItsFile.unknown, ({ name }) => name);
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
