# Blackwater Bay Reference Ship Art

The ship sprites in this directory are derived from `reference_ships.jpeg`, the supplied Gemini reference image.

| Game type | Sprite | Reference vessel |
|---|---|---|
| `player` | `player.png` | Single-masted pirate ship |
| `merchant` | `merchant.png` | Two-masted merchant ship |
| `warship` | `warship.png` | Three-masted warship |

## Rendering contract

- These PNGs are **visual assets only**. They must not be used as collision masks, physics dimensions, cannon geometry, AI geometry, or interaction ranges.
- The sprites were cropped from the supplied reference image, background-removed, and canonicalized so the bow points along local `+X`. The fishing sprite is horizontally mirrored as needed to preserve this contract.
- `Ship.heading` remains the authoritative physical heading. The renderer rotates the selected sprite by `Ship.heading`.
- Existing `Ship.hull.length` / `Ship.hull.width` values remain the gameplay dimensions. The sprite is scaled from `hull.length` while preserving its source aspect ratio.
- Combat, collision, AI, plundering, docks, treasure, wildlife, villagers, money, sinking, and other game mechanics must remain independent of the ship artwork.
- If the sprites are replaced later, preserve the canonical **bow-right** orientation unless the renderer is intentionally changed as part of a documented visual refactor.


## Current visual scale

- The reference ship artwork is rendered at a moderate visual scale intended to keep ships visually proportional to village huts and the surrounding world: `2.30` for the player, merchant, and warship sprites, and `1.85` for the fishing vessel.
- This is a **rendering-only** change. The gameplay hull dimensions in `CONFIG.ships` are unchanged, so collision, cannon placement/range, AI, movement, plundering, docks, and interaction distances are not enlarged.
- The renderer continues to preserve each sprite's aspect ratio and rotate it from the canonical bow-right orientation using `Ship.heading`.


### fishing.png

True top-down fishing-vessel sprite used by autonomous fishing boats. The image is horizontally mirrored so the bow points along local +X, matching the renderer's `Ship.heading` convention. Runtime wake, net, cargo, unloading, and sinking effects are drawn around this sprite. The fishing vessel uses visual scale `1.85` and is intentionally smaller than the player/merchant/warship artwork.


## Fishing vessel orientation

The fishing vessel is a true top-down sprite. Its bow points along local `+X`; the stern/transom is local `-X`. Fishing nets must deploy/retrieve from the transom and trail behind the vessel in local `-X`. Do not attach the fishing net to the bow or compensate by reversing the ship's heading.


### fishing_net.png

Transparent top-down fishing trawl net used by fishing vessels while `deployingNets`, `fishingPass`, and `retrievingNets`. The sprite is visual-only. Its tow end is anchored at the vessel's transom and the mesh bag trails behind local `-X`; the ship heading remains authoritative for rotation.
