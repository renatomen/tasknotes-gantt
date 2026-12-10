import type { App, BasesEntry } from 'obsidian';
import { BasesSource } from '../../src/datasource/BasesSource';
import { TaskNotesSource, type TaskNotesApi } from '../../src/datasource/TaskNotesSource';

/**
 * Protocol driver for the timed-task-date specs: the only place that knows
 * how the Gantt reads a Base's notes into bar dates. Notes reach the chart as
 * Bases entries whose frontmatter, served from Obsidian's metadata cache, holds
 * the dates as written; a formula start or end reaches it as the Date Obsidian
 * computed; TaskNotes is found through
 * Obsidian's plugin registry, as in the running app.
 */
export interface NoteDates {
  scheduled: string;
  due: string;
}

export interface BaseMapping {
  /** The Base maps the bar's start to a formula, which Obsidian evaluates to a Date. */
  startByFormula: boolean;
  /** The Base maps the bar's end to a formula, which Obsidian evaluates to a Date. */
  endByFormula: boolean;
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
  const frontmatterByPath = new Map<string, NoteDates>();
  const app = {
    metadataCache: {
      getFileCache: (file: { path: string }) => {
        const frontmatter = frontmatterByPath.get(file.path);
        return frontmatter ? { frontmatter } : null;
      },
    },
    plugins: { getPlugin: (id: string) => (id === 'tasknotes' ? taskNotesPlugin : null) },
  } as unknown as App;

  return {
    addNote: (dates) => {
      const path = `tasks/task-${entries.length + 1}.md`;
      const formulas: Record<string, { date: Date }> = {
        'formula.start': { date: new Date(dates.scheduled) },
        'formula.end': { date: new Date(dates.due) },
      };
      frontmatterByPath.set(path, { scheduled: dates.scheduled, due: dates.due });
      entries.push({
        file: { path, basename: path },
        frontmatter: { scheduled: dates.scheduled, due: dates.due },
        getValue: (property: string) => formulas[property] ?? null,
      } as unknown as BasesEntry);
    },
    readBarDay: async (edge) => {
      const source = new BasesSource(app, entries, {
        textProperty: '',
        startProperty: mapping.startByFormula ? 'formula.start' : 'note.scheduled',
        endProperty: mapping.endByFormula ? 'formula.end' : 'note.due',
        progressProperty: '',
      });
      const [task] = await source.getTasks();
      const date = edge === 'start' ? task?.start : task?.end;
      if (!(date instanceof Date)) throw new Error(`The task bar has no ${edge} date`);
      return localDayOf(date);
    },
  };
}

/**
 * The chart's other channel: a subtask the Base does not match, which the
 * Gantt shows because TaskNotes lists it ("Show all subtasks"). Its dates
 * reach the chart as TaskNotes reports them, through TaskNotes' API on the
 * same running plugin that holds the vault time zone.
 */
export function openGanttOnTaskNotesTasks(taskNotesPlugin: object): GanttOnNotes {
  const tasks: Array<{ path: string; scheduled: string; due: string }> = [];
  const api: TaskNotesApi = { apiVersion: 1, tasks: { list: () => tasks, get: () => null } };
  const plugin = Object.assign(taskNotesPlugin, { api });
  const app = { plugins: { getPlugin: (id: string) => (id === 'tasknotes' ? plugin : null) } } as unknown as App;

  return {
    addNote: (dates) => {
      tasks.push({ path: `tasks/subtask-${tasks.length + 1}.md`, scheduled: dates.scheduled, due: dates.due });
    },
    readBarDay: async (edge) => {
      const source = await TaskNotesSource.create(app);
      if (!source) throw new Error('TaskNotes did not open as a task source');
      const [task] = await source.getTasks();
      const date = edge === 'start' ? task?.start : task?.end;
      if (!(date instanceof Date)) throw new Error(`The subtask bar has no ${edge} date`);
      return localDayOf(date);
    },
  };
}
