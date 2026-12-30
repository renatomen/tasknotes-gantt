/* global DOMRect */
import type { App } from 'obsidian';
import { tick } from 'svelte';
import { writable, type Writable } from 'svelte/store';
import { expect, onTestFinished } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import GanttContainer from '../../src/bases/GanttContainer.svelte';
import type { GanttData } from '../../src/bases/types/gantt-view-data';
import { buildGanttData } from '../perf/generator/buildGanttData';
import type { GenerateParams, GraphTask } from '../perf/generator/graph';

/** Protocol driver for the buttons on the chart of a whole Gantt, drawn without Obsidian. */

const CHART = '.gtcell';
const BUTTON = `${CHART} button[aria-label]`;
const NOTICE = '.og-readonly-banner';
const WINDOW = { width: 1280, height: 640 };
const LOAD_TIMEOUT_MS = 10000;
/** A button's corners are round, so a press right in a corner misses it. */
const CORNER_PX = 2;
/** The space that the design leaves between the outermost buttons and the edges of the chart. */
const MARGIN_PX = 16;
/** The browser lays the page out in fractions of a pixel. */
const ROUNDING_PX = 0.5;

const OBSIDIAN = { workspace: { on: () => ({}), offref: () => {} } } as unknown as App;

/** The tasks are written out below, and only a generated graph has parameters. */
const NOT_GENERATED = {} as GenerateParams;

const task = (title: string, parents: string[] = []): GraphTask => ({
  path: `${title}.md`,
  title,
  parents,
  deps: [],
  start: new Date(2026, 3, 2),
  due: new Date(2026, 3, 10),
  status: 'open',
  matched: true,
});

/** How many notices stand above the chart. A Gantt without TaskNotes always says that it is read-only. */
export type Notices = 'one' | 'several';

const FURTHER_NOTICES = {
  one: {},
  several: { calendarNotice: 'Displaying 2 calendars', dateMappingNotice: 'Using "due" for the end date.' },
};

const NOTICE_COUNT = { one: 1, several: 3 };

let data: Writable<GanttData>;

export async function open({ subtasks, notices }: { subtasks: boolean; notices: Notices }): Promise<void> {
  const tasks = [task('Move house'), task('Pack boxes', subtasks ? ['Move house.md'] : [])];
  const { data: plain } = await buildGanttData({ tasks, fillers: [], params: NOT_GENERATED });
  data = writable({ ...plain, ...FURTHER_NOTICES[notices] });
  await render(GanttContainer, { props: { data, app: OBSIDIAN, themeMode: 'light', onOpenCalendarPicker: () => {} } });
  await expect
    .poll(() => document.querySelectorAll('.wx-bar').length, {
      timeout: LOAD_TIMEOUT_MS,
      message: 'the Gantt should draw its tasks',
    })
    .toBeGreaterThan(0);
  expect(document.querySelectorAll(NOTICE)).toHaveLength(NOTICE_COUNT[notices]);
}

export async function sortByColumn(): Promise<void> {
  await page.getByText('Task', { exact: true }).click();
  await expect.element(page.getByRole('button', { name: 'Reset to Base sort' })).toBeInTheDocument();
}

export async function setChartHeight(height: number): Promise<void> {
  data.update((current) => ({ ...current, minHeight: height, maxHeight: height }));
  await tick();
  expect(chartBox().height, 'the chart should take the height it is given').toBeCloseTo(height, 0);
}

export async function setChartWidth(width: number): Promise<void> {
  onTestFinished(() => page.viewport(WINDOW.width, WINDOW.height));
  await page.viewport(width, WINDOW.height);
  await expect
    .poll(() => chartBox().width, { message: 'the chart should take the width it is given' })
    .toBeCloseTo(width, 0);
}

export async function enterFullScreen(): Promise<void> {
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.element(page.getByRole('button', { name: 'Exit full screen' })).toBeInTheDocument();
  onTestFinished(() => page.viewport(WINDOW.width, WINDOW.height));
}

export async function setWindowHeight(height: number): Promise<void> {
  await page.viewport(WINDOW.width, height);
  await expect
    .poll(() => chartBox().bottom, { message: 'the chart should reach the lower edge of the window' })
    .toBeCloseTo(height, 0);
}

const chartBox = (): DOMRect => document.querySelector(CHART)!.getBoundingClientRect();

/** Whether the button shows whole on the chart, and a press on any part of it reaches it. */
export function isWithinReach(name: string): boolean {
  const button = document.querySelector<HTMLElement>(`${CHART} button[aria-label="${name}"]`);
  if (!button?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
  const { left, top, right, bottom } = button.getBoundingClientRect();
  const chart = chartBox();
  const isOnChart =
    left >= chart.left - ROUNDING_PX &&
    top >= chart.top - ROUNDING_PX &&
    right <= chart.right + ROUNDING_PX &&
    bottom <= chart.bottom + ROUNDING_PX;
  const across = [left + CORNER_PX, (left + right) / 2, right - CORNER_PX];
  const down = [top + CORNER_PX, (top + bottom) / 2, bottom - CORNER_PX];
  return isOnChart && across.every((x) => down.every((y) => button.contains(document.elementFromPoint(x, y))));
}

const readButtons = (): { name: string; box: DOMRect }[] =>
  Array.from(document.querySelectorAll(BUTTON)).map((button) => ({
    name: button.getAttribute('aria-label')!,
    box: button.getBoundingClientRect(),
  }));

export function readColumnsFromTheRight(): string[][] {
  const columns = new Map<number, { name: string; box: DOMRect }[]>();
  for (const button of readButtons()) {
    const left = Math.round(button.box.left);
    columns.set(left, [...(columns.get(left) ?? []), button]);
  }
  return [...columns]
    .sort(([one], [other]) => other - one)
    .map(([, buttons]) => buttons.sort((one, other) => one.box.top - other.box.top).map(({ name }) => name));
}

export function readButtonsAtTheEdges(): { top: string[]; bottom: string[] } {
  const chart = chartBox();
  const fromTheRight = readButtons().sort((one, other) => other.box.left - one.box.left);
  const isAtEdge = (space: number): boolean => Math.abs(space - MARGIN_PX) <= ROUNDING_PX;
  return {
    top: fromTheRight.filter(({ box }) => isAtEdge(box.top - chart.top)).map(({ name }) => name),
    bottom: fromTheRight.filter(({ box }) => isAtEdge(chart.bottom - box.bottom)).map(({ name }) => name),
  };
}

export function readReachedBelow(name: string): 'the chart' | 'something else' {
  const buttons = readButtons();
  const box = buttons.find((button) => button.name === name)?.box;
  if (!box) throw new Error(`the chart has no button "${name}"`);
  const nextTop = Math.min(...buttons.map((button) => button.box.top).filter((top) => top >= box.bottom));
  const reached = document.elementFromPoint((box.left + box.right) / 2, (box.bottom + nextTop) / 2);
  return reached?.closest('.wx-gantt') ? 'the chart' : 'something else';
}
