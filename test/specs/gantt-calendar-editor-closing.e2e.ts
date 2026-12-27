import { expect } from "@wdio/globals";
import { openCalendarInItsEditor } from "./helpers/calendarNoteDsl";

describe("Closing the calendar editor", () => {
  it("should save the user's change when they choose to save it", async () => {
    const calendar = await openCalendarInItsEditor({ description: "Before the change" });

    await calendar.describeAs("After the change");
    await calendar.saveOnClosing();

    expect(await calendar.savedDescription()).toBe("After the change");
  });
});
