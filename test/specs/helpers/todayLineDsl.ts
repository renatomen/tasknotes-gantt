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
 * of days at the usual pace; a run that outlives it fails with a run-again
 * message when the day is read (see {@link confirmDaysStillApart}).
 */
const STEADY_DAYS_MS = 60 * 1000;

interface DaysApart {
  zone: string;
  /** The vault zone's day. */
  day: string;
  deviceDay: string;
}

/** A zone on another day than the device, with no midnight in either within the steady window. */
function zoneOnAnotherSteadyDay(from: Date): DaysApart | undefined {
  const until = new Date(from.getTime() + STEADY_DAYS_MS);
  const deviceDay = calendarDayIn(undefined, from);
  if (calendarDayIn(undefined, until) !== deviceDay) return undefined;
  for (const zone of ZONES_FAR_APART) {
    const day = calendarDayIn(zone, from);
    if (day !== deviceDay && calendarDayIn(zone, until) === day) return { zone, day, deviceDay };
  }
  return undefined;
}

async function waitForZoneOnAnotherSteadyDay(): Promise<DaysApart> {
  let found: DaysApart | undefined;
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
 * A day read after either clock left the day it was on when the zone was set
 * cannot tell the vault clock from the device clock, so the reading fails
 * rather than passes. Days only move forward, so checking after the read
 * covers the whole scenario.
 */
function confirmDaysStillApart(apart: DaysApart | undefined): void {
  if (apart === undefined) return;
  const now = new Date();
  if (calendarDayIn(undefined, now) !== apart.deviceDay || calendarDayIn(apart.zone, now) !== apart.day) {
    throw new Error(`the device or the vault left its day (${apart.deviceDay}, ${apart.day}) before the chart was read; run the scenario again`);
  }
}

async function readWhileDaysApart(read: () => Promise<string>, apart: DaysApart | undefined): Promise<string> {
  const day = await read();
  confirmDaysStillApart(apart);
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
  let apart: DaysApart | undefined;
  return {
    async setVaultTimeZoneOnAnotherDay() {
      const found = await waitForZoneOnAnotherSteadyDay();
      await driver.setVaultTimeZone(found.zone);
      await driver.openGantt();
      apart = found;
      return found.day;
    },
    todayLineDay: () => readWhileDaysApart(driver.readTodayLineDay, apart),
    undatedTaskDay: () => readWhileDaysApart(driver.readUndatedTaskDay, apart),
  };
}
