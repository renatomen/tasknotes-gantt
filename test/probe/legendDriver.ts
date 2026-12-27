/* global Element, getComputedStyle */
import { tick } from 'svelte';
import { expect } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent, type Locator } from 'vitest/browser';
import GanttLegend from '../../src/bases/GanttLegend.svelte';
import { buildLegendCatalog } from '../../src/bases/legendCatalog';
import type { LegendLayout, LegendPosition } from '../../src/bases/legendLayout';
import type { GanttLegendContext } from '../../src/bases/types/gantt-view-data';

/** A Gantt with the plugin's default settings and nothing in it. */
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
  hasNonAuthoredEdges: true,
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

/** Settles once the Gantt has moved the legend to the side it was last asked for. */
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

/** A move ends with the focus on the chosen side, which the legend sets after it is drawn again. */
async function moveToEnd(): Promise<void> {
  await moved;
  await tick();
}

export async function pickSide(side: LegendPosition): Promise<void> {
  await panel().getByRole('radio', { name: SIDE_NAMES[side] }).click();
  await moveToEnd();
}

export async function pressOnChosenSide(...keys: string[]): Promise<void> {
  (chosenSide().element() as HTMLElement).focus();
  for (const key of keys) {
    await userEvent.keyboard(`{${key}}`);
    await moveToEnd();
  }
}

export function readPlace(): LegendLayout {
  const view = gantt.getBoundingClientRect();
  const legend = panel().element().getBoundingClientRect();
  const isRight = legend.left > view.left + view.width / 2;
  const isBottom = legend.top > view.top + view.height / 2;
  expect(isRight && isBottom, 'the legend should be on one side of the chart').toBe(false);
  if (isRight) return 'right';
  return isBottom ? 'bottom' : 'full';
}

export function readFocus(): string {
  const focused = document.activeElement;
  return focused && panel().element().contains(focused) ? nameOf(focused) : '';
}

export const readControls = (): string[] =>
  Array.from(panel().element().querySelectorAll('button'), nameOf);

export const readEntriesName = (): string =>
  nameOf(panel().getByRole('region', { name: /^Legend entries/ }).element());
