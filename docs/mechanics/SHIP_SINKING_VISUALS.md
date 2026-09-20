# Ship Sinking Visuals

## Purpose

This document defines the rendering contract for ship sinking effects so future refactors do not accidentally change game mechanics.

## Current milestone: pirate, merchant, and warship

All three ship types now use breakup-style sinking animations inspired by the supplied pirate sinking mock-up. The existing ship sprites remain the source artwork; the animations are produced with canvas clipping, transforms, procedural water effects, and visual debris rather than replacing the ship with a different gameplay asset.

### Shared stages

1. **Heeling / structural failure** — the intact ship tilts slightly, begins to settle, and crack lines appear.
2. **Breakup** — the original sprite is clipped into ship-specific hull/deck fragments. The pieces separate and rotate independently.
3. **Submerging** — fragments drift downward, surface shadow/rings expand, and debris/bubbles continue around the wreck.
4. **Fade / submerged** — fragments become transparent and settle below the water while the final debris and water effects finish.

### Pirate / player ship

- Uses `drawPirateSinkingAnimation()`.
- Breaks into three clipped sections: stern, center/mast, and bow.
- Keeps the existing pirate visual language established by the supplied sinking reference.
- Spawns mostly wood debris plus bubbles at the breakup transition.

### Merchant ship

- Uses `drawMerchantSinkingAnimation()`.
- Breaks into four sections: stern, cargo area, forward deck, and bow.
- The cargo section remains visually distinct during breakup so the merchant reads as a loaded vessel being torn apart rather than a simple fade.
- Spawns a mix of wood, **crate**, and **barrel** debris to suggest cargo spilling into the sea.
- Two sail-colored cloth scraps appear late in the sequence.

### Warship

- Uses `drawWarshipSinkingAnimation()`.
- Breaks into four heavier sections: stern, stern-middle, gun deck, and bow.
- Has a more forceful separation/rotation than the merchant to match the warship's larger, armed silhouette.
- Adds a collapsing three-mast/rigging overlay during breakup using rendering-only strokes.
- Spawns wood fragments and small cannon-shot/cannon debris shapes, plus extra bubbles.
- Three sail-colored cloth scraps appear late in the sequence.

## Mechanics invariants

The sinking animation MUST NOT modify:

- `Ship.health` after the zero-health transition.
- `Ship.state` transitions (`sinking` then `removed`).
- `Ship.sinkTimer` duration or decrement behavior.
- `Ship.x`, `Ship.y`, `Ship.speed`, or `Ship.heading` simulation.
- Collision radii or collision resolution.
- Cannon range, damage, cooldown, muzzle positions, or cannonball resolution.
- AI state, targeting, fleeing, attacking, or spawning.
- Surrender rules, plundering, gold payouts, treasure maps, docks, wildlife, villagers, or money.
- Player end-game detection when `state === 'removed'`.

The animation is allowed to read `sinkTimer`, read the ship's visual type, and spawn purely visual particles.

## Asset/orientation rule

The existing ship sprites remain canonical bow-right artwork. The sinking code operates in the ship's existing local coordinate space after `g.rotate(this.heading)`. Do not change the sprite orientation or gameplay hull geometry merely to implement sinking effects.

## Particle rules

Sinking debris uses the existing `particles` collection and `updateParticles()` lifecycle. The added `sinkingDebris` shapes (`wood`, `woodLarge`, `crate`, `barrel`, `cannon`) are visual-only. They must not be reused as collision bodies, pickups, cargo objects, or gameplay entities.

## Future changes

When changing sinking visuals:

1. Keep the `Ship` state machine authoritative for when sinking starts and ends.
2. Keep gameplay hull dimensions independent of visual fragment dimensions.
3. Keep all type-specific animation logic behind the `drawShipSinkingAnimation()` dispatcher.
4. Keep one-time debris creation behind `ship.sinkEffectSpawned`.
5. Update this document whenever another ship type or another sinking visual stage is added or materially changed.

## Fishing vessel sinking visuals

Fishing-vessel sinking uses the same rendering-only sinking contract as the other ships. It adds a characteristic net/rigging breakup and fishing-gear debris while preserving the shared `Ship.sinking` state, two-second sink timer, collision/removal timing, and reward logic. The sprite remains true top-down and rotates with the ship heading.
