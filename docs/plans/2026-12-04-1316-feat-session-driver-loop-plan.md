---
title: Session driver loop - Plan
type: feat
date: 2026-12-04
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
origin: docs/handoffs/2026-12-04-tasknotes-5-1-1-merged.md
---

# Session driver loop - Plan

> **Frozen 2026-12-06 by the maintainer.** U1 (#550) and the probe and routing (#553) are merged and stay. Do not start U3, U5 or any other remaining unit. See `docs/backlogs/backlog.md` § "Session driver: frozen pending reassessment" for the reasons and the reassessment inputs.

## Goal Capsule

- **Objective:** The maintainer can start an unattended run that lasts hours, in which each fresh session delivers one reviewed, merged PR and hands over, and which stops by itself when the work is done or needs the maintainer. No session continues delivery in a compacted context without the maintainer's say, and an interactive session that compacts asks the maintainer instead of refusing.
- **Means:** A repo driver script that starts each iteration as a fresh, visible, interactive Claude Code session in its own console window, named for the run and iteration and reachable through Remote Control, from the previous iteration's handoff at a path the driver names (KTD1–KTD5), a routing step that sends each session's task through the fitting compound-engineering skill (KTD13), a wrap-up hook and a PreCompact snapshot that hand over before compaction (KTD6–KTD11), and a compaction contract split by the driver's unattended mark (KTD5).
- **Authority:** The maintainer's rulings of 2026-12-04 recorded in the origin handover, then this plan, then `AGENTS.md`, then `docs/engineering/practices.md`. On Claude Code behavior, the official docs decide first (`hooks.md`, `permission-modes.md`, `cli-reference.md`, `headless.md`, `tools-reference.md`, `scheduled-tasks.md`, `model-config.md` under https://code.claude.com/docs/en/), then behavior measured on this machine.
- **Execution profile:** Five PRs, each squash-merged on green with both review receipts, one PR per session:
  1. PR 1: this plan with the two origin handover commits (docs only).
  2. PR 2: U1.
  3. PR 3: U2 and U4.
  4. PR 4: U3.
  5. PR 5: U5, whose hooks are built once U2's probe passes after U5's re-plan.
  The r15 backlog entry (the handover's priority 2) lands as its own small docs PR after PR 2 merges. It sits outside this plan's units and is the first natural job for a real driver run.
- **Stop conditions:**
  - U2's calibration probe fails (KTD9): the usage sum cannot be read, or a compaction on the installed Claude Code version fired below the wrap-up threshold. Re-plan the threshold rule before U5 builds the hooks.
  - U1's smoke run shows that a session does not get its turn back after a background wait longer than 10 minutes, or that the driver closes a session before a turn ended after its handoff: stop and re-plan the unattended contract before any real run.
  - A unit needs injected-contract prose beyond what its requirements name: stop and hand over. The backlog's PR #484 finding forbids extending that prose first.
- **Who finishes:** One agent session per PR through `ce-work`. The maintainer intervenes by exception.

---

## Product Contract

### Summary

A Node driver script runs fresh, visible, interactive Claude Code sessions in a loop, each in its own console window under a pinned name that the maintainer can watch or take over through Remote Control. Each session reads a named handoff, does one unit of work and writes a handoff whose `driver_next` field says whether to go on; the driver closes the session once a turn has ended after that handoff and starts the next, or leaves it open and stops. A pure, unit-tested function decides when the loop stops. Two hooks make sessions hand over before compaction: a PostToolUse hook that tells the agent to wrap up below the lowest observed compaction point, and a PreCompact hook that writes a state snapshot. The post-compaction contract changes from a hard refusal to "continue on the maintainer's explicit request, otherwise ask" for interactive sessions, while driver sessions write their handoff and stop.

### Problem Frame

The maintainer wants unattended multi-hour runs, but today every run needs a person at each context limit. A session that fills its window compacts, and the session-start hook then forbids all delivery work; when the maintainer asked a compacted session to continue, it refused. The rule was written against delivering from a degraded context, not against continuing, yet nothing exists to start the fresh session that continuation needs. Nothing on main hands over before compaction either, so the handover is always written after the damage the charter's session cadence describes.

### Requirements

**Driver**

- R1. Each iteration starts a fresh, interactive Claude Code session in its own console window, whose prompt names one handoff file directly, never `/ce-handoff resume`, which stops for confirmation. The first iteration starts from a handoff file, or from work the maintainer assigns, which the driver writes into a first handoff itself.
- R2. Every handoff a driver session writes carries `driver_next: continue | needs-maintainer | done` and `compound: ran <path> | skipped <reason> | deferred <candidate>`, the ending session's judgment on ce-compound, in its frontmatter, together with R15's `route`.
- R3. The driver stops when any stop condition in KTD3 holds, and the stop decision is a pure function covered by unit tests.
- R4. The driver marks its sessions as unattended, so hooks can tell them from interactive sessions.
- R5. The driver never runs a session with permission checks bypassed; an unattended session denies a call that would prompt instead of waiting on it.
- R6. The driver records each iteration's outcome and the final stop reason where the maintainer reads them: a run log and the driver's exit code.
- R13. An unattended session waits on CI, the hosted review and peer-review rounds through the heartbeat contract any interactive session follows, and the driver closes it only after a turn has ended after its handoff.
- R14. Every driver session can be watched and steered like any chat: it runs in its own window under the name `<run>-NN`, pinned on both `--name` and `--remote-control`, and the driver leaves it open on every stop except `continue`.
- R15. Before a driver session executes or delegates any task, it picks the compound-engineering skill or command that fits the goal (`ce-work`, `ce-debug`, `ce-plan`, `ce-code-review` and others), plus the ATDD skills where tests are involved. It invokes that skill as the first action of the task, right after the heartbeat setup, run as written or adapted for the task, and leaves that workflow only when the workflow would harm the task. Its handoff records the choice and the reason in a `route` field, and a missing or malformed `route` stops the run.

**Hand over before compaction**

- R7. Before any hook builds on it, a falsifying check proves that the context size can be read from the transcript's `usage` fields and that the wrap-up threshold sits below every compaction observed on the installed Claude Code version.
- R8. When context usage first crosses the wrap-up threshold, a PostToolUse hook tells the agent, once per session, to wrap up: reach the nearest green checkpoint, make the ce-compound judgment, write a handoff and stop. An interactive session also starts the driver, detached, on that handoff before it stops, and names the driver's run log in its last message. An unattended session skips that step, because its own driver continues from the handoff and a session starts no second driver. Neither asks the maintainer.
- R9. A PreCompact hook writes a state snapshot that the compacted session, or the next session, can find.

**Compaction rule**

- R10. After compaction, an interactive session continues delivery when the maintainer has explicitly asked it to, and otherwise asks whether to continue or hand over; it never refuses outright. A turn fired by a heartbeat cron before any such request hands over and stops; the maintainer's explicit request covers the rest of that session, its heartbeat-fired turns included. An unattended session writes its `driver_next` handoff and stops.
- R11. The rule reads the same in `AGENTS.md`, `docs/engineering/practices.md` § Session cadence (the Mid-unit abort bullet and its **Test** paragraph) and the session-start hook, and cites the maintainer's ruling of 2026-12-04.
- R12. A session that continues after compaction still earns both review receipts for each head before any push, and the hook still sweeps a heartbeat armed before the compaction.

### Key Decisions

- **Ask instead of refusing after compaction; unattended runs still hand over.** Maintainer ruling, 2026-12-04: the hard refusal was too rigid for interactive work, but nobody can answer the question in an unattended run. Governs R10, R11, R12.
- **Visible interactive sessions, not headless `-p`.** Maintainer requirement, 2026-12-04: every continuation session must be watchable and steerable through Remote Control, which `-p` does not support. An interactive session never exits by itself, so the completion signal becomes the handoff plus a later turn end. Governs R1, R13, R14.
- **A fresh process per iteration, not a loop inside one session.** The point is a clean context each time. The installed `ralph-loop` plugin re-feeds one prompt through a Stop hook inside the same session, so its context keeps growing. Governs R1.
- **Every session wraps up the same way, and none asks.** Maintainer design change, 2026-12-04, recorded in `docs/handoffs/2026-12-04-session-driver-plan-merged.md`: "A chat continuing without me until the desired outcome is accomplished is the whole point of this driver." It replaces R8's first reading, in which an interactive session asked the maintainer whether to continue. U3's ask-after-compaction stays as the backstop for a compaction the wrap-up missed. Governs R8.
- **Every driver session routes its task through a compound-engineering skill.** Maintainer ruling, 2026-12-05, recorded in `docs/handoffs/2026-12-05-session-driver-u1-merged.md`: the first r15 run took a plain-text prompt, skipped the checks the skills carry, and was redone through `ce-work`. The CE and ATDD workflow is the default, and the session leaves it only when it would harm the task, with the reason recorded. Governs R15.
- **The wrap-up fires below the lowest observed compaction, not at 70% of the window.** The handover asked for about 70%. Measured on this machine, 28 of 185 compactions were precomputed ones that fired between 203,400 and 280,000 tokens, under 70% of the 400K default window, so a 70% trigger would miss about one compaction in seven. The intent, handing over before compaction, decides. Governs R7, R8.

### Scope Boundaries

- The review gate, the receipts, the one-merge-per-session rule and the heartbeat contract for uncompacted interactive sessions do not change.
- No file under `src/` changes, and no ranked-defect file is touched.
- Considered and not built:
  - A per-iteration spending cap: the wall-clock limit and the iteration cap bound a run. Build one if a real run overspends.
  - A clean-tree check between iterations: each session reads git state itself (the contract's step 1), and the untracked peer reports in `docs/handoffs/` would trip it on every run. Build it if a session is seen acting on a stale tree.
  - Blocking auto-compaction from the PreCompact hook: the docs say blocking a compaction forced by the context limit fails the request, so it trades a degraded context for a dead session.
  - A settable permission mode: R5 holds with the mode hard-coded, and changing it is a one-line edit.

### Deferred to Follow-Up Work

- The r15 P2 backlog entry from the origin handover: its own docs PR once PR 2 has merged.
- `docs/backlogs/backlog.md` "Mechanize the session-cadence guard": driver runs now get one session per process, but interactive sessions stay unmechanized, so the entry stays open. Narrow it once U1 has run for real.

### Sources

- Origin: `docs/handoffs/2026-12-04-tasknotes-5-1-1-merged.md`, § Priority order.
- `scripts/session-start-context.mjs` and `test/unit/sessionStartHook.test.ts`: the hook this plan extends, and its test through the real settings file. `compactedContract` today emits the read steps only, not the push, merge and receipt steps.
- `.claude/settings.json`: how the SessionStart hook is registered.
- `docs/backlogs/backlog.md`: "P2 — The heartbeat contract is prose an agent follows, not a mechanism" and the PR #484 design finding ("Do not extend the prose further first").
- `docs/solutions/workflow-issues/run-behavior-neutral-refactoring-as-releasable-reviewed-slices.md`: a timeout never becomes approval.
- `docs/solutions/tooling-decisions/orchestrate-existing-tool-over-rebuilding.md`: why `ralph-loop` and the `loop`/`schedule` skills were checked first.
- `docs/solutions/best-practices/a-test-name-is-a-claim-verify-the-mutation.md`: string pins are tripwires, not proof.
- Claude Code docs:
  - `hooks.md`: PostToolUse `additionalContext`, PreCompact input and output, SessionStart sources, the transcript written asynchronously.
  - `headless.md` (read for the superseded `-p` design): what keeps a `-p` run open after its turn (background commands, subagents, Monitor watches, self-paced `/loop` wakeups), `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` for subagents and Monitor, `--permission-prompts none`.
  - `tools-reference.md` (likewise): background Bash commands in a text-prompt `-p` run get a 10-minute time limit, and `BASH_DEFAULT_TIMEOUT_MS` above 600000 replaces it.
  - `scheduled-tasks.md`: cron tasks fire only while Claude Code is running and idle; `CLAUDE_CODE_DISABLE_CRON`.
  - `model-config.md`: the auto-compact window, default 400K on 1M models, compacting near 367K.
  - `sessions.md`: the transcript entry format is internal and changes between versions.
  - `permission-modes.md`: auto mode falls back to prompting after three classifier blocks in a row or twenty in total, thresholds not configurable; `dontAsk` never prompts and honours `permissions.allow`. `cli-reference.md`: `--name` and `--remote-control`.
- The driver spike, 2026-12-04, recorded in `docs/handoffs/2026-12-04-session-driver-plan-merged.md`: visible sessions in the repo folder ran hands-free, appeared in `/resume` and on mobile, and one wrote its handoff before its last action.
- Measured on this machine, 2026-12-04: on five compactions, the usage sum before each came within 0.2–2.7% of `compactMetadata.preTokens`. Of 185 compactions, 104 carried `compactMetadata.precomputed: true`, with a minimum `preTokens` of 203,400; the non-precomputed auto compactions on 2.1.334 fired at 367K.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **The driver is one Node script, `scripts/session-driver.mjs`, that exports its pure functions and runs only when invoked directly.** This mirrors `scripts/session-start-context.mjs`. Node, not bash, because a bash-syntax hook silently does nothing under a PowerShell-only install (backlog P3, PR #484). The script is built rather than reused: `ralph-loop` keeps one growing context, and the `loop` and `schedule` skills run inside a session or in the cloud.
- KTD2. **The driver names, in each iteration's prompt, the exact path the session writes its handoff to; the next iteration reads that path and nothing else.** The first iteration takes an explicit input handoff path, which any `ce-handoff/v1` file satisfies, a chat's own included, or assigned work, which the driver writes to `docs/handoffs/<YYYY-MM-DD-HHMMSS>-<run>-00.md`. The output path is `docs/handoffs/<YYYY-MM-DD-HHMMSS>-<run>-NN.md`, unique per run and iteration. A file there counts as the iteration's handoff only when it was modified after the iteration started and its frontmatter has `schema: ce-handoff/v1`; whether its `driver_next` is valid is KTD3's question, not selection's. Naming the path, rather than taking the newest handoff in the folder, means a handoff written meanwhile by another session in the same checkout can never stop or steer the run.
- KTD3. **The stop decision is one pure function over the iteration's observed facts.** It returns `continue` or a named stop reason:

  | Observed | Decision |
  |---|---|
  | wall-clock limit hit before the session completed | stop: `iteration-timeout` |
  | the remote `origin/main` read failed, timed out or printed nothing | stop: `remote-unreadable` |
  | the session's process ended before it completed | stop: `session-failed` |
  | the file at the named path is not a `ce-handoff/v1` handoff (a session that writes nothing there runs to `iteration-timeout`) | stop: `no-new-handoff` |
  | `driver_next`, `compound` or `route` missing or malformed | stop: `invalid-handoff` |
  | `driver_next: done` | stop: `done` |
  | `driver_next: needs-maintainer` | stop: `needs-maintainer` |
  | iteration cap reached | stop: `iteration-cap` |
  | `origin/main` unchanged across the last K iterations | stop: `no-progress` |
  | otherwise | `continue` |
  | after `continue`: a process of the closed session's tree still runs after a settle and a second kill | stop: `orphan-processes` |

  Rows are checked top to bottom. The driver reads `origin/main` from the remote itself (`git ls-remote origin refs/heads/main`) before the first iteration and after each one, because `gh pr merge` does not move the local `origin/main` ref and a stale ref would stop a productive run. Each read runs under its own 60-second timeout, so a stalled remote ends the run with a logged reason instead of hanging outside the iteration's watchdog, and `git ls-remote` exits 0 with no output when the ref is missing, so an empty reading counts as unreadable too. A session is complete only when its handoff exists at the named path, was written after the iteration started, and a Stop-hook turn-ended marker is newer than it; a session can write its handoff before its last action, as the spike measured. Until then the wall-clock limit decides, and a session that never completes is left open, not killed. Defaults: an iteration cap of 8, K of 3 and a wall-clock limit of 4 hours, the landing cadence's re-slice trigger. All three can be set by flag. K is 3, not 1, because a mid-unit abort legitimately hands over without a merge. The `no-progress` row exists because a cap alone does not bound a loop that keeps saying `continue` without landing anything. `origin/main` is shared, so the maintainer's own merges during a run can mask a stall; the iteration cap bounds that case, and the run log shows which iterations merged nothing.
- KTD4. **Each iteration launches `claude --name <run>-NN --remote-control <run>-NN --permission-mode dontAsk --settings .claude/session-driver.settings.json "<prompt>"` in a new console window through PowerShell's `Start-Process`, in the repo folder.** A detached Node spawn on Windows gets no console at all, measured 2026-12-05. The same string on both name flags pins it in the terminal title, the desktop `/resume` list and the mobile app, measured 2026-12-04. `dontAsk` replaces `auto`, because auto mode falls back to prompting after repeated classifier blocks, and a prompt nobody answers stalls the run; `dontAsk` never prompts, and the allowlist in that settings file, approved by the maintainer on 2026-12-05, names what a driver session may do. The child environment drops every variable matching `^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_AGENT_SDK|CLAUDE_PID$|CLAUDE_EFFORT$)`, which in the spike turned transcript saving off and hid the children from `/resume`, and carries:
  - `TNG_UNATTENDED=1` (KTD5).
  - `TNG_HANDOFF_PATH=<the iteration's output path>` (KTD2), so the path survives a compaction that drops the prompt: the session-start hook prints it in both unattended contracts.
  - `TNG_TURN_MARKER=<a per-iteration path>`, which the repo Stop hook `scripts/turn-ended-marker.mjs` writes at every turn end (KTD3's completion signal). Hooks inherit the session's environment, so outside a driver run the hook finds no path and does nothing.
  On `continue` the driver kills the session's process tree, reads the process table again after a settle, and stops with `orphan-processes` if a process of that tree survives a second kill. The run log records each iteration's observations, decision and duration (R6). `--detach` re-spawns the driver and exits at once, so a session that is handing over can start the driver on its own handoff, and the driver outlives it.
- KTD5. **The unattended mark is the environment variable `TNG_UNATTENDED=1`, read through one exported predicate in `scripts/session-start-context.mjs`.** The docs name no hook field that tells a driver session or a `-p` run from a chat. Unset or empty means interactive. Any other value except `0` means unattended, so a malformed mark gets the stricter hand-over contract. The predicate chooses which contract the hook emits. That choice is unit-tested as behavior. The contract's strings are pinned only as tripwires, per the PR #484 finding. Because no hook field identifies a `-p` run, the mark is the only signal: a `claude -p` run started outside the driver must set `TNG_UNATTENDED=1` itself, and `docs/engineering/session-driver.md` says so. Without it, such a run gets the interactive contract after compaction, asks, and ends its turn having delivered nothing. That failure is safe, and the hand-over rule's intent, no delivery from a degraded context, still holds.
- KTD6. **Context usage is the last main-chain assistant entry's `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`, read from the transcript's tail.** The hook reads the last 256 KiB and reads further back in chunks only when that tail holds no assistant entry, because PostToolUse fires on every tool call and transcripts reach tens of megabytes. The docs say the transcript is written asynchronously, so a reading can lag one entry; at a threshold with margin that costs at most one tool call. It lives in a new module, `scripts/context-usage.mjs`. The forward compaction scan in `session-start-context.mjs` answers a different question (any compaction ever), so a separate reader is not a second mechanism for one job (principle 4). An unreadable or usage-free transcript yields no reading, and the hook then injects nothing; the PreCompact snapshot is the backstop.
- KTD7. **The wrap-up threshold is 180,000 tokens by default, an absolute count rather than a share of the window.** It sits about 10% under the lowest compaction this machine has recorded (203,400, a precomputed compaction), because precomputed compactions fire well below any fixed share of the window (Key Decisions). `TNG_WRAPUP_TOKENS` overrides it. When `CLAUDE_CODE_AUTO_COMPACT_WINDOW` is set and no override is, the threshold is the smaller of 180,000 and 45% of that window (180,000 is 45% of the default 400K), because a smaller window compacts sooner and the probe measured only the window its corpus ran under. KTD9's probe is what keeps the number honest: it fails when the installed version has compacted before the hook was certain to have seen a reading at or above it.
- KTD8. **The wrap-up message is injected once per session.** A marker file named by `session_id` under the OS temp directory records that it fired. The hook creates it with an exclusive create (`fs.openSync(path, 'wx')`) and injects only when that create succeeds, so parallel tool calls crossing the threshold together inject once. The hook acts only on main-chain events: an event that carries a subagent `agent_id` is ignored before the marker create, so a subagent's tool call can never consume the main session's only wrap-up. A message on every later tool call would spend the context it exists to save.
- KTD9. **The falsifying check for R7 is a calibration probe, `scripts/context-usage-calibration.mjs`, run against this machine's real transcripts.** It reads every `compact_boundary` entry and does two checks:
  - It pairs each `compactMetadata.preTokens` with the KTD6 usage sum of the last main-chain assistant entry before it, and fails when any pair differs by more than 5% or no pair exists.
  - It reports each compaction's version, trigger, `precomputed` flag, `preTokens` and the last two usage readings before it. For every automatic compaction on the installed Claude Code version, it fails when the second-to-last reading before it is below the configured threshold. KTD6 allows the hook's view to lag one entry behind the transcript, so the second-to-last reading is the latest one the hook is certain to have seen; below the threshold, the hook may never have fired before that compaction. Manual `/compact` compactions are reported but not judged. It also fails when the installed version has no recorded automatic compaction at all. An unsampled version is unmeasured, not safe: after an upgrade, U5 waits until one ordinary long session on the new version has compacted.
  Its pure core is unit-tested on a fixture, and its real output goes in PR 3's body. A fixture alone proves only that the parser agrees with itself; the oracle is the harness's own `preTokens`.
- KTD10. **The PreCompact hook writes `docs/handoffs/<YYYY-MM-DD-HHMM>-precompact-<session-prefix>.md` and prints one line naming that path.** The file holds the trigger, branch, HEAD, `git status -sb` and the receipt check's output, under frontmatter `kind: precompact-snapshot`. It carries no `schema: ce-handoff/v1`, so the driver never selects it. The docs say a PreCompact hook's stdout becomes instructions for the compaction summary, so printing the path carries it into the compacted context. The hook always exits 0, because a nonzero exit blocks compaction (Scope Boundaries).
- KTD11. **The new hooks are registered in `.claude/settings.json` with the SessionStart hook's command form, `node "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}/scripts/<name>.mjs"`.** That form is already proven through the real settings file by `test/unit/sessionStartHook.test.ts`. PostToolUse uses the `*` matcher. The form is bash syntax: under a PowerShell-only install `${VAR:-$(...)}` does not expand and the new hooks, like the SessionStart hook, silently do nothing. That gap is the open backlog entry on the SessionStart command form, and its fix covers every hook registered this way at once; this plan neither fixes nor widens the class beyond adding two members to it, and U5's PR names both in that entry.
- KTD12. **PR 1 also carries the origin handover commits `330b83c3` and `0e341e2b`.** Cohesion reason: the handover is this plan's origin document, both commits are docs-only, and a separate PR for them would only repeat the review gate.
- KTD13. **The routing step lives in the driver's prompt and in the driver section of the session-start contract, and the handoff's `route` field makes it checkable.**
  - **Why the session invokes the skill, not the driver.** A slash command runs only when it is the prompt itself, and text inside a handoff is only read. Only the session reads the work, so the driver cannot pick the skill. The prompt therefore tells the session to invoke the fitting skill through its Skill tool as the first action of the task. The `Skill` tool is already on the driver allowlist (KTD4).
  - **The field's three forms:**
    - `canonical <skill> <reason>`: the skill runs as written;
    - `adapted <skill> <adaptation and reason>`: the skill runs with stated adaptations for this task;
    - `plain <reason>`: the workflow would harm the task.
  - **What the driver checks.** `<skill>` is one token naming whatever was invoked; several skills are joined with `+`. The driver checks the form, never the skill name, because a list of accepted skills would be a hand-kept list that every new skill must edit.
  - **What a bad field does.** A missing or malformed `route` is `invalid-handoff` (KTD3). An unattended session whose context was compacted records the route it took before the compaction, as its summary carries it.
- KTD14. **PR 3 lands U2 and U4 together.** Cohesion reason: the maintainer directed, on 2026-12-05, that the routing ruling be carried into the next driver unit's PR with the plan updated before building. Neither unit touches the other's files, so each stays reviewable on its own diff.

### High-Level Technical Design

The driver loop and where each hook acts:

```mermaid
flowchart TD
  start([maintainer or a handing-over chat: driver --handoff path or --assign work]) --> launch
  launch["launch a visible session named run-NN<br/>TNG_UNATTENDED=1, prompt names the handoff"] --> session
  subgraph session [one session]
    ss[SessionStart hook: contract by mark and compaction] --> work[one unit of work; waits run as background commands]
    work --> wrap{PostToolUse: usage past threshold?}
    wrap -- once --> handoff[write handoff with driver_next]
    work --> pc[PreCompact hook: snapshot + path into summary]
    pc --> compacted[compacted, unattended: write handoff, stop]
    compacted --> handoff
    work --> handoff
  end
  session --> observe["observe: handoff at the named path and a later turn end,<br/>timeout, process exit, remote origin/main"]
  observe --> decide{stop decision KTD3}
  decide -- continue: close the session --> launch
  decide -- stop reason --> done([run log + exit code, session left open])
```

The session-start contract each session receives (KTD5):

| Compacted? | Unattended? | Contract |
|---|---|---|
| no | no | delivery contract, unchanged |
| no | yes | the delivery contract, heartbeat included (an interactive session's crons fire while it is idle), plus the driver section: where the handoff goes, its fields, written last, after the ce-compound judgment (U1), and the routing step (U4) |
| yes | yes | sweep heartbeats, read state, write the `driver_next` handoff, stop (U1) |
| yes | no | sweep heartbeats, read state, continue if the maintainer explicitly asked, otherwise ask; the delivery steps apply only after an explicit request (U3) |

### Assumptions

- `--permission-mode dontAsk` with `.claude/session-driver.settings.json` lets a session do this repo's work. A denied call stays denied, and the session hands over with `needs-maintainer`. The first real run (the r15 backlog PR) is where the allowlist's reach is observed.
- A Stop hook fires at the end of a turn woken by a background command's completion. The docs are silent on it; U1's smoke run observes it.
- Whether a precomputed compaction fires the PreCompact hook is undocumented. U5's integration check observes it on the next precomputed compaction; until then, KTD7's margin is what keeps the wrap-up ahead of it.

### Risks

| Risk | Mitigation |
|---|---|
| The transcript's `usage` shape and the `compactMetadata` fields are internal and change between versions. | KTD9's probe is re-runnable after any upgrade. An unreadable shape yields no reading rather than a wrong one (KTD6). |
| A future version compacts lower than 203,400 tokens. | KTD9's probe fails on it; re-run it after each Claude Code upgrade, and before trusting a long run. |
| The allowlist misses a command a session needs, so iterations end in `needs-maintainer` or without a merge. The auto-mode classifier, which the driver does not use, denied `git commit` twice in the session that wrote this plan. | The session hands over with `needs-maintainer`; the `no-progress` stop ends the run after K iterations. The first real run (the r15 backlog PR) is where this is observed. |
| A session blocks on something nobody answers and sits in an open window. | The wall-clock limit stops the run with `iteration-timeout` and leaves the window open, where the maintainer can answer through Remote Control. |
| A run makes no progress yet keeps saying `continue`. | The `no-progress` stop on `origin/main` (KTD3). |
| The wrap-up misses a compaction: a text-only turn fires no PostToolUse, and `/autocompact` shrinks the window without setting an environment variable. | The PreCompact snapshot is the backstop (KTD10). U5 reports from real transcripts how many automatic compactions had no successful tool call between crossing the threshold and compacting. |
| A Node process starting on every tool call adds latency. | The tail read (KTD6); U5 measures the hook's wall time on a large real transcript. |

---

## Implementation Units

### PR 2: the driver

Waits on: PR 1 (the plan PR), merge order only.

### U1. Session driver with a pure stop decision

**Goal:** A maintainer, or a chat that is handing over, can start the driver on a handoff or on assigned work and walk away; it runs fresh, visible sessions until KTD3 says stop, then reports why and leaves the last session open.

**Requirements:** R1, R2, R3, R4, R5, R6, R13, R14, and R10's unattended branch.

**Dependencies:** None.

**Files:**
- `scripts/session-driver.mjs` (new)
- `scripts/turn-ended-marker.mjs` (new: the Stop hook that records KTD3's completion signal)
- `scripts/session-start-context.mjs` (the unattended predicate, KTD5; the driver section of the uncompacted contract; the unattended compacted contract's handoff)
- `.claude/settings.json` (register the Stop hook in KTD11's command form)
- `.claude/session-driver.settings.json` (new: the allowlist driver sessions run under, KTD4)
- `test/unit/sessionDriver.test.ts` (new)
- `test/unit/sessionStartHook.test.ts` (predicate and unattended-contract cases)
- `docs/engineering/session-driver.md` (new: how to start a run, the flags, the stop reasons, how to read the log)
- `package.json` (a script entry for the driver)

**Approach:**
1. Pure functions: frontmatter parsing of `schema`, `driver_next` and `compound`, handoff reading (KTD2), the completion check and the stop decision (KTD3), session naming, the child's arguments, environment and prompt (KTD4), the first handoff for assigned work, flag parsing and the process-tree checks, each taking its inputs as data.
2. The direct-run shell reads the remote `origin/main` (KTD3), launches each session in its own window, polls for completion, process exit or the wall-clock limit, closes the session on `continue` and checks for survivors, appends one JSON line per event to a run log under `docs/handoffs/` (untracked, beside the handoffs it names), and exits with a code per stop reason. `--detach` re-spawns the driver outside the caller's process tree.
3. The prompt names the input and output paths, says not to load the ce-handoff skill, names the handoff's three fields, says to write it last, and says nobody answers questions.
4. The uncompacted unattended contract is the delivery contract, heartbeat included, plus a driver section: where the handoff goes (`TNG_HANDOFF_PATH`), its fields, that it is written last, that the ce-compound judgment comes first (run it before a merge, record the candidate as deferred mid-unit), and that the session starts no other driver.
5. The unattended compacted contract keeps today's sweep and state read, says to stop the session's own in-flight background commands first, so none can stamp a receipt or take another turn after the handoff, and says to write the handoff to `TNG_HANDOFF_PATH`, its `compound` deferred or skipped, before stopping (R10). The hook runs again after a compaction, so the path reaches the compacted context from the environment, not from the summary. When the mark is set but the path is not, both unattended contracts say to write the handoff under `docs/handoffs/` with `driver_next: needs-maintainer` and stop.

**Execution note:** Test-first for the pure functions and the contract selection. The direct-run shell gets one smoke run, not unit tests: its only logic is the calls into the tested core.

**Patterns to follow:** `scripts/session-start-context.mjs` (exported pure functions, an `isDirectRun` guard, fail-closed parsing) and its test's AAA layout.

**Test scenarios:**
- `driver_next: done` yields stop `done`; `driver_next: needs-maintainer` yields `needs-maintainer`.
- `driver_next: continue` under the cap, with `origin/main` moved, yields `continue`.
- `driver_next` absent, empty or `maybe` on a `ce-handoff/v1` handoff yields `invalid-handoff`, not `no-new-handoff`.
- `compound` absent, empty, of an unknown kind, or a kind without its detail yields `invalid-handoff`; `ran <path>`, `skipped <reason>` and `deferred <candidate>` pass.
- A session whose process ended before it completed yields `session-failed`, even when its handoff says `continue`.
- A session that did not complete within the limit yields `iteration-timeout`, checked first.
- No handoff written at the named path during the iteration yields `no-new-handoff`, even when an older one is there.
- `continue` on the eighth iteration with the default cap yields `iteration-cap`.
- `origin/main` unchanged across three `continue` iterations yields `no-progress`; unchanged across two yields `continue`. The decision compares the remote readings the driver took, never a local ref.
- A failed, timed-out or empty remote read yields `remote-unreadable`, checked before the handoff rows.
- Completion: a handoff with no later turn end, a turn end with no handoff, or a handoff from before the iteration started is not complete; a turn end after the handoff is.
- Selection reads only the named path; frontmatter that never closes, or none at all, is not a handoff; quoted values and CRLF line endings read.
- Iteration 3 of run `driver-spike-repo` is named `driver-spike-repo-03`, on both name flags.
- Output paths, turn markers and run logs are unique across iterations and runs.
- The child environment drops every inherited session variable the pattern names, keeps look-alikes it does not name, and carries `TNG_UNATTENDED=1`, `TNG_HANDOFF_PATH` and `TNG_TURN_MARKER`.
- The argument list carries both name flags, `--permission-mode dontAsk` and the settings file, and none of `-p`, `bypassPermissions` or `--dangerously-skip-permissions`. An argument carrying a character the argument line cannot pass is refused, and the prompt carries none.
- `--assign` work becomes a first `ce-handoff/v1` handoff; a chat's own handoff without `driver_next` is a valid first input.
- Flags: exactly one of `--handoff` and `--assign`; defaults of 8, 3 and 240 minutes; a cap above 99 is refused.
- The process tree is the launched process and everything below it, nothing beside it; a survivor is matched by PID and creation time, so a reused PID is not one.
- Exit codes: 0 only for `done`, and a distinct code for every other stop reason.
- The Stop hook, through the real settings file: it writes the marker the driver named, and exits cleanly and silently without one.
- The unattended predicate: unset, empty and `0` are interactive; `1` and `yes` are unattended.
- Uncompacted and unattended: the heartbeat and the delivery steps stay, plus the driver section with the path, the three fields, "written last", the ce-compound judgment and no second driver.
- Compacted and unattended: the contract sweeps HEARTBEAT jobs, arms nothing, names no delivery command, and stops the session's own background commands before it names the handoff path.
- Mark set and path unset, compacted or not: the contract says to stop with `needs-maintainer`. No mark: no driver section.

**Verification:** The unit tests pass. One smoke run, launched with `--detach` from a throwaway `claude -p` session that then exits, with an iteration cap of 2 and `--assign` work. The first session starts a background command that runs longer than 10 minutes, ends its turn while it runs, and, once woken, writes a `continue` handoff naming a marker word. The second session must quote that word, which proves it read iteration 1's output path, and then write `done`. The driver must outlive the session that launched it, must not close the first session while its background command runs, must close it after the handoff with no survivors, and must stop with `done`, leaving the second session open. Its log lines go in PR 2's body.

### PR 3: the calibration probe and skill routing

Waits on: PR 2, needed before this group starts (U4 changes U1's prompt, contract and stop decision). KTD14 gives the cohesion reason for two units in one PR.

### U2. Calibration probe

**Goal:** Whether the wrap-up hook can fire ahead of compaction is measured on this machine's real transcripts before any hook is built on it.

**Requirements:** R7.

**Dependencies:** U1.

**Files:**
- `scripts/context-usage.mjs` (new: one entry's usage sum, the main-chain test, and the wrap-up threshold, KTD6, KTD7)
- `scripts/context-usage-calibration.mjs` (new: the probe, KTD9)
- `test/unit/contextUsage.test.ts` (new)

**Approach:**
1. The pure core turns each transcript's lines into one row per `compact_boundary`: version, trigger, `precomputed`, `preTokens` and the last two main-chain usage readings before it. It also judges the rows against the installed version and the threshold, as KTD9 states.
2. The direct-run shell walks this machine's transcript folders, reads the installed version from `claude --version`, prints every row and the verdict, and exits nonzero on a failure.
3. Run it, and paste its output into PR 3's body whatever the verdict.

**Execution note:** Test-first on the pure core. The probe's run on real transcripts is the unit's evidence. A fixture alone proves only that the parser agrees with itself.

**Patterns to follow:** `scripts/session-start-context.mjs` (exported pure functions, an `isDirectRun` guard, fail-closed line handling) and its test's AAA layout.

**Test scenarios:**
- The usage sum of a main-chain assistant entry with known `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens` equals their total; a sidechain entry, a non-assistant entry and an entry without usage yield no reading.
- The calibration core pairs each boundary with the last main-chain usage before it, and reports a 6% divergence as a failure and 2% as a pass.
- A later sidechain assistant entry before a boundary is ignored in favor of the main-chain one.
- A line that does not parse is skipped, not read.
- The calibration core reports a failure when the fixture has no boundary.
- The calibration core fails on an automatic compaction on the installed version whose last two readings before it were 176,000 and 177,000, even though its `preTokens` is 185,000, above the threshold.
- The calibration core fails when the last reading before an automatic compaction is 199,000 but the one before it is 179,000.
- The calibration core passes when that compaction is on an older version and the installed version has an automatic compaction whose second-to-last reading reached the threshold.
- A manual compaction at 100,000 on the installed version is reported and does not fail the check.
- The calibration core fails when the installed version has no automatic compaction in the corpus, even when every older pair agrees.
- The threshold is 180,000 with no override, and `TNG_WRAPUP_TOKENS=150000` makes it 150,000.
- `CLAUDE_CODE_AUTO_COMPACT_WINDOW=100000` with no override makes the threshold 45,000; with `TNG_WRAPUP_TOKENS` also set, the override wins.

**Verification:** The unit tests pass. The probe has run against this machine's transcripts, and its output is in PR 3's body. A failing verdict does not block PR 3: it blocks U5, which waits on a passing one.

**Measured while planning this unit, 2026-12-05** (an exploratory scan, which the probe's own run replaces in PR 3's body):
- The installed version is 2.1.337, and the corpus holds no compaction on it. The newest compactions are on 2.1.336. By KTD9 the probe fails until an ordinary long session on 2.1.337 compacts.
- 194 boundaries, 4 of them on subagent transcripts. Four main-chain pairs differ by more than 5%, from 7.4% to 10.1%. All four are near the old 1M window, on 2.1.310 and 2.1.314. In each, the reading is the lower one, and 300–735 KB of user and attachment entries follow the last assistant entry. So the gap is context added after the reading, not a misread.
- No automatic compaction on any version had a second-to-last reading below 180,000.

### U4. Route every driver session through the fitting skill

**Goal:** A driver session enters its work through the compound-engineering or ATDD skill that fits it, as the maintainer works, and the run stops when a session does not say which skill it used and why.

**Requirements:** R15, and R2's handoff fields.

**Dependencies:** U1.

**Files:**
- `scripts/session-driver.mjs` (the prompt's routing step; the `route` field read with the others; the stop decision)
- `scripts/session-start-context.mjs` (the routing step in the driver section; the `route` field in both unattended contracts)
- `test/unit/sessionDriver.test.ts`
- `test/unit/sessionStartHook.test.ts`
- `docs/engineering/session-driver.md` (the routing step and the field)

**Approach:**
1. Add the field's forms beside `COMPOUND_FORMS`, where the driver and the hook already share the handoff vocabulary (KTD13).
2. The driver reads `route` with `driver_next` and `compound`. A missing or malformed one is `invalid-handoff`.
3. The prompt tells the session to pick the fitting skill before it executes or delegates anything, to invoke it through its Skill tool as the first action of the task, and to record the choice and the reason in `route`.
4. The driver section of the uncompacted unattended contract carries the same step, because the prompt can be lost to a compaction while the hook output returns with every session start. The handoff instructions that both unattended contracts share name the field.

**Execution note:** Test-first: the stop-decision and contract cases fail before the code changes.

**Patterns to follow:** `COMPOUND_FORMS`, `parseCompound` and the `compound` cases in `test/unit/sessionDriver.test.ts`.

**Test scenarios:**
- A `route` that is absent, empty, of an unknown kind, or `canonical` or `adapted` without both a skill and a reason, or `plain` without a reason, yields `invalid-handoff`.
- `canonical ce-work <reason>`, `adapted ce-debug+atdd-build <adaptation and reason>` and `plain <reason>` pass.
- `readIterationHandoff` returns the parsed route beside `driver_next` and `compound`.
- The prompt tells the session to invoke the fitting skill as the first action of the task, names the field and its three forms, and still passes onto the argument line unchanged.
- Uncompacted and unattended: the driver section carries the routing step and the field. Compacted and unattended: the handoff instructions name the field. No mark: no routing step.

**Verification:** The unit tests pass. The first real driver run after this PR shows the session's first task action, after the heartbeat setup, is a Skill call, and the PR that records that run quotes its `route`.

### PR 4: the compaction rule

Waits on: PR 2, needed before this group starts (it uses the U1 predicate). Merge order only against PR 3: U4 and U3 both edit the session-start contract and its test, so whichever lands second rebases on the first.

### U3. Ask instead of refusing after compaction

**Goal:** A compacted interactive session asks the maintainer, or continues on their explicit request, and a compacted driver session still hands over and stops.

**Requirements:** R10, R11, R12.

**Dependencies:** U1.

**Files:**
- `test/unit/sessionStartHook.test.ts`
- `scripts/session-start-context.mjs` (`compactedContract` and its selection)
- `AGENTS.md` (the session-cadence sentence in "How we work")
- `docs/engineering/practices.md` (§ Session cadence: the Mid-unit abort bullet and the **Test** paragraph)

**Approach:**
1. Update the tests first and watch them fail.
2. Add the interactive compacted variant, selected by the U1 predicate (KTD5); the unattended variant stays as U1 left it. The interactive variant:
   - keeps the HEARTBEAT sweep and the state read;
   - replaces "delivery work stops here" with: continue once the maintainer has explicitly asked to after the compaction, a request that holds for the rest of the session however many messages follow it, otherwise ask whether to continue or hand over;
   - says a heartbeat-fired turn before such a request hands over and stops;
   - tells the session, when the maintainer gives that request, to record it in a marker named by `session_id` under the OS temp directory. The hook runs again on every compaction and reads `session_id` from its event, so a later compaction in the same session finds the marker and emits the after-request form directly, instead of trusting a summary that may have dropped the request;
   - carries `deliverySteps` and the peer-wrapper failure-mode text under a heading that applies them only after an explicit request, together with arming one fresh heartbeat, because the hook's output is fixed at session start and a compaction summary is the context this rule distrusts.
3. Make the same rule change in `AGENTS.md` and `practices.md`, each citing the maintainer's ruling of 2026-12-04. The practices change is a principle change; the ruling is its authority.

**Execution note:** Red, then green, on `test/unit/sessionStartHook.test.ts` before any prose changes. Keep the prose delta to what R10–R12 name.

**Patterns to follow:** The existing compaction cases in `test/unit/sessionStartHook.test.ts` ("emits no delivery command at all after compaction", "sweeps a heartbeat armed before the compaction").

**Test scenarios:**
- Compacted and unattended: the contract is the one U1 emits, unchanged.
- Compacted and interactive: the contract sweeps every HEARTBEAT job before anything else.
- Compacted and interactive: the contract no longer says delivery work stops, and tells the agent to ask unless the maintainer explicitly asked to continue.
- Compacted and interactive: a heartbeat-fired turn before an explicit request hands over and stops.
- Compacted and interactive: the contract states that an explicit request covers the rest of the session, not only the next message.
- Compacted and interactive: the push, merge, receipt-recording and peer-wrapper steps appear only under the heading that applies them after an explicit request, and still require both receipts per head before any push.
- Those delivery steps appear in the delivery contract, the unattended uncompacted contract and the interactive compacted contract, and never in the unattended compacted contract.
- Not compacted: both contracts are as U1 left them, the delivery contract for the interactive mark and the heartbeat-free one for the unattended mark.
- A second compaction after an explicit request: with the session's continue marker present, the contract applies the delivery steps without asking again; without it, it asks.
- A resumed session whose transcript carries a compaction, without the mark, gets the interactive compacted contract.

**Verification:** The new and existing hook tests pass. A reader of `AGENTS.md`, `practices.md` and the hook output finds one rule, stated three times, each citing the 2026-12-04 ruling.

### PR 5: hand over before compaction

Waits on: PR 3, needed before this group starts (it uses U2's reader and threshold). The hook code inside it waits on a passing run of U2's probe on the installed Claude Code version, which U5's first step re-plans and re-runs.

### U5. Wrap-up hook and PreCompact snapshot

**Goal:** Sessions hand over before compaction, and a compaction that happens anyway leaves a snapshot the next context can find.

**Requirements:** R8, R9.

**Dependencies:** U1, U2.

**Files:**
- `scripts/context-usage.mjs` (the tail reader, KTD6)
- `scripts/context-usage-calibration.mjs` (the re-planned pairing rule, if the re-plan changes it)
- `scripts/context-wrapup-hook.mjs` (new: the PostToolUse hook, KTD7, KTD8)
- `scripts/precompact-snapshot.mjs` (new: KTD10)
- `.claude/settings.json` (register both hooks, KTD11)
- `docs/backlogs/backlog.md` (name the two new hooks in the open command-form entry, KTD11)
- `test/unit/contextUsage.test.ts`
- `test/unit/contextWrapupHook.test.ts` (new)
- `test/unit/precompactSnapshot.test.ts` (new)

**Approach:**
1. Re-plan first. KTD9's 5% pairing bound fails on the four gaps U2 measured, and in each one context was added after the last reading. Decide whether the pairing judges only readings that nothing follows, or keeps 5% with another reason. Decide too whether the hook's lag is one transcript entry, as KTD6 has it, or one API response: Claude Code writes one entry per content block with the same usage, and before most compactions U2 measured the last two entries to share one `message.id`, so the second-to-last-reading rule counts readings by `message.id` if the lag is a response. Record the decisions in this plan before any hook code. Then re-run the probe on the installed version; if it fails, stop.
2. The wrap-up hook reads `transcript_path` and `session_id` from its stdin event, compares the reading with the threshold, and emits `hookSpecificOutput.additionalContext` once (KTD8).
3. Its text is the same for both marks except one step (R8). Both say: reach the nearest green checkpoint, make the ce-compound judgment, write the handoff, and stop. The interactive text adds starting the driver detached on that handoff and naming its run log, after it has run CronList and CronDelete on every job whose prompt starts with HEARTBEAT, so the idle chat's heartbeat cannot act on the branch the driver's session takes over. The unattended text says its driver continues from the handoff. Neither asks the maintainer.
4. The snapshot hook reads `trigger` from its event, writes the snapshot, prints its path and exits 0.

**Execution note:** Re-plan, then probe, then hooks. The probe's passing output is the go evidence for the rest of the unit.

**Patterns to follow:** `sessionEvent` and `transcriptCompactionState` in `scripts/session-start-context.mjs` (stdin event parsing, chunked reads, fail-closed line handling); `test/unit/sessionStartHook.test.ts` for driving a hook through the real settings file.

**Test scenarios:**
- The tail reader returns the usage sum of the last main-chain assistant entry, ignoring a later sidechain one.
- A tail with no assistant entry reads further back until it finds one.
- A transcript with no usage anywhere, or one that cannot be opened, yields no reading.
- A half-written last line is skipped, not parsed as a reading.
- Two hook processes for the same `session_id` crossing the threshold together: exactly one emits `additionalContext`.
- An event carrying a subagent `agent_id` above the threshold emits nothing and leaves no marker; the next main-chain event still emits the wrap-up.
- Below the threshold the hook emits nothing.
- The first crossing emits `additionalContext` with `hookEventName: PostToolUse`; the second call for the same `session_id` emits nothing.
- Both marks get the checkpoint, the ce-compound judgment, the handoff and the stop. Only the interactive text starts the driver detached. Neither text asks the maintainer.
- The snapshot hook writes a file without `schema: ce-handoff/v1`, which U1's selection rejects, and exits 0 even when git commands fail.
- Integration: both hooks fire through the real `.claude/settings.json` from a changed directory, as the SessionStart test does.

**Verification:** The probe passes against this machine's transcripts on the installed version, with its output pasted in PR 5's body. The unit tests pass. The wrap-up hook's wall time on the largest local transcript is recorded in the PR. Whether the next precomputed compaction fired the PreCompact hook is recorded once observed.

---

## Verification Contract

- `npm test` (full Jest) before every push, not only the new test files.
- `npm run lint` and `npm run typecheck`.
- U1: one driver smoke run as its Verification describes, with its log lines in PR 2's body.
- U2: the calibration probe's output in PR 3's body. U5: the probe's passing output and the hook's measured wall time in PR 5's body.
- No unit changes behavior that e2e observes: nothing under `src/` changes, so WDIO is not part of any unit's proof.
- Each PR: the author's ce-code-review receipt, then the cross-model peer with `--author` naming every family that authored the PR's range and `--peer` a family that did not, as practices.md § Binding to this repository requires (for a range only Claude wrote, `--author claude --peer codex`), then merge on green with zero unresolved final-gate threads.

## Definition of Done

- PRs 1–5 are merged: this plan with the two origin handover commits, then U1, U2 with U4, U3 and U5, each PR on its own.
- U1's smoke run, including its background command longer than 10 minutes, stopped by itself with a logged reason, recorded in PR 2's body.
- The calibration probe passed on the installed Claude Code version before U5's hooks were built, and that output is on record in PR 5's body.
- No file under `src/` changes, and no ranked-defect file is touched.
- No dead-end code from abandoned approaches is left in any diff.
