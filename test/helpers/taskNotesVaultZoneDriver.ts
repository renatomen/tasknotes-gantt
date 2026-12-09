/**
 * Protocol driver for TaskNotes' vault time zone: the only place that knows
 * how TaskNotes 5.2 holds it on its running plugin.
 */
export interface TaskNotesZoneState {
  settingTimeZone: string;
  mdbaseTimeZone: string | undefined;
}

/**
 * The raw plugin handle, shaped as TaskNotes 5.2.0 exposes it: the setting as
 * typed, and the mdbase.yaml zone already resolved by its VaultTimeZoneService.
 */
export function startTaskNotes(state: TaskNotesZoneState): unknown {
  return {
    settings: { vaultTimeZone: state.settingTimeZone },
    vaultTimeZoneService: { collectionTimeZone: state.mdbaseTimeZone },
  };
}

/** What the Gantt's plugin lookup returns when TaskNotes is not installed. */
export function noTaskNotes(): unknown {
  return null;
}
