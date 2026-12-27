import { expect } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, type Locator } from 'vitest/browser';
import CalendarEditorForm from '../../src/editor/CalendarEditorForm.svelte';
import { formFromFrontmatter } from '../../src/editor/calendarEditorState';
import { classifyMember } from '../../src/editor/unionPreview';

const PATTERNS = {
  'Monday to Friday': 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
  'Sunday to Thursday': 'FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH',
};
export type WorkingDays = keyof typeof PATTERNS;

const PREVIEWS = {
  week: { tab: 'Week', drawing: '.og-week-grid' },
  'Gantt strip': { tab: 'Gantt strip', drawing: '.og-strip-track' },
  year: { tab: 'Year', drawing: '.og-year-grid' },
};
export type Preview = keyof typeof PREVIEWS;

const GUIDANCE = '.og-cal-empty';
const DAYS = '.og-week-col, .og-strip-cell, .og-year-cell';
const IN_CONFLICT = '.og-week-conflict, .og-strip-conflict, .og-year-conflict';
const COLOUR_KEYS = '.og-cal-legend-key, .og-year-key';

const calendarNote = (workingDays: WorkingDays): Record<string, unknown> => ({
  tngantt: 'calendar',
  pattern: PATTERNS[workingDays],
});

const linkTo = (name: string): string => `[[${name}]]`;

interface Calendar {
  name: string;
  workingDays: WorkingDays;
}

/** The calendars in the vault of the open editor, by the link that leads to each. */
let vault = new Map<string, Calendar>();

/** The name of the calendar found by each lookup the open editor made. */
let lookups: string[] = [];

function addToVault(name: string, workingDays: WorkingDays): void {
  vault.set(linkTo(name), { name, workingDays });
}

const tabNamed = (name: string): Locator => page.getByRole('tab', { name, exact: true });

async function openNote(
  frontmatter: Record<string, unknown>,
  calendars: Readonly<Record<string, WorkingDays>> = {},
): Promise<void> {
  vault = new Map();
  lookups = [];
  for (const [name, workingDays] of Object.entries(calendars)) addToVault(name, workingDays);
  await render(CalendarEditorForm, {
    props: {
      initial: formFromFrontmatter(frontmatter),
      initialName: 'Team',
      onSave: async () => {},
      resolveMember: (link: string) =>
        classifyMember(link, (target) => {
          const calendar = vault.get(target);
          if (calendar === undefined) return null;
          lookups.push(calendar.name);
          return { name: calendar.name, frontmatter: calendarNote(calendar.workingDays) };
        }),
    },
  });
  await expect.element(tabNamed('Edit')).toBeVisible();
}

export async function openCalendar(workingDays: WorkingDays): Promise<void> {
  await openNote(calendarNote(workingDays));
}

export async function openCalendarSet(
  members: Readonly<Record<string, WorkingDays>>,
  brokenLinks: readonly string[],
): Promise<void> {
  const links = [...Object.keys(members), ...brokenLinks].map(linkTo);
  await openNote({ tngantt: 'calendar-set', calendars: links }, members);
}

export async function openPreview(preview: Preview): Promise<void> {
  const { tab, drawing } = PREVIEWS[preview];
  const tabButton = tabNamed(tab);
  await tabButton.click();
  await expect.element(tabButton).toHaveAttribute('aria-selected', 'true');
  const shown = [drawing, GUIDANCE].filter((part) => document.querySelector(part) !== null);
  expect(shown, `the ${preview} preview should show either a drawing or guidance`).toHaveLength(1);
}

export async function showNextYear(): Promise<void> {
  const shownYear = page.getByText(/^\d{4}$/);
  const year = Number(shownYear.element().textContent);
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect.element(shownYear).toHaveTextContent(String(year + 1));
}

export async function addMember(name: string, workingDays: WorkingDays): Promise<void> {
  addToVault(name, workingDays);
  await page.getByRole('button', { name: '+ Add member' }).click();
  const field = page.getByPlaceholder('[[Calendar note]]').last();
  await field.fill(linkTo(name));
  await expect.element(field).toHaveValue(linkTo(name));
}

const textsOf = (selector: string): string[] =>
  Array.from(document.querySelectorAll(selector), (element) => element.textContent?.trim() ?? '');

export const readGuidance = (): string[] => textsOf(GUIDANCE);

export const readLookups = (): string[] => [...lookups];

export const readColourKey = (): string[] => textsOf(COLOUR_KEYS);

export interface ShownDay {
  /** "Mon" to "Sun". */
  weekday: string;
  inConflict: boolean;
}

const weekdayOf = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' });

/** The week names its days; the other previews start a day's tooltip with its "YYYY-MM-DD" date. */
const readWeekday = (day: HTMLElement): string =>
  day.querySelector('.og-week-label')?.textContent ?? weekdayOf(day.title.slice(0, 10));

export const readDays = (): ShownDay[] =>
  Array.from(document.querySelectorAll<HTMLElement>(DAYS), (day) => ({
    weekday: readWeekday(day),
    inConflict: day.matches(IN_CONFLICT),
  }));
