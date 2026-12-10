import { createCalendarItemSourcesProvider } from '../../src/bases/calendarItemSources';
import { readCalendarItemToggles } from '../../src/bases/calendarItemOptions';
import type { CalendarItemFamily, CalendarItemQueryContext } from '../../src/datasource/calendarItems';
import type { TaskNotesTaskInfo } from '../../src/datasource/TaskNotesSource';

/**
 * Protocol driver for the calendar-event day specs: the only place that knows
 * how the Gantt turns TaskNotes' time entries into event days. Every read
 * collects afresh from the sources the Gantt provides.
 */
const DERIVATION_WINDOW = { startDate: '2026-03-01', endDateExclusive: '2026-03-15' } as const;
const MS_PER_MINUTE = 60_000;

export interface CalendarEventGantt {
  trackTime(startIso: string, minutes: number): void;
  readTrackedTimeDay(): Promise<string>;
}

export function readDeviceDay(instantIso: string): string {
  const date = new Date(instantIso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function openGantt(taskNotesPlugin: unknown): CalendarEventGantt {
  const tasks: TaskNotesTaskInfo[] = [];
  const provider = createCalendarItemSourcesProvider({
    toggles: () => ({ ...readCalendarItemToggles(() => undefined), showTimeEntries: true }),
    listTasks: () => tasks,
    getTaskNotesPlugin: () => taskNotesPlugin,
  });
  const context: CalendarItemQueryContext = {
    window: DERIVATION_WINDOW,
    tasks: () => [],
    basesEntries: () => [],
  };

  const readStartDays = async (family: CalendarItemFamily): Promise<string[]> => {
    const source = provider.provide().find((each) => each.family === family);
    if (source === undefined) throw new Error(`The Gantt provided no ${family} source`);
    const batch = await source.collect(context);
    return batch.items.map((item) => item.startDay);
  };

  const onlyDay = (days: string[], what: string): string => {
    const [day, ...others] = days;
    if (day === undefined || others.length > 0) throw new Error(`Expected one ${what} event, found ${days.length}`);
    return day;
  };

  return {
    trackTime: (startIso, minutes) => {
      const endIso = new Date(new Date(startIso).getTime() + minutes * MS_PER_MINUTE).toISOString();
      tasks.push({
        path: `tasks/tracked-${tasks.length + 1}.md`,
        title: 'Tracked',
        timeEntries: [{ startTime: startIso, endTime: endIso }],
      });
    },
    readTrackedTimeDay: async () => onlyDay(await readStartDays('time-entry'), 'tracked-time'),
  };
}
