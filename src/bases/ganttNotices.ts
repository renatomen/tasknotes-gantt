/**
 * The notices above the chart: what there is to tell the user about this Gantt.
 *
 * @module bases/ganttNotices
 */

export interface GanttNotice {
  id: 'read-only';
  /** Its Lucide icon. */
  icon: string;
  text: string;
}

export interface GanttNoticeFacts {
  readOnly: boolean;
  taskNotesPresent: boolean | undefined;
}

/** The notices to show, from top to bottom. */
export function listGanttNotices({ readOnly, taskNotesPresent }: GanttNoticeFacts): GanttNotice[] {
  const notices: GanttNotice[] = [];
  if (readOnly) {
    notices.push({
      id: 'read-only',
      icon: 'lock',
      text: taskNotesPresent
        ? 'Read-only — TaskNotes write access unavailable'
        : 'Read-only — install TaskNotes to edit',
    });
  }
  return notices;
}
