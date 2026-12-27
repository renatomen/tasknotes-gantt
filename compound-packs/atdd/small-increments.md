---
title: Deliver one behaviour per commit, in pull requests no larger than one plan unit
applies_when:
  - breaking a plan into implementation units
  - implementing a unit that carries several test scenarios
  - deciding when to commit or when to open a pull request
  - judging whether a pull request should be split
tags: [atdd, small-increments, commits, pull-requests, landing]
---

A commit delivers one behaviour and leaves every test green. Writing the failing tests
of several scenarios first is fine; strict one-test-at-a-time is not asked of agents.

A plan's unit is the largest a pull request should be, and is often too large. Split
off any part that is useful on its own; that never needs permission. A pull request
that spans several units states in writing why they belong together.

Judge a pull request by what it mixes, not by its size. A mechanical change may be
large; two unrelated concerns are split however small they are.
