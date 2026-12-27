import * as gantt from './dailyNotesFolderDriver';

/**
 * DSL for specs about which notes count as daily notes. Specs give the folder
 * as the user wrote it in Obsidian's Daily notes settings, add daily notes that
 * hold a timeblock, and read the days the Gantt has timeblocks for.
 */
export interface DailyNotesInVault {
  /** `folder` is where the note really is; `''` is the top of the vault. */
  addDailyNote(note: { folder: string; day: string }): void;
  daysWithTimeblocks(): string[];
}

export function dailyNotesInVault(setup: { folderSetting: string }): DailyNotesInVault {
  const paths: string[] = [];
  return {
    addDailyNote: ({ folder, day }) => {
      paths.push(folder === '' ? `${day}.md` : `${folder}/${day}.md`);
    },
    daysWithTimeblocks: () => gantt.readDaysWithTimeblocks(setup.folderSetting, paths),
  };
}
