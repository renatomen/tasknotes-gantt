import { describe, expect, it } from '@jest/globals';
import { taskBarsOnVault } from '../helpers/timedTaskDatesOnGanttDsl';

describe("The grid's date cells follow TaskNotes' vault time zone", () => {
  it("should keep a task's offset time when the user picks, in the grid, the day its bar already starts on", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z' });

    await gantt.pickStartDayInGrid(await gantt.barStartDay());

    expect(gantt.savedScheduled()).toBe('2026-03-08T10:30:00Z');
  });

  it("should keep a task's offset time, just changed outside the grid, when the user picks in the grid the day its bar starts on", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z' });
    gantt.changeScheduledOutsideTheGrid('2026-03-07T10:30:00Z');

    await gantt.pickStartDayInGrid(await gantt.barStartDay());

    expect(gantt.savedScheduled()).toBe('2026-03-07T10:30:00Z');
  });

  it("should start the bar of a task whose offset time just changed outside the grid on the new time's vault day", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z' });
    gantt.changeScheduledOutsideTheGrid('2026-03-07T10:30:00Z');

    const startDay = await gantt.barStartDay();

    expect(startDay).toBe('2026-03-06');
  });

  it("should show the Base's vault day for a task's due, in the grid's end cell as on the bar, when the Base computes the start and the due just changed outside the grid", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', startComputedByFormula: true });
    gantt.addTask({ scheduled: '2026-03-01', due: '2026-03-08T10:30:00Z' });
    gantt.changeDueOutsideTheGrid('2026-03-05T10:30:00Z');

    const endDays = { shownInGrid: await gantt.endDayShownInGrid(), onBar: await gantt.barEndDay() };

    expect(endDays).toEqual({ shownInGrid: '2026-03-07', onBar: '2026-03-07' });
  });

  it("should keep a task's offset time when the user picks the day its Text property's grid cell shows", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', scheduledIsTextProperty: true });
    gantt.addTask({ scheduled: '2026-03-08T01:30:00+09:00' });

    await gantt.pickStartDayInGrid(await gantt.startDayShownInGrid());

    expect(gantt.savedScheduled()).toBe('2026-03-08T01:30:00+09:00');
  });

  it("should keep a task's offset time when the user picks the day its TaskNotes Text start field's grid cell shows", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', scheduledIsTaskNotesTextField: true });
    gantt.addTask({ scheduled: '2026-03-08T01:30:00+09:00' });

    await gantt.pickStartDayInGrid(await gantt.startDayShownInGrid());

    expect(gantt.savedScheduled()).toBe('2026-03-08T01:30:00+09:00');
  });

  it("should show, in a TaskNotes Text start field's grid cell, the day the task's bar starts on", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', scheduledIsTaskNotesTextField: true });
    gantt.addTask({ scheduled: '2026-03-07T10:30:00Z' });

    const shownDay = await gantt.startDayShownInGrid();

    expect(shownDay).toBe(await gantt.barStartDay());
  });

  it("should show, in a TaskNotes Text due field's grid cell, the day the task's bar ends on", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', dueIsTaskNotesTextField: true });
    gantt.addTask({ scheduled: '2026-03-01', due: '2026-03-07T10:30:00Z' });

    const shownDay = await gantt.endDayShownInGrid();

    expect(shownDay).toBe(await gantt.barEndDay());
  });

  it.each([
    ['with an offset in lower case', '2026-03-08t10:30:00z'],
    ['with a space before its offset', '2026-03-08 10:30:00 +00:00'],
    ['without an offset in lower case', '2026-03-08t10:30:00'],
  ])("should keep a task's time written %s when the user picks, in the grid, the day its bar already starts on", async (_form, scheduled) => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled });

    await gantt.pickStartDayInGrid(await gantt.barStartDay());

    expect(gantt.savedScheduled()).toBe(scheduled);
  });

  it("should save a time the user retypes with a new offset in a TaskNotes Text field's grid cell", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08', followUp: '2026-03-08T01:30:00+09:00' });

    await gantt.typeFollowUpInGrid('2026-03-08T01:30:00Z');

    expect(gantt.savedFollowUp()).toBe('2026-03-08T01:30:00Z');
  });

  it("should save a time the user retypes in a TaskNotes Text field's grid cell as the old time's vault clock reading in UTC", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08', followUp: '2026-03-08T01:30:00+09:00' });

    await gantt.typeFollowUpInGrid('2026-03-07T05:30:00Z');

    expect(gantt.savedFollowUp()).toBe('2026-03-07T05:30:00Z');
  });

  it("should save a TaskNotes Text field's first time when the user types it back after changing it in the grid", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08', followUp: '2026-03-08T01:30:00+09:00' });
    await gantt.changeFollowUpInGrid('2026-03-08T01:30:00Z');

    await gantt.typeFollowUpInGrid('2026-03-08T01:30:00+09:00');

    expect(gantt.savedFollowUp()).toBe('2026-03-08T01:30:00+09:00');
  });

  it('should save the day the user picks in the grid when the bar starts on the vault day before it', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z' });

    await gantt.pickStartDayInGrid('2026-03-08');

    expect(gantt.savedScheduled()).toBe('2026-03-08');
  });
});
