import * as driver from "./todayLineDriver";

/**
 * DSL for specs about where the Gantt draws its today line in real Obsidian.
 * Specs speak of calendar days ("YYYY-MM-DD"): the day the vault's time zone
 * is on, and the day the today line stands on.
 */

/**
 * Kiritimati (UTC+14) and Pago Pago (UTC-11) are 25 hours apart, so at any
 * instant at least one of them is on another calendar day than the device.
 */
const ZONES_FAR_APART = ["Pacific/Kiritimati", "Pacific/Pago_Pago"] as const;

function calendarDayIn(zone: string | undefined, instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(instant);
}

function zoneOnAnotherDay(instant: Date): { zone: string; day: string } {
  const deviceDay = calendarDayIn(undefined, instant);
  for (const zone of ZONES_FAR_APART) {
    const day = calendarDayIn(zone, instant);
    if (day !== deviceDay) return { zone, day };
  }
  throw new Error(`no zone in ${ZONES_FAR_APART.join(", ")} is on another day than the device`);
}

export interface GanttWithTaskNotes {
  /** Gives the vault a time zone on another day than the device's; returns that day. */
  setVaultTimeZoneOnAnotherDay(): Promise<string>;
  todayLineDay(): Promise<string>;
}

export async function openGanttWithTaskNotes(): Promise<GanttWithTaskNotes> {
  driver.prepareScratchVault();
  await driver.launchScratchVault();
  await driver.openGantt();
  return {
    async setVaultTimeZoneOnAnotherDay() {
      const { zone, day } = zoneOnAnotherDay(new Date());
      await driver.setVaultTimeZone(zone);
      await driver.openGantt();
      return day;
    },
    todayLineDay: () => driver.readTodayLineDay(),
  };
}
