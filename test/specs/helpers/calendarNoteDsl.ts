import * as driver from "./calendarNoteDriver";

/** DSL for specs about a calendar note that is open in the calendar editor in real Obsidian. */
export interface OpenCalendar {
  /** Changes the description in the editor, without saving it. */
  describeAs(description: string): Promise<void>;
  /** Closes the editor and saves the change when asked what to do with it. */
  saveOnClosing(): Promise<void>;
  /** The description the calendar's note holds. */
  savedDescription(): Promise<string | undefined>;
}

export async function openCalendarInItsEditor(calendar: { description: string }): Promise<OpenCalendar> {
  driver.prepareScratchVault(calendar.description);
  await driver.launchScratchVault();
  await driver.openEditor();
  return {
    describeAs: driver.fillInDescription,
    saveOnClosing: async () => {
      await driver.closeEditorTab();
      await driver.chooseToSave();
    },
    savedDescription: driver.readSavedDescription,
  };
}
