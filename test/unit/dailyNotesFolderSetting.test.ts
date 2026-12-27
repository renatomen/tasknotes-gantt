import { describe, expect, it } from '@jest/globals';
import { dailyNotesInVault } from '../helpers/dailyNotesFolderDsl';

describe('Timeblocks come from the folder set for daily notes', () => {
  it.each([
    ['as it is', 'Journal'],
    ['with a slash after it', 'Journal/'],
    ['with several slashes after it', 'Journal///'],
  ])('should find the daily notes when the folder is written %s', (_written, folderSetting) => {
    const vault = dailyNotesInVault({ folderSetting });

    vault.addDailyNote({ folder: 'Journal', day: '2026-03-06' });

    expect(vault.daysWithTimeblocks()).toEqual(['2026-03-06']);
  });

  it('should find the daily notes at the top of the vault when the folder is only a slash', () => {
    const vault = dailyNotesInVault({ folderSetting: '/' });

    vault.addDailyNote({ folder: '', day: '2026-03-06' });

    expect(vault.daysWithTimeblocks()).toEqual(['2026-03-06']);
  });
});
