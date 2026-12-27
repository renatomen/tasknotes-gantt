/**
 * How the plugin reads a vault folder that a person typed into a setting.
 *
 * @module bases/vaultFolder
 */

/** The folder without any slashes after it. Scans from the end, because `/\/+$/` is slow on a long run of slashes. */
export function withoutTrailingSlashes(folder: string): string {
  let end = folder.length;
  while (folder.endsWith('/', end)) end -= 1;
  return folder.slice(0, end);
}
