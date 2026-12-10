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
  /** Obsidian types the note's `scheduled` property as Text, so the grid shows it as written. */
  scheduledIsTextProperty?: boolean;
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
  barStartDay(): Promise<string>;
  barEndDay(): Promise<string>;
  /** The day "YYYY-MM-DD" the task's grid start cell shows. */
  startDayShownInGrid(): Promise<string>;
  /** The user picks a start day "YYYY-MM-DD" in the task's grid date cell. */
  pickStartDayInGrid(day: string): Promise<void>;
  /** The note's `scheduled` value as it is now saved. */
  savedScheduled(): string;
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
  if (setup.shownAsSubtaskOutsideTheBase && setup.scheduledIsTextProperty) {
    throw new Error("A subtask shown from outside the Base has no grid cell for its scheduled property's type");
  }
  const chart = setup.shownAsSubtaskOutsideTheBase
    ? gantt.openGanttOnTaskNotesTasks(plugin)
    : gantt.openGanttOnNotes(plugin, {
        startByFormula: setup.startComputedByFormula ?? false,
        endByFormula: setup.endComputedByFormula ?? false,
        scheduledIsText: setup.scheduledIsTextProperty ?? false,
      });
  return {
    addTask: (task) =>
      chart.addNote({ scheduled: task.scheduled, due: task.due ?? DEFAULT_DUE, followUp: task.followUp }),
    barStartDay: () => chart.readBarDay('start'),
    barEndDay: () => chart.readBarDay('end'),
    startDayShownInGrid: () => chart.readDayShownInGrid('start'),
    pickStartDayInGrid: (day) => chart.pickDayInGrid('start', day),
    savedScheduled: () => chart.readSavedDate('scheduled'),
    typeFollowUpInGrid: (text) => chart.typeInGrid('followUp', text),
    savedFollowUp: () => chart.readSavedDate('followUp'),
  };
}
