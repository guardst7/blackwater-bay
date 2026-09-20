# Blackwater Bay — Ship Navigation Mechanics

## Status

**Navigation milestones are implemented incrementally.**

This build is a corrective revision of Milestone 1 after playtesting exposed two defects: route planning was unnecessarily expensive during active movement, and failed route planning could fall back to direct steering into an island. Those defects are addressed here.

As of this build:

- **Milestone 1 — Shared island-aware patrol routing: COMPLETE**
- **Milestone 2 — Patrol naturalness/regression tuning: COMPLETE**
- Milestone 3 — Universal stuck detection and recovery: COMPLETE
- Milestone 4 — Merchant/warship combat-state integration: COMPLETE
- **Milestone 5 — Fishing-vessel navigation integration: COMPLETE**
- **Milestone 6 — Full navigation stress/regression suite: COMPLETE**

This document describes the intended navigation architecture. `Blackwater_Bay.html` remains the runtime source of truth.

## 1. Problem being solved

The original AI chooses a waypoint and steers directly toward it. Island collision then pushes a ship back out of land, but the AI continues steering toward the same target. There was no dedicated route-planning layer that intentionally selected a path around an island.

The navigation work must solve that without replacing the existing ship movement, turn physics, collision, patrol, combat, or fishing state machines.

## 2. Architectural rule

Navigation is a **target-to-route translator**, not a replacement for ship physics.

```text
AI state chooses destination
        ↓
Navigation plans zero or more safe intermediate points
        ↓
Existing Ship.steerToward() follows the next point
        ↓
Existing Ship.update() applies movement/turning/wind
        ↓
Existing islandCollision() remains the final land-collision authority
```

The navigation layer must never teleport ships, directly change velocity to force a route, or bypass `islandCollision()`.

## 3. Direct-route-first rule

Every navigation request first tests the straight segment from the ship's current position to the destination.

If that segment is clear of all islands using the ship's physical hit radius plus a small safety margin, the route is exactly:

```text
ship → destination
```

No unnecessary path points are introduced. This is the main safeguard against making ordinary open-water patrol look artificial.

## 4. Island clearance

Navigation uses the existing coastline model through `radiusAt(island, theta)`.

For a ship, the protected radius is approximately:

```text
ship.hitRadius + navigation.clearancePadding
```

The route planner samples candidate segments against the actual irregular coastline rather than using only island center circles.

The existing `islandCollision()` helper remains unchanged and remains authoritative for actual physical collision.

## 5. Patrol route planning

When a patrol destination is blocked by one or more islands:

1. sample safe points around the outer boundary of each island;
2. build a visibility/neighbor graph between safe points;
3. include the current ship position and final patrol destination as graph endpoints;
4. connect graph points only when the connecting segment is clear of every island;
5. run a shortest-path search over that graph;
6. simplify the resulting path by removing intermediate points when the longer direct segment is safe;
7. steer through the remaining route points using the existing steering function.

The result is intended to produce broad, natural arcs around islands instead of coastline-hugging movement.

## 6. Persistent route choice

Once a route is selected, the patrol ship keeps the route until:

- it reaches the current route point;
- it reaches its final destination;
- the route becomes invalid because of movement/collision displacement; or
- the patrol destination changes.

A ship should not alternate left/right around the same island every frame.

## 7. Existing patrol behavior preserved

The patrol AI still chooses its destination using the existing `pickWaypoint()` rules:

- 50% chance to choose a dock when docks exist;
- ±60 units of jitter around the selected dock center;
- otherwise a random world waypoint inside the existing margin.

Navigation only determines the path to that existing destination.

## 8. State scope in Milestone 1

Milestone 1 is intentionally **patrol-only**.

The following states are not yet routed through the new planner:

- warship `attack` orbit/broadside positioning;
- merchant `flee`;
- fishing-vessel school approach;
- fishing-vessel fish passes;
- fishing-vessel dock approach.

Those integrations belong to later milestones so regressions can be isolated.


## 9. Milestone 2 — Patrol naturalness and regression tuning

Milestone 2 keeps the Milestone 1 route geometry and existing patrol destination selection, but changes how the ship follows an already-planned patrol route so the motion reads more naturally.

### 9.1 Visible-point lookahead

A patrol ship may steer toward the furthest existing route point that is directly visible and safe from its current position, up to `lookAheadPoints`. This does **not** create a new shortcut outside the planned route. Every selected lookahead target is already part of the collision-safe route.

The purpose is to avoid a ship making a hard course change at every graph point when the next two or three points are already safely visible.

Lookahead is refreshed on the same throttled cadence as active-route validation rather than every frame. This preserves the Milestone 1 performance correction.

### 9.2 Course-change stabilization

The selected lookahead index is retained briefly using `courseChangeCooldownSeconds`. A ship may immediately fall back to an earlier route point when safety requires it, but it does not repeatedly alternate between forward lookahead choices solely because of small heading/visibility changes.

### 9.3 Turn-aware throttle easing

When a navigation target requires a meaningful heading change, the navigation layer reduces the throttle sent to the existing `Ship.steerToward()` function. The ship therefore slows before sharper patrol turns rather than entering the turn at its full patrol throttle.

This is still steering through the existing movement physics: navigation does not directly modify position, velocity, or turn rate.

Current tuning:

```text
lookAheadPoints = 4
ringOffset = 40
turnSlowStartRadians = 0.8
turnSlowMinFactor = 0.55
courseChangeCooldownSeconds = 0.25
```

The increased `ringOffset` gives the ship a wider berth around island coastlines. This compensates for the fact that real ship motion follows a turning arc rather than the mathematically exact polyline used by the planner.

### 9.4 Patrol naturalness rules

A future refactor must preserve these rules:

- open-water patrols remain direct;
- blocked patrols keep a stable obstacle side;
- ships do not intentionally hug the coastline;
- route lookahead may only target an already-safe planned point;
- lookahead is throttled and must not reintroduce per-frame graph/visibility workloads;
- throttle easing only affects navigation steering, not the underlying ship physics constants;
- existing `pickWaypoint()` behavior remains authoritative for choosing patrol destinations.

### 9.5 Milestone 2 acceptance

Milestone 2 is complete when:

- [x] Open-water patrol remains direct.
- [x] Single-island patrol chooses a stable side.
- [x] Existing route points may be safely skipped through visible lookahead.
- [x] Ships reduce throttle before meaningful navigation turns.
- [x] Multi-destination patrol simulations complete without island entry.
- [x] The navigation steering workload remains lightweight after tuning.
- [x] The existing patrol waypoint selection remains unchanged.


## 10. Milestone 3 — Universal stuck detection and recovery

Milestone 3 adds a shared fail-safe around all non-player ship AI states. It is separate from normal destination selection and path planning.

### 10.1 Detection

The detector samples physical displacement at a fixed interval. It accumulates stuck time only when a ship has active movement intent and is near an island. Repeated island collisions contribute to the same timer. Ships that are stopped deliberately, such as during fishing-net unloading, are not treated as stuck.

### 10.2 Recovery

When the threshold is reached, normal AI steering is temporarily suspended. The ship chooses an escape heading from the nearby island's coastline geometry, turns using the existing steering/movement physics, and drives away until it has physically displaced the configured recovery distance and cleared the island by a release margin. If a recovery attempt times out, another escape heading can be tried.

Recovery never teleports the ship and does not rewrite the ship's AI state or gameplay target. Patrol navigation state is cleared so patrol can safely replan after recovery. Attack, flee, and fishing state/targets are preserved because their dedicated island-aware integrations belong to later milestones.

### 10.3 Current tuning

```text
stuckDetectionIntervalSeconds = 0.25
stuckNoProgressSeconds = 1.5
stuckMinDisplacement = 12
stuckTriggerThrottle = 0.35
stuckNearIslandPadding = 34
stuckRecoveryDistance = 170
stuckRecoveryMinSpeed = 18
stuckRecoveryMaxSeconds = 4.5
stuckRecoveryCooldownSeconds = 2.0
stuckRecoveryTurnThrottle = 0.35
stuckRecoveryCruiseThrottle = 0.85
stuckRecoveryProbeDistance = 220
stuckRecoveryReleasePadding = 75
stuckRecoveryMaxAttempts = 4
```

### 10.4 Preservation requirements

Keep the following unchanged while rebuilding this layer:

- `patrol`, `attack`, `flee`, and `fishing` AI state values;
- ship type/statistics;
- fishing cargo and dock logic;
- combat/ramming/sinking mechanics;
- `islandCollision()` as the physical land authority;
- existing movement physics;
- no teleportation.

### 10.5 Milestone 3 acceptance

- [x] Shared detection exists in `Ship` runtime.
- [x] Detection requires movement intent near an island.
- [x] Repeated island collision contributes to activation.
- [x] Recovery uses existing steering and physics.
- [x] Recovery is measured by actual displacement and island clearance.
- [x] Alternate escape headings are supported.
- [x] Patrol route state is cleared for safe replanning.
- [x] AI state/targets are preserved.
- [x] Automated recovery tests pass.
- [x] Milestones 1–2 tests remain green.

## 11. Failure behavior in Milestone 1

A failed route plan must **never** send a patrol ship directly toward a blocked target. The corrective implementation now follows this order:

1. sanitize an impossible target that falls inside an island to a safe point outside the protected coastline;
2. attempt the island-aware visibility route;
3. if that route cannot currently be built, choose a verified emergency detour point beside the nearest blocking island;
4. if no emergency point is available, turn away from the nearest island at reduced throttle rather than driving into land.

Milestones 4–5 will add state-specific island-aware routing for combat and fishing. The Milestone 3 stuck-recovery safety net remains active underneath those systems.

## 11. Milestone 4 — Merchant/warship combat integration

Milestone 4 extends the shared navigator into the existing warship `attack` and merchant `flee` states without replacing their combat decisions.

### 11.1 Dynamic target bridge

Both combat destinations can move as the player moves. The navigation bridge therefore samples the latest target on a small time/distance cadence instead of treating a moving target as a brand-new route every render frame. This prevents the route planner from reintroducing the performance regression found during the first Milestone 1 implementation.

Current tuning:

```text
dynamicTargetRefreshSeconds = 0.35
dynamicTargetRefreshDistance = 45
```

Between refreshes, the existing island-aware route remains active. A significant target change or route invalidation causes a new route to be planned from the ship's current position.

### 11.2 Warship attack

The warship continues to own all combat decisions:

- player aggro range;
- attack exit distance;
- orbit radius;
- broadside selection;
- broadside alignment tolerance;
- cannon cooldown;
- cannon firing.

Navigation is inserted only at the movement step toward the combat-computed orbit point.

When the orbit point is directly reachable, the existing broadside-positioning movement remains authoritative. When the orbit point is blocked by an island, the navigator takes over the movement steering until the ship can resume its ordinary attack positioning.

A navigation detour does not create a new attack target and does not cause the warship to intentionally ram.

### 11.3 Merchant flee

The merchant continues to calculate its flee direction from the vector pointing away from the player. The resulting flee destination is passed through the dynamic navigator rather than through direct steering.

This preserves the existing intent:

```text
player → merchant → move away
```

while allowing an intervening island to be routed around.

The existing flee-state exit condition remains unchanged.

### 11.4 Safety-net interaction

Milestone 3 stuck recovery remains underneath these integrations. If attack or flee navigation still physically traps a vessel, the shared recovery system can temporarily override steering, clear patrol route state where appropriate, and return control to the same AI state after recovery.

### 11.5 Preservation requirements

A future refactor must preserve:

- existing warship attack state transitions;
- existing merchant flee state transitions;
- existing orbit/broadside rules;
- existing flee-away direction calculation;
- no intentional ramming objective;
- `islandCollision()` as physical land authority;
- dynamic-target refresh throttling;
- shared `Ship.steerToward()` movement physics;
- Milestone 3 stuck recovery.

## 12. Performance behavior

Milestone 1 uses:

```text
Direct routes: checked quickly and returned without graph construction.
Blocked routes: graph candidates are limited to islands near the blocked corridor.
Active route validation: periodic, not every frame.
Collision recovery: an actual island collision invalidates the current route.
```

Current tuning values:

```text
ships.ai.navigation.sampleCount = 24
ships.ai.navigation.clearancePadding = 38
ships.ai.navigation.edgeSampleStep = 28
ships.ai.navigation.nearestNeighborCount = 6
ships.ai.navigation.arrivalDistance = 55
ships.ai.navigation.replanCooldownSeconds = 0.5
ships.ai.navigation.validationIntervalSeconds = 0.55
ships.ai.navigation.relevanceCorridorPadding = 260
ships.ai.navigation.maxRelevantIslands = 6
ships.ai.navigation.ringOffset = 40
```

### Playtest correction

The initial Milestone 1 build was rejected during playtesting because ships could still drive into islands when a graph route failed, and active route validation ran too often. The corrected revision removes that direct-land fallback, limits graph candidates to the blocked corridor, validates the active segment periodically, and invalidates a route immediately after an actual island collision.


These are tuning values, not new gameplay mechanics.

## 13. Preservation requirements

A future refactor must preserve:

- one shared `Ship` movement implementation;
- existing `Ship.steerToward()` behavior;
- existing wind and acceleration physics;
- existing patrol waypoint selection;
- existing dock locations and dock geometry;
- existing `islandCollision()` behavior;
- no navigation-induced teleportation;
- no intentional ramming objective for merchant/warship AI;
- no changes to cannon targeting or broadside logic;
- fishing-vessel AI remains unchanged until its dedicated milestone.

## 14. Acceptance criteria for Milestone 1

Milestone 1 is complete when all of the following are true:

- [x] A direct open-water patrol target remains a direct route.
- [x] A blocked patrol target can acquire safe intermediate points around an island.
- [x] Route segments are checked against all islands, not just the currently nearest island.
- [x] Routes maintain ship collision clearance plus a safety margin.
- [x] The route is simplified where a longer direct segment is safe.
- [x] The existing `steerToward()` function still performs the actual steering.
- [x] Existing patrol waypoint selection remains unchanged.
- [x] Navigation state is isolated from attack/flee/fishing states.
- [x] JavaScript syntax validation passes.
- [x] External and embedded configuration remain synchronized.

## 15. Future milestone requirements

### Milestone 2 — Patrol naturalness/regression tuning
Tune route geometry and verify that merchant/warship patrol remains visually natural.

### Milestone 4 — Merchant/warship combat integration — COMPLETE
Route existing attack orbit targets and merchant flee targets without rewriting combat logic.

### Milestone 5 — Fishing-vessel integration — COMPLETE
Route fish-school and existing-dock destinations while preserving the fishing state machine.

Milestone 5 routes fishing-vessel movement through the shared navigator for search fallback, moving fish-school approach, net deployment, fishing passes, existing-dock approach, and damaged-vessel flee behavior. Moving school targets use the existing throttled dynamic-target bridge. The existing dock repair interaction remains separate and unchanged.

### Milestone 6 — Stress/regression suite
Exercise narrow passages, adjacent islands, state transitions, collisions, ramming, sinking, and long-running fishing cycles.

## 18. Milestone 6 — Stress and regression coverage

Milestone 6 adds deterministic regression coverage around the completed navigation stack. It does not alter production navigation behavior.

The test harness now verifies: single and multiple island obstructions; narrow channels; dock-adjacent destinations; warship patrol/attack transitions; merchant patrol/flee transitions; the fishing school → dock → school cycle; ship-to-ship collision during routing; ramming during routing; sinking during routing; long-running mixed-fleet patrol movement; fishing-cycle state transitions; and preservation of the non-combat ramming rule.

The completed suite currently reports **42 PASS / 0 KNOWN_GAP / 0 FAIL** in standard mode and also passes strict mode. A 25-run regression pass produced **1050 PASS / 0 KNOWN_GAP / 0 FAIL**.

Use `tests/NAVIGATION_TESTING.md` for the current command set and interpretation rules.
