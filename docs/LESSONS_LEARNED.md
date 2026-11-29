# Blackwater Bay — Lessons Learned

Practical, hard-won things discovered while building this game. The goal is to save a future session (LLM or human) from re-discovering these the slow way. Organized roughly by "how much time/pain it saves you."

---

## 1. `ctx.fill('evenodd')` across overlapping shapes does NOT union them — it XORs them

The very first version of the islands drew each island as several overlapping circles (`ctx.arc`) inside one path, then called `g.fill('evenodd')` intending to get a merged organic blob. **This was wrong.** The even-odd fill rule toggles fill on/off every time a ray from the test point crosses a path boundary — so wherever exactly two circles overlapped, that region got treated as "outside" and rendered as a hole, producing a Swiss-cheese/Venn-diagram look instead of a solid blob. This is a classic canvas/SVG gotcha, not specific to this project.

**Two ways to fix it, and why we picked the second:**
- Just switch to the default `'nonzero'` winding rule (drop the `'evenodd'` argument). This *would* have unioned the circles correctly, since all `arc()` calls wind the same direction by default. This is the minimal fix.
- What we actually did instead: replaced circle-blobs entirely with a **radius-per-angle star polygon** (`makeCoastline` → array of 32 radii around the island, built from layered sine harmonics + smoothing, queried via `radiusAt(island, theta)`). This reads as a much more convincing natural coastline (real bays/headlands) than any arrangement of circles ever will, and — as a bonus — gives you a single clean function (`radiusAt`) that collision, dock placement, tree placement, and village placement can all query, instead of having to hit-test against a list of circles everywhere.

**Takeaway for any future "organic blob shape" need in this codebase (or similar canvas work): reach for the radius-per-angle polygon technique first, not circle unions.** It's not that much more code and avoids this entire class of bug plus gives you a reusable query function.

---

## 2. How to catch JS bugs with no browser available

This container has no browser, no Puppeteer/Playwright, and `bash_tool` has no network egress to install one. The only feasible automated check is a **syntax**, not runtime, check, via Node:

```bash
python3 -c "
import re
html = open('pirate_game.html').read()
m = re.search(r'<script>(.*)</script>', html, re.S)
open('script_check.js','w').write(m.group(1))
"
node --check script_check.js && echo "SYNTAX OK"
```

Run this after **every** edit, not just at the end of a session — it's cheap and catches an entire class of mistake (mismatched braces from a bad `str_replace`, a stray comma, an unclosed string) immediately, before it compounds with further edits. It will **not** catch: undefined variables used at runtime, logic errors, wrong function call order, off-by-one bugs, or anything visual. Say so explicitly to the user rather than implying the game "works" — see `CONTINUITY.md` §4 for the exact framing used.

---

## 3. Faking a third dimension in a strictly top-down 2D canvas game

Several requested effects are inherently "vertical" in real life — a whale's blowhole spout, rising chimney smoke, a dolphin leaping clear of the water — but the game's whole visual language is a flat top-down chart. The trick used throughout: give particles (and in one case, the `SeaCreature` itself) an optional pseudo-height `z` (plus `vz` velocity and `gravityZ`), integrate it exactly like a real vertical physics value (`z += vz*dt; vz -= gravityZ*dt; z = max(0, z)`), but **only ever use `z` to offset the screen-space Y coordinate at draw time** (`screenY = worldY - camera.y - z`), never the world-space X/Y used for gameplay logic like collision. This gives a convincing "popping up out of the water" look for almost no code, and composes for free with the existing camera/viewport-culling math since it's purely a render-time offset.

If you need another "vertical" effect later (cannonball arc? splash height? a mast falling over?), reuse this exact mechanism (`z`/`vz`/`gravityZ` on whatever object needs it) rather than inventing a new approach — `updateParticles` and `drawParticles` already handle the generic particle case, and `SeaCreature.update`/`.draw` show the pattern for a non-particle entity (the dolphin leap).

---

## 4. Function hoisting lets you write "dependency order" instead of "definition order" — but only for functions

JS hoists function *declarations* fully (name + body), so `functionA` can call `functionB` even if `functionB` is defined 500 lines further down the file, **as long as the call happens at runtime** (inside another function, a class method, an event handler — anything that doesn't execute immediately at parse time). This was used extensively and deliberately, e.g. `genVillages` (defined early) freely calls `radiusAt`/`choice` (also defined early, but the point generalizes), and `SeaCreature` methods freely call `addParticle`/`Audio2.*` even though those happen to be defined nearby, not before.

**The trap**: this does *not* apply to top-level `const`/`let` initializers. `const docks = genDocks(islands);` requires `islands` (also a top-level `const`) to already be *assigned*, not just declared — this executes immediately at parse time, in file order, and there is a real "temporal dead zone" here. If you reorder the handful of top-level `const X = ...()` world-gen calls without checking their dependency chain, you will get a real `ReferenceError` at load time that the `node --check` syntax check **will not catch** (it's a valid-syntax runtime error). When editing near `const islands = genIslands(); const docks = genDocks(islands); genVillages(islands, docks);` or `const wildlife = spawnWildlife();`, keep them in dependency order and don't assume hoisting saves you here the way it does for plain functions.

---

## 5. WebAudio must be created from a user gesture, and doesn't need any asset files

`Audio2.ctx` is created lazily (`Audio2.init()`), and is specifically called from inside the **Start button's click handler**, not at page load. This matters: browsers block/suspend `AudioContext` creation (or at least playback) that isn't triggered by a genuine user gesture (click/keypress). If you add any new "auto-play on load" sound idea, it likely won't work reliably — trigger new sounds from the same places existing ones are triggered (in response to gameplay events that themselves only happen after the user has clicked Start).

Also: every sound in the game is synthesized (oscillators + filtered noise bursts), not loaded from files. This was a deliberate choice for a single-file, offline-capable, zero-asset-pipeline deliverable — there's nothing to fail to load, no CORS concerns, no file size bloat, no licensing to think about. If a future request wants "more realistic" sound, consider whether a slightly more elaborate synthesis (more oscillators, an envelope, layered noise bands) can get there before reaching for actual audio files, since files reintroduce all of the above complexity for a single-HTML-file deliverable.

---

## 6. Viewport culling is mandatory, not optional, at this world scale

The world is 6400×6400 with a few dozen persistent entities (islands, wildlife) plus a variable number of transient ones (ships, cannonballs, particles, arrows). Every single draw function checks screen-space bounds and bails out early (`if(sx<-N||sx>W+N||sy<-N||sy>H+N) continue/return;`) **before** doing any actual path construction or fills. This was applied consistently from the start and has kept performance fine without needing object pooling or spatial partitioning. If you add a new entity type with more than a handful of instances, copy this pattern immediately — retrofitting it after noticing lag is much more annoying than just doing it up front, and the pattern is identical everywhere else in the file if you need an example to copy.

---

## 7. Don't declare a multi-part feature "done" until every piece is actually wired together

When the wildlife/village-aggression feature was implemented, it happened across two separate turns. In the first turn, the *capability* was built (the `SeaCreature` class got `enraged`/`ramCooldown` fields, the ramming behavior, the visual tell) — but the actual **trigger** (a cannonball hitting a whale) was never connected to it, and the entire village side (alert state, archers, arrows) hadn't been started at all. The user's next message was "has my last request been implemented?" — which caught the gap before it shipped as "done," but it would have been better to either finish the whole feature in one pass or explicitly tell the user "this is half-done, here's what's left" rather than going quiet on it.

**Concrete habit going forward**: before telling the user a feature request is complete, `grep` for the specific function names the feature needs (trigger conditions, not just capability code) and confirm they're actually *called* from the relevant update loop — not just defined. `CONTINUITY.md` §3 has the exact before/after example if you want to see what "not actually wired up" looked like in this codebase.

---

## 8. File-delivery mode matters: downloadable file vs. hosted Artifact are different code paths

This game has consistently been requested as a **downloadable file** ("provide the game for download," "give me the new game for me to download"), which means the correct tool is `present_files` on a file copied into `/mnt/user-data/outputs/`, **not** the `Artifact` publish tool. These are genuinely different delivery modes with different constraints:

- A downloaded HTML file opened directly (`file://` or double-click) has no content-security-policy restrictions beyond the browser's own defaults — the Google Fonts `@import` in this game's `<style>` block works fine there.
- A *published Artifact* page runs under a stricter content-security policy (only specific CDN hosts allowed for scripts, specific font hosts, no arbitrary network requests) and gets access to different runtime capabilities (`window.storage`, capability-gated features) that a plain downloaded file does not have and should not try to use.

**If a future request asks to "publish"/"host"/"share a link to" this game instead of downloading it, do not just reuse the existing file as-is without checking** whether anything in it (font loading, any future `fetch` calls, any future storage need) needs to be adapted for that different runtime. As of this writing the game doesn't use `fetch`/`localStorage`/`window.storage` at all, so it would likely publish fine unmodified — but re-verify this assumption if the game grows new capabilities before that request comes in.

---

## 9. Ambiguous requests worth flagging when you make an interpretation call

A couple of past requests contained likely typos/ambiguity that required a judgment call. Documenting the calls made, in case the user meant something different and it's worth confirming:

- **"No tall islands will have villages on them"** — read as a typo for "not all islands" combined with a size restriction, and implemented as *both*: (a) only islands above a radius threshold are eligible at all (too small to plausibly hold a settlement), and (b) even eligible islands only get one ~45% of the time. If the user actually meant something about island *height* (there is no height/elevation concept anywhere in this 2D top-down game), that would need a real conversation about what "tall" would even mean here.
- **Wildlife rage duration** — the user's phrasing ("eventually sinking your ship") was read as implying a genuinely serious, non-trivial, permanent-for-the-run consequence rather than a brief scripted event. Implemented as permanent-until-restart with no decay/cooldown. This is a strong design choice that's never been validated by actual play — flagged again in `CONTINUITY.md` §6.

When you encounter your own ambiguous instruction in a future session, prefer making a clearly-documented judgment call (like the two above) and noting it in `CONTINUITY.md`/`DESIGN.md` over stalling the whole task on a clarifying question — but do write the assumption down somewhere a human will actually see it, since these two are exactly the kind of thing a user might want to correct once they notice the game's actual behavior.

---

## 10. Keep "aim at a point" separate from "decide where to aim" when adding predictive lead

When adding velocity-based lead to the village archers' arrows, the temptation is to have `fireArrow(fromX, fromY, toX, toY)` itself reach out to the `player` object, read its velocity, and compute a lead offset internally. Resist that — `fireArrow` stays a small, generic "launch a projectile at this exact point" function with no knowledge of who it's shooting at or why. All of the target-selection logic (the lead-time math, the partial-lead factor, reading `player.velX()/velY()`) lives one level up, in `updateVillages`, which already has the context (which hut, which village, whether the player is even a valid target). This keeps `fireArrow` trivially reusable if a future feature wants a different projectile source (a second archer type, a trap, whatever) without dragging player-tracking logic into it. The small extra bit of jitter (jitter angle, not lead) stayed inside `fireArrow` itself since that's a property of "this weapon is imprecise," not "this specific shot's target changed" — a reasonable dividing line: *weapon-level imprecision* lives in the fire function, *target-selection intelligence* lives in the caller.


## Ship art: separate visual scale from gameplay geometry

A detailed ship sprite/path can become visually oversized when the same hull dimensions are used for both physics and art. The ship renderer now applies a presentation-only `CONFIG.ships.visual.*.scale` while collision, movement, cannon range, and AI continue to use the original physical hull dimensions. This is the preferred way to correct art proportion without changing gameplay.


## 11. Do not reuse three-quarter perspective for freely rotating entities

The village-hut pass demonstrated that a three-quarter projected footprint can work well for stationary circular structures. That technique is not appropriate for ships that rotate through 360 degrees. The ship pass initially borrowed some of the hut-like visual cues, which made the vessel appear to change orientation as its heading changed. The corrected rule is: **stationary architectural objects may use projected perspective; freely rotating mobile objects must stay in a flat top-down local coordinate frame**.

## 12. Spawn validation must guarantee encounterable entities

A world-wide random spawn can be technically valid yet still make a newly created enemy effectively invisible to the player because it lands far outside the current camera. Initial enemy placement therefore uses a validated ring around the player, while later spawns retain the broad world distribution. Both paths validate island clearance and entity separation.


## 2026-09-18 ship regression lessons

1. A Canvas object can be mathematically rotated in a top-down plane yet still read as three-quarter if its decorative geometry implies height. Moving vessels therefore use deck-level mast fittings and planar sail silhouettes.
2. AI firing should not depend on a transient geometric coincidence. When a weapon is broadside-mounted, the combat controller should explicitly align the vessel with a valid broadside firing heading.
3. Balance configuration should never be reused as an unrelated visual loop bound; cannon smoke now uses its own configuration key.

## 13. Island collision handling is not the same thing as navigation

The original ship AI had waypoint selection plus direct steering and a shared `islandCollision()` push-out. That combination prevents deep penetration but does not tell a ship how to get around an obstacle. When adding navigation, keep these concepts separate:

```text
AI chooses destination
→ navigation chooses a safe route
→ Ship steering follows it
→ islandCollision() remains the final physical correction
```

Do not mistake collision push-out for obstacle avoidance. A route planner is needed for deliberate path selection.

## 14. Navigation must be direct-route-first and only as expensive as necessary

The first navigation implementation caused a real gameplay performance regression because expensive geometry/visibility work was being repeated too often. The corrected architecture uses:

- a cheap direct-route test first;
- relevant-island filtering for blocked paths;
- throttled route validation;
- throttled dynamic-target refresh;
- bounded lookahead rather than per-frame graph rebuilding.

For a game running in a browser canvas, a navigation feature that is mathematically correct but evaluates expensive geometry every frame is still a regression. Performance tests belong in the navigation suite.

## 15. Always include a generic stuck-recovery safety net for physical AI

Even a correct route planner can encounter unusual states caused by turning radius, collisions, dynamic targets, or interactions between AI states. The project therefore added a generic stuck detector/recovery layer that watches actual physical displacement near islands.

The recovery system:

- requires movement intent;
- ignores deliberate zero-throttle stops;
- uses repeated island collisions as supporting evidence;
- turns and drives away using normal ship physics;
- requires measured displacement and clearance before release;
- can retry with another escape heading;
- never teleports the vessel;
- preserves the AI state and gameplay target.

This should be treated as a required fail-safe, not as a substitute for normal pathfinding.

## 16. Dynamic AI states must be integrated one at a time

Patrol, combat attack, merchant flee, and fishing behavior all have different destination semantics. The navigation layer should not replace those state machines; it should translate their current target into a safe route.

A reliable milestone pattern is:

```text
shared route foundation
→ patrol tuning
→ generic recovery
→ combat integration
→ fishing integration
→ stress testing
```

This isolates regressions and makes it possible to determine whether a bug is in routing, steering, a particular AI state, or recovery.

## 17. Build a regression harness before the navigation system becomes complicated

Manual navigation testing is difficult because edge cases depend on island geometry, ship heading, turn radius, dynamic destinations, and timing. A dependency-free Node test harness tied to the live navigation code makes this manageable.

Useful categories include:

- direct open-water routes;
- single/multiple/irregular islands;
- narrow passages;
- targets inside islands;
- route simplification safety;
- steering simulations;
- dynamic target refresh;
- attack/flee/fishing integration;
- repeated island-collision recovery;
- deliberate stops that must not trigger recovery;
- ramming and sinking during routing;
- long mixed-fleet stress;
- performance checks.

The visual Navigation Lab complements the automated suite because safe geometry does not automatically imply natural-looking steering.

## 18. Test results must distinguish completed behavior from deliberate gaps

Early navigation test reports intentionally used `KNOWN_GAP` for later milestones. That was preferable to marking a missing feature as a failure or pretending it was complete. Once each integration milestone was finished, the corresponding gap was converted to a real passing test.

A future LLM should preserve that discipline: a test should report `PASS`, `FAIL`, or an explicitly defined gap. Never silently omit an unimplemented feature from the regression suite.

## 19. Documentation drift is itself a regression

The project accumulated stale statements when large features were added incrementally — for example, an old continuity document still claimed that no automated testing existed, and an old general mechanics section still described ship-to-ship collision as having no damage even after ramming was added.

When a feature changes architecture or a previously true invariant, update the master continuity, the relevant mechanic specification, design/architecture summaries, and the testing documentation in the same session. A documentation status checklist helps catch this.

## 20. Whole-project milestone archives should be treated as snapshots, not patch files

The user prefers a simple workflow: download a complete milestone archive, extract it, replace the normal project contents, keep `.git` untouched, test, then commit. This is safer for this project than asking the user to manually copy individual source files and easier for future LLM sessions to understand.

Do not introduce advanced Git merging unless a real conflict requires it. Use Git history as the rollback mechanism.

