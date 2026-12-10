import type { App, BasesEntry } from 'obsidian';
import { classifyCellEdit } from '../../src/bases/cascadeGate';
import { commitBridgeCellEdit, type BridgeCellEditIntent } from '../../src/bases/cellEditCoordinator';
import { buildMatchedCellData } from '../../src/bases/cellRender';
import { resolveCellRenderType } from '../../src/bases/cellRenderType';
import { BasesDataAdapter } from '../../src/bases/services/BasesDataAdapter';
import type { EffectiveFieldMappings } from '../../src/bases/types/field-mapping';
import { BasesSource } from '../../src/datasource/BasesSource';
import { toYmd } from '../../src/datasource/dateFieldMapping';
import { readAppVaultTimeZone } from '../../src/datasource/vaultTimeZone';
import { TaskNotesSource, type TaskNotesApi } from '../../src/datasource/TaskNotesSource';

/**
 * Protocol driver for the timed-task-date specs: the only place that knows
 * how the Gantt reads a Base's notes into bar dates. Obsidian's metadata cache
 * holds each note's dates as written, and the Base's entry its own copy, which
 * lags an edit made in the note but not a save the grid made; a formula start
 * or end reaches the chart as the Date Obsidian computed; TaskNotes is found
 * through Obsidian's plugin registry, as in the running app.
 */
export interface NoteDates {
  scheduled: string;
  due: string;
  /** A TaskNotes custom field of type Text. */
  followUp?: string;
}

type NoteField = keyof NoteDates;

/** The note's TaskNotes custom field of type Text that no Base mapping reads. */
const TASKNOTES_TEXT_FIELD = 'followUp';

export interface BaseMapping {
  /** The Base maps the bar's start to a formula, which Obsidian evaluates to a Date. */
  startByFormula: boolean;
  /** The Base maps the bar's end to a formula, which Obsidian evaluates to a Date. */
  endByFormula: boolean;
  /** Obsidian types `scheduled` as Text; every other date property is typed Date & time. */
  scheduledIsText: boolean;
  /** TaskNotes registers `scheduled` as a custom field of type Text, as it does `followUp`. */
  scheduledIsTaskNotesText: boolean;
  /** TaskNotes registers `due` as a custom field of type Text, as it does `followUp`. */
  dueIsTaskNotesText: boolean;
}

export interface GanttOnNotes {
  addNote(dates: NoteDates): void;
  /** The note's field changes in the note itself: Obsidian's metadata cache holds the new value, the Base's entry still the old one. */
  changeNoteOutsideTheGrid(field: NoteField, value: string): void;
  /** The local calendar day of the bar's start or end, as the chart receives it from the Base. */
  readBarDay(edge: 'start' | 'end'): Promise<string>;
  /** The day "YYYY-MM-DD" the grid's date cell for the bar's start or end shows. */
  readDayShownInGrid(edge: 'start' | 'end'): Promise<string>;
  /** The user types `text` into the grid's text cell for a note field. */
  typeInGrid(field: NoteField, text: string): Promise<void>;
  /** The user types `text` into the grid's text cell for a note field; fails unless the note then holds `text`. */
  changeInGrid(field: NoteField, text: string): Promise<void>;
  /** The user picks a day "YYYY-MM-DD" in the grid's date cell for the bar's start or end. */
  pickDayInGrid(edge: 'start' | 'end', day: string): Promise<void>;
  /** The date property as the note now holds it. */
  readSavedDate(field: NoteField): string;
}

export function readDeviceDay(instantIso: string): string {
  return localDayOf(new Date(instantIso));
}

function localDayOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** How the date editor hands a picked day to the grid: the device's midnight of that day. */
function toDeviceMidnight(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year ?? Number.NaN, (month ?? Number.NaN) - 1, date);
}

const NOTE_FIELD_OF_EDGE = { start: 'scheduled', end: 'due' } as const;

/** The grid formats a date cell in this locale, which writes the day as "YYYY-MM-DD". */
const GRID_DATE_LOCALE = 'sv-SE';

const LEADING_DAY = /^\d{4}-\d{2}-\d{2}/;

export function openGanttOnNotes(taskNotesPlugin: unknown, mapping: BaseMapping): GanttOnNotes {
  const entries: BasesEntry[] = [];
  const frontmatterByPath = new Map<string, NoteDates>();
  const baseCopyByPath = new Map<string, NoteDates>();
  const mappings = {
    textProperty: '',
    startProperty: mapping.startByFormula ? 'formula.start' : 'note.scheduled',
    endProperty: mapping.endByFormula ? 'formula.end' : 'note.due',
    progressProperty: '',
  } as EffectiveFieldMappings;
  const readBars = async () => new BasesSource(app, entries, mappings).getTasks();
  const taskNotesTextFields = new Set<string>([TASKNOTES_TEXT_FIELD]);
  if (mapping.scheduledIsTaskNotesText) taskNotesTextFields.add('scheduled');
  if (mapping.dueIsTaskNotesText) taskNotesTextFields.add('due');
  const app = {
    metadataCache: {
      getFileCache: (file: { path: string }) => {
        const frontmatter = frontmatterByPath.get(file.path);
        return frontmatter ? { frontmatter } : null;
      },
    },
    plugins: { getPlugin: (id: string) => (id === 'tasknotes' ? taskNotesPlugin : null) },
  } as unknown as App;
  const readGridCells = (columnId: string) =>
    buildMatchedCellData(entries, { metadataCache: app.metadataCache, mappings }, [columnId], {
      extractor: new BasesDataAdapter(),
      resolveRenderType: (propId, valueKind) =>
        resolveCellRenderType(propId, {
          taskNotesFieldType: (key) => (taskNotesTextFields.has(key) ? { type: 'text' } : null),
          obsidianWidget: (name) => (name === 'scheduled' && mapping.scheduledIsText ? 'text' : 'datetime'),
          valueKind,
          mappings,
        }),
      dateLocale: GRID_DATE_LOCALE,
      vaultTimeZone: readAppVaultTimeZone(app),
    });
  const readFirstNote = (): BasesEntry => {
    const [entry] = entries;
    if (!entry) throw new Error('The grid has no task row');
    return entry;
  };
  // As in the app: the grid first diffs the committed value against the cell's
  // stored value, and only a change reaches the cell editor's commit.
  const commitGridEdit = (field: NoteField, edit: Omit<BridgeCellEditIntent, 'instanceId' | 'columnId'>) => {
    const columnId = `note.${field}`;
    const entry = readFirstNote();
    const storedProperties = readGridCells(columnId).propertyValues.get(entry.file.path);
    const storedValue = storedProperties?.[columnId];
    if (!storedValue) throw new Error(`The grid has no ${field} cell`);
    const gesture = classifyCellEdit({ [columnId]: edit.rawValue }, [columnId], storedProperties);
    if (gesture?.kind === 'cell-edit-noop') return;
    if (gesture?.kind !== 'cell-edit') throw new Error(`The grid read the ${field} edit as ${String(gesture?.kind)}`);
    commitBridgeCellEdit(
      { ...edit, instanceId: entry.file.path, columnId, rawValue: gesture.value, storedValue },
      {
        // TaskNotes saves a picked date as its calendar day, and text as typed.
        applyAndPersist: (savedPath, savedColumnId, value) => {
          if (savedPath !== entry.file.path || savedColumnId !== columnId) {
            throw new Error(`The grid saved the ${field} edit to ${savedColumnId} of ${savedPath}`);
          }
          const note = frontmatterByPath.get(entry.file.path);
          if (!note) throw new Error(`Obsidian holds no properties for the note whose ${field} the grid saved`);
          note[field] = value instanceof Date ? toYmd(value) : String(value);
          // The Base re-reads a note the grid saved before the user's next edit.
          Object.assign(baseCopyByPath.get(entry.file.path) ?? {}, note);
        },
        notify: (message) => {
          throw new Error(`The grid refused the ${field} edit: ${message}`);
        },
      },
    );
  };

  return {
    addNote: (dates) => {
      const path = `tasks/task-${entries.length + 1}.md`;
      const formulas: Record<string, { date: Date }> = {
        'formula.start': { date: new Date(dates.scheduled) },
        'formula.end': { date: new Date(dates.due) },
      };
      const baseCopy: NoteDates = { ...dates };
      frontmatterByPath.set(path, { ...dates });
      baseCopyByPath.set(path, baseCopy);
      entries.push({
        file: { path, basename: path },
        // The Base's entry holds its own copy, which lags an edit made in the note.
        frontmatter: baseCopy,
        getValue: (property: string) => formulas[property] ?? null,
      } as unknown as BasesEntry);
    },
    changeNoteOutsideTheGrid: (field, value) => {
      const frontmatter = frontmatterByPath.get(readFirstNote().file.path);
      if (!frontmatter) throw new Error(`Obsidian holds no properties for the note whose ${field} changed`);
      frontmatter[field] = value;
    },
    readBarDay: async (edge) => {
      const [task] = await readBars();
      const date = edge === 'start' ? task?.start : task?.end;
      if (!(date instanceof Date)) throw new Error(`The task bar has no ${edge} date`);
      return localDayOf(date);
    },
    readDayShownInGrid: async (edge) => {
      const columnId = `note.${NOTE_FIELD_OF_EDGE[edge]}`;
      const render = readGridCells(columnId).cellRenders.get(readFirstNote().file.path)?.[columnId];
      const shown = render?.mode === 'markdown' ? render.source : render?.text;
      const day = shown?.match(LEADING_DAY)?.[0];
      if (!day) throw new Error(`The grid's ${edge} cell shows no day: ${String(shown)}`);
      return day;
    },
    pickDayInGrid: async (edge, day) => {
      const [task] = await readBars();
      if (!task) throw new Error('The chart has no task bar');
      commitGridEdit(NOTE_FIELD_OF_EDGE[edge], {
        kind: 'date',
        rawValue: toDeviceMidnight(day),
        dateRole: edge,
        datedRow: { start: task.start, end: task.end, dateStatus: 'complete' },
      });
    },
    typeInGrid: async (field, text) => {
      commitGridEdit(field, { kind: 'text', rawValue: text });
    },
    changeInGrid: async (field, text) => {
      commitGridEdit(field, { kind: 'text', rawValue: text });
      const saved = frontmatterByPath.get(readFirstNote().file.path)?.[field];
      if (saved !== text) throw new Error(`The grid did not save the ${field} change: the note holds ${String(saved)}`);
    },
    readSavedDate: (field) => {
      const frontmatter = frontmatterByPath.get(entries[0]?.file.path ?? '');
      const value = frontmatter?.[field];
      if (value === undefined) throw new Error(`No note holds a ${field}`);
      return value;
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
    changeNoteOutsideTheGrid: () => {
      throw new Error('A subtask shown from outside the Base is not edited through this driver');
    },
    readDayShownInGrid: () => Promise.reject(new Error('A subtask shown from outside the Base is not read through this driver\'s grid')),
    pickDayInGrid: () => Promise.reject(new Error('A subtask shown from outside the Base is not edited through this driver')),
    typeInGrid: () => Promise.reject(new Error('A subtask shown from outside the Base is not edited through this driver')),
    changeInGrid: () => Promise.reject(new Error('A subtask shown from outside the Base is not edited through this driver')),
    readSavedDate: () => {
      throw new Error('A subtask shown from outside the Base has no saved dates in this driver');
    },
  };
}
