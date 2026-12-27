/**
 * The written reason: the line of a pull request description that says why a
 * piece of code is clearer at that complexity than in a simpler shape.
 *
 * It proves that a reason exists. Whether it is a good one is for the reviewer.
 *
 * @module scripts/complexityReason
 */
import { codeOwingAReason } from './complexityRises.mjs';
import { takeFirst } from './takeFirst.mjs';

/** @typedef {import('./complexityScores.mjs').ScoredCode} ScoredCode */

/**
 * The line that gives the reason, up to the reason itself. It names the score,
 * so a later rise needs a reason of its own. A line break in a name becomes a
 * space, because the reason has to be one line.
 * @param {ScoredCode} code
 */
export const reasonLineOf = ({ file, name, score }) => `- \`${file}\` ${name}: complexity ${score}; reason: `.replace(/[\r\n]+/g, ' ');

/**
 * The code that owes a reason and whose line is not in the description. Each
 * needs a line of its own, also when two in one file share a name and a score.
 * @param {{before:ScoredCode[], after:ScoredCode[]}} change
 * @param {string} description
 */
export function unexplainedRises({ before, after }, description) {
  const written = description.split('\n').map((line) => line.trim());
  const hasReason = (code) => takeFirst(written, (line) => line.startsWith(reasonLineOf(code))) !== undefined;
  return codeOwingAReason(before, after).filter((code) => !hasReason(code));
}
