import { browser } from "@wdio/globals";

/* global Element */

/** Obsidian lays the page out in fractions of a pixel. */
const ROUNDING_PX = 1;
/** A button's corners are round, so what lies right in a corner is not the button. */
const CORNER_PX = 2;

export interface ElementInFrame {
  name: string;
  /** Whether it is visible, and neither the frame nor a box inside the frame cuts off a side of it. */
  showsWhole: boolean;
  /** Whether something else lies over a part of it, or a part of it lies outside the window. */
  isCovered: boolean;
}

/** The wanted elements in the frame, in the order of the page. */
export const readElements = (wanted: string, { frame }: { frame: string }): Promise<ElementInFrame[]> =>
  browser.execute(
    (wantedSelector, frameSelector, rounding, corner) => {
      const frameElement = document.querySelector(frameSelector);
      if (!frameElement) throw new Error(`the page has no ${frameSelector}`);
      const cutsOff = (box: Element, element: Element) => {
        const { overflowX, overflowY } = window.getComputedStyle(box);
        const inner = element.getBoundingClientRect();
        const border = box.getBoundingClientRect();
        const left = border.left + box.clientLeft;
        const top = border.top + box.clientTop;
        // A box shows nothing under its own scroll bars, and these lie outside its client area.
        const outer = { left, top, right: left + box.clientWidth, bottom: top + box.clientHeight };
        const cutsSides = box === frameElement || overflowX !== "visible";
        const cutsEnds = box === frameElement || overflowY !== "visible";
        return (
          (cutsSides && (inner.left < outer.left - rounding || inner.right > outer.right + rounding)) ||
          (cutsEnds && (inner.top < outer.top - rounding || inner.bottom > outer.bottom + rounding))
        );
      };
      const isCovered = (element: Element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        const across = [left + corner, (left + right) / 2, right - corner];
        const down = [top + corner, (top + bottom) / 2, bottom - corner];
        return across.some((x) => down.some((y) => !element.contains(document.elementFromPoint(x, y))));
      };
      return Array.from(frameElement.querySelectorAll<HTMLElement>(wantedSelector)).map((element) => {
        let showsWhole = element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
        for (let box = element.parentElement; box && frameElement.contains(box); box = box.parentElement) {
          if (cutsOff(box, element)) showsWhole = false;
        }
        return { name: element.ariaLabel ?? element.innerText.trim(), showsWhole, isCovered: isCovered(element) };
      });
    },
    wanted,
    frame,
    ROUNDING_PX,
    CORNER_PX,
  );

/**
 * The names of the Gantt's buttons that do not show whole in the frame, because something cuts them off or covers
 * them, with those of the expected ones that are missing.
 */
export async function readButtonsNotWhole(
  gantt: string,
  { frame, expected }: { frame: string; expected: readonly string[] },
): Promise<string[]> {
  const buttons = await readElements(`${gantt} button`, { frame });
  const missing = expected.filter((wanted) => !buttons.some(({ name }) => name === wanted));
  const notWhole = buttons.filter(({ showsWhole, isCovered }) => !showsWhole || isCovered).map(({ name }) => name);
  return [...missing, ...notWhole];
}
