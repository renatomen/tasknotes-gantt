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

  it('should end tracked time on the vault day it ran when it stops exactly at the vault midnight', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.trackTime({ from: '2026-03-07T22:00:00-11:00', minutes: 120 });

    expect(await gantt.trackedTimeEndDay()).toBe('2026-03-07');
  });

  it('should end tracked time on the next vault day when it runs past the vault midnight', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.trackTime({ from: '2026-03-08T23:30:00+14:00', minutes: 60 });

    expect(await gantt.trackedTimeEndDay()).toBe('2026-03-09');
  });

  it('should end tracked time written without offsets on the day it ran when it stops at midnight', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.trackTime({ from: '2026-03-08 09:00', to: '2026-03-09 00:00' });

    expect(await gantt.trackedTimeEndDay()).toBe('2026-03-08');
  });

  it('should move tracked time to the new vault day after the vault time zone changes', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.trackTime({ from: '2026-03-08T04:30:00Z' });
    await gantt.show();

    gantt.changeVaultTimeZone('Pacific/Kiritimati');

    expect(await gantt.trackedTimeDay()).toBe('2026-03-08');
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

  it('should keep a property event written as a spaced time without an offset on its written day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.notePropertyEvent({ starts: '2026-03-08 00:30' });

    expect(await gantt.propertyEventDay()).toBe('2026-03-08');
  });

  it('should keep a property event written as a date on that date', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.notePropertyEvent({ starts: '2026-03-08' });

    expect(await gantt.propertyEventDay()).toBe('2026-03-08');
  });

  it("should keep a property event on the device's day when TaskNotes' time zone setting names no zone", async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'local' });

    gantt.notePropertyEvent({ starts: '2026-03-08T04:30:00Z' });

    expect(await gantt.propertyEventDay()).toBe(deviceDayOf('2026-03-08T04:30:00Z'));
  });

  it('should end a property event on the vault day of an end written as a time with an offset', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.notePropertyEvent({ starts: '2026-03-05', ends: '2026-03-08T04:30:00Z' });

    expect(await gantt.propertyEventEndDay()).toBe('2026-03-07');
  });

  it('should move a property event to the new vault day after the vault time zone changes', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.notePropertyEvent({ starts: '2026-03-08T04:30:00Z' });
    await gantt.show();

    gantt.changeVaultTimeZone('Pacific/Kiritimati');

    expect(await gantt.propertyEventDay()).toBe('2026-03-08');
  });
});

describe("Events from subscribed calendars follow TaskNotes' vault time zone", () => {
  it('should put a timed calendar event on the vault day when the vault clock has already reached the next day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-07T11:30:00Z' });

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-08');
  });

  it('should put a timed calendar event on the vault day when the vault clock is still on the day before', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-08T04:30:00Z' });

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-07');
  });

  it("should keep a timed calendar event on the device's day when TaskNotes' time zone setting names no zone", async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'local' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-08T04:30:00Z' });

    expect(await gantt.subscribedCalendarEventDay()).toBe(deviceDayOf('2026-03-08T04:30:00Z'));
  });

  it('should keep an all-day calendar event on its own day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-08', allDay: true });

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-08');
  });

  it('should keep an all-day calendar event given as a UTC midnight on its own day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-08T00:00:00Z', allDay: true });

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-08');
  });

  it('should put a timed calendar event with no end on the vault day', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-07T11:30:00Z', noEnd: true });

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-08');
  });

  it("should still show a timed calendar event on the chart's first day when the device's day for it is the day before", async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Kiritimati', chartStartsOn: '2026-03-08' });

    gantt.subscribedCalendarEvent({ starts: '2026-03-07T10:30:00Z' });

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-08');
  });

  it('should move a timed calendar event to the new vault day after the vault time zone changes', async () => {
    const gantt = ganttOnVault({ taskNotesVaultTimeZone: 'Pacific/Pago_Pago' });
    gantt.subscribedCalendarEvent({ starts: '2026-03-08T04:30:00Z' });
    await gantt.show();

    gantt.changeVaultTimeZone('Pacific/Kiritimati');

    expect(await gantt.subscribedCalendarEventDay()).toBe('2026-03-08');
  });
});
