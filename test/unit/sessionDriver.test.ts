import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  DRIVER_NEXT_VALUES,
  STOP_EXIT_CODES,
  assignedWorkHandoff,
  childEnvironment,
  claudeArguments,
  descendantsOf,
  iterationComplete,
  iterationPaths,
  argumentLine,
  parseDriverArguments,
  readIterationHandoff,
  remoteReading,
  runNameFromWork,
  sessionName,
  sessionPrompt,
  stopDecision,
  survivingProcesses,
} from '../../scripts/session-driver.mjs';

/**
 * The driver runs visible interactive sessions one after another and decides,
 * from what it observed of each, whether to start the next. Everything that
 * decides is a pure function exercised here; the shell around it only launches,
 * polls and kills, and is proven by a smoke run.
 */
const ROOT = resolve('.');
const ITERATION_START = 1_000_000;
const LIMITS = { maxIterations: 8, noProgressWindow: 3 };
const MAIN_A = 'a'.repeat(40);
const MAIN_B = 'b'.repeat(40);
const MAIN_C = 'c'.repeat(40);

jest.setTimeout(30_000);

function handoffText(fields: Record<string, string>): string {
  const lines = Object.entries(fields).map(([key, value]) => `${key}: ${value}`);
  return ['---', ...lines, '---', '', '# Hand-over', '', 'What happened.'].join('\n');
}

const VALID_ROUTE = 'canonical ce-work the hand-over names a plan unit';
const VALID_FIELDS = { schema: 'ce-handoff/v1', driver_next: 'continue', compound: 'skipped no new learning', route: VALID_ROUTE };

function writtenAfterStart(fields: Record<string, string>) {
  return readIterationHandoff({ text: handoffText(fields), mtimeMs: ITERATION_START + 1 }, ITERATION_START);
}

function observed(overrides: Record<string, unknown> = {}) {
  return {
    timedOut: false,
    sessionExited: false,
    remoteMain: MAIN_B,
    remoteHistory: [MAIN_A, MAIN_B],
    handoff: writtenAfterStart(VALID_FIELDS),
    iteration: 1,
    ...overrides,
  };
}

describe('stopDecision', () => {
  it('stops with done when the handoff says done', () => {
    const handoff = writtenAfterStart({ ...VALID_FIELDS, driver_next: 'done' });

    expect(stopDecision(observed({ handoff }), LIMITS)).toBe('done');
  });

  it('stops with needs-maintainer when the handoff asks for the maintainer', () => {
    const handoff = writtenAfterStart({ ...VALID_FIELDS, driver_next: 'needs-maintainer' });

    expect(stopDecision(observed({ handoff }), LIMITS)).toBe('needs-maintainer');
  });

  it('continues on a continue handoff under the cap, with the remote main moved', () => {
    expect(stopDecision(observed(), LIMITS)).toBe('continue');
  });

  it.each([['absent'], [''], ['maybe']])('calls a driver_next of %p invalid-handoff, not no-new-handoff', (value) => {
    const fields: Record<string, string> = { schema: 'ce-handoff/v1', compound: 'skipped nothing learned', route: VALID_ROUTE };
    if (value !== 'absent') fields.driver_next = value;

    expect(stopDecision(observed({ handoff: writtenAfterStart(fields) }), LIMITS)).toBe('invalid-handoff');
  });

  it.each([['absent'], [''], ['maybe something'], ['ran'], ['skipped']])(
    'calls a compound field of %p invalid-handoff, since the judgment is mandatory',
    (value) => {
      const fields: Record<string, string> = { schema: 'ce-handoff/v1', driver_next: 'continue', route: VALID_ROUTE };
      if (value !== 'absent') fields.compound = value;

      expect(stopDecision(observed({ handoff: writtenAfterStart(fields) }), LIMITS)).toBe('invalid-handoff');
    },
  );

  it.each([['absent'], [''], ['maybe ce-work why'], ['canonical'], ['canonical ce-work'], ['adapted ce-debug'], ['plain'], ['canonical + the task is small'], ['adapted ce-debug+ no repro'], ['canonical +atdd-build why']])(
    'calls a route of %p invalid-handoff, since which skill the session entered through, and why, is mandatory',
    (value) => {
      const fields: Record<string, string> = { schema: 'ce-handoff/v1', driver_next: 'continue', compound: 'skipped nothing learned' };
      if (value !== 'absent') fields.route = value;

      expect(stopDecision(observed({ handoff: writtenAfterStart(fields) }), LIMITS)).toBe('invalid-handoff');
    },
  );

  it.each([
    ['canonical ce-work the hand-over names a plan unit'],
    ['adapted ce-debug+atdd-build no browser repro, the failure is in a script'],
    ['plain a one-word typo, where the workflow would cost more than the change'],
  ])('accepts the route %p', (value) => {
    const handoff = writtenAfterStart({ ...VALID_FIELDS, route: value });

    expect(stopDecision(observed({ handoff }), LIMITS)).toBe('continue');
  });

  it.each([['ran docs/solutions/tooling-decisions/x.md'], ['skipped routine fix'], ['deferred the stop-hook ordering lesson']])(
    'accepts the compound judgment %p',
    (value) => {
      const handoff = writtenAfterStart({ ...VALID_FIELDS, compound: value });

      expect(stopDecision(observed({ handoff }), LIMITS)).toBe('continue');
    },
  );

  it('calls a session whose process ended before it completed session-failed, even with a continue handoff', () => {
    expect(stopDecision(observed({ sessionExited: true }), LIMITS)).toBe('session-failed');
  });

  it('calls a session that never completed within the limit iteration-timeout, before anything it wrote', () => {
    expect(stopDecision(observed({ timedOut: true, sessionExited: true }), LIMITS)).toBe('iteration-timeout');
  });

  it('stops with no-new-handoff when the session wrote a file at the named path without the ce-handoff/v1 schema', () => {
    const { schema: _schema, ...withoutSchema } = VALID_FIELDS;
    const notHandoff = readIterationHandoff({ text: handoffText(withoutSchema), mtimeMs: ITERATION_START + 1 }, ITERATION_START);

    expect(stopDecision(observed({ handoff: notHandoff }), LIMITS)).toBe('no-new-handoff');
  });

  it('stops with iteration-cap when the eighth iteration says continue under the default cap', () => {
    expect(stopDecision(observed({ iteration: 8, remoteHistory: [MAIN_A, MAIN_B, MAIN_C] }), LIMITS)).toBe('iteration-cap');
    expect(stopDecision(observed({ iteration: 7 }), LIMITS)).toBe('continue');
  });

  it('honours a session that ends the run on the iteration the cap or the no-progress window would stop', () => {
    const done = writtenAfterStart({ ...VALID_FIELDS, driver_next: 'done' });
    const needsMaintainer = writtenAfterStart({ ...VALID_FIELDS, driver_next: 'needs-maintainer' });

    expect(stopDecision(observed({ iteration: 8, handoff: done }), LIMITS)).toBe('done');
    expect(stopDecision(observed({ iteration: 3, remoteMain: MAIN_A, remoteHistory: [MAIN_A, MAIN_A, MAIN_A, MAIN_A], handoff: needsMaintainer }), LIMITS)).toBe('needs-maintainer');
  });

  it('stops with no-progress when the remote main is unchanged across three iterations, not two', () => {
    const threeUnchanged = observed({ iteration: 3, remoteMain: MAIN_A, remoteHistory: [MAIN_A, MAIN_A, MAIN_A, MAIN_A] });
    const twoUnchanged = observed({ iteration: 3, remoteMain: MAIN_A, remoteHistory: [MAIN_B, MAIN_A, MAIN_A, MAIN_A] });

    expect(stopDecision(threeUnchanged, LIMITS)).toBe('no-progress');
    expect(stopDecision(twoUnchanged, LIMITS)).toBe('continue');
  });

  it('never calls no-progress before the window has filled, however early the remote stood still', () => {
    expect(stopDecision(observed({ iteration: 1, remoteMain: MAIN_A, remoteHistory: [MAIN_A, MAIN_A] }), LIMITS)).toBe('continue');
  });

  it('stops with remote-unreadable before reading the handoff when the remote read failed', () => {
    const handoff = writtenAfterStart({ ...VALID_FIELDS, driver_next: 'done' });

    expect(stopDecision(observed({ remoteMain: null, handoff }), LIMITS)).toBe('remote-unreadable');
  });
});

describe('remoteReading', () => {
  it('reads the commit the remote main points at', () => {
    expect(remoteReading({ status: 0, stdout: `${MAIN_A}\trefs/heads/main\n` })).toBe(MAIN_A);
  });

  it('treats an empty answer as unreadable, which is what ls-remote prints for a missing ref', () => {
    expect(remoteReading({ status: 0, stdout: '' })).toBeNull();
  });

  it('treats a failed or timed-out read as unreadable', () => {
    expect(remoteReading({ status: 128, stdout: '' })).toBeNull();
    expect(remoteReading({ status: null, stdout: `${MAIN_A}\trefs/heads/main\n`, timedOut: true })).toBeNull();
  });
});

describe('readIterationHandoff', () => {
  it('parses driver_next, the compound judgment and the route from the hand-over it is handed', () => {
    const named = writtenAfterStart({ ...VALID_FIELDS, route: 'adapted ce-debug+atdd-build no browser repro, the failure is in a script' });

    expect(named).toEqual({
      status: 'handoff',
      driverNext: 'continue',
      compound: { kind: 'skipped', detail: 'no new learning' },
      route: { kind: 'adapted', skill: 'ce-debug+atdd-build', detail: 'no browser repro, the failure is in a script' },
    });
  });

  it('reads a plain route as the reason alone, with no skill', () => {
    const named = writtenAfterStart({ ...VALID_FIELDS, route: 'plain the workflow would cost more than the change' });

    expect(named).toMatchObject({ route: { kind: 'plain', skill: null, detail: 'the workflow would cost more than the change' } });
  });

  it('is not a handoff without the ce-handoff/v1 schema', () => {
    expect(writtenAfterStart({ driver_next: 'done', compound: 'skipped x' }).status).toBe('not-handoff');
  });

  it('is not a handoff when the frontmatter never closes, or there is no frontmatter at all', () => {
    const unclosed = '---\nschema: ce-handoff/v1\ndriver_next: done\n\nbody';

    expect(readIterationHandoff({ text: unclosed, mtimeMs: ITERATION_START + 1 }, ITERATION_START).status).toBe('not-handoff');
    expect(readIterationHandoff({ text: '# just notes', mtimeMs: ITERATION_START + 1 }, ITERATION_START).status).toBe('not-handoff');
  });

  it('reads quoted frontmatter values and CRLF line endings', () => {
    const text = '---\r\nschema: "ce-handoff/v1"\r\ndriver_next: \'done\'\r\ncompound: skipped docs only\r\n---\r\nbody';

    expect(readIterationHandoff({ text, mtimeMs: ITERATION_START + 1 }, ITERATION_START)).toMatchObject({ status: 'handoff', driverNext: 'done' });
  });
});

describe('iterationComplete', () => {
  it('waits while the session has not ended a turn since it wrote the handoff', () => {
    // Measured in the spike: a session wrote its handoff before its last action.
    expect(iterationComplete({ iterationStartMs: 10, handoffMtimeMs: 50, turnEndedMtimeMs: 40 })).toBe(false);
  });

  it('completes once a turn ended after the handoff was written', () => {
    expect(iterationComplete({ iterationStartMs: 10, handoffMtimeMs: 50, turnEndedMtimeMs: 60 })).toBe(true);
  });

  it('never completes on the handoff alone, or on a turn end alone', () => {
    expect(iterationComplete({ iterationStartMs: 10, handoffMtimeMs: 50, turnEndedMtimeMs: null })).toBe(false);
    expect(iterationComplete({ iterationStartMs: 10, handoffMtimeMs: null, turnEndedMtimeMs: 60 })).toBe(false);
  });

  it('ignores a handoff left at the path from before the iteration started', () => {
    expect(iterationComplete({ iterationStartMs: 10, handoffMtimeMs: 5, turnEndedMtimeMs: 60 })).toBe(false);
  });
});

describe('session naming and paths', () => {
  it('names an iteration with the run name and a two-digit iteration number', () => {
    expect(sessionName('driver-spike-repo', 3)).toBe('driver-spike-repo-03');
    expect(sessionName('r15-backlog', 12)).toBe('r15-backlog-12');
  });

  it('derives a run name from assigned work as a short lowercase slug', () => {
    expect(runNameFromWork('Write the r15 backlog entry (see the 5.1.1 handover)!')).toBe('write-the-r15-backlog-entry-see');
    expect(runNameFromWork('docs/plans/2026-12-04-1316-feat-session-driver-loop-plan.md')).toBe('2026-12-04-1316-feat-session');
  });

  it('gives each iteration and each run its own handoff, marker and log paths', () => {
    const first = iterationPaths({ runStamp: '2026-12-04-180501', runName: 'r15', iteration: 1, markerDir: '/tmp/m' });
    const second = iterationPaths({ runStamp: '2026-12-04-180501', runName: 'r15', iteration: 2, markerDir: '/tmp/m' });
    const otherRun = iterationPaths({ runStamp: '2026-12-04-180502', runName: 'r15', iteration: 1, markerDir: '/tmp/m' });

    expect(first.handoff).toBe('docs/handoffs/2026-12-04-180501-r15-01.md');
    expect(new Set([first.handoff, second.handoff, otherRun.handoff]).size).toBe(3);
    expect(new Set([first.turnMarker, second.turnMarker, otherRun.turnMarker]).size).toBe(3);
    expect(first.runLog).toBe(second.runLog);
    expect(first.runLog).not.toBe(otherRun.runLog);
  });
});

describe('the child session launch', () => {
  const env = childEnvironment(
    {
      PATH: 'C:/bin',
      CLAUDECODE: '1',
      CLAUDE_CODE_ENTRYPOINT: 'claude-vscode',
      CLAUDE_CODE_SESSION_ID: 'parent',
      CLAUDE_CODE_CHILD_SESSION: '1',
      CLAUDE_AGENT_SDK_VERSION: '1.0',
      CLAUDE_PID: '42',
      CLAUDE_EFFORT: 'high',
      CLAUDE_PROJECT_DIR_HINT: 'kept',
      CLAUDE_PIDS: 'kept',
    },
    { handoffPath: 'docs/handoffs/x-01.md', turnMarkerPath: '/tmp/m/x-01.turn-ended' },
  );

  it('strips every variable that would make the child a sub-session of the launching one', () => {
    for (const inherited of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_CHILD_SESSION', 'CLAUDE_AGENT_SDK_VERSION', 'CLAUDE_PID', 'CLAUDE_EFFORT']) {
      expect(env).not.toHaveProperty(inherited);
    }
    expect(env).toMatchObject({ PATH: 'C:/bin', CLAUDE_PROJECT_DIR_HINT: 'kept', CLAUDE_PIDS: 'kept' });
  });

  it('marks the child unattended and names its handoff and turn-ended marker', () => {
    expect(env).toMatchObject({
      TNG_UNATTENDED: '1',
      TNG_HANDOFF_PATH: 'docs/handoffs/x-01.md',
      TNG_TURN_MARKER: '/tmp/m/x-01.turn-ended',
    });
  });

  const launch = () => claudeArguments({ sessionName: 'r15-02', prompt: 'go', settingsPath: '.claude/session-driver.settings.json' });
  const valueOf = (args: string[], flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);

  it('pins one name on both the session and its Remote Control entry', () => {
    const args = launch();

    expect([valueOf(args, '--name'), valueOf(args, '--remote-control')]).toEqual(['r15-02', 'r15-02']);
  });

  it('runs the session in auto mode, as the maintainer runs every session, never bypassing permissions or going headless', () => {
    const args = launch();

    expect(valueOf(args, '--permission-mode')).toBe('auto');
    expect(args.join(' ')).not.toMatch(/bypassPermissions|dangerously-skip-permissions|(^| )-p( |$)|--print/);
  });

  it('hands the session the driver settings', () => {
    const args = launch();

    expect(valueOf(args, '--settings')).toBe('.claude/session-driver.settings.json');
  });

  it('starts the session with exactly its name, mode, settings and prompt, and no other option', () => {
    const args = launch();

    expect(args).toEqual([
      '--name', 'r15-02',
      '--remote-control', 'r15-02',
      '--permission-mode', 'auto',
      '--settings', '.claude/session-driver.settings.json',
      'go',
    ]);
  });

  it('quotes the arguments that carry spaces into one argument line', () => {
    expect(argumentLine(['--name', 'r15-02', 'read the file'])).toBe('--name r15-02 "read the file"');
  });

  it.each([['"'], ['%'], ['&'], ['|'], ['<'], ['>'], ['^'], ['\n']])('refuses an argument carrying the line-breaking character %p', (character) => {
    expect(() => argumentLine([`a${character}b`])).toThrow(/cannot pass/);
  });

  it('builds a prompt that passes onto the argument line unchanged', () => {
    const prompt = sessionPrompt({ sessionName: 'r15-02', inputHandoffPath: 'docs/handoffs/in.md', outputHandoffPath: 'docs/handoffs/out.md' });

    expect(() => argumentLine([prompt])).not.toThrow();
  });

  it('tells the session where its work comes from and where its handover goes, without loading the handoff skill', () => {
    const prompt = sessionPrompt({ sessionName: 'r15-02', inputHandoffPath: 'docs/handoffs/in.md', outputHandoffPath: 'docs/handoffs/out.md' });

    expect(prompt).toContain('docs/handoffs/in.md');
    expect(prompt).toContain('docs/handoffs/out.md');
    expect(prompt).toContain('Do not load the ce-handoff skill');
    for (const field of ['schema: ce-handoff/v1', 'driver_next', 'compound']) expect(prompt).toContain(field);
  });

  it('tells the session to enter its work through the fitting skill first, and to record which and why', () => {
    const prompt = sessionPrompt({ sessionName: 'r15-02', inputHandoffPath: 'docs/handoffs/in.md', outputHandoffPath: 'docs/handoffs/out.md' });

    expect(prompt).toContain('pick the compound-engineering skill that fits it');
    expect(prompt).toContain('plus the ATDD skills where tests are involved');
    expect(prompt).toContain('invoke it through the Skill tool as the first action of the task, after the heartbeat setup');
    expect(prompt).toContain('only when it would harm the task');
    expect(prompt).toContain('join several skills with +');
    for (const form of ['route: canonical SKILL REASON', 'adapted SKILL ADAPTATION-AND-REASON', 'plain REASON']) expect(prompt).toContain(form);
  });
});

describe('assignedWorkHandoff', () => {
  it('writes assigned work into a first handoff the driver itself can start from', () => {
    const text = assignedWorkHandoff({ work: 'Write the r15 backlog entry', created: '2026-12-04T18:00:00.000Z' });

    expect(text).toContain('Write the r15 backlog entry');
    expect(readIterationHandoff({ text, mtimeMs: 2 }, 1).status).not.toBe('not-handoff');
  });
});

describe('parseDriverArguments', () => {
  it('takes either a handoff or assigned work, never both or neither', () => {
    expect(() => parseDriverArguments([])).toThrow(/--handoff or --assign/);
    expect(() => parseDriverArguments(['--handoff', 'a.md', '--assign', 'work'])).toThrow(/--handoff or --assign/);
  });

  it('accepts a handoff a session outside any driver wrote, which carries no driver_next', () => {
    expect(parseDriverArguments(['--handoff', 'docs/handoffs/chat.md'])).toMatchObject({ handoff: 'docs/handoffs/chat.md', assign: null });
  });

  it('defaults to a cap of 8, a no-progress window of 3 and a four-hour iteration limit', () => {
    expect(parseDriverArguments(['--assign', 'Do the work'])).toMatchObject({
      assign: 'Do the work',
      runName: 'do-the-work',
      maxIterations: 8,
      noProgressWindow: 3,
      timeoutMinutes: 240,
      detach: false,
    });
  });

  it('takes the run name, the limits and the detach flag from flags', () => {
    const config = parseDriverArguments(['--assign', 'x', '--name', 'r15', '--max-iterations', '2', '--no-progress-window', '1', '--timeout-minutes', '30', '--detach']);

    expect(config).toMatchObject({ runName: 'r15', maxIterations: 2, noProgressWindow: 1, timeoutMinutes: 30, detach: true });
  });

  it('refuses a cap the two-digit session number cannot carry', () => {
    expect(() => parseDriverArguments(['--assign', 'x', '--max-iterations', '100'])).toThrow(/1 to 99/);
  });

  it('refuses an iteration limit that is not a positive number, so the wall-clock stop cannot be lost', () => {
    expect(() => parseDriverArguments(['--assign', 'x', '--timeout-minutes', '4h'])).toThrow(/--timeout-minutes/);
    expect(() => parseDriverArguments(['--assign', 'x', '--timeout-minutes', '0'])).toThrow(/--timeout-minutes/);
  });
});

describe('process tree checks', () => {
  const table = [
    { pid: 1, ppid: 0, name: 'explorer.exe', created: 100 },
    { pid: 10, ppid: 1, name: 'cmd.exe', created: 101 },
    { pid: 11, ppid: 10, name: 'claude.exe', created: 102 },
    { pid: 12, ppid: 11, name: 'bash.exe', created: 103 },
    { pid: 13, ppid: 12, name: 'codex.exe', created: 104 },
    { pid: 20, ppid: 1, name: 'node.exe', created: 105 },
  ];

  it('collects the launched window and everything below it, and nothing beside it', () => {
    expect(descendantsOf(table, 10).map((process) => process.pid).sort()).toEqual([10, 11, 12, 13]);
  });

  it('does not adopt an older process whose dead parent left a PID a session process now holds', () => {
    const olderStranger = { pid: 30, ppid: 12, name: 'claude.exe', created: 50 };

    expect(descendantsOf([...table, olderStranger], 10).map((process) => process.pid)).not.toContain(30);
  });

  it('reports a process of the closed tree that is still running', () => {
    const before = descendantsOf(table, 10);
    const after = [table[0], { ...table[4], ppid: 999 }, table[5]];

    expect(survivingProcesses(before, after).map((process) => process.pid)).toEqual([13]);
  });

  it('does not mistake a new process that reused a closed PID for a survivor', () => {
    const before = descendantsOf(table, 10);
    const after = [{ pid: 13, ppid: 1, name: 'notepad.exe', created: 900 }];

    expect(survivingProcesses(before, after)).toEqual([]);
  });
});

describe('STOP_EXIT_CODES', () => {
  it('exits 0 only for done, and with a distinct code for every other stop reason', () => {
    const codes = Object.entries(STOP_EXIT_CODES);

    expect(STOP_EXIT_CODES.done).toBe(0);
    expect(codes.filter(([, code]) => code === 0).map(([reason]) => reason)).toEqual(['done']);
    expect(new Set(codes.map(([, code]) => code)).size).toBe(codes.length);
  });

  it('has a code for every driver_next that ends a run, so a new value cannot exit as success', () => {
    const endings = DRIVER_NEXT_VALUES.filter((value: string) => value !== 'continue');

    expect(endings.length).toBeGreaterThan(0);
    expect(endings.filter((value: string) => !(value in STOP_EXIT_CODES))).toEqual([]);
  });
});

describe('the turn-ended Stop hook, through the real settings file', () => {
  interface CommandHook {
    type: string;
    command: string;
  }
  interface Settings {
    hooks: Record<string, { matcher?: string; hooks: CommandHook[] }[]>;
  }

  function stopCommand(): string {
    const settings = JSON.parse(readFileSync(join(ROOT, '.claude', 'settings.json'), 'utf8')) as Settings;
    const commands = (settings.hooks.Stop ?? []).flatMap((group) => group.hooks).map((hook) => hook.command);
    expect(commands).toHaveLength(1);
    return commands[0];
  }

  function runStopHook(env: Record<string, string | undefined>): string {
    return execFileSync('bash', ['-c', stopCommand()], {
      cwd: join(ROOT, 'src'),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, ...env },
      input: JSON.stringify({ hook_event_name: 'Stop', session_id: 's', stop_hook_active: false }),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }

  let markerDir: string;
  beforeEach(() => {
    markerDir = mkdtempSync(join(tmpdir(), 'turn-ended-'));
  });
  afterEach(() => rmSync(markerDir, { recursive: true, force: true }));

  it('writes the marker the driver named when a turn ends, silently', () => {
    const marker = join(markerDir, 'tng-session-driver', 'r15-01.turn-ended');

    const output = runStopHook({ TNG_TURN_MARKER: marker });

    expect(existsSync(marker)).toBe(true);
    expect(output).toBe('');
  });

  it('exits cleanly and silently in a session the driver did not start', () => {
    const output = runStopHook({ TNG_TURN_MARKER: undefined });

    expect(output).toBe('');
  });
});
