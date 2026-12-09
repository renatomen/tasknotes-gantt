import { describe, expect, it } from '@jest/globals';
import { ganttOnVault } from '../helpers/todayOnGanttDsl';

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
});
