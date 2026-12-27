/**
 * Finds the code a pull request made too complex, by comparing the scores
 * before and after it.
 *
 * @module scripts/complexityRises
 */
import { takeFirst } from './takeFirst.mjs';

/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

export const LIMIT = 15;

const isNamesakeOf = (code) => (other) => other.file === code.file && other.name === code.name;

const isSameAs = (code) => (other) => isNamesakeOf(code)(other) && other.score === code.score && other.source === code.source;

/**
 * The score a changed piece of code had before. Its file and its name say which
 * piece it is, so code that takes another's place under its name counts as that
 * code. When more than one piece could be the earlier one there is no answer,
 * because a wrong one would hide a rise.
 */
function earlierScoreOf(code, changedBefore, changedAfter) {
  const earlier = changedBefore.filter(isNamesakeOf(code));
  const isCertain = earlier.length === 1 && changedAfter.filter(isNamesakeOf(code)).length === 1;
  return isCertain ? earlier[0].score : undefined;
}

/**
 * The code that newly goes over the limit, or was over it and got worse.
 * @param {ScoredCode[]} before
 * @param {ScoredCode[]} after
 * @returns {(ScoredCode & {was?:number})[]} `was` is missing without an earlier score
 * to compare with: the code is new, moved or renamed, or it changed along with a namesake
 */
export function risesOverLimit(before, after) {
  const changedBefore = [...before];
  const changedAfter = after.filter((code) => takeFirst(changedBefore, isSameAs(code)) === undefined);
  return changedAfter
    .map((code) => ({ ...code, was: earlierScoreOf(code, changedBefore, changedAfter) }))
    .filter(({ score, was = 0 }) => score > LIMIT && score > was);
}
