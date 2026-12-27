import { expect } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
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
const CONFLICT_DAYS = '.og-week-conflict, .og-strip-conflict, .og-year-grid .og-year-conflict';
const COLOUR_KEYS = '.og-cal-legend-key, .og-year-key';

const calendarNote = (workingDays: WorkingDays): Record<string, unknown> => ({
  tngantt: 'calendar',
  pattern: PATTERNS[workingDays],
});

const linkTo = (name: string): string => `[[${name}]]`;

/** Opens a note in the editor. Links lead to `calendars`, or else to a Monday to Friday calendar. */
function openNote(
  frontmatter: Record<string, unknown>,
  calendars: Readonly<Record<string, WorkingDays>> = {},
): void {
  const workingDaysOf = new Map(
    Object.entries(calendars).map(([name, workingDays]) => [linkTo(name), workingDays]),
  );
  render(CalendarEditorForm, {
    props: {
      initial: formFromFrontmatter(frontmatter),
      initialName: 'Team',
      onSave: async () => {},
      resolveMember: (link: string) =>
        classifyMember(link, (name) => ({
          name,
          frontmatter: calendarNote(workingDaysOf.get(link) ?? 'Monday to Friday'),
        })),
    },
  });
}

export function openCalendar(workingDays: WorkingDays): void {
  openNote(calendarNote(workingDays));
}

export function openCalendarSet(members: Readonly<Record<string, WorkingDays>>): void {
  openNote({ tngantt: 'calendar-set', calendars: Object.keys(members).map(linkTo) }, members);
}

export async function openPreview(preview: Preview): Promise<void> {
  const { tab, drawing } = PREVIEWS[preview];
  const tabButton = page.getByRole('tab', { name: tab, exact: true });
  await tabButton.click();
  await expect.element(tabButton).toHaveAttribute('aria-selected', 'true');
  const shown = [drawing, GUIDANCE].filter((part) => document.querySelector(part) !== null);
  expect(shown, `the ${preview} preview should show either a drawing or guidance`).toHaveLength(1);
}

export async function addMember(name: string): Promise<void> {
  await page.getByRole('button', { name: '+ Add member' }).click();
  const field = page.getByPlaceholder('[[Calendar note]]').last();
  await field.fill(linkTo(name));
  await expect.element(field).toHaveValue(linkTo(name));
}

const textsOf = (selector: string): string[] =>
  Array.from(document.querySelectorAll(selector), (element) => element.textContent?.trim() ?? '');

export const readGuidance = (): string[] => textsOf(GUIDANCE);

export const readColourKey = (): string[] => textsOf(COLOUR_KEYS);

/** The date of every day drawn as a conflict, as "YYYY-MM-DD": its tooltip starts with it. */
export const readConflictDates = (): string[] =>
  Array.from(
    document.querySelectorAll<HTMLElement>(CONFLICT_DAYS),
    (day) => day.title.split('\n')[0],
  );
