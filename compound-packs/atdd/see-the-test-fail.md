---
title: Watch every new or changed test fail for the expected reason before trusting it
applies_when:
  - adding or changing a test of any kind
  - claiming that a behaviour is covered by tests
  - reviewing a diff whose tests may have been written after its code
tags: [atdd, tdd, red-green-refactor, mutation, test-quality]
---

A test proves nothing until it has failed. Run it before the code that satisfies it
exists, and read the failure. It must fail at the assertion that states the outcome,
not on a typo, a missing import, a timeout or an Obsidian that never became ready.

When the code already exists, break the behaviour on purpose, see the test fail, and
restore the code. To claim that a test guards a behaviour, name the break that turned
it red.
