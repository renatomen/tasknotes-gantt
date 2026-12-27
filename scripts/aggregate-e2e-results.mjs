#!/usr/bin/env node
/**
 * Aggregate per-leg e2e results from the repeat-run workflow into per-spec and
 * per-execution failure rates with an honest invalid-leg exclusion report.
 *
 *   node scripts/aggregate-e2e-results.mjs <artifacts-dir> <expected-executions> \
 *        [<artifacts-dir> <expected-executions> ...]
 *
 * Each directory is the target of `gh run download <run-id>` for ONE
 * e2e-repeat.yml run (attempt 1 only — re-run attempts mix artifact
 * generations): one `e2e-results-leg-<N>-part-<P>` subdirectory per part of a
 * leg (or one `e2e-results-leg-<N>` for a leg that ran unsplit), each holding a
 * `.wdio-results/` tree with per-session `wdio-<cid>-json-reporter.json`
 * files and the `wdio-merged-results.json` the launcher writes on completion.
 * Additional dispatches against the same SHA pool into one denominator by
 * passing each run's download directory with its own execution count; legs
 * are then namespaced `dispatch-<i>/` so runs never collide, and the same
 * directory twice is rejected. The artifacts carry no SHA receipt, so
 * same-SHA provenance across dispatches is the operator's contract: the
 * dispatch pins the SHA, and the report must record each pooled run id and
 * its SHA so the numbers stay reproducible.
 * The dispatched execution count is mandatory: legs whose artifact never
 * uploaded (a job dead before wdio ran) surface as exclusions instead of
 * vanishing, and leg directories beyond the dispatched set fail loudly.
 *
 * A leg counts toward the product denominator only if its merged results exist,
 * its parts together record every spec the gate runs, each once, and every
 * session ran at least one test; anything less is infrastructure-class and lands
 * in the exclusion report instead of the rate. The specs are counted in the
 * directory the command is started from, so start it from the root of a clean
 * checkout of the measured commit. The script itself can come from a newer one.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const GATE_SPECS_DIR = resolve('test/specs');
const SPEC_PATTERN = /\.e2e\.ts$/;
const SPEC_OUTSIDE_GATE_PATTERN = /^_local-|\.perf\.e2e\.ts$/;

const LEG_ARTIFACT_PREFIX = 'e2e-results-leg-';
const PART_SUFFIX_PATTERN = /-part-\d+$/;
const MERGED_RESULTS_FILENAME = 'wdio-merged-results.json';
const SESSION_RESULTS_PATTERN = /^wdio-.+-json-reporter\.json$/;

/**
 * @typedef {{ passed: number, failed: number, skipped: number }} SessionState
 * @typedef {{ specs: string[], state: SessionState }} SessionResults
 * @typedef {{ leg: string, merged: { specs: string[] } | null, sessions: SessionResults[], corruptFiles?: string[], artifactMissing?: boolean }} LegResults
 * @typedef {'passed' | 'failed'} SpecOutcome
 * @typedef {{ leg: string, reason: string } & Record<string, unknown>} LegExclusion
 */

const specKeyFromUrl = (specUrl) => specUrl.split('/').pop();

const isStringArray = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');

const isValidSessionShape = (session) =>
  typeof session === 'object' &&
  session !== null &&
  isStringArray(session.specs) &&
  session.specs.length > 0 &&
  session.state !== undefined &&
  session.state !== null &&
  [session.state.passed, session.state.failed, session.state.skipped].every(Number.isInteger);

function classifyLeg(leg, expectedSpecCount) {
  if (leg.artifactMissing) {
    return { exclusion: { leg: leg.leg, reason: 'missing-artifact' } };
  }
  if (leg.corruptFiles?.length) {
    return { exclusion: { leg: leg.leg, reason: 'corrupt-results-file', files: leg.corruptFiles } };
  }
  if (!leg.merged) {
    return { exclusion: { leg: leg.leg, reason: 'missing-merged-results' } };
  }
  if (!isStringArray(leg.merged.specs)) {
    return { exclusion: { leg: leg.leg, reason: 'malformed-merged-results' } };
  }
  const mergedSpecKeys = new Set(leg.merged.specs.map(specKeyFromUrl));
  if (mergedSpecKeys.size !== expectedSpecCount) {
    return {
      exclusion: {
        leg: leg.leg,
        reason: 'unexpected-spec-count',
        recordedSpecCount: mergedSpecKeys.size,
        expectedSpecCount,
      },
    };
  }
  if (leg.merged.specs.length !== mergedSpecKeys.size) {
    return { exclusion: { leg: leg.leg, reason: 'spec-recorded-twice' } };
  }
  return classifySessions(leg, expectedSpecCount, mergedSpecKeys);
}

function classifySessions(leg, expectedSpecCount, mergedSpecKeys) {
  const outcomes = new Map();
  for (const session of leg.sessions) {
    if (!isValidSessionShape(session)) {
      return { exclusion: { leg: leg.leg, reason: 'malformed-session-results' } };
    }
    if (session.state.passed + session.state.failed + session.state.skipped === 0) {
      return { exclusion: { leg: leg.leg, reason: 'zero-test-session', spec: specKeyFromUrl(session.specs[0]) } };
    }
    for (const specUrl of session.specs) {
      const spec = specKeyFromUrl(specUrl);
      const failed = session.state.failed > 0 || outcomes.get(spec) === 'failed';
      outcomes.set(spec, failed ? 'failed' : 'passed');
    }
  }
  const identityMismatch = [...outcomes.keys()].some((spec) => !mergedSpecKeys.has(spec));
  if (identityMismatch || outcomes.size !== expectedSpecCount) {
    return {
      exclusion: {
        leg: leg.leg,
        reason: 'session-spec-mismatch',
        sessionSpecCount: outcomes.size,
        expectedSpecCount,
      },
    };
  }
  return { outcomes };
}

function assertSpecIdentityConsistent(matrix, validLegCount, expectedSpecCount) {
  if (validLegCount === 0) return;
  const divergent = Object.entries(matrix)
    .filter(([, outcomesByLeg]) => Object.keys(outcomesByLeg).length !== validLegCount)
    .map(([spec]) => spec);
  if (divergent.length > 0 || Object.keys(matrix).length !== expectedSpecCount) {
    throw new Error(
      `valid legs disagree on spec identity (divergent specs: ${divergent.join(', ') || 'none'}; ` +
        `distinct specs: ${Object.keys(matrix).length}, expected: ${expectedSpecCount}) — ` +
        'mixed artifact generations or a renamed spec would silently dilute per-spec rates',
    );
  }
}

/**
 * @param {LegResults[]} legs
 * @param {{ expectedSpecCount: number }} options
 */
export function aggregateLegs(legs, { expectedSpecCount }) {
  /** @type {string[]} */
  const validLegs = [];
  /** @type {LegExclusion[]} */
  const excludedLegs = [];
  /** @type {Record<string, Record<string, SpecOutcome>>} */
  const matrix = {};
  let failingExecutions = 0;

  for (const leg of legs) {
    const { outcomes, exclusion } = classifyLeg(leg, expectedSpecCount);
    if (exclusion) {
      excludedLegs.push(exclusion);
      continue;
    }
    validLegs.push(leg.leg);
    let legFailed = false;
    for (const [spec, outcome] of outcomes) {
      (matrix[spec] ??= {})[leg.leg] = outcome;
      legFailed ||= outcome === 'failed';
    }
    if (legFailed) failingExecutions += 1;
  }

  const validLegCount = validLegs.length;
  assertSpecIdentityConsistent(matrix, validLegCount, expectedSpecCount);
  /** @type {Record<string, { failures: number, rate: number }>} */
  const perSpecFailureRates = {};
  for (const [spec, outcomesByLeg] of Object.entries(matrix)) {
    const failures = Object.values(outcomesByLeg).filter((outcome) => outcome === 'failed').length;
    perSpecFailureRates[spec] = { failures, rate: failures / validLegCount };
  }

  return {
    validLegs,
    excludedLegs,
    matrix,
    perSpecFailureRates,
    perExecutionFailureRate: {
      failingExecutions,
      validLegCount,
      rate: validLegCount === 0 ? null : failingExecutions / validLegCount,
    },
  };
}

function listFilesRecursively(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const entryPath = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listFilesRecursively(entryPath));
    else found.push({ name: entry.name, path: entryPath });
  }
  return found;
}

/**
 * Lists the file names `test/wdio/wdio.conf.mts` selects for the gate.
 *
 * @param {string} specsDir
 */
export function listGateSpecs(specsDir) {
  return listFilesRecursively(specsDir)
    .map(({ name }) => name)
    .filter((name) => SPEC_PATTERN.test(name) && !SPEC_OUTSIDE_GATE_PATTERN.test(name));
}

function readPart(partDir) {
  const part = { merged: null, sessions: [], corruptFiles: [] };
  for (const file of listFilesRecursively(partDir)) {
    const isMerged = file.name === MERGED_RESULTS_FILENAME;
    if (!isMerged && !SESSION_RESULTS_PATTERN.test(file.name)) continue;
    try {
      const parsed = JSON.parse(readFileSync(file.path, 'utf8'));
      if (isMerged) part.merged = parsed;
      else part.sessions.push(parsed);
    } catch {
      part.corruptFiles.push(file.name);
    }
  }
  return part;
}

function combineMergedResults(mergedByPart) {
  if (mergedByPart.some((merged) => !merged)) return null;
  const specsByPart = mergedByPart.map((merged) => merged.specs);
  return { specs: specsByPart.every(isStringArray) ? specsByPart.flat() : undefined };
}

/** @returns {LegResults} */
function readLegFromDirectories(legName, partDirs) {
  const parts = partDirs.map(readPart);
  return {
    leg: legName,
    merged: combineMergedResults(parts.map((part) => part.merged)),
    sessions: parts.flatMap((part) => part.sessions),
    corruptFiles: parts.flatMap((part) => part.corruptFiles),
  };
}

function groupPartsByLeg(artifactNames) {
  /** @type {Map<string, string[]>} */
  const partsByLeg = new Map();
  for (const artifactName of artifactNames) {
    const legName = artifactName.replace(PART_SUFFIX_PATTERN, '');
    partsByLeg.set(legName, [...(partsByLeg.get(legName) ?? []), artifactName]);
  }
  return partsByLeg;
}

/**
 * @param {string} artifactsDir
 * @param {number | null} [expectedExecutions]
 */
export function readLegsFromDirectory(artifactsDir, expectedExecutions = null) {
  const artifactNames = readdirSync(artifactsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(LEG_ARTIFACT_PREFIX))
    .map((entry) => entry.name)
    .sort();
  const legs = [...groupPartsByLeg(artifactNames)].map(([legName, parts]) =>
    readLegFromDirectories(legName, parts.map((part) => join(artifactsDir, part))),
  );
  if (expectedExecutions === null) return legs;
  const expected = new Set(
    Array.from({ length: expectedExecutions }, (_, index) => `${LEG_ARTIFACT_PREFIX}${index + 1}`),
  );
  const unexpected = legs.filter((leg) => !expected.has(leg.leg)).map((leg) => leg.leg);
  if (unexpected.length > 0) {
    throw new Error(
      `unexpected leg artifact directories beyond the ${expectedExecutions} dispatched executions: ` +
        `${unexpected.join(', ')} — stale or cross-attempt artifacts pollute the denominator; ` +
        'aggregate a fresh download of one run (attempt 1)',
    );
  }
  const present = new Set(legs.map((leg) => leg.leg));
  for (let legNumber = 1; legNumber <= expectedExecutions; legNumber += 1) {
    const legDirName = `${LEG_ARTIFACT_PREFIX}${legNumber}`;
    if (!present.has(legDirName)) {
      legs.push({ leg: legDirName, merged: null, sessions: [], artifactMissing: true });
    }
  }
  return legs;
}

/**
 * @param {Array<{ artifactsDir: string, expectedExecutions: number }>} dispatches
 */
export function readLegsFromDispatchDirectories(dispatches) {
  const seenDirs = new Set();
  for (const { artifactsDir } of dispatches) {
    const resolvedPath = resolve(artifactsDir);
    const resolved = process.platform === 'win32' ? resolvedPath.toLowerCase() : resolvedPath;
    if (seenDirs.has(resolved)) {
      throw new Error(`same download directory supplied twice: ${artifactsDir} — one run must not double-count`);
    }
    seenDirs.add(resolved);
  }
  return dispatches.flatMap(({ artifactsDir, expectedExecutions }, index) => {
    const legs = readLegsFromDirectory(artifactsDir, expectedExecutions);
    if (dispatches.length === 1) return legs;
    return legs.map((leg) => ({ ...leg, leg: `dispatch-${index + 1}/${leg.leg}` }));
  });
}

function parseDispatchArguments(args) {
  if (args.length === 0 || args.length % 2 !== 0) return null;
  const dispatches = [];
  for (let index = 0; index < args.length; index += 2) {
    const expectedExecutions = Number(args[index + 1]);
    if (!Number.isInteger(expectedExecutions) || expectedExecutions < 1) return null;
    dispatches.push({ artifactsDir: args[index], expectedExecutions });
  }
  return dispatches;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  const dispatches = parseDispatchArguments(process.argv.slice(2));
  if (!dispatches) {
    console.error(
      'usage: node scripts/aggregate-e2e-results.mjs <artifacts-dir> <expected-executions> ' +
        '[<artifacts-dir> <expected-executions> ...]',
    );
    process.exit(1);
  }
  const legs = readLegsFromDispatchDirectories(dispatches);
  if (legs.length === 0) {
    console.error(`no ${LEG_ARTIFACT_PREFIX}* directories found under the given directories`);
    process.exit(1);
  }
  console.log(JSON.stringify(aggregateLegs(legs, { expectedSpecCount: listGateSpecs(GATE_SPECS_DIR).length }), null, 2));
}
