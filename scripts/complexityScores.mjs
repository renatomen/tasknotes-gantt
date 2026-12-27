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

/**
 * A function's name is in backticks, so no function is taken for a template. Its
 * source tells it from others of the same name in the file, which has only one
 * template and one top level.
 * @typedef {{file:string, name:string, score:number, source?:string}} ScoredCode
 */

const PARSER_OPTIONS = { ecmaVersion: 2022, sourceType: 'module', range: true, loc: true };

function parse(path, content) {
  const options = { ...PARSER_OPTIONS, filePath: path };
  return path.endsWith('.svelte')
    ? svelteParser.parseForESLint(content, { ...options, parser: tsParser })
    : tsParser.parseForESLint(content, options);
}

/** The parsers' own errors don't say which file they are about. */
function parseNamingTheFile(path, content) {
  try {
    return parse(path, content);
  } catch (error) {
    throw new Error(`${path}: ${error.message}`, { cause: error });
  }
}

/** The line ends the parsers count by. */
const LINE_END = /\r\n|[\n\r\u2028\u2029]/;

/** The code itself, without what shares its first and last line. */
function sourceOf({ loc: { start, end } }, lines) {
  const upToItsEnd = [...lines.slice(start.line - 1, end.line - 1), lines[end.line - 1].slice(0, end.column)];
  const [firstLine, ...otherLines] = upToItsEnd;
  return [firstLine.slice(start.column), ...otherLines].join('\n');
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
  const { ast, scopeManager } = parseNamingTheFile(path, content);
  const { functions, topLevel, template } = score(ast, content, { scopeManager });
  const lines = content.split(LINE_END);
  const scored = (name, entry) => ({ file: path, name, score: entry.score });
  const outermost = functions.filter(({ parent }) => parent === null);
  return [
    ...outermost.map((root) => ({ ...scored(`\`${root.name}\``, root), source: sourceOf(root, lines) })),
    scored('top-level code', topLevel),
    ...(template ? [scored('template', template)] : []),
  ];
}
