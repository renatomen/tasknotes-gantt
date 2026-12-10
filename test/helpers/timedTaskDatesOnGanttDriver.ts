import type { App, BasesEntry } from 'obsidian';
import { BasesSource } from '../../src/datasource/BasesSource';

/**
 * Protocol driver for the timed-task-date specs: the only place that knows
 * how the Gantt reads a Base's notes into bar dates. Notes reach the chart as
 * Bases entries whose frontmatter holds the dates as written; a formula start
 * reaches it as the Date Obsidian computed; TaskNotes is found through
 * Obsidian's plugin registry, as in the running app.
 */
export interface NoteDates {
  scheduled: string;
  due: string;
}

export interface BaseMapping {
  /** The Base maps the bar's start to a formula, which Obsidian evaluates to a Date. */
  startByFormula: boolean;
}

export interface GanttOnNotes {
  addNote(dates: NoteDates): void;
  /** The local calendar day of the bar's start or end, as the chart receives it from the Base. */
  readBarDay(edge: 'start' | 'end'): Promise<string>;
}

export function readDeviceDay(instantIso: string): string {
  return localDayOf(new Date(instantIso));
}

function localDayOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function openGanttOnNotes(taskNotesPlugin: unknown, mapping: BaseMapping): GanttOnNotes {
  const entries: BasesEntry[] = [];
  const app = {
    metadataCache: { getFileCache: () => null },
    plugins: { getPlugin: (id: string) => (id === 'tasknotes' ? taskNotesPlugin : null) },
  } as unknown as App;

  return {
    addNote: (dates) => {
      const path = `tasks/task-${entries.length + 1}.md`;
      const formulaStart = { date: new Date(dates.scheduled) };
      entries.push({
        file: { path, basename: path },
        frontmatter: { scheduled: dates.scheduled, due: dates.due },
        getValue: (property: string) => (property === 'formula.start' ? formulaStart : null),
      } as unknown as BasesEntry);
    },
    readBarDay: async (edge) => {
      const source = new BasesSource(app, entries, {
        textProperty: '',
        startProperty: mapping.startByFormula ? 'formula.start' : 'note.scheduled',
        endProperty: 'note.due',
        progressProperty: '',
      });
      const [task] = await source.getTasks();
      const date = edge === 'start' ? task?.start : task?.end;
      if (!(date instanceof Date)) throw new Error(`The task bar has no ${edge} date`);
      return localDayOf(date);
    },
  };
}
