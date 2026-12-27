/* global getComputedStyle, OffscreenCanvas */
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
const IN_CONFLICT = '.og-week-conflict, .og-strip-conflict, .og-year-cell.og-year-conflict';
const COLOUR_KEYS = '.og-cal-legend-key, .og-year-key';

/** The Obsidian colours the editor paints with, fixed here because each Obsidian theme has its own. */
const THEME = {
  '--background-primary': 'white',
  '--background-modifier-border': 'grey',
  '--background-modifier-error': 'red',
  '--color-red': 'red',
  '--color-blue': 'blue',
  '--color-yellow': 'yellow',
};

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
  for (const [name, colour] of Object.entries(THEME)) {
    document.documentElement.style.setProperty(name, colour);
  }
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

const shownYear = (): Locator => page.getByText(/^\d{4}$/);

export const readYear = (): number => Number(shownYear().element().textContent);

export async function showNextYear(): Promise<void> {
  const year = readYear();
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect.element(shownYear()).toHaveTextContent(String(year + 1));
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

export interface ColourKey {
  meaning: string;
  /** Such as "red" or "striped red", or "nothing" when no colour is painted. */
  colour: string;
}

export const readColourKeys = (): ColourKey[] =>
  Array.from(document.querySelectorAll(COLOUR_KEYS), (key) => ({
    meaning: key.textContent?.trim() ?? '',
    colour: nameColourOf(key.querySelector('i')),
  }));

/** Named by the strongest of red, green and blue, so that a tint has the name of its colour. */
const COLOUR_NAMES: Record<string, string> = {
  'red green blue': 'grey',
  'red green': 'yellow',
  red: 'red',
  blue: 'blue',
};

function nameColourOf(swatch: HTMLElement | null): string {
  if (swatch === null || swatch.offsetWidth === 0 || swatch.offsetHeight === 0) return 'nothing';
  const { backgroundColor, backgroundImage } = getComputedStyle(swatch);
  const [red, green, blue, opacity] = pixelOf(backgroundColor);
  if (opacity === 0) return 'nothing';
  const strongest = Math.max(red, green, blue);
  const strong = Object.entries({ red, green, blue }).filter(([, light]) => light === strongest);
  const name = COLOUR_NAMES[strong.map(([colour]) => colour).join(' ')] ?? backgroundColor;
  return backgroundImage === 'none' ? name : `striped ${name}`;
}

/** Painting the colour turns any CSS notation into red, green, blue and opacity from 0 to 255. */
function pixelOf(colour: string): [number, number, number, number] {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
  canvas.fillStyle = colour;
  canvas.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, opacity = 0] = canvas.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, opacity];
}

/** The "YYYY-MM-DD" date of each day in conflict. The tooltip of such a day starts with its date. */
export const readConflicts = (): string[] =>
  Array.from(document.querySelectorAll<HTMLElement>(IN_CONFLICT), (day) => day.title.slice(0, 10));
