import { expect } from "@wdio/globals";
import { openGantt } from "./helpers/fullScreenDsl";

describe("Showing the Gantt in full screen", () => {
  it("should offer full screen while the Gantt is in its tab", async () => {
    const gantt = await openGantt();

    expect(await gantt.offered()).toBe("enter full screen");
  });

  it("should offer to leave full screen once the Gantt is in it", async () => {
    const gantt = await openGantt();

    await gantt.enterFullScreen();

    expect(await gantt.offered()).toBe("leave full screen");
  });

  it("should show all its buttons whole in full screen", async () => {
    const gantt = await openGantt();

    await gantt.enterFullScreen();

    expect(await gantt.buttonsNotWhole()).toEqual([]);
  });

  it("should offer full screen again once the Gantt is back in its tab", async () => {
    const gantt = await openGantt();
    await gantt.enterFullScreen();

    await gantt.leaveFullScreen();

    expect(await gantt.offered()).toBe("enter full screen");
  });
});
