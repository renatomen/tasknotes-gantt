/**
 * The written reason: the line of a pull request description that says why a
 * piece of code is clearer at that complexity than in a simpler shape.
 *
 * It proves that a reason exists. Whether it is a good one is for the reviewer.
 *
 * @module scripts/complexityReason
 */
import { risesOverLimit } from './complexityRises.mjs';

/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

/**
 * The line that gives the reason, up to the reason itself. It names the score,
 * so a later rise needs a reason of its own.
 * @param {ScoredCode} code
 */
export const reasonLineOf = ({ file, name, score }) => `- \`${file}\` ${name}: complexity ${score}; reason: `;

function hasReason(code, description) {
  const line = reasonLineOf(code);
  return description.split('\n').some((written) => written.trim().startsWith(line));
}

/**
 * The code that breaks the limit and whose line is not in the description.
 * @param {{before:ScoredCode[], after:ScoredCode[]}} change
 * @param {string} description
 */
export function unexplainedRises({ before, after }, description) {
  return risesOverLimit(before, after).filter((code) => !hasReason(code, description));
}
