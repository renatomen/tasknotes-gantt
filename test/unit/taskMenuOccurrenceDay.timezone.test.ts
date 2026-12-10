/* global MouseEvent */
import { describe, expect, it, jest } from '@jest/globals';
import type { App } from 'obsidian';
import { TaskNotesInteractions } from '../../src/bases/taskNotesInteractions';

/**
 * Runs under every device time zone of `npm run test:timezones`. TaskNotes
 * reads a menu's day through the date's UTC fields, so the day it acts on must
 * not depend on the device's zone.
 */

function taskNotesMenuDays(): { app: App; daysAskedFor: () => Array<string | undefined> } {
  const show = jest.fn();
  const plugin = { api: { ui: { taskMenu: { show } } } };
  const app = { plugins: { getPlugin: (id: string) => (id === 'tasknotes' ? plugin : null) } } as unknown as App;
  return {
    app,
    daysAskedFor: () =>
      show.mock.calls.map(([arg]) => (arg as { targetDate?: Date }).targetDate?.toISOString().slice(0, 10)),
  };
}

describe("TaskNotes' task menu opened from the Gantt acts on the clicked occurrence", () => {
  it("should ask TaskNotes for the occurrence's day whatever the device's time zone", () => {
    const taskNotes = taskNotesMenuDays();

    new TaskNotesInteractions(taskNotes.app).showContextMenu('tasks/standup.md', {} as MouseEvent, '2026-03-11');

    expect(taskNotes.daysAskedFor()).toEqual(['2026-03-11']);
  });
});
