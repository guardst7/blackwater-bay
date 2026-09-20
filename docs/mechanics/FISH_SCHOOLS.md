# Blackwater Bay — Fish School Mechanics

## 1. Purpose

Fish schools are slow-moving ambient wildlife populations added in preparation for a future fishing-boat system. The current feature is intentionally limited to spawning, movement, rendering, and world persistence.

Fishing boats, nets, fish-catching, and dock-unloading behavior are now implemented in `FISHING.md`. Fish-school depletion, fish sale prices, and fish-related economy integration are still not implemented.

## 2. Source of truth

The runtime implementation is in `Blackwater_Bay.html` in the `FishSchool` class, `spawnFishSchools()`, and the `updateWildlife()` / `drawWildlife()` integration.

Tuning values are in `config/gameplay.json` under:

```text
spawning.wildlife.fishSchools
```

## 3. World object model

Each school is a single `FishSchool` object. Its current gameplay-relevant fields are:

```text
x, y
heading
speed
turnRate
radius
fishCount
members[]
wanderTimer
targetHeading
animTime
```

`members[]` contains visual-only per-fish offsets and cosmetic parameters. Individual fish are not separate collision or damage entities.

## 4. Population

The current defaults create 9 schools when the world is initialized.

Each school contains 14–24 visible fish.

Initial placement:

- uses open-water spawn checks;
- avoids island geometry;
- keeps a minimum separation between school centers;
- remains inside the configured world boundary margin.

## 5. Movement

Schools move at 9–16 world units/second by default.

Every 12–24 seconds, a school changes its target heading by a small random angle in the configured range.

The school smoothly turns toward that target. When approaching island geometry, it steers outward and prevents the school center from entering the island collision region.

When approaching the world boundary margin, it also redirects inward.

## 6. Visual behavior

Each fish is drawn as a small top-down silhouette around the school center. Members have fixed local offsets with small animated drift so the group reads as a living school rather than a rigid sprite cluster.

The rendering includes:

- small per-fish size variation;
- slight heading variation;
- slow oscillating member drift;
- a very subtle school-density shimmer.

Fish are rendered during the wildlife pass before island rendering so land naturally occludes fish near shore.

## 7. Combat and interaction isolation

Fish schools are **not** members of the existing `wildlife` array. Consequently:

- cannonballs do not damage fish schools;
- fish schools do not become enraged when whales/dolphins are enraged;
- fish schools do not ram ships;
- fish schools do not change ship AI;
- fish schools do not award gold;
- fish schools do not participate in plundering or sinking.

This separation is deliberate so future fishing mechanics can be added without modifying existing whale/dolphin combat behavior.

## 8. Deterministic generation

Fish schools use a dedicated RNG derived from the configured world seed:

```text
makeRNG(runtime.worldSeed ^ 0x5F3759DF)
```

This prevents fish-school generation from consuming the main RNG stream and thereby changing the existing seeded placement of islands, docks, villages, whales, dolphins, enemies, or treasure.

Do not move fish-school generation back onto the primary `rng` stream unless intentionally accepting that world-generation compatibility change.

## 9. Reset semantics

`fishSchools` is initialized once at page load. `resetGame()` does not regenerate the schools or reset their positions.

They continue moving while the game is at the menu or end screen because the shared wildlife update runs every frame.

## 10. Future fishing-system boundary

The intended future use is for fishing vessels to locate, follow, and catch fish from these schools with nets.

Future fishing work should treat the existing school object as the authoritative population/location object and should add explicit depletion/catch rules rather than changing the ambient movement contract.

The current build has a fishing-vessel catch path, but the school itself has no depletion API. Future fish-population depletion should be added as an explicit school-level extension and documented separately from vessel cargo/economy.

## 11. Preservation checklist

A future LLM refactor must preserve:

1. slow, non-aggressive school movement;
2. open-water island avoidance;
3. separate fish-school RNG;
4. separation from whale/dolphin combat wildlife;
5. page-load world persistence across `resetGame()`;
6. fish-school movement remains independent from fishing-vessel cargo/economy mechanics; school depletion is not added unless explicitly designed.

## Fishing vessel interaction

Autonomous fishing vessels use the existing `fishSchools` array to choose a target school. They do not modify the school object's fish count, position, or membership data. A fishing pass is a gameplay event on the vessel only; the school visually continues moving and can be targeted again by the same or another vessel.

The current fishing feature intentionally does **not** deplete fish schools. Future depletion should be added as an explicit extension so the existing ambient school movement remains intact.
