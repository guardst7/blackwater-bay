# Blackwater Bay — Fishing Vessel Mechanics

## 1. Purpose

Fishing vessels are AI-controlled resource-gathering ships. They locate moving fish schools, deploy nets, sail through the school, collect a fixed random amount of fish per completed pass, and return to an existing dock when their hold is full.

This document is the rebuild/preservation contract for fishing-vessel behavior.

## 2. Core state machine

```text
searching
  ↓
approachSchool
  ↓
deployingNets
  ↓
fishingPass  -- fish caught per completed crossing --> retrievingNets
  ↓                                             │
  └---- if hold not full -----------------------┘

retrievingNets → approachDock when hold is full
approachDock → unloading
unloading → searching with fish cargo reset to zero
```

A damaged fishing vessel may temporarily leave this loop for the shared `flee` response. It resumes `searching` afterward.

## 3. Fish school interaction

Fishing vessels use the existing `fishSchools` array. They do not create or alter schools.

The nearest school is selected. During a pass, the school continues moving, and the fishing vessel recomputes its far-side target from the current school center. This keeps the fishing motion visually attached to the moving resource rather than to stale coordinates.

Current tuning:

| Rule | Value |
|---|---:|
| School search distance | 2200 units |
| Approach offset | 105 units beyond school radius |
| Pass padding | 90 units beyond school radius |
| Fish caught per pass | 16–28 |
| Hold capacity | 120 fish |

Fish schools are **not depleted** by catches in this version. Future fish-population depletion can be added without changing vessel state semantics.

## 4. Nets

`deployingNets`, `fishingPass`, and `retrievingNets` are visual states. The net is drawn as a trailing top-down mesh attached off the boat's stern-side working area.

The animation must rotate with `Ship.heading`. Do not introduce a three-quarter or fixed-screen perspective. The vessel's bow is local `+X`, so the net's tow point MUST remain on the transom/stern at local `-X` and extend farther into local `-X` as a trailing net.

## 4a. Net visibility and wake rendering

The fishing net is intentionally drawn as a **realistic mesh trawl net** behind the vessel. It attaches at the transom (local `-X`) and extends farther into the wake so the player can clearly see the fishing operation while the vessel crosses a school. The current visual tuning uses a dedicated top-down net sprite (`assets/ships/fishing_net.png`) with `netTrailLengthFactor = 1.42`, `netSpreadFactor = 1.65`, and `netAlpha = 0.92`; these affect presentation only and do not change fish collection mechanics.

The former three static wake guide lines behind ships are disabled. The game's wake particle trail remains available, but no long three-line stroke overlay should be reintroduced. The net renderer itself must not recreate synthetic tow/mesh lines; the net sprite supplies the netting, bridles, floats, and lead line. This is especially important for fishing vessels because the old lines visually interfered with the trailing net.

### 4b. Fishing-net artwork contract

The deployed net uses `assets/ships/fishing_net.png`, a transparent **true top-down** fishing-net sprite. Its tow end is at the sprite's top edge and its broad mesh bag extends away from that end. The renderer rotates the sprite by +90 degrees in ship-local space so the tow end attaches to the local `-X` transom and the mesh bag extends farther into local `-X`.

The sprite is intentionally detailed enough to read as a real fishing net: twin bridles, reinforced mesh, floats around the outer edge, and a weighted/rigged lower edge. Do not replace it with straight-line geometry unless the visual asset is intentionally redesigned.

## 5. Cargo

`fishCargo` stores the current fish quantity. Cargo is clamped to `fishHoldCapacity`. The base fishing-vessel sprite already includes deck fishing gear/cargo detail; runtime overlays add a small cargo load indicator so the hold visually becomes fuller as fish are caught.

When unloading completes:

```text
fishCargo = 0
lastCatch = 0
targetDock = null
targetSchool = null
fishingState = searching
```

No fish value, sale, gold reward, or economy transaction is currently performed.

## 6. Existing docks only

Fishing vessels use the game's existing `docks` array and `nearestDock(x,y,maxDist)` function. **Do not generate fishing-specific docks.**

When the hold is full, the fishing vessel selects the nearest existing dock and moves to `dock.cx/dock.cy`. Once inside the fishing dock arrival radius (78 units), it stops and enters `unloading`.

The unloading animation uses the same dock geometry that the player uses for repair. It does not consume, lock, modify, or disable the dock.

The player's existing dock interaction remains exactly as before:

```text
E / right click
→ surrender plunder priority
→ treasure dig priority
→ dock repair
```

Fishing unloading is an AI update path and never executes through `tryInteract()`. Therefore it cannot interfere with player repair.


## 6a. Fishing-vessel navigation (Milestone 5)

Fishing vessels now use the same shared island-aware navigation layer used by merchant and warship states. Navigation determines the safe path to a fishing destination; the fishing state machine remains responsible for choosing the destination and deciding when the vessel changes state.

### Search fallback

When no fish school is selected, the fishing vessel may use a normal random/dock-style waypoint. That waypoint is routed through `steerTowardNavigated()` rather than direct steering.

### Moving fish-school targets

The following states use the dynamic navigator because the fish school moves:

```text
approachSchool
deployingNets
fishingPass
```

The school-derived target is refreshed through the existing dynamic-target cadence (`dynamicTargetRefreshSeconds` / `dynamicTargetRefreshDistance`). The route is therefore allowed to remain stable between refreshes rather than being rebuilt every frame.

The vessel's intended pass direction and the existing fishing-pass geometry remain authoritative. Navigation changes only the safe path needed to reach the current pass target. It does not redirect the vessel to a different school or change the amount of fish caught.

### Existing-dock destination

When the hold reaches capacity, the fishing vessel chooses the nearest existing dock and routes to `dock.cx/dock.cy` using `steerTowardNavigated()`. No fishing-specific docks are created.

The existing player repair interaction continues to use `nearestDock()` and `tryInteract()` unchanged. Fishing unloading remains separate from that interaction path.

### Damaged fishing vessels

Fishing vessels use the shared merchant-like flee response when damaged. The flee destination is passed through the dynamic navigator so an intervening island does not force the vessel directly into land.

### Navigation and stuck recovery

Milestone 3 stuck recovery remains underneath fishing navigation. If a fishing vessel nevertheless becomes physically trapped near an island, the shared recovery controller may temporarily override fishing steering, move the vessel to measured safe clearance, and then return control to the fishing AI state.

### Navigation preservation rules

A future refactor must keep:

- `fishingState` as the fishing state-machine authority;
- `targetSchool` and `targetDock` ownership in the fishing AI;
- existing catch-per-pass rules;
- existing 120-fish hold capacity;
- existing dock unloading behavior;
- shared `Ship` movement physics;
- shared `islandCollision()` as the physical land authority;
- dynamic target throttling;
- universal stuck recovery;
- no intentional ramming objective.

## 7. Merchant-equivalent functionality

Where relevant, fishing vessels reuse merchant conventions:

- non-combat intent;
- no functional cannon;
- may flee after taking damage;
- shared island and ship collision;
- shared ship-to-ship ram damage;
- shared surrender/sinking/removal pipeline;
- existing dock geometry;
- shared wake and top-down vessel rendering system.

They additionally have a fishing-specific AI loop and fish cargo.

## 8. Ramming and accidental collision

Fishing vessels are included in `allShips()`, so the existing ship ramming mechanic applies to them. They never steer toward another vessel to create a ramming attack. If they accidentally collide with another ship at meaningful closing speed, the shared ram-damage rules apply.

## 9. Combat and sinking

Fishing vessels have no offensive combat AI and no cannon attack. A player or warship may damage them using existing combat paths. Shared low-health surrender and sinking behavior remains active.

The fishing-vessel sinking visual is rendering-only and follows the established top-down sinking language: heeling, breakup, drifting wreckage, net/rigging separation, debris, bubbles, and submergence. It must not change the `Ship` state machine or sinking timer.

## 10. Vessel artwork and orientation

The fishing vessel is a **true top-down sprite**, not a three-quarter or side-perspective asset. The canonical sprite bow points along local `+X`, matching `Ship.heading`. The renderer rotates the sprite for arbitrary world headings. The fishing vessel visual scale is `1.85` in the current build, with the gameplay hull dimensions unchanged. The wake is drawn behind local `-X`, and the fishing net overlay is anchored on the stern/trailing side; therefore the sprite orientation must never be reversed.

## 11. Audio

Fishing vessels do not add new sound effects. This is consistent with the current wildlife sound setting and avoids adding another persistent ambient sound source.

## 12. Spawn and population

Current world reset spawns three fishing vessels, separate from the enemy population cap. They have their own deterministic RNG stream so adding/removing fishing-vessel placements does not perturb enemy, dock, village, wildlife, or treasure placement streams.

If a fishing vessel reaches `removed`, the main loop can respawn a replacement until the configured fishing-vessel count is restored.

## 13. Preservation requirements

Do not break or silently change:

- the six existing docks;
- dock coastline attachment;
- dock non-collision behavior;
- player repair through E/right click;
- player repair priority ordering;
- player repair radius (170);
- repair amount (35% max HP);
- existing merchant/warship AI;
- existing ship ram-damage rules;
- existing ship sinking timers and rewards;
- fish-school movement;
- top-down ship rotation.
