#!/usr/bin/env node
/**
 * SessionStart hook: emitted into every session's context before the first prompt.
 *
 * Exists because an invariant kept only by remembering it eventually loses to
 * momentum, and writing it down was not enough on its own: this repo lost
 * roughly a working day to a peer-review wrapper that hung after printing its
 * verdict while the agent waited on it.
 */
import { execFileSync } from 'node:child_process';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { recordOf } from './atddRecord.mjs';

/**
 * Resolved ONCE, here, and embedded into every command the contract names: the
 * heartbeat fires from wherever the session's shell is by then — a
 * subdirectory, another repository, a directory that is no repository at all —
 * and that shell does not carry the hook's CLAUDE_PROJECT_DIR.
 */
export function projectRoot(env = process.env) {
  const fromHook = env.CLAUDE_PROJECT_DIR;
  const root = fromHook || execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  return root.replaceAll('\\', '/');
}

/**
 * Claude Code hands every hook a JSON event on stdin: `source` says how the
 * session started (startup, resume, clear, compact, fork) and `transcript_path`
 * where its transcript lives. A terminal stdin is never read, so a hand run does
 * not wait for input.
 *
 * @param {{ isTTY?: boolean, fd?: number }} [stdin]
 */
export function sessionEvent(stdin = process.stdin) {
  if (stdin.isTTY) return {};
  try {
    const raw = readFileSync(stdin.fd ?? 0, 'utf8').trim();
    if (!raw) return {};
    const event = JSON.parse(raw);
    return { source: event.source, transcriptPath: event.transcript_path };
  } catch {
    // Something wrote an event we cannot read. It named neither a source nor a
    // transcript, so nothing downstream can establish that delivery is safe.
    return { unreadable: true };
  }
}

/**
 * A compaction leaves its own entry in the transcript, so a session resumed or
 * forked after compacting still carries the charter's checkpoint even though
 * its event source is no longer `compact`.
 *
 * The regex is a cheap prefilter over whole lines; the answer comes from
 * parsing the candidate, because the same words appear inside tool results
 * that merely carry transcript-shaped data.
 */
const COMPACTION_MARKER = /compact_boundary|isCompactSummary/;
export const SCAN_CHUNK_BYTES = 64 * 1024;

function entryIsCompaction(line) {
  if (!COMPACTION_MARKER.test(line)) return false;
  try {
    const entry = JSON.parse(line);
    return entry.subtype === 'compact_boundary' || entry.isCompactSummary === true;
  } catch {
    // A line carrying the marker that will not parse is a half-written entry,
    // and the entry a transcript is most likely caught mid-write is the
    // compaction itself. Unknown counts as degraded, as it does for a
    // transcript that will not open at all.
    return true;
  }
}

/**
 * One rule for every line, complete or trailing. A cut entry answered
 * `unreadable` only while it was the last thing in the file; once a later
 * append wrote its own record and a newline, the damage became an ordinary
 * completed line, and a scan that validated only the trailing one called that
 * transcript clean — the compaction it could no longer see having been cut
 * away before its marker. Both cases ask the same question, so they get the
 * same answer here.
 */
function lineState(line) {
  if (!line.trim()) return 'clean';
  if (entryIsCompaction(line)) return 'compacted';
  try {
    JSON.parse(line);
    return 'clean';
  } catch {
    return 'unreadable';
  }
}

/**
 * Scanned in chunks with an early exit because a long session's transcript runs
 * to tens of megabytes. `unreadable` is its own answer: a transcript the event
 * named but we could not read cannot prove the session is undegraded, and the
 * safe direction for a checkpoint is to assume it is.
 */
export function transcriptCompactionState(transcriptPath) {
  if (!transcriptPath) return 'none';
  let descriptor;
  try {
    descriptor = openSync(transcriptPath, 'r');
  } catch {
    return 'unreadable';
  }
  try {
    const buffer = Buffer.alloc(SCAN_CHUNK_BYTES);
    // The parts of the line still being read, joined once when its newline
    // arrives. Re-joining a growing prefix on every chunk instead made the scan
    // quadratic in the length of a single entry, and one large tool result is
    // enough to delay the hook past the point the session still wants it.
    let pieces = [];
    for (;;) {
      const read = readSync(descriptor, buffer, 0, SCAN_CHUNK_BYTES, null);
      if (read === 0) return lineState(pieces.join(''));
      const chunk = buffer.toString('utf8', 0, read);
      let start = 0;
      for (let newline = chunk.indexOf('\n'); newline !== -1; newline = chunk.indexOf('\n', start)) {
        pieces.push(chunk.slice(start, newline));
        const state = lineState(pieces.join(''));
        pieces = [];
        if (state !== 'clean') return state;
        start = newline + 1;
      }
      pieces.push(chunk.slice(start));
    }
  } catch {
    return 'unreadable';
  } finally {
    closeSync(descriptor);
  }
}

/** Only these carry a prior session's transcript forward; the others start a fresh one. */
const SOURCES_INHERITING_A_TRANSCRIPT = new Set(['resume', 'fork']);

export function sessionCompacted(event) {
  if (event.unreadable) return true;
  if (event.source === 'compact') return true;
  const state = transcriptCompactionState(event.transcriptPath);
  if (state === 'compacted') return true;
  return state === 'unreadable' && SOURCES_INHERITING_A_TRANSCRIPT.has(event.source);
}

/**
 * The root reaches a shell the heartbeat opens later, so it is quoted where a
 * `$`, a backtick or a `$(...)` in an otherwise valid clone path cannot expand.
 */
export function shellQuoted(root) {
  return `'${root.replaceAll("'", `'\\''`)}'`;
}

export function receiptCheckCommand(root) {
  return `cd ${shellQuoted(root)} && node scripts/check-review-receipts.mjs check`;
}

function readSteps(root) {
  return [
    `  1. cd ${shellQuoted(root)} && git status -sb && git log --oneline -1`,
    `  2. ${receiptCheckCommand(root)}`,
    '     (exit 0 means BOTH receipts are stamped for HEAD; otherwise its "missing" line',
    '     names the layers still unstamped)',
    `  3. cd ${shellQuoted(root)} && gh pr view <n> --json headRefOid,mergeStateStatus,statusCheckRollup`,
    `  4. cd ${shellQuoted(root)} && gh api graphql -f query='{ repository(owner:"<owner>",name:"<repo>") { pullRequest(number:<n>) { reviewThreads(first:100) { pageInfo { hasNextPage endCursor } nodes { isResolved comments(first:1) { nodes { body } } } } } } }'`,
    '     page on with endCursor while hasNextPage is true, then count the threads with',
    '     isResolved false across every page, reading each body, not just the count',
    `     and cd ${shellQuoted(root)} && gh pr view <n> --json reviews,comments, because a`,
    '     blocking finding often arrives as a review body or a top-level comment that never',
    '     becomes an inline thread, and a thread count alone reports zero for it. Every review it',
    '     returns carries commit.oid — that field, not the review order, is what binds a review to',
    '     the head it reviewed, so read it before treating any review as an answer for step 3.',
  ];
}

function deliverySteps(root) {
  return [
    `  5. cd ${shellQuoted(root)} && git push -u origin HEAD`,
    '     only when local is ahead of origin and step 2 exited 0',
    `  6. cd ${shellQuoted(root)} && gh pr merge <n> --squash --delete-branch --match-head-commit <headRefOid-from-step-3>`,
    '     only when step 2 exited 0, that headRefOid equals the local HEAD, CI is terminal-green,',
    '     and step 4 found nothing outstanding in any channel it read: zero unresolved threads,',
    '     and no review body or top-level comment carrying a finding you have not addressed, or',
    '     deferred with a recorded maintainer acceptance. Recording a finding yourself is not',
    '     accepting it: the backlog entry is the record, the maintainer is the acceptance, and a',
    '     deferral you granted yourself leaves the finding outstanding. Never with an unresolved',
    '     final-gate thread. Zero threads also describes a',
    '     review that has not started, so require the hosted reviewer to have answered for the',
    '     exact headRefOid step 3 observed: a review BY THAT REVIEWER whose commit.oid equals it,',
    '     or their summary naming that commit — in full, or by an abbreviation you resolve and',
    '     confirm unique to that head, since a short prefix can name two heads.',
    '     Your own review carries commit.oid too and answers for nobody; an approving reaction',
    '     carries no SHA at all; and a review of an earlier head is not evidence for this one.',
    '     Never merge while a review for this head is still in flight.',
    `  7. cd ${shellQuoted(root)} && node scripts/check-review-receipts.mjs record ce-code-review <reviewed-sha>`,
    "     only after the author's own layer-one review of exactly that commit leaves no P0 or P1, never a moving HEAD.",
    '     With a P2 left open, add --acknowledged <sha256 of the review>.',
    '     In step 8, assert every authoring family for base..HEAD — open vocabulary: codex, claude,',
    '     devin, grok, whatever harness wrote the range — and choose a non-authoring roster family',
    '     (today codex or claude). If every roster family authored the range, no peer is eligible.',
    `  8. cd ${shellQuoted(root)} && bash scripts/cross-model-peer-review.sh <base> <report> --author <authoring families> --peer <a non-authoring family> --record`,
    '     started in the background, never awaited in the foreground. It records if the worst finding',
    '     is a P2: fix or backlog it. --acknowledge, for a P0 or P1 the maintainer accepted, re-runs',
    '     and stamps THAT run, including a finding no one has read yet. Read its report before you treat its',
    '     receipt as acceptance, and record what you accepted where a later session will look:',
    '     the backlog for a deferred finding, a commit for a fixed one.',
  ];
}

const PEER_WRAPPER_FAILURE_MODE = [
  'KNOWN FAILURE MODE, do not rediscover it:',
  '  scripts/cross-model-peer-review.sh runs the selected reviewer synchronously and stamps the',
  '  cross-model-peer receipt only after the reviewer returns. The reviewer process is',
  '  codex.exe for --peer codex, the claude process for --peer claude. Either can write',
  "  its final line, VERDICT: CLEAN|FINDINGS, into the report file (the wrapper's second argument) and never",
  '  exit: the wrapper then never records, so no receipt ever appears and the job looks like',
  "  a running review. The report's VERDICT line is the signal that the review finished; the",
  '  receipt is the signal that the gate accepted it. Wait on those in the background and',
  '  never in the foreground: cron prompts fire only while the REPL is idle, so a foreground',
  '  wait that outlasts one heartbeat period silences the very check that catches a hung round.',
  '  Start a round, end the turn, and let the heartbeat decide; never start a second round',
  '  while a wrapper for this HEAD is alive:',
  '  - receipt landed (the "missing" line the check prints for HEAD no longer names',
  '    cross-model-peer): run and record ce-code-review, push.',
  "  - VERDICT line present, receipt still missing, and that round's reviewer process (the child of",
  "    the wrapper bash whose arguments name this round's report file; the sentinel reaches",
  '    only the diff file, so processes show only their arguments) is still running with the',
  '    report mtime older than ~15 min: hung. Kill that reviewer process and its pwsh child by PID',
  '    only, never blanket; archive the report; re-run the wrapper as the next round.',
  '  - that wrapper bash is alive with no reviewer child and neither the report nor its .stderr',
  '    has grown for ~15 min: stalled in its own git fetch or record step. Kill that wrapper by',
  '    PID only; archive the report; re-run.',
  '  - VERDICT line present, receipt still missing, and neither a reviewer child',
  "    nor a wrapper bash whose arguments name this round's report file is alive: the wrapper",
  '    already exited nonzero (a finding not rated P2, dirty tree, HEAD moved, no',
  '    sentinel): refused, no receipt is coming. Read its stderr and the report, fix, re-run.',
  '  - no VERDICT line, no receipt, and nothing alive: the round never produced a review at all.',
  '    reviewer exited nonzero, or the wrapper refused before it ever ran. Read its stderr, fix the',
  '    cause, re-run. This is the branch a bare "still running" answer hides.',
  '',
  'General rule this instantiates: any background worker, workflow, or e2e run gets a',
  'heartbeat armed at the same time it is started, and every wait is on an OBSERVABLE',
  'completion signal (a receipt, a file, an API status) rather than on a process returning.',
  '',
];

export const HANDOFF_SCHEMA = 'ce-handoff/v1';
export const HANDOFF_DIR = 'docs/handoffs';
export const DRIVER_NEXT_VALUES = ['continue', 'needs-maintainer', 'done'];
/** Each kind of ce-compound judgment a hand-over records, with what follows the kind. */
export const COMPOUND_FORMS = { ran: ['path'], skipped: ['reason'], deferred: ['candidate'] };
/**
 * How a driver session entered its work, with what follows the kind: the skill
 * it invoked, then why, or only why when it left the workflow. The skill is
 * never checked against a list, which every new skill would have to edit.
 */
export const ROUTE_FORMS = { canonical: ['skill', 'reason'], adapted: ['skill', 'adaptation and reason'], plain: ['reason'] };

export function spokenForms(forms, placeholder) {
  return Object.entries(forms).map(([kind, parts]) => [kind, ...parts.map((part) => placeholder(part))].join(' '));
}

/**
 * The session driver marks every session it starts. No hook field tells a
 * driver session from a chat, so the mark is the only signal.
 */
export function isUnattended(env = process.env) {
  const mark = env.TNG_UNATTENDED;
  return Boolean(mark) && mark !== '0';
}

/** The hand-over path reaches a compacted session from the environment, because the driver's prompt may not survive the compaction summary. */
export function driverSession(env = process.env) {
  return isUnattended(env) ? { handoffPath: env.TNG_HANDOFF_PATH || null } : null;
}

function driverHandoffInstructions(driver) {
  if (!driver.handoffPath) {
    return [
      'TNG_HANDOFF_PATH is not set, so no driver named where your hand-over goes: write it under',
      `${HANDOFF_DIR}/ with schema: ${HANDOFF_SCHEMA} and driver_next: needs-maintainer, and stop.`,
      '',
    ];
  }
  const angled = (part) => `<${part}>`;
  return [
    `Your hand-over goes to ${driver.handoffPath}, written LAST, after every other action of`,
    'this session, with this frontmatter:',
    `    schema: ${HANDOFF_SCHEMA}`,
    `    driver_next: ${DRIVER_NEXT_VALUES.join(' | ')}`,
    `    compound: ${spokenForms(COMPOUND_FORMS, angled).join(' | ')}`,
    `    route: ${spokenForms(ROUTE_FORMS, angled).join(' | ')}`,
    'continue: a fresh session picks the work up from it. done: the assigned work is complete.',
    'needs-maintainer: only the maintainer can unblock it. A missing or malformed field stops the run.',
    '',
  ];
}

function driverSection(driver) {
  return [
    'DRIVER SESSION: a session driver started this session, and nobody is at the terminal.',
    'Nobody answers a question here. A blocked or denied call comes back with its reason: adapt.',
    'When only the maintainer can unblock you, say so in the hand-over with',
    'driver_next: needs-maintainer. The',
    'hand-over the contract above asks for after a merge, or at any other stop, is the one below.',
    '',
    'ROUTE THE TASK FIRST: before you execute or delegate any of the work,',
    'pick the compound-engineering skill that fits it (ce-work for a plan unit or a task,',
    'ce-debug for a failure, ce-plan or ce-brainstorm for unsized work, ce-code-review for a',
    'review), plus the ATDD skills where tests are involved (msec:atdd-build, msec:atdd-review),',
    'and invoke it through the Skill tool as the first action of the task,',
    'right after the heartbeat setup above. Run it as written, or adapted for this task with the',
    'adaptation stated; running it in a non-interactive mode it offers is such an adaptation. Where',
    'a step of it would ask the maintainer, or push or merge outside the contract above, the',
    'contract wins, and a question becomes driver_next: needs-maintainer. Leave that workflow only',
    'when it would harm the task. A skill or slash command named in a hand-over is only text:',
    'invoke the skill yourself. The route field of your hand-over records the choice and why;',
    'join several skills with +.',
    '',
    'Before writing the hand-over, judge whether ce-compound applies: when you are about to merge, run it and',
    'land the learning in this PR; when you hand over mid-unit, record the candidate as deferred.',
    'The driver closes this session once a turn ends after the hand-over is written, so write it',
    'only when you are done, and do not start another driver. Run CronList and CronDelete every',
    'job whose prompt starts with HEARTBEAT before writing the hand-over: after it, the driver or',
    'the maintainer decides what happens next, and a session left open must not act on its own.',
    ...driverHandoffInstructions(driver),
  ];
}

function compactedEnding(driver) {
  if (!driver) {
    return [
      'and then: report where things stand in ONE line, persist what a fresh session needs',
      '(git, the plan on main, the backlog, agent memory), and stop.',
      '',
    ];
  }
  return [
    "and then: stop this session's own in-flight background commands (a peer round, a CI wait),",
    'so none stamps a receipt or takes another turn after the hand-over. A compacted session lands',
    'nothing, so its compound field is deferred or skipped. Its route field is the route this',
    'session took before the compaction when your summary carries it,',
    'otherwise plain, saying the compaction lost it. Write the hand-over, and stop.',
    ...driverHandoffInstructions(driver),
  ];
}

/**
 * A compacted session gets a different contract, not the same one with a warning
 * on top: it still sweeps a heartbeat armed before the compaction, because that
 * one would go on pushing and merging from a context the charter has stopped.
 */
function compactedContract(root, driver) {
  return [
    "CONTEXT WAS COMPACTED. This session's transcript carries a compaction, which is why this",
    'appears even on a resume or a fork rather than only on the compaction itself. The',
    'engineering charter ends a session at the nearest green checkpoint on compaction and hands',
    'over by mechanism (git, the plan on main, the backlog), never by pushing a degraded context',
    'onward. Delivery work stops here: no implementation, no review, no receipt recording, no',
    'push, no merge. The fresh session earns both receipt layers before any push. That holds',
    'however complete your context feels and whether or not you already handed over earlier in',
    'this transcript; only a new session clears it.',
    '',
    'Run CronList and CronDelete every job whose prompt starts with HEARTBEAT, then arm nothing:',
    'a heartbeat armed before the compaction carries the delivery contract this session no',
    'longer has, and would push and merge on its own schedule from here.',
    '',
    `Read state to find the checkpoint, from the project root this session started in, ${root}:`,
    ...readSteps(root),
    ...compactedEnding(driver),
  ].join('\n');
}

function deliveryContract(root, driver) {
  return [
    'HEARTBEAT CONTRACT (session-start hook, non-negotiable):',
    '',
    'Before doing anything else in this session, run CronList. This hook also fires on resume,',
    'compaction, clear and fork, so a heartbeat may already be armed, possibly under an older',
    'contract: CronDelete every job whose prompt starts with HEARTBEAT, then arm exactly one',
    'fresh recurring heartbeat with CronCreate, roughly every 5-8 minutes, whose prompt starts',
    'with HEARTBEAT and re-checks any in-flight work and ACTS on it rather than reporting it.',
    'Two heartbeats double every push and merge check. Arm it even if no background work exists',
    'yet: the moment you start any, the heartbeat must already be running. Do this before',
    'answering the first prompt, and never treat "I will check later" as a substitute.',
    '',
    'Every heartbeat command, reads and writes alike, runs from the project root this session',
    `started in, ${root}, because the shell may be anywhere by the time the heartbeat fires:`,
    ...readSteps(root),
    ...deliverySteps(root),
    'and then: push (5) or merge (6) when their conditions hold; otherwise say so in ONE line',
    'and stop.',
    '',
    'A merge in step 6 ENDS this session rather than freeing it for the next task. Read that from',
    'the PR and not from the exit code: the merge happens before the branch deletion, so a failed',
    'deletion fails the command over a PR that is already merged. Re-read state and mergedAt after',
    'every merge attempt, and treat a merged PR as merged however the command exited.',
    'Once it is merged, delete every HEARTBEAT cron: --delete-branch has just removed the ref these',
    'commands poll, so a surviving heartbeat re-checks a closed PR against a branch that is gone.',
    'Then write the handover and stop.',
    'Do not begin another work product in this session.',
    '',
    ...PEER_WRAPPER_FAILURE_MODE,
    ...(driver ? driverSection(driver) : []),
  ].join('\n');
}

/** The rule binds every session, so this goes in front of whichever contract follows. */
function atddReminder(root) {
  return [
    'THE FIRST RULE: ATDD is mandatory for every test file, helpers included, with no exception (AGENTS.md).',
    '- Write or change a test only with msec:atdd-build, then have msec:atdd-review find it clean.',
    '- If either skill cannot reach its course content, it was not used:',
    '  stop before you write or change a test and before any push or merge, and say so.',
    '- Once its review is clean, record each test file in the message of the commit that last changes it',
    '  and in the pull request description, as exactly this line:',
    `    ${recordOf('<path>')}`,
    '- The push hook and CI refuse a test without it. Check before the two local reviews, which are for one exact commit:',
    `    cd ${shellQuoted(root)} && node scripts/check-atdd-record.mjs --pushed < /dev/null`,
  ].join('\n');
}

/** @param {{ handoffPath: string | null } | null} [driver] what `driverSession` read, or null for an interactive session */
export function heartbeatContract(root, compacted = false, driver = null) {
  return compacted ? compactedContract(root, driver) : deliveryContract(root, driver);
}

const isDirectRun = process.argv[1]?.endsWith('session-start-context.mjs');
if (isDirectRun) {
  const root = projectRoot();
  const contract = heartbeatContract(root, sessionCompacted(sessionEvent()), driverSession());
  process.stdout.write(`${atddReminder(root)}\n\n${contract}`);
}
