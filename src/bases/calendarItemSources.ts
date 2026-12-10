/**
 * Register-side provider of concrete calendar-item sources.
 *
 * Bridges the per-view "Calendar items" toggles to the controller's
 * `createCalendarItemSources` dep: the toggles are read fresh on every
 * `provide()` (provider-closure pattern), and each opted-in family gets its
 * concrete source over the injected TaskNotes read/event seams. Pure DI — no
 * Obsidian imports — so the wiring is unit-testable without a vault.
 *
 * Two deliberate lifecycle rules:
 *
 * 1. **Recurring is always on; event families are created once and retained.**
 *    The recurring source is created on the FIRST `provide()` regardless of
 *    its toggle: the recurring engine emits recorded (completed/skipped)
 *    instances and materialized occurrences with the family toggle off — the
 *    TaskNotes calendar's semantics — so a fresh default view must collect it
 *    for dataset parity. Event-emitting families (time entries, timeblocks,
 *    property events) emit nothing while off, so they are created lazily on
 *    the first toggle-on and stay provided after opt-out. External calendars
 *    instead retire when their plugin handle or visible-feed set disappears,
 *    because no live source remains to publish loading-state completion.
 *    Identity stays stable while each source remains active because the
 *    controller's batch cache keys on the source object.
 * 2. **Config flips ride the epoch.** The controller reuses a source's cached
 *    batch while its epoch is unchanged, and the sources' own epochs track
 *    only their data-change events — so a config revision (bumped whenever the
 *    observed toggle values, property pickers, visible external feeds, or
 *    TaskNotes' vault time zone change between provides) is folded into every
 *    provided epoch. Both components only ever grow, so the sum is monotonic
 *    and equal only when neither changed.
 *
 * @module bases/calendarItemSources
 */

import {
  createExternalCalendarSource,
  createPropertyEventSource,
  createRecurringInstanceSource,
  createTimeblockSource,
  createTimeEntrySource,
  type CalendarDerivationWindow,
  type CalendarItemQueryContext,
  type CalendarItemSource,
  type DailyNoteTimeblocks,
  type LocalDay,
  type TaskReferenceResolver,
} from '../datasource/calendarItems';
import type { TaskNotesTaskInfo } from '../datasource/TaskNotesSource';
import { readVaultTimeZone } from '../datasource/vaultTimeZone';
import type { TimerScheduler } from './scheduler';
import {
  calendarItemTogglesSignatureTag,
  type CalendarItemToggles,
} from './calendarItemOptions';

/** A concrete family source plus its subscription disposer. */
interface DisposableCalendarItemSource extends CalendarItemSource {
  dispose(): void;
}

/** Degrade/loading flags observed on one external-calendar collect. */
export interface ExternalBatchFlags {
  degraded: boolean;
  loading: boolean;
}

/** The seams the provider wires the family sources over (all injected). */
export interface CalendarItemSourceDeps {
  /** The per-view calendar-item toggles, read fresh on every provide/collect. */
  toggles(): CalendarItemToggles;
  /** The full TaskNotes task list (canonical, field-mapper-resolved fields). */
  listTasks(): Promise<readonly TaskNotesTaskInfo[]> | readonly TaskNotesTaskInfo[];
  /** TaskNotes change-event seam driving the sources' epochs; absent when TaskNotes is. */
  subscribe?(handler: (eventName: string, payload?: unknown) => void): () => void;
  /** Live TaskNotes API identity; a replacement invalidates cached family batches. */
  taskNotesIdentity?(): unknown;
  /** Resolves `recurrence_parent` references to vault note paths. */
  resolveTaskReference?: TaskReferenceResolver;
  /**
   * Bases data-change seam driving the property-event epoch: the view fires
   * the subscribed handlers whenever the entry signature changes (a genuine
   * Bases data/property change), so the cached batch re-derives from the
   * current entries. Absent → the epoch rides config revisions only.
   */
  subscribeBasesData?(handler: () => void): () => void;
  /**
   * Daily notes intersecting the derivation window (timeblock family).
   * Absent → the family cannot derive and is never created.
   */
  listDailyNotes?(
    window: CalendarDerivationWindow,
  ): Promise<readonly DailyNoteTimeblocks[]> | readonly DailyNoteTimeblocks[];
  /** Earliest configured Daily Note, independent of the current window. */
  earliestDailyNoteDay?(): LocalDay | null;
  /** The timeblock watch's epoch (daily-note liveness); absent → constant. */
  timeblockEpoch?(): number;
  /** Live Daily Notes enabled/folder/format fingerprint. */
  dailyNotesConfigTag?(): string;
  /**
   * Opaque TaskNotes plugin handle. Feeds the external-calendar family's
   * guarded service reads (absent → that family is never created) and
   * TaskNotes' vault time zone for recurring days and the config tag (absent
   * → the device zone).
   */
  getTaskNotesPlugin?(): unknown;
  /** Per-view visible external feed keys, read fresh on every provide/collect. */
  visibleExternalFeeds?(): ReadonlySet<string>;
  /** Timer surface for the external source's fetch-free fallback poll. */
  scheduler?: TimerScheduler;
  /** External data-changed hook — the host schedules a refresh so a bump repaints. */
  onExternalEpochBump?(): void;
  /** Observes each external collect's degrade/loading flags (Notice + indicator wiring). */
  onExternalBatchFlags?(flags: ExternalBatchFlags): void;
}

/** What the view holds per mount: the dep the controller calls, plus teardown. */
export interface CalendarItemSourcesProvider {
  /** The currently provided family sources (the `createCalendarItemSources` dep). */
  provide(): readonly CalendarItemSource[];
  /**
   * The external-calendar source's raw epoch (0 before the source exists) —
   * folded into the view's entry signature as an epoch tag.
   */
  externalEpoch(): number;
  /** Release every created source's subscriptions and timers. */
  dispose(): void;
}

/** The TaskNotes source slice calendar-item families consume. */
export interface TaskNotesCalendarReadSource {
  listTaskInfos(): Promise<readonly TaskNotesTaskInfo[]> | readonly TaskNotesTaskInfo[];
  subscribe(handler: (eventName: string, payload?: unknown) => void): () => void;
}

/** Dependencies for a live TaskNotes calendar-source binding. */
export interface TaskNotesCalendarBindingDeps {
  identity(): unknown;
  createSource(): Promise<TaskNotesCalendarReadSource | null>;
}

/**
 * Keep calendar-item reads and change subscriptions bound to the current
 * TaskNotes API object. Source replacement is observed lazily by the next
 * collect, while the provider's identity epoch makes that collect unavoidable.
 */
export function createTaskNotesCalendarBinding(deps: TaskNotesCalendarBindingDeps): {
  identity(): unknown;
  listTasks(): Promise<readonly TaskNotesTaskInfo[]>;
  subscribe(handler: (eventName: string, payload?: unknown) => void): () => void;
} {
  const handlers = new Set<(eventName: string, payload?: unknown) => void>();
  let source: TaskNotesCalendarReadSource | null = null;
  let resolvedIdentity: unknown;
  let resolved = false;
  let sourceUnsubscribe: (() => void) | undefined;
  let resolving: Promise<void> | null = null;

  const forward = (eventName: string, payload?: unknown): void => {
    for (const handler of handlers) handler(eventName, payload);
  };

  const wireCurrentSource = (): void => {
    if (source === null || handlers.size === 0 || sourceUnsubscribe) return;
    sourceUnsubscribe = source.subscribe(forward);
  };

  const replaceSource = (next: TaskNotesCalendarReadSource | null, identity: unknown): void => {
    sourceUnsubscribe?.();
    sourceUnsubscribe = undefined;
    source = next;
    resolvedIdentity = identity;
    resolved = true;
    wireCurrentSource();
  };

  const resolveCurrentSource = async (): Promise<void> => {
    const identity = deps.identity();
    if (resolved && identity === resolvedIdentity) return;
    if (resolving) {
      await resolving;
      if (deps.identity() !== resolvedIdentity) await resolveCurrentSource();
      return;
    }
    resolving = (async () => {
      const next = await deps.createSource();
      if (deps.identity() === identity) replaceSource(next, identity);
    })();
    try {
      await resolving;
    } finally {
      resolving = null;
    }
    if (!resolved || deps.identity() !== resolvedIdentity) await resolveCurrentSource();
  };

  return {
    identity: deps.identity,
    listTasks: async () => {
      await resolveCurrentSource();
      return source ? await source.listTaskInfos() : [];
    },
    subscribe: (handler) => {
      handlers.add(handler);
      wireCurrentSource();
      return () => {
        handlers.delete(handler);
        if (handlers.size === 0) {
          sourceUnsubscribe?.();
          sourceUnsubscribe = undefined;
        }
      };
    },
  };
}

/** Build the per-mount calendar-item sources provider over injected seams. */
export function createCalendarItemSourcesProvider(
  deps: CalendarItemSourceDeps,
): CalendarItemSourcesProvider {
  let recurring: DisposableCalendarItemSource | null = null;
  let timeEntries: DisposableCalendarItemSource | null = null;
  let timeblocks: DisposableCalendarItemSource | null = null;
  let propertyEvents: DisposableCalendarItemSource | null = null;
  let external: DisposableCalendarItemSource | null = null;
  let externalTaskNotesPlugin: unknown;
  let configRevision = 0;
  let lastConfigTag: string | null = null;
  let lastTaskNotesIdentity: unknown;
  let taskNotesIdentityObserved = false;
  const wrappers = new Map<DisposableCalendarItemSource, CalendarItemSource>();

  // Stable wrapper identity per source: the controller's batch cache keys on
  // the provided object, so a fresh wrapper per provide() would defeat it.
  const withConfigEpoch = (source: DisposableCalendarItemSource): CalendarItemSource => {
    const existing = wrappers.get(source);
    if (existing) {
      return existing;
    }
    const wrapper: CalendarItemSource = {
      family: source.family,
      ...(source.windowStartAnchor
        ? { windowStartAnchor: () => source.windowStartAnchor!() }
        : {}),
      epoch: () => source.epoch() + configRevision,
      collect: (context: CalendarItemQueryContext) => source.collect(context),
    };
    wrappers.set(source, wrapper);
    return wrapper;
  };

  const sharedSeams = {
    listTasks: deps.listTasks,
    ...(deps.subscribe ? { subscribe: deps.subscribe } : {}),
  };

  const visibleExternalFeeds = (): ReadonlySet<string> =>
    deps.visibleExternalFeeds?.() ?? new Set<string>();

  /** Read live: TaskNotes changes it without an event the sources observe. */
  const readCurrentVaultTimeZone = (): string | undefined =>
    readVaultTimeZone(deps.getTaskNotesPlugin?.());

  /**
   * Everything a cached batch must invalidate on beyond the sources' own data
   * epochs: the toggle bits, the property-event pickers (their family's read
   * targets), the visible external feed keys, and TaskNotes' vault time zone.
   * Compared per provide; a change bumps the config revision folded into
   * every provided epoch.
   */
  const configTag = (toggles: CalendarItemToggles, visibleFeeds: ReadonlySet<string>): string =>
    JSON.stringify([
      calendarItemTogglesSignatureTag(toggles),
      [toggles.propertyEventStart, toggles.propertyEventEnd, toggles.propertyEventTitle],
      [...visibleFeeds].sort((a, b) => a.localeCompare(b)),
      deps.dailyNotesConfigTag?.() ?? '',
      readCurrentVaultTimeZone() ?? '',
    ]);

  const createRecurring = (): DisposableCalendarItemSource =>
    createRecurringInstanceSource({
      ...sharedSeams,
      toggles: () => {
        const current = deps.toggles();
        return {
          showRecurring: current.showRecurring,
          showCompletedRecurringInstances: current.showCompletedRecurringInstances,
          showSkippedRecurringInstances: current.showSkippedRecurringInstances,
        };
      },
      ...(deps.resolveTaskReference ? { resolveTaskReference: deps.resolveTaskReference } : {}),
      timezone: readCurrentVaultTimeZone,
    });

  const createTimeEntries = (): DisposableCalendarItemSource =>
    createTimeEntrySource({
      ...sharedSeams,
      toggles: () => ({ showTimeEntries: deps.toggles().showTimeEntries }),
      timezone: readCurrentVaultTimeZone,
    });

  const createTimeblocks = (
    listDailyNotes: NonNullable<CalendarItemSourceDeps['listDailyNotes']>,
  ): DisposableCalendarItemSource => {
    const source = createTimeblockSource({
      listDailyNotes,
      toggles: () => ({ showTimeblocks: deps.toggles().showTimeblocks }),
      ...(deps.earliestDailyNoteDay
        ? { earliestDailyNoteDay: deps.earliestDailyNoteDay }
        : {}),
      ...(deps.timeblockEpoch ? { epoch: deps.timeblockEpoch } : {}),
    });
    // The timeblock watch (the epoch's owner) is disposed by the view wiring;
    // the source itself holds no subscription.
    return { ...source, dispose: () => {} };
  };

  const createPropertyEvents = (): DisposableCalendarItemSource =>
    createPropertyEventSource({
      toggles: () => {
        const current = deps.toggles();
        return {
          showPropertyBasedEvents: current.showPropertyBasedEvents,
          propertyEventStart: current.propertyEventStart,
          propertyEventEnd: current.propertyEventEnd,
          propertyEventTitle: current.propertyEventTitle,
        };
      },
      timezone: readCurrentVaultTimeZone,
      ...(deps.subscribeBasesData
        ? {
            subscribe: (handler: (eventName: string, payload?: unknown) => void) =>
              deps.subscribeBasesData!(() => handler('bases-data-changed')),
          }
        : {}),
    });

  const createExternal = (
    taskNotesPlugin: unknown,
    scheduler: TimerScheduler,
  ): DisposableCalendarItemSource => {
    const source = createExternalCalendarSource({
      getTaskNotesPlugin: () => taskNotesPlugin,
      visibleFeeds: visibleExternalFeeds,
      scheduler,
      timezone: readCurrentVaultTimeZone,
      ...(deps.onExternalEpochBump ? { onEpochBump: deps.onExternalEpochBump } : {}),
    });
    let disposed = false;
    return {
      family: source.family,
      epoch: source.epoch,
      collect: async (context) => {
        const batch = await source.collect(context);
        // A collect that resolves AFTER this source was retired/replaced (an
        // older, superseded recompute reaching here past a slow earlier calendar
        // source) must not publish its now-stale flags over the live view state,
        // or a later refresh could resurrect an old "Fetching external events…"
        // banner or clear a real one. retireExternal already emits the cleared
        // flags synchronously; a disposed source stays silent.
        if (!disposed) {
          deps.onExternalBatchFlags?.({
            degraded: batch.degraded === true,
            loading: batch.loading === true,
          });
        }
        return batch;
      },
      dispose: () => {
        disposed = true;
        source.dispose();
      },
    };
  };

  const retireExternal = (): void => {
    const retiredExternal = external;
    if (retiredExternal === null) return;
    external = null;
    externalTaskNotesPlugin = undefined;
    wrappers.delete(retiredExternal);
    try {
      retiredExternal.dispose();
    } catch {
      // Released as far as the retired plugin services allow.
    }
    deps.onExternalBatchFlags?.({ degraded: false, loading: false });
  };

  return {
    provide(): readonly CalendarItemSource[] {
      const toggles = deps.toggles();
      const visibleFeeds = visibleExternalFeeds();
      const tag = configTag(toggles, visibleFeeds);
      const taskNotesIdentity = deps.taskNotesIdentity?.();
      const configChanged = lastConfigTag !== null && tag !== lastConfigTag;
      const taskNotesChanged =
        taskNotesIdentityObserved && taskNotesIdentity !== lastTaskNotesIdentity;
      if (configChanged || taskNotesChanged) {
        configRevision += 1;
      }
      lastConfigTag = tag;
      lastTaskNotesIdentity = taskNotesIdentity;
      taskNotesIdentityObserved = true;

      recurring ??= createRecurring();
      if (toggles.showTimeEntries) {
        timeEntries ??= createTimeEntries();
      }
      if (toggles.showTimeblocks && deps.listDailyNotes) {
        timeblocks ??= createTimeblocks(deps.listDailyNotes.bind(deps));
      }
      if (toggles.showPropertyBasedEvents) {
        propertyEvents ??= createPropertyEvents();
      }
      const taskNotesPlugin = deps.getTaskNotesPlugin?.();
      const hasPlugin = taskNotesPlugin != null;
      // Retire only when the plugin is gone or replaced — NEVER on a transient
      // empty feed set. A provider calendar that vanishes from getAvailableCalendars
      // during a reconnect/resync must not tear down the listener + fallback timer
      // that observe its return; the source gates its own reads by visible feeds
      // (idling fetch-free while none are visible) and re-populates the instant a
      // still-configured feed reappears, instead of staying absent until an
      // unrelated Bases refresh rebuilds the source.
      if (external !== null && (!hasPlugin || taskNotesPlugin !== externalTaskNotesPlugin)) {
        retireExternal();
      }
      // Create the discovery watcher lazily, once a feed is actually visible;
      // keep it alive across later empties rather than recreating it each
      // reappearance (see retireExternal). Deliberately NOT created merely
      // because a provider is connected or the ICS service is failing: the Bases
      // view config is get-by-key only, so an opted-out view (no external feed
      // configured) is indistinguishable from one whose selected feed is
      // transiently absent at open — creating on infra presence would leave the
      // provider `data-changed` subscription scheduling recomputes for views
      // that opted out of external calendars. The transient-absent-at-open case
      // instead self-heals on the next Bases refresh.
      if (external === null && hasPlugin && visibleFeeds.size > 0 && deps.scheduler) {
        external = createExternal(taskNotesPlugin, deps.scheduler);
        externalTaskNotesPlugin = taskNotesPlugin;
      }

      const created = [recurring, timeEntries, timeblocks, propertyEvents, external];
      const sources: CalendarItemSource[] = [];
      for (const source of created) {
        if (source !== null) {
          sources.push(withConfigEpoch(source));
        }
      }
      return sources;
    },
    externalEpoch(): number {
      return external?.epoch() ?? 0;
    },
    dispose(): void {
      const created = [recurring, timeEntries, timeblocks, propertyEvents, external];
      try {
        for (const source of created) {
          // Each family releases in isolation: one throwing dispose must not
          // suppress sibling cleanup or the idempotency bookkeeping below.
          try {
            source?.dispose();
          } catch {
            // Released as far as that family allows.
          }
        }
      } finally {
        recurring = null;
        timeEntries = null;
        timeblocks = null;
        propertyEvents = null;
        external = null;
        externalTaskNotesPlugin = undefined;
        wrappers.clear();
      }
    },
  };
}
