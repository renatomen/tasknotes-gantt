/* global DOMRect, Element, getComputedStyle */
import type { App } from 'obsidian';
import { readable } from 'svelte/store';
import { expect } from 'vitest';
import { render } from 'vitest-browser-svelte';
import GanttContainer from '../../src/bases/GanttContainer.svelte';
import { unionCalendarBatches } from '../../src/controller/calendarItemUnion';
import type { CalendarItem, CalendarOccupancy } from '../../src/datasource/calendarItems';
import { buildGanttData } from '../perf/generator/buildGanttData';
import type { GenerateParams, GraphTask } from '../perf/generator/graph';
import type { ChartContents, EventSeries, PartOfBar, PlannedTask } from './taskBarsDsl';

/** Protocol driver for the bars of a whole Gantt, drawn without Obsidian. */

const BAR = '.wx-bar';
const PART = '.og-ghost-run, .og-instance, .og-series-spine';
const COLUMN = '.wx-scale .wx-cell';
const LOAD_TIMEOUT_MS = 10000;
const INVISIBLE = 'rgba(0, 0, 0, 0)';

/** Blocked days have to look clearly fainter than days of work. */
const FAINT_OPACITY = 0.3;

/** The theme's background, in which finished and skipped occurrences are crossed out. */
const THEME_BACKGROUND = 'white';

const OBSIDIAN = { workspace: { on: () => ({}), offref: () => {} } } as unknown as App;

/** The tasks come from the spec, and only a generated graph has parameters. */
const NOT_GENERATED = {} as GenerateParams;

const SCALES = { days: 'day', months: 'month' } as const;

function localDay(text: string): Date {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
}

const pathOf = ({ task }: PlannedTask): string => `${task}.md`;

const toGraphTask = (planned: PlannedTask): GraphTask => ({
  path: pathOf(planned),
  title: planned.task,
  parents: [],
  deps: [],
  start: localDay(planned.from),
  due: localDay(planned.to),
  status: 'open',
  matched: true,
});

const toOccupancy = (planned: Required<PlannedTask>): CalendarOccupancy[] =>
  Object.entries(planned.occurrences).map(([day, stateClass]) => ({
    family: 'recurring-instance',
    itemId: `${planned.task} on ${day}`,
    day,
    minutes: null,
    stateClass,
  }));

const toCalendarItem = ({ event, on }: EventSeries): CalendarItem => ({
  id: event,
  family: 'external-event',
  title: event,
  startDay: on[0],
  endDay: on[on.length - 1],
  occupancyDays: on,
});

interface ChartToDraw extends Omit<Required<ChartContents>, 'tasks'> {
  tasks: Required<PlannedTask>[];
}

export async function open({ tasks, series, columns }: ChartToDraw): Promise<void> {
  const { data } = await buildGanttData({ tasks: tasks.map(toGraphTask), fillers: [], params: NOT_GENERATED });
  const blockedDays = new Map(tasks.map((planned) => [pathOf(planned), planned.blocked]));
  const instances = data.instances.map((instance) => ({
    ...instance,
    ghostRuns: blockedDays.get(instance.sourcePath)?.map((startDate) => ({ startDate, days: 1 })),
  }));
  const calendar = {
    items: series.map(toCalendarItem),
    occupancyByTaskPath: new Map(tasks.map((planned) => [pathOf(planned), toOccupancy(planned)])),
    plainBarSuppressedTaskPaths: new Set(tasks.map(pathOf)),
  };
  document.documentElement.style.setProperty('--background-primary', THEME_BACKGROUND);
  await render(GanttContainer, {
    props: {
      data: readable({
        ...data,
        instances: [...unionCalendarBatches(instances, [calendar])],
        defaultScale: SCALES[columns],
      }),
      app: OBSIDIAN,
      themeMode: 'light',
    },
  });
  await expect
    .poll(() => document.querySelectorAll(BAR).length, {
      timeout: LOAD_TIMEOUT_MS,
      message: 'the chart should draw a bar for every row',
    })
    .toBe(tasks.length + series.length);
}

const boxOf = (element: HTMLElement): DOMRect => element.getBoundingClientRect();

function findBar(name: string): HTMLElement {
  const named = Array.from(document.querySelectorAll<HTMLElement>(BAR)).filter(
    (bar) => bar.innerText.trim() === name,
  );
  expect(named, `one bar should be named "${name}"`).toHaveLength(1);
  return named[0];
}

export function readBar(name: string): PartOfBar[] {
  const bar = findBar(name);
  const besideItsParts = [bar, ...Array.from(bar.querySelectorAll(`:not(${PART})`))].filter(isPainted);
  expect(besideItsParts, `the bar of "${name}" should show nothing but its parts`).toEqual([]);
  return Array.from(bar.querySelectorAll<HTMLElement>(PART))
    .sort((a, b) => boxOf(a).left - boxOf(b).left)
    .map((part) => readPart(part, bar));
}

const isSeen = (element: Element): boolean =>
  element.checkVisibility({ opacityProperty: true, visibilityProperty: true });

function isPainted(element: Element): boolean {
  const { backgroundColor, backgroundImage } = getComputedStyle(element);
  return isSeen(element) && (backgroundColor !== INVISIBLE || backgroundImage !== 'none');
}

function readPart(part: HTMLElement, bar: HTMLElement): PartOfBar {
  expectOnTheBar(part, bar);
  const { left, right } = boxOf(part);
  return { shows: whatShows(part), from: columnAt(left + 1), to: columnAt(right - 1) };
}

function expectOnTheBar(part: HTMLElement, bar: HTMLElement): void {
  const name = bar.innerText.trim();
  const { top, bottom, width, height } = boxOf(part);
  expect(
    isSeen(part) && width > 0 && height > 0,
    `the user should see every part of "${name}"`,
  ).toBe(true);
  expect(top, `every part of "${name}" should be on its bar`).toBeGreaterThanOrEqual(boxOf(bar).top);
  expect(bottom, `every part of "${name}" should be on its bar`).toBeLessThanOrEqual(boxOf(bar).bottom);
}

function whatShows(part: HTMLElement): PartOfBar['shows'] {
  const { borderTopStyle, borderTopColor, opacity, backgroundColor, backgroundImage } = getComputedStyle(part);
  const isDashed = borderTopStyle === 'dashed';
  expect(isDashed ? borderTopColor : backgroundColor, 'a part of a bar should have a colour').not.toBe(INVISIBLE);
  if (isDashed) return 'series';
  if (backgroundImage.startsWith('repeating-linear-gradient')) return 'skipped';
  if (backgroundImage.startsWith('linear-gradient')) return 'completed';
  if (Number(opacity) === 1) return 'work';
  expect(Number(opacity), 'blocked days should be clearly fainter than days of work').toBeLessThan(FAINT_OPACITY);
  return 'blocked';
}

function columnAt(x: number): string {
  const narrowest = Array.from(document.querySelectorAll<HTMLElement>(COLUMN))
    .filter((column) => boxOf(column).left <= x && x <= boxOf(column).right)
    .sort((a, b) => boxOf(a).width - boxOf(b).width)[0];
  if (!narrowest) throw new Error('every part of a bar should stand under a date');
  return /og-d-(\d{4}-\d{2}-\d{2})/.exec(narrowest.className)?.[1] ?? narrowest.innerText.trim();
}
