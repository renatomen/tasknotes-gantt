import * as gantt from './timedTaskDatesOnGanttDriver';
import * as taskNotes from './taskNotesVaultZoneDriver';

/**
 * DSL for specs about which day the Gantt starts and ends a task bar on when
 * the task's dates are written as times. Specs say which vault time zone
 * TaskNotes holds, add a task by its `scheduled` and `due` values as written
 * in the note, and read the bar's first or last day "YYYY-MM-DD", or
 * pick a day in the task's grid date cell and read the note's saved date.
 */
export interface VaultSetup {
  /** TaskNotes' own "Vault time zone" setting. */
  taskNotesVaultTimeZone?: string;
  /** The Base computes each bar's start with a formula instead of reading the note's property. */
  startComputedByFormula?: boolean;
  /** The Base computes each bar's end with a formula instead of reading the note's property. */
  endComputedByFormula?: boolean;
  /** The task is a subtask the Base does not match, shown because TaskNotes lists it ("Show all subtasks"). */
  shownAsSubtaskOutsideTheBase?: boolean;
  /** Obsidian types the note's `scheduled` property as Text. */
  scheduledIsTextProperty?: boolean;
  /** TaskNotes holds the note's `scheduled` property as a custom field of type Text. */
  scheduledIsTaskNotesTextField?: boolean;
  /** TaskNotes holds the note's `due` property as a custom field of type Text. */
  dueIsTaskNotesTextField?: boolean;
}

export interface TimedTask {
  /** The note's `scheduled` value: a date, a time, or a time with an offset. */
  scheduled: string;
  /** The note's `due` value, written the same ways; a late default unless a spec reads the bar's end. */
  due?: string;
  /** The note's `followUp`, a TaskNotes custom field of type Text, holding a written time. */
  followUp?: string;
}

export interface TaskBarsOnVault {
  addTask(task: TimedTask): void;
  /** The user changes the task's `scheduled` in the note itself; the Base has not caught up yet. */
  changeScheduledOutsideTheGrid(scheduled: string): void;
  /** The user changes the task's `due` in the note itself; the Base has not caught up yet. */
  changeDueOutsideTheGrid(due: string): void;
  barStartDay(): Promise<string>;
  barEndDay(): Promise<string>;
  /** The day "YYYY-MM-DD" the task's grid start cell shows. */
  startDayShownInGrid(): Promise<string>;
  /** The day "YYYY-MM-DD" the task's grid end cell shows. */
  endDayShownInGrid(): Promise<string>;
  /** The user picks a start day "YYYY-MM-DD" in the task's grid date cell. */
  pickStartDayInGrid(day: string): Promise<void>;
  /** The user picks an end day "YYYY-MM-DD" in the task's grid date cell. */
  pickEndDayInGrid(day: string): Promise<void>;
  /** The note's `scheduled` value as it is now saved. */
  savedScheduled(): string;
  /** The note's `due` value as it is now saved. */
  savedDue(): string;
  /** The user types a new `followUp` value into the task's grid cell. */
  typeFollowUpInGrid(text: string): Promise<void>;
  /** The note's `followUp` value as it is now saved. */
  savedFollowUp(): string;
}

/** The device's own calendar day at an instant, for specs where the vault zone must not apply. */
export function deviceDayOf(instantIso: string): string {
  return gantt.readDeviceDay(instantIso);
}

/** Late enough to follow any `scheduled` a spec writes. */
const DEFAULT_DUE = '2026-12-31';

export function taskBarsOnVault(setup: VaultSetup = {}): TaskBarsOnVault {
  const plugin = taskNotes.startTaskNotes({
    settingTimeZone: setup.taskNotesVaultTimeZone ?? '',
    mdbaseTimeZone: undefined,
  });
  if (setup.shownAsSubtaskOutsideTheBase && (setup.startComputedByFormula || setup.endComputedByFormula)) {
    throw new Error('A subtask shown from outside the Base has no Base formula to compute its dates');
  }
  const typesADateProperty =
    setup.scheduledIsTextProperty || setup.scheduledIsTaskNotesTextField || setup.dueIsTaskNotesTextField;
  if (setup.shownAsSubtaskOutsideTheBase && typesADateProperty) {
    throw new Error("A subtask shown from outside the Base has no grid cell for its date properties' types");
  }
  const chart = setup.shownAsSubtaskOutsideTheBase
    ? gantt.openGanttOnTaskNotesTasks(plugin)
    : gantt.openGanttOnNotes(plugin, {
        startByFormula: setup.startComputedByFormula ?? false,
        endByFormula: setup.endComputedByFormula ?? false,
        scheduledIsText: setup.scheduledIsTextProperty ?? false,
        scheduledIsTaskNotesText: setup.scheduledIsTaskNotesTextField ?? false,
        dueIsTaskNotesText: setup.dueIsTaskNotesTextField ?? false,
      });
  return {
    addTask: (task) =>
      chart.addNote({ scheduled: task.scheduled, due: task.due ?? DEFAULT_DUE, followUp: task.followUp }),
    changeScheduledOutsideTheGrid: (scheduled) => chart.changeNoteOutsideTheGrid('scheduled', scheduled),
    changeDueOutsideTheGrid: (due) => chart.changeNoteOutsideTheGrid('due', due),
    barStartDay: () => chart.readBarDay('start'),
    barEndDay: () => chart.readBarDay('end'),
    startDayShownInGrid: () => chart.readDayShownInGrid('start'),
    endDayShownInGrid: () => chart.readDayShownInGrid('end'),
    pickStartDayInGrid: (day) => chart.pickDayInGrid('start', day),
    pickEndDayInGrid: (day) => chart.pickDayInGrid('end', day),
    savedScheduled: () => chart.readSavedDate('scheduled'),
    savedDue: () => chart.readSavedDate('due'),
    typeFollowUpInGrid: (text) => chart.typeInGrid('followUp', text),
    savedFollowUp: () => chart.readSavedDate('followUp'),
  };
}
