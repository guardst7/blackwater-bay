# Blackwater Bay — Gameplay Configuration Guide

Gameplay balance and runtime tuning now live in **`config/gameplay.json`**. The game loads this file at startup and merges it over a built-in copy of the defaults. If the external file is missing, malformed, or has an unsupported `version`, the game logs a warning and continues with the embedded defaults.

## Running the game

The configuration file is loaded with `fetch()`, so use a small local web server when you want changes in `config/gameplay.json` to be picked up:

```bash
cd "BlackWater Bay Enhanced V2"
python3 -m http.server 8000
```

Then open `http://localhost:8000/Blackwater_Bay.html`.

If the HTML is opened directly with `file://`, browsers may block the JSON fetch. The game will still run using its embedded defaults, but edits to `config/gameplay.json` will not be loaded until the game is served over HTTP/HTTPS.

After changing the JSON, reload the page to apply the new values. No gameplay source edit is required.

## File structure

`config/gameplay.json` contains these top-level sections:

| Section | Purpose |
|---|---|
| `runtime` | Frame timing, world dimensions/seed, camera behavior, and player reverse throttle. |
| `worldGeneration` | Island, dock, village, hut/tent placement, and village timing settings. |
| `spawning` | Enemy population/spawn behavior and wildlife counts/behavior. |
| `treasure` | Treasure-map drop chance, reward range, dig radius, and treasure effects. |
| `combat` | Arrow/cannonball behavior, damage, repairs, surrender/plunder, collision, and wildlife attacks. |
| `ships` | Player/merchant/warship stats, cannon settings, movement, and AI behavior. |
| `interaction` | Interaction distances and toast duration. |
| `wind` | Wind direction-change timing and response rate. |
| `particles` | Generic particle fallback physics. |
| `audio` | Synthesized sound timing/filter/gain tuning and default mute state. |

## Most commonly tuned values

### Enemy spawning

- `spawning.initialEnemyCount` — enemies created when a run starts.
- `spawning.enemyPopulationCap` — maximum simultaneously active enemies.
- `spawning.enemySpawnIntervalMin` / `enemySpawnIntervalMax` — respawn interval range in seconds.
- `spawning.enemyWarshipChance` — probability that a new enemy is a warship.
- `spawning.enemySpawnPlayerExclusionRadius` — keeps new enemies away from the player.

### Ship balance

Under `ships.player`, `ships.merchant`, and `ships.warship`:

- `maxHealth` — hull health.
- `maxSpeed` — maximum movement speed before wind modifiers.
- `turnRate` — steering rate.
- `cannonRange` — maximum cannon targeting distance.
- `cannonDamage` — cannonball damage.
- `cannonCooldown` — seconds between broadsides.
- `goldMin` / `goldMax` — randomized base value for enemy ships (merchant and warship).
- `aggroRange` — distance at which the relevant AI reacts to the player.

### Village defenders

Under `combat` and `worldGeneration`:

- `combat.arrowRange` / `arrowSpeed` — arrow reach and velocity.
- `combat.arrowDamage` — damage per arrow hit.
- `combat.arrowCooldownMin` / `arrowCooldownMax` — villager firing interval.
- `combat.arrowAimSpreadRadians` — firing inaccuracy.
- `combat.arrowLeadMaxSeconds` / `arrowLeadFactor` — partial prediction of the player's movement.
- `worldGeneration.villageAlertDuration` — how long a village remains alerted after being attacked.
- `combat.villageAlertHutRadius` — how close an impact must be to a hut to trigger the village response.

### Treasure maps

- `treasure.mapDropChance` — chance for a plundered ship to produce a map. It is currently `0.65`, intentionally retained as the existing testing value.
- `treasure.rewardMin` / `rewardMax` — treasure payout range.
- `treasure.digRadius` — interaction radius around the treasure marker.
- `treasure.shoreRadiusMin` / `shoreRadiusMax` — how close to an island shore the treasure is placed.

### Dock repairs and economy

- `combat.dockRepairRange` — interaction range around a dock.
- `combat.dockRepairFraction` — fraction of maximum hull restored by a repair.
- `combat.plunderGoldMultiplier` — multiplier applied to a surrendered ship's base gold value when plundered.
- `combat.surrenderGoldFraction` — fraction of a ship's base gold value awarded when it is sunk.

### Ship ramming

Under `combat.ramming`:

- `enabled` — master switch for ship-to-ship ramming damage.
- `minImpactSpeed` — minimum movement toward the other ship required to count as a ram.
- `baseDamage` — damage floor before the speed contribution is applied.
- `speedDamage` — additional damage available at maximum normalized impact speed.
- `rammingShipDamageMultiplier` — fraction of the speed-scaled impact damage received by the rammer.
- `broadsideDamageMultiplier` — multiplier for a side/broadside hit on the target.
- `bowSternDamageMultiplier` — multiplier for a bow/stern hit on the target.
- `broadsideThreshold` / `bowSternThreshold` — target-orientation thresholds used to interpolate the impact-angle multiplier.
- `cooldownSeconds` — minimum time before either ship can take another ramming damage event.

Ramming damage uses ordinary ship damage/sinking/plunder economy rules. Merchant and warship AI do not steer toward collision as an attack tactic; accidental AI-on-AI collisions still exchange ramming damage without creating a new AI combat state.

### Wildlife

Under `spawning.wildlife`:

- `whaleCount` — number of whales.
- `dolphinPodCount` and `dolphinPodSizeMin` / `dolphinPodSizeMax` — dolphin population.
- `whaleSpeed` / `dolphinSpeed` — base speeds.
- `whaleUnderInitialMin` / `Max`, `whaleSurfaceMin` / `Max`, etc. — surface/dive timing ranges.
- `dolphinLeapChance` — probability of attempting a leap when the leap timer expires.

### Fish schools

Under `spawning.wildlife.fishSchools`:

- `schoolCount` — number of schools created at world initialization.
- `schoolSpawnMargin` / `schoolSpawnClearance` — open-water spawn safety settings.
- `schoolSeparation` — minimum separation between school centers during initial placement.
- `fishCountMin` / `fishCountMax` — fish count range per school.
- `schoolRadiusMin` / `schoolRadiusMax` — visual school radius range.
- `fishBodyLengthMin` / `fishBodyLengthMax` and `fishBodyWidthMin` / `fishBodyWidthMax` — per-fish visual size range.
- `fishSpeedMin` / `fishSpeedMax` — slow school movement speed range.
- `turnRate` — maximum school heading turn rate.
- `wanderMin` / `wanderMax` and `wanderAngleMin` / `wanderAngleMax` — slow course-change timing and angle range.
- `boundaryMargin` — minimum world-edge margin maintained by a school.
- `memberDrift` and `memberAngleJitter` — visual-only school member motion/variation.
- `bodyAlpha` — overall fish visibility.

Fish-school configuration is presentation/world-population tuning only in the current build. No fishing or fish depletion mechanic reads these values yet.


Under `combat.wildlife`:

- `whaleRamDamageMin` / `Max` and `dolphinRamDamageMin` / `Max` — damage from enraged wildlife collisions.
- `ramCooldownSeconds` — minimum time between wildlife ram attacks.
- `whaleEnragedSpeedMultiplier` / `dolphinEnragedSpeedMultiplier` — speed increase after wildlife is enraged.

### World and village density

Under `worldGeneration`:

- `islandCount`, `islandRadiusMin`, `islandRadiusMax` — island population and scale.
- `dockCount` — number of islands selected to receive docks.
- `villageChance` — probability an eligible island receives a village.
- `villageHutCountMin` / `Max` — huts per village.
- `villageTentCountMin` / `Max` — tents per village.
- `villageMinimumIslandRadius` — minimum island size required for a village.

## Safe editing rules

1. Keep the JSON valid. A missing comma or quote will cause the loader to fall back to defaults.
2. Keep `version` at `1` unless the code's configuration schema is deliberately changed.
3. Use numbers for numeric settings and `true`/`false` for booleans.
4. For a range (`Min`/`Max`), normally keep the minimum less than or equal to the maximum.
5. Keep probabilities such as `villageChance`, `enemyWarshipChance`, `mapDropChance`, and `dolphinLeapChance` between `0` and `1`.
6. Reload the game after editing the file.
7. If the browser console reports `Could not load config/gameplay.json`, verify that the game is being served from the project directory and that the JSON path is exactly `config/gameplay.json`.

## Fallback behavior

The HTML contains a synchronized copy of the configuration defaults. At startup it:

1. Attempts to fetch `config/gameplay.json` with `cache: 'no-store'`.
2. Parses the JSON.
3. Verifies that the root is an object and that `version` matches the supported schema version.
4. Deep-merges the external values over the defaults.
5. Falls back to the embedded defaults if loading or validation fails.

This means a broken configuration file does not prevent the game from starting, while a valid configuration can change gameplay without modifying the core game source.


## Ship visual configuration

`ships.visual` controls presentation only. It is separate from `ships.player`, `ships.warship`, and `ships.merchant`, which continue to define physical/gameplay hull dimensions and balance.

- `player.scale` — rendered size multiplier for the one-masted player sloop.
- `warship.scale` / `merchant.scale` — rendered size multipliers for the two-masted enemy ships.
- `mastCount` — number of visible masts. The player is intentionally `1`; enemy vessels are `2`.
- `mastPositions` — normalized mast locations along the hull.
- `sailScale` — per-vessel sail proportion.
- `common.*` — shared rendering details such as shadow offsets, plank spacing, mast radius, rigging width, and wake proportions.

The current art scales were chosen to keep the detailed ships visually subordinate to the island/village scale shown in the game's world. Changing these values does **not** change collision or movement size.


### Ship presentation and spawn safety

Under `ships.visual`, the `scale` values control **art size only**; they do not change collision radius, movement speed, cannon range, or other gameplay geometry. Current values are:

- `ships.visual.player.scale`: `1.80`
- `ships.visual.warship.scale`: `1.80`
- `ships.visual.merchant.scale`: `1.80`

Enemy spawn safety settings are under `spawning`:

- `enemySpawnMaxAttempts`: candidate positions tested before fallback.
- `enemyInitialRingMin` / `enemyInitialRingMax`: radius range used to place enemies around the player at the beginning of a run.
- `enemySpawnSeparation`: minimum distance between newly placed enemies.

These values affect placement/reliability, not the ships' combat statistics.


## Ship orientation/combat settings

- `ships.ai.attackBroadsideAimMode`: documents the warship firing controller. `always_align` means an attacking warship actively aligns one of its broadsides toward the player before firing.
- `ships.visual.common.topDownSailSpanFactor`: default sail span used by the flat top-down sail plan.
- `ships.visual.common.topDownSailLongFactor`: default longitudinal sail billow used by the flat top-down sail plan.
- `ships.cannon.muzzleSmokeCount`: number of smoke particles produced by a cannon broadside.

The moving-ship renderer intentionally does not use a vertical/three-quarter projection.

### Fishing vessels

`spawning.fishingVessels` controls the fishing-boat population, school approach/pass distances, fish cargo capacity, net/unload animation timing, per-pass catch amounts, and fishing-net visual tuning (`netTrailLengthFactor` and `netSpreadFactor`). `ships.fishing` holds the shared Ship stats. `ships.visual.fishing` points to the true top-down `assets/ships/fishing.png` sprite. The old three-line static ship wake overlay is intentionally not configurable because it is disabled; wake particles remain part of the shared movement renderer.


## Navigation tuning (Milestones 1–2)

The runtime navigation settings under `ships.ai.navigation` include:

- `lookAheadPoints`: maximum number of existing safe route points that patrol steering may look ahead to;
- `turnSlowStartRadians`: heading error at which navigation begins reducing throttle;
- `turnSlowMinFactor`: minimum navigation throttle factor at a 180° course error;
- `courseChangeCooldownSeconds`: minimum time between forward lookahead target changes;
- `ringOffset`: extra clearance beyond the ship collision envelope for route-ring points.

Current values are documented in `NAVIGATION.md`. These values affect AI route following and do not change the base ship movement physics.

## Navigation dynamic-target tuning (Milestone 4)

The shared AI navigation configuration includes two controls for moving attack/flee destinations:

```text
dynamicTargetRefreshSeconds = 0.35
dynamicTargetRefreshDistance = 45
```

These values limit route rebuild frequency for warship orbit targets and merchant flee destinations. They are performance/navigation tuning values, not new AI decision rules.


## Navigation completion note

The current navigation configuration represents the completed six-milestone navigation stack. The `ai.navigation` block controls direct-route planning, route safety, patrol lookahead/tuning, dynamic target refresh, and universal stuck recovery. Do not remove or repurpose these fields while refactoring ship AI without updating `NAVIGATION.md`, `NAVIGATION_MILESTONES.md`, and the automated navigation tests.

The current production regression gate is recorded in `tests/NAVIGATION_M6_STRESS_REPORT.md`.
