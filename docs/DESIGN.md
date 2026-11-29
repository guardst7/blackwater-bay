# Blackwater Bay — Design Document

**Game:** Blackwater Bay — a top-down 2D pirate sailing & plunder game
**Platform:** Single self-contained HTML file, runs in any modern desktop browser (built/tested for Firefox on Linux), no install, no server, no internet required after first load (one optional Google Fonts request with local fallback).
**Engine:** None — raw HTML5 Canvas 2D + vanilla JavaScript.

This document describes *what the game is and how it should feel*. See `ARCHITECTURE.md` for *how it is built*, `CONTINUITY.md` for *where development currently stands*, and `LESSONS_LEARNED.md` for *pitfalls already discovered*.

---

## 1. Vision & Pillars

The player is a lone pirate captain sailing a top-down, chart-like ocean full of islands, sailing ships, and wildlife. The fantasy is **swashbuckling opportunism**: hunt weaker ships for gold, avoid or fight navy patrols, repair at friendly-looking docks, and decide how far you're willing to push your luck against the villages and sea creatures that share the map with you.

Design pillars, in priority order:

1. **Readable at a glance.** Top-down chart view, high-contrast silhouettes, minimal UI chrome. The player should always be able to tell friend from foe, threat from ambience, at a glance.
2. **Momentum-based sailing feel.** Ships are not cars. Turning is sluggish at low speed, drag is soft, wind matters. Movement should reward planning a turn in advance, not twitch-steering.
3. **Risk you choose, not risk imposed on you.** Combat with merchants/warships is the "default" gameplay loop and is always safe-ish (you can flee, repair, out-heal with dock repairs). Attacking villages or wildlife are *optional, escalating, self-inflicted risks* the player opts into for flavor/challenge — not required to progress, and clearly telegraphed before the player commits (start-screen warning + first-hit toast).
4. **Ambience sells the world.** Wildlife, weather (wind), and villages exist even if the player never interacts with them — the world should feel alive independent of the player's combat loop.
5. **No dead ends.** The player cannot get permanently stuck (soft push-out collision with islands), cannot run out of enemies (respawn timer), and cannot be griefed off-screen (camera always re-centers, minimap always shows relative position).

---

## 2. Core Loop

1. Sail the open water, optionally following the wind for a speed bonus.
2. Spot a ship on the minimap or on-screen (merchant = tan sails/slow/no guns; warship = grey/navy sails, will shoot back).
3. Close to cannon range, aim with the mouse, fire broadside cannons at whichever side of your ship faces the cursor.
4. Reduce the target to ≤25% health → it "surrenders" (white flag, stops fighting/fleeing).
5. Get close and press **E** to plunder it for a burst of gold (better payout, non-lethal), or finish it off with more cannon fire to sink it (smaller automatic payout, no button press needed).
6. Return to any dock and press **E** while stationary-ish to repair lost hull.
7. Repeat, with occasional voluntary side-content: shoot at a village (draws arrow fire, minor chip damage) or a whale/dolphin (permanently turns all wildlife hostile and ramming for the rest of the run).
7b. Plundering a ship sometimes hands over a treasure map to Queen Victoria's stolen gold, buried near an island's shore. Follow the HUD compass (or the minimap's pulsing gold X) there and press **E** in range to dig it up for a one-time bonus payout — see §5b.
8. Run ends when the player's hull reaches 0 (sunk) → end screen with stats → restart.

There is currently **no explicit win condition** — this is an endless arcade "survive and profit" loop, not a level-based game. See §8 for expansion ideas.

---

## 3. Controls

| Input | Action |
|---|---|
| `W` / `↑` | Throttle forward (accelerate toward max speed) |
| `S` / `↓` | Throttle reverse (slower max reverse speed) |
| `A` / `←`, `D` / `→` | Turn the ship (rate scales with current speed — barely turns while dead in the water) |
| Mouse move | Aim (determines which broadside — port or starboard — will fire) |
| Left click / `Space` | Fire broadside cannons (3 balls, small spread, on cooldown) |
| `E` / Right click | Context action: plunder a surrendering ship, dig up treasure, *or* repair at a nearby dock (whichever applies; plunder takes priority, then treasure, then repair) |
| `H` | Toggle the bottom control-hint bar |
| Mute button (bottom-left) | Toggle all audio |

Controls are intentionally minimal — no inventory, no menus mid-game, no numbered hotkeys. This should stay true for any future features unless there's a strong reason to add UI complexity.

---

## 4. Entities & Stats

All numeric balance lives in `spawnEnemy()`, `resetGame()`, and the `SeaCreature`/village generation functions in the code — treat the table below as documentation of *current* values, not a separate source of truth. If you change a number in code, update it here too.

### 4.1 Player ship — "The Wicked Wench"
- Hull 120 HP, max speed 165, turn rate 1.7 rad/s, cannon range 520, cannon damage 13/ball (×3 balls per broadside), cannon cooldown 1.1s.
- Never surrenders, never AI-controlled, never auto-sinks for gold.

### 4.2 Merchant ships (tan sails, "Fat Duchess" etc.)
- Hull 55 HP, speed 95, turn rate 1.0, **no cannons** (`cannonRange: 0`, effectively cannot fire).
- AI: patrols between random waypoints / docks; when damaged, flees away from the player using the shared island-aware navigation layer and preserves the existing flee-state behavior.
- Gold value 50–110 (before the 0.6×/1.5× sink-vs-plunder multiplier, see §5).

### 4.3 Warships (grey/navy sails, "HMS ..." names)
- Hull 90 HP, speed 150, turn rate 1.5, cannon range 480, cannon damage 9/ball, cannon cooldown 1.5s.
- AI: patrols until the player enters `aggroRange` (650), then orbits the player at ~70% of cannon range trying to keep broadside-on and fires whenever roughly aligned.
- Gold value 70–130.

### 4.4 Enemy population
- Enemy cap: 9 alive at once. New enemy spawns on a random 7–14s timer whenever under the cap, ~42% chance warship / 58% chance merchant. Spawns try to avoid materializing within 900 units of the player.

### 4.5 Wildlife — whales & dolphins
Purely ambient by default; see §6 for the "attack them" consequence.
- **Whales** (6 spawned): body 78×26, base speed 34. Spend most of their time nearly invisible ("under", ~10% opacity), cycle to "rising" → "surfaced" (breach + blow spout 1–2×, visible ripples) → "diving" → back under. Full under→under cycle is roughly 15–35 seconds.
- **Dolphins** (5 pods of 3–5, ~20–25 total): body 30×11, base speed 62, travel in loose pods, surface more often than whales, and periodically leap (a short sine-arc "jump" with splashes at takeoff/landing).
- Neither type has HP or can normally be killed — they are environmental dressing, not combat targets, **unless provoked** (§6).

### 4.6 Villages
- Not every island has one: only islands with `radius >= 205` are eligible, and only ~45% of those get one (`rng() > 0.45` skip).
- 5–10 huts arranged in an arc along the coastline, centered on the island's dock angle if it has one (so the village reads as "the settlement behind the dock"). Huts render with a door and window for readability at a glance, sized to be clearly visible without dominating the island.
- ~30% of huts have a periodic smoke wisp for atmosphere, regardless of alert state.
- Villages are otherwise passive scenery until attacked (§6). When alerted, a villager figure (legs, tunic, head, a curved drawn bow with a visible string and a nocked arrow) appears just outside each hut, sized to be easy to spot on the coastline.

### 4.7 Fish schools
- Nine persistent schools move slowly across the world. Fish schools are separate from whale/dolphin wildlife and are not part of combat or wildlife rage. They are the resource population for the fishing-vessel system.

### 4.8 Fishing vessels
- Three AI fishing vessels operate independently of the enemy population cap. They find fish schools, tow a top-down trawl net from the transom, make repeated fishing passes until the 120-fish hold is full, navigate to the nearest existing dock, unload, and repeat. They use merchant-equivalent movement/collision/surrender/sinking conventions where relevant but have no offensive combat objective or intentional ramming behavior.

---

## 5. Combat & Plunder Detail

- **Broadside firing**: cannons fire from whichever side of the ship (port/starboard, i.e. perpendicular to heading) is closer to facing the mouse cursor (for the player) or the target (for AI). Three balls per broadside with a small angular spread, each ball inherits the firing ship's current velocity (so a moving ship's shots lead/trail slightly like real momentum).
- **Surrender mechanic**: once an AI ship's health drops to ≤25% of max, it stops fighting/fleeing and displays a white flag + "surrendering" label. This is the intended way to get the better gold payout.
  - **Plunder** (press `E` within ~140 units of a surrendering ship): `goldValue * 1.5`, ship is removed instantly and silently (no sink animation), toast + coin sound + "plunder" jingle.
  - **Sink** (keep shooting until health hits 0): `goldValue * 0.6`, ship plays a 2-second sink animation (bubbles, slow drift) before being removed, toast + sink sound.
  - Plundering is deliberately the better economic choice — this rewards the player for restraint/skill (stopping fire in time) rather than pure DPS.
- **Repair**: press `E` within ~170 units of a dock's center while your hull is below max. Heals 35% of max health per press (no cooldown currently other than needing to be near a dock — a player can spam it while sitting still). This is intentionally generous; see `LESSONS_LEARNED.md`/`CONTINUITY.md` for balance notes if this needs tightening.
- **Wind**: a slowly-drifting global wind direction (changes target heading every 20–40s, eases toward it) gives up to ±22% speed multiplier depending on how closely the ship's heading aligns with sailing *with* the wind vs. into it. Applies equally to the player and all AI ships.

### 5b. Treasure maps
- Every time the player plunders a surrendering ship, there's a chance (`TREASURE_MAP_CHANCE` in code, currently `0.65` — a deliberately high **testing** value, see `CONTINUITY.md`) to also receive a treasure map to Queen Victoria's stolen fortune, buried near the shoreline of a random island. Only one map/hunt is active at a time.
- Getting a map is a pure bonus with zero risk or button-press required — it's meant to reward the same "close in and plunder" restraint that the surrender mechanic already rewards (pillar 3's "risk you choose" doesn't really apply here since there's no downside; this is closer to pillar 4's ambience/delight and a shot of "ooh, a bonus" excitement).
- A brief animated parchment "map reveal" card appears on-screen (auto-dismissing, never blocks input) showing the real target island's coastline with an X and a compass rose, followed by a persistent HUD panel (an arrow + live distance, updated every frame) pointing toward the spot, plus a pulsing gold X drawn both in the world (on the correct stretch of beach) and on the minimap.
- Sailing within range and pressing **E** digs it up for a one-time gold bonus (220–480g, rolled once per map) with a gold particle burst and a bigger fanfare than the regular plunder jingle.
- No risk, no failure state, no timer — a map never expires and there's no way to "miss" or "lose" one once granted.

---

## 6. Village & Wildlife Aggression (escalation content)

These two systems exist to give the player **optional, clearly-telegraphed extra danger** beyond the core ship-combat loop. Both are explained on the start screen before the player can act.

### 6.1 Attacking a village
- Any player cannonball that lands within ~70 units of a hut (or ~140 units of the village's central point) sets that village's `alerted = true` for 14 seconds, refreshed on further hits.
- While alerted, each hut's villager (the larger drawn figure described in §4.6) independently fires arrows at the player on a 1.6–2.8s random cooldown, only if the player is within **380 units** (`ARROW_RANGE`) and actively `state === 'active'` (not already sinking). 380 is a deliberately shorter true engagement range than any ship's cannon range (player 520, warship 480) — arrows are a close-quarters, coastal threat, not something that reaches out as far as ship-mounted guns.
- Each arrow is aimed with a **partial predictive lead**: the archer computes the travel time to the player at `ARROW_SPEED` (300 units/s), then aims at the player's current position offset by roughly half of `player velocity × that travel time` — a rough-and-ready "lead the target" the way a person with a bow, not a fire-control computer, might. A small random angular jitter is added on top so shots aren't perfectly deterministic.
- Arrows render with a short fading trail (visually consistent with how cannonballs are rendered) and a small launch puff where they're loosed, so the player can actually see incoming fire rather than just taking chip damage with no visible cause.
- Arrows do **1 damage each** and cannot meaningfully threaten the player — by design this is flavor/harassment, not a real fail state. It exists purely to make attacking a village feel like *a choice with a consequence*, not a free action.
- After 14 seconds with no further hits on that village, it stands down (villagers "go back inside," no more arrows) automatically.
- Villages have no health and cannot be destroyed or "conquered" in the current build — there is no loot, victory state, or permanent change from attacking one.

### 6.2 Attacking wildlife
- A single player cannonball hitting *any* whale or dolphin sets a **global** flag (`wildlifeEnraged = true`) and flips `enraged = true` on **every** `SeaCreature` currently in the world simultaneously — pods and whales far from the incident react instantly (this is intentional: "the sea itself turns on you," not a localized aggro radius).
- Enraged creatures: always fully visible, ignore their normal breach/dive/leap state machine, home in on the player's live position every frame, and move much faster (≈2× base speed).
- On contact with the player (distance below combined hit radii) they deal a chunk of real damage — **whales 16–24, dolphins 7–12** — on a 1.5s per-creature cooldown, and give the player a small speed "bump" on hit (cosmetic knockback feel).
- This state is **permanent for the remainder of that run** — there is no cooldown or way to appease enraged wildlife, only fleeing, dying, or restarting the game (`resetGame()` clears rage and every creature's `enraged` flag).
- This is intentionally much harsher than the village consequence: the request that motivated this feature explicitly wanted attacking wildlife to be a real, escalating, eventually-lethal threat, in contrast to villages being a non-threat harassment mechanic. Keep that asymmetry if extending either system.

---

## 7. Visual & Audio Direction

- **Palette**: navy/teal deep water, warm parchment/gold UI chrome, weathered wood browns — a "ship's log / treasure map" aesthetic. CSS custom properties for the palette live at the top of the `<style>` block (`--ink`, `--parchment`, `--gold`, `--sea-deep`, etc.) — reuse these rather than hardcoding new colors in UI work.
- **Typography**: `Pirata One` / `IM Fell English` display faces via Google Fonts `@import`, with a Georgia/Times/serif fallback stack so the UI still looks intentional if the font request fails (offline play, blocked network, etc.).
- **Islands**: procedurally-outlined coastlines (see `ARCHITECTURE.md` §"World Generation") with a sand ring, shallow-water halo, animated dashed surf line, directional-gradient land shading, fixed grass-texture speckle, optional rock outcrops, and hand-drawn tree clusters. This replaced an earlier "overlapping circles" approach that looked broken — **do not go back to circle-blob islands** (see `LESSONS_LEARNED.md`).
- **Ships**: moving vessels use dedicated true top-down sprites rotated by ship heading. The sprite presentation scale is separate from physical hull dimensions. Fishing vessels additionally use a dedicated top-down trawl-net sprite at the transom; long static three-line wake guides are disabled.
- **Wildlife**: also pure vector — whale/dolphin bodies, dorsal fins, tail flukes drawn with canvas paths, opacity-driven "under the surface" fade.
- **Villages**: small vector huts (walls + diamond thatched roof) with an optional stick-figure villager that only renders while alerted.
- **Particles**: a single generic particle system handles splashes, muzzle smoke, wake, bubbles, blow-spout mist, chimney smoke, and hit sparks — all differ only by the parameters passed to `addParticle()` (see `ARCHITECTURE.md`). New effects should reuse this system rather than inventing a parallel one.
- **Audio**: 100% synthesized at runtime via the Web Audio API (`Audio2` object) — oscillator tones + filtered noise bursts. No audio files are loaded, so there's nothing to fail to load and no asset licensing to worry about. Wildlife-generated ambient/ram sounds are currently disabled by `audio.wildlifeEnabled = false`; other game sounds remain enabled. Every gameplay event that needs a sound should get a small dedicated method on `Audio2` (see existing `cannon()`, `hit()`, `splash()`, `splashSoft()`, `blow()`, `sink()`, `coin()`, `plunder()` for the pattern).

---

## 7.1 Navigation and testing current state

All six planned navigation milestones are complete. Ships now use island-aware route planning for patrol, warship attack positioning, merchant flee movement, and fishing-vessel school/dock destinations. A generic stuck-recovery fail-safe is shared by non-player ships. Navigation is direct-route-first, throttled, and built on the existing Ship movement/collision systems.

The project includes a dependency-free Node navigation test suite and a browser Navigation Lab. These are regression tools, not replacements for human gameplay testing.

---

## 8. Known Gaps / Ideas for Future Content

Nothing below is currently started. Cross-check `CONTINUITY.md` and the mechanic index before assuming any backlog item is still un-built.

- **Win condition / progression**: currently endless. Could add a gold target, a "most wanted" difficulty ramp, named/unique bounty ships, or a home port you can retire to.
- **Upgrades**: spend gold on hull/cannon/speed upgrades at a dock. Currently gold is purely a scoreboard number.
- **Village consequences with teeth**: right now villages are a pure-harassment sideshow. A future pass could let sustained attacks actually damage/burn the village, permanently remove it, or have consequences (bounty hunters spawn) — but see §6.1's intentional design reasoning before changing the balance.
- **Wildlife de-escalation**: currently rage is permanent-until-restart by design (see §6.2). If this proves too punishing in playtesting, consider a very long decay timer rather than removing the mechanic outright — the "you really shouldn't have done that" feeling is the point.
- **Persistence**: no save/load exists. `localStorage` is explicitly avoided in this codebase so far (not needed, single-session play) — if adding persistence, use it carefully and behind a feature check, since this file may later be published as a hosted Artifact where storage rules differ (see `LESSONS_LEARNED.md`).
- **Mobile/touch input**: currently keyboard+mouse only; no touch handling exists.
- **Difficulty scaling over time**: enemy spawn rate/composition is currently static regardless of elapsed time or player gold.

---

## 9. Continuity document file format — read this if you're an LLM picking up this project

`CONTINUITY.md` (no suffix) is the **fixed baseline** — the original "where we left off" document. As of this note, it is treated as **frozen**: future editing sessions do not overwrite it or add their updates into it directly. Instead, every session that changes the game appends its own updates as a **new, separate file** named:

```
CONTINUITY_yyyyMMddHHmmss.md
```

— a timestamp (year, month, day, hour, minute, second, no separators) appended to the same base name. Example: `CONTINUITY_20260917223012.md`. This means:

- **`CONTINUITY.md` is the starting point.** Always read it first — it's the ground truth for the project's state up through the session that most recently rewrote it wholesale (see its own history for exactly when that was).
- **`CONTINUITY_yyyyMMddHHmmss.md` files are chronological continuations.** Each one documents what changed *since the previous continuity document* (whether that previous document is `CONTINUITY.md` itself or an earlier dated file) — new features, new chronological-history entries, new open questions — rather than re-stating everything from scratch. They follow the same internal structure as `CONTINUITY.md` (current feature state / not-implemented list / chronological history / verification status / open questions) scoped to *what's new*.
- **Reading order**: `CONTINUITY.md` first, then every `CONTINUITY_*.md` file present, sorted by the timestamp in the filename **ascending** (oldest to newest). The filename format is deliberately sortable as plain text for this reason. The file with the highest (most recent) timestamp reflects the most current state of the project; if it conflicts with an earlier file or with `CONTINUITY.md`, the most recent dated file wins.
- **Why this exists**: it preserves a full, non-destructive audit trail of every session's changes instead of each session silently overwriting the last one's account of "what's done," while still keeping the *most recent* file short (you only need to read the newest one plus the baseline to get fully current — the intermediate files matter mainly for archaeology/history, not for figuring out current state, *except* that "current state" should still be cross-checked against the live `.html` file per `CONTINUITY.md` §4's verification caveats).
- **Timestamp convention**: use the actual real-world date/time the file is written (UTC is fine; don't worry about timezone precision — this is for ordering, not auditing to the second).
- If a session makes no game changes (pure Q&A, no edits to the `.html` or other docs), it does not need to produce a new continuity file.


## 10. Ship visual language

Ships should read as small, polished illustrated assets rather than flat geometric markers. The player vessel is a compact **single-mast sloop** with a blue pennant; hostile vessels use **two masts** and warmer/red flags. Hulls use layered wood tones, visible deck planks, hatch/grating details, gunports where appropriate, curved billowed cream sails, rigging, and a bowsprit.

The reference composition is an art direction target, not a literal scale reference: the in-game renderer intentionally applies smaller presentation scales so ships remain proportionate to islands, huts, docks, and wildlife.


## 10.1 Ship orientation rule

All mobile vessels use a **top-down** presentation. The village huts are the exception that intentionally use a three-quarter perspective. A ship's bow always corresponds to its movement heading; no pseudo-3D vertical projection is applied to the hull or sails. The visual renderer may use curved paths, shading, planking, and billowed sail outlines, but those details must remain in the same top-down coordinate plane so a turning vessel never appears to change its intrinsic direction.
