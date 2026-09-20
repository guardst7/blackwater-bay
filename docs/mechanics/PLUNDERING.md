# Blackwater Bay — Plundering and Ship Defeat Mechanics

## 1. Purpose

Plundering is the core economic reward loop.

The intended tactical choice is:

```text
damage enemy
→ stop before destroying it
→ close in
→ plunder surrendering ship
→ receive 1.5× cargo value
```

Destroying a ship is also possible, but pays only 0.6×.

## 2. Damage-to-surrender rule

For every AI ship, `damage(amount, source)` subtracts the incoming damage from `health`.

When:

```text
health <= maxHealth * 0.25
```

and the ship is still `active`:

```text
state = surrendering
```

Current thresholds:

| Ship | Max HP | Surrender at or below |
|---|---:|---:|
| Merchant | 55 | 13.75 |
| Warship | 90 | 22.5 |

The player never surrenders.

## 3. What surrender changes

The renderer shows:

- reduced health bar;
- yellow health bar;
- white flag;
- `surrendering` label.

The interaction system recognizes the ship as plunderable.

### Important runtime caveat

The current `Ship.update()` code does not explicitly suspend AI when `state === 'surrendering'`.

Therefore the surrender state should be understood as:

- **definitely plunderable and visually surrendered;**
- **not guaranteed to be behaviorally motionless/non-firing by the current implementation.**

This matters especially for warships retaining `aiState='attack'`.

Do not “repair” this automatically during a mechanics-only refactor unless the change is deliberate.

## 4. Plunder interaction

Player presses:

```text
E
```

or:

```text
Right Click
```

`tryInteract()` searches `enemies` for surrendering ships.

Starting distance:

```text
bd = 140
```

For every surrendering ship:

```text
d = distance(player, enemy)
```

A ship is a valid target when:

```text
d < 140
```

The closest valid target is selected.

There is no:

- line-of-sight check;
- boarding animation;
- facing requirement;
- grappling hook;
- crew requirement;
- ammo requirement;
- button hold;
- cooldown.

## 5. Plunder result

On a successful plunder:

```text
target.state = removed
amount = round(target.goldValue * 1.5)
awardGold(amount, target position, "Plundered the <name>!")
kills += 1
play plunder audio
maybeGrantTreasureMap()
return
```

The ship is removed immediately.

There is no sinking animation.

## 6. Gold multiplier

Current plunder multiplier:

```text
1.5
```

Expected payout ranges before rounding:

### Merchant

Stored gold:

```text
50–110
```

Plunder payout:

```text
75–165
```

### Warship

Stored gold:

```text
70–130
```

Plunder payout:

```text
105–195
```

Because `Math.round()` is used, the exact integer reward follows standard JS rounding.

## 7. Kill/plunder counter

The global counter is:

```text
kills
```

It starts at 0.

It increases by exactly 1 only when `tryInteract()` successfully plunders a surrendering enemy.

It does **not** increase when:

- a ship is sunk;
- wildlife is hit;
- a village is attacked;
- treasure is dug.

The end screen labels this count:

```text
Ships plundered: <kills>
```

Therefore the counter is technically a plunder count, not a general enemy defeat count.

## 8. Sink alternative

The player may continue firing at a surrendering or active enemy until health reaches 0.

At 0 HP:

```text
state = sinking
```

The ship:

- begins a 2-second sink timer;
- drifts;
- may emit bubbles;
- plays sinking audio.

At the moment it begins sinking, the code immediately awards:

```text
round(goldValue * 0.6)
```

The current sinking payout multiplier is:

```text
0.6
```

### Sink reward ranges

Merchant:

```text
30–66
```

Warship:

```text
42–78
```

Again, the actual integer payout is rounded.

## 9. No double payout

The sinking award occurs when health crosses to <= 0.

The ship is then `sinking`, and later cannonball logic ignores sinking ships.

A successful plunder sets the ship to `removed`, so it never reaches the sinking payout path.

Thus, under normal gameplay:

```text
plunder = 1 payout
sink = 1 payout
```

not both.

## 10. Interaction priority

This is a critical invariant.

`tryInteract()` checks:

```text
1. surrendering ship in 140
2. treasure in 170
3. damaged player at dock in 170
```

The first branch that succeeds returns.

Therefore, when the player is simultaneously near:

- a surrendering ship;
- a treasure mark;
- a dock;

the surrendering ship is always processed first.

Likewise, the action prompt uses the same priority.

## 11. Treasure-map side effect

A successful plunder calls:

```text
maybeGrantTreasureMap()
```

A sink does not.

Therefore:

```text
plunder → possible map
sink → no map
```

Map drops are documented in `TREASURE_HUNTS.md`.

## 12. Gold feedback

`awardGold()`:

```text
gold += amount
floatingGold.push(...)
show optional toast
play coin sound
update HUD gold number
```

A floating `+Ng` appears at the reward world position and rises for roughly one second.

## 13. Surrender color/UI state

While surrendering:

- health bar uses yellow;
- flag color is light/white;
- `surrendering` text appears above ship.

This is gameplay signaling, not just decoration, because the interaction system uses `state === 'surrendering'`.

## 14. Rebuild pseudocode

```text
damage(ship, amount):
    if ship.state in {sinking, removed}:
        return

    ship.health -= amount

    if ship is AI and not already attack/flee:
        if merchant:
            aiState = flee
        else:
            aiState = attack

    if ship is AI
       and ship.state == active
       and ship.health <= ship.maxHealth * 0.25:
        ship.state = surrendering

    if ship.health <= 0:
        ship.health = 0
        ship.state = sinking
        ship.sinkTimer = 2.0

        if ship is AI:
            awardGold(round(ship.goldValue * 0.6))
```

```text
contextAction():
    target = nearest surrendering enemy within 140

    if target:
        target.state = removed
        awardGold(round(target.goldValue * 1.5))
        kills += 1
        maybeGrantTreasureMap()
        return

    if treasure within 170:
        digTreasure()
        return

    dock = nearestDock(player, 170)

    if dock and player.health < player.maxHealth:
        repair()
```

## 15. Preservation checklist

A rebuild must keep:

- 25% AI surrender threshold;
- player never surrenders;
- 140-unit plunder radius;
- nearest surrendering target selection;
- instant removal on plunder;
- 1.5× payout;
- 60% payout on sink;
- sink payout at the moment health reaches zero;
- 2-second sink state;
- only plunders increment `kills`;
- map roll only after plunder;
- interaction priority: plunder → treasure → repair;
- no boarding/crew/ammo/cost mechanic.

## Fishing vessels

Fishing vessels can use the same surrender/plunder interaction as other non-player ships because they share the `Ship` damage/surrender pipeline. A surrendered fishing vessel may be plundered inside the existing plunder range using the player's normal `E` / right-click interaction. This is separate from fish-cargo unloading at docks.
