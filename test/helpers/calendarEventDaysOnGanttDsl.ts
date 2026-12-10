import * as gantt from './calendarEventDaysOnGanttDriver';
import * as taskNotes from './taskNotesVaultZoneDriver';

/**
 * DSL for specs about which day the Gantt puts a calendar event on: time
 * tracked on a task, events a note's properties describe, and events from a
 * calendar TaskNotes subscribes to. Specs say
 * which vault time zone TaskNotes holds and read the event's day "YYYY-MM-DD".
 */
export interface VaultSetup {
  /** TaskNotes' own "Vault time zone" setting. */
  taskNotesVaultTimeZone?: string;
  /** The first day "YYYY-MM-DD" the chart gathers calendar events for; early March 2026 unless a spec needs otherwise. */
  chartStartsOn?: string;
}

export interface TrackedTime {
  /** When the session started, as TaskNotes wrote it. */
  from: string;
  /** How long it ran; one hour unless a spec needs otherwise. */
  minutes?: number;
  /** When the session stopped, as TaskNotes wrote it; overrides `minutes`. */
  to?: string;
}

export interface NotePropertyEvent {
  /** The note's event start as written: a date, or a time with or without an offset. */
  starts: string;
  /** The note's event end as written; no end makes a one-day event. */
  ends?: string;
}

export interface SubscribedCalendarEvent {
  /** The event's start as the calendar gives it: a time with an offset, or a date. */
  starts: string;
  /** The calendar gives the event no end; otherwise a timed event runs one hour. */
  noEnd?: boolean;
  /** Whether the calendar marks it as an all-day event. */
  allDay?: boolean;
}

export interface GanttOnVault {
  trackTime(session: TrackedTime): void;
  /** The day the one tracked session starts on. */
  trackedTimeDay(): Promise<string>;
  /** The last day the one tracked session covers. */
  trackedTimeEndDay(): Promise<string>;
  /** A note in the Base whose properties describe one event. */
  notePropertyEvent(event: NotePropertyEvent): void;
  /** The day the one property event starts on. */
  propertyEventDay(): Promise<string>;
  /** The last day the one property event covers. */
  propertyEventEndDay(): Promise<string>;
  /** One event in a calendar TaskNotes subscribes to and the Gantt shows. */
  subscribedCalendarEvent(event: SubscribedCalendarEvent): void;
  /** The day the one subscribed-calendar event starts on. */
  subscribedCalendarEventDay(): Promise<string>;
  /** The Gantt draws its calendar events once. */
  show(): Promise<void>;
  /** The user picks another zone in TaskNotes' "Vault time zone" setting. */
  changeVaultTimeZone(zone: string): void;
}

const DEFAULT_SESSION_MINUTES = 60;

/** The device's own calendar day at an instant, for specs where the vault zone must not apply. */
export function deviceDayOf(instantIso: string): string {
  return gantt.readDeviceDay(instantIso);
}

export function ganttOnVault(setup: VaultSetup = {}): GanttOnVault {
  const plugin = taskNotes.startTaskNotes({
    settingTimeZone: setup.taskNotesVaultTimeZone ?? '',
    mdbaseTimeZone: undefined,
  });
  const chart = gantt.openGantt(plugin, setup.chartStartsOn);
  return {
    trackTime: (session) => chart.trackTime(session.from, session.to, session.minutes ?? DEFAULT_SESSION_MINUTES),
    trackedTimeDay: () => chart.readTrackedTimeDay(),
    trackedTimeEndDay: () => chart.readTrackedTimeEndDay(),
    notePropertyEvent: (event) => chart.addEventNote(event.starts, event.ends),
    propertyEventDay: () => chart.readPropertyEventDay(),
    propertyEventEndDay: () => chart.readPropertyEventEndDay(),
    subscribedCalendarEvent: (event) =>
      chart.addSubscribedCalendarEvent(event.starts, { allDay: event.allDay ?? false, noEnd: event.noEnd ?? false }),
    subscribedCalendarEventDay: () => chart.readSubscribedCalendarEventDay(),
    show: () => chart.show(),
    changeVaultTimeZone: (zone) => taskNotes.changeSettingTimeZone(plugin, zone),
  };
}
