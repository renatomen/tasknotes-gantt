import * as driver from "./fullScreenDriver";

/** What the Gantt offers to do about full screen. */
export type Offer = "enter full screen" | "leave full screen";

/** DSL for specs about a Gantt in real Obsidian that can fill the whole window. */
export interface GanttWithFullScreen {
  /** Takes the offer, so that the Gantt fills the window. */
  enterFullScreen(): Promise<void>;
  /** Takes the offer, so that the Gantt is back in its tab. */
  leaveFullScreen(): Promise<void>;
  offered(): Promise<Offer>;
  /** The names of the buttons that the window does not show whole. */
  buttonsNotWhole(): Promise<string[]>;
}

export async function openGantt(): Promise<GanttWithFullScreen> {
  await driver.openGantt();
  return {
    enterFullScreen: () => driver.takeOffer("enter full screen", { placeAfter: "full screen" }),
    leaveFullScreen: () => driver.takeOffer("leave full screen", { placeAfter: "its tab" }),
    offered: driver.readOffer,
    buttonsNotWhole: driver.readButtonsNotWhole,
  };
}
