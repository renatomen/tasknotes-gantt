import { createCalendarItemSourcesProvider } from '../../src/bases/calendarItemSources';
import { readCalendarItemToggles } from '../../src/bases/calendarItemOptions';
import type {
  CalendarItemBatch,
  CalendarItemQueryContext,
  CalendarItemSource,
} from '../../src/datasource/calendarItems';
import type { TaskNotesTaskInfo } from '../../src/datasource/TaskNotesSource';

/**
 * Protocol driver for the recurring-day specs: the only place that knows how
 * the Gantt turns TaskNotes' recurring tasks into occurrence days. Every read
 * is a data refresh (the controller's recompute, not a zoom redraw): it
 * re-provides the sources and, as CalendarItemSource.epoch
 * promises its consumer, reuses a batch while the source's epoch is unchanged.
 */
const DERIVATION_WINDOW = { startDate: '2026-03-01', endDateExclusive: '2026-03-15' } as const;

export interface RecurringGantt {
  addDailyTask(firstScheduled: string): void;
  readFirstOccurrenceDay(): Promise<string>;
  draw(): Promise<void>;
}

export function readDeviceDay(instantIso: string): string {
  const date = new Date(instantIso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function openGantt(taskNotesPlugin: unknown): RecurringGantt {
  const tasks: TaskNotesTaskInfo[] = [];
  const provider = createCalendarItemSourcesProvider({
    toggles: () => ({ ...readCalendarItemToggles(() => undefined), showRecurring: true }),
    listTasks: () => tasks,
    getTaskNotesPlugin: () => taskNotesPlugin,
  });
  const cache = new Map<CalendarItemSource, { epoch: number; batch: CalendarItemBatch }>();
  const context: CalendarItemQueryContext = {
    window: DERIVATION_WINDOW,
    tasks: () => [],
    basesEntries: () => [],
  };

  const collectRecurring = async (): Promise<CalendarItemBatch> => {
    const source = provider.provide().find((each) => each.family === 'recurring-instance');
    if (source === undefined) throw new Error('The Gantt provided no recurring source');
    const epoch = source.epoch();
    const cached = cache.get(source);
    if (cached?.epoch === epoch) return cached.batch;
    const batch = await source.collect(context);
    cache.set(source, { epoch, batch });
    return batch;
  };

  return {
    draw: async () => {
      await collectRecurring();
    },
    addDailyTask: (firstScheduled) => {
      tasks.push({
        path: `tasks/daily-${tasks.length + 1}.md`,
        title: 'Daily',
        recurrence: 'FREQ=DAILY;COUNT=1',
        scheduled: firstScheduled,
      });
    },
    readFirstOccurrenceDay: async () => {
      const batch = await collectRecurring();
      const day = [...batch.occupancyByTaskPath.values()].flat()[0]?.day;
      if (day === undefined) throw new Error('The recurring task has no occurrence in the window');
      return day;
    },
  };
}
