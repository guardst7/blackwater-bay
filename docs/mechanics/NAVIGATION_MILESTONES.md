# Blackwater Bay — Navigation Implementation Milestones

## Purpose

This document tracks the island-navigation work as a sequence of small, verifiable changes. Checkboxes are changed only when that milestone's implementation and acceptance checks have been completed.

## Current status

Milestone 1 was playtested after its initial implementation and required a corrective revision. The status below reflects the corrected implementation.

| Milestone | Status | Purpose |
|---|---|---|
| 1 | **[x] COMPLETE** | Shared island-aware routing for merchant/warship patrol destinations |
| 2 | **[x] COMPLETE** | Patrol naturalness and regression tuning |
| 3 | **[ ] NOT STARTED** | Merchant/warship attack and flee integration |
| 4 | **[ ] NOT STARTED** | Fishing-vessel fish-school and existing-dock integration |
| 5 | **[ ] NOT STARTED** | Stuck detection and alternate-route recovery |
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
- [ ] stuck detection;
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

## Milestone 3 — Merchant/warship combat-state integration

**Status: [ ] NOT STARTED**

### Goal

Extend island-aware routing to existing warship attack positioning and merchant flee behavior without changing combat rules.

### Acceptance criteria

- [ ] Warship orbit targets remain governed by existing combat code.
- [ ] Warships can reach orbit positions around the player when islands interfere.
- [ ] Broadside alignment remains unchanged.
- [ ] Merchant flee direction remains away from the player.
- [ ] Navigation does not create ramming objectives.
- [ ] Combat transitions still occur at the existing distances.

---

## Milestone 4 — Fishing-vessel navigation integration

**Status: [ ] NOT STARTED**

### Goal

Route fishing vessels reliably between moving fish schools and the game's existing docks.

### Acceptance criteria

- [ ] Fish-school approach can route around islands.
- [ ] Fishing passes are not redirected off their intended school path unless necessary for safety.
- [ ] Full fishing boats can reach the nearest existing dock.
- [ ] Existing dock repair/player interaction remains unchanged.
- [ ] Unloading still completes at the existing dock.
- [ ] A completed unload returns the fishing vessel to school search.

---

## Milestone 5 — Stuck detection and recovery

**Status: [ ] NOT STARTED**

### Goal

Give ships an explicit recovery mechanism for rare cases where routing/collision still leaves them making little progress.

### Acceptance criteria

- [ ] Detect low displacement over a configurable interval while throttle is active.
- [ ] Discard invalid or ineffective routes.
- [ ] Replan from the ship's current position.
- [ ] Try an alternate route when the first route repeatedly fails.
- [ ] Avoid teleportation or arbitrary position jumps.
- [ ] Recover fishing vessels so they can resume their fishing/dock cycle.

---

## Milestone 6 — Navigation stress and regression suite

**Status: [ ] NOT STARTED**

### Goal

Exercise navigation across the full game and document the regression results.

### Acceptance criteria

- [ ] Single-island obstruction.
- [ ] Multiple-island obstruction.
- [ ] Narrow but navigable channels.
- [ ] Dock targets beside islands.
- [ ] Warship patrol → attack transition.
- [ ] Merchant patrol → flee transition.
- [ ] Fishing school → dock → school cycle.
- [ ] Ship-to-ship collision during routing.
- [ ] Ramming during routing.
- [ ] Sinking during routing.
- [ ] Long-running simulation without AI population getting permanently stuck.
