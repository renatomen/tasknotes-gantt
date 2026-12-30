import { describe, expect, test } from 'vitest';
import { LOWEST_CHART, openGantt, openGanttInFullScreen } from './chartButtonsDsl';

describe('The buttons on the chart', () => {
  test.for([
    ['subtasks and a sort of its own', { subtasks: true, sorted: true }],
    ['subtasks', { subtasks: true, sorted: false }],
    ['neither subtasks nor a sort of its own', { subtasks: false, sorted: false }],
  ] as const)('should all be within reach at any height of a Gantt that has %s', async ([, contents]) => {
    const gantt = await openGantt(contents);

    expect(await gantt.buttonsOutOfReach({ from: LOWEST_CHART, to: 400 })).toEqual([]);
  });

  test('should all be within reach at any height of a Gantt in a narrow pane', async () => {
    const gantt = await openGantt({ width: 200 });

    expect(await gantt.buttonsOutOfReach({ from: LOWEST_CHART, to: 400 })).toEqual([]);
  });

  test('should all be within reach in full screen in a small window with notices', async () => {
    const gantt = await openGanttInFullScreen({ notices: 'several' });

    expect(await gantt.buttonsOutOfReach({ from: 160, to: 330 })).toEqual([]);
  });

  test('should stand in one column on a chart that has room for it', async () => {
    const gantt = await openGantt({ height: 400 });

    expect(gantt.columnsFromTheRight()).toEqual([
      ['Full screen', 'Legend', 'Focus on task', 'Reset to Base sort', 'Collapse all', 'Zoom in', 'Zoom out'],
    ]);
  });

  test('should go on in a second column on a chart that is too short for one', async () => {
    const gantt = await openGantt({ height: 250 });

    expect(gantt.columnsFromTheRight()).toEqual([
      ['Full screen', 'Legend', 'Focus on task', 'Reset to Base sort'],
      ['Collapse all', 'Zoom in', 'Zoom out'],
    ]);
  });

  test.for([
    ['has room for one column', 400, { top: ['Full screen'], bottom: ['Zoom out'] }],
    ['is too short for one', 250, { top: ['Full screen'], bottom: ['Reset to Base sort', 'Zoom out'] }],
  ] as const)('should reach from the top to the bottom of a chart that %s', async ([, height, edges]) => {
    const gantt = await openGantt({ height });

    expect(gantt.buttonsAtTheEdges()).toEqual(edges);
  });

  test.for(['Full screen', 'Legend', 'Focus on task', 'Reset to Base sort', 'Collapse all'])(
    'should leave the space below "%s" to the chart',
    async (button) => {
      const gantt = await openGantt({ height: 400 });

      expect(gantt.reachedBelow(button)).toBe('the chart');
    },
  );
});
