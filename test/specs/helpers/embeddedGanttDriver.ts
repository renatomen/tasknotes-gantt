import { browser } from "@wdio/globals";
import * as chart from "./chartHeight";
import type { Notices, ScrollBar } from "./embeddedGanttDsl";
import * as elements from "./elementsInFrame";
import { launchVault, note, openInNewTab } from "./vaultLauncher";
import { waitUntilOrExplain } from "./waitReady";

/** Protocol driver for a Gantt that a note embeds in real Obsidian. */
/* global Element */

const NOTE = "Plan.md";
const GANTT_BASE = "Gantt.base";
const EMBED = ".bases-embed";
const GANTT = `${EMBED} .og-bases-gantt`;
const NOTICE = `${GANTT} .og-readonly-banner`;
const TASKS = `${GANTT} .wx-gantt`;
const TASK_ROW = `${TASKS} .wx-grid .wx-row[data-id]`;
/** Only a Gantt with subtasks can collapse them. Here, the parent without dates has one. */
const BUTTONS_WITH_SUBTASKS = ["Focus on task", "Collapse all", "Zoom in", "Zoom out", "Full screen", "Legend"];
const LOAD_TIMEOUT_MS = 60000;
const SETTLE_TIMEOUT_MS = 10000;

/**
 * Without TaskNotes the Gantt says that it is read-only. It also says when two
 * calendars show, and when a parent without dates stays for its subtask.
 */
const NOTICE_COUNT: Record<Notices, number> = { none: 0, one: 1, several: 3 };

const WEEKDAYS_CALENDAR = "Weekdays.md";
const SUNDAY_CALENDAR = "Sunday to Thursday.md";
const PARENT_WITHOUT_DATES = "Someday.md";

export async function launchVaultWithEmbed({
  taskNames,
  notices,
  maxHeight,
}: {
  taskNames: readonly string[];
  notices: Notices;
  maxHeight?: number;
}): Promise<void> {
  const several = notices === "several";
  const files: Record<string, string> = {
    [NOTE]: `Before the plan\n\n![[${GANTT_BASE}]]\n\nAfter the plan\n`,
    [GANTT_BASE]: baseWithGantt([
      ...(several ? OPTIONS_FOR_NOTICES : []),
      ...(maxHeight === undefined ? [] : [`    tngantt_maxHeight: ${maxHeight}`]),
    ]),
  };
  for (const [index, name] of taskNames.entries()) {
    const parent = several && index === 0 ? ["parent:", '  - "[[Someday]]"'] : [];
    files[`${name}.md`] = note("scheduled: 2026-04-02", "due: 2026-04-10", ...parent);
  }
  if (several) {
    files[PARENT_WITHOUT_DATES] = note("someday: true");
    files[WEEKDAYS_CALENDAR] = note("tngantt: calendar", 'pattern: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"');
    files[SUNDAY_CALENDAR] = note("tngantt: calendar", 'pattern: "FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH"');
  }
  // TaskNotes opens its starter note on request alone, so it cannot take the place of this one.
  await launchVault({ files, withTaskNotes: notices === "none" });
}

const OPTIONS_FOR_NOTICES = [
  "    tngantt_showUndatedTasks: false",
  "    tngantt_displayCalendars:",
  "      default: true",
  "      entries:",
  '        - link: "[[Weekdays]]"',
  "          enabled: true",
  '        - link: "[[Sunday to Thursday]]"',
  "          enabled: true",
];

const baseWithGantt = (options: readonly string[]): string =>
  [
    "filters:",
    "  or:",
    "    - 'note.scheduled'",
    "    - 'note.someday'",
    "views:",
    "  - type: obsidianGantt",
    '    name: "Gantt"',
    "    tngantt_startDateProperty: note.scheduled",
    "    tngantt_endDateProperty: note.due",
    "    tngantt_parentProperty: note.parent",
    ...options,
    "    order:",
    "      - file.name",
    "    sort:",
    "      - property: file.name",
    "        direction: ASC",
    "",
  ].join("\n");

export async function openNote({ notices }: { notices: Notices }): Promise<void> {
  await openInNewTab(NOTE);
  let earlier = "";
  let layout = "";
  await waitUntilOrExplain(
    async () => {
      earlier = layout;
      layout = await readLayout();
      const { rows, notices: shown } = JSON.parse(layout) as { rows: number; notices: number };
      return rows > 0 && shown === NOTICE_COUNT[notices] && layout === earlier;
    },
    () => `the embedded Gantt should come to rest with ${NOTICE_COUNT[notices]} notices, but it went from ${earlier} to ${layout}`,
    { timeout: LOAD_TIMEOUT_MS },
  );
}

const readLayout = (): Promise<string> =>
  browser.execute(
    (gantt, noticeSelector, tasks, row) => {
      const heightOf = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().height;
      return JSON.stringify({
        rows: document.querySelectorAll(row).length,
        notices: Array.from(document.querySelectorAll(noticeSelector)).filter((notice) =>
          notice.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
        ).length,
        ganttHeight: heightOf(gantt),
        tasksHeight: heightOf(tasks),
        tasksLength: document.querySelector(tasks)?.scrollHeight,
      });
    },
    GANTT,
    NOTICE,
    TASKS,
    TASK_ROW,
  );

export const readScrollBars = (): Promise<ScrollBar[]> =>
  browser.execute(
    (embedSelector, tasksSelector) => {
      const embed = document.querySelector(embedSelector)!;
      const tasks = embed.querySelector(tasksSelector)!;
      const hasScrollBar = (element: Element) => {
        const { overflowY } = window.getComputedStyle(element);
        return overflowY === "scroll" || (overflowY === "auto" && element.scrollHeight > element.clientHeight);
      };
      return [embed, ...embed.querySelectorAll("*")].filter(hasScrollBar).map((element) => {
        if (element === tasks) return "the tasks";
        return element.contains(tasks) ? "the whole Gantt" : "a part of the Gantt that should not scroll";
      });
    },
    EMBED,
    TASKS,
  );

export async function readButtonsNotWhole(): Promise<string[]> {
  await scrollNoteToEmbed();
  return elements.readButtonsNotWhole(GANTT, { frame: EMBED, expected: BUTTONS_WITH_SUBTASKS });
}

/** In a low window, Obsidian's status bar lies over the end of the embed until the note is scrolled. */
async function scrollNoteToEmbed(): Promise<void> {
  const fits = await browser.execute((embedSelector) => {
    const embed = document.querySelector(embedSelector)!;
    embed.scrollIntoView({ block: "center", behavior: "instant" });
    const { top, bottom } = embed.getBoundingClientRect();
    return top >= 0 && bottom <= window.innerHeight;
  }, EMBED);
  if (!fits) throw new Error("the window is too low to show the whole embedded Gantt");
}

export const readChartHeight = (): Promise<number> => chart.readChartHeight(GANTT);

/** A chart that ignores its max height is not the low chart that a spec asked for. */
export async function confirmChartKeepsTo({ maxHeight }: { maxHeight: number }): Promise<void> {
  expect(await readChartHeight()).toBeLessThanOrEqual(maxHeight);
}

export async function readLastTaskInView(): Promise<string> {
  const rows = (await elements.readElements(TASK_ROW, { frame: EMBED })).filter(({ showsWhole }) => showsWhole);
  return rows.at(-1)?.name ?? "none";
}

/** Scrolls the tasks and nothing around them, as far as they go. */
export async function scrollTasksToEnd({ lastTask }: { lastTask: string }): Promise<void> {
  await browser.execute((tasks) => {
    const list = document.querySelector(tasks)!;
    list.scrollTop = list.scrollHeight;
  }, TASKS);
  let drawn: string[] = [];
  await waitUntilOrExplain(
    async () => {
      drawn = (await elements.readElements(TASK_ROW, { frame: EMBED })).map(({ name }) => name);
      return drawn.at(-1) === lastTask;
    },
    () => `the tasks should end with ${lastTask}, but those drawn are ${drawn.join(", ") || "none"}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}
