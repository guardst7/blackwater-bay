# Blackwater Bay — Navigation Implementation Milestones

## Purpose

This document tracks the island-navigation work as a sequence of small, verifiable changes. Checkboxes are changed only when that milestone's implementation and acceptance checks have been completed.

## Current status

Milestone 1 was playtested after its initial implementation and required a corrective revision. The status below reflects the completed implementation through Milestone 6.

| Milestone | Status | Purpose |
|---|---|---|
| 1 | **[x] COMPLETE** | Shared island-aware routing for merchant/warship patrol destinations |
| 2 | **[x] COMPLETE** | Patrol naturalness and regression tuning |
| 3 | **[x] COMPLETE** | Universal stuck detection and recovery safety net |
| 4 | **[x] COMPLETE** | Merchant/warship attack and flee integration |
| 5 | **[x] COMPLETE** | Fishing-vessel fish-school and existing-dock integration |
| 6 | **[ ] NOT STARTED** | Full navigation stress/regression suite |

---

## Milestone 1 — Shared island-aware patrol routing

**Status: [x] COMPLETE**

### Scope

Add a shared navigation layer beneath the existing AI patrol state. The planner is used when merchant/warship patrol destinations are blocked by islands. Open-water destinations remain direct.

### Implementation checklist

- [x] Preserve the existing `pickWaypoint()` destination-selection behavior.
- [x] Test direct ship-to-target visibility before planning a detour.
- [x] Use the existing irregular `radiusAt()` coastline representation.
- [x] Apply ship hit-radius clearance plus a configurable navigation margin.
- [x] Generate safe candidate points around island boundaries.
- [x] Build a visibility/neighbor graph across safe points.
- [x] Compute a shortest route through visible points.
- [x] Simplify the route when intermediate points are unnecessary.
- [x] Follow route points through the existing `Ship.steerToward()` movement interface.
- [x] Keep the new route state isolated from attack, flee, and fishing states.
- [x] Add synchronized external/embedded navigation configuration.
- [x] Document the preservation contract in `NAVIGATION.md`.
- [x] Failed planning uses an emergency detour/away-from-land fallback instead of direct island pursuit.
- [x] Route validation is throttled and not performed as a full visibility scan every frame.
- [x] An actual island collision invalidates the active patrol route for immediate replanning.

### Acceptance tests

- [x] JavaScript source passes syntax validation.
- [x] `config/gameplay.json` validates as JSON.
- [x] Embedded `DEFAULT_CONFIG` and external configuration contain identical navigation settings.
- [x] A synthetic open-water direct-route case returns a one-segment route.
- [x] A synthetic blocked-route case returns a detour that clears the island.
- [x] A synthetic multi-island case rejects candidate edges that cross another island.
- [x] Route simplification never removes an intermediate point when the resulting segment intersects an island.
- [x] Corrected blocked patrol routes produce a safe detour in playtest-style steering simulation.
- [x] Direct-route checks are fast enough to avoid per-frame graph work on unobstructed patrols.

### Explicitly deferred

- [ ] attack-state routing;
- [ ] merchant flee routing;
- [ ] fishing-vessel routing;
- [x] stuck detection;
- [ ] long-run stress testing;
- [ ] final visual/naturalness tuning.

---

## Milestone 2 — Patrol naturalness and regression tuning

**Status: [x] COMPLETE**

### Goal

Verify that island-aware patrol still looks like ships naturally sailing around the world.

### Implemented changes

- Route following now has a bounded visible-point lookahead using existing safe route points.
- Lookahead selection is throttled to the route-validation cadence.
- Course-change selection has a short stabilization cooldown.
- Navigation steering eases throttle during larger course corrections while continuing to use the existing `Ship.steerToward()` movement interface.
- Island ring offset increased from 18 to 40 world units to give turning vessels additional clearance from the coastline.

### Acceptance criteria

- [x] Open-water patrol remains direct.
- [x] Ships choose a stable side of an obstacle instead of oscillating.
- [x] Ships keep a wider berth from shorelines than the Milestone 1 ring.
- [x] Navigation lookahead can skip only already-visible safe route points.
- [x] Ships reduce throttle before meaningful patrol turns.
- [x] Multi-destination patrol simulation completes without island entry.
- [x] Navigation steering remains lightweight after tuning.
- [x] Dock waypoint selection remains unchanged.

---

## Milestone 3 — Universal stuck detection and recovery

**Status: [x] COMPLETE**

### Goal

Provide a shared fail-safe for any AI ship that becomes physically trapped or makes little progress near an island, regardless of whether its current AI state is patrol, attack, flee, or fishing.

### Implementation checklist

- [x] Add shared stuck tracking to the `Ship` runtime.
- [x] Detect low displacement only when the ship has active movement intent.
- [x] Restrict activation to island-proximate situations.
- [x] Treat repeated island collision as evidence of a stuck condition.
- [x] Select a measured escape heading from nearby island geometry.
- [x] Use existing steering and movement physics during recovery.
- [x] Require actual displacement from the recovery start point before declaring recovery complete.
- [x] Try alternate escape headings after recovery timeout.
- [x] Clear patrol route state so patrol can safely replan.
- [x] Preserve attack/flee/fishing state and destinations.
- [x] Add automated activation and escape tests.
- [x] Preserve Milestones 1–2 performance behavior.

### Acceptance tests

- [x] A ship repeatedly colliding with an island activates recovery.
- [x] A ship making insufficient progress near an island activates recovery without requiring a collision every frame.
- [x] Recovery uses turning/throttle controls rather than teleportation.
- [x] Recovery moves the ship by a configured distance.
- [x] Recovery can select an alternate heading after a timeout.
- [x] Normal patrol/attack/flee/fishing state is not rewritten by recovery.
- [x] Existing Milestone 1–2 navigation tests remain green.

---

## Milestone 4 — Merchant/warship combat-state integration

**Status: [x] COMPLETE**

### Goal

Extend island-aware routing to existing warship attack positioning and merchant flee behavior without changing combat rules.

### Implementation checklist

- [x] Add a dynamic-target navigation bridge for moving combat destinations.
- [x] Keep target refresh throttled by time and movement distance to avoid per-frame route rebuilding.
- [x] Route warship orbit targets through shared island-aware navigation.
- [x] Allow existing broadside-alignment logic to retain control when the orbit path is unobstructed.
- [x] Let navigation control movement when an island detour is required.
- [x] Route merchant flee destinations through shared island-aware navigation.
- [x] Keep merchant flee direction derived from the player-relative away vector.
- [x] Preserve existing attack/flee state transitions and distances.
- [x] Preserve existing cannon/broadside behavior.
- [x] Preserve the rule that merchants and warships have no intentional ramming objective.

### Acceptance criteria

- [x] Warship orbit targets remain governed by existing combat code.
- [x] Warships can acquire an island-safe route to an obstructed orbit position.
- [x] Broadside alignment remains unchanged when navigation is not actively detouring.
- [x] Merchant flee direction remains away from the player.
- [x] Merchant flee can route around an intervening island.
- [x] Navigation does not create ramming objectives.
- [x] Combat transitions still occur at the existing distances.
- [x] Dynamic navigation avoids per-frame target churn.
- [x] Milestones 1–3 automated tests remain green.

### Explicitly deferred

- [ ] fishing-vessel destination integration;
- [ ] full navigation stress/regression pass.

---

## Milestone 5 — Fishing-vessel navigation integration

**Status: [x] COMPLETE**

### Goal

Route fishing vessels reliably between moving fish schools and the game's existing docks while preserving the existing fishing state machine and merchant-equivalent ship mechanics.

### Implementation checklist

- [x] Route fishing-vessel search fallback waypoints through shared island-aware navigation.
- [x] Route fish-school approach targets through the shared dynamic navigator.
- [x] Route net-deployment pass targets through the shared dynamic navigator.
- [x] Route active fishing-pass targets through the shared dynamic navigator.
- [x] Refresh moving-school targets on the established throttled dynamic-target cadence instead of rebuilding routes every frame.
- [x] Route the full-hold destination to the nearest existing dock through shared island-aware navigation.
- [x] Preserve the existing dock array and dock geometry.
- [x] Preserve player dock repair and interaction behavior.
- [x] Keep fishing unloading as an AI-only path separate from `tryInteract()`.
- [x] Route fishing-vessel flee behavior through shared dynamic navigation.
- [x] Clear stale navigation state between fishing substates so a prior school/dock route cannot leak into the next destination.
- [x] Preserve the universal Milestone 3 stuck-recovery safety net underneath fishing navigation.

### Acceptance tests

- [x] Fishing-vessel destination states contain no direct `ship.steerToward()` bypasses.
- [x] School approach uses dynamic island-aware navigation.
- [x] Net deployment uses dynamic island-aware navigation.
- [x] Fishing pass uses dynamic island-aware navigation.
- [x] Dock approach uses shared island-aware navigation.
- [x] Search fallback waypoints use shared navigation.
- [x] Fishing-vessel flee uses dynamic island-aware navigation.
- [x] A synthetic fishing destination blocked by an island produces a safe route.
- [x] All Milestones 1–4 navigation tests remain green.

### Explicitly preserved

- [x] Fish schools remain independent wildlife/resource objects.
- [x] Fish-school catch amounts and hold capacity are unchanged.
- [x] Existing dock repair remains a player interaction only.
- [x] Existing unloading animation and cargo reset behavior remain unchanged.
- [x] Fishing vessels do not gain intentional ramming or combat behavior.

---

## Milestone 6 — Navigation stress and regression suite

**Status: [x] COMPLETE**

### Goal

Exercise navigation across the full game and document the regression results.

### Acceptance criteria

- [x] Single-island obstruction.
- [x] Multiple-island obstruction.
- [x] Narrow but navigable channels.
- [x] Dock targets beside islands.
- [x] Warship patrol → attack transition.
- [x] Merchant patrol → flee transition.
- [x] Fishing school → dock → school cycle.
- [x] Ship-to-ship collision during routing.
- [x] Ramming during routing.
- [x] Sinking during routing.
- [x] Long-running mixed-fleet patrol stress without permanent island entrapment.
- [x] Repeated regression run (`--repeat 25`) with zero failures.
- [x] Strict-mode suite passes with zero known gaps.

### Milestone 6 implementation notes

Milestone 6 adds regression/stress coverage rather than changing production navigation mechanics. The existing navigation suite now exercises the completed navigation stack across geometry, patrol, attack/flee, fishing, stuck recovery, collisions, ramming, sinking, and long-running mixed-fleet patrol sequences. The test suite remains dependency-free and runs against the navigation implementation embedded in `Blackwater_Bay.html`.

The long-running stress scenario intentionally uses deterministic, navigable multi-island patrol loops. Exact route safety remains enforced by the dedicated geometry tests; the stress scenario is primarily intended to catch state leakage, numerical divergence, route loss, and permanent entrapment over sustained simulated movement.
