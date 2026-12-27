/* global Element, HTMLButtonElement, getComputedStyle */
import { tick } from 'svelte';
import { expect } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent, type Locator } from 'vitest/browser';
import GanttLegend from '../../src/bases/GanttLegend.svelte';
import { buildLegendCatalog } from '../../src/bases/legendCatalog';
import type { LegendLayout, LegendPosition } from '../../src/bases/legendLayout';
import type { GanttLegendContext } from '../../src/bases/types/gantt-view-data';

const PLAIN_GANTT: GanttLegendContext = {
  taskNotesPresent: false,
  barFillSource: 'default',
  barStripSource: 'none',
  barIconSource: 'none',
  statusColors: [],
  priorityColors: [],
  calendarPalette: [],
  calendarMarkerColor: undefined,
  hasRecordedRecurringOccurrences: false,
  showDateIndicators: true,
  hasNonAuthoredEdges: false,
  calendarEventColor: null,
  externalOccurrenceColor: null,
  estimateMeaning: 'calendar-days',
  nonWorkingRendering: 'shaded',
  calendarItems: { showRecurring: false },
  externalCalendarsEnabled: false,
};

const SIDE_NAMES: Record<LegendPosition, string> = { right: 'Right', bottom: 'Bottom' };

/** How Obsidian highlights a control, fixed here because each theme has its own colour. */
const HIGHLIGHT = 'rgb(128, 0, 128)';

/** The view the legend opens in. It is large enough for the legend to stay on one half of it. */
let gantt: HTMLElement;

let moved: Promise<void> = Promise.resolve();

function addGantt(): HTMLElement {
  const view = document.createElement('div');
  view.style.cssText = `position: relative; width: 1000px; height: 600px; --interactive-accent: ${HIGHLIGHT}`;
  document.body.replaceChildren(view);
  return view;
}

const panel = (): Locator => page.getByRole('region', { name: 'Gantt legend' });

export async function open(layout: LegendLayout): Promise<void> {
  gantt = addGantt();
  moved = Promise.resolve();
  const { rerender } = await render(GanttLegend, {
    target: gantt,
    props: {
      groups: buildLegendCatalog(PLAIN_GANTT),
      layout,
      position: layout === 'full' ? 'right' : layout,
      onPositionChange: (position: LegendPosition) => {
        moved = rerender({ position, layout: position });
      },
      onDismiss: () => {},
    },
  });
  await expect.element(panel()).toBeVisible();
  await expect.poll(readFocus, { message: 'an open legend should have the focus' }).not.toBe('');
  expect(readPlace(), 'the legend should open where it was asked to').toBe(layout);
}

const sides = (): Locator => panel().getByRole('radio');
const chosenSide = (): Locator => panel().getByRole('radio', { checked: true });

const nameOf = (control: Element): string =>
  control.getAttribute('aria-label') ?? control.textContent?.trim() ?? '';

function isChosen(side: Element): boolean {
  const announced = side.getAttribute('aria-checked') === 'true';
  const highlighted = getComputedStyle(side).backgroundColor === HIGHLIGHT;
  expect(highlighted, `"${nameOf(side)}" should be highlighted only while it is chosen`).toBe(announced);
  return announced;
}

export const readSides = (): string[] =>
  sides()
    .elements()
    .map((side) => (isChosen(side) ? `${nameOf(side)} (chosen)` : nameOf(side)));

/** A move by keyboard ends with the focus on the chosen side, set once the legend is drawn again. */
async function moveToEnd(): Promise<void> {
  await moved;
  await tick();
}

export async function pickSide(side: LegendPosition): Promise<void> {
  const control = panel().getByRole('radio', { name: SIDE_NAMES[side] });
  await control.click();
  await moveToEnd();
  await expect.element(control, { message: `the legend should take the pick of "${side}"` }).toBeChecked();
}

/** A legend opens with the focus on its close button, which comes right after the sides. */
async function reachChosenSide(): Promise<void> {
  const chosen = nameOf(chosenSide().element());
  if (readFocus() !== chosen) await userEvent.tab({ shift: true });
  expect(readFocus(), 'Shift+Tab should lead from the close button to the chosen side').toBe(chosen);
}

export async function pressOnChosenSide(key: string): Promise<void> {
  await reachChosenSide();
  await userEvent.keyboard(`{${key}}`);
  await moveToEnd();
}

export function readPlace(): LegendLayout {
  const view = gantt.getBoundingClientRect();
  const legend = panel().element().getBoundingClientRect();
  const isInside =
    legend.left >= view.left &&
    legend.right <= view.right &&
    legend.top >= view.top &&
    legend.bottom <= view.bottom;
  expect(isInside, 'the whole legend should be inside the chart').toBe(true);
  const places: Record<LegendLayout, boolean> = {
    right: legend.left > view.left + view.width / 2,
    bottom: legend.top > view.top + view.height / 2,
    full: legend.width === view.width && legend.height === view.height,
  };
  const seen = (Object.keys(places) as LegendLayout[]).filter((place) => places[place]);
  expect(seen, 'the legend should be on one side of the chart, or cover it').toHaveLength(1);
  return seen[0]!;
}

export function readFocus(): string {
  const focused = document.activeElement;
  return focused && panel().element().contains(focused) ? nameOf(focused) : '';
}

const controls = (): HTMLButtonElement[] =>
  Array.from(panel().element().querySelectorAll('button'));

export const readControls = (): string[] => controls().map(nameOf);

export const readCaptions = (): string[] => controls().map((control) => control.innerText.trim());

export const readEntriesName = (): string =>
  nameOf(panel().getByRole('region', { name: /^Legend entries/ }).element());

/** Looks for the dot's element where the chart's stylesheet, which is not loaded here, would paint it. */
export const readEntriesWithCornerDot = (): string[] =>
  panel()
    .getByRole('listitem')
    .elements()
    .filter((entry) => entry.querySelector('.wx-bar .og-override-dot'))
    .map((entry) => entry.querySelector('h3')?.textContent ?? '');
