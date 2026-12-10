/** The calendar day a Date holds on the device's clock: the day the Gantt's device-local grid shows it on. */
export function deviceDayOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The device's calendar day at an instant written as ISO text. */
export function readDeviceDay(instantIso: string): string {
  return deviceDayOf(new Date(instantIso));
}
