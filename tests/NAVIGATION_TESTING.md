# Blackwater Bay — Navigation Testing Guide

## Purpose

This directory contains a repeatable navigation test harness that runs against the **actual navigation code embedded in `Blackwater_Bay.html`**. It is intended to reduce the amount of manual testing required when navigation behavior changes.

The harness does not replace human visual playtesting. It provides deterministic regression coverage for geometry, routing, patrol steering, performance, combat-state integration, fishing-vessel routing, stuck recovery, and long-running stress behavior.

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

A nonzero exit code means a required test failed. With Milestones 1–6 complete, the standard suite should report zero `KNOWN_GAP` items.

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
20. fishing-vessel destination integration;
21. fishing school approach/pass routing;
22. fishing dock routing;
23. fishing fallback/search routing;
24. fishing flee routing;
25. fishing destination route safety;
26. generic stuck-recovery implementation;
27. stuck-recovery activation after island collision;
28. stuck-recovery movement without teleportation;
29. alternate recovery heading after timeout;
30. open-water stuck-detector false-positive protection;
31. zero-throttle stuck-detector false-positive protection;
32. stuck-recovery AI-state and patrol-route ownership;
33. dock-adjacent island routing;
34. warship patrol → attack navigation contract;
35. merchant patrol → flee navigation contract;
36. fishing school → dock → school navigation contract;
37. ship-to-ship collision while navigation is active;
38. ramming during routed movement and ram cooldown;
39. sinking during routed movement;
40. long-running mixed-fleet patrol stress;
41. long fishing-cycle state/route contract;
42. preservation of non-combat AI ramming behavior.

## Milestone 6 regression baseline

The completed Milestone 6 baseline is:

```text
Standard: PASS 42 | KNOWN_GAP 0 | FAIL 0
Strict:   PASS 42 | KNOWN_GAP 0 | FAIL 0
Repeat25: PASS 1050 | KNOWN_GAP 0 | FAIL 0
```

A 25-run pass is the recommended full regression check before accepting future navigation changes. The suite is deterministic, so repeated runs are intended to reveal state leakage, test-order coupling, and accidental nondeterminism rather than generate different expected answers.

## Stress-test interpretation

The long-running mixed-fleet test intentionally combines several completed systems but uses a deterministic, navigable island layout. It checks that ships can complete repeated destinations without numerical divergence or permanent entrapment. It is intentionally paired with the exact route-safety tests rather than replacing them.

The collision/ramming/sinking tests verify that these events do not silently bypass or corrupt navigation state. They do not change the production collision, ramming, or sinking mechanics.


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

With Milestones 1–6 complete, the standard suite is expected to report `KNOWN_GAP: 0`. A `FAIL` in any completed milestone test is a regression that should be investigated before progressing. A strict-mode run is the preferred milestone gate because it also treats any unexpected known gap as a failure.
