import { GANTT_MIN_HEIGHT } from '../../src/bases/ganttHeight';
import * as gantt from './chartButtonsDriver';

/** The least height that the settings allow, in pixels. */
export const LOWEST_CHART = GANTT_MIN_HEIGHT;

/** What the Gantt has decides which buttons it offers. Unless a spec says otherwise, it offers all of them. */
export interface GanttContents {
  /** Tasks with subtasks can be collapsed. */
  subtasks?: boolean;
  /** The user sorted the tasks by a column, and can go back to the sort of the Base. */
  sorted?: boolean;
  /** Of the chart, in pixels. */
  height?: number;
  /** Of the chart, in pixels. Unless a spec says otherwise, it is as wide as a large window. */
  width?: number;
}

/** DSL for specs about the buttons that float on the chart. */
export interface GanttWithButtons {
  /** The buttons that the user cannot press, by the heights in pixels at which they cannot. */
  buttonsOutOfReach(heights: { from: number; to: number }): Promise<string[]>;
  /** The names of the buttons in each column, from top to bottom. */
  columnsFromTheRight(): string[][];
  /** The buttons that stand right at the top and right at the bottom of the chart, from the right. */
  buttonsAtTheEdges(): { top: string[]; bottom: string[] };
  /** What a press halfway between this button and the next one below it reaches. */
  reachedBelow(button: string): 'the chart' | 'something else';
}

const ALWAYS = ['Legend', 'Focus on task', 'Zoom in', 'Zoom out'];

/** The heights are those of the chart. */
export async function openGantt({
  subtasks = true,
  sorted = true,
  height = 400,
  width,
}: GanttContents = {}): Promise<GanttWithButtons> {
  await gantt.open({ subtasks, notices: 'one' });
  if (sorted) await gantt.sortByColumn();
  if (width !== undefined) await gantt.setChartWidth(width);
  await gantt.setChartHeight(height);
  const offered = ['Full screen', ...ALWAYS];
  if (subtasks) offered.push('Collapse all');
  if (sorted) offered.push('Reset to Base sort');
  return ganttWith(offered, gantt.setChartHeight);
}

/** The heights are those of the window. */
export async function openGanttInFullScreen({ notices }: { notices: gantt.Notices }): Promise<GanttWithButtons> {
  await gantt.open({ subtasks: true, notices });
  await gantt.enterFullScreen();
  return ganttWith(['Exit full screen', ...ALWAYS, 'Collapse all'], gantt.setWindowHeight);
}

const ganttWith = (offered: readonly string[], setHeight: (height: number) => Promise<void>): GanttWithButtons => ({
  buttonsOutOfReach: async ({ from, to }) => {
    const outOfReach: string[] = [];
    for (let height = from; height <= to; height += 1) {
      await setHeight(height);
      const names = offered.filter((name) => !gantt.isWithinReach(name));
      if (names.length > 0) outOfReach.push(`${height} px: ${names.join(', ')}`);
    }
    return outOfReach;
  },
  columnsFromTheRight: gantt.readColumnsFromTheRight,
  buttonsAtTheEdges: gantt.readButtonsAtTheEdges,
  reachedBelow: gantt.readReachedBelow,
});
