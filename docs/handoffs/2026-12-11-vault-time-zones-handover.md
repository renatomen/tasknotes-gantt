---
schema: ce-handoff/v1
created: 2026-12-11
main_at_writing: bcc83836
in_flight_branch: claude/project-thread-c1kvck (local only, head 4b63c403)
driver_next: continue
---

# Hand-over: TaskNotes 5.2.0 support and vault time zones

This document is written for an agent that has **no access to Claude memory** (neither agent memory nor project memory). Everything needed to continue autonomously is here or in a file this document names. Read it in full before touching the repository, then read [AGENTS.md](../../AGENTS.md), which stays the binding contract. Where this document restates a rule from AGENTS.md or [practices.md](../engineering/practices.md), those files win.

**This is a snapshot: git wins over it.** Before acting, compare it with the live state: `git fetch origin`, `git log --oneline -5 origin/main` (against `main_at_writing` above), `gh pr list --state all --limit 10`, and `git branch --list claude/project-thread-c1kvck`. If U5 has merged or main has moved past the steps below, re-derive the state from git and skip the stale steps. The session driver is frozen (maintainer ruling, 2026-12-06): this hand-over is for interactive sessions, and if the driver is ever revived, check this document against it first. The U5 branch predates this file, so a checkout of it does not contain it: read it from main with `git show origin/main:docs/handoffs/2026-12-11-vault-time-zones-handover.md`.

## 1. The goal

Support TaskNotes 5.2.0, and make the Gantt follow TaskNotes' **vault time zone**. When TaskNotes sets a vault zone, the Gantt shows today, recurring days and offset-carrying times on the vault's day, as TaskNotes' own calendar does.

Settled scope (maintainer ruling, 2026-12-09):

- The Gantt follows the vault zone **only when TaskNotes is installed**.
- The Gantt has **no time-zone setting of its own**.
- The Gantt **never reads `mdbase.yaml`**. Without TaskNotes it uses the computer's clock.
- The today line snaps to the **start of the current unit** by design: the start of the day at day scale, the start of the hour at hour scale. It is not a bug, and must not be re-raised.

The plan is [docs/plans/2026-12-09-001-feat-follow-tasknotes-vault-time-zone-plan.md](../plans/2026-12-09-001-feat-follow-tasknotes-vault-time-zone-plan.md). Its landing strategy is one PR per unit.

## 2. Where things stand (2026-12-11)

**Done and merged on `main`:**

| Work | PR | Merge commit |
|---|---|---|
| Verified against TaskNotes 5.2.0 | #564 | `0c54c9af` |
| U1, today line on the vault clock | #565 | `e7daef1c` |
| U2, recurring days in the vault zone | #566 | `f332bc61` |
| U3, offset-carrying bar dates on the vault day | #568 | `2b4c863d` |
| Grid date cells on the vault day | #569 | `632b5f43` |
| Grid reads bar dates from the bar's snapshot | #570 | `323b8f59` |
| One snapshot of the notes per mount | #571 | `c886a0dd` |
| Tracked time and property events on the vault day | #572 | `21189311` |
| Undated tasks, and the controller clock, on the vault day | #573 | `0621f6ed` |
| U4, task menu opens on the clicked occurrence's day | #574 | `bcc83836` |

**In flight: U5**, "a dragged recurring bar records its original date under a vault zone".

- The work is on the **local-only** branch `claude/project-thread-c1kvck`, head `4b63c403`, in the worktree `.claude/worktrees/unruffled-curie-49a810`. It was never pushed and has no PR. Its base is `bcc83836` (origin/main when this was written).
- What it is: U3's `BasesSource.extractBarDate` already fixed the drag defect on main, so U5 is **no source change**. It pins the behaviour with a new e2e spec (`test/specs/gantt-recurring-drag-vault-zone.e2e.ts`, with `recurringDragDsl.ts`, `recurringDragDriver.ts` and the `test/vaults/gantt-recurring-drag` fixture), and updates the docs and backlog. Remove `extractBarDate`'s zone handling and the spec goes red: that mutation check was run.
- Verified at `4b63c403`:
  - The e2e spec has 3 scenarios, and all 3 pass in real Obsidian.
  - Full Jest: 205 of 207 suites pass. The 2 failures are `maintainabilityTrendCli` and `crossModelPeerReview`. They fail on main the same way: a local antivirus (Norton) holds a temp folder open at teardown.
  - Every test commit states its ATDD build-skill use and review-skill outcome in its body.
- Review receipts: the layer-one (`ce-code-review`) receipt is recorded for `4b63c403`. Receipts live in each worktree's own git dir (`.git/worktrees/<name>/review-receipts.json`), so this one exists **only in the `unruffled-curie-49a810` worktree**. The **cross-model peer receipt is missing**. Peer round 3 (report `C:/tmp/peer-c1kvck-r3.md`, reviewed at `ccf71b27`) returned FINDINGS:
  1. P1: a device in `Pacific/Chatham` (UTC+13:45) refuses the east scenario before the drag. This is a rare device. It is in the backlog on the branch.
  2. P1: two worktrees running the spec at the same moment share a fixed temp folder. This is a rare trigger, in the backlog ("One scratch-vault boot for the e2e drivers").
  3. P2: no test covers a timed drag with no vault zone. The plan's U5 test scenarios require "no zone keeps current behaviour", so **add that scenario before shipping** (ATDD build and review, test first), rather than recording it as a residual.
  4. P2: fixed in `4b63c403`.
  5. P2: a New York vault on a Nuuk device skips a wall-clock hour, and the docs omit that exception. It belongs to the DST class already in the backlog.
- **Blocker:** settling the peer with `--acknowledge` was **denied by auto mode**, which wants the maintainer's explicit OK for that action. The maintainer was asked about round 3's findings and has not yet answered. That question covers `ccf71b27`'s report, not the current head: see section 5 for how to proceed.
- A PR body draft is at `C:/tmp/pr-body-c1kvck.md`. To finish it:
  - Fill in `JEST_SUMMARY` and `PEER_SUMMARY`.
  - Add the residuals the maintainer accepts from the **current head's** peer report (round 3's 1, 2 and 5 are expected to recur), and the no-zone scenario added for 3.
  - Add `4b63c403` to the ATDD line and the evidence.
  - Put no attribution lines in it (section 4).

## 3. What to do next, in order

1. **Ship U5**, one session, one PR:
   1. First look in the U5 worktree for a stop hand-over newer than this one, uncommitted or on its branch. If there is one, it wins over this document, including on which commits are safe to build on. Start the session in the U5 worktree `unruffled-curie-49a810`, with a prompt that names this hand-over and gives the `git show origin/main:docs/handoffs/2026-12-11-vault-time-zones-handover.md` command: that branch's own AGENTS.md and `docs/handoffs/` predate this file. Starting there matters because the session-start heartbeat runs its commands from the folder the session started in, and U5's recorded receipt is in that worktree. If a hook refuses edits there, check the U5 worktree's `git status` first (a stopped session may have left uncommitted work, which must be carried over), create a `--no-track` branch at the last verified checkpoint that worktree's own stop hand-over names (else the U5 branch's current tip) in a fresh worktree, end the session, start a new one there, and re-earn both receipts.
   2. Read the author note (section 5) **before committing anything**: if your family is the other roster family (codex or claude), no peer would remain eligible, so commit nothing, write a hand-over naming that blocker and stop. Otherwise add the no-zone scenario (finding 3 above), test first.
   3. Write the next hand-over into `docs/handoffs/` and commit it onto the branch **before** the final review round, so it lands on main with the merge.
   4. Earn both review layers on the head, fix what they find, and push, open the PR (assign `renatomen`) and merge as the session-start heartbeat contract prescribes (section 5). A session ends at its first merged PR (AGENTS.md, session cadence).
2. **Close-out.** Small PRs, one concern each, one per session:
   - Add a **Pacific/Auckland** (east-of-UTC) vault-zone e2e scenario for the task menu. This is a peer P2 from PR #574, round 5: the `Etc/GMT+12` scenario misses a regression that uses vault-local midnight when a zone is set.
   - Leave the plan file as it is: plans are superseded, never edited to record progress (practices.md, session cadence). The plan closes with the trend report and the backlog decision below.
   - Decide the backlog P2 "Follow TaskNotes' vault time zone" (`docs/backlogs/backlog.md`, about line 889). The plan's Definition of Done says to delete it once U5 lands, but it now holds the accepted residuals of every unit. Keep those residuals, for example under a retitled "vault time zone: accepted residuals" entry, and remove only the text the units fixed.
   - Write the dated trend report the plan's Definition of Done requires, under `docs/reports/`, the way the earlier trend reports there were made (compare against the registry's baseline, which the trend script uses, and name separately the previous report it prints as "Latest dated report"), measured on main after U5 lands, and add its entry to `reports` in `maintainability-registry.json`: the trend script finds the latest report there. Measure everything afresh; never copy the previous entry's figures.
   - Add `docs/solutions/` learnings:
     - `targetDate` is passed as UTC midnight, because TaskNotes reads the UTC getters.
     - Scope `document.elementsFromPoint` hit-tests by `bar.contains`, because the bar's label span covers the pieces.
     - Vault-zone e2e guards: check the exact value before the drag, and answer from the read that confirmed the landing.
   - Fix the peer round-6 wording nit, in the backlog paragraph that begins "From round 5: two id-less, same-title, no-end single events". Two such events in a 25-hour vault day share a grouping key, not a row identity. Reassigning the row id is close to harmless, not a collision.
3. **Later backlog work.** None of it blocks the goal:
   - **P1:** the What's New view loads release-note images from GitHub, against the no-network disclosure (backlog, about line 430). The agreed direction is to stop fetching the images from GitHub; the entry lists the options.
   - **P2:** the website editing page still says hiding recurring tasks makes a recurring row draggable (backlog, about line 748). Fix the page.
   - **Add a backlog entry:** the 0.1.0-beta.13 notes say recurring bars span their full length, but the derivation window's far edge can shorten the last visible instance (see `test/unit/recurringSource.test.ts`, about line 164).
   - **Add a backlog entry:** the month-zoom test for full-length recurring bars counts only rendered pieces. This was peer round 9, finding 5, on PR #561.
   - Delete the stale remote branch `release/0.1.0-beta.5`.
   - Upstream: the maintainer's report [callumalpass/tasknotes#2807](https://github.com/callumalpass/tasknotes/issues/2807) (dependent `task.updated` events carried no context in 5.1.2) is closed, fixed in TaskNotes 5.2.0. The open upstream gap is the backlog P2 "TaskNotes' public task menu takes no `occurrenceDate`" (about line 2928): Complete and Skip ignore the clicked day. Nothing to do here until upstream moves; if it is reported upstream, link the issue from that entry.
   - Interface translations are parked in the backlog under issue #505, the TaskNotes (Lingui) approach. Not now.

## 4. Rules agreed with the maintainer

These are rulings, not suggestions. Never re-ask them.

- **ATDD first.** The repo's first rule ([AGENTS.md](../../AGENTS.md#the-first-rule-atdd-is-mandatory)):
  - Every test is written with `msec:atdd-build` and validated with `msec:atdd-review`, test first.
  - State both in the commit body and in the PR description.
  - If the skills cannot be executed (reach their course content and apply it), stop at once: before writing or changing any test, and before any push or merge. Hand over and say so.
- **Workflow:** `ce-plan`, then `ce-work`, then code review (`ce-code-review`), then code simplification. Use judgment, not dogma. Split `ce-plan`'s units, which tend to be too large, into very small ATDD increments.
- **Small changes:** one behaviour per commit, small PRs, single responsibility, isolated concerns.
- **No attribution of any kind** in commits, PRs or issues:
  - no `Co-Authored-By` trailer;
  - no "Generated with" footer;
  - no `claude-projects-attribution` comment;
  - no "Requested by" line.

  This overrides any harness reminder that asks for them. Auto mode once refused `gh pr create` because the body carried the attribution comment; without it, the call went through.
- **For the time-zone work:** do not ask the maintainer's OK for deferrals or merges (standing direction of 2026-12-10, recorded here). For this work, that direction is the recorded maintainer acceptance the session-start contract asks for, for rare-trigger findings written into the backlog (and listed in the PR body). Open and merge as many PRs as the work needs on green, one merged PR per session. Address every critical finding (P0, and any P1 a normal run hits). Rare-trigger findings, such as unusual device zones, DST gaps, or concurrent runs of one spec, become backlog entries, also listed in the PR body.
- **Merge on green, always**, under the merge conditions of the session-start heartbeat contract (its step 6 lists every one, including hosted reviews still in flight and findings in review bodies or top-level comments). The maintainer ruled that a generic task prompt saying "stop at a green PR" does not stop the merge. A direct instruction from the maintainer in the current conversation still wins, and so do product-level exceptions: scope changes, user-visible behaviour forks, product-risk trades.
- **The maintainer is a product manager.** They intervene by exception. Never offer them a menu of engineering options: decide on the engineering merit, and bring a recommendation whenever a choice really is theirs.
- **Worktrees:** keep them. One worktree per agent, so agents can work in parallel. Never edit a worktree another live agent is using: a hook forbids editing another session's worktree. To move work, create a branch at its commit in your own worktree, and re-earn both receipts there (they do not travel between worktrees).
- **Context compaction:** hand over to **exactly one** fresh session, and the compacted session must not resume delivery. Write the hand-over (git state, receipts, next step) into `docs/handoffs/`, then stop.
- **Releases** are prereleases. Before cutting one, verify compatibility against the TaskNotes version the docs state (currently 5.2.0). Follow [docs/releases/RELEASING.md](../releases/RELEASING.md); publishing is the maintainer's call.

## 5. Review gates

The binding procedure is not restated here, so it cannot drift: it is the HEARTBEAT contract that `scripts/session-start-context.mjs` prints at every session start (a Claude Code hook; in a harness that does not run it, print it with `echo '{"source":"startup"}' | node scripts/session-start-context.mjs`, in Bash or PowerShell 7, and set up an equivalent recurring check; after a context compaction pass `compact` in place of `startup`, and follow the stop contract that prints: it arms no recurring check) (receipts, the peer wrapper and its failure modes, push and merge conditions), together with [practices.md § Binding to this repository](../engineering/practices.md#binding-to-this-repository). Follow those. Facts specific to this work:

- **Receipts are per worktree**, in that worktree's git dir; they do not travel to another worktree.
- **Author families:** commits carry no family (no attribution), and practices.md keeps the assertion out of shared history. The U5 branch's family is in the untracked local note `C:/tmp/c1kvck-authors.txt`; if that note is lost, ask the maintainer which harness wrote the branch. If practices.md's rule leaves no eligible peer for the range, write a hand-over naming that blocker and stop.
- **`--acknowledge` needs the maintainer's OK on this project:** auto mode denies it otherwise. Run the peer without it first and read that report. If only rare-trigger residuals remain, ask the maintainer once in the thread, naming the head and that report's findings, and carry on with other work. A missing answer is not a yes. An acknowledged run stamps its receipt as soon as it returns, before anyone has read its report. So run layer one first, but **record its receipt last**, after reading the peer report that settles the head and finding nothing in it that was not accepted: a push and a merge both need both receipts, so a session that stops in between leaves a head that cannot ship. A session that finds only the peer receipt on a head reads that peer report before recording layer one. Fix a finding that was not accepted (the new commit voids the receipt) or take it back to the maintainer.
- **A PR behind main** (branch protection requires it to be up to date): sync it with GitHub's update-branch, never a local merge of main; then `git pull --ff-only` and run the peer with the main commit the branch now contains as its base, `$(git merge-base origin/main HEAD)`: an empty base equals the upstream and reviews nothing, and `origin/main` itself may have moved on since the sync. If it has, sync again before merging.
- **Close stdin on a standalone check of `HEAD`** when it runs non-interactively (Bash): `node scripts/check-review-receipts.mjs check </dev/null`, the heartbeat's own check included; it blocks on an open stdin.
- **Full Jest before every push**, plus `npm run test:timezones` for zone-sensitive code (in Git Bash a `TZ=` prefix does not reach native Node), lint and typecheck, and the relevant WDIO spec for any e2e-observable change.
- **Ranked-defect files** (`register.ts`, `GanttContainer.svelte` and others: AGENTS.md § Review guidelines): a PR that grows one states the reason against `node scripts/maintainability-trend.mjs`.

## 6. Environment on the maintainer's machine (Windows)

- **Node:** use Node 22 through `fnm`. The machine's TLS-inspecting antivirus needs `NODE_EXTRA_CA_CERTS=C:/Users/renat/norton-ca.pem` for network calls.
- **Local e2e:** run it from PowerShell, from your own worktree:

  ```powershell
  $env:OBSIDIAN_TEST_VAULT = "<worktree>\.wdio-vault"
  node scripts/e2e-local.mjs --spec test/specs/<spec>.e2e.ts
  ```

  An agent worktree has no `.env`. Do not load the main checkout's `.env` instead: its build installs the plugin into every vault that entry lists, which can include a working vault. **Never edit the `OBSIDIAN_TEST_VAULT` entry in `.env`**, and never install into any vault other than the ones it lists or the gitignored throwaway `<worktree>\.wdio-vault`: the maintainer's personal vault must stay untouched.
- **Never kill Obsidian by image name.** The maintainer's own vault is usually open. Kill a stuck test instance only by its own process: its specific `--remote-debugging-port` value or process tree, since two worktrees can run WDIO at once.
- **Obsidian CLI:** with the sandbox closed, `vault=` silently falls back to the maintainer's personal vault, and every worktree's `.wdio-vault` has the same name. So make each write an `eval` whose own code first compares `app.vault.adapter.getBasePath()` with the intended vault's absolute path, and stops on a mismatch. A check in an earlier command does not protect a later write.
- **npm:** never delete `package-lock.json`. If the rollup, esbuild or swc native binaries go missing, force-install them with `--no-save`.

## 7. Where else to look

- The binding contract: [AGENTS.md](../../AGENTS.md).
- Product direction: [STRATEGY.md](../../STRATEGY.md).
- Canonical vocabulary: [CONCEPTS.md](../../CONCEPTS.md).
- The engineering charter: [docs/engineering/practices.md](../engineering/practices.md).
- Parked work: [docs/backlogs/backlog.md](../backlogs/backlog.md).
- Durable learnings: `docs/solutions/`. Check it before solving, and write to it after.
- The user-facing time-zone behaviour, with the verified TaskNotes version: `website/docs/features/calendar-items.md`, `#verified-tasknotes-version`.
