/**
 * Fails a check of a pull request or a push, and says why where GitHub shows it.
 *
 * @module scripts/refusal
 */
export function refuse(reason, details = []) {
  console.log([`::error::${reason}`, ...details].join('\n'));
  process.exitCode = 1;
}
