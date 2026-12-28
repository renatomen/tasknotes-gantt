import * as chart from './chartMarkersDriver';

/** The colours a calendar can have in these specs. */
export type Colour = 'teal' | 'crimson';

/** A calendar event the user marked on the chart. */
export interface MarkedEvent {
  event: string;
  /** "YYYY-MM-DD" */
  on: string;
  calendar?: string;
  colour?: Colour;
}

export interface PlannedTask {
  task: string;
  /** "YYYY-MM-DD" */
  from: string;
  /** "YYYY-MM-DD" */
  to: string;
}

/** What a spec can say about a chart. It has one long task and no markers unless a spec says so. */
export interface ChartContents {
  tasks?: PlannedTask[];
  marked?: MarkedEvent[];
  /** "YYYY-MM-DD HH:mm". Outside the time the chart shows, unless a spec says so. */
  now?: string;
  columns?: 'days' | 'hours';
}

/** A line from the top of the chart to its bottom, as the user sees it. */
export interface MarkerLine {
  says: string;
  /** The day, or the day and hour, whose column the line stands at the start of. */
  at: string;
  colour: string;
}

/** DSL for specs about the marker lines on the chart. */
export interface ChartWithMarkers {
  /** From left to right. */
  lines(): Promise<MarkerLine[]>;
  placeOf(name: string): Promise<string>;
  namesFromTopToBottom(): string[];
  /** The lines of text shown to a user who points at this name. */
  hintOn(name: string): Promise<string[]>;
  /** The name in front where this one is written. It is this one, unless another covers it. */
  nameSeenWhereItSays(name: string): Promise<string>;
  /** The task a user who points at this line gets hold of. */
  taskInReachUnder(name: string): Promise<string>;
  scrollThroughTime(): Promise<void>;
  changeTheme(): Promise<void>;
}

const LONG_TASK: PlannedTask = { task: 'Move house', from: '2026-04-02', to: '2026-07-10' };
const LONG_BEFORE_THE_TASK = '2025-01-01 12:00';

export async function openChart({
  tasks = [LONG_TASK],
  marked = [],
  now = LONG_BEFORE_THE_TASK,
  columns = 'days',
}: ChartContents): Promise<ChartWithMarkers> {
  await chart.open({
    tasks,
    now,
    columns,
    marked: marked.map(({ event, on, calendar = 'Work', colour = 'teal' }) => ({ event, on, calendar, colour })),
  });
  return {
    lines: chart.readLines,
    placeOf: chart.readPlace,
    namesFromTopToBottom: chart.readNamesFromTopToBottom,
    hintOn: chart.readHint,
    nameSeenWhereItSays: chart.readNameInFront,
    taskInReachUnder: chart.readTaskUnder,
    scrollThroughTime: chart.scrollThroughTime,
    changeTheme: chart.changeTheme,
  };
}
