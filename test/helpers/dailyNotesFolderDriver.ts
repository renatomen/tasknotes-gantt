import {
  createDayParser,
  DEFAULT_DAILY_NOTE_FORMAT,
  listDailyNoteTimeblocks,
  readDailyNotesConfig,
} from '../../src/bases/dailyNoteAccess';
import { expandTimeblockItems } from '../../src/datasource/calendarItems';

const WHOLE_CALENDAR = { startDate: '0001-01-01', endDateExclusive: '9999-12-31' };

const A_TIMEBLOCK = { id: 'focus', startTime: '09:00', endTime: '10:00' };

/** An Obsidian app whose core Daily notes plugin is on, with this text in its folder setting. */
function obsidianWithDailyNotesIn(folder: string): unknown {
  const dailyNotes = { enabled: true, instance: { options: { folder } } };
  return { internalPlugins: { getPluginById: (id: string) => (id === 'daily-notes' ? dailyNotes : undefined) } };
}

/** The days the Gantt draws a timeblock on, when every note at `paths` holds one. */
export function readDaysWithTimeblocks(folderSetting: string, paths: readonly string[]): string[] {
  const dailyNotes = listDailyNoteTimeblocks(
    {
      config: readDailyNotesConfig(obsidianWithDailyNotesIn(folderSetting)),
      listMarkdownFiles: () => paths.map((path) => ({ path })),
      frontmatterOf: () => ({ timeblocks: [A_TIMEBLOCK] }),
      parseDay: createDayParser(DEFAULT_DAILY_NOTE_FORMAT),
    },
    WHOLE_CALENDAR,
  );
  const { items } = expandTimeblockItems({ dailyNotes, toggles: { showTimeblocks: true } });
  return items.map((item) => item.startDay);
}
