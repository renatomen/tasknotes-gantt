/**
 * Scores the cognitive complexity of a source file, one score per function.
 *
 * The scores are cogplexity's: a function's score includes the functions nested
 * in it, which lint's `sonarjs/cognitive-complexity` leaves out.
 *
 * @module scripts/complexityScores
 */
import * as tsParser from '@typescript-eslint/parser';
import { score } from 'cogplexity/score';

/** @typedef {{file:string, name:string, score:number}} ScoredCode */

const PARSER_OPTIONS = { ecmaVersion: 2022, sourceType: 'module', range: true, loc: true };

/**
 * Throws when the file cannot be parsed.
 * @param {{path:string, content:string}} source
 * @returns {ScoredCode[]}
 */
export function scoredCodeOf({ path, content }) {
  const { ast, scopeManager } = tsParser.parseForESLint(content, { ...PARSER_OPTIONS, filePath: path });
  const { functions } = score(ast, content, { scopeManager });
  return functions.filter(({ parent }) => parent === null).map((root) => ({ file: path, name: root.name, score: root.score }));
}
