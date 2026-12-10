import { describe, expect, it } from '@jest/globals';
import { deviceDayOf, taskBarsOnVault } from '../helpers/timedTaskDatesOnGanttDsl';

describe("Task bars with a timed, offset-carrying date follow TaskNotes' vault time zone", () => {
  it('should start a bar on the vault day when the vault clock is still on the day before', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z' });

    expect(await gantt.barStartDay()).toBe('2026-03-07');
  });

  it('should start a bar on the vault day when the vault clock has already reached the next day', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.addTask({ scheduled: '2026-03-07T10:30:00Z' });

    expect(await gantt.barStartDay()).toBe('2026-03-08');
  });

  it('should start a bar on the vault day when its offset time is midnight', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-08T00:00:00Z' });

    expect(await gantt.barStartDay()).toBe('2026-03-07');
  });

  it('should start a bar on the vault day when its offset time is written in lower case', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-08t10:30:00z' });

    expect(await gantt.barStartDay()).toBe('2026-03-07');
  });

  it('should start a bar on the vault day when a space separates its time from its offset', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-08 10:30:00 +00:00' });

    expect(await gantt.barStartDay()).toBe('2026-03-07');
  });

  it('should end a bar on the vault day of its due time', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-01', due: '2026-03-08T10:30:00Z' });

    expect(await gantt.barEndDay()).toBe('2026-03-07');
  });

  it('should keep a date-only due on its written day beside an offset-timed start', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z', due: '2026-03-08' });

    expect(await gantt.barEndDay()).toBe('2026-03-08');
  });

  it('should start a subtask bar shown from outside the Base on the vault day', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', shownAsSubtaskOutsideTheBase: true });

    gantt.addTask({ scheduled: '2026-03-08T10:30:00Z' });

    expect(await gantt.barStartDay()).toBe('2026-03-07');
  });

  it('should end a subtask bar shown from outside the Base on the vault day of its due time', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', shownAsSubtaskOutsideTheBase: true });

    gantt.addTask({ scheduled: '2026-03-01', due: '2026-03-08T10:30:00Z' });

    expect(await gantt.barEndDay()).toBe('2026-03-07');
  });

  it('should keep a date-only bar on its calendar day under a vault time zone', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addTask({ scheduled: '2026-03-08' });

    expect(await gantt.barStartDay()).toBe('2026-03-08');
  });

  it('should keep a bar on the written day when its time names no offset', async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.addTask({ scheduled: '2026-03-08T23:30' });

    expect(await gantt.barStartDay()).toBe('2026-03-08');
  });

  it("should keep a bar on the device's day when TaskNotes' time zone setting names no zone", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'local' });

    gantt.addTask({ scheduled: '2026-03-08T01:30:00Z' });

    expect(await gantt.barStartDay()).toBe(deviceDayOf('2026-03-08T01:30:00Z'));
  });

  it("should keep a bar on the device's day when a Base formula computes its start", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', startComputedByFormula: true });

    gantt.addTask({ scheduled: '2026-03-08T01:30:00Z' });

    expect(await gantt.barStartDay()).toBe(deviceDayOf('2026-03-08T01:30:00Z'));
  });

  it("should end a bar on the vault day of its due time when a Base formula computes only its start", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', startComputedByFormula: true });

    gantt.addTask({ scheduled: '2026-03-01', due: '2026-03-08T10:30:00Z' });

    expect(await gantt.barEndDay()).toBe('2026-03-07');
  });

  it("should keep a bar's end on the device's day when a Base formula computes it", async () => {
    const gantt = taskBarsOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago', endComputedByFormula: true });

    gantt.addTask({ scheduled: '2026-03-01', due: '2026-03-08T01:30:00Z' });

    expect(await gantt.barEndDay()).toBe(deviceDayOf('2026-03-08T01:30:00Z'));
  });
});
