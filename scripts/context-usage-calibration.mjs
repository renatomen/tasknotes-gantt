#!/usr/bin/env node
/**
 * Calibration probe: can a wrap-up hook that reads context usage from the
 * transcript fire before Claude Code compacts? Answered from this machine's
 * real transcripts, with the harness's own `compactMetadata.preTokens` as the
 * oracle. A fixture alone would only prove the parser agrees with itself.
 *
 * Run it after every Claude Code upgrade: the transcript format and the
 * compaction points are internal and change between versions, and a version
 * with no recorded compaction is unmeasured, not safe.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { contextUsageOf, wrapupThreshold } from './context-usage.mjs';

const MAX_DIVERGENCE = 0.05;

/** A cheap prefilter: only these lines can carry a reading or a compaction. */
const RELEVANT_LINE = /"usage"|compact_boundary/;

function parsedEntry(line) {
  if (!RELEVANT_LINE.test(line)) return null;
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

/** Decoded one line at a time: a whole transcript can outgrow the longest string Node can hold. */
export function* transcriptLines(bytes) {
  let start = 0;
  while (start < bytes.length) {
    const newline = bytes.indexOf(0x0a, start);
    const end = newline === -1 ? bytes.length : newline;
    yield bytes.toString('utf8', start, end);
    start = end + 1;
  }
}

/**
 * One row per compaction in one transcript, with the last two main-chain
 * readings since the previous compaction. The hook may see the transcript one
 * entry late, so the second-to-last reading is the latest it surely saw.
 *
 * @param {Iterable<string>} lines
 */
export function boundaryRows(lines) {
  const rows = [];
  let lastReading = null;
  let secondLastReading = null;
  for (const line of lines) {
    const entry = parsedEntry(line);
    if (!entry) continue;
    if (entry.subtype === 'compact_boundary') {
      const metadata = entry.compactMetadata ?? {};
      const sidechain = entry.isSidechain === true;
      rows.push({
        version: entry.version ?? null,
        trigger: metadata.trigger ?? null,
        precomputed: metadata.precomputed === true,
        preTokens: metadata.preTokens ?? null,
        sidechain,
        lastReading,
        secondLastReading,
      });
      if (!sidechain) {
        lastReading = null;
        secondLastReading = null;
      }
      continue;
    }
    const reading = contextUsageOf(entry);
    if (reading == null) continue;
    secondLastReading = lastReading;
    lastReading = reading;
  }
  return rows;
}

/** The one pairing rule: the verdict judges these rows, and the report prints a divergence only for them. */
function isPaired(row) {
  return !row.sidechain && row.lastReading != null && Number.isFinite(row.preTokens) && row.preTokens > 0;
}

function divergenceOf(row) {
  return Math.abs(row.lastReading - row.preTokens) / row.preTokens;
}

/**
 * Subagent compactions are reported but never judged: the hook acts only on
 * the main chain. Manual compactions are paired but not held to the
 * threshold, since someone chose when they happened.
 */
export function calibrationVerdict(rows, { installedVersion, threshold }) {
  const mainChain = rows.filter((row) => !row.sidechain);
  const paired = mainChain.filter(isPaired);
  const failures = [];
  if (paired.length === 0) failures.push({ kind: 'no-pair' });
  for (const row of paired) {
    const divergence = divergenceOf(row);
    if (divergence > MAX_DIVERGENCE) failures.push({ kind: 'divergence', row, divergence });
  }
  const sampled = mainChain.filter((row) => row.trigger === 'auto' && row.version === installedVersion);
  if (sampled.length === 0) failures.push({ kind: 'unsampled', installedVersion });
  for (const row of sampled) {
    if (!Number.isFinite(row.preTokens) || row.preTokens <= threshold) failures.push({ kind: 'early-compaction', row });
    else if (row.secondLastReading == null || row.secondLastReading < threshold) failures.push({ kind: 'below-threshold', row });
  }
  return { passed: failures.length === 0, failures, rows };
}

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function describeFailure(failure, threshold) {
  const { row } = failure;
  switch (failure.kind) {
    case 'no-pair':
      return 'no main-chain compaction has a reading before it';
    case 'unsampled':
      return `no automatic compaction is recorded on the installed version ${failure.installedVersion}`;
    case 'divergence':
      return `${row.version} ${row.trigger}: reading ${row.lastReading} differs from preTokens ${row.preTokens} by ${formatPercent(failure.divergence)}`;
    case 'early-compaction':
      return `${row.version} ${row.trigger}: preTokens ${row.preTokens} is not above the threshold ${threshold}`;
    case 'below-threshold':
      return `${row.version} ${row.trigger}: second-to-last reading ${row.secondLastReading} is below the threshold ${threshold} (preTokens ${row.preTokens})`;
  }
}

/** Rows carry no file path: the report is pasted into a PR, and the paths name other projects. */
export function calibrationReport(verdict, { installedVersion, threshold }) {
  const rows = [...verdict.rows].sort((a, b) => String(a.version).localeCompare(String(b.version), undefined, { numeric: true }));
  const lines = [
    `installed version: ${installedVersion}`,
    `wrap-up threshold: ${threshold}`,
    `compactions: ${rows.length} (${rows.filter((row) => row.sidechain).length} on subagent transcripts, reported only)`,
    '',
    'version | trigger | precomputed | preTokens | last reading | second-to-last | divergence | subagent',
    ...rows.map((row) =>
      [row.version, row.trigger, row.precomputed, row.preTokens, row.lastReading, row.secondLastReading, isPaired(row) ? formatPercent(divergenceOf(row)) : '-', row.sidechain].join(' | '),
    ),
    '',
    ...verdict.failures.map((failure) => `FAILED: ${describeFailure(failure, threshold)}`),
    `VERDICT: ${verdict.passed ? 'PASS' : 'FAIL'}`,
  ];
  return lines.join('\n');
}

function transcriptFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const path = join(dir, item.name);
    if (item.isDirectory()) return transcriptFiles(path);
    return item.name.endsWith('.jsonl') ? [path] : [];
  });
}

function installedClaudeVersion() {
  const result = spawnSync('claude', ['--version'], { encoding: 'utf8', windowsHide: true });
  const version = /^(\d+\.\d+\.\d+)/.exec(result.stdout ?? '');
  if (!version) throw new Error(`cannot read the installed version from claude --version: ${result.stderr || result.error?.message}`);
  return version[1];
}

function main(argv) {
  const projectsDir = argv[0] ?? join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
  const settings = { installedVersion: installedClaudeVersion(), threshold: wrapupThreshold() };
  const rows = transcriptFiles(projectsDir).flatMap((file) => {
    const bytes = readFileSync(file);
    return bytes.includes('compact_boundary') ? boundaryRows(transcriptLines(bytes)) : [];
  });
  const verdict = calibrationVerdict(rows, settings);
  console.log(calibrationReport(verdict, settings));
  return verdict.passed ? 0 : 1;
}

const isDirectRun = process.argv[1]?.endsWith('context-usage-calibration.mjs');
if (isDirectRun) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`context-usage-calibration: ${error.message}`);
    process.exitCode = 2;
  }
}
