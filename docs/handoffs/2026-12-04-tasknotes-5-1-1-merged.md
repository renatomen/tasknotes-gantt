---
schema: ce-handoff/v1
created: 2026-12-04
branch: chore/tasknotes-5-1-1-baseline (merged, remote deleted)
head: 7d9dc0c2
merge_commit: ba48e40f96eef720a14ee122dd07ff02addc9382
supersedes: docs/handoffs/2026-12-04-tasknotes-5-1-1-after-peer-r12.md
---

# TaskNotes 5.1.1 baseline: merged

PR #548 squash-merged to main as `ba48e40f` on 2026-12-04. The heartbeat cron is deleted, and the session ended at this merge.

## What landed

The plan `docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md` landed with U1–U3: the WDIO pin at TaskNotes 5.1.1, the controller burst cases, and the docs, release notes and backlog.

**Gates on the merged head:**
- Both local receipts, with the peer receipt acknowledged under the maintainer's round-12 ruling.
- CI green, with e2e passing in 10m43s.
- SonarCloud passed.
- Hosted Codex review clean for `7d9dc0c2`.
- Zero review threads.

**Final review rounds this session:**
- **r13:** a P1 (the release note linked the upstream TaskNotes issue, which the link gate refuses), fixed in `506966a1`. Also a P2 fixture finding, recorded.
- **r14:** two P2s (parent named by task ID; the mock ignores the forwarded path), recorded in `7d9dc0c2`.
- **r15:** one P2, recorded in the PR body only (below).

## Priority order for the next sessions (maintainer, 2026-12-04)

1. **First: the session driver loop.** The maintainer wants unattended multi-hour runs. When the context window fills, the agent writes a handoff *before* compaction. A fresh session then starts and continues from that handoff. Nothing on main covers this yet, so the next session starts by writing its plan (ce-plan), then lands it one unit per PR:
   - **U1, the driver:** a loop that starts a fresh `claude -p` session for each iteration, with the prompt pointing straight at the newest handoff. Do not use `/ce-handoff resume`, because that skill stops for confirmation.
     - Each handoff carries a frontmatter field, `driver_next: continue | needs-maintainer | done`.
     - A pure, unit-tested function decides whether the loop stops or continues.
   - **U2, hand over before compaction:**
     - A PostToolUse hook injects `additionalContext` telling the agent to wrap up and write the handoff at about 70% of the context window.
     - A PreCompact command hook writes a state snapshot.
   - **Keep the post-compaction stop rule as the backstop.** The rule was never against continuing, only against continuing in a degraded context, and fresh sessions keep it.
   - **Unverified premise:** that the context size can be read from the transcript's `usage` fields. Prove it with a falsifying test before building on it.
   - **U3, make the stop after compaction flexible (maintainer ruling, 2026-12-04):**
     - **Problem:** today, compaction is a hard refusal. When the maintainer asked a compacted session to continue, it refused because of the context limit. The maintainer finds that too rigid.
     - **New rule:** in an interactive session, after compaction:
       - If the maintainer has explicitly asked to continue, continue.
       - Otherwise, *ask* the maintainer whether to continue or hand over; never refuse outright.
     - **Unattended runs** (the U1 driver, `claude -p`, heartbeat-driven turns): nobody can answer the question, so the rule there stays "hand over and stop". The driver's fresh session is the continuation.
     - **What to change, each as one rule in all three places:**
       - [AGENTS.md](../../AGENTS.md): the session-cadence sentence in "How we work".
       - [practices.md](../engineering/practices.md) § session cadence, the "Mid-unit abort" bullet and its **Test** paragraph. This is a principle change, so it needs the maintainer's ruling, which is this one; cite it.
       - `scripts/session-start-context.mjs`: the `compactedContract` text. It should tell the agent to ask, or to continue on an explicit request; it should no longer forbid delivery outright. Keep its HEARTBEAT sweep, because a heartbeat armed before compaction must still be swept. Update `test/unit/sessionStartHook.test.ts` first (red, then green).
     - **What stays:** receipts are per-head regardless. A continued session still earns both review layers before any push.
   - Harness work sanctioned by the maintainer; it outranks code-over-harness for this item.
2. **Second: the backlog entry below.** It is the driver's first job once U1 merges.

## Open item: the r15 backlog entry

Add one backlog entry. It was recorded only in PR #548's body, because a backlog commit would have moved the head and voided both receipts:

- **P2 fixture fidelity:** in `test/unit/GanttController.test.ts`, the external burst cases call `FakeSource.fireChange()` with no event name. A controller that discarded uncorrelated `task.updated` events (an external completion without a mutation context) could still pass them. Source: PR #548 review outcome; maintainer ruling 2026-12-04.

**Maintainer confirmed 2026-12-04: add it to the backlog.** Do not re-ask. Next session:
1. Branch from main.
2. Add the entry to `docs/backlogs/backlog.md` as a P2, before "### ⭐ NEXT FEATURE", next to the other 5.1.1 fixture entries. Cite the plan `docs/plans/2026-12-03-1758-chore-tasknotes-5-1-1-baseline-plan.md` and the 2026-12-04 ruling.
3. Land it in a small docs PR: both receipts, then merge on green.

It was not written in the session that recorded the confirmation. That session's context had been compacted, and the charter stops delivery work at compaction.

## Local state (machine-local)

- The local branch `chore/tasknotes-5-1-1-baseline` still exists. `gh pr merge` could not switch to `main`, because `main` is checked out in the worktree `.worktrees/pr10-tasknotes-icons`.
- Untracked and left as is: `docs/handoffs/` and `docs/solutions/workflow-issues/unbounded-verification-oracle-cannot-converge.md`.
