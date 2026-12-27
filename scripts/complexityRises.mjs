/**
 * Finds the code a pull request made more complex, by comparing the scores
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
 * code. When several in the file have that name, before or after, there is no
 * answer: picking the wrong one would hide a rise.
 */
function earlierScoreOf(code, before, after) {
  const earlier = before.filter(isNamesakeOf(code));
  const isTheOnlyOne = earlier.length === 1 && after.filter(isNamesakeOf(code)).length === 1;
  return isTheOnlyOne ? earlier[0].score : undefined;
}

function totalByFile(scoredCode) {
  const totals = new Map();
  scoredCode.forEach(({ file, score }) => totals.set(file, (totals.get(file) ?? 0) + score));
  return totals;
}

/**
 * The code that rose, even below the limit, and the code over the limit that has no
 * earlier score to compare with.
 * @param {ScoredCode[]} before
 * @param {ScoredCode[]} after
 * @returns {(ScoredCode & {was?:number})[]} `was` is missing without an earlier score:
 * the code is new, moved or renamed, or it changed and shares its name
 */
export function codeOwingAReason(before, after) {
  const unclaimed = [...before];
  const changed = after.filter((code) => takeFirst(unclaimed, isSameAs(code)) === undefined);
  return changed
    .map((code) => ({ ...code, was: earlierScoreOf(code, before, after) }))
    .filter(({ score, was = LIMIT }) => score > was);
}

/**
 * The files whose code adds up to more than before. A new or moved file has no
 * earlier total, so it is left out.
 * @param {ScoredCode[]} before
 * @param {ScoredCode[]} after
 * @returns {{file:string, score:number, was:number}[]}
 */
export function filesThatRose(before, after) {
  const totalsBefore = totalByFile(before);
  return [...totalByFile(after)]
    .filter(([file]) => totalsBefore.has(file))
    .map(([file, score]) => ({ file, score, was: totalsBefore.get(file) }))
    .filter(({ score, was }) => score > was);
}
