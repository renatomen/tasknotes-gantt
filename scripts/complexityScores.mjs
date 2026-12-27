/**
 * Scores the cognitive complexity of a source file: each function, the code
 * outside any function, and the template of a Svelte file.
 *
 * The scores are cogplexity's. A function's score includes the functions nested
 * in it, which lint's `sonarjs/cognitive-complexity` leaves out, unless it only
 * holds them and branches nowhere itself: then each is scored on its own. Nothing
 * else here scores a template or top-level code.
 *
 * @module scripts/complexityScores
 */
import * as tsParser from '@typescript-eslint/parser';
import { score } from 'cogplexity/score';
import * as svelteParser from 'svelte-eslint-parser';

/** @typedef {{file:string, name:string, score:number}} ScoredCode A function's name is in backticks, so no function is taken for a template. */

const PARSER_OPTIONS = { ecmaVersion: 2022, sourceType: 'module', range: true, loc: true };

function parse(path, content) {
  const options = { ...PARSER_OPTIONS, filePath: path };
  return path.endsWith('.svelte')
    ? svelteParser.parseForESLint(content, { ...options, parser: tsParser })
    : tsParser.parseForESLint(content, options);
}

/** Tests are left out: their ATDD review judges how easy they are to follow. */
const isTest = (path) => path.startsWith('test/') || path.endsWith('.test.ts');

/** Any code that ships or builds the plugin, wherever it is, so a new folder is covered. */
export const isScored = (path) => /\.([cm]?[jt]sx?|svelte)$/.test(path) && !isTest(path);

/**
 * Throws when the file cannot be parsed.
 * @param {{path:string, content:string}} source
 * @returns {ScoredCode[]}
 */
export function scoredCodeOf({ path, content }) {
  const { ast, scopeManager } = parse(path, content);
  const { functions, topLevel, template } = score(ast, content, { scopeManager });
  const outermost = functions.filter(({ parent }) => parent === null);
  return [
    ...outermost.map((root) => ({ file: path, name: `\`${root.name}\``, score: root.score })),
    { file: path, name: 'top-level code', score: topLevel.score },
    ...(template ? [{ file: path, name: 'template', score: template.score }] : []),
  ];
}
