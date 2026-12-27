---
title: Behaviour starts as a scenario in the user's words, and its test is written with the ATDD skills before its code
applies_when:
  - planning a feature or any change a user of the Gantt can notice
  - writing or changing a plan's test scenarios
  - implementing or changing behaviour in src or scripts
  - fixing a bug
tags: [atdd, acceptance-tests, test-scenarios, test-first, msec]
---

Write each behaviour first as a Given/When/Then scenario that names the outcome a
person could see, such as "a task with no dates sits on the vault's day". Leave out
how the code produces it. A scenario that only one implementation could satisfy is
too close to the code.

Turn the scenario into an executable test with `msec:atdd-build`, then write the code.
Have `msec:atdd-review` find nothing left to fix in the test: preferably before the
code, always before a push. The test and its code land in the same pull request.

A bug fix starts the same way: its regression test describes the reported behaviour
and exists before the fix.

If either skill cannot reach its course content, stop before changing any test and
before any push or merge, and say so. General testing advice is no substitute.
