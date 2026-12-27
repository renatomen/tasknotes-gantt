/**
 * Finds the code a pull request made too complex, by comparing the scores
 * before and after it.
 *
 * @module scripts/complexityRises
 */
/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

export const LIMIT = 15;

const highestFirst = (code) => [...code].sort((one, other) => other.score - one.score);

/** Gives each piece of code the score it had before. Namesakes in one file pair up highest first. */
function withEarlierScore(before, after) {
  const identityOf = ({ file, name }) => `${file}\0${name}`;
  const earlier = Map.groupBy(highestFirst(before), identityOf);
  return highestFirst(after).map((code) => ({ ...code, was: earlier.get(identityOf(code))?.shift()?.score }));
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
