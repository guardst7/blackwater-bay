# Blackwater Bay — Game Mechanics Documentation Index

**Purpose:** This directory is the mechanics preservation/rebuild reference for **Blackwater Bay**. It is intentionally more implementation-oriented than the general design document. The goal is to let a future LLM:

1. refactor the game without silently changing established mechanics;
2. diagnose a regression by tracing the correct state, function, and data source;
3. rebuild a mechanic from scratch if its implementation is accidentally deleted.

## Source-of-truth order

For mechanics, use this order of authority:

1. **`Blackwater_Bay.html`** — authoritative runtime implementation.
2. **`config/gameplay.json`** — authoritative tunable values loaded at runtime.
3. **`docs/ARCHITECTURE.md`** — implementation architecture and dependency notes.
4. **`docs/DESIGN.md`** — design intent and player-facing behavior.
5. **`docs/CONTINUITY*.md`** — session history and regression context.

When the prose documentation and the live implementation disagree, **the live implementation wins** unless a deliberate change is being made. Discrepancies are recorded in the mechanic-specific files so they are visible rather than silently “fixed” during refactoring.

## Mechanic documents

| File | Covers |
|---|---|
| `GENERAL_GAME_MECHANICS.md` | Game loop, states, input, world, movement, wind, collision, projectiles, AI/spawning, camera/HUD, reset behavior, preservation rules |
| `SHIPS.md` | Player/merchant/warship data, ship state machine, movement physics, cannon system, AI, collisions, sinking/surrender, source hooks |
| `SHIP_SINKING_VISUALS.md` | Rendering-only pirate, merchant, and warship sinking animations, visual stages, breakup behavior, and mechanics-preservation invariants |
| `DOCKS.md` | Dock generation, geometry, repair interaction, AI waypoint use, collision/ownership rules |
| `PLUNDERING.md` | Damage → surrender → plunder/sink flow, interaction priority, payout math, kill counter, exact triggers |
| `TREASURE_HUNTS.md` | Map drops, target placement, reveal UI, navigation state, digging, reward, reset/persistence |
| `WILDLIFE.md` | Whale/dolphin spawning, ambient state machines, fish schools, rage trigger, ramming damage, reset semantics |
| `VILLAGERS.md` | Village generation, hut/tent/campfire state, village alerting, archer projectiles, damage, stand-down rules |
| `MONEY.md` | Gold ledger, sources, payout formulas, floating-gold/UI behavior, what gold does not do |
| `NAVIGATION.md` | Island-aware navigation architecture, patrol routing, route planning, patrol naturalness tuning, recovery, and milestone status |
| `NAVIGATION_MILESTONES.md` | Navigation implementation milestones and checked completion criteria |

## Core cross-system invariants

These are the most important mechanics-preservation rules.

### 1. One shared `Ship` implementation
Player, merchant, and warship all use the same `Ship` class. Do not fork movement/cannon/collision logic unless there is a strong reason.

### 1a. Ship ramming is collision-driven, not AI-driven
Ramming damage is an extension of the existing ship-ship collision path. It uses actual closing speed and target orientation, damages both vessels with reduced self-damage for the rammer, and never adds a steering objective for merchants or warships. Incidental AI-vs-AI ramming must not create a new combat state solely because collision damage was exchanged.

### 2. `islandCollision()` is the land-collision authority
Ships, wildlife, cannonballs, and arrows all reuse `islandCollision()`. Do not create a second incompatible “land test.”

### 3. Projectile hit order is fixed
`updateCannonballs()` resolves each cannonball in this order:

1. island;
2. wildlife;
3. ships.

The first hit consumes the ball. Player-owned balls alone can trigger village alert or wildlife rage.

### 4. Context interaction priority is fixed
`tryInteract()` resolves:

1. nearest surrendering ship within 140;
2. treasure within 170;
3. repair at a dock within 170.

The first applicable branch returns immediately.

### 5. Plunder and sinking are economically different
- Plunder a surrendering ship: **150%** of its stored gold value.
- Sink a ship: **60%** of its stored gold value.
- Only successful plunders increment `kills`.
- Treasure and sinking rewards also increase the same `gold` ledger.

### 6. Wildlife rage is global and permanent for a run
One player cannonball hit on any whale/dolphin enrages every creature immediately. Rage remains until `resetGame()`.

### 7. Villages are non-destructible in the current build
They can become temporarily alerted and fire arrows, but they have no HP, no destruction state, no conquest state, and no village loot.

### 8. Docks repair; they do not own a port economy
A dock has no owner, inventory, repair currency cost, shop, upgrade menu, or dock collision. It is a proximity-based repair point and an AI waypoint target.

### 9. The world is generated once per page load
Islands, docks, villages, and the wildlife objects are created at script initialization. `resetGame()` resets run state but does not regenerate world geometry.

### 10. Gold is currently a score/economy ledger only
There is no way to spend gold. Do not invent costs, shops, upgrades, inventory, or persistence while rebuilding the current system.

## Important implementation discrepancies preserved intentionally in the docs

These are real observations from the current code and should not be “cleaned up” accidentally:

- The player `cannonRange` value is configured as **520**, but `fireBroadside()` does **not** perform a player range check. The player can aim anywhere on the screen/world; cannonballs live for 2.2 seconds.
- The surrender state is set at 25% HP, but `Ship.update()` does not contain a dedicated `state === 'surrendering'` AI-stop branch. A surrendered warship can retain an `attack` AI state and continue normal AI updates/fire behavior; a surrendered merchant can retain its `flee` state. The white flag/label is therefore guaranteed, while the “cease all AI” design intent is not fully enforced by the current code.
- `tryVillageAlert()` currently tests **hut proximity** (70 units) after a village-island broad phase. The current implementation does not actually test “140 units from the village center” as the design prose states.
- Several configuration fields exist but are not the value actually read at runtime: `combat.villageAlertHutRadius`, `combat.playerHitKnockbackSpeed`, `combat.cannonballOutOfBoundsMargin`, `interaction.actionPromptPlunderRange`, `interaction.treasurePromptRadius`, and `spawning.enemySpawnPlayerPushDistance`. Equivalent behavior is hardcoded elsewhere or the field is unused.
- `resetGame()` clears wildlife rage and ram cooldowns but does not recreate the wildlife objects or explicitly reset their ambient dive/surface/leap timers and positions.
- The enemy spawn timer resets to a new 7–14 second interval even if `spawnEnemy()` fails because the population cap is already reached or a spawn search fails.
- The external configuration and embedded fallback configuration are currently intended to describe the same gameplay schema. The page falls back to embedded defaults if `config/gameplay.json` fails to load or has an unsupported version. Ship ramming tuning lives under `combat.ramming` in both representations.


## Fish-school preservation rules

Fish schools are ambient, slow-moving world populations intended to become the resource followed by future fishing vessels.

- They are separate from the whale/dolphin `wildlife` array and cannot be enraged or hit by cannonballs in the current build.
- They do not alter combat, collision, gold, plunder, treasure, village, dock, or ship mechanics.
- Their dedicated RNG stream protects existing seeded world generation from being reshuffled by fish-school changes.
- They persist as page-load world objects just like the existing wildlife.
- Fishing-vessel AI, netting, catching, fish cargo, and existing-dock unloading are implemented; fish-school depletion and fish sale/economy remain future functionality.
- `FISHING.md` — fishing vessel AI, fish cargo, netting, existing-dock unloading, and preservation rules.

### Fishing vessel net orientation preservation

The fishing-vessel net is deployed/retrieved from the transom (local `-X`) and trails behind the boat. The top-down ship sprite uses local `+X` as the bow direction.



### Fishing net rendering

Fishing-vessel net visuals use the dedicated true top-down `assets/ships/fishing_net.png` sprite, anchored at the transom and trailing in local `-X`.

## Automated navigation testing

The project includes a dependency-free regression harness under `tests/`:

- `navigation_test_suite.js` — runs deterministic geometry, steering, fuzz, performance, and later-milestone integration checks against the live HTML navigation code.
- `navigation_lab.html` — browser-based visual diagnostic for common navigation cases.
- `NAVIGATION_TESTING.md` — commands, expected statuses, and test-authoring rules.


## Development workflow

Use `GIT_WORKFLOW.md` for the simple milestone replacement workflow: download the milestone archive, extract it, copy/replace project contents while keeping `.git` untouched, run automated tests, manually test the game, and commit the tested milestone.

## Project continuity and workflow documents

| File | Purpose |
|---|---|
| `../CONTINUITY.md` | Current master state and preservation summary for new LLM sessions |
| `../CONTINUITY_*.md` | Chronological session-specific continuity records |
| `../LESSONS_LEARNED.md` | Durable engineering lessons and pitfalls discovered during development |
| `../GIT_WORKFLOW.md` | Simple Git + whole-project archive update workflow |
| `../DOCUMENTATION_STATUS.md` | Current documentation review/checklist |
| `../../tests/NAVIGATION_TESTING.md` | Navigation regression test commands and test-authoring rules |
| `../../tests/NAVIGATION_M6_STRESS_REPORT.md` | Final navigation stress/regression results |

