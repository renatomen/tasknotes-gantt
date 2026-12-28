/* global DOMRect, Element, ParentNode, getComputedStyle, requestAnimationFrame */
import type { App } from 'obsidian';
import { readable } from 'svelte/store';
import { expect } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import GanttContainer from '../../src/bases/GanttContainer.svelte';
import { buildGanttData } from '../perf/generator/buildGanttData';
import type { GenerateParams, GraphTask } from '../perf/generator/graph';
import type { ChartContents, Colour, MarkedEvent, MarkerLine, PlannedTask } from './chartMarkersDsl';

/** Protocol driver for the marker lines of a whole Gantt, drawn without Obsidian. */

const LINE = '.og-marker';
const NAME = '.og-marker-label';
const CHART = '.wx-chart';
const TASK_BAR = '.wx-bar';
const DARK_CHART = `.wx-willow-dark-theme ${CHART}`;
const DATES = '.wx-scale';
const COLUMN = `${DATES} [class*="og-d-"]`;
const LOAD_TIMEOUT_MS = 10000;
const SCROLLED_PX = 600;

const OBSIDIAN = { workspace: { on: () => ({}), offref: () => {} } } as unknown as App;

/** The tasks come from the spec, and only a generated graph has parameters. */
const NOT_GENERATED = {} as GenerateParams;

const INVISIBLE = 'rgba(0, 0, 0, 0)';
const COLOURS: Record<string, Colour> = { 'rgb(0, 128, 128)': 'teal', 'rgb(220, 20, 60)': 'crimson' };

const SCALES = { days: 'day', hours: 'hour' } as const;

function localTime(text: string): Date {
  const [year, month, day, hour = 0, minute = 0] = text.split(/\D/).map(Number);
  return new Date(year, month - 1, day, hour, minute);
}

const toGraphTask = ({ task, from, to }: PlannedTask): GraphTask => ({
  path: `${task}.md`,
  title: task,
  parents: [],
  deps: [],
  start: localTime(from),
  due: localTime(to),
  status: 'open',
  matched: true,
});

const toMarkerInput = ({ event, on, calendar, colour }: Required<MarkedEvent>) => ({
  date: on,
  name: event,
  calendarId: `${calendar}.md`,
  calendarName: calendar,
  color: colour,
});

export async function open({
  tasks,
  marked,
  now,
  columns,
}: Required<ChartContents> & { marked: Required<MarkedEvent>[] }): Promise<void> {
  const { data } = await buildGanttData({ tasks: tasks.map(toGraphTask), fillers: [], params: NOT_GENERATED });
  await render(GanttContainer, {
    props: {
      data: readable({
        ...data,
        showToolbar: true,
        defaultScale: SCALES[columns],
        calendarMarkers: marked.map(toMarkerInput),
        todayClock: () => localTime(now),
      }),
      app: OBSIDIAN,
      themeMode: 'light',
    },
  });
  await chartIsDrawn();
}

async function chartIsDrawn(): Promise<void> {
  await expect
    .poll(() => document.querySelectorAll(TASK_BAR).length, {
      timeout: LOAD_TIMEOUT_MS,
      message: 'the chart should draw its tasks',
    })
    .toBeGreaterThan(0);
  await expect.poll(() => findLines().length, { message: 'the chart should draw its marker lines' }).toBeGreaterThan(0);
  await scrollingIsDone();
}

/** The chart hears of a scroll one frame later, and fails if it is gone by then. */
const scrollingIsDone = (): Promise<unknown> => new Promise(requestAnimationFrame);

/** The chart draws only the columns in view. */
async function bringIntoView(line: HTMLElement): Promise<void> {
  const chart = find(CHART);
  const { left, right, width } = boxOf(chart);
  const place = boxOf(line).left;
  if (place >= left && place <= right) return;
  await scrollTo(Math.round(chart.scrollLeft + place - left - width / 2));
}

/** The chart can undo a scroll while it settles after opening, so this scrolls until it stays. */
async function scrollTo(target: number): Promise<void> {
  const chart = find(CHART);
  await expect
    .poll(
      async () => {
        chart.scrollLeft = target;
        await scrollingIsDone();
        return chart.scrollLeft;
      },
      { message: 'the chart should scroll through time' },
    )
    .toBeCloseTo(target, 0);
}

const boxOf = (element: HTMLElement): DOMRect => element.getBoundingClientRect();

const findLines = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>(LINE)).sort((a, b) => boxOf(a).left - boxOf(b).left);

const find = (selector: string, within: ParentNode = document): HTMLElement => {
  const found = within.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`the chart should have a "${selector}"`);
  return found;
};

const nameOf = (line: HTMLElement): string => find(NAME, line).innerText.trim();

function findLine(name: string): HTMLElement {
  const named = findLines().filter((line) => nameOf(line) === name);
  expect(named, `one marker line should be named "${name}"`).toHaveLength(1);
  expectReadableName(named[0]);
  return named[0];
}

export async function readLines(): Promise<MarkerLine[]> {
  const lines: MarkerLine[] = [];
  for (const line of findLines()) {
    lines.push({ says: nameOf(line), at: await readPlaceOf(line), colour: readColour(line) });
  }
  return lines;
}

function readColour(line: HTMLElement): string {
  const { backgroundColor } = getComputedStyle(line);
  const behindName = getComputedStyle(find(NAME, line)).backgroundColor;
  expect(behindName, `"${nameOf(line)}" should be written on the colour of its line`).toBe(backgroundColor);
  return COLOURS[backgroundColor] ?? backgroundColor;
}

export const readPlace = (name: string): Promise<string> => readPlaceOf(findLine(name));

async function readPlaceOf(line: HTMLElement): Promise<string> {
  await bringIntoView(line);
  expectAcrossTheChart(line);
  await expect
    .poll(() => findColumnStartingAt(line), { message: `"${nameOf(line)}" should stand at the start of a column` })
    .toBeDefined();
  return describeColumn(findColumnStartingAt(line) as HTMLElement);
}

function expectAcrossTheChart(line: HTMLElement): void {
  const name = nameOf(line);
  const chart = boxOf(find(CHART));
  const { top, bottom, left, right, width } = boxOf(line);
  expect(width, `the line of "${name}" should be drawn`).toBeGreaterThan(0);
  expect(top, `the line of "${name}" should start under the dates`).toBeCloseTo(boxOf(find(DATES)).bottom, 0);
  expect(bottom, `the line of "${name}" should reach below the tasks`).toBeGreaterThan(
    boxOf(find(TASK_BAR)).bottom,
  );
  expect(left, `the line of "${name}" should be in the chart`).toBeGreaterThanOrEqual(chart.left);
  expect(right, `the line of "${name}" should be in the chart`).toBeLessThanOrEqual(chart.right);
  expectReadableName(line);
}

function expectReadableName(line: HTMLElement): void {
  const written = find(NAME, line);
  const name = nameOf(line);
  const { color, backgroundColor } = getComputedStyle(written);
  expect(
    written.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    `the user should see "${name}"`,
  ).toBe(true);
  expect(backgroundColor, `"${name}" should have a colour behind it`).not.toBe(INVISIBLE);
  expect([INVISIBLE, backgroundColor], `"${name}" should stand out from the colour behind it`).not.toContain(color);
  expect(boxOf(written).bottom, `"${name}" should not be cut off at the end of its line`).toBeLessThanOrEqual(
    boxOf(line).bottom,
  );
}

/** The narrowest column that starts where the line stands: an hour rather than the day it belongs to. */
function findColumnStartingAt(line: HTMLElement): HTMLElement | undefined {
  const { left } = boxOf(line);
  const width = (column: HTMLElement): number => boxOf(column).width;
  return Array.from(document.querySelectorAll<HTMLElement>(COLUMN))
    .filter((column) => Math.abs(boxOf(column).left - left) < 1)
    .sort((a, b) => width(a) - width(b))[0];
}

function describeColumn(column: HTMLElement): string {
  const day = /og-d-(\d{4}-\d{2}-\d{2})/.exec(column.className)?.[1];
  const hour = /^\d{2}:\d{2}$/.exec(column.innerText.trim())?.[0];
  return [day, hour].filter(Boolean).join(' ');
}

export function readNamesFromTopToBottom(): string[] {
  const lines = findLines();
  lines.forEach(expectReadableName);
  const names = lines.map((line) => find(NAME, line));
  names.sort((a, b) => boxOf(a).top - boxOf(b).top);
  names.reduce((above, below) => {
    expect(
      boxOf(below).top,
      `"${below.innerText}" should not cover "${above.innerText}"`,
    ).toBeGreaterThanOrEqual(boxOf(above).bottom);
    return below;
  });
  return names.map((name) => name.innerText.trim());
}

async function pointAt(name: string): Promise<Element | null> {
  const line = findLine(name);
  await bringIntoView(line);
  const { left, top, width, height } = boxOf(find(NAME, line));
  return document.elementFromPoint(left + width / 2, top + height / 2);
}

export async function readHint(name: string): Promise<string[]> {
  const pointedAt = await pointAt(name);
  return pointedAt?.closest<HTMLElement>('[title]')?.title.split('\n') ?? [];
}

export async function readNameInFront(name: string): Promise<string> {
  const inFront = (await pointAt(name))?.closest<HTMLElement>(LINE);
  if (!inFront) return 'nothing';
  expectReadableName(inFront);
  return nameOf(inFront);
}

export async function readTaskUnder(name: string): Promise<string> {
  const line = findLine(name);
  await bringIntoView(line);
  const bar = boxOf(find(TASK_BAR));
  const endOfName = boxOf(find(NAME, line)).bottom;
  expect(bar.bottom, `the task should reach below the name "${name}"`).toBeGreaterThan(endOfName);
  const { left, width } = boxOf(line);
  const pointedAt = document.elementFromPoint(left + width / 2, (endOfName + bar.bottom) / 2);
  return pointedAt?.closest<HTMLElement>(TASK_BAR)?.innerText.trim() ?? 'nothing';
}

export async function scrollThroughTime(): Promise<void> {
  const before = boxOf(findLines()[0]).left;
  await scrollTo(find(CHART).scrollLeft + SCROLLED_PX);
  const moved = before - boxOf(findLines()[0]).left;
  expect(moved, 'the lines should move along').toBeCloseTo(SCROLLED_PX, 0);
}

export async function changeTheme(): Promise<void> {
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect
    .poll(() => document.querySelector(DARK_CHART), { message: 'the chart should turn dark' })
    .not.toBeNull();
  await chartIsDrawn();
}
