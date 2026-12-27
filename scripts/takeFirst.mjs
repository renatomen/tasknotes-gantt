/**
 * Removes the first item that matches from the list and returns it, so no item
 * answers for two. Returns undefined, and leaves the list alone, when none does.
 * @template T
 * @param {T[]} items
 * @param {(item:T) => boolean} matches
 * @returns {T | undefined}
 */
export function takeFirst(items, matches) {
  const index = items.findIndex(matches);
  return index === -1 ? undefined : items.splice(index, 1)[0];
}
