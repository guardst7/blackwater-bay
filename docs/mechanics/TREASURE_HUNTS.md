# Blackwater Bay — Treasure Hunt Mechanics

## 1. Purpose

Treasure hunts are an optional bonus chain attached to successful ship plundering.

Theme:

**Queen Victoria's stolen treasure**

The map is a one-time active hunt leading to a buried gold reward near an island shore.

## 2. Trigger

The only current trigger is:

```text
successful player plunder
```

`tryInteract()` calls:

```text
maybeGrantTreasureMap()
```

after the plunder payout and kill count are processed.

Sinking a ship does not call the map function.

## 3. One active hunt at a time

Global state:

```text
treasureHunt
```

is either:

```text
null
```

or:

```text
{
    island,
    angle,
    rFrac,
    markX,
    markY,
    reward,
    pulseT,
    sparkleTimer
}
```

`maybeGrantTreasureMap()` exits immediately if a hunt is already active.

Therefore only one treasure target can exist at a time.

A player cannot stack multiple simultaneous maps.

## 4. Map-drop chance

Current configuration:

```text
treasure.mapDropChance = 0.65
```

The function rolls once:

```text
if random() > 0.65:
    no map
```

Otherwise the map is created.

This 65% value is intentionally high in the current test/tuning build.

## 5. Treasure target generation

When a map is granted:

1. choose a random generated island;
2. choose a random angle `[0, 2π)`;
3. choose a shoreline fraction 0.80–0.95;
4. compute real coastline radius using `radiusAt()`;
5. place the mark at that radial position.

Formula:

```text
localR = radiusAt(island, angle) * rFrac

markX = island.x + cos(angle) * localR
markY = island.y + sin(angle) * localR
```

This means the treasure is intentionally near the beach, not deep inside the island.

## 6. Why shoreline placement matters

The game has no on-foot traversal.

Ships cannot pass through island land.

Therefore the treasure location must be reachable from the water.

The intended solution is:

```text
ship hugs coastline
→ enters dig radius
→ presses E
```

Do not substantially reduce the shoreline fraction without also redesigning reachability.

## 7. Reward generation

The reward is rolled once when the hunt is created:

```text
random 220–480
```

then rounded.

The amount is stored in `treasureHunt.reward`.

It does not change while the hunt is active.

## 8. Map reveal

When a map is created:

```text
Audio2.mapFound()
showToast("A Treasure Map! ...")
showTreasureMapReveal()
```

The map-reveal overlay:

- appears as a parchment card;
- uses a dedicated canvas;
- draws the actual target island coastline;
- draws the target X;
- shows a compass rose;
- auto-hides after about 4.8 seconds;
- has pointer events disabled so it does not block gameplay.

The reveal is informational only. It does not pause the game.

## 9. Persistent hunt HUD

After the reveal dismisses, the hunt remains active.

The HUD panel shows:

- a direction arrow;
- live distance in world units.

Each active frame:

```text
dx = markX - player.x
dy = markY - player.y

arrow angle = atan2(dy, dx)
distance = round(hypot(dx,dy))
```

The arrow is an absolute world bearing, not relative to ship heading.

## 10. World marker

`drawTreasureMarker()` draws at the exact `markX/markY`.

It contains:

- pulsing gold radial glow;
- red outlined X;
- viewport culling.

The marker exists only while `treasureHunt` is non-null.

## 11. Minimap marker

The minimap also draws the treasure target as a pulsing X.

The player can therefore navigate either by:

- the directional HUD panel;
- world-space X;
- minimap X;
- original parchment reveal.

## 12. Ambient treasure sparkle

While the hunt is active, `updateTreasureHunt(dt)` periodically creates small gold sparkle particles at the target.

Current cadence:

```text
0.30–0.65 s
```

per sparkle event.

There is no gameplay effect from these particles.

## 13. Dig condition

The player can dig when:

```text
treasureHunt exists
and distance(player, mark) < 170
```

Then `digUpTreasure()` runs.

There is no line-of-sight, facing, anchor, dock, beach-surface, or speed condition.

## 14. Dig result

On a successful dig:

1. reward is awarded through `awardGold()`;
2. treasure audio plays;
3. 30 gold-burst particles are emitted;
4. a success toast appears;
5. `treasureHunt` becomes `null`;
6. the treasure HUD panel is hidden.

The reward goes through the same gold ledger as plunder and sinking payouts.

## 15. No failure or expiry

A treasure hunt has:

- no timer;
- no distance limit after discovery;
- no failure state;
- no decay;
- no enemy ambush;
- no map destruction;
- no carrying inventory item.

The hunt remains active until dug up or until `resetGame()`.

## 16. Reset behavior

`resetGame()`:

```text
treasureHunt = null
clear mapRevealTimer
hide treasure panel
hide map reveal
```

A restart therefore always begins with no active treasure hunt.

World geometry does not change.

## 17. Interaction priority

Treasure is the second branch of `tryInteract()`.

Exact order:

```text
1. surrendering ship within 140
2. treasure within 170
3. dock repair within 170
```

This means a surrendering ship takes precedence over a treasure dig when both are simultaneously available.

## 18. Config fields that matter

| Setting | Current |
|---|---:|
| Map drop chance | 0.65 |
| Dig radius | 170 |
| Shore radius min fraction | 0.80 |
| Shore radius max fraction | 0.95 |
| Reward min | 220 |
| Reward max | 480 |
| Burst particles | 30 |
| Burst speed | 40–170 |
| Burst vertical speed | 120–260 |
| Sparkle interval | 0.30–0.65 s |
| Sparkle speed | 4–16 |
| Sparkle vertical speed | 20–46 |
| Sparkle life | 0.6–1.0 s |
| Reveal duration | 4.8 s |

## 19. Rebuild pseudocode

```text
maybeGrantTreasureMap():
    if treasureHunt != null:
        return

    if random() > 0.65:
        return

    island = random(islands)
    angle = randomAngle()
    rFrac = random(0.80, 0.95)
    localR = radiusAt(island, angle) * rFrac

    treasureHunt = {
        island,
        angle,
        rFrac,
        markX: island.x + cos(angle) * localR,
        markY: island.y + sin(angle) * localR,
        reward: round(random(220,480)),
        pulseT: 0,
        sparkleTimer: 0
    }
```

```text
contextAction():
    if surrender target:
        plunder()
        return

    if treasureHunt exists
       and distance(player, treasureHunt.mark) < 170:
        awardGold(treasureHunt.reward)
        treasureHunt = null
        return

    if dock and damaged:
        repair()
```

## 20. Preservation checklist

Keep:

- plunder-only trigger;
- 65% current testing chance;
- one active hunt;
- random island and shoreline target;
- 0.80–0.95 shoreline fraction;
- 220–480 one-time reward;
- 170 dig radius;
- map reveal with actual target island;
- world/minimap X;
- persistent direction + distance HUD;
- no expiration;
- treasure payout through `awardGold()`;
- interaction priority;
- reset clearing active treasure.
