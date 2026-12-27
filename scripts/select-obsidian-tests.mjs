#!/usr/bin/env node
/**
 * Decides whether a pull request may skip the tests that drive real Obsidian.
 *
 *   node scripts/select-obsidian-tests.mjs --base <sha> --head <sha>
 *
 * Writes `docs_only` to $GITHUB_OUTPUT: `true` only when every changed path is
 * known to be documentation, so anything unrecognised or unreadable runs them.
 */
import { appendFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { everyChangedPath } from './changedPaths.mjs';

/** The build puts these in the plugin, which shows them to users. CI builds on Windows, which ignores case. */
const RELEASE_NOTES = /^docs\/releases\//i;

const DOCUMENTATION = /^(docs\/|website\/|[^/]+\.md$)/;

const isDocumentation = (path) => DOCUMENTATION.test(path) && !RELEASE_NOTES.test(path);

const { values } = parseArgs({ options: { base: { type: 'string' }, head: { type: 'string' } } });
const docsOnly = everyChangedPath(values, isDocumentation);
if (docsOnly) console.log('::notice::Skipping the Obsidian tests: only documentation changed.');
appendFileSync(process.env.GITHUB_OUTPUT, `docs_only=${docsOnly}\n`);
