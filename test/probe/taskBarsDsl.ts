import * as chart from './taskBarsDriver';

export type OccurrenceState = 'completed' | 'skipped';

export interface PlannedTask {
  task: string;
  /** "YYYY-MM-DD" */
  from: string;
  /** "YYYY-MM-DD" */
  to: string;
  /** The days, "YYYY-MM-DD", on which nobody works on it. */
  blocked?: string[];
  /** The days, "YYYY-MM-DD", on which a recurring task occurs. */
  occurrences?: Record<string, OccurrenceState>;
}

/** A calendar event that happens on several days. */
export interface EventSeries {
  event: string;
  /** "YYYY-MM-DD", from first to last. */
  on: string[];
}

/** What a spec can say about a chart. It is empty and shows days unless a spec says so. */
export interface ChartContents {
  tasks?: PlannedTask[];
  series?: EventSeries[];
  columns?: 'days' | 'months';
}

/** A part of a bar, as the user sees it. */
export interface PartOfBar {
  /** A `series` only tells when it starts and ends, not on which days in between something happens. */
  shows: 'work' | 'blocked' | 'series' | OccurrenceState;
  /** The day or month in which it starts. */
  from: string;
  /** The day or month in which it ends. */
  to: string;
}

/** DSL for specs about what the bars on the chart show. */
export interface ChartWithBars {
  /** From left to right. */
  barOf(name: string): PartOfBar[];
}

export async function openChart({
  tasks = [],
  series = [],
  columns = 'days',
}: ChartContents): Promise<ChartWithBars> {
  await chart.open({
    tasks: tasks.map(({ blocked = [], occurrences = {}, ...task }) => ({ ...task, blocked, occurrences })),
    series,
    columns,
  });
  return { barOf: chart.readBar };
}
