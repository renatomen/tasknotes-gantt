import { describe, expect, it } from '@jest/globals';
import { deviceClockAt, deviceDayAt, ganttOnVault } from '../helpers/todayOnGanttDsl';

describe("The Gantt's today follows TaskNotes' vault time zone", () => {
  it('should put today on the vault day when the vault clock has already reached the next day', () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    expect(gantt.todayAt('2026-12-09T10:30:00Z')).toBe('2026-12-10 00:30');
  });

  it("should prefer the vault's mdbase.yaml time zone over TaskNotes' own setting", () => {
    const gantt = ganttOnVault({
      taskNotesVaultTimeZone: 'Pacific/Kiritimati',
      mdbaseTimeZone: 'Pacific/Pago_Pago',
    });

    expect(gantt.todayAt('2026-12-09T10:30:00Z')).toBe('2026-12-08 23:30');
  });

  it("should keep the device's today when TaskNotes' time zone setting names no zone", () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'local' });

    expect(gantt.todayAt('2026-12-09T10:30:00Z')).toBe(deviceClockAt('2026-12-09T10:30:00Z'));
  });

  it("should keep the device's today when the vault time zone is not a real zone", () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Mars/Phobos' });

    expect(gantt.todayAt('2026-12-09T10:30:00Z')).toBe(deviceClockAt('2026-12-09T10:30:00Z'));
  });

  it("should keep the device's today when the vault time zone is a bare UTC offset", () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: '+14:00' });

    expect(gantt.todayAt('2026-12-09T10:30:00Z')).toBe(deviceClockAt('2026-12-09T10:30:00Z'));
  });

  it("should keep the device's today when TaskNotes is not installed", () => {
    const gantt = ganttOnVault({ taskNotes: 'absent' });

    expect(gantt.todayAt('2026-12-09T10:30:00Z')).toBe(deviceClockAt('2026-12-09T10:30:00Z'));
  });
});

describe("A task with no dates follows TaskNotes' vault time zone", () => {
  it('should put a task with no dates on the vault day when the vault clock has already reached the next day', () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    expect(gantt.undatedTaskDayAt('2026-12-09T10:30:00Z')).toBe('2026-12-10');
  });

  it('should put a task with no dates on the vault day while the device clock skips the hour before its midnight', () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'UTC' });

    expect(gantt.undatedTaskDayAt('2027-03-27T23:30:00Z')).toBe('2027-03-27');
  });

  it("should keep a task with no dates on the device's day when TaskNotes' time zone setting names no zone", () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'local' });

    expect(gantt.undatedTaskDayAt('2026-12-09T22:30:00Z')).toBe(deviceDayAt('2026-12-09T22:30:00Z'));
  });

  it("should keep a task with no dates on the device's day when TaskNotes is not installed", () => {
    const gantt = ganttOnVault({ taskNotes: 'absent' });

    expect(gantt.undatedTaskDayAt('2026-12-09T22:30:00Z')).toBe(deviceDayAt('2026-12-09T22:30:00Z'));
  });
});
