# Blackwater Bay — Continuity Document

**Read this first, before opening the code.** This is the "where we left off" file. It assumes you (the next LLM session) may have **zero memory** of the conversation that produced this game — no chat history, nothing cached in the container filesystem. Treat everything below as the ground truth of project state.

---

## 0. If you're starting a brand-new session

The agent container's filesystem is **ephemeral** — it does not persist between separate conversations/sessions. That means:

- `/home/claude/pirate_game.html` (the working/scratch copy used during development) **will not exist** in a new session.
- The only thing that reliably persists is whatever was placed in `/mnt/user-data/outputs/` **and that the user still has** (either still visible in their claude.ai file history for this account, or re-uploaded by them into a new conversation).

**Your first step in a new session should be:**
1. Ask the user to re-attach/upload the current `pirate_game.html` (and these four markdown docs, if they don't already have them) if they aren't already present in `/mnt/user-data/uploads/` or referenced in the conversation.
2. Once you have the file, `view` it in full (or in sections) before making any assumption about its contents — **do not trust this document's code excerpts as a substitute for reading the actual current file.** This document describes state as of the session that wrote it; the user may have made changes since, or asked another LLM session to make changes not yet reflected here.
3. After reading the live file, if you make further changes, **update this document (and the other three) before ending your session**, per the workflow in §5.

---

## 1. Current feature state (as of the end of the session that wrote this document)

All of the following are implemented and syntax-checked (see §4 for what "syntax-checked" does and doesn't mean):

- ✅ Top-down sailing with momentum-based physics, wind bonus/penalty, soft island/ship collision.
- ✅ Broadside cannon combat (player + AI), 3-ball spread, port/starboard auto-select toward the mouse (player) or target (AI).
- ✅ Two AI ship archetypes: unarmed fleeing merchants, armed pursuing warships. Enemy cap 9, timed respawns.
- ✅ Surrender mechanic (≤25% HP) with two distinct outcomes: plunder (`E` key, better payout, instant) vs. sink (keep shooting, worse payout, animated).
- ✅ Dock repair (`E` key near a dock).
- ✅ Procedurally-generated world: organic (non-circular-blob) island coastlines, docks, and villages, all seeded/deterministic per page load.
- ✅ Ambient wildlife: whales (breach + blowhole spout cycle) and dolphins (pods, periodic leaps), fully passive by default.
- ✅ **Village aggression**: shooting near a village's huts alerts it; villagers appear (larger, more detailed figures as of the size-pass) and fire low-damage, velocity-led arrows at the player — with a real, explicitly shorter-than-cannon range (380 vs. 480–520) — for ~14s per hit, then stand down.
- ✅ **Wildlife aggression**: shooting any whale/dolphin permanently (until restart) enrages *all* wildlife globally; they home in on and ram the player for real damage, capable of sinking the ship.
- ✅ Full HUD (health/reload bars, gold, kill count, minimap w/ wind indicator, toasts, contextual action prompt), start/end overlays, mute toggle, help toggle.
- ✅ Fully synthesized audio (no asset files) via `Audio2` / Web Audio API.

If any of the above seems to be missing or broken when you view the live file, **something regressed or was never actually finished** — do not assume it's done just because it's listed here. Verify against the code.

## 2. What is explicitly NOT implemented (do not assume otherwise)

- ❌ No win condition, no difficulty scaling over time, no upgrades/shop, no persistence/save-load.
- ❌ No touch/mobile input handling.
- ❌ Villages cannot be damaged/destroyed/looted — attacking one only ever produces arrow harassment, nothing else happens to the village itself.
- ❌ Wildlife has no HP and cannot be killed — only enraged.
- ❌ No automated/browser-based testing exists or has ever been run against this game (see §4).

---

## 3. Chronological history of requests handled in the originating conversation

This is provided so you can infer *intent* behind design choices if you need to make a judgment call that isn't explicitly written down in `DESIGN.md`.

1. **Initial build**: "top-down pirate ship game, plunder other ships, cannon balls, islands/docks/water map, production ready, provide for download, Firefox on Mint Linux." → Built the whole single-file game from scratch: sailing physics, broadside combat, merchant/warship AI, procedural islands (first version used overlapping-circle blobs), docks, minimap, HUD, synthesized audio, start/end screens. Delivered via `present_files` (explicit "provide for download" request → file delivery, not a hosted Artifact link).
2. **"The islands look weird"** → Diagnosed and fixed: the original island rendering used `ctx.fill('evenodd')` across several overlapping circles, which XORs the overlap regions instead of merging them, producing a punched-out/Swiss-cheese look. Replaced the entire island generation+rendering approach with the radius-per-angle "star polygon" coastline described in `ARCHITECTURE.md` §8, plus shading, animated surf line, texture speckle, and rocks. **This is a load-bearing lesson — see `LESSONS_LEARNED.md` §1, do not reintroduce circle-blob islands.**
3. **"Add wildlife (whales/dolphins that periodically surface, whales blow their blowhole) and villages (not all islands, small islands shouldn't get them)"** → Added the full `SeaCreature` system and the village generation/rendering system described in `ARCHITECTURE.md` §6 and §8. Also added the generic `z`-height particle trick used for blow spouts and chimney smoke (`LESSONS_LEARNED.md` §3).
4. **"Let me attack villages (villagers shoot arrows, minor damage) and wildlife (all wildlife rams and can sink my ship)"** → Implemented across two turns:
   - First pass added the `SeaCreature` enrage/ram *capability* (constructor fields, `update()` branch, ram-damage-on-contact, angry visual tell) but — **critically** — did not yet wire up the actual trigger conditions or the village side at all. Left in an incomplete, non-functional-for-the-user state.
   - User asked "has my last request been implemented, give me the file" — the agent caught that it was incomplete, explicitly said so, and then finished the remaining ~60% of the work in the same turn: `tryVillageAlert`/`alertVillage`, the full arrow projectile system (`fireArrow`/`updateArrows`/`drawArrows`), villager rendering, the cannonball-collision branches that actually call `triggerWildlifeRage()`/`tryVillageAlert()`, wiring `updateArrows`/`drawArrows` into the main loop, and resetting rage/alert state in `resetGame()`. **Lesson**: when a multi-part feature request spans more than one edit, do not tell the user it's done until every piece is actually wired end-to-end — see `LESSONS_LEARNED.md` §7.
5. **This request**: "create Design/Architecture/Continuity/Lessons-Learned markdown docs" → produced the four files you're reading now.
6. **"Make villages/villagers bigger (not too big), give arrows a calculated trajectory + shorter range + better rendering, do it in milestones with a working download after each"** → done in two milestones:
   - **Milestone 1**: increased hut size (~40% bigger walls/roof) and added a door + window; increased villager figure size, added legs, a curved drawn bow with a visible string, and a nocked arrow; increased the villager's stand-outside-the-hut offset to match. Purely visual.
   - **Milestone 2**: gave arrows an explicit `ARROW_RANGE` (380 units) and `ARROW_SPEED` (300) — deliberately shorter than any ship's cannon range (player 520 / warship 480); archers now lead their shot using the player's current velocity (`player.velX()/velY()`) with a partial, imperfect lead factor rather than firing straight at the player's position at the instant of release; the village's firing-range check now uses `ARROW_RANGE` directly (previously a separate hardcoded 560, which could exceed the arrow's real travel distance); arrows now carry a fading trail (visually similar treatment to cannonballs) and spawn a small launch puff particle at the moment they're loosed.

---

## 4. Verification status — read this before trusting anything

**No visual or interactive testing has ever been performed on this game.** The development container has no browser, no headless-browser tooling (no Puppeteer/Playwright installed, and `bash_tool` has no network egress to install anything even if desired), and no way to execute canvas/DOM code. Every edit in this project's history was verified only by:

```bash
python3 -c "
import re
html = open('pirate_game.html').read()
m = re.search(r'<script>(.*)</script>', html, re.S)
open('script_check.js','w').write(m.group(1))
"
node --check script_check.js && echo "SYNTAX OK"
```

This confirms the JavaScript **parses** — it catches typos, mismatched braces, bad syntax. It proves **nothing** about:
- Whether the game actually runs without throwing at runtime (e.g. a `ReferenceError` from a genuinely-out-of-order top-level dependency would not be caught).
- Whether gameplay feels right (balance, AI behavior, collision accuracy).
- Whether anything renders correctly (colors, layering, overlaps, off-by-one viewport culling that clips something visible).
- Whether audio actually plays / sounds reasonable (`AudioContext` requires a real browser + user gesture; nothing in this environment can validate it).

**If the user reports something is broken, believe them over this document or over a clean `node --check` result** — logic/runtime/visual bugs are entirely plausible and unverified. Reproduce by careful code reading, not by assuming a passing syntax check means correctness.

---

## 5. Workflow for making further changes (proven pattern from this project)

1. `view` the **current** file (don't trust memory or this document's excerpts) — target the specific function/section you're about to touch using `grep -n` first to find line numbers, since the file is ~1700+ lines.
2. Make edits with `str_replace` (small, targeted) rather than rewriting whole large functions when possible — reduces risk of accidentally reverting an unrelated fix.
3. Re-run the `node --check` one-liner above after every edit (or batch of related edits) before moving on.
4. Copy the working copy to the delivery location and re-present:
   ```bash
   cp /home/claude/pirate_game.html /mnt/user-data/outputs/pirate_game.html
   ```
   then call `present_files` with that path. **Do not** use the `Artifact` publish tool for this game unless the user explicitly asks to host/publish it — the user's original and repeated requests have been for a **downloadable file**, not a hosted link. If a future request does ask for hosting, re-read the publishing rules carefully — some things (window.storage, certain library import styles) work differently between a local file and a published Artifact page; see `LESSONS_LEARNED.md` §8.
5. Update `CONTINUITY.md` (this file, §1/§2/§3) and, if relevant, `DESIGN.md`/`ARCHITECTURE.md`/`LESSONS_LEARNED.md` before ending your turn, so the next session (human or LLM) has an accurate picture. Treat this as part of "done," not an optional extra.

---

## 6. Open questions / things a future session may want to clarify with the user

- Is the current gold/repair/damage balance actually fun, or does anything need tuning? (Untested — see §4.) Particularly: dock repair is currently free/unlimited/instant (35% heal per `E` press, no cooldown) — this may be too generous once actually played.
- Is permanent (until-restart) wildlife rage too punishing, or is that the intended harsh consequence? `DESIGN.md` §6.2 documents this as *intentional*, but it's worth confirming with the user once they've actually played it, since it was never playtested.
- Does the user want any of the `DESIGN.md` §8 backlog items (win condition, upgrades, persistence, etc.), or is the game considered "content complete" for now?
- The world seed is hardcoded (`makeRNG(20260916)`) — every page load produces the identical island/dock/village layout. Is that desired (consistent, learnable map) or should the world be re-randomized per load/session? No one has asked for this to change; flagging because it's a non-obvious deliberate choice baked into the code (`ARCHITECTURE.md` §8).


---

## Current session — detailed ship vector pass

- **Completed:** Refactored `Ship.draw()` to use detailed Canvas vector paths inspired by the supplied ship mockup.
- **Player ship:** one mast and one billowed sail, blue pennant.
- **Enemy ships:** two masts and two billowed sails.
- **Details added:** layered hulls, deck planking, hatch/grating, gunports, mast/rigging, bowsprit, sail panel seams, hull highlights, shadows, and stylized wake.
- **Scale:** added `ships.visual` configuration so rendered ship art is smaller than the mockup and better proportioned to the game's islands and villages. Physical hull dimensions and gameplay balance remain unchanged.
- **Files changed:** `Blackwater_Bay.html`, `config/gameplay.json`, `docs/ARCHITECTURE.md`, `docs/CONFIGURATION.md`, `docs/DESIGN.md`, `docs/VISUAL_UPGRADES.md`, and this continuity document.
- **Scope:** no other visual milestone was started.


## Current session — ship top-down and spawn correction

- **Fixed:** mobile ship art no longer uses the hut-style three-quarter perspective.
- **Fixed:** ship bow/forward direction now shares the movement coordinate convention (`+X` local axis) and all art rotates from the center origin with `heading`.
- **Adjusted:** ship presentation scale increased substantially (`player 1.80`, `warship 1.80`, `merchant 1.80`) while leaving physical hull dimensions unchanged.
- **Fixed:** initial enemy placement now uses a validated ring around the player, with island/player/entity separation checks and a bounded fallback. This addresses the report that enemy vessels were no longer appearing during play.
- **Preserved:** two-mast enemy design, one-mast player design, detailed vector paths, external gameplay configuration, and all combat/AI logic.
