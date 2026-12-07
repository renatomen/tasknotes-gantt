<!-- release-date: UNRELEASED -->
# TaskNotes Gantt - Unreleased

<!--

This is the working draft for the next release. `/tng-release` drafts it from the
PRs merged since the last release tag (and their linked issues); the maintainer
reviews and edits it, then `npm version X.Y.Z` copies it to
`docs/releases/X.Y.Z.md` and bundles it into the plugin.

FORMAT

The FIRST line MUST be an HTML comment carrying the release date, which the
bundle generator (scripts/generate-release-notes-import.mjs) reads:

    <!-- release-date: 2026-06-23 -->

(ISO `YYYY-MM-DD`. While drafting, leave it as `UNRELEASED`; `/tng-release` sets the
real date when cutting the version. The comment is invisible in the rendered
GitHub release body and the in-app "What's New" view.)

NOTE (working draft): the sections below are drafted during implementation; the
maintainer edits/reorders and `/tng-release` finalizes attribution + date.

Then the title heading, then Keep-a-Changelog sections in this order, omitting
any that are empty:

    **Added**      for new features.
    **Changed**    for changes in existing functionality.
    **Deprecated** for soon-to-be removed features.
    **Removed**    for now removed features.
    **Fixed**      for any bug fixes.
    **Security**   in case of vulnerabilities.

STRUCTURE (parent bullet = heading; details + notes as sub-bullets)

Each change is a parent bullet holding ONLY a short bold summary (plus its
`(#N)` reference) — it reads like a heading. Put the explanation, and every
other note (thanks, caveats, links), on its own indented sub-bullet beneath it.
Do NOT continue the details on the parent line.

DO NOT hard-wrap prose. Write each bullet's text as a SINGLE continuous line and
let the renderer wrap it — the in-app "What's New" view turns a mid-sentence
newline in the source into a visible line break, which looks broken. (This file's
own instructional comment wraps for editing convenience; the release bullets must
not.)

ATTRIBUTION (write for users, and thank everyone — not just code authors)

Acknowledge ALL contributors to each change: the person who wrote the code, AND
whoever reported the issue, requested the feature, gave feedback, or tested it.
Do NOT thank the maintainer (@renatomen) for their own changes.

LINKS

Reference related GitHub issues/PRs inline as `(#123)` or `(#12, #34)` (the
in-app view turns these into clickable links). Add relevant doc or website
links where they help the reader.

EXAMPLE (parent = one-line heading; details/thanks as single-line sub-bullets)

    ## Fixed

    - **Grid header sort arrow no longer renders as a blank square.** (#42)
      - The arrow used an icon-font glyph that is invisible when the font is disabled; it now draws with an inline SVG that renders regardless of font settings.
      - Thanks to @someuser for reporting and @anotheruser for confirming the fix.

-->

## Added

## Changed

- **The Gantt is now verified against TaskNotes 5.1.2.**
  - Update TaskNotes to 5.1.2: on Obsidian 1.15 and later, releases before 5.1.1 can crash in the Create/Edit task window the Gantt opens (TaskNotes issue 2761).
  - With 5.1.2, when you complete a task while other Gantt edits are still saving, the tasks waiting on it no longer stay out of date in the timeline (TaskNotes issue 2774).
  - If you give your vault its own time zone in TaskNotes 5.1, the Gantt still uses your device's clock, so it can show a recurring task or "today" on a different day than TaskNotes' calendar. See [Verified TaskNotes version](https://tngantt.com/features/calendar-items/#verified-tasknotes-version).

## Fixed
