/* global getComputedStyle, OffscreenCanvas, Element, HTMLInputElement, DOMRect */
import { tick } from 'svelte';
import { expect, onTestFinished, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent, type Locator } from 'vitest/browser';
import CalendarEditorForm from '../../src/editor/CalendarEditorForm.svelte';
import { formFromFrontmatter } from '../../src/editor/calendarEditorState';
import { classifyMember } from '../../src/editor/unionPreview';

const PATTERNS = {
  'Monday to Friday': 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
  'Sunday to Thursday': 'FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH',
  'Monday to Thursday': 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH',
  'every second Monday': 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO',
  'every third Monday': 'FREQ=WEEKLY;INTERVAL=3;BYDAY=MO',
  /** In an order the editor does not write itself, so writing it again would change the note. */
  'every Friday': 'BYDAY=FR;FREQ=WEEKLY',
  'the 31st of every month': 'FREQ=MONTHLY;BYMONTHDAY=31',
};
export type WorkingDays = keyof typeof PATTERNS;

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A Monday, for the patterns that need to know their first week. */
const FIRST_WEEK = '2026-01-05';

const PREVIEWS = {
  week: { tab: 'Week', drawing: '.og-week-grid', problem: '.og-week-flag' },
  'Gantt strip': { tab: 'Gantt strip', drawing: '.og-strip-track', problem: '.og-strip-flag' },
  year: { tab: 'Year', drawing: '.og-year-grid', problem: '.og-year-flag' },
};
export type Preview = keyof typeof PREVIEWS;

const PROBLEMS = Object.values(PREVIEWS)
  .map(({ problem }) => problem)
  .join(', ');

const FORM = '.og-cal-group';
const GUIDANCE = '.og-cal-empty';
const IN_CONFLICT = '.og-week-conflict, .og-strip-conflict, .og-year-cell.og-year-conflict';
const COLOUR_KEYS = '.og-cal-legend-key, .og-year-key';

/** What the form calls each of its lists, and what it calls one entry of that list. */
const LISTS = {
  nonWorkingDays: { title: 'Non-working days', entry: 'non-working day', key: 'non_working' },
  events: { title: 'Events', entry: 'event', key: 'events' },
  workingHours: { title: 'Working hours', entry: 'hours', key: 'working_hours' },
  members: { title: 'Member calendars', entry: 'member', key: 'calendars' },
} as const;
export type List = keyof typeof LISTS;
/** The lists whose entries are one text each. */
const TEXT_LISTS = ['workingHours', 'members'] as const;
export type TextList = (typeof TEXT_LISTS)[number];
export type DatedList = Exclude<List, TextList>;

/** The Obsidian colours the editor paints with, fixed here because each Obsidian theme has its own. */
const THEME = {
  '--background-primary': 'white',
  '--background-modifier-border': 'grey',
  '--background-modifier-error': 'red',
  '--color-red': 'red',
  '--color-blue': 'blue',
  '--color-yellow': 'yellow',
  '--interactive-accent': 'purple',
  '--text-normal': 'black',
  '--text-muted': 'dimgrey',
  '--text-faint': 'darkgrey',
};

const calendarNote = (workingDays: WorkingDays): Record<string, unknown> => ({
  tngantt: 'calendar',
  pattern: PATTERNS[workingDays],
  ...(PATTERNS[workingDays].includes('INTERVAL') && { pattern_start: FIRST_WEEK }),
});

/** What a note says when it has each mistake. */
const MISTAKES = {
  'an unknown colour': { tngantt: 'calendar', color: 'blurple' },
  'a pattern that does not say how often it repeats': { tngantt: 'calendar', pattern: 'BYDAY=MO' },
  'a pattern of every second week without its first week': {
    tngantt: 'calendar',
    pattern: 'FREQ=WEEKLY;INTERVAL=2',
  },
  'working hours that end before they start': {
    tngantt: 'calendar',
    working_hours: ['17:00-09:00'],
  },
  'an unknown timezone': { tngantt: 'calendar', timezone: 'Mars/Olympus' },
  'a member that is not a link': { tngantt: 'calendar-set', calendars: ['Auckland'] },
};
export type Mistake = keyof typeof MISTAKES;

/** An entry of a list of dates: one day, or a period that only the note itself can change. */
export type DatedEntry =
  | { date: string; name?: string; marker?: boolean }
  | { from: string; to: string; name: string };

const toNote = (entry: DatedEntry): Record<string, unknown> =>
  'from' in entry ? { start: entry.from, end: entry.to, name: entry.name } : { ...entry };

function fromNote(written: Record<string, unknown>): DatedEntry {
  const { date, start, end, name, marker, ...unknown } = written;
  expect(unknown, 'a note should have only what a calendar can read').toStrictEqual({});
  expect(Object.values(written), 'a note should have a value for each field').not.toContain(undefined);
  const entry = { date, from: start, to: end, name, marker };
  return Object.fromEntries(
    Object.entries(entry).filter(([, value]) => value !== undefined)
  ) as DatedEntry;
}

const linkTo = (name: string): string => `[[${name}]]`;

interface Calendar {
  name: string;
  workingDays: WorkingDays;
}

/** The calendars in the vault of the open editor, by the link that leads to each. */
let vault = new Map<string, Calendar>();

/** The name of the calendar found by each lookup the open editor made. */
let lookups: string[] = [];

interface Suggestions {
  of: 'calendars' | 'timezones';
  field: HTMLInputElement;
}

/** The suggestions the open editor asked Obsidian for, until it ends them. */
let suggestions = new Set<Suggestions>();

const suggest =
  (of: Suggestions['of']) =>
  (field: HTMLInputElement): (() => void) => {
    const added = { of, field };
    suggestions.add(added);
    return () => suggestions.delete(added);
  };

/** What the note of the open editor says. */
let note: Record<string, unknown> = {};

/** How often the vault finished writing the note of the open editor. */
let timesSaved = 0;

/** Settles once the vault can finish writing a note. */
let vaultReady = Promise.resolve();
let makeVaultReady = (): void => {};

let isWriting = false;

async function writeNote(changes: Record<string, unknown>): Promise<void> {
  expect(isWriting, 'the note should not be written again during a write').toBe(false);
  isWriting = true;
  await vaultReady;
  Object.assign(note, changes);
  timesSaved += 1;
  isWriting = false;
}

/** What the open editor offers the view around it, which asks a user who closes it what to do. */
let form: Pick<ReturnType<typeof CalendarEditorForm>, 'canSave' | 'hasUnsavedEdits' | 'save'>;

function addToVault(name: string, workingDays: WorkingDays): void {
  vault.set(linkTo(name), { name, workingDays });
}

const tabNamed = (name: string): Locator => page.getByRole('tab', { name, exact: true });

async function openNote(
  frontmatter: Record<string, unknown>,
  calendars: Readonly<Record<string, WorkingDays>> = {}
): Promise<void> {
  await cleanup();
  vault = new Map();
  lookups = [];
  suggestions = new Set();
  note = { ...frontmatter };
  timesSaved = 0;
  vaultReady = Promise.resolve();
  isWriting = false;
  for (const [name, colour] of Object.entries(THEME)) {
    document.documentElement.style.setProperty(name, colour);
  }
  for (const [name, workingDays] of Object.entries(calendars)) addToVault(name, workingDays);
  const { component } = await render(CalendarEditorForm, {
    props: {
      initial: formFromFrontmatter(frontmatter),
      initialName: 'Team',
      onSave: writeNote,
      attachMemberSuggest: suggest('calendars'),
      attachTimezoneSuggest: suggest('timezones'),
      resolveMember: (link: string) =>
        classifyMember(link, (target) => {
          const calendar = vault.get(target);
          if (calendar === undefined) return null;
          lookups.push(calendar.name);
          return { name: calendar.name, frontmatter: calendarNote(calendar.workingDays) };
        }),
    },
  });
  form = component;
  await expect.element(tabNamed('Edit')).toBeVisible();
}

/** The hours a calendar works on some of its days, such as "10:00-14:00" on every Friday. */
export interface AvailabilityBlock {
  workingDays: WorkingDays;
  hours: string;
}

export interface CalendarContents extends Readonly<Record<DatedList, readonly DatedEntry[]>> {
  workingDays: WorkingDays;
  workingHours: readonly string[];
  timezone: string;
  /** Left out, the note says nothing about availability. */
  availability?: readonly AvailabilityBlock[];
}

export async function openCalendar(calendar: CalendarContents): Promise<void> {
  await openNote({
    ...calendarNote(calendar.workingDays),
    working_hours: calendar.workingHours,
    timezone: calendar.timezone,
    non_working: calendar.nonWorkingDays.map(toNote),
    events: calendar.events.map(toNote),
    ...(calendar.availability && {
      availability: calendar.availability.map(({ workingDays, hours }) => ({
        pattern: PATTERNS[workingDays],
        hours: [hours],
      })),
    }),
  });
}

export const openCalendarWith = (mistake: Mistake): Promise<void> => openNote(MISTAKES[mistake]);

export async function openCalendarSet(
  members: Readonly<Record<string, WorkingDays>>,
  brokenLinks: readonly string[]
): Promise<void> {
  const links = [...Object.keys(members), ...brokenLinks].map(linkTo);
  await openNote({ tngantt: 'calendar-set', calendars: links }, members);
}

const nameField = (): Locator => page.getByPlaceholder('Calendar name');

export const rename = (name: string): Promise<void> => fillIn(nameField(), name);

async function openTab(name: string): Promise<void> {
  const tab = tabNamed(name);
  await tab.click();
  await expect.element(tab).toHaveAttribute('aria-selected', 'true');
}

export async function openForm(): Promise<void> {
  await openTab('Edit');
  await expect.element(nameField()).toBeVisible();
}

/** Looks for the parts of every view, because one can wrongly stay beside another. */
function partsShown(): string[] {
  const parts = Object.entries(PREVIEWS).flatMap(([preview, { drawing, problem }]) => [
    { name: `${preview} drawing`, part: drawing },
    { name: `${preview} problem`, part: problem },
  ]);
  return [...parts, { name: 'guidance', part: GUIDANCE }, { name: 'form', part: FORM }]
    .filter(({ part }) => shows(part))
    .map(({ name }) => name);
}

export async function openPreview(preview: Preview): Promise<void> {
  await openTab(PREVIEWS[preview].tab);
  expect(
    [[`${preview} drawing`], ['guidance']],
    `the ${preview} preview should show only its drawing or only guidance`
  ).toContainEqual(partsShown());
}

export async function openPreviewWithProblem(preview: Preview): Promise<void> {
  await openTab(PREVIEWS[preview].tab);
  expect(partsShown(), `the ${preview} preview should show only its problem`).toEqual([
    `${preview} problem`,
  ]);
}

/** What only one view of a calendar shows, by the name of its tab. */
const CONTENTS: Record<string, string> = {
  Edit: FORM,
  ...Object.fromEntries(
    Object.values(PREVIEWS).map(({ tab, drawing, problem }) => [tab, `${drawing}, ${problem}`])
  ),
};

function isUnderlined(tab: Element): boolean {
  const { borderBottomWidth, borderBottomColor } = getComputedStyle(tab);
  const [, , , opacity] = pixelOf(borderBottomColor);
  return parseFloat(borderBottomWidth) > 0 && opacity > 0;
}

const isAnnounced = (tab: Element): boolean => tab.getAttribute('aria-selected') === 'true';

const shows = (content: string): boolean =>
  Array.from(document.querySelectorAll(content)).some(isSeen);

/**
 * A view is open when its content shows, its tab is underlined and the tab is announced as selected.
 * Every preview gives the same guidance, so guidance counts as the content of the announced one.
 */
export const readViews = (): string[] =>
  page
    .getByRole('tab')
    .elements()
    .map((tab) => {
      const name = tab.textContent?.trim() ?? '';
      const isGuiding = name !== 'Edit' && isAnnounced(tab) && shows(GUIDANCE);
      const isShown = shows(CONTENTS[name]!) || isGuiding;
      const signs = { underlined: isUnderlined(tab), announced: isAnnounced(tab) };
      expect(signs, `the tab of ${name} should tell whether that view shows`).toEqual({
        underlined: isShown,
        announced: isShown,
      });
      return isShown ? `${name} (open)` : name;
    });

const shownYear = (): Locator => page.getByText(/^\d{4}$/);

export const readYear = (): number => Number(shownYear().element().textContent);

export function readDaysOfYear(): { from: string; to: string } {
  const dates = Array.from(document.querySelectorAll<HTMLElement>('.og-year-cell'))
    .filter(isSeen)
    .map((day) => day.title.slice(0, 10));
  expect(dates, 'the year preview should draw some days').not.toEqual([]);
  return { from: dates[0], to: dates[dates.length - 1] };
}

export async function showNextYear(): Promise<void> {
  const year = readYear();
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect.element(shownYear()).toHaveTextContent(String(year + 1));
}

export async function addMember(name: string, workingDays: WorkingDays): Promise<void> {
  addToVault(name, workingDays);
  await addText('members', linkTo(name));
}

export const removeMember = (name: string): Promise<void> => removeText('members', linkTo(name));

async function fillIn(field: Locator, text: string): Promise<void> {
  await field.fill(text);
  await expect.element(field).toHaveValue(text);
}

/** What the user sees, so without the words of a hidden part. */
const textsOf = (selector: string): string[] =>
  Array.from(document.querySelectorAll<HTMLElement>(selector))
    .filter(isSeen)
    .map((element) => element.innerText.trim());

export const readGuidance = (): string[] => textsOf(GUIDANCE);

export const readProblems = (): string[] => textsOf(PROBLEMS);

/** Names every field that has suggestions, also one that has left the editor and should have none. */
export const readSuggestions = (): string[] =>
  Array.from(suggestions, ({ of, field }) => {
    const place = vault.get(field.value)?.name ?? field.value;
    return `${of} for ${field.isConnected ? place : 'a field that is gone'}`;
  });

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

/** The list of members has no name of its own, so its button to add one tells it apart. */
const listNamed = (list: List): Locator =>
  list === 'members'
    ? page.getByRole('group').filter({ has: page.getByRole('button', { name: '+ Add member' }) })
    : page.getByRole('group', { name: LISTS[list].title, exact: true });

const dateFieldsOf = (list: DatedList): HTMLInputElement[] =>
  Array.from(listNamed(list).element().querySelectorAll<HTMLInputElement>('input[type="date"]'));

const nameFieldsOf = (list: DatedList): Locator =>
  listNamed(list).getByPlaceholder('Name (optional)');

/** The position of a day among the days of a list that the form can change. */
function positionOf(list: DatedList, date: string): number {
  const dates = dateFieldsOf(list).map((field) => field.value);
  const matches = dates.filter((shown) => shown === date);
  expect(matches, `${LISTS[list].title} should have one entry for ${date}`).toEqual([date]);
  return dates.indexOf(date);
}

const textFieldsOf = (list: TextList): HTMLInputElement[] =>
  Array.from(listNamed(list).element().querySelectorAll('input'));

const textsIn = (list: TextList): string[] => textFieldsOf(list).map((field) => field.value);

export async function addText(list: TextList, text: string): Promise<void> {
  const texts = textsIn(list);
  await listNamed(list)
    .getByRole('button', { name: `+ Add ${LISTS[list].entry}` })
    .click();
  await expect.poll(() => textFieldsOf(list).length).toBe(texts.length + 1);
  await fillIn(page.elementLocator(textFieldsOf(list)[texts.length]!), text);
}

export async function removeText(list: TextList, text: string): Promise<void> {
  const texts = textsIn(list);
  expect(texts, `${LISTS[list].title} should have ${text} before it is removed`).toContain(text);
  await listNamed(list)
    .getByRole('button', { name: `Remove ${LISTS[list].entry}` })
    .nth(texts.indexOf(text))
    .click();
  await expect.poll(() => textFieldsOf(list).length).toBe(texts.length - 1);
}

const expectDays = (list: DatedList, count: number): Promise<void> =>
  expect.poll(() => dateFieldsOf(list).length).toBe(count);

export async function addDay(list: DatedList, date: string, name: string): Promise<void> {
  const position = dateFieldsOf(list).length;
  await listNamed(list)
    .getByRole('button', { name: `+ Add ${LISTS[list].entry}` })
    .click();
  await expectDays(list, position + 1);
  await fillIn(page.elementLocator(dateFieldsOf(list)[position]!), date);
  await fillIn(nameFieldsOf(list).nth(position), name);
}

export async function removeDay(list: DatedList, date: string): Promise<void> {
  const position = positionOf(list, date);
  const count = dateFieldsOf(list).length;
  await listNamed(list)
    .getByRole('button', { name: `Remove ${LISTS[list].entry}` })
    .nth(position)
    .click();
  await expectDays(list, count - 1);
}

const markerBoxesOf = (list: DatedList): Locator =>
  listNamed(list).getByRole('checkbox', { name: 'Marker' });

export async function makeMarker(list: DatedList, date: string): Promise<void> {
  const box = markerBoxesOf(list).nth(positionOf(list, date));
  await box.click();
  await expect.element(box).toBeChecked();
}

export async function stopBeingMarker(list: DatedList, date: string): Promise<void> {
  const box = markerBoxesOf(list).nth(positionOf(list, date));
  await expect.element(box).toBeChecked();
  await box.click();
  await expect.element(box).not.toBeChecked();
}

/** How many of the days in a list have a choice to become a marker. */
export function readMarkerChoices(list: DatedList): number {
  expect(dateFieldsOf(list), `${LISTS[list].title} should have a day to look at`).not.toEqual([]);
  return markerBoxesOf(list).elements().length;
}

const weekdayButton = (day: Weekday): Locator =>
  page
    .getByRole('group', { name: 'Working weekdays' })
    .getByRole('button', { name: day.slice(0, 3), exact: true });

/** The editor may refuse, so a spec reads the outcome itself. */
export async function askToDropDay(day: Weekday): Promise<void> {
  expect(readWorkingWeekdays(), `${day} should be a working day before it is dropped`).toContain(day);
  await weekdayButton(day).click();
}

const OPAQUE = 255;

/** A working day is both filled with colour and announced as pressed. */
export const readWorkingWeekdays = (): Weekday[] =>
  WEEKDAYS.filter((day) => {
    const button = weekdayButton(day).element();
    const [, , , opacity] = pixelOf(getComputedStyle(button).backgroundColor);
    const isPressed = button.getAttribute('aria-pressed') === 'true';
    expect(opacity, `${day} should be filled exactly when it is announced as a working day`).toBe(
      isPressed ? OPAQUE : 0
    );
    return isPressed;
  });

/** Types a number and leaves the field, which is when the editor takes it. */
async function enterNumber(field: string, number: number): Promise<void> {
  const box = page.elementLocator(document.querySelector(field)!);
  await box.fill(String(number));
  await expect.element(box).toHaveValue(number);
  await userEvent.tab();
}

export const repeatEvery = (periods: number): Promise<void> =>
  enterNumber('.og-rrule-interval input', periods);

export async function repeatMonthlyOn(day: number): Promise<void> {
  await page.elementLocator(document.querySelector('.og-rrule-row select')!).selectOptions('Monthly');
  await expect.poll(() => document.querySelector('.og-rrule-monthly')).not.toBeNull();
  await enterNumber('.og-rrule-monthly input[type="number"]', day);
}

/**
 * The working days the note says, by name, or its own words when they have no name here.
 * A start other than the one a calendar opens with follows the name.
 */
export function readSavedPattern(): string {
  const { pattern, pattern_start } = note;
  const named = (Object.keys(PATTERNS) as WorkingDays[]).find(
    (workingDays) => PATTERNS[workingDays] === pattern
  );
  if (named && pattern_start === calendarNote(named).pattern_start) return named;
  if (named && typeof pattern_start === 'string') return `${named} from ${pattern_start}`;
  return JSON.stringify({ pattern, pattern_start });
}

export async function startPatternOn(date: string): Promise<void> {
  await fillIn(page.getByLabelText('Anchor date'), date);
}

const timezoneField = (): Locator => page.getByPlaceholder('Search a timezone');

export const changeTimezone = (timezone: string): Promise<void> => fillIn(timezoneField(), timezone);

export const readSavedTimezone = (): unknown => note.timezone;

/** Undefined when the user sees no offset. */
export function readTimezoneOffset(): string | undefined {
  const hint = timezoneField().element().closest('.og-cal-field')!.querySelector('.og-cal-hint');
  expect(hint !== null && isSeen(hint), 'the timezone should have a hint').toBe(true);
  return /Currently (\S+)/.exec((hint as HTMLElement).innerText)?.[1];
}

export function readMentionsAvailability(): boolean {
  expect(isAnnounced(tabNamed('Edit').element()), 'only the form mentions it, so it should be open').toBe(true);
  return page.getByText(/^Availability blocks/).elements().some(isSeen);
}

export const readSavedAvailability = (): unknown => note.availability;

const SUMMER_TIME_IN_AUCKLAND = new Date('2026-09-26T14:00:00Z');
const ONE_MINUTE = 60_000;

/** The editor reads the time from the browser, so the browser's clock and its repeating timers stop. */
export function stopTimeBeforeSummerTime(): void {
  vi.useFakeTimers({
    now: SUMMER_TIME_IN_AUCKLAND.getTime() - ONE_MINUTE,
    toFake: ['Date', 'setInterval', 'clearInterval'],
  });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

export async function startSummerTime(): Promise<void> {
  vi.advanceTimersByTime(ONE_MINUTE);
  expect(new Date(), 'the clocks should have just gone forward').toEqual(SUMMER_TIME_IN_AUCKLAND);
  await tick();
}

/** The repeating timers are the only ones that stopped with the time, so no other is counted. */
export function readFollowsTime(): boolean {
  expect(vi.isFakeTimers(), 'the time should have stopped before the editor opened').toBe(true);
  return vi.getTimerCount() > 0;
}

const saveButton = (): Locator => page.getByRole('button', { name: /^(Save|Saving…)$/ });

async function expectNoSaveUnderWay(): Promise<void> {
  await expect.element(saveButton()).toHaveTextContent(/^\s*Save\s*$/);
}

async function expectSaved(): Promise<void> {
  await expectNoSaveUnderWay();
  await expect.element(page.getByText('Unsaved changes')).not.toBeInTheDocument();
}

export async function save(): Promise<void> {
  await saveButton().click();
  await expectSaved();
}

export async function startSaving(): Promise<void> {
  await expectNoSaveUnderWay();
  vaultReady = new Promise((resolve) => {
    makeVaultReady = resolve;
  });
  await saveButton().click();
  await expect.element(saveButton()).toHaveTextContent('Saving…');
}

export async function finishSaving(): Promise<void> {
  makeVaultReady();
  await expectSaved();
}

export const askForSave = (): Promise<void> => form.save();

export async function readCanBeSaved(): Promise<boolean> {
  const offeredToView = form.canSave();
  await expect
    .poll(() => saveButton().element().matches(':enabled'), {
      message: 'the Save button should offer a save exactly when the view around it is offered one',
    })
    .toBe(offeredToView);
  return offeredToView;
}

export async function readHasUnsavedEdits(): Promise<boolean> {
  const toldToView = form.hasUnsavedEdits();
  await expect
    .poll(() => page.getByText('Unsaved changes').elements().some(isSeen), {
      message: 'the editor should warn of unsaved edits exactly when it tells the view around it',
    })
    .toBe(toldToView);
  return toldToView;
}

export const readTimesSaved = (): number => timesSaved;

export const readNote = (list: DatedList): DatedEntry[] =>
  (note[LISTS[list].key] as Record<string, unknown>[]).map(fromNote);

export const readSavedTexts = (list: TextList): string[] => note[LISTS[list].key] as string[];

export const readSavedMembers = (): string[] =>
  readSavedTexts('members').map((link) => vault.get(link)?.name ?? `no calendar at ${link}`);

const isSeen = (part: Element): boolean =>
  part.checkVisibility({ opacityProperty: true, visibilityProperty: true });

const REQUEST_TO_FIX = '.og-cal-header-error';

/** What the user sees flagged: the name of the field, or of the section when more fields share the message. */
export function readMistakes(): string[] {
  expect(isAnnounced(tabNamed('Edit').element()), 'only the form explains mistakes, so it should be open').toBe(true);
  const messages = Array.from(document.querySelectorAll('.og-cal-error')).filter(isSeen);
  const mistakes = messages.filter((message) => !message.matches(REQUEST_TO_FIX));
  const asksForFixes = mistakes.length < messages.length;
  expect(asksForFixes, 'the editor should ask for fixes exactly when it explains a mistake').toBe(
    mistakes.length > 0
  );
  return mistakes.map((message) => {
    const place =
      message.closest('.og-cal-field')?.querySelector('.og-cal-label') ??
      message.closest('.og-cal-group')?.querySelector('.og-cal-group-title');
    return `${place?.textContent?.trim() ?? 'Outside every section'}: ${message.textContent?.trim()}`;
  });
}

/** Each entry the user sees, in order: the date and name of a day, or what stands in for a period. */
export const readEntries = (list: DatedList): string[] =>
  Array.from(listNamed(list).element().querySelectorAll<HTMLElement>('legend ~ div'))
    .filter(isSeen)
    .map((row) => {
      const [date, name] = Array.from(row.querySelectorAll('input')).filter(isSeen);
      return date && name ? `${date.value} ${name.value}` : row.innerText.trim();
    });

const isTextList = (list: List): list is TextList =>
  (TEXT_LISTS as readonly List[]).includes(list);

/** The field that tells the entries of a list apart. */
const firstFieldsOf = (list: List): HTMLInputElement[] =>
  isTextList(list) ? textFieldsOf(list) : dateFieldsOf(list);

/** What the user sees of an entry, from left to right. Only an event has a choice to be a marker. */
function partsOf(list: List, position: number): Record<string, Element> {
  const remove = listNamed(list).getByRole('button', { name: `Remove ${LISTS[list].entry}` });
  if (isTextList(list)) {
    return { Text: textFieldsOf(list)[position]!, Remove: remove.nth(position).element() };
  }
  const markerBox = markerBoxesOf(list).elements()[position];
  return {
    Date: dateFieldsOf(list)[position]!,
    Name: nameFieldsOf(list).nth(position).element(),
    ...(markerBox && { Marker: markerBox.closest('label') ?? markerBox }),
    Remove: remove.nth(position).element(),
  };
}

/** Parts on one line can differ by less than this, because the browser rounds their sizes. */
const ONE_PIXEL = 1;

const middleOf = ({ top, bottom }: DOMRect): number => (top + bottom) / 2;

/** Whether every part of an entry starts where all parts of the entry above it have ended. */
function isBelow(parts: Element[], partsAbove: Element[]): boolean {
  const top = Math.min(...parts.map((part) => part.getBoundingClientRect().top));
  const bottomAbove = Math.max(...partsAbove.map((part) => part.getBoundingClientRect().bottom));
  return top >= bottomAbove;
}

/** The entries not below the one before, and their parts that leave their line or their column. */
export function readOutOfLine(list: List): string[] {
  const entries = firstFieldsOf(list);
  expect(entries.length, `${LISTS[list].title} should have entries to compare`).toBeGreaterThan(1);
  const firstEntry = partsOf(list, 0);
  return entries.flatMap((entry, position) => {
    const line = entry.getBoundingClientRect();
    const entryParts = partsOf(list, position);
    const entryAbove = entries[position - 1];
    if (entryAbove && !isBelow(Object.values(entryParts), Object.values(partsOf(list, position - 1)))) {
      return [`${entry.value} is not below ${entryAbove.value}`];
    }
    const parts = Object.entries(entryParts);
    return parts.flatMap(([name, part], index) => {
      const box = part.getBoundingClientRect();
      if (Math.abs(middleOf(box) - middleOf(line)) > ONE_PIXEL) {
        return [`${name} of ${entry.value} is on another line`];
      }
      const [nameBefore, partBefore] = parts[index - 1] ?? [];
      if (partBefore && box.left < partBefore.getBoundingClientRect().right) {
        return [`${name} of ${entry.value} overlaps ${nameBefore}`];
      }
      const inColumn = box.left === firstEntry[name]!.getBoundingClientRect().left;
      return inColumn ? [] : [`${name} of ${entry.value} is in another column`];
    });
  });
}

const LOOK = [
  'color',
  'fontSize',
  'fontWeight',
  'backgroundColor',
  'border',
  'borderRadius',
  'padding',
  'cursor',
] as const;
export type Look = Record<(typeof LOOK)[number], string>;

function lookOf(part: Element): Look {
  const style = getComputedStyle(part);
  return Object.fromEntries(LOOK.map((property) => [property, style[property]])) as Look;
}

type EntriesLook = Record<'field' | 'add' | 'remove', Look>;

export const readLook = (list: Exclude<List, 'members'>): EntriesLook & { title: Look } => ({
  title: lookOf(listNamed(list).element().querySelector('legend')!),
  ...readEntriesLook(list),
});

/** How the parts that every list of the form has are painted. The field and Remove are the first entry's. */
export function readEntriesLook(list: List): EntriesLook {
  const group = listNamed(list);
  const buttonNamed = (name: string): Element =>
    group.getByRole('button', { name }).first().element();
  return {
    field: lookOf(group.element().querySelector('input[type="text"]')!),
    add: lookOf(buttonNamed(`+ Add ${LISTS[list].entry}`)),
    remove: lookOf(buttonNamed(`Remove ${LISTS[list].entry}`)),
  };
}
