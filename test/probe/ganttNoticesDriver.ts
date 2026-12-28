import type { App } from 'obsidian';
import { readable } from 'svelte/store';
import { expect, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import GanttContainer from '../../src/bases/GanttContainer.svelte';
import { buildGanttData } from '../perf/generator/buildGanttData';
import type { GenerateParams, GraphTask } from '../perf/generator/graph';
import type { GanttNews, Notice } from './ganttNoticesDsl';

/** Protocol driver for the notices of a whole Gantt, drawn without Obsidian. */

/** Obsidian draws the icons. Its stand-in only writes down which icon it was asked for. */
vi.mock('obsidian', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  setIcon: (parent: HTMLElement, icon: string) => {
    parent.dataset.askedForIcon = icon;
  },
}));

const NOTICE = '.og-readonly-banner';
const LOAD_TIMEOUT_MS = 10000;

const OBSIDIAN = { workspace: { on: () => ({}), offref: () => {} } } as unknown as App;

const task = (title: string, details: Partial<GraphTask>): GraphTask => ({
  path: `${title}.md`,
  title,
  parents: [],
  deps: [],
  start: null,
  due: null,
  status: 'open',
  matched: true,
  ...details,
});

/** The tasks are written out below, and only a generated graph has parameters. */
const NOT_GENERATED = {} as GenerateParams;

const TASKS = [
  task('Move house', {}),
  task('Pack boxes', {
    parents: ['Move house.md'],
    start: new Date(2026, 3, 2),
    due: new Date(2026, 3, 10),
  }),
];

let pickerIsOpen = false;

export async function open({ keepsUndatedParent, aboutCalendars, aboutDateMapping }: GanttNews): Promise<void> {
  pickerIsOpen = false;
  const { data } = await buildGanttData({ tasks: TASKS, fillers: [], params: NOT_GENERATED });
  await render(GanttContainer, {
    props: {
      data: readable({
        ...data,
        showUndatedTasks: !keepsUndatedParent,
        calendarNotice: aboutCalendars,
        dateMappingNotice: aboutDateMapping,
      }),
      app: OBSIDIAN,
      themeMode: 'light',
      onOpenCalendarPicker: () => {
        pickerIsOpen = true;
      },
    },
  });
  await expect
    .poll(() => document.querySelectorAll('.wx-bar').length, {
      timeout: LOAD_TIMEOUT_MS,
      message: 'the Gantt should draw its tasks',
    })
    .toBeGreaterThan(0);
}

export function readNotices(): Notice[] {
  return Array.from(document.querySelectorAll<HTMLElement>(NOTICE))
    .map((notice) => ({ notice, top: notice.getBoundingClientRect().top }))
    .sort((a, b) => a.top - b.top)
    .map(({ notice }) => readNotice(notice));
}

function readNotice(notice: HTMLElement): Notice {
  const says = notice.innerText.trim();
  const isStatus = notice.getAttribute('role') === 'status';
  expect(isStatus || notice.matches('button'), `"${says}" should be a status or a button`).toBe(true);
  const icon = notice.querySelector<HTMLElement>('[data-asked-for-icon]')?.dataset.askedForIcon;
  return { says, icon: icon ?? 'none' };
}

export async function pressNotice(words: string): Promise<void> {
  await page.getByRole('button', { name: words }).click();
}

export const readOpened = (): 'the calendar picker' | 'nothing' =>
  pickerIsOpen ? 'the calendar picker' : 'nothing';
