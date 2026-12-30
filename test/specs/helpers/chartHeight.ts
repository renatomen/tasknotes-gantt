import { browser } from "@wdio/globals";
import { waitUntilOrExplain } from "./waitReady";

const SETTLE_TIMEOUT_MS = 10000;
/** Obsidian lays the page out in fractions of a pixel. */
const ROUNDING_PX = 1;

/**
 * The height in pixels at which the chart comes to rest, without what stands above it in the Gantt.
 * The chart has to reach the lower edge of the Gantt, with no empty space below it.
 */
export async function readChartHeight(gantt: string): Promise<number> {
  let earlier = 0;
  let height = 0;
  let spaceBelow = 0;
  await waitUntilOrExplain(
    async () => {
      earlier = height;
      ({ height, spaceBelow } = await measureChart(gantt));
      return height > 0 && height === earlier && Math.abs(spaceBelow) <= ROUNDING_PX;
    },
    () =>
      `the chart should come to rest at the lower edge of the Gantt, but its height went from ${earlier} to ${height} ` +
      `and the space below it is ${spaceBelow}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
  return height;
}

const measureChart = (gantt: string): Promise<{ height: number; spaceBelow: number }> =>
  browser.execute((selector) => {
    const ganttElement = document.querySelector(selector);
    const chart = ganttElement?.querySelector(".gtcell")?.getBoundingClientRect();
    if (!ganttElement || !chart) return { height: 0, spaceBelow: 0 };
    const spaceBelow = Math.round(ganttElement.getBoundingClientRect().bottom - chart.bottom);
    return { height: Math.round(chart.height), spaceBelow };
  }, gantt);
