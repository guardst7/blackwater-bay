# Blackwater Bay — Visual Upgrade: What's Possible, What Isn't, and How We'd Do It

This is a planning document, not part of the `CONTINUITY.md` series (see `DESIGN.md` §9 for that convention — this doc doesn't log session-to-session game changes, it's a standing reference we'll both revisit as the visual-upgrade work progresses). No changes to the game itself have been made yet — this is step zero, written before any implementation, per your request.

Those two reference images are genuinely useful context even though (as covered below) neither can be dropped into the game directly — they tell me the *direction* you want ("this much detail, this much atmosphere") even where the literal picture can't come along for the ride.

---

## 1. The short version

- I **can** meaningfully improve the game's current art (it's all hand-coded vector shapes drawn fresh every frame on a `<canvas>` — no image files at all right now, by original design). I already did one round of this on the dolphin a few messages ago — more detail, better shapes, better shading, cleverer use of the existing drawing primitives. That approach scales to villages, ships, water, everything.
- I **can** use art *you* generate with Gemini and paste back to me — but not as one big finished scene like Image 1. It has to come in as small, individual, isolated pieces (one hut, one tree, one crate, one tent — each on its own transparent background), because of how this specific game is built (see §3).
- I **cannot** browse the internet, fetch a URL, or generate images myself in this environment. Any art has to be a file you upload directly into the chat.
- I **cannot** open a browser and see how any of this actually looks. Every visual change I make is verified by reading the code carefully and checking it doesn't crash — not by looking at it. You're the only one who can actually see it render, which is exactly why the dolphin took two rounds to get right, and why small milestones with you checking in between each one is the right way to do this.

## 2. What I can do here, concretely

**A. Improve the existing hand-drawn vector art.** This is the safest, lowest-risk path, and it's proven — it's what the dolphin fix was. Every ship, island, hut, wave, and creature in the game right now is drawn as shapes (`ellipse`, `beginPath`/`lineTo`/`fill`, gradients, etc.) directly on the canvas, computed fresh every single frame. I can:
- Redesign any of these shapes to be more detailed, better proportioned, better shaded (gradients, highlight/shadow layering, more silhouette detail).
- Add small animation touches (sway, bob, flicker, parallax) using the same techniques already used elsewhere in the code.
- Use Image 1 as a *style reference* — I can look at how it handles lighting, color palette, level of hut/tent/crate detail, and translate that sensibility into new vector shapes, even though I can't literally copy the picture.

This path never touches file size, never needs an asset pipeline, and matches how the rest of the game already works — see `DESIGN.md`'s original "no images, no asset files, everything is vector" philosophy. It has a ceiling, though: hand-coded vector shapes will basically never look as painterly/detailed as Image 1. Think "clean, readable, stylized" rather than "illustrated."

**B. Take a small, isolated raster sprite you provide and embed it in the game.** This is new territory for this project (it currently has zero image assets), but it's technically doable:
- You generate an image with Gemini and upload it to our chat.
- I encode it into the single HTML file as a Base64 data URI (so the game stays one self-contained file, same as now — nothing external to fetch at runtime).
- I draw it with `drawImage()` in place of (or layered with) an existing hand-drawn shape.

This works well for things that are a **single, self-contained object viewed from one fixed angle** — a hut, a tree, a barrel, a tent, a campfire. It does **not** work for a whole finished scene, or for anything that needs to rotate freely (see §3 for why).

**C. Small milestones, every one delivered.** Understood on the free-tier constraint — every milestone will be: implement → verify (`node --check` for syntax, since I can't visually check it) → update the relevant docs → hand you back the game file plus the doc set, same as every change so far. You test it and tell me what to do next. No milestone will bundle unrelated changes together.

## 3. What I can't do, and why (this is the part worth reading before picking a direction)

**No internet access.** This environment has no network egress at all — I can't fetch a URL, download an image from a link you paste, or reach Gemini's API directly. Anything from Gemini has to reach me the same way these two images did: uploaded as a file in the chat.

**No image generation of my own.** I don't have a tool to create new raster artwork in this environment. What you're proposing — you drive Gemini, I drive the code — is genuinely the right division of labor here, not a workaround.

**No visual preview.** I can't open what I build and look at it. I'm reasoning about geometry and code, not pixels. This is exactly why the dolphin needed a second pass after your screenshot — and it's the reason milestones need to be small: the smaller the change, the less can go wrong before you get a chance to look at it.

**Why Image 1 (the whole village scene) can't be dropped in directly — this is an architecture thing, not a Claude limitation:**
- **The village layout is generated by code, not fixed.** `genVillages()` / `radiusAt()` and related functions decide, at load time, where every hut, tent, and campfire sits, based on each island's randomly-generated coastline. Image 1 is one fixed composition — a specific island shape with specific buildings in specific spots. It can't stretch or rearrange itself to fit a differently-shaped island, and every island in this game currently has a different shape.
- **The world scrolls.** The camera follows the player continuously across a very large world (6,400×6,400 units). A single painted scene is, by definition, one fixed picture — it can't tile or extend seamlessly as the camera pans.
- **Ships and objects rotate freely, 0–360°.** Vector shapes rotate cleanly with `ctx.rotate()` because they're just math. A painted illustration is locked to whatever angle it was painted at — rotating it as a static image looks visibly wrong (the baked-in lighting/shadows rotate with it, which reads as "off" immediately), unless you generate a whole sheet of the same object pre-rotated at many angles.

**What Image 2 (the current in-game dolphin) tells me:** that's just my own recent work — useful confirmation of current state, not something that needs separate handling here.

## 4. Where Gemini's help would actually land well

Individual, isolated, top-down assets — not full scenes — composited into the *existing* procedural placement code:
- A single hut (a few style variants would be even better)
- A single tent
- A single palm tree
- A crate/barrel stack
- A campfire
- A seamless (tileable) sand texture, a seamless water texture

Each would need: **top-down (bird's-eye) angle** to match the game's camera, a **transparent background** (so it composites onto the water/sand instead of arriving with its own rectangle), and a **consistent style/palette** across the set (otherwise a photoreal hut next to a flat-shaded vector ship will look stranger than either alone). Once we pick a first target, I'll write you the exact Gemini prompt — framing, angle, background, style-consistency wording — so what comes back is actually usable without a lot of back-and-forth.

Ship sprites are the harder version of this (they need to rotate through a full circle) — possible if Gemini can produce a consistent set of pre-rotated angles, but I'd treat that as a stretch goal after we've proven the simpler static-object pipeline works.

## 5. A concrete first-milestone menu (pick one, or suggest your own)

1. **Vector-only pass on the village itself** — redesign the huts/tents/campfire shapes with more detail and better shading, no new assets, lowest risk, proves nothing new technically (we already know this path works from the dolphin), fastest to a visible result.
2. **One raster sprite, end to end** — pick one object (a hut is probably the best test case), I give you a Gemini prompt, you generate and upload it, I wire it into the village-drawing code in place of the current vector hut. This proves out the whole embedding pipeline on the smallest possible surface area before we commit to it for everything.
3. **Water/sand texture pass** — lower complexity than sprites (no rotation, no per-object placement), could be a good "prove the raster pipeline" candidate instead of #2.

Whichever we start with, I'll keep it small, ship you a working file at the end of it, and we'll decide the next step together from there.

## Implementation status note — ship vector pass

This planning document predates the implemented ship vector pass. The current implementation is recorded in `VISUAL_UPGRADES.md` §6 and `CONTINUITY.md` under the current-session ship pass. The game now renders the player as a one-masted sloop and enemy ships as two-masted vessels using detailed Canvas vector paths, while `config/gameplay.json` controls presentation scale separately from gameplay hull geometry.
