#!/usr/bin/env node
/**
 * Session driver: runs one visible, interactive Claude Code session after
 * another, each started fresh from the previous session's hand-over, until a
 * hand-over or the run's own limits say stop.
 *
 * Each session opens in its own console window under a pinned name, so the
 * maintainer can watch or take it over from any device through Remote Control.
 * The driver closes a session only when it asked to continue; on any other
 * outcome it leaves the session open and reports, so the maintainer lands in a
 * live chat with its full context.
 */
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { COMPOUND_FORMS, DRIVER_NEXT_VALUES, HANDOFF_DIR, HANDOFF_SCHEMA, ROUTE_FORMS, projectRoot, spokenForms } from './session-start-context.mjs';

export { COMPOUND_FORMS, DRIVER_NEXT_VALUES, HANDOFF_SCHEMA };
export const SETTINGS_PATH = '.claude/session-driver.settings.json';
const CONTINUE = 'continue';

/** `done` alone means the work finished; every other stop has its own code so a caller can tell them apart. */
export const STOP_EXIT_CODES = {
  done: 0,
  'needs-maintainer': 10,
  'iteration-cap': 11,
  'no-progress': 12,
  'iteration-timeout': 13,
  'remote-unreadable': 14,
  'session-failed': 15,
  'no-new-handoff': 16,
  'invalid-handoff': 17,
  'orphan-processes': 18,
  'driver-error': 19,
};
export const USAGE_EXIT_CODE = 2;

/**
 * Inherited from a launching Claude Code session, these make the child a
 * sub-session of it: transcript saving off, the wrong entrypoint, and so no
 * entry in the maintainer's `/resume` list.
 */
const INHERITED_SESSION_VARIABLE = /^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_AGENT_SDK|CLAUDE_PID$|CLAUDE_EFFORT$)/;

/**
 * The argument line reaches the new console through PowerShell's Start-Process,
 * which passes it to the program as written: a double quote would end an
 * argument early.
 */
const UNSAFE_ON_ARGUMENT_LINE = /["%&|<>^\r\n]/;

/** @returns {Record<string, string> | null} null when the text does not open and close a frontmatter block. */
export function parseFrontmatter(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  if (lines[0] !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end === -1) return null;
  const fields = {};
  for (const line of lines.slice(1, end)) {
    const match = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (match) fields[match[1]] = unquoted(match[2].trim());
  }
  return fields;
}

function unquoted(value) {
  const quoted = /^(["'])(.*)\1$/.exec(value);
  return quoted ? quoted[2] : value;
}

/** A form's kind, then the rest of the value: the shape every hand-over judgment field shares. */
function kindThenDetail(forms) {
  return new RegExp(String.raw`^(${Object.keys(forms).join('|')})\s+(\S.*)$`);
}

const COMPOUND_JUDGMENT = kindThenDetail(COMPOUND_FORMS);

/** The ending session's judgment on ce-compound: `ran <path>`, `skipped <reason>` or `deferred <candidate>`. */
export function parseCompound(value) {
  const match = COMPOUND_JUDGMENT.exec(value ?? '');
  return match ? { kind: match[1], detail: match[2] } : null;
}

const ROUTE_CHOICE = kindThenDetail(ROUTE_FORMS);
const SKILL_THEN_DETAIL = /^([^\s+]+(?:\+[^\s+]+)*)\s+(\S.*)$/;

export function parseRoute(value) {
  const choice = ROUTE_CHOICE.exec(value ?? '');
  if (!choice) return null;
  const [, kind, rest] = choice;
  const namesSkill = ROUTE_FORMS[kind].length > 1;
  if (!namesSkill) return { kind, skill: null, detail: rest };
  const named = SKILL_THEN_DETAIL.exec(rest);
  return named ? { kind, skill: named[1], detail: named[2] } : null;
}

/** @param {{ text: string, mtimeMs: number } | null} file */
export function readIterationHandoff(file, iterationStartMs) {
  if (!file || file.mtimeMs <= iterationStartMs) return { status: 'none' };
  const fields = parseFrontmatter(file.text);
  if (!fields || fields.schema !== HANDOFF_SCHEMA) return { status: 'not-handoff' };
  return { status: 'handoff', driverNext: fields.driver_next, compound: parseCompound(fields.compound), route: parseRoute(fields.route) };
}

export function iterationComplete({ iterationStartMs, handoffMtimeMs, turnEndedMtimeMs }) {
  if (handoffMtimeMs == null || turnEndedMtimeMs == null) return false;
  return handoffMtimeMs > iterationStartMs && turnEndedMtimeMs > handoffMtimeMs;
}

/** `git ls-remote` exits 0 with no output for a missing ref, so an empty answer is no reading either. */
export function remoteReading({ status, stdout, timedOut = false }) {
  if (timedOut || status !== 0) return null;
  const match = /^([0-9a-f]{40})\s/.exec(stdout ?? '');
  return match ? match[1] : null;
}

function unchangedAcross(history, iterations) {
  if (history.length < iterations + 1) return false;
  const recent = history.slice(-(iterations + 1));
  return recent.every((reading) => reading === recent[0]);
}

/**
 * `remoteHistory` holds the remote main read before the first iteration and
 * after each one, because a merge does not move the
 * local ref and a stale one would stop a productive run.
 */
export function stopDecision(observed, { maxIterations, noProgressWindow }) {
  const { handoff } = observed;
  if (observed.timedOut) return 'iteration-timeout';
  if (observed.remoteMain == null) return 'remote-unreadable';
  if (observed.sessionExited) return 'session-failed';
  if (handoff.status !== 'handoff') return 'no-new-handoff';
  if (!DRIVER_NEXT_VALUES.includes(handoff.driverNext) || !handoff.compound || !handoff.route) return 'invalid-handoff';
  if (handoff.driverNext !== CONTINUE) return handoff.driverNext;
  if (observed.iteration >= maxIterations) return 'iteration-cap';
  if (unchangedAcross(observed.remoteHistory, noProgressWindow)) return 'no-progress';
  return CONTINUE;
}

export function sessionName(runName, iteration) {
  return `${runName}-${String(iteration).padStart(2, '0')}`;
}

const RUN_NAME_WORDS = 6;

export function runNameFromWork(work) {
  const source = /\s/.test(work.trim()) ? work : basename(work, extname(work));
  const words = source.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.slice(0, RUN_NAME_WORDS).join('-') || 'driver-run';
}

export function runLogPath({ runStamp, runName }) {
  return `${HANDOFF_DIR}/${runStamp}-${runName}.driver-log.jsonl`;
}

export function iterationPaths({ runStamp, runName, iteration, markerDir }) {
  const session = sessionName(runName, iteration);
  return {
    session,
    handoff: `${HANDOFF_DIR}/${runStamp}-${session}.md`,
    turnMarker: join(markerDir, `${runStamp}-${session}.turn-ended`),
    runLog: runLogPath({ runStamp, runName }),
  };
}

export function childEnvironment(parentEnv, { handoffPath, turnMarkerPath }) {
  const env = {};
  for (const [name, value] of Object.entries(parentEnv)) {
    if (!INHERITED_SESSION_VARIABLE.test(name)) env[name] = value;
  }
  return { ...env, TNG_UNATTENDED: '1', TNG_HANDOFF_PATH: handoffPath, TNG_TURN_MARKER: turnMarkerPath };
}

/**
 * `dontAsk`, not `auto`: auto mode falls back to prompting after repeated
 * classifier blocks, and a prompt nobody answers stalls the run. `dontAsk`
 * never prompts; the settings file names what a driver session may do.
 */
export function claudeArguments({ sessionName: name, prompt, settingsPath }) {
  return ['--name', name, '--remote-control', name, '--permission-mode', 'dontAsk', '--settings', settingsPath, prompt];
}

export function argumentLine(args) {
  return args
    .map((arg) => {
      if (UNSAFE_ON_ARGUMENT_LINE.test(arg)) throw new Error(`cannot pass ${JSON.stringify(arg)} on the argument line`);
      return /\s/.test(arg) || arg === '' ? `"${arg}"` : arg;
    })
    .join(' ');
}

function spokenList(items) {
  return `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`;
}

/** Placeholders in capitals, because angle brackets cannot cross the argument line. */
function capitalized(part) {
  return part.toUpperCase().replaceAll(' ', '-');
}

export function sessionPrompt({ sessionName: name, inputHandoffPath, outputHandoffPath }) {
  return [
    `Unattended driver session ${name}.`,
    `Read the file at ${inputHandoffPath} and continue the work it describes.`,
    'Do not load the ce-handoff skill.',
    'Before you execute or delegate any of that work, pick the compound-engineering skill that fits it,',
    'plus the ATDD skills where tests are involved (msec:atdd-build, msec:atdd-review), and',
    'invoke it through the Skill tool as the first action of the task, after the heartbeat setup',
    'the session-start contract asks for, as written or adapted for this task;',
    'leave that workflow only when it would harm the task.',
    `When you stop, write your hand-over LAST, to ${outputHandoffPath}, with frontmatter`,
    `schema: ${HANDOFF_SCHEMA}, driver_next: ${spokenList(DRIVER_NEXT_VALUES)},`,
    `compound: ${spokenList(spokenForms(COMPOUND_FORMS, capitalized))}, and`,
    `route: ${spokenList(spokenForms(ROUTE_FORMS, capitalized))} (join several skills with +).`,
    'Nobody answers questions here: when you need the maintainer, say so in that hand-over with driver_next: needs-maintainer.',
  ].join(' ');
}

export function assignedWorkHandoff({ work, created }) {
  return [
    '---',
    `schema: ${HANDOFF_SCHEMA}`,
    `created: ${created}`,
    'kind: assigned-work',
    '---',
    '',
    '# Assigned work',
    '',
    'The maintainer assigned this work to a driver run. Nothing has been done on it yet.',
    '',
    work,
    '',
  ].join('\n');
}

const DEFAULTS = { maxIterations: 8, noProgressWindow: 3, timeoutMinutes: 240 };
const VALUE_FLAGS = {
  '--handoff': ['handoff', String],
  '--assign': ['assign', String],
  '--name': ['runName', String],
  '--max-iterations': ['maxIterations', Number],
  '--no-progress-window': ['noProgressWindow', Number],
  '--timeout-minutes': ['timeoutMinutes', Number],
  '--run-stamp': ['runStamp', String],
};

function readFlags(argv) {
  const options = { handoff: null, assign: null, runName: null, runStamp: null, detach: false, ...DEFAULTS };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--detach') {
      options.detach = true;
      continue;
    }
    const target = VALUE_FLAGS[flag];
    if (!target || index + 1 >= argv.length) throw new Error(`unknown flag or missing value: ${flag}`);
    const [key, convert] = target;
    index += 1;
    options[key] = convert(argv[index]);
  }
  return options;
}

export function parseDriverArguments(argv) {
  const options = readFlags(argv);
  if ((options.handoff == null) === (options.assign == null)) throw new Error('give exactly one of --handoff or --assign');
  if (!Number.isInteger(options.maxIterations) || options.maxIterations < 1 || options.maxIterations > 99) {
    throw new Error('--max-iterations takes 1 to 99, the range a two-digit session number carries');
  }
  if (!Number.isInteger(options.noProgressWindow) || options.noProgressWindow < 1) throw new Error('--no-progress-window takes a whole number of at least 1');
  if (!(options.timeoutMinutes > 0)) throw new Error('--timeout-minutes takes a positive number');
  const runName = options.runName ?? runNameFromWork(options.assign ?? options.handoff);
  return { ...options, runName };
}

/** @typedef {{ pid: number, ppid: number, name: string, created: number }} ProcessRow */

/**
 * Windows keeps a dead parent's PID on its children and hands that PID out
 * again, so a child counts only when it is no older than its parent.
 *
 * @param {ProcessRow[]} table
 * @param {number} rootPid
 * @returns {ProcessRow[]}
 */
export function descendantsOf(table, rootPid) {
  const tree = table.filter((row) => row.pid === rootPid);
  for (let index = 0; index < tree.length; index += 1) {
    const parent = tree[index];
    for (const row of table) {
      if (row.ppid === parent.pid && row.created >= parent.created && !tree.includes(row)) tree.push(row);
    }
  }
  return tree;
}

/**
 * A PID matched with its creation time, because Windows reuses PIDs quickly.
 *
 * @param {ProcessRow[]} before
 * @param {ProcessRow[]} after
 * @returns {ProcessRow[]}
 */
export function survivingProcesses(before, after) {
  return before.filter((closed) => after.some((running) => running.pid === closed.pid && running.created === closed.created));
}

const POLL_MS = 2000;
const SETTLE_AFTER_KILL_MS = 3000;
const REMOTE_READ_TIMEOUT_MS = 60_000;
const QUIET_SPAWN = { windowsHide: true, encoding: 'utf8' };

function runStampNow(date = new Date()) {
  const two = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
}

function readRemoteMain(root) {
  const result = spawnSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { ...QUIET_SPAWN, cwd: root, timeout: REMOTE_READ_TIMEOUT_MS });
  return remoteReading({ status: result.status, stdout: result.stdout, timedOut: result.error?.code === 'ETIMEDOUT' });
}

function mtimeOf(path) {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return null;
  }
}

function readFileWithTime(path) {
  const mtimeMs = mtimeOf(path);
  return mtimeMs == null ? null : { text: readFileSync(path, 'utf8'), mtimeMs };
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function powershell(script, env = process.env) {
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { ...QUIET_SPAWN, env });
  if (result.status !== 0) throw new Error(`powershell failed: ${result.stderr || result.error?.message}`);
  return result.stdout.trim();
}

/** Start-Process opens a new console window, which a detached Node spawn on Windows never gets. */
function launchSession({ root, args, env }) {
  const script = [
    '$line = $env:TNG_LAUNCH_ARGUMENTS',
    'Remove-Item Env:TNG_LAUNCH_ARGUMENTS',
    '(Start-Process -FilePath claude.exe -ArgumentList $line -WorkingDirectory $env:TNG_LAUNCH_DIR -WindowStyle Normal -PassThru).Id',
  ].join('; ');
  return Number(powershell(script, { ...env, TNG_LAUNCH_ARGUMENTS: argumentLine(args), TNG_LAUNCH_DIR: root }));
}

function processTable() {
  const created = "@{n='Created';e={if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }}}";
  const json = powershell(`Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,${created} | ConvertTo-Json -Compress`);
  return JSON.parse(json).map((row) => ({ pid: row.ProcessId, ppid: row.ParentProcessId, name: row.Name, created: row.Created }));
}

/** Each process by its own PID, never `/T`: taskkill's tree walk does not know which parent links are stale. */
function killProcesses(rows) {
  spawnSync('taskkill', ['/F', ...rows.flatMap((row) => ['/PID', String(row.pid)])], QUIET_SPAWN);
}

/** taskkill reports "not supported" for some descendants that are gone moments later, so survivors are read after a settle. */
async function closeSession(pid) {
  const tree = descendantsOf(processTable(), pid);
  killProcesses(tree);
  await sleep(SETTLE_AFTER_KILL_MS);
  let survivors = survivingProcesses(tree, processTable());
  if (survivors.length > 0) {
    killProcesses(survivors);
    await sleep(SETTLE_AFTER_KILL_MS);
    survivors = survivingProcesses(tree, processTable());
  }
  return { closed: tree.length, survivors };
}

async function awaitIteration({ pid, startMs, handoffPath, turnMarker, timeoutMs }) {
  for (;;) {
    if (iterationComplete({ iterationStartMs: startMs, handoffMtimeMs: mtimeOf(handoffPath), turnEndedMtimeMs: mtimeOf(turnMarker) })) {
      return { timedOut: false, sessionExited: false };
    }
    if (!isAlive(pid)) return { timedOut: false, sessionExited: true };
    if (Date.now() - startMs > timeoutMs) return { timedOut: true, sessionExited: false };
    await sleep(POLL_MS);
  }
}

function logger(root, runLog) {
  const path = resolve(root, runLog);
  return (event) => {
    const line = JSON.stringify({ at: new Date().toISOString(), ...event });
    appendFileSync(path, `${line}\n`);
    console.log(line);
  };
}

function firstInput({ root, config, runStamp }) {
  if (config.handoff) return config.handoff;
  const path = `${HANDOFF_DIR}/${runStamp}-${sessionName(config.runName, 0)}.md`;
  writeFileSync(resolve(root, path), assignedWorkHandoff({ work: config.assign, created: new Date().toISOString() }));
  return path;
}

async function runIteration({ run, iteration, input }) {
  const { root, config, runStamp, markerDir, log } = run;
  const paths = iterationPaths({ runStamp, runName: config.runName, iteration, markerDir });
  rmSync(paths.turnMarker, { force: true });
  const env = childEnvironment(process.env, { handoffPath: paths.handoff, turnMarkerPath: paths.turnMarker });
  const prompt = sessionPrompt({ sessionName: paths.session, inputHandoffPath: input, outputHandoffPath: paths.handoff });
  const startMs = Date.now();
  const pid = launchSession({ root, args: claudeArguments({ sessionName: paths.session, prompt, settingsPath: SETTINGS_PATH }), env });
  run.openSession = paths.session;
  log({ event: 'launch', iteration, session: paths.session, pid, input, handoff: paths.handoff });
  const waited = await awaitIteration({ pid, startMs, handoffPath: resolve(root, paths.handoff), turnMarker: paths.turnMarker, timeoutMs: config.timeoutMinutes * 60_000 });
  return { paths, pid, startMs, ...waited };
}

async function drive(config) {
  if (process.platform !== 'win32') throw new Error('the driver opens each session in a new Windows console window; this platform is not supported');
  const root = projectRoot();
  const runStamp = config.runStamp ?? runStampNow();
  const log = logger(root, runLogPath({ runStamp, runName: config.runName }));
  const run = { root, config, runStamp, markerDir: join(tmpdir(), 'tng-session-driver'), log, openSession: null };
  try {
    return await runIterations(run);
  } catch (error) {
    log({ event: 'error', message: error.message });
    return finish(log, 'driver-error', run.openSession);
  }
}

async function runIterations(run) {
  const { root, config, log } = run;
  const remoteHistory = [readRemoteMain(root)];
  log({ event: 'start', runName: config.runName, remoteMain: remoteHistory[0], config });
  if (remoteHistory[0] == null) return finish(log, 'remote-unreadable', null);
  let input = firstInput(run);
  for (let iteration = 1; ; iteration += 1) {
    const ran = await runIteration({ run, iteration, input });
    const handoff = readIterationHandoff(readFileWithTime(resolve(root, ran.paths.handoff)), ran.startMs);
    const remoteMain = readRemoteMain(root);
    remoteHistory.push(remoteMain);
    const decision = stopDecision({ ...ran, remoteMain, remoteHistory, handoff, iteration }, config);
    log({ event: 'iteration', iteration, session: ran.paths.session, timedOut: ran.timedOut, sessionExited: ran.sessionExited, handoff, remoteMain, decision, seconds: Math.round((Date.now() - ran.startMs) / 1000) });
    if (decision !== CONTINUE) return finish(log, decision, ran.sessionExited ? null : ran.paths.session);
    const close = await closeSession(ran.pid);
    run.openSession = null;
    log({ event: 'close', session: ran.paths.session, ...close });
    if (close.survivors.length > 0) return finish(log, 'orphan-processes', null);
    input = ran.paths.handoff;
  }
}

function finish(log, reason, openSession) {
  if (!(reason in STOP_EXIT_CODES)) throw new Error(`no exit code for stop reason ${reason}`);
  log({ event: 'stop', reason, exitCode: STOP_EXIT_CODES[reason], leftOpen: openSession });
  return STOP_EXIT_CODES[reason];
}

/** The parent exits at once, so the driver it leaves behind is in no session's process tree. */
function detach(config, argv) {
  const root = projectRoot();
  const runStamp = runStampNow();
  const args = [process.argv[1], ...argv.filter((arg) => arg !== '--detach'), '--run-stamp', runStamp];
  const child = spawn(process.execPath, args, { cwd: root, detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  console.log(`session driver started detached: pid ${child.pid}, run log ${runLogPath({ runStamp, runName: config.runName })}`);
}

async function main(argv) {
  let config;
  try {
    config = parseDriverArguments(argv);
  } catch (error) {
    console.error(`session-driver: ${error.message}`);
    return USAGE_EXIT_CODE;
  }
  if (config.handoff && !existsSync(resolve(projectRoot(), config.handoff))) {
    console.error(`session-driver: no hand-over at ${config.handoff}`);
    return USAGE_EXIT_CODE;
  }
  if (config.detach) {
    detach(config, argv);
    return 0;
  }
  return drive(config);
}

const isDirectRun = process.argv[1]?.endsWith('session-driver.mjs');
if (isDirectRun) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`session-driver: ${error.message}`);
      process.exitCode = STOP_EXIT_CODES['driver-error'];
    },
  );
}
