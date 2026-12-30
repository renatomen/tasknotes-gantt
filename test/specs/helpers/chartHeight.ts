import { $ } from "@wdio/globals";
import { waitUntilOrExplain } from "./waitReady";

const SETTLE_TIMEOUT_MS = 10000;

/** The height in pixels at which the chart comes to rest, without what stands above it in the Gantt. */
export async function readChartHeight(gantt: string): Promise<number> {
  let earlier = 0;
  let height = 0;
  await waitUntilOrExplain(
    async () => {
      earlier = height;
      height = Math.round(await $(`${gantt} .gtcell`).getSize("height"));
      return height > 0 && height === earlier;
    },
    () => `the chart should come to rest, but its height went from ${earlier} to ${height}`,
    { timeout: SETTLE_TIMEOUT_MS },
  );
  return height;
}
