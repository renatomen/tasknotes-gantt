---
title: Tests state the user's outcome in domain words, and drivers own the mechanics
applies_when:
  - writing or changing an acceptance test in Jest or WebdriverIO
  - adding or changing a helper, fixture or driver that tests use
  - reviewing a test that uses selectors, coordinates, Obsidian internals or waits
tags: [atdd, four-layer, dsl, protocol-driver, webdriverio, obsidian, e2e]
---

Keep four layers apart:

1. The test case says Given, When and Then in domain words and checks one outcome.
2. The domain-specific language gives it those words, such as
   `gantt.openTaskMenuOnOccurrenceDrawnOn(day)` and `gantt.dayHandedToTheTaskMenu()`.
3. The protocol driver alone knows the selectors, pointer paths, `executeObsidian`
   calls, stand-ins for Obsidian and timing.
4. The system under test is the plugin: in real Obsidian for WebdriverIO, behind
   injected collaborators for Jest.

`test/specs/gantt-task-menu-occurrence-day.e2e.ts`, with `taskMenuDsl.ts` and
`taskMenuDriver.ts` in `test/specs/helpers/`, shows the shape. The Jest counterparts
are the `*Dsl.ts` and `*Driver.ts` files in `test/helpers/`.

Each driver action confirms that it worked before the test goes on. When a real click
or drag is the promise, the driver performs a real one. Check which task or day is
shown, not how many: equal counts can hide the wrong one. Never pause for a fixed
time; wait, with a limit, for something observable. No test relies on what another
test left behind.
