# Blackwater Bay — Navigation Testing Guide

## Purpose

This directory contains a repeatable navigation test harness that runs against the **actual navigation code embedded in `Blackwater_Bay.html`**. It is intended to reduce the amount of manual testing required when navigation behavior changes.

The harness does not replace human visual playtesting. It provides deterministic regression coverage for geometry, routing, patrol steering, performance, and known integration gaps.

## Requirements

Only Node.js is required. No npm packages are needed.

Recommended Node.js version: 18+.

## Run the standard suite

From the project root:

```bash
node tests/navigation_test_suite.js
```

The suite reports:

- `PASS` — automated check passed.
- `KNOWN_GAP` — deliberately not yet implemented by the current navigation milestone.
- `FAIL` — a behavior that is expected to work now has regressed.

A nonzero exit code means a required test failed.

## Strict mode

Use strict mode when a future milestone is expected to have eliminated all known gaps:

```bash
node tests/navigation_test_suite.js --strict
```

In strict mode, `KNOWN_GAP` is treated as a failure.

## JSON output

For automated CI or LLM-assisted analysis:

```bash
node tests/navigation_test_suite.js --json
```

## Repeat tests

The deterministic suite can be repeated:

```bash
node tests/navigation_test_suite.js --repeat 5
```

This is useful for catching accidental state leakage between repeated test runs.

## Current automated scenarios

The suite currently covers:

1. direct open-water patrols remain direct;
2. single-island detours;
3. multi-island routes;
4. irregular island geometry;
5. patrol targets accidentally generated inside islands;
6. narrow passages;
7. route simplification safety;
8. steering simulation around an island;
9. direct-route performance;
10. deterministic randomized routing fuzzing;
11. patrol detour obstacle-side stability;
12. safe visible-point lookahead;
13. turn-aware patrol throttle easing;
14. multi-destination patrol simulation;
15. tuned navigation steering performance;
16. warship attack integration;
17. merchant flee integration;
18. dynamic-target refresh throttling;
19. island-safe dynamic orbit routing;
20. generic stuck-recovery implementation status;
21. stuck-recovery activation after repeated island collision;
22. stuck-recovery movement without teleportation;
23. stuck-recovery alternate escape heading;
24. stuck-recovery open-water false-positive protection;
25. stuck-recovery zero-throttle false-positive protection;
26. stuck-recovery AI-state and patrol-route ownership preservation;
27. fishing-vessel navigation integration remains a deliberate known gap until Milestone 5.

The current Milestone 4 baseline is **26 PASS / 1 KNOWN_GAP / 0 FAIL** in the standard suite. The single known gap is fishing-vessel destination integration.


## Adding a test

Keep tests deterministic. Prefer:

- fixed synthetic islands;
- seeded pseudo-random cases;
- exact geometric assertions;
- no reliance on the player's screen resolution;
- no arbitrary sleep/wait calls.

For every navigation route, verify **every segment** with `segmentClearForShip()` rather than checking only the final destination.

## Important architectural rule

The suite extracts the navigation implementation from the live HTML rather than copying the implementation into a second production source file. That keeps the automated tests tied to the actual code that the game runs.

## Milestone 2 regression expectations

Milestone 2 adds patrol-following behavior without changing the patrol destination selector. The suite therefore treats the following as required: stable obstacle-side choice, safe lookahead, turn-aware throttle easing, multi-destination patrol completion, and lightweight steering cost.

The standard suite should currently report the single later-stage `KNOWN_GAP` item until Milestone 5 implements fishing-vessel navigation. A `FAIL` in any completed milestone test is a regression that should be investigated before progressing. A `FAIL` in any Milestone 1 or Milestone 2 case is a regression that should be investigated before progressing to the next navigation milestone.
