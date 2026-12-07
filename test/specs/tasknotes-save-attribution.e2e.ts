import { expect } from "@wdio/globals";
import { taskNotesSaves } from "./helpers/taskNotesSavesDsl";

/**
 * The Gantt tells its own saves' change events apart from everyone else's by
 * the save each event is credited to, so this pins that crediting on the
 * TaskNotes release the suite runs. A dependent update credited to another
 * save can be taken for the Gantt's own echo of that save and dropped, leaving
 * the timeline stale; one credited to no save is an outside edit, which the
 * Gantt shows.
 */
const OTHER_TASKS = ["Other one", "Other two", "Other three"];

describe("TaskNotes never credits a change to an overlapping save that did not cause it", () => {
  before(() => {
    taskNotesSaves.newVault();
  });

  after(async () => {
    await taskNotesSaves.stopWatchingSaves();
  });

  it("should not credit a completed blocker's dependent to another save that overlaps it", async () => {
    taskNotesSaves.givenTaskBlocking({ blocker: "Blocker", dependent: "Dependent" });
    taskNotesSaves.givenTasks(OTHER_TASKS);
    await taskNotesSaves.startTaskNotes();

    await taskNotesSaves.completeDuringOtherSaves({ task: "Blocker", otherSaves: OTHER_TASKS });

    expect(await taskNotesSaves.otherSavesCreditedWithChangeTo({ task: "Dependent", causedBy: "Blocker" })).toEqual([]);
  });
});
