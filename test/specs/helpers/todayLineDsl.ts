import * as driver from "./todayLineDriver";
import { waitUntilOrExplain } from "./waitReady";

/**
 * DSL for specs about where the Gantt puts "today" in real Obsidian. Specs
 * speak of calendar days ("YYYY-MM-DD"): the day the vault's time zone is on,
 * the day the today line stands on, and the day a task with no dates sits on.
 */

/**
 * Kiritimati (UTC+14) and Pago Pago (UTC-11) are 25 hours apart, so at any
 * instant at least one of them is on another calendar day than the device.
 */
const ZONES_FAR_APART = ["Pacific/Kiritimati", "Pacific/Pago_Pago"] as const;

function calendarDayIn(zone: string | undefined, instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(instant);
}

/**
 * Long enough to set the zone, reopen the chart and read the day on one set
 * of days at the usual pace; a slower run is caught when the day is read
 * (see {@link confirmDevicePassedNoVaultDay}).
 */
const STEADY_DAYS_MS = 60 * 1000;

/** A zone on another day than the device, with no midnight in either within the steady window. */
function zoneOnAnotherSteadyDay(from: Date): { zone: string; day: string } | undefined {
  const until = new Date(from.getTime() + STEADY_DAYS_MS);
  const deviceDay = calendarDayIn(undefined, from);
  if (calendarDayIn(undefined, until) !== deviceDay) return undefined;
  for (const zone of ZONES_FAR_APART) {
    const day = calendarDayIn(zone, from);
    if (day !== deviceDay && calendarDayIn(zone, until) === day) return { zone, day };
  }
  return undefined;
}

async function waitForZoneOnAnotherSteadyDay(): Promise<{ zone: string; day: string }> {
  let found: { zone: string; day: string } | undefined;
  await waitUntilOrExplain(
    () => {
      found = zoneOnAnotherSteadyDay(new Date());
      return found !== undefined;
    },
    () => "every candidate zone or the device crosses midnight within the steady window",
    { timeout: STEADY_DAYS_MS + 10000, interval: 1000 },
  );
  if (found === undefined) throw new Error("no zone on another steady day");
  return found;
}

/**
 * A day read after the device has reached the vault's day cannot tell the
 * vault clock from the device clock, so the reading fails rather than passes.
 */
function confirmDevicePassedNoVaultDay(vaultDay: string | undefined): void {
  if (vaultDay !== undefined && calendarDayIn(undefined, new Date()) === vaultDay) {
    throw new Error(`the device reached the vault's day ${vaultDay} before the chart was read; run the scenario again`);
  }
}

async function readOnAnotherDay(read: () => Promise<string>, vaultDay: string | undefined): Promise<string> {
  const day = await read();
  confirmDevicePassedNoVaultDay(vaultDay);
  return day;
}

export interface GanttWithTaskNotes {
  /** Gives the vault a time zone on another day than the device's; returns that day. */
  setVaultTimeZoneOnAnotherDay(): Promise<string>;
  todayLineDay(): Promise<string>;
  /** The day the vault's one task with no dates is drawn on. */
  undatedTaskDay(): Promise<string>;
}

export async function openGanttWithTaskNotes(): Promise<GanttWithTaskNotes> {
  driver.prepareScratchVault();
  await driver.launchScratchVault();
  await driver.openGantt();
  let vaultDay: string | undefined;
  return {
    async setVaultTimeZoneOnAnotherDay() {
      const { zone, day } = await waitForZoneOnAnotherSteadyDay();
      await driver.setVaultTimeZone(zone);
      await driver.openGantt();
      vaultDay = day;
      return day;
    },
    todayLineDay: () => readOnAnotherDay(driver.readTodayLineDay, vaultDay),
    undatedTaskDay: () => readOnAnotherDay(driver.readUndatedTaskDay, vaultDay),
  };
}
