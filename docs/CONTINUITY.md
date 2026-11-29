# Blackwater Bay — Master Continuity Document

**Read this first in a new LLM session.** This document describes the current project state at the end of the September 20, 2026 navigation work. The live project files remain authoritative; this document is a continuity aid, not a substitute for reading the current `Blackwater_Bay.html`.

## 0. Current source-of-truth order

For mechanics and implementation, use this order:

1. `Blackwater_Bay.html` — authoritative runtime implementation.
2. `config/gameplay.json` — authoritative runtime tuning values when successfully loaded.
3. `docs/ARCHITECTURE.md` — implementation architecture and dependency notes.
4. `docs/DESIGN.md` — design intent and player-facing behavior.
5. `docs/mechanics/*.md` — detailed mechanics/rebuild specifications.
6. `docs/CONTINUITY_*.md` — chronological session history.
7. `docs/LESSONS_LEARNED.md` — pitfalls and durable engineering lessons.

When prose and live code disagree, the live implementation wins unless a deliberate feature change is being made. Record important discrepancies rather than silently normalizing them.

## 1. Current project state

The project is a browser-based, top-down 2D sailing/combat game for desktop browsers. The user is developing on Linux Mint and keeps a local Git repository.

The current project contains:

- top-down player sailing with momentum, wind influence, turning, island collision, and ship collision;
- player, merchant, warship, and fishing-vessel ship types using shared ship movement/collision infrastructure where appropriate;
- broadside cannon combat, surrender, plunder, sinking, ship-to-ship ramming damage, and ship sinking animations;
- procedural irregular islands, existing docks, villages, treasure hunts, gold, whales, dolphins, and fish schools;
- fishing-vessel AI with fish-school targeting, net deployment/pass/retrieval, fish cargo, existing-dock unloading, and navigation;
- island-aware navigation with patrol routing, patrol steering naturalness tuning, universal stuck recovery, warship attack routing, merchant flee routing, and fishing-vessel routing;
- a dependency-free automated navigation test harness and a browser-based Navigation Lab;
- synthesized audio, with wildlife-generated ambient sounds currently disabled.

## 2. Ship visual rules

**All moving ships are true top-down sprites.** Three-quarter/isometric/pseudo-3D ship artwork is prohibited because vessels rotate through arbitrary headings.

Canonical orientation:

```text
local +X = bow / forward
local -X = stern / transom
```

The renderer rotates the ship asset using `Ship.heading`.

Current visual scales:

```text
player    = 2.30
merchant  = 2.30
warship   = 2.30
fishing   = 1.85
```

These are presentation-only. Physical hull dimensions and gameplay balance remain separate.

The fishing net is a dedicated top-down sprite attached at the transom/local `-X` and trails behind the fishing vessel. The former three static wake lines are disabled; the particle wake remains available.

## 3. Current ship/gameplay mechanics

### Player

`The Wicked Wench` is player controlled, never surrenders, and follows the existing active → sinking → removed lifecycle.

### Merchant

Merchants are non-combatants with no functional cannon. They patrol, flee after damage, and use island-aware navigation for patrol and flee destinations. They do not intentionally ram.

### Warship

Warships patrol until the player enters aggro range, then enter the existing attack/orbit/broadside behavior. Attack orbit destinations now use island-aware navigation, so a blocking island can be routed around rather than crossed. Warships do not intentionally use ramming as a combat strategy.

### Ramming

Ship-to-ship ramming damage is collision-driven. Both vessels can take damage, the rammer receives reduced self-damage, closing speed increases damage, and broadside impacts are more damaging than bow/stern contacts. Merchant and warship AI do not steer toward ships to create ramming attacks.

### Fishing vessel

Fishing vessels are a separate population from the enemy cap. Their loop is:

```text
search school
→ approach
→ deploy nets
→ make fishing passes
→ retrieve nets
→ repeat until full
→ route to nearest existing dock
→ unload
→ search again
```

They use existing docks only. Fishing unloading is AI-only and does not pass through the player's `tryInteract()` repair path. They have no intentional combat objective.

## 4. World and wildlife

- 15 deterministic irregular islands.
- 6 existing docks, used by player repair and by fishing-vessel unloading/AI destinations.
- Villages on eligible islands; villages are non-destructible in the current design.
- 6 whales and 5 dolphin pods; attacking wildlife enrages the wildlife globally for the remainder of the run.
- 9 persistent fish schools; fish schools are separate from the whale/dolphin `wildlife` array and are not part of wildlife rage/combat.
- Wildlife sounds are currently disabled through `audio.wildlifeEnabled = false`.

## 5. Navigation completion

All six navigation milestones are complete.

| Milestone | Status | Purpose |
|---|---|---|
| 1 | **[x] COMPLETE** | Shared island-aware patrol routing |
| 2 | **[x] COMPLETE** | Patrol naturalness/regression tuning |
| 3 | **[x] COMPLETE** | Universal stuck detection and recovery |
| 4 | **[x] COMPLETE** | Warship attack / merchant flee integration |
| 5 | **[x] COMPLETE** | Fishing-vessel navigation integration |
| 6 | **[x] COMPLETE** | Stress and regression suite |

The complete navigation architecture is documented in `docs/mechanics/NAVIGATION.md` and the milestone history in `docs/mechanics/NAVIGATION_MILESTONES.md`.

## 6. Navigation architecture

Navigation is a target-to-route translator, not a replacement for ship physics:

```text
AI state chooses destination
        ↓
navigation plans a safe route
        ↓
existing steering follows route target
        ↓
existing Ship movement/wind/turn physics
        ↓
islandCollision() remains physical land authority
```

Rules:

- direct-route-first for open water;
- island-aware routes only when needed;
- route smoothing/lookahead is bounded and throttled;
- dynamic attack/flee/fishing targets are refreshed on a cadence rather than every frame;
- stuck recovery is an independent fail-safe that uses measured displacement and does not teleport;
- navigation never intentionally creates ramming behavior;
- navigation does not alter collision, combat, cargo, dock repair, or sinking mechanics.

## 7. Automated testing status

The project contains:

- `tests/navigation_test_suite.js` — dependency-free Node test runner tied to the live HTML navigation implementation;
- `tests/navigation_lab.html` — visual diagnostic scenarios;
- `tests/NAVIGATION_TESTING.md` — test instructions and authoring rules;
- `tests/NAVIGATION_M6_STRESS_REPORT.md` — Milestone 6 regression report.

Latest full regression result:

```text
Standard: PASS 42 | KNOWN GAP 0 | FAIL 0
Strict:   PASS 42 | KNOWN GAP 0 | FAIL 0
Repeat25: PASS 1050 | KNOWN GAP 0 | FAIL 0
```

The user has also manually playtested the navigation through the completed milestones to the best of their ability and reported that warships successfully navigate around islands while attacking.

Automated tests are not a substitute for browser playtesting of visual quality, feel, audio, or rare runtime timing issues.

## 8. Git workflow

The user has a local Git repository and wants the workflow kept simple.

Normal milestone process:

```text
download archive
→ extract archive
→ copy/replace project contents over local project
→ DO NOT replace .git
→ run navigation tests
→ manually test game
→ git add .
→ git commit -m "Complete <milestone name>"
```

See `docs/GIT_WORKFLOW.md`. Do not introduce advanced merge/rebase/cherry-pick instructions unless a real conflict requires them.

## 9. Current next-step posture

Navigation is currently complete through Milestone 6. Do not start another navigation milestone unless the user asks for additional navigation work.

For any new feature:

1. read the current live HTML and relevant mechanics docs;
2. identify affected systems and preservation invariants;
3. update the relevant mechanics documents;
4. add or extend automated tests when practical;
5. manually test the actual game when possible;
6. update continuity and lessons learned before ending the session;
7. provide a complete project archive.

## 10. Important preserved functionality

Do not accidentally break:

- existing dock repair with `E` / right click;
- existing six-dock world geometry;
- player interaction priority: surrendering ship → treasure → dock repair;
- shared ship collision and ramming rules;
- merchant non-combat intent;
- warship broadside/orbit combat behavior;
- fishing-vessel fish-school loop and existing-dock unloading;
- top-down ship orientation;
- ship sinking state and animations;
- wildlife rage behavior and current wildlife sound-off setting;
- deterministic world generation;
- synchronized external/embedded configuration;
- navigation regression harness.

## 11. Session history summary

### Ship visual enhancement
Supplied pirate/merchant/warship artwork was integrated as true top-down assets. Multiple visual scale corrections were made after user playtesting; current player/merchant/warship scale is 2.30, preserving physical hull dimensions.

### Ship sinking animations
Pirate, merchant, and warship sinking animations were added as rendering layers over the existing 2-second sinking state. The sinking state machine and payout behavior were preserved.

### Wildlife sound change
Wildlife-specific ambient sounds were turned off while the rest of the audio system remained available.

### Fish schools
Nine slow-moving schools were added as separate ambient resource populations for future fishing gameplay.

### Fishing vessels
Fishing vessels were added with top-down art, a transom-towed trawl net, fish cargo, fish-school targeting, repeated fishing passes, existing-dock unloading, sinking visuals, and shared ship mechanics where relevant. No new docks were created.

### Ramming
Ship-to-ship ramming was changed from soft collision only to collision damage with speed/directional effects. Merchants and warships were explicitly not given intentional ramming AI.

### Navigation
The navigation project was deliberately broken into six milestones and completed sequentially. Milestones 1–6 now cover island-aware routing, natural patrol steering, generic stuck recovery, combat-state integration, fishing integration, and stress/regression testing.

### Documentation/testing
The project now contains a mechanics index, detailed mechanic documents, continuity files, a lessons-learned document, a simple Git workflow document, a navigation milestone tracker, a navigation testing guide, a visual Navigation Lab, and a Milestone 6 stress report.

## 12. Human-session note

The user may replace project files from LLM-delivered archives using the simple Git workflow. New sessions should avoid assuming the absolute local path, Git branch name, or commit hash; ask/read the user's current repository state when necessary.
