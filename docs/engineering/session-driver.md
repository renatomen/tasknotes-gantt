# Session driver

`scripts/session-driver.mjs` runs one Claude Code session after another, each started fresh from the previous session's hand-over, until a hand-over or the run's own limits say stop. Every session is an ordinary interactive chat in its own console window, so you can watch or take over any of them, from the terminal or through Remote Control on mobile, desktop and web.

Windows only: each session opens in a new console window through PowerShell's `Start-Process`.

## Starting a run

From the repository root:

```
npm run driver -- --assign "<the work: a plan path, a task or a goal>"
npm run driver -- --handoff docs/handoffs/<a hand-over>.md
```

`--assign` writes the work into a first hand-over (`docs/handoffs/<stamp>-<run>-00.md`) and starts from it. `--handoff` starts from any `ce-handoff/v1` file, including one a chat wrote outside the driver, which carries no `driver_next`.

| Flag | Default | Meaning |
|---|---|---|
| `--name <run>` | a slug of the work or the hand-over's file name | the run name; session N is `<run>-NN` |
| `--max-iterations <n>` | 8 | stop with `iteration-cap` after this many sessions (1 to 99) |
| `--no-progress-window <k>` | 3 | stop with `no-progress` when the remote `main` has not moved across `k` sessions |
| `--timeout-minutes <m>` | 240 | stop with `iteration-timeout` when a session has not completed in this time |
| `--detach` | off | return at once and leave the driver running outside the calling session |

A session that is about to stop can start the driver on its own hand-over with `--detach`: the launching process exits immediately, so the driver is in no session's process tree and outlives the chat that started it.

## What each session gets

- **A name.** `--name <run>-NN` and `--remote-control <run>-NN` carry the same string, which pins it in the terminal title, the desktop `/resume` list and the mobile app.
- **A clean environment.** Every variable matching `^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_AGENT_SDK|CLAUDE_PID$|CLAUDE_EFFORT$)` is removed. Inherited from a launching Claude Code session, those turn transcript saving off and tag the child with the parent's entrypoint, which hides it from `/resume`.
- **Its paths.** `TNG_UNATTENDED=1`, `TNG_HANDOFF_PATH` (where its hand-over goes) and `TNG_TURN_MARKER` (where the Stop hook records each turn end). The session-start hook prints the hand-over path again after a compaction, because the prompt may not survive the summary.
- **Auto mode, as every session the maintainer runs.** `--permission-mode auto`, plus the allowlist in `.claude/session-driver.settings.json`. A call no entry allows goes to the classifier, unless Claude Code approves it on its own as read-only, and the classifier refuses a risky one back to the session, which adapts without prompting. Its documented fallback prompts after three blocks in a row or twenty in total, and the maintainer answers that prompt over Remote Control. Some checks prompt in any mode, such as a read from a Windows network share, so a session that touches one waits for the maintainer from the first call.
  - Only the narrow entries skip the classifier: `git *`, `gh *`, `mkdir *`, `sleep *`, the msec server, and the file tools outside protected paths such as `.claude/`. So a force-push or `gh pr merge` runs without the classifier seeing it, as it did under `dontAsk`.
  - Auto mode sets aside the interpreter and package-manager wildcards (`node *`, `python *`, `python3 *`, `py *`, and per the Claude Code docs probably `npm *`, `npx *` and `bash scripts/*`), so the classifier judges those calls too. They take effect only outside auto mode: when a session cannot enter it and starts in Manual mode, or is switched out of it.
  - The settings deny `AskUserQuestion`, as `dontAsk` did: a question nobody answers would hold the session until `iteration-timeout`, so a session that needs the maintainer says so in its hand-over instead.
  - The driver used `dontAsk` until the maintainer's decision of 2026-12-06. That mode stopped every run on a call its allowlist could not name: the msec course tools, `cd`, and a review helper launched through a variable.

The session-start hook gives a driver session the ordinary delivery contract, heartbeat included (an interactive session's crons fire while it is idle), plus a driver section: where the hand-over goes, what it carries, that it is written last, and that the ce-compound judgment comes first.

## Entering the work through a skill

Before a session executes or delegates any of the work, it picks the compound-engineering skill that fits it: `ce-work` for a plan unit or a task, `ce-debug` for a failure, `ce-plan` or `ce-brainstorm` for unsized work, `ce-code-review` for a review. Where tests are involved, it adds the ATDD skills. It invokes the skill through its Skill tool as the first action of the task, right after the heartbeat setup, either as written or adapted for the task with the adaptation stated; running a skill in a non-interactive mode it offers counts as an adaptation. Where a step of the skill would ask the maintainer, or push or merge outside the delivery contract, the contract wins and the question becomes `driver_next: needs-maintainer`. It leaves that workflow only when the workflow would harm the task. A session whose context was compacted records the route it took before the compaction when its summary carries it, and otherwise writes `plain`, saying the compaction lost it. The maintainer ruled this on 2026-12-05, after a run that started from a plain-text prompt skipped the checks those skills carry.

The prompt and the driver section of the session-start contract both carry this step. The driver cannot choose the skill for the session: only the session reads the work. A slash command also runs only when it is the prompt itself, and text inside a hand-over is only read. The hand-over's `route` field records what the session chose.

## The hand-over

```
---
schema: ce-handoff/v1
driver_next: continue | needs-maintainer | done
compound: ran <path> | skipped <reason> | deferred <candidate>
route: canonical <skill> <reason> | adapted <skill> <adaptation and reason> | plain <reason>
---
```

`compound` records the ending session's judgment on ce-compound: run it and land the learning in the PR it is about to merge, skip it with a reason, or record a candidate when handing over mid-unit.

`route` records how the session entered its work, and why: `canonical` for a skill run as written, `adapted` for one run with stated adaptations, `plain` for leaving the workflow. `<skill>` is one token, and several skills join with `+`, as in `adapted ce-debug+atdd-build <adaptation and reason>`. The driver checks the form, never the skill name.

A missing or malformed `driver_next`, `compound` or `route` stops the run with `invalid-handoff`.

## When a session is complete

A session is complete when its hand-over exists at the named path, was written after the session started, and a turn ended after it was written. The turn end comes from the repository's Stop hook, `scripts/turn-ended-marker.mjs`, which writes `TNG_TURN_MARKER` and does nothing outside a driver run. The hand-over alone is not enough: the spike caught a session writing its hand-over before its last action.

On `continue` the driver kills the session's process tree, checks after a settle that no process of that tree survives, and starts the next session from the hand-over just written. On every other outcome it leaves the session open, so you land in a live chat with its full context.

## Stop reasons

Checked in this order after each session:

| Reason | Exit code | When |
|---|---|---|
| `iteration-timeout` | 13 | the session did not complete within `--timeout-minutes`: stalled, waiting on a prompt, or still working. It stays open and may still be delivering, its HEARTBEAT jobs included: take it over, or have it run CronDelete on them before you start other work on the branch |
| `remote-unreadable` | 14 | `git ls-remote origin refs/heads/main` failed, timed out after 60 s, or printed nothing |
| `session-failed` | 15 | the session's process ended before it completed |
| `no-new-handoff` | 16 | the session completed a turn after writing the named path, but what it wrote has no `schema: ce-handoff/v1`; a session that writes nothing there keeps the driver waiting until `iteration-timeout` |
| `invalid-handoff` | 17 | `driver_next`, `compound` or `route` is missing or malformed |
| `done` | 0 | the hand-over says `done` |
| `needs-maintainer` | 10 | the hand-over says `needs-maintainer` |
| `iteration-cap` | 11 | the cap was reached |
| `no-progress` | 12 | the remote `main` was unchanged across the last `--no-progress-window` sessions |
| `orphan-processes` | 18 | after closing a session, a process of its tree was still running |
| `driver-error` | 19 | the driver itself failed, for example PowerShell or `claude.exe` could not be started; the `error` line before `stop` names the cause, and a session it launched may still be open |

Usage errors exit 2.

## Reading the run log

Each run appends JSON lines to `docs/handoffs/<stamp>-<run>.driver-log.jsonl`, beside the hand-overs it names (untracked, like them): `start` (configuration and the first remote reading), then per session `launch` (PID, input, output path), `iteration` (what was observed, the parsed hand-over, the decision, seconds taken) and, on `continue`, `close` (processes closed, survivors). The last line is `stop`, with the reason, the exit code and the session left open.

## A `claude -p` run outside the driver

No hook field tells a headless run from a chat. A `claude -p` run started by hand must set `TNG_UNATTENDED=1` itself to get the unattended contract; without it, after a compaction it gets the interactive contract.
