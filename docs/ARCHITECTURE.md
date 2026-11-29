# Blackwater Bay — Architecture Document

This describes **how the game is built**: file layout, runtime structure, coordinate systems, and each major subsystem. Pair with `DESIGN.md` (what it should feel like) and `CONTINUITY.md` (what's actually done as of the last session).

---

## 1. High-level facts

- **Game source**: the playable code remains in one HTML file, while tunable gameplay settings now live in `config/gameplay.json`. There is no build step, no bundler, no package.json, and no external JS dependency.
- **Runtime dependencies**:
  - Google Fonts `@import` in `<style>` for `Pirata One` / `IM Fell English` (has a serif fallback stack, so it degrades gracefully offline).
  - `config/gameplay.json` is the only game-owned runtime data file. It is fetched at startup; if unavailable, the HTML uses its embedded defaults.
  - Google Fonts `@import` in `<style>` for `Pirata One` / `IM Fell English` (has a serif fallback stack, so it degrades gracefully offline).
  - No CDN scripts, no images, no audio files. All visuals are canvas-drawn vectors; all audio is synthesized with Web Audio.
- **Rendering**: a single full-window `<canvas id="gameCanvas">`, 2D context, manually DPR-scaled (`ctx.setTransform(DPR,0,0,DPR,0,0)` on resize, capped at `DPR=2` for perf).
- **Loop**: classic `requestAnimationFrame` loop in `frame(now)`, delta-time based (`dt` clamped to `0.05` max to avoid huge jumps on tab-switch).
- **No frameworks**: vanilla JS, ES2015+ (classes, arrow functions, template-free string concat in a few spots). No React/Vue — do not introduce one; this file is intentionally dependency-free so it works as a static download with zero setup on any machine with a browser.

Why the game code remains single-file: the project was intentionally kept simple and dependency-free. **When using the external configuration, serve the project over HTTP/HTTPS** (for example `python3 -m http.server 8000`) because browsers can block `fetch()` from a `file://` page. Direct double-click still works through the embedded configuration fallback, but external JSON edits require a local server. See `CONFIGURATION.md`.

---

## 2. File layout (top to bottom)

The `<script>` block is organized into clearly-commented sections, in this order. Use this as your map when editing — grep for the section-comment banners (`// ---...---`) to jump around.

1. **External configuration loader** — `DEFAULT_CONFIG`, `loadGameConfig()`, and `CONFIG`. The loader fetches `config/gameplay.json`, validates its schema version, deep-merges it over the embedded defaults, and falls back safely if the external file cannot be loaded.
2. **Utility functions** — `clamp`, `lerp`, `dist`, `angDiff`, `randRange`, `choice`, `makeRNG` (seeded mulberry32 PRNG).
3. **`Audio2`** — the synthesized audio system (see §7).
4. **Canvas setup** — `canvas`, `ctx`, DPR handling, `resize()`.
5. **World generation** — `WORLD` (size constant), the module-level `rng` (seeded with a fixed integer so the *world layout* — islands/docks/villages — is deterministic across reloads/restarts), `makeCoastline`, `radiusAt`, `islandPolygonPoints`, `genIslands`, `genDocks`, `genVillages`, then the actual `const islands = genIslands(); const docks = genDocks(islands); genVillages(islands, docks);` calls that build the world **once, at script load**. `islandCollision`, `nearestDock`, `findClearSpawn` are the query helpers built on top of that data.
6. **Wind** — `wind` state object + `updateWind` + `windBonus`.
7. **Particle system** — generic `particles` array, `addParticle`, `updateParticles`, `floatingGold` (a parallel, simpler "rising gold-amount text" array used only for plunder/sink payouts).
8. **`SeaCreature` class + wildlife spawn/update/draw** — whales & dolphins (§6 below).
9. **`updateVillages(dt)`** — village smoke + alert/archer logic (depends on `wildlife`/particle helpers already being defined, and on `player`/`islands` which are defined later/earlier respectively — see §4 on hoisting).
10. **Cannonballs** — `cannonballs` array, `fireCannonball`, `updateCannonballs` (this is the function that detects hits against islands/villages, wildlife, and ships — the three "what did I just shoot" branches), `splashAt`.
11. **Arrows** — `arrows` array, `fireArrow`, `updateArrows`, `drawArrows`, `alertVillage`, `tryVillageAlert`.
12. **`Ship` class** — player and all AI ships share this one class (see §6).
13. **`pickWaypoint`, `shipNames`, `pickName`** — AI patrol destinations and name pools.
14. **Game state globals** — `enemies`, `player`, `camera`, `toasts` (currently unused array, DOM toasts are used instead — see `LESSONS_LEARNED.md`), `gold`, `kills`, `gameState`, `elapsed`.
15. **`awardGold`, `showToast`, `allShips`, `spawnEnemy`, `resetGame`** — economy + enemy population + the "start a new run" entry point.
16. **Input handling** — `keys` map, mouse tracking, `tryFire`, `tryInteract` (the plunder/treasure-dig/repair logic, triggered by either the `E` key or a right-click — `canvas`'s `mousedown` handler calls `tryInteract()` directly on `e.button===2`, with `contextmenu` preventDefault'd on the canvas so right-click doesn't pop the browser menu mid-game).
17. **HUD wiring** — direct DOM references (`healthFillEl` etc.) and small update helpers. No virtual DOM, no framework — HUD is plain `style.width` / `textContent` mutation each frame.
18. **Rendering functions** — `drawWater`, `drawSmoothPolygon`, `drawIslands` (also draws docks-adjacent villages inline), `drawDocks`, `drawTreasureMarker`, `drawParticles`, `drawCannonballs`, `drawFloatingGold`, `drawMinimap`, `drawMapRevealCanvas` (the treasure-map reveal card's own small canvas, drawn once per grant rather than every frame — see §9b).
19. **Main loop** — `lastTime`, `spawnTimer`, `updateActionPrompt`, `endGame`, `frame(now)`, and the two button event listeners (`startBtn`, `restartBtn`) that kick the state machine from `'start'` → `'playing'` and `'ended'` → `'playing'`.

---

## 3. Configuration loading and runtime behavior

`config/gameplay.json` is the authoritative editable configuration. The HTML also contains `DEFAULT_CONFIG`, a synchronized fallback copy so the game remains playable when the JSON cannot be fetched. `CONFIG = await loadGameConfig()` resolves before world generation begins, so all top-level generation calls consume the same selected configuration.

The loader uses a deep merge: nested objects can be partially overridden without requiring the external file to repeat every setting, while arrays such as the coastline harmonic definitions replace the corresponding default array as a whole. A malformed JSON document, missing file, failed HTTP response, or unsupported schema version produces a console warning and activates the embedded defaults.

Because the external file is fetched at runtime, configuration editing is intended to be tested through HTTP/HTTPS rather than `file://`. The direct-open workflow remains functional through the fallback.

See `docs/CONFIGURATION.md` for the complete tuning guide.

## 4. Execution order & hoisting — read this before refactoring

JavaScript function **declarations** (`function foo(){}`) are hoisted with their full body, so a function defined late in the file can safely be *called* from code defined earlier, as long as the call happens at **runtime** (i.e., inside another function body, or inside a class method) rather than at **top-level parse time**.

This codebase relies on that repeatedly and intentionally — e.g. `SeaCreature.blow()` (defined around the wildlife section) calls `addParticle()` and `Audio2.blow()`, both of which are also fine regardless of physical order, and `genVillages` (defined before `islands`/`docks` exist) calls `radiusAt`/`choice`, which is fine because `genVillages` is only ever *invoked* after `islands` exists.

**The one thing that is NOT hoisted safely**: top-level `const`/`let` initializers that read another top-level `const`/`let` which hasn't been assigned yet ("temporal dead zone"). E.g. `const docks = genDocks(islands);` requires `islands` to already be assigned on the line above — this works today because the three world-gen calls are written in dependency order (`genIslands()` → `genDocks(islands)` → `genVillages(islands, docks)`) right next to each other. **If you add a new top-level world-gen step, keep it physically after its dependencies**, even though functions themselves can be declared anywhere.

Practical rule of thumb when editing: it's safe to add new *functions* anywhere in the file and call them from anywhere else. It is **not** safe to reorder the handful of top-level `const X = someFn(...)` calls (`islands`, `docks`, `wildlife`, `player` assignment in `resetGame`, etc.) without checking what they depend on.

---

## 5. Coordinate systems

- **World space**: the actual simulation space. `WORLD.size = CONFIG.runtime.worldSize` (a 6400×6400 square, origin at `(0,0)`). All entity `x`/`y`, all island/dock/village coordinates, are world-space.
- **Screen space**: `W`/`H` (current viewport size in CSS pixels, updated on `resize()`). Canvas is DPR-scaled but all drawing code works in CSS-pixel screen space; the `ctx.setTransform` handles the DPR multiplication transparently.
- **Camera**: `camera = {x, y}` is the world-space coordinate of the screen's top-left corner. Converting world→screen is always `screenX = worldX - camera.x`, `screenY = worldY - camera.y`. Every draw function follows this pattern and viewport-culls using screen-space bounds checks (`if(sx < -N || sx > W+N || ...) continue/return;`) before doing any expensive drawing — **keep this pattern for any new drawable entity**, since the world is large (6400²) and there can be many entities (islands, ships, wildlife, particles, arrows).
- **Pseudo-height (`z`)**: purely a rendering trick, not a real third dimension. Particles (and leaping dolphins, and enraged-ram knockback... actually not ships, just particles + `SeaCreature.z`) can carry a `z`/`vz`/`gravityZ`, and `drawParticles`/`SeaCreature.draw` subtract `z` from the screen-space `y` before drawing, with a `gravityZ`-driven fall-back-to-0 integration in `updateParticles`. This is how blowhole spouts, chimney smoke, and dolphin leaps look like they rise/arc above the water despite the game being strictly top-down. See `LESSONS_LEARNED.md` for the exact mechanism if you need to extend it.

---

## 6. `Ship` class — shared by player & all AI

One class, one set of physics/rendering code, differentiated entirely by constructor options and `this.isPlayer` / `this.type` checks:

- **State machine** (`this.state`): `'active' → 'surrendering' (AI only, ≤25% HP) → 'sinking' (HP ≤ 0) → 'removed'`. The player never surrenders (only AI-owned ships get the surrender branch in `damage()`), and the player's own `state==='removed'` transition is what triggers `endGame()` in the main loop.
- **AI state machine** (`this.aiState`, AI ships only): `'patrol' → 'attack'` (warships, once player is within `aggroRange`) or `'patrol' → 'flee'` (merchants, once damaged). See `runAI(dt, world)`.
- **Physics**: `throttle` (-1..1, set directly for the player from keyboard, set by `steerToward()` for AI) drives a target speed, eased toward with a fixed acceleration; `turnInput` (-1..1) drives heading change, scaled by a `turnFactor` that's low at zero speed and ramps to full at max speed (ships "need way on" to turn well, per `DESIGN.md` pillar 2). Position update does a soft island-collision push-out (`islandCollision`) and a soft ship-ship push-apart (checked against `allShips()` every frame in `update()`). When an overlap has sufficient closing speed, the pair also passes through `resolveShipRamDamage()` for speed- and impact-angle-dependent hull damage. That helper never steers ships, and incidental AI-vs-AI ramming suppresses damage-triggered AI state changes.
- **Cannon firing**: `fireBroadside(targetX, targetY)` picks port-or-starboard by comparing angular distance from each broadside normal to the target direction, fires 3 `cannonball`s with a small angular spread and per-ball position offset along the hull, and spawns muzzle-smoke particles. Shared verbatim by player (`tryFire()` passes the mouse world position) and AI (`runAI`'s attack branch passes the player's position, gated by an alignment check so AI only fires when roughly broadside-on).
- **Rendering** (`draw(g, camera)`): ships use the reference PNG assets in `assets/ships/`, selected by `this.type`, anchored to the existing gameplay hull length and preserving sprite aspect ratio. `Ship.heading` remains the authoritative rotation. Non-player health/surrender UI is screen-aligned. The pirate player has an additional **render-only sinking animation** that clips the existing sprite into breaking pieces, adds water rings, bubbles, and debris, and runs entirely from `state === 'sinking'` + `sinkTimer`; it does not modify physics, collision, AI, rewards, or removal timing.

---


### Ship wake and fishing-net layering

The ship renderer uses wake particles rather than long static three-line wake strokes. Fishing-net visuals are rendered before the fishing hull sprite and extend from local `-X` at the transom. This ordering and orientation are rendering contracts; gameplay movement and fish collection logic must remain independent of them.

## 6a. Island-aware navigation (Milestone 1)

Patrol navigation now has a dedicated routing layer between AI destination selection and `Ship.steerToward()`. The layer is direct-route-first: unobstructed patrol targets remain direct, while island-blocked targets are routed through safe candidate points generated from the existing irregular coastline model. The corrective Milestone 1 revision limits graph construction to islands near the blocked corridor, validates active routes periodically rather than every frame, and never falls back to direct steering into a blocked target. An actual island collision invalidates the active route so the next AI update can replan from the pushed-out position. Route planning does not replace ship physics, does not teleport vessels, and does not bypass `islandCollision()`.

## 6b. Patrol naturalness tuning (Milestone 2)

Patrol route following uses bounded lookahead across already-safe route points and turn-aware throttle easing. Lookahead is refreshed on the same throttled cadence as route validation and a short course-change cooldown prevents rapid forward/backward target switching. A patrol ship slows before meaningful course corrections, while the existing `Ship.steerToward()` and movement physics remain authoritative. The current island ring offset is 40 world units to provide additional turning clearance.

Milestones 1 and 2 established the shared patrol route. Milestone 4 now extends that same routing layer into warship attack orbit movement and merchant flee movement through a throttled dynamic-target bridge. Fishing-vessel destinations remain intentionally outside the shared navigator until Milestone 5. See `docs/mechanics/NAVIGATION.md` and `docs/mechanics/NAVIGATION_MILESTONES.md`.

## 7. `SeaCreature` class — whales & dolphins

One class, two `type`s (`'whale'` | `'dolphin'`), covering both the ambient state machine and the enraged-ramming behavior in the same `update(dt, player)` method (branches at the very top on `this.enraged`):

- **Ambient behavior** (not enraged): a `state` machine per type —
  - Whale: `under → rising → surfaced (blows spout 1-2x, emits ripples) → diving → under`, each with randomized timers (roughly 15–35s full cycle). `visibility` (0..1, used as `globalAlpha` in `draw()`) eases toward a per-state target every frame rather than snapping, so transitions fade smoothly.
  - Dolphin: `under → surfaced (occasionally leaps via a sine-arc z, splashes at takeoff/landing) → under`, shorter timers, higher base `visibility` floor even while "under" (dolphins are shallower swimmers than whales, by design).
  - Both share a generic wander/steer block at the bottom of `update()`: a slowly-changing `targetHeading`, island-avoidance override (reuses `islandCollision`, same helper ships use), and clamped-turn-rate steering toward `targetHeading`.
- **Enraged behavior** (`this.enraged === true`): skips the whole state machine, forces `visibility = 1`, sets `targetHeading` to point directly at the live player position every frame, and roughly doubles `speed`. The shared steering/movement block at the bottom of `update()` still runs (so enraged creatures still avoid islands), and a ramming-damage check runs *after* movement: if within combined hit radii and the per-creature `ramCooldown` has expired, calls `player.damage(...)` and resets the cooldown (whales 16–24 dmg/1.5s cooldown, dolphins 7–12 dmg/1.5s cooldown).
- **Global rage trigger**: `triggerWildlifeRage()` sets the module-level `wildlifeEnraged` flag (used only for the one-time toast) and sets `.enraged = true` on **every** entry in the `wildlife` array in one pass — there is no per-creature aggro radius or propagation delay by design (see `DESIGN.md` §6.2).
- **Spawning**: `spawnWildlife()` runs once at script load (`const wildlife = spawnWildlife();`), same lifetime as `islands`/`docks` — wildlife positions/state persist across `resetGame()` calls (only `enraged`/`ramCooldown` are explicitly reset in `resetGame()`; a new run does **not** re-place whales/dolphins).
- **Draw orientation convention**: inside `draw()`, `g.rotate(this.heading)` is applied *before* any body/fin/tail shapes are drawn, and `this.heading` is the same angle used to integrate movement (`x += cos(heading)*speed*dt`, etc.) — so **local +x is always the nose/forward direction, local −x is always the rear/tail**, for both whale and dolphin. Both fluke shapes (whale's, dolphin's) are built as a small polygon centered around a negative-x point with two lobes swept out to `±Wd*fraction`, mirroring each other across the local x-axis, then `closePath()`+`fill()`'d — the whale's is `-L*0.48` to `-L*0.62` (narrower sweep, `Wd*0.34`); the dolphin's is `-L*0.48` to `-L*0.7` (proportionally wider sweep, `Wd*0.55`, since a dolphin's tail reads as a bigger fraction of its body than a whale's). **If you ever add a new creature or touch these shapes, keep everything at negative x** — a fluke/tail accidentally placed at positive x will sit on top of the nose instead of the rear, mostly hidden under the body fill with only a sliver poking past the nose tip. That was exactly the original dolphin-tail bug (see the relevant `CONTINUITY_*.md` continuation files).
- **Dolphin body shape**: unlike the whale (still a plain ellipse — it hasn't needed a redesign), the dolphin's body is built with `drawSmoothPolygon()` (the same helper `drawIslands()` uses for coastlines) from a hand-placed ring of 14 `{x,y}` points running nose → one side → tail tip → other side → back to nose, each expressed as a fraction of `L`/`Wd`. This gives it a genuine tapered "torpedo" profile — narrow rounded beak, a distinct wider melon just behind it, then a taper down to a thin tailstock before the fluke — rather than a uniform-width ellipse. This redesign exists specifically because a plain ellipse-plus-fin at this scale reads as a featureless capsule (reported by the user as looking "like a condom," per the relevant `CONTINUITY_*.md` file) rather than as a dolphin; if the profile is ever tweaked, keep the beak → melon step deliberately abrupt and keep the tailstock narrow — smoothing those out is what caused the original complaint. The dorsal fin is a small curved sickle (two `quadraticCurveTo` calls) rather than a straight-edged triangle, there are two mirrored pectoral fins (one per side, via a `for(const side of [1,-1])` loop) instead of one, and the pale "belly" ellipse from the original version was replaced with a thin, low-opacity streak along the spine (a wet-skin sheen) rather than a wide pale oval, since the oval was part of what read as a bulge.

---

## 8. Cannonballs, arrows, and "what did I hit" resolution order

`updateCannonballs(dt)` is the single place that resolves what a player-or-AI cannonball collided with, in this fixed priority order **per ball, per frame**:

1. **Island** (`islandCollision`) — if hit, the ball is consumed, a water/sand splash spawns, and — *only if the ball's owner is the player* — `tryVillageAlert(cb.x, cb.y)` runs to check if the impact landed near a village's huts/center.
2. **Wildlife** (`wildlife` array, radius check against `bodyWid`) — if hit, the ball is consumed, a splash spawns, and — *only if the ball's owner is the player* — `triggerWildlifeRage()` runs.
3. **Ships** (`allShips()`, excluding the ball's own owner and any already-sinking/removed ship) — if hit, `s.damage(cb.dmg, cb.owner)` runs.

Only the **first** match consumes the ball (the `hit` flag short-circuits the remaining checks each frame) — a ball cannot, e.g., hit an island and a ship in the same frame. Note the explicit `cb.owner===player` guards on the village/wildlife triggers: enemy AI ships also fire cannonballs through the exact same `fireCannonball`/`updateCannonballs` path, and without that guard a stray warship shot could accidentally provoke a village or the wildlife rage against the player — this is intentional and should stay if the collision logic is touched.

**Arrows** (`arrows` array) are a parallel, simpler projectile system used only by alerted village archers → player: straight-line travel (no gravity, no `z`), a fixed lifetime derived from `ARROW_RANGE / ARROW_SPEED` (380 / 300, plus a small buffer), single collision check against the player only (`updateArrows`), 1 flat damage via `player.damage(1, null)`. `ARROW_RANGE` is intentionally well under every ship's cannon range so arrows read as a short-reach coastal threat. Each shot is aimed in `updateVillages` (not inside `fireArrow` itself, which stays a generic "aim at this point" function) using a partial lead computed from the player's current `velX()/velY()` and the estimated travel time to the target — imperfect on purpose, plus a small random angular jitter applied inside `fireArrow`. Arrows carry a short position trail (same visual idea as the cannonball trail) and spawn one small particle at launch. They do not interact with islands, ships, or wildlife at all (well — they do a cheap `islandCollision` check to despawn if they'd fly over land, but that's just cleanup, not gameplay).

---

## 9. World generation (islands/docks/villages)

All world content is generated **once**, at script load, using the seeded `rng` (`makeRNG(CONFIG.runtime.worldSeed)` — a fixed seed, so island/dock/village *placement* is identical every time the page loads; only ship spawns, AI behavior, wind, wildlife, etc. use further draws from the same `rng` stream and so are not independently reproducible run-to-run since they depend on real-time play).

- **Coastlines** (`makeCoastline`): NOT overlapping circles (see `LESSONS_LEARNED.md` for why that was abandoned). Instead, a **star-shaped radius-per-angle polygon**: 32 angle samples, radius at each = base radius modulated by 3 layered sine harmonics (low/mid/high frequency, random phase/amplitude per island) then lightly smoothed against neighbors. `radiusAt(island, theta)` linearly interpolates between the two nearest samples for any arbitrary angle — this is the function nearly everything else (collision, dock placement, tree/village placement, rendering) queries instead of touching `island.radii` directly.
- **Rendering the coastline** (`islandPolygonPoints` + `drawSmoothPolygon`): the same radius array, scaled by a multiplier (e.g. `1.55` for the shallow-water halo, `1.14` for wet sand, `0.86` for the land mass itself), is turned into a smooth closed path via quadratic-curve-through-midpoints (standard "smooth polygon" technique — avoids visible vertex kinks without needing a spline library).
- **Collision** (`islandCollision(x, y, r)`): for each island, compute the angle from island center to the query point, look up `radiusAt` at that angle, and compare distance. Returns a push-out vector (`{nx, ny, overlap}`) or `null`. This one function is reused by ship movement, wildlife movement, and cannonball/arrow despawn checks — it is the single source of truth for "is this point on land."
- **Docks** (`genDocks`): ~6 randomly chosen islands get one dock each, attached at a random angle using `radiusAt` so it visually touches the real coastline (not an approximate circle).
- **Villages** (`genVillages`): eligibility + placement logic described in `DESIGN.md` §4.6. Stored as `island.village = { huts: [...], tents: [...], campfire: {dx,dy}, centerAngle, alerted, alertTimer, emberTimer }` or `null`. Each hut carries its own render transform (`dx, dy, rot, s`), a `roofColor`, and independent `smokes`/`smokeTimer`/`archerCooldown` fields; each tent carries `dx, dy, rot, s, color`; the single `campfire` per village sits at the huts' centroid (plus a small random jitter) so it reads as the village's natural gathering point. `updateVillages(dt)` also ticks `village.emberTimer` and spawns rising ember particles from the campfire (same generic `particles` array as smoke/treasure sparkle, `kind:'ember'`).
- **Village rendering order** (inside `drawIslands`): huts, tents, and the campfire are collected into one `items` array and depth-sorted together by local `dy` (same back-to-front technique the trees already used) before drawing, so pieces that are near each other on a crowded island overlap in a sensible order instead of huts always drawing over tents or vice versa.
- **`hash01(x,y)`**: a tiny deterministic 2D hash (`sin`-based, no external dependency) used for **cosmetic-only** per-object variation — palm tree lean angle/frond jitter, campfire flicker phase — that must NOT consume the seeded world-gen `rng` stream. This distinction matters: `rng()` is a single ordered stream shared by every world-gen call (see §4's note on `genVillages` calling `radiusAt`/`choice` while being invoked after `islands` exists) — inserting a new `rng()` call anywhere in `genIslands`/`genDocks`/`genVillages` reshuffles every draw that comes after it for the rest of world generation (different island shapes, dock spots, village layouts, wildlife spawn points), which is expected and fine when you're deliberately adding new *placement* data (e.g. tents/campfire did consume new `rng()` calls, and that's fine — the world simply looks different from before, still deterministically reproducible from the same seed), but is usually not what you want for a purely visual per-object tweak. Use `hash01` for the latter.

---

## 9b. Treasure maps (Queen Victoria's stolen treasure)

- **Trigger**: `maybeGrantTreasureMap()` is called from `tryInteract()` immediately after a successful plunder (surrendering-ship branch), never from the sink path. It no-ops if a hunt is already active (`treasureHunt` non-null) — only one hunt exists at a time — otherwise rolls against `TREASURE_MAP_CHANCE` (currently `0.65`, deliberately high for testing/tuning; dial down to ~0.12–0.18 for a shipped balance so it stays a nice surprise).
- **Placement**: picks a random island via `choice(rng, islands)`, a random angle, and `rFrac` in `[0.80, 0.95]` — i.e. buried *close to the coastline* at that angle (`radiusAt(isl, angle) * rFrac`). This range is intentional: it keeps the mark within `TREASURE_DIG_RADIUS` (170, same order as the dock repair radius) of a ship that simply hugs the correct stretch of beach, since the game has no on-foot/landing mode and ships can never actually cross `islandCollision`. Do not lower `rFrac` much further without also either raising the dig radius or adding a real reachability check — a deep-inland mark could become undiggable.
- **State shape**: `treasureHunt = { island, angle, rFrac, markX, markY, reward, pulseT, sparkleTimer }`, `reward` rolled once at grant time (`randRange(rng,220,480)`). `pulseT` drives the glow/marker pulse, `sparkleTimer` gates the ambient sparkle particle cadence — both advanced in `updateTreasureHunt(dt)`, called unconditionally alongside the other gameplay updates inside the `gameState==='playing'` branch of `frame()`.
- **Digging**: `tryInteract()` checks `dist(player.x,player.y, treasureHunt.markX, treasureHunt.markY) < TREASURE_DIG_RADIUS` as the second priority (after the surrender-plunder check, before the dock-repair check) and calls `digUpTreasure()`, which awards `treasureHunt.reward` via the existing `awardGold` pipeline (so it also gets a floating-gold pickup and a toast, message: "Queen Victoria's stolen treasure"), fires a 30-particle gold burst reusing the generic particle system (`kind:'treasureBurst'`, same push/splice `particles` array — no new system introduced), plays `Audio2.treasure()`, and clears `treasureHunt` back to `null`. `updateActionPrompt()` has a matching branch (checked in the same relative order) so the "Press E" prompt appears once in range.
- **Visuals while active**:
  - `drawTreasureMarker(g)` — inserted into the render pipeline right after `drawDocks(ctx)` and before `drawParticles(ctx)` — draws a pulsing gold radial-gradient halo plus an outlined "X" at `markX/markY`, viewport-culled the same way every other drawable entity is (see §4/§12).
  - `updateTreasureHunt(dt)` periodically calls `addParticle(...)` with small upward-drifting gold sparkle particles at the mark (same generic `particles` array, `kind:'treasureSparkle'`).
  - `drawMinimap()` draws a small pulsing gold X on the chart at the mark's scaled position whenever `treasureHunt` is set.
  - The `#treasurePanel` HUD element (below the minimap) shows a rotating `➤` arrow (CSS `transform: rotate(...)`, angle computed each frame in `frame()` as `atan2(dy,dx)` in degrees — an absolute world bearing, same north-up convention as the minimap/wind arrow, not relative to the player's heading) plus the live distance in world units. It is toggled `hidden`/visible each frame based on whether `treasureHunt` is truthy.
  - On grant, `showTreasureMapReveal()` shows the `#mapReveal` overlay (a CSS-animated parchment card, `pointer-events:none` so it never blocks sailing/aiming, auto-hides itself after ~4.8s via a `setTimeout` tracked in `mapRevealTimer` so a fast second grant — not currently possible since only one hunt runs at a time, but relevant if that constraint is ever relaxed — restarts the timer cleanly) and calls `drawMapRevealCanvas()`, which draws the *actual target island's real coastline* (reusing `radiusAt`/`island.radii` at a fit-to-canvas scale) with a red X at the correct relative position and a small compass rose — this is a small dedicated `<canvas id="mapRevealCanvas">`, drawn imperatively like `drawMinimap()`, not a persistent per-frame animation loop of its own (it's static after being drawn once per grant).
- **Reset**: `resetGame()` sets `treasureHunt = null`, clears `mapRevealTimer`, and force-hides both `#treasurePanel` and `#mapReveal` — a new run always starts with no active hunt, consistent with gold/kills/etc. also resetting there. World geometry (which island *could* host a hunt) is unaffected, per the existing "world persists, runtime state resets" rule in §11.
- **Audio**: two new `Audio2` methods added following the existing one-method-per-event pattern — `mapFound()` (a short rising three-tone chime + a touch of noise) and `treasure()` (a longer four-tone fanfare + noise, bigger than `plunder()` to read as a rarer/bigger payout).

---

## 10. Audio system (`Audio2`)

No audio files. Everything is generated at call time via the Web Audio API:

- `Audio2.ctx` is lazily created on first use (`init()`, called from the Start button click handler — must happen from a user gesture or the browser will block `AudioContext` creation).
- `tone(freq, dur, type, gainStart, delay)`: a single oscillator with an exponential gain ramp down to silence — used for tonal elements (cannon boom's low end, coin pickup blips, plunder jingle, blow spout's low swell).
- `noise(dur, gainStart, filterFreq)`: generates a one-shot white-noise `AudioBuffer`, run through a lowpass `BiquadFilterNode` — used for percussive/textural elements (cannon crack, splashes, hit impacts, blowhole mist hiss, sinking rumble).
- Each gameplay sound is a small named method (`cannon()`, `hit()`, `splash()`, `splashSoft()`, `blow()`, `sink()`, `coin()`, `plunder()`) that combines one or two `tone`/`noise` calls — **follow this pattern for new sounds** rather than inlining raw Web Audio calls at call sites.
- `Audio2.muted` is a simple boolean checked at the top of `tone`/`noise`; the mute button just flips it.

---

## 11. Rendering pipeline (per frame, in `frame(now)`)

```
clearRect
drawWater(ctx)        // animated bands + parallax shimmer streaks, always drawn full-screen
drawWildlife(ctx)     // whales/dolphins, world-space, camera-relative, viewport-culled
drawIslands(ctx)      // islands incl. trees, rocks, and villages/huts/villagers drawn inline
drawDocks(ctx)
drawTreasureMarker(ctx) // pulsing gold "X" at the active treasure-hunt mark, if any (see §9b)
drawParticles(ctx)    // generic particle system (splashes, smoke, bubbles, mist, ripples, treasure sparkle/burst)
drawCannonballs(ctx)
drawArrows(ctx)
[if playing/ended]:
  ships, sorted by world-y for cheap pseudo-depth ("further down the screen" drawn on top)
  drawFloatingGold(ctx, dt)   // rising "+Ng" text pickups
  drawMinimap()               // separate small <canvas id="minimap"> with its own 2D context
```

`updateWildlife(dt)` and `updateVillages(dt)` run **unconditionally every frame**, even on the start/end screens — this is intentional so the world feels alive behind the menu overlays. Gameplay-only updates (player input, `updateWind`, ship AI, `updateCannonballs`, `updateArrows`, spawn timers, camera follow, HUD text) are gated behind `if(gameState === 'playing')`. `updateParticles(dt)` runs in both the playing branch and a small `else` branch for the non-playing states, so ambient particles (wildlife blow spouts, chimney smoke) keep animating on the start screen too.

---

## 12. Game state machine

`gameState` is one of `'start' | 'playing' | 'ended'`, plus the DOM overlays (`#startOverlay`, `#endOverlay`) are toggled with a `hidden` CSS class in lockstep — there is no separate "UI state" to keep in sync, just remember to toggle both the JS variable and the DOM class together at every transition point (`startBtn` click, `player.state==='removed'` → `endGame()`, `restartBtn` click).

`resetGame()` is the single entry point for "start a fresh run": creates a new `player` Ship, clears `enemies`/`cannonballs`/`arrows`/`particles`/`floatingGold`, reseeds `spawnEnemy()` ×7, resets `gold`/`kills`/`elapsed`, resets wildlife rage (`wildlifeEnraged = false` + per-creature `enraged/ramCooldown` reset) and village alert state, and recenters the camera. It does **not** regenerate the world (islands/docks/villages/wildlife identities persist for the whole page session — only their runtime state resets).

---

## 13. Performance notes

- World is 6400×6400 with up to ~15 islands, ~26 wildlife creatures, up to 9 enemy ships, plus player-generated cannonballs/arrows/particles. Every draw function viewport-culls first (see §4) — this has been sufficient to keep the game smooth; if you add a new entity type with many instances, follow the same cull pattern immediately rather than after noticing a slowdown.
- `DPR` is capped at 2 (`Math.min(window.devicePixelRatio||1, 2)`) to avoid extreme canvas backing-store sizes on very high-DPI displays.
- No object pooling anywhere (cannonballs/particles/arrows are plain array push/splice). This has not been a measured problem at current entity counts; revisit only if profiling shows GC pressure.

---

## 14. Testing constraints in this dev environment

There is **no browser available in the agent's container** — only a headless Linux shell with no network egress and no headless-browser tooling installed. All verification so far has been:

1. Manual code review against the actual file contents (never trust memory of what was written — always re-`view` the current file before editing).
2. `node --check` on the extracted `<script>` contents (see the exact shell one-liner in `LESSONS_LEARNED.md`) — this catches **syntax errors only**, not logic bugs, not runtime errors, not visual issues.

**Nothing in this game has been visually or interactively verified by the agent.** Any new session should treat "syntax-checks clean" as a low bar, not a guarantee of correctness, and should ask the user to actually playtest and report back on anything behaviorally subtle (AI feel, balance, visual glitches, audio issues).


## 10. Ship rendering architecture (detailed vector pass)

The ship renderer remains inside `Ship.draw(g, camera)` so the game keeps its single-file/no-build architecture. The renderer now uses layered Canvas 2D paths for the hull, deck, planking, gunports, masts, rigging, bowsprit, curved/billowed sails, flags, and a stylized wake. The entire art group is translated to the ship's world position and then rotated by `this.heading`, preserving the existing **center-origin rotation** used by physics and cannon aiming.

The new `CONFIG.ships.visual` section contains presentation-only scale and rigging settings. These values deliberately do **not** change collision hull dimensions, movement, cannon placement, or AI ranges. This keeps the improved art visually smaller and better proportioned to islands/villages without silently changing gameplay balance.


## Ship rendering and enemy spawn safety (September 2026)

Ship rendering is intentionally different from village rendering. Villages may use a three-quarter projected ellipse to suggest vertical walls and roofs; **mobile ships remain flat top-down sprites drawn procedurally in Canvas**. `Ship.draw()` rotates a single local coordinate system by `this.heading`, where local `+X` is the physical forward/bow axis. This keeps art orientation synchronized with movement, steering, collision, cannon broadsides, and wake generation.

Enemy creation is handled by `findEnemySpawnSpot()` and `spawnEnemy()`. New-run enemies use a validated ring around the player so the initial population is encounterable. Later spawns use the wider world distribution. Both paths reject island overlap, player proximity, and excessive ship-to-ship overlap, with a bounded fallback search.


## Ship orientation and AI combat invariant

Moving vessels are rendered in a single top-down coordinate plane. The physical `Ship.heading` is the sole rotation source: local `+X` is the bow and local `-X` is the stern. Decorative sails, mast fittings, rigging, bowsprit, wake, and cannon positions must remain in that same plane. Three-quarter/isometric projection is reserved for static island/village art and must not be applied to moving ships.

Warship attack AI uses an explicit broadside-heading target while the player is inside cannon range. This prevents an orbiting AI path from starving the firing condition.


### Fish schools

`FishSchool` is a persistent ambient-world object separate from the whale/dolphin `wildlife` array. `spawnFishSchools()` runs once after the world islands are generated. `updateWildlife()` updates both the existing `wildlife` creatures and `fishSchools`, while `drawWildlife()` draws the schools before the islands so shorelines occlude them naturally.

Fish schools use a dedicated deterministic RNG stream:

```text
makeRNG(runtime.worldSeed ^ 0x5F3759DF)
```

This is intentional. Adding the fish feature must not perturb the seeded RNG stream that determines existing islands, docks, villages, whales, dolphins, enemies, or treasure. Fish schools are renderable/movable resource populations only; they are not part of projectile collision or wildlife rage.

## Fishing vessels

Fishing vessels are stored in a separate `fishingVessels` collection so they do not consume the enemy population cap or become enemy spawn candidates. They are nevertheless included by `allShips()` so shared ship collision and ram-damage mechanics apply. Their AI calls `updateFishingVesselAI()` from the shared `Ship` update loop, while drawing uses the same top-down `Ship.draw()` coordinate system.

Fishing vessels target the existing `fishSchools` array and the existing `docks` array. No fishing-specific dock objects or player interaction paths are created. The AI unloading state is intentionally separate from `tryInteract()` so existing E/right-click player repair behavior cannot be displaced.

## Fishing net rendering contract

Fishing-vessel net visuals are layered by the ship renderer and rotate with `Ship.heading`. The canonical ship bow is local `+X`; net tow/mesh geometry is local `-X` so it originates at the transom and trails behind the moving vessel. This is visual-only and must not alter ship movement or heading semantics.



## Universal stuck recovery (Milestone 3)

All non-player ships share a generic stuck-recovery safety layer. It monitors low displacement while the ship has active movement intent near an island and can use repeated island collisions as evidence of a trapped condition. Recovery temporarily overrides AI steering, selects a geometry-derived escape heading, and uses the existing movement physics to clear the coastline. It requires measured physical displacement before release and can try alternate headings after a timeout. There is no teleportation. The safety net does not rewrite AI state, gameplay targets, fishing cargo, dock behavior, or ship statistics. Patrol route state may be discarded so patrol can safely replan.

## Current navigation and regression architecture (September 2026)

All six planned navigation milestones are complete. The current navigation stack sits between AI destination selection and the existing `Ship.steerToward()` movement physics. It is direct-route-first, uses the irregular `radiusAt()` coastline authority, throttles route validation/dynamic-target refreshes, and contains a universal physical stuck-recovery safety net. Patrol, warship attack, merchant flee, and fishing-vessel destinations all use the shared navigation bridge.

The project also includes a dependency-free navigation regression harness under `tests/`. The harness extracts navigation behavior from the live `Blackwater_Bay.html` rather than maintaining a second production navigation implementation. `tests/navigation_lab.html` provides visual route/steering diagnostics.

The latest completed regression gate is:

```text
Standard: PASS 42 | KNOWN GAP 0 | FAIL 0
Strict:   PASS 42 | KNOWN GAP 0 | FAIL 0
Repeat25: PASS 1050 | KNOWN GAP 0 | FAIL 0
```

Human playtesting remains necessary for visual feel, AI behavior, audio, and rare browser/runtime interactions.

