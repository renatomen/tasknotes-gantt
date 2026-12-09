import { describe, expect, it } from '@jest/globals';
import { deviceDayOf, ganttOnVault } from '../helpers/recurringDaysOnGanttDsl';

describe("Recurring task days follow TaskNotes' vault time zone", () => {
  it('should put an occurrence on the vault day when the vault clock is still on the day before', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addDailyTask({ firstAt: '2026-03-08T04:30:00Z' });

    expect(await gantt.firstOccurrenceDay()).toBe('2026-03-07');
  });

  it('should put an occurrence on the vault day when the vault clock has already reached the next day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.addDailyTask({ firstAt: '2026-03-07T11:30:00Z' });

    expect(await gantt.firstOccurrenceDay()).toBe('2026-03-08');
  });

  it('should put every later occurrence on the vault day too', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addDailyTask({ firstAt: '2026-03-08T04:30:00Z', occurrences: 3 });

    expect(await gantt.occurrenceDays()).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
  });

  it("should keep an occurrence on the device's day when TaskNotes' time zone setting names no zone", async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'local' });

    gantt.addDailyTask({ firstAt: '2026-03-08T04:30:00Z' });

    expect(await gantt.firstOccurrenceDay()).toBe(deviceDayOf('2026-03-08T04:30:00Z'));
  });

  it('should keep a date-only occurrence on its calendar day under a vault time zone', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.addDailyTask({ firstAt: '2026-03-08' });

    expect(await gantt.firstOccurrenceDay()).toBe('2026-03-08');
  });

  it('should move an occurrence to the new vault day at the next data refresh after the vault time zone changes', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.addDailyTask({ firstAt: '2026-03-08T04:30:00Z' });
    await gantt.show();

    gantt.changeVaultTimeZone('Pacific/Kiritimati');

    expect(await gantt.firstOccurrenceDay()).toBe('2026-03-08');
  });
});
