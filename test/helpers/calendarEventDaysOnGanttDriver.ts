import { createCalendarItemSourcesProvider } from '../../src/bases/calendarItemSources';
import { readCalendarItemToggles } from '../../src/bases/calendarItemOptions';
import type {
  CalendarItem,
  CalendarItemFamily,
  CalendarItemQueryContext,
} from '../../src/datasource/calendarItems';
import type { TaskNotesTaskInfo } from '../../src/datasource/TaskNotesSource';
import type { BasesEntry } from 'obsidian';

/**
 * Protocol driver for the calendar-event day specs: the only place that knows
 * how the Gantt turns TaskNotes' time entries and a note's event properties
 * into event days. Every read collects afresh from the sources the Gantt
 * provides.
 */
const DERIVATION_WINDOW = { startDate: '2026-03-01', endDateExclusive: '2026-03-15' } as const;
const MS_PER_MINUTE = 60_000;
const EVENT_START_PROPERTY = 'eventStart';
const EVENT_END_PROPERTY = 'eventEnd';

export interface CalendarEventGantt {
  /** A session as TaskNotes wrote it; without `endsAs` it ends `minutes` after an offset-stamped start. */
  trackTime(startsAs: string, endsAs: string | undefined, minutes: number): void;
  readTrackedTimeDay(): Promise<string>;
  readTrackedTimeEndDay(): Promise<string>;
  addEventNote(startsAs: string, endsAs?: string): void;
  readPropertyEventDay(): Promise<string>;
  readPropertyEventEndDay(): Promise<string>;
  show(): Promise<void>;
}

export function readDeviceDay(instantIso: string): string {
  const date = new Date(instantIso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function openGantt(taskNotesPlugin: unknown): CalendarEventGantt {
  const tasks: TaskNotesTaskInfo[] = [];
  const notes: BasesEntry[] = [];
  const provider = createCalendarItemSourcesProvider({
    toggles: () => ({
      ...readCalendarItemToggles(() => undefined),
      showTimeEntries: true,
      showPropertyBasedEvents: true,
      propertyEventStart: `note.${EVENT_START_PROPERTY}`,
      propertyEventEnd: `note.${EVENT_END_PROPERTY}`,
    }),
    listTasks: () => tasks,
    getTaskNotesPlugin: () => taskNotesPlugin,
  });
  const context: CalendarItemQueryContext = {
    window: DERIVATION_WINDOW,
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
    show: async () => {
      await Promise.all(provider.provide().map((source) => source.collect(context)));
    },
  };
}
