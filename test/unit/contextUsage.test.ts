import { contextUsageOf, wrapupThreshold } from '../../scripts/context-usage.mjs';
import { boundaryRows, calibrationReport, calibrationVerdict, transcriptLines } from '../../scripts/context-usage-calibration.mjs';

/**
 * Whether a wrap-up hook can fire ahead of compaction is decided on real
 * transcripts by the calibration probe. These cases pin its pure core on
 * hand-built transcripts; the harness's own `preTokens` is the oracle the
 * probe's real run is judged against.
 */
const INSTALLED = '2.1.337';
const OLDER = '2.1.336';
const THRESHOLD = 180_000;

interface Usage {
  input_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}

function usageOf(total: number): Usage {
  return { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: total - 1010 };
}

function assistant(total: number, { sidechain = false } = {}): string {
  return JSON.stringify({ type: 'assistant', isSidechain: sidechain, message: { usage: usageOf(total) } });
}

interface Compaction {
  version?: string;
  trigger?: string;
  preTokens: number;
  sidechain?: boolean;
  precomputed?: boolean;
}

function boundary({ version = INSTALLED, trigger = 'auto', preTokens, sidechain = false, precomputed = true }: Compaction): string {
  return JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: sidechain, version, compactMetadata: { trigger, preTokens, precomputed } });
}

function compactionAfter(readings: number[], compaction: Compaction): string[] {
  return [...readings.map((total) => assistant(total)), boundary(compaction)];
}

function verdictOf(transcripts: string[][]) {
  return calibrationVerdict(transcripts.flatMap((lines) => boundaryRows(lines)), { installedVersion: INSTALLED, threshold: THRESHOLD });
}

function failureKinds(transcripts: string[][]): string[] {
  return verdictOf(transcripts).failures.map((failure: { kind: string }) => failure.kind);
}

const INSTALLED_SAMPLE = compactionAfter([185_000, 190_000], { preTokens: 191_000 });

describe('contextUsageOf', () => {
  it('sums the input, cache-creation and cache-read tokens of a main-chain assistant entry', () => {
    const entry = { type: 'assistant', isSidechain: false, message: { usage: { input_tokens: 12, cache_creation_input_tokens: 3_400, cache_read_input_tokens: 150_000 } } };

    expect(contextUsageOf(entry)).toBe(153_412);
  });

  it('reads nothing from a sidechain entry, a non-assistant entry or an entry without usage', () => {
    expect(contextUsageOf(JSON.parse(assistant(150_000, { sidechain: true })))).toBeNull();
    expect(contextUsageOf({ type: 'user', isSidechain: false, message: { usage: usageOf(150_000) } })).toBeNull();
    expect(contextUsageOf({ type: 'assistant', isSidechain: false, message: {} })).toBeNull();
  });

  it('reads nothing from a usage object that carries no token count, rather than a reading of zero', () => {
    expect(contextUsageOf({ type: 'assistant', isSidechain: false, message: { usage: {} } })).toBeNull();
  });
});

describe('wrapupThreshold', () => {
  it('is 180,000 with no override, and TNG_WRAPUP_TOKENS replaces it', () => {
    expect(wrapupThreshold({})).toBe(180_000);
    expect(wrapupThreshold({ TNG_WRAPUP_TOKENS: '150000' })).toBe(150_000);
  });

  it('shrinks to 45% of a smaller auto-compact window, unless TNG_WRAPUP_TOKENS overrides it', () => {
    expect(wrapupThreshold({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '100000' })).toBe(45_000);
    expect(wrapupThreshold({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '100000', TNG_WRAPUP_TOKENS: '150000' })).toBe(150_000);
  });

  it('never rises above 180,000 for a larger auto-compact window', () => {
    expect(wrapupThreshold({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1000000' })).toBe(180_000);
  });

  it('ignores a TNG_WRAPUP_TOKENS that is not a positive count', () => {
    expect(wrapupThreshold({ TNG_WRAPUP_TOKENS: '-5' })).toBe(180_000);
    expect(wrapupThreshold({ TNG_WRAPUP_TOKENS: 'abc' })).toBe(180_000);
  });
});

describe('boundaryRows', () => {
  it('pairs each compaction with the last two main-chain readings before it', () => {
    const rows = boundaryRows([...compactionAfter([150_000, 170_000], { version: OLDER, preTokens: 171_000 }), ...compactionAfter([60_000, 190_000], { preTokens: 192_000 })]);

    expect(rows).toEqual([
      expect.objectContaining({ version: OLDER, trigger: 'auto', preTokens: 171_000, lastReading: 170_000, secondLastReading: 150_000 }),
      expect.objectContaining({ version: INSTALLED, trigger: 'auto', preTokens: 192_000, lastReading: 190_000, secondLastReading: 60_000 }),
    ]);
  });

  it('starts each compaction’s readings afresh, never carrying one over from before the previous compaction', () => {
    const [, row] = boundaryRows([...compactionAfter([150_000, 170_000], { preTokens: 171_000 }), ...compactionAfter([60_000], { preTokens: 61_000 })]);

    expect(row).toMatchObject({ lastReading: 60_000, secondLastReading: null });
  });

  it('keeps the main-chain readings across a subagent compaction in the same transcript', () => {
    const [, row] = boundaryRows([assistant(185_000), boundary({ preTokens: 50_000, sidechain: true }), assistant(190_000), boundary({ preTokens: 191_000 })]);

    expect(row).toMatchObject({ lastReading: 190_000, secondLastReading: 185_000 });
  });

  it('ignores a later sidechain reading in favor of the main-chain one', () => {
    const [row] = boundaryRows([assistant(150_000), assistant(170_000), assistant(20_000, { sidechain: true }), boundary({ preTokens: 171_000 })]);

    expect(row).toMatchObject({ lastReading: 170_000, secondLastReading: 150_000 });
  });

  it('skips a line that does not parse instead of reading it', () => {
    const [row] = boundaryRows([assistant(150_000), assistant(170_000), '{"type":"assistant","message":{"usage":{"input_tok', boundary({ preTokens: 171_000 })]);

    expect(row).toMatchObject({ lastReading: 170_000, secondLastReading: 150_000 });
  });
});

describe('transcriptLines', () => {
  it('decodes a transcript line by line, keeping multibyte text and a last line with no newline', () => {
    const bytes = Buffer.from('{"a":"é"}\n{"b":1}\n{"c":2}', 'utf8');

    expect([...transcriptLines(bytes)]).toEqual(['{"a":"é"}', '{"b":1}', '{"c":2}']);
  });
});

describe('calibrationVerdict', () => {
  it('fails a pair whose reading differs from preTokens by 6%, and passes one that differs by 2%', () => {
    const sixPercent = compactionAfter([150_000, 188_000], { version: OLDER, preTokens: 200_000 });
    const twoPercent = compactionAfter([150_000, 196_000], { version: OLDER, preTokens: 200_000 });

    expect(failureKinds([sixPercent, INSTALLED_SAMPLE])).toEqual(['divergence']);
    expect(failureKinds([twoPercent, INSTALLED_SAMPLE])).toEqual([]);
  });

  it('fails a corpus with no compaction at all, as unpaired and unsampled', () => {
    expect(failureKinds([[assistant(150_000)]])).toEqual(['no-pair', 'unsampled']);
  });

  it('fails when no compaction could be paired with a reading at all', () => {
    const unpaired = [boundary({ version: OLDER, preTokens: 171_000 })];

    expect(failureKinds([unpaired, INSTALLED_SAMPLE.slice(-1)])).toEqual(['no-pair', 'below-threshold']);
  });

  it('judges no subagent compaction, so one alone on the installed version leaves it unsampled', () => {
    const subagent = [assistant(1_000, { sidechain: true }), assistant(2_000, { sidechain: true }), boundary({ preTokens: 150_000, sidechain: true })];
    const olderPaired = compactionAfter([185_000, 190_000], { version: OLDER, preTokens: 191_000 });

    expect(failureKinds([subagent, olderPaired])).toEqual(['unsampled']);
  });

  it('fails an automatic compaction on the installed version at or below the threshold, though both readings reached it', () => {
    const below = compactionAfter([180_000, 180_000], { preTokens: 179_000 });
    const at = compactionAfter([180_000, 180_000], { preTokens: 180_000 });

    expect(failureKinds([below, INSTALLED_SAMPLE])).toEqual(['early-compaction']);
    expect(failureKinds([at, INSTALLED_SAMPLE])).toEqual(['early-compaction']);
  });

  it('fails an automatic compaction on the installed version whose preTokens is not a number', () => {
    const unreadable = [assistant(185_000), assistant(190_000), JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: false, version: INSTALLED, compactMetadata: { trigger: 'auto', preTokens: 'unknown' } })];

    expect(failureKinds([unreadable, INSTALLED_SAMPLE])).toEqual(['early-compaction']);
  });

  it('fails an automatic compaction on the installed version that records no preTokens to compare with', () => {
    const uncounted = [assistant(185_000), assistant(190_000), JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: false, version: INSTALLED, compactMetadata: { trigger: 'auto' } })];
    const olderPaired = compactionAfter([185_000, 190_000], { version: OLDER, preTokens: 191_000 });

    expect(failureKinds([uncounted, olderPaired])).toEqual(['early-compaction']);
  });

  it('fails when only the last reading crossed the threshold, since the hook may lag that one', () => {
    const lagging = compactionAfter([179_000, 199_000], { preTokens: 200_000 });

    expect(failureKinds([lagging, INSTALLED_SAMPLE])).toEqual(['below-threshold']);
  });

  it('passes that missed compaction when it ran on an older version and the installed one reached the threshold in time', () => {
    const olderMiss = compactionAfter([176_000, 177_000], { version: OLDER, preTokens: 180_000 });

    expect(verdictOf([olderMiss, INSTALLED_SAMPLE])).toMatchObject({ passed: true, failures: [] });
  });

  it('reports a manual compaction on the installed version without failing on its size', () => {
    const manual = compactionAfter([90_000, 99_000], { trigger: 'manual', preTokens: 100_000 });

    const verdict = verdictOf([manual, INSTALLED_SAMPLE]);

    expect(verdict.rows).toContainEqual(expect.objectContaining({ trigger: 'manual', preTokens: 100_000 }));
    expect(verdict.passed).toBe(true);
  });

  it('fails when the installed version has no automatic compaction on record, however well older pairs agree', () => {
    const olderOnly = compactionAfter([185_000, 190_000], { version: OLDER, preTokens: 191_000 });

    expect(failureKinds([olderOnly])).toEqual(['unsampled']);
  });
});

describe('calibrationReport', () => {
  it('names each failure and ends on the verdict, so the pasted report carries its own conclusion', () => {
    const olderOnly = compactionAfter([185_000, 190_000], { version: OLDER, preTokens: 191_000 });
    const settings = { installedVersion: INSTALLED, threshold: THRESHOLD };

    const report = calibrationReport(verdictOf([olderOnly]), settings).split('\n');

    expect(report).toContain(`FAILED: no automatic compaction is recorded on the installed version ${INSTALLED}`);
    expect(report.at(-1)).toBe('VERDICT: FAIL');
  });

  it('lists every compaction in version order, with its readings, divergence and whether it was precomputed', () => {
    const installed = compactionAfter([185_000, 190_000], { preTokens: 191_000 });
    const olderUnpaired = [boundary({ version: OLDER, preTokens: 171_000, precomputed: false })];
    const settings = { installedVersion: INSTALLED, threshold: THRESHOLD };

    const report = calibrationReport(verdictOf([installed, olderUnpaired]), settings).split('\n');

    const header = report.indexOf('version | trigger | precomputed | preTokens | last reading | second-to-last | divergence | subagent');
    expect(report.slice(header + 1, header + 3)).toEqual([
      `${OLDER} | auto | false | 171000 |  |  | - | false`,
      `${INSTALLED} | auto | true | 191000 | 190000 | 185000 | 0.5% | false`,
    ]);
  });

  it('prints no divergence for a compaction the verdict never pairs: a subagent’s, or one with no numeric preTokens', () => {
    const subagentAmidMainReadings = [assistant(185_000), boundary({ version: OLDER, preTokens: 50_000, sidechain: true })];
    const unreadable = [assistant(190_000), JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: false, version: OLDER, compactMetadata: { trigger: 'auto', preTokens: 'unknown' } })];
    const uncounted = [assistant(190_000), JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: false, version: OLDER, compactMetadata: { trigger: 'auto' } })];
    const settings = { installedVersion: INSTALLED, threshold: THRESHOLD };

    const report = calibrationReport(verdictOf([subagentAmidMainReadings, unreadable, uncounted]), settings).split('\n');

    const olderRows = report.filter((line) => line.startsWith(`${OLDER} |`));
    expect(olderRows.map((line) => line.split(' | ')[6])).toEqual(['-', '-', '-']);
  });
});
