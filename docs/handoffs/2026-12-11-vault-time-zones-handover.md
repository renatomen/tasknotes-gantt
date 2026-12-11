---
schema: ce-handoff/v1
created: 2026-12-11
main_at_writing: bcc83836
in_flight_branch: claude/project-thread-c1kvck (local only, head 4b63c403)
driver_next: continue
---

# Hand-over: TaskNotes 5.2.0 support and vault time zones

This document is written for an agent that has **no access to Claude memory** (neither agent memory nor project memory). Everything needed to continue autonomously is here or in a file this document names. Read it in full before touching the repository, then read [AGENTS.md](../../AGENTS.md), which stays the binding contract. Where this document restates a rule from AGENTS.md or [practices.md](../engineering/practices.md), those files win.

**This is a snapshot: git wins over it.** Before acting, compare it with the live state: `git fetch origin`, `git log --oneline -5 origin/main` (against `main_at_writing` above), `gh pr list --state all --limit 10`, and `git branch --list claude/project-thread-c1kvck`. If U5 has merged or main has moved past the steps below, re-derive the state from git and skip the stale steps.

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

1. **Ship U5:**
   0. Work in the U5 worktree `unruffled-curie-49a810`, and **start the session there**: the session-start heartbeat anchors its push and merge commands to the folder the session started in. The agent that built it has stopped, so the next agent adopts it, and the recorded receipt is there. If a hook refuses edits there, create a `--no-track` branch at `4b63c403` in a fresh worktree, end this session, start a new one in that worktree, and re-earn **both** receipts there before the first push.
   1. Add the no-zone scenario (finding 3 above), then re-earn layer one on the new head. Check the family in the local author note first (section 5): if your family differs from the one that wrote the branch, both roster families have then authored it and no peer is eligible, so do not ship U5: write a hand-over naming this blocker and stop, and leave the scenario to a session of the branch's family.
   2. Run the peer **without** `--acknowledge` on the current head and read its report. Fix any normal-run finding test-first; a fix moves the head, so re-earn both receipts. Only when the report holds nothing but rare-trigger residuals, ask the maintainer to accept exactly that report's findings (section 5).
   3. Push with `git push -u origin <branch>`.
   4. Open the PR from the finished body. Assign `renatomen`.
   5. Wait for CI and the hosted final gate (Codex) to answer for the **exact head**.
   6. Read every review thread, review body and top-level comment.
   7. Merge, under the conditions in section 4: `gh pr merge <n> --squash --delete-branch --match-head-commit <head>`. Read the PR's state afterwards: from a worktree, the local branch deletion can fail after the merge has landed.
   8. **Stop.** A session ends at its first merged PR (AGENTS.md, session cadence). The next hand-over must reach a successor that starts in a fresh worktree: commit it onto the PR's branch before the final review round, so it lands on main with the merge; if the session has to stop without a merge, write it into `docs/handoffs/` and name its full path where the successor is started. Each item below is a fresh session's work.
2. **Close-out.** Small PRs, one concern each, one per session:
   - Add a **Pacific/Auckland** (east-of-UTC) vault-zone e2e scenario for the task menu. This is a peer P2 from PR #574, round 5: the `Etc/GMT+12` scenario misses a regression that uses vault-local midnight when a zone is set.
   - Leave the plan file as it is: plans are superseded, never edited to record progress (practices.md, session cadence). The plan closes with the trend report and the backlog decision below.
   - Decide the backlog P2 "Follow TaskNotes' vault time zone" (`docs/backlogs/backlog.md`, about line 889). The plan's Definition of Done says to delete it once U5 lands, but it now holds the accepted residuals of every unit. Keep those residuals, for example under a retitled "vault time zone: accepted residuals" entry, and remove only the text the units fixed.
   - Write a dated trend report under `docs/reports/`, from `node scripts/maintainability-trend.mjs --at-ceiling --base <previous report's anchorSha> --head <measured main sha>`, run on a checkout of that main sha (the sweep lints the working tree, and runs only when the range touches code); confirm its `swept tree:` line names that sha. The plan's Definition of Done requires it. Also add its entry to `reports` in `maintainability-registry.json` (`date`, `anchorSha`, `report`, `concernCounts`, `atCeiling`, as the previous entries have). `anchorSha` is the **main** commit measured, never a branch head, which the squash-merge orphans. Count the ranked files' concerns afresh on that tree, as the earlier reports did: the script's own output repeats the previous report's stored counts, which must never be copied forward, and so is the `at-ceiling` suffix on its "Latest dated report" line. The entry matters because the trend script reads the latest report from the registry, so a report without an entry stays invisible to later checks.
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
- **For the time-zone work:** do not ask the maintainer's OK for deferrals or merges (standing direction of 2026-12-10, recorded here). Open and merge as many PRs as the work needs on green, one merged PR per session. Address every critical finding (P0, and any P1 a normal run hits). Rare-trigger findings, such as unusual device zones, DST gaps, or concurrent runs of one spec, become backlog entries or recorded PR-body residuals.
- **Merge on green, always.** The conditions:
  - CI is green;
  - both local receipts are recorded for the head;
  - the hosted final gate (Codex) answered for the exact head SHA;
  - zero unresolved review threads, after reading their content;
  - no review body or top-level comment carrying a finding that is neither fixed nor deferred, including findings posted on earlier heads of the same PR: a clean review of a later head does not answer them. A deferral needs a recorded acceptance: for the time-zone work, the standing direction above accepts rare-trigger residuals once they are written into the backlog or the PR body.

  The maintainer ruled that a generic task prompt saying "stop at a green PR" does not stop the merge. A direct instruction from the maintainer in the current conversation still wins, and so do product-level exceptions: scope changes, user-visible behaviour forks, product-risk trades.
- **The maintainer is a product manager.** He intervenes by exception. Never offer him a menu of engineering options: decide on the engineering merit, and bring a recommendation whenever a choice really is his.
- **Worktrees:** keep them. One worktree per agent, so agents can work in parallel. Never edit a worktree another live agent is using: a hook forbids editing another session's worktree. To move work, create a branch at its commit in your own worktree, and re-earn both receipts there (they do not travel between worktrees).
- **Context compaction:** hand over to **exactly one** fresh session, and the compacted session must not resume delivery. Write the hand-over (git state, receipts, next step) into `docs/handoffs/`, then stop.
- **Releases** are prereleases. Before cutting one, verify compatibility against the TaskNotes version the docs state (currently 5.2.0). Follow [docs/releases/RELEASING.md](../releases/RELEASING.md); publishing is the maintainer's call.

## 5. Review gates and how to run them

- **Layer one:** run `ce-code-review` on the branch, against its merge-base with `origin/main`. When it settles clean, record it with the **full** SHA:

  ```bash
  node scripts/check-review-receipts.mjs record ce-code-review <full-sha>
  ```

  Auto mode refuses the record without a real review of the new commits.
- **Peer layer:**

  ```bash
  bash scripts/cross-model-peer-review.sh "" <report.md> --author <authoring families> --peer <a non-authoring family> --record </dev/null
  ```

  - **Base:** pass `""`, as above. The script then uses the tracked upstream for a pushed branch, or the merge-base with `origin/main` for a branch with no tracking upstream (create topic branches with `--no-track`: a branch made from `origin/main` tracks it, and an empty base then means main's tip). Once main has moved past the branch point, a literal `origin/main` base is refused (exit 11): the script will not record a receipt over commits the branch never had. After GitHub's update-branch, first `git pull --ff-only` (else recording exits 16); HEAD then equals its upstream and an empty base reviews nothing (exit 3), so pass `origin/main`, which covers the whole PR as long as main has not moved again since the update.
  - **Families:** assert every model family that wrote commits in the reviewed range, and pick a peer that wrote none. Commits carry no family (no attribution), and practices.md keeps the assertion out of shared history, so the U5 range's family is in the untracked local note `C:/tmp/c1kvck-authors.txt`; add your own family for commits you add. If that note is lost, ask the maintainer which harness wrote the branch. If every roster family authored the range, no peer is eligible.
  - **Outcomes:** exit 5 means FINDINGS, and no receipt is recorded: read the report, fix the normal-run findings and rerun; if only rare-trigger residuals remain, follow the `--acknowledge` rule below. A VERDICT line with no exit after about 15 minutes means that round is stuck: if its reviewer process (`codex.exe`, child of the wrapper `bash` whose arguments name this round's report) is alive, the reviewer hung; if only the wrapper is alive, the wrapper stalled in its final fetch or record. Kill only the stuck process of that round, by PID, archive the report, and rerun only once no wrapper for this head is alive. A run that ends with no VERDICT line produced no review: read its `.stderr` and rerun.

  - Start it in the background, and wait on the report's `VERDICT:` line and on the receipt, never on the process. `codex exec` can write its VERDICT and then hang.
  - The peer **cannot run while the tree is dirty**, and the two layers cannot run concurrently.
  - `--acknowledge` re-runs the review and accepts whatever **that new run** finds. Use it only after an ordinary run on the same head, whose report you read, held nothing but accepted residuals; afterwards, read the acknowledged report. If it found anything the accepted report did not, its receipt is still valid to the scripts, so make the hold mechanical: delete your worktree's `review-receipts.json` (in `git rev-parse --git-dir`; it holds only this worktree's receipts) so no heartbeat can push, then fix a normal-run finding, or take a new rare-trigger finding back to the maintainer.
  - On this project auto mode demands the maintainer's explicit OK for `--acknowledge`. If it is denied, ask the maintainer once in the thread, naming the head, the exact command and the residuals from the current head's report, and carry on with other work. A missing answer is not a yes. An unattended (driver) session cannot wait for the answer: it writes its hand-over with `driver_next: needs-maintainer` and stops.
- **Check the receipts** with `node scripts/check-review-receipts.mjs check </dev/null`. It hangs without stdin closed. Exit 0 means both receipts are recorded for HEAD.
- **Peer base:** a PR that falls behind main is synced with GitHub's update-branch. Never merge main locally before a peer run, or the peer reviews main's code.
- **Ranked-defect files** (`register.ts`, `GanttContainer.svelte`, `gantt-view-data.ts`, `BasesDataAdapter.ts` and others: see AGENTS.md § Review guidelines). A PR that grows one states the reason in its body against `node scripts/maintainability-trend.mjs`.
- **Full Jest before every push.** Also run `npm run test:timezones` for zone-sensitive code: in Git Bash a `TZ=` prefix does not reach native Node. Then run lint and typecheck. For any e2e-observable change, run the relevant WDIO spec.

## 6. Environment on the maintainer's machine (Windows)

- **Node:** use Node 22 through `fnm`. The machine's TLS-inspecting antivirus needs `NODE_EXTRA_CA_CERTS=C:/Users/renat/norton-ca.pem` for network calls.
- **Local e2e:** run it from PowerShell, from your own worktree:

  ```powershell
  $env:OBSIDIAN_TEST_VAULT = "<worktree>\.wdio-vault"
  node scripts/e2e-local.mjs --spec test/specs/<spec>.e2e.ts
  ```

  An agent worktree has no `.env`. Do not load the main checkout's `.env` instead: its build installs the plugin into every vault that entry lists, which can include a working vault. **Never edit the `OBSIDIAN_TEST_VAULT` entry in `.env`**, and never install into any vault other than the ones it lists or the gitignored throwaway `<worktree>\.wdio-vault`: the maintainer's personal vault must stay untouched.
- **Never kill Obsidian by image name.** The maintainer's own vault is usually open. Kill a stuck test instance only by matching `--remote-debugging-port` in its command line.
- **Obsidian CLI:** before each CLI session, check `app.vault.getName()`. With the sandbox closed, `vault=` silently falls back to the maintainer's personal vault.
- **npm:** never delete `package-lock.json`. If the rollup, esbuild or swc native binaries go missing, force-install them with `--no-save`.

## 7. Where else to look

- The binding contract: [AGENTS.md](../../AGENTS.md).
- Product direction: [STRATEGY.md](../../STRATEGY.md).
- Canonical vocabulary: [CONCEPTS.md](../../CONCEPTS.md).
- The engineering charter: [docs/engineering/practices.md](../engineering/practices.md).
- Parked work: [docs/backlogs/backlog.md](../backlogs/backlog.md).
- Durable learnings: `docs/solutions/`. Check it before solving, and write to it after.
- The user-facing time-zone behaviour, with the verified TaskNotes version: `website/docs/features/calendar-items.md`, `#verified-tasknotes-version`.
