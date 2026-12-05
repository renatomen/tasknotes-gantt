/**
 * How full a session's context is, read from its own transcript, and the point
 * at which a session should wrap up and hand over before compaction. The
 * transcript format is internal to Claude Code and changes between versions.
 */

/**
 * About 10% under the lowest compaction recorded on this machine (203,400,
 * a precomputed one): precomputed compactions fire well below any fixed share
 * of the window, so the threshold is an absolute count.
 */
export const DEFAULT_WRAPUP_TOKENS = 180_000;
const DEFAULT_AUTO_COMPACT_WINDOW = 400_000;
/** A smaller window compacts sooner, so the threshold keeps the same share of it. */
const SHARE_OF_WINDOW = DEFAULT_WRAPUP_TOKENS / DEFAULT_AUTO_COMPACT_WINDOW;

/**
 * The context the model saw on that turn: every input token, cached or not.
 * Subagent entries are another context, so only the main chain counts.
 *
 * @typedef {{ input_tokens?: number, cache_creation_input_tokens?: number, cache_read_input_tokens?: number }} Usage
 * @param {{ type?: string, isSidechain?: boolean, message?: { usage?: Usage } }} entry
 * @returns {number | null}
 */
export function contextUsageOf(entry) {
  if (entry?.type !== 'assistant' || entry.isSidechain) return null;
  const usage = entry.message?.usage;
  const counts = [usage?.input_tokens, usage?.cache_creation_input_tokens, usage?.cache_read_input_tokens].filter((count) => Number.isFinite(count));
  if (counts.length === 0) return null;
  return counts.reduce((sum, count) => sum + count, 0);
}

function positiveCount(value) {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : null;
}

/** @param {Record<string, string | undefined>} [env] */
export function wrapupThreshold(env = process.env) {
  const override = positiveCount(env.TNG_WRAPUP_TOKENS);
  if (override) return override;
  const window = positiveCount(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW);
  if (!window) return DEFAULT_WRAPUP_TOKENS;
  return Math.min(DEFAULT_WRAPUP_TOKENS, Math.floor(window * SHARE_OF_WINDOW));
}
