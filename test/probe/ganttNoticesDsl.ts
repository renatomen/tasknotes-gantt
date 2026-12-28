import * as gantt from './ganttNoticesDriver';

/** What there is to tell about a Gantt. Nothing, unless a spec says so. */
export interface GanttNews {
  /** A parent without dates stays in view, although such tasks are hidden, because its subtask has dates. */
  keepsUndatedParent?: boolean;
  aboutCalendars?: string;
  aboutDateMapping?: string;
}

/** A line above the chart, as the user sees it. */
export interface Notice {
  says: string;
  icon: string;
}

/** DSL for specs about the notices above the chart. */
export interface GanttWithNotices {
  /** From top to bottom. */
  notices(): Notice[];
  /** Takes up what the notice with these words offers. */
  follow(words: string): Promise<void>;
  opened(): 'the calendar picker' | 'nothing';
}

export async function openReadOnlyGantt({
  keepsUndatedParent = false,
  aboutCalendars,
  aboutDateMapping,
}: GanttNews = {}): Promise<GanttWithNotices> {
  await gantt.open({ keepsUndatedParent, aboutCalendars, aboutDateMapping });
  return { notices: gantt.readNotices, follow: gantt.pressNotice, opened: gantt.readOpened };
}
