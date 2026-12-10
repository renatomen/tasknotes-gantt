import { describe, expect, it } from '@jest/globals';
import { deviceDayOf, ganttOnVault } from '../helpers/calendarEventDaysOnGanttDsl';

describe("Tracked time follows TaskNotes' vault time zone", () => {
  it('should put tracked time on the vault day when the vault clock is still on the day before', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.trackTime({ from: '2026-03-08T04:30:00Z' });

    expect(await gantt.trackedTimeDay()).toBe('2026-03-07');
  });

  it('should put tracked time on the vault day when the vault clock has already reached the next day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.trackTime({ from: '2026-03-07T11:30:00Z' });

    expect(await gantt.trackedTimeDay()).toBe('2026-03-08');
  });

  it("should keep tracked time on the device's day when TaskNotes' time zone setting names no zone", async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'local' });

    gantt.trackTime({ from: '2026-03-08T04:30:00Z' });

    expect(await gantt.trackedTimeDay()).toBe(deviceDayOf('2026-03-08T04:30:00Z'));
  });
});

describe("Property events follow TaskNotes' vault time zone", () => {
  it('should put a property event written as a time with an offset on the vault day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.notePropertyEvent({ starts: '2026-03-08T04:30:00Z' });

    expect(await gantt.propertyEventDay()).toBe('2026-03-07');
  });

  it('should keep a property event written as a time without an offset on its written day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.notePropertyEvent({ starts: '2026-03-08T00:30:00' });

    expect(await gantt.propertyEventDay()).toBe('2026-03-08');
  });

  it('should keep a property event written as a date on that date', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.notePropertyEvent({ starts: '2026-03-07' });

    expect(await gantt.propertyEventDay()).toBe('2026-03-07');
  });
});
