import { createCalendarItemSourcesProvider } from '../../src/bases/calendarItemSources';
import type { TimerScheduler } from '../../src/bases/scheduler';
import { readCalendarItemToggles } from '../../src/bases/calendarItemOptions';
import type {
  CalendarItem,
  CalendarItemFamily,
  CalendarItemQueryContext,
} from '../../src/datasource/calendarItems';
import { externalCalendarFeedKey } from '../../src/datasource/calendarItems';
import type { TaskNotesTaskInfo } from '../../src/datasource/TaskNotesSource';
import type { BasesEntry } from 'obsidian';

/**
 * Protocol driver for the calendar-event day specs: the only place that knows
 * how the Gantt turns TaskNotes' time entries, a note's event properties and
 * TaskNotes' calendar subscriptions into event days. Every read collects afresh from the sources the Gantt
 * provides.
 */
const DEFAULT_WINDOW = { startDate: '2026-03-01', endDateExclusive: '2026-03-15' } as const;
const MS_PER_MINUTE = 60_000;
const EVENT_START_PROPERTY = 'eventStart';
const EVENT_END_PROPERTY = 'eventEnd';
const SUBSCRIPTION_ID = 'team-calendar';
const TIMED_EVENT_MS = 60 * MS_PER_MINUTE;
/** Reads collect on demand, so the fallback poll never needs to run. */
const IDLE_SCHEDULER: TimerScheduler = {
  setTimeout: () => 0 as unknown as ReturnType<typeof setTimeout>,
  clearTimeout: () => {},
};

interface SubscribedEvent {
  id: string;
  subscriptionId: string;
  title: string;
  start: string;
  end?: string;
  allDay: boolean;
}

/**
 * A stand-in for TaskNotes' ICS subscription service: it holds the events the
 * spec gives it and answers the reads the Gantt makes, nothing more.
 */
function withSubscribedCalendar(taskNotesPlugin: unknown, events: readonly SubscribedEvent[]): unknown {
  return {
    ...(taskNotesPlugin as object),
    icsSubscriptionService: {
      getSubscriptions: () => [{ id: SUBSCRIPTION_ID, name: 'Team', enabled: true }],
      getAllEvents: () => events,
      getLastFetched: () => '2026-03-01T00:00:00Z',
    },
  };
}

export interface CalendarEventGantt {
  /** A session as TaskNotes wrote it; without `endsAs` it ends `minutes` after an offset-stamped start. */
  trackTime(startsAs: string, endsAs: string | undefined, minutes: number): void;
  readTrackedTimeDay(): Promise<string>;
  readTrackedTimeEndDay(): Promise<string>;
  addEventNote(startsAs: string, endsAs?: string): void;
  readPropertyEventDay(): Promise<string>;
  readPropertyEventEndDay(): Promise<string>;
  addSubscribedCalendarEvent(startsAs: string, shape: { allDay: boolean; noEnd: boolean }): void;
  readSubscribedCalendarEventDay(): Promise<string>;
  show(): Promise<void>;
}

export { readDeviceDay } from './deviceDay';

/** `windowStart` stands in for the first day the controller derives calendar items for. */
export function openGantt(taskNotesPlugin: unknown, windowStart?: string): CalendarEventGantt {
  const tasks: TaskNotesTaskInfo[] = [];
  const notes: BasesEntry[] = [];
  const subscribedEvents: SubscribedEvent[] = [];
  const plugin = withSubscribedCalendar(taskNotesPlugin, subscribedEvents);
  const provider = createCalendarItemSourcesProvider({
    toggles: () => ({
      ...readCalendarItemToggles(() => undefined),
      showTimeEntries: true,
      showPropertyBasedEvents: true,
      propertyEventStart: `note.${EVENT_START_PROPERTY}`,
      propertyEventEnd: `note.${EVENT_END_PROPERTY}`,
    }),
    listTasks: () => tasks,
    getTaskNotesPlugin: () => plugin,
    visibleExternalFeeds: () => new Set([externalCalendarFeedKey('ics', SUBSCRIPTION_ID)]),
    scheduler: IDLE_SCHEDULER,
  });
  const context: CalendarItemQueryContext = {
    window: windowStart === undefined ? DEFAULT_WINDOW : { ...DEFAULT_WINDOW, startDate: windowStart },
    tasks: () => [],
    basesEntries: () => notes,
  };

  const readOnlyEvent = async (family: CalendarItemFamily): Promise<CalendarItem> => {
    const source = provider.provide().find((each) => each.family === family);
    if (source === undefined) throw new Error(`The Gantt provided no ${family} source`);
    const { items } = await source.collect(context);
    const [item, ...others] = items;
    if (item === undefined || others.length > 0) throw new Error(`Expected one ${family} event, found ${items.length}`);
    return item;
  };

  return {
    trackTime: (startsAs, endsAs, minutes) => {
      const endTime = endsAs ?? new Date(new Date(startsAs).getTime() + minutes * MS_PER_MINUTE).toISOString();
      tasks.push({
        path: `tasks/tracked-${tasks.length + 1}.md`,
        title: 'Tracked',
        timeEntries: [{ startTime: startsAs, endTime }],
      });
    },
    readTrackedTimeDay: async () => (await readOnlyEvent('time-entry')).startDay,
    readTrackedTimeEndDay: async () => (await readOnlyEvent('time-entry')).endDay,
    addEventNote: (startsAs, endsAs) => {
      const basename = `event-${notes.length + 1}`;
      // The source reads only the file's names and the frontmatter, so a note stands in for a Bases row.
      const note = {
        file: { path: `events/${basename}.md`, name: `${basename}.md`, basename },
        frontmatter: { [EVENT_START_PROPERTY]: startsAs, [EVENT_END_PROPERTY]: endsAs },
        getValue: () => undefined,
      };
      notes.push(note as unknown as BasesEntry);
    },
    readPropertyEventDay: async () => (await readOnlyEvent('property-event')).startDay,
    readPropertyEventEndDay: async () => (await readOnlyEvent('property-event')).endDay,
    addSubscribedCalendarEvent: (startsAs, { allDay, noEnd }) => {
      const end = allDay || noEnd ? undefined : new Date(new Date(startsAs).getTime() + TIMED_EVENT_MS).toISOString();
      subscribedEvents.push({
        id: `event-${subscribedEvents.length + 1}`,
        subscriptionId: SUBSCRIPTION_ID,
        title: 'Subscribed',
        start: startsAs,
        ...(end === undefined ? {} : { end }),
        allDay,
      });
    },
    readSubscribedCalendarEventDay: async () => (await readOnlyEvent('external-event')).startDay,
    show: async () => {
      await Promise.all(provider.provide().map((source) => source.collect(context)));
    },
  };
}
