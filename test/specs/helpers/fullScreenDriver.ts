import { browser, $ } from "@wdio/globals";
import type { Offer } from "./fullScreenDsl";
import * as elements from "./elementsInFrame";
import * as taskTree from "./taskTreeDriver";
import { waitUntilOrExplain } from "./waitReady";

/** Protocol driver for a Gantt that can fill the whole window of real Obsidian. */

/** Where the Gantt is. In full screen it fills the window of Obsidian. */
export type Place = "full screen" | "its tab";

const WINDOW = ":root";
const GANTT = ".og-bases-gantt";
/** Without TaskNotes the Gantt says that it is read-only. A notice once pushed the buttons off the window. */
const NOTICE = `${GANTT} .og-readonly-banner`;
const FULL_SCREEN_BUTTON = `${GANTT} .og-fullscreen-toggle`;
const BUTTONS_IN_FULL_SCREEN = ["Focus on task", "Zoom in", "Zoom out", "Exit full screen", "Legend"];
const SETTLE_TIMEOUT_MS = 10000;
/** The window's size is a whole number of pixels; at a fractional zoom the size of the Gantt is not. */
const ROUNDING_PX = 2;
/** With fewer rows the Gantt is so short that its floating buttons cover each other. */
const TASKS = ["Build", "Test", "Review", "Release", "Handover"].map((name) => ({ name }));

/** The button says what it does in its name, its tooltip, its pressed state and its icon. */
const SIGNS: Record<string, Offer> = {
  "Full screen | Full screen | false | lucide-maximize": "enter full screen",
  "Exit full screen | Exit full screen | true | lucide-minimize": "leave full screen",
};

export async function openGantt(): Promise<void> {
  await taskTree.launchVaultWithTasks(TASKS);
  await taskTree.openGantt({ expected: TASKS });
  await $(NOTICE).waitForDisplayed({ timeout: SETTLE_TIMEOUT_MS, timeoutMsg: "the Gantt shows no notice" });
  await waitForPlace("its tab");
}

/** Presses the button if it offers what is wanted, and waits until the Gantt is where that puts it. */
export async function takeOffer(wanted: Offer, { placeAfter }: { placeAfter: Place }): Promise<void> {
  const offer = await readOffer();
  if (offer !== wanted) throw new Error(`the Gantt does not offer to ${wanted}; its offer: ${offer}`);
  await $(FULL_SCREEN_BUTTON).click();
  await waitForPlace(placeAfter);
}

export async function readOffer(): Promise<Offer> {
  const button = $(FULL_SCREEN_BUTTON);
  if (!(await button.isDisplayed())) throw new Error("the Gantt shows no full-screen button");
  if (!(await button.isEnabled())) throw new Error("the full-screen button is there but cannot be used");
  const drawing = button.$("svg");
  if (!(await drawing.isDisplayed())) throw new Error("the full-screen button shows no icon");
  const icon = /lucide-[\w-]+/.exec((await drawing.getAttribute("class")) ?? "")?.[0];
  const signs = [
    await button.getAttribute("aria-label"),
    await button.getAttribute("title"),
    await button.getAttribute("aria-pressed"),
    icon,
  ].join(" | ");
  const offer = SIGNS[signs];
  if (!offer) throw new Error(`the button's name, tooltip, pressed state and icon make no offer together: ${signs}`);
  return offer;
}

export const readButtonsCutOff = (): Promise<string[]> =>
  elements.readButtonsCutOff(GANTT, { frame: WINDOW, expected: BUTTONS_IN_FULL_SCREEN });

async function waitForPlace(expected: Place): Promise<void> {
  let place = "";
  await waitUntilOrExplain(
    async () => {
      place = await readPlace();
      return place === expected;
    },
    () => `the Gantt should be in ${expected}, but it is ${place === "nowhere" ? place : `in ${place}`}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

const readPlace = (): Promise<string> =>
  browser.execute((selector, rounding) => {
    const gantt = document.querySelector<HTMLElement>(selector);
    if (!gantt) return "nowhere";
    const { left, top, right, bottom } = gantt.getBoundingClientRect();
    const fillsWindow =
      left <= rounding &&
      top <= rounding &&
      right >= window.innerWidth - rounding &&
      bottom >= window.innerHeight - rounding;
    if (fillsWindow) return "full screen";
    return gantt.closest(".workspace-leaf") ? "its tab" : "the page, but outside its tab";
  }, GANTT, ROUNDING_PX);
