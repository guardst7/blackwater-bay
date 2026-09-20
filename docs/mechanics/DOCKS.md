# Blackwater Bay — Dock Mechanics

## 1. Purpose

Docks are fixed world locations that serve two current functions:

1. player hull repair;
2. AI ship waypoint destinations.

They are **not** full port/economy systems.

## 2. Generation

`genDocks(islands)` runs once during world initialization.

Current configuration:

| Setting | Value |
|---|---:|
| Dock count | 6 |
| Dock length | random 140–220 |
| Dock width (render) | 30 |
| Eligible source islands | all generated islands |

Six islands are selected by shuffling the island list using the shared seeded RNG and taking the first six.

Each selected island gets:

```text
island.hasDock = true
```

## 3. Dock placement

For each selected island:

1. choose a random angle `[0, 2π)`;
2. find the real coastline radius with `radiusAt(island, angle)`;
3. move to 97% of the coastline radius;
4. extend outward in the same radial direction;
5. choose length randomly from 140–220.

Stored structure:

```text
{
    x, y,        // inner/start point
    ex, ey,      // outer/end point
    angle,
    length,
    island,
    cx, cy       // center point
}
```

The dock therefore appears to touch the actual coastline rather than an approximate circular island.

## 4. Dock center

The repair interaction does not use the closest point on the dock plank.

It uses:

```text
d.cx, d.cy
```

and measures:

```text
distance(player.x, player.y, dock.cx, dock.cy)
```

This is the repair reference point.

## 5. Finding the nearest dock

`nearestDock(x, y, maxDist)`:

1. checks every dock;
2. computes distance to the dock center;
3. retains the closest;
4. returns it only when within `maxDist`.

Current repair radius:

```text
170 world units
```

There is no ownership or faction filter.

## 6. Repair action

`tryInteract()` reaches the repair branch only after:

1. no surrendering ship is in plunder range;
2. no treasure is in dig range.

Then:

```text
dock = nearestDock(player.x, player.y, 170)
```

Repair occurs only when:

```text
dock exists
and player.health < player.maxHealth
```

Healing amount:

```text
player.maxHealth * 0.35
```

Current player max health is 120, so one repair press restores:

```text
42 HP
```

But health is clamped to max:

```text
min(maxHealth, health + 42)
```

## 7. Repair repetition

There is **no active repair cooldown**.

The player can repeatedly press `E` while in range until the hull is full.

A `repairCooldown` field exists on `Ship`, but the current repair logic does not read it.

There is:

- no repair cost;
- no gold cost;
- no consumable;
- no dock capacity;
- no dock ownership;
- no animation that blocks repeated repairs.

The only limiting condition is:

```text
player.health < player.maxHealth
```

## 8. Interaction prompt

When the player is damaged and within 170 units of a dock, the prompt says:

```text
Press E to repair at the dock
```

A prompt is not shown while a higher-priority plunder or treasure interaction is active.

## 9. Docks do not collide

Docks are rendered structures, not collision geometry.

Ships can overlap/pass across dock geometry as far as the gameplay collision system is concerned.

Only island coastline collision blocks ship motion.

Do not add dock collision without intentionally changing this rule.

## 10. AI use of docks

AI waypoint generation has a 50% chance to select a dock.

The chosen target is:

```text
dock center + random jitter (-60..60 on x/y)
```

AI ships do not actually “repair” at docks in the current build.

No AI docking state exists.

No docking animation exists.

No dock inventory exists.

## 11. Interaction with villages

A dock is often visually associated with a village because village placement uses the dock's angle as its center angle when one exists.

This is a generation/layout relationship, not a gameplay ownership relationship.

Village behavior is documented in `VILLAGERS.md`.

## 12. Rebuild pseudocode

```text
generateWorld():
    islands = generateIslands()

    dockCandidates = shuffled(islands).first(6)

    for island in dockCandidates:
        angle = randomAngle()
        coastR = radiusAt(island, angle)
        start = island.center + direction(angle) * coastR * 0.97

        length = random(140,220)
        end = start + direction(angle) * length

        dock = {
            x: start.x,
            y: start.y,
            ex: end.x,
            ey: end.y,
            angle,
            length,
            island,
            cx: (start.x + end.x)/2,
            cy: (start.y + end.y)/2
        }
```

Repair:

```text
onContextAction():
    if surrenderTargetExists:
        plunder()
        return

    if treasureInRange:
        dig()
        return

    dock = nearestDock(player, 170)

    if dock != null and player.health < player.maxHealth:
        player.health =
            min(player.maxHealth,
                player.health + player.maxHealth * 0.35)
```

## 13. Preservation checklist

Do not accidentally change:

- six dock locations per world;
- placement against the real coastline;
- 140–220 dock length;
- 170-unit repair radius;
- 35% max-HP repair per press;
- zero repair cost;
- no cooldown;
- no dock collision;
- nearest-dock-center calculation;
- dock waypoints used by AI;
- no AI repair implementation.

## 14. Fishing vessel unloading

Fishing vessels use the **same existing `docks` array** generated by `genDocks()`. No additional docks are created for fishing.

When a fishing vessel's fish hold reaches capacity, it selects `nearestDock(...)`, sails to the existing dock center (`d.cx`, `d.cy`), stops, and enters a rendering-only unloading state. The unloading process clears the vessel's `fishCargo`; it does not invoke `tryInteract()` and therefore cannot consume or change the player's repair interaction.

Player dock mechanics remain authoritative and unchanged: `E` / right click still gives surrender-plunder first priority, treasure digging second priority, and dock repair third priority. Fishing-vessel unloading is an autonomous AI path separate from player input.

Fishing vessels do not add dock collision, ownership, capacity, repair costs, cooldowns, or new dock objects.
