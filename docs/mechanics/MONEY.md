# Blackwater Bay — Money and Gold Mechanics

## 1. Purpose

The current monetary system is deliberately small.

The entire economy is a single integer ledger:

```text
gold
```

It is earned during a run and displayed as the player's doubloon total.

There is currently **no spending system**.

## 2. Gold initialization

At the beginning of every run:

```text
gold = 0
```

`resetGame()` performs this reset.

Gold does not carry between runs.

There is no save file or persistent wallet.

## 3. Gold sources

Current sources are:

1. plundering surrendering ships;
2. sinking enemy ships;
3. digging Queen Victoria's stolen treasure.

No other current mechanic awards gold.

### Not sources of gold

- village alerting;
- killing/defeating villagers;
- hitting wildlife;
- surviving a duration;
- visiting docks;
- sailing distance;
- firing cannons;
- repairing;
- destroying islands.

## 4. Ship stored gold values

Every spawned non-player ship receives a `goldValue` at spawn time.

### Merchant

```text
random 50–110
```

### Warship

```text
random 70–130
```

The value is stored on the ship and remains fixed for that ship.

It is not recomputed when health changes.

## 5. Plunder payout

A surrendering ship can be plundered within 140 units.

Payout:

```text
round(goldValue * 1.5)
```

This is the higher-value defeat method.

### Merchant example range

```text
50–110 stored
→ 75–165 plunder reward
```

### Warship example range

```text
70–130 stored
→ 105–195 plunder reward
```

The exact reward is integer-rounded.

## 6. Sink payout

When a non-player ship reaches 0 HP:

```text
round(goldValue * 0.6)
```

is immediately added.

This happens when the ship enters `sinking`, before the 2-second sink animation finishes.

### Merchant example range

```text
50–110 stored
→ 30–66 sink reward
```

### Warship example range

```text
70–130 stored
→ 42–78 sink reward
```

## 7. No double payout

A ship that is plundered is immediately:

```text
state = removed
```

so it does not later enter the sink payout path.

A ship that has entered `sinking` can no longer be plundered because `tryInteract()` only considers:

```text
state === "surrendering"
```

Therefore one enemy has one normal gold reward path.

## 8. Treasure payout

Treasure rewards are rolled when the map is created:

```text
220–480
```

then stored in `treasureHunt.reward`.

At dig time:

```text
awardGold(reward)
```

The reward is added once.

After digging:

```text
treasureHunt = null
```

so the same stash cannot be collected again.

## 9. `awardGold()` is the shared payout pipeline

All gold-producing actions should use:

```text
awardGold(amount, x, y, message)
```

It performs:

```text
gold += amount
floatingGold.push({
    x,
    y,
    amount,
    life: 1.0
})

optional toast with "+<amount>g"
play coin sound
update HUD gold display
```

This function is the correct integration point for future legitimate gold rewards.

## 10. Floating gold feedback

Each reward creates a temporary world-space floating number:

```text
+Ng
```

It:

- begins at the reward location;
- rises up to ~30 screen/world units visually;
- fades over about 1 second.

The display is not an inventory object.

There is no collectible gold coin entity to pick up.

The number is purely feedback for already-awarded currency.

## 11. HUD

The gold HUD is backed directly by the global `gold` variable.

`updateHUDNumbers()` writes:

```text
goldValueEl.textContent = gold
```

There is no separate wallet object.

## 12. End-of-run value

When the player dies, the end screen displays:

```text
Doubloons earned: <gold>
```

This is the total for the current run.

It is not converted to another score.

## 13. Kill/plunder counter relationship

`kills` is separate from `gold`.

- `gold` increases on all three reward paths.
- `kills` increases only on successful ship plunder.

Therefore:

```text
gold != kills
```

and there is no arithmetic relationship between them.

A run can gain gold from sinking or treasure without increasing `kills`.

## 14. Spending

There is currently no implementation for:

- buying upgrades;
- repairing for money;
- buying ammunition;
- recruiting crew;
- purchasing maps;
- buying ships;
- trading;
- shops;
- merchant prices;
- dock services with fees.

Repair at a dock is free.

Treasure maps are free.

Cannon fire is free.

## 15. Persistence

Gold is not persisted.

There is no current:

```text
localStorage
save/load
server wallet
profile economy
```

Every new run resets the ledger.

## 16. Rebuild pseudocode

```text
initializeRun():
    gold = 0
```

```text
awardGold(amount, x, y, message):
    gold += amount
    floatingGold.add(x, y, amount, 1.0)

    if message:
        showToast(message + " (+" + amount + "g)")

    playCoinSound()
    updateHUD()
```

```text
plunder(ship):
    ship.state = removed
    awardGold(round(ship.goldValue * 1.5))
    kills += 1
```

```text
sink(ship):
    ship.state = sinking
    awardGold(round(ship.goldValue * 0.6))
```

```text
digTreasure():
    awardGold(treasureHunt.reward)
    treasureHunt = null
```

## 17. Preservation checklist

Keep:

- one run-scoped `gold` ledger;
- gold starts at 0;
- merchant 50–110 stored value;
- warship 70–130 stored value;
- plunder = 1.5×;
- sink = 0.6×;
- treasure = 220–480;
- payouts rounded to integer;
- shared `awardGold()` path;
- floating `+Ng` feedback;
- free docks;
- no spending;
- no persistence;
- `kills` incrementing only on plunder.

## Fishing vessels

Fishing vessels currently carry a normal AI ship `goldValue` for the shared surrender/sinking/plunder pipeline. Their fish cargo is **not** converted to money when unloaded; fishing economy/sale pricing is future functionality.
