import * as driver from "./todayLineDriver";

/**
 * DSL for specs about where the Gantt draws its today line in real Obsidian.
 * Specs speak of days: the vault's day is "later" or "earlier" than the
 * device's, and the line moves that way or stays.
 */

export type DayShift = "later" | "earlier" | "same";

/**
 * Kiritimati (UTC+14) and Pago Pago (UTC-11) are 25 hours apart, so at any
 * instant at least one of them is on another calendar day than the device.
 */
const ZONES_FAR_APART = ["Pacific/Kiritimati", "Pacific/Pago_Pago"] as const;

function calendarDayIn(zone: string | undefined, instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(instant);
}

function zoneOnAnotherDay(instant: Date): { zone: string; shift: DayShift } {
  const deviceDay = calendarDayIn(undefined, instant);
  for (const zone of ZONES_FAR_APART) {
    const vaultDay = calendarDayIn(zone, instant);
    if (vaultDay !== deviceDay) return { zone, shift: vaultDay > deviceDay ? "later" : "earlier" };
  }
  throw new Error(`no zone in ${ZONES_FAR_APART.join(", ")} is on another day than the device`);
}

export interface GanttWithTaskNotes {
  /** Gives the vault a time zone whose day differs from the device's; returns which way. */
  setVaultTimeZoneOnAnotherDay(): Promise<DayShift>;
  /** Which way the today line moved since the Gantt was opened. */
  todayLineShift(): Promise<DayShift>;
}

export async function openGanttWithTaskNotes(): Promise<GanttWithTaskNotes> {
  driver.prepareScratchVault();
  await driver.launchScratchVault();
  await driver.openGantt();
  const deviceDayLine = await driver.readTodayLine();
  return {
    async setVaultTimeZoneOnAnotherDay() {
      const { zone, shift } = zoneOnAnotherDay(new Date());
      await driver.setVaultTimeZone(zone);
      await driver.openGantt();
      return shift;
    },
    todayLineShift: () => driver.todayLineShiftFrom(deviceDayLine),
  };
}
