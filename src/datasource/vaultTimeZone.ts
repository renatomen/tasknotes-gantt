/**
 * TaskNotes' vault time zone, read off the running TaskNotes plugin (it has no
 * public API for it), and "now" on that zone's wall clock.
 *
 * The Gantt lays its days out in device-local dates, so the vault's now is
 * returned as a Date whose local fields equal the vault wall clock: the
 * today line then lands on the vault day at the vault time.
 */

/** mdbase.yaml's zone wins over TaskNotes' own setting, as in TaskNotes 5.2.0. */
export function readVaultTimeZone(taskNotesPlugin: unknown): string | undefined {
  const collection = propertyOf(propertyOf(taskNotesPlugin, 'vaultTimeZoneService'), 'collectionTimeZone');
  return (
    namedTimeZone(collection) ??
    namedTimeZone(propertyOf(propertyOf(taskNotesPlugin, 'settings'), 'vaultTimeZone'))
  );
}

export function vaultNow(taskNotesPlugin: unknown, instant: Date): Date {
  const zone = readVaultTimeZone(taskNotesPlugin);
  return zone === undefined ? new Date(instant.getTime()) : wallClockIn(zone, instant);
}

function propertyOf(owner: unknown, key: string): unknown {
  return typeof owner === 'object' && owner !== null
    ? (owner as Record<string, unknown>)[key]
    : undefined;
}

/** Mirrors TaskNotes' namedTimeZone: "local", blanks and unknown names mean no zone. */
function namedTimeZone(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^[A-Za-z]/.test(value) || value.toLowerCase() === 'local') {
    return undefined;
  }
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function wallClockIn(zone: string, instant: Date): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const field = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);
  return new Date(
    field('year'),
    field('month') - 1,
    field('day'),
    field('hour'),
    field('minute'),
    field('second'),
    instant.getMilliseconds(),
  );
}
