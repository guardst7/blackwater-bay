# Blackwater Bay — Village and Villager Mechanics

## 1. Purpose

Villages are passive shoreline settlements that create a temporary defensive consequence when the player fires on them.

They are intentionally different from wildlife:

- village defense = short-lived harassment;
- wildlife aggression = persistent, dangerous escalation.

## 2. Village eligibility

Villages are created during world generation, once per page session.

An island qualifies only when:

```text
island.radius >= 205
```

Then:

```text
if random() <= 0.45:
    create village
else:
    no village
```

Not every island gets a village.

## 3. Village structure

Current village object:

```text
{
    huts[],
    tents[],
    campfire,
    centerAngle,
    alerted,
    alertTimer,
    emberTimer
}
```

### Huts

Configured range:

```text
5–10
```

Actual code:

```text
floor(random(5,10))
```

Therefore current actual count:

```text
5–9
```

Each hut contains:

```text
dx, dy
rot
s
roofColor
smokes
smokeTimer
archerCooldown
```

### Tents

Configured range:

```text
1–4
```

Actual code:

```text
floor(random(1,4))
```

Therefore current actual count:

```text
1–3
```

### Campfire

One campfire per village is placed near the average hut position with small random x/y jitter.

## 4. Village layout

If the island has a dock:

```text
centerAngle = dock.angle
```

Otherwise:

```text
centerAngle = randomAngle()
```

Huts and tents are placed around this angle, creating a coastal settlement cluster.

This relationship is primarily world-generation/layout logic.

## 5. Passive behavior

When not alerted:

- huts render;
- tents render;
- campfire glows;
- smoke may rise from selected huts;
- campfire embers periodically spawn;
- no villagers fire;
- no village attack logic runs.

Approximately 30% of huts receive ambient smoke behavior.

## 6. Village alert trigger

The player can alert a village when a cannonball impacts near its huts.

`tryVillageAlert(x,y)` checks every village.

First it requires:

```text
distance(cannonball impact, island center)
    <= island.radius * 1.3
```

Then it checks each hut:

```text
distance(impact, hut center) < 70
```

If one hut is within 70:

```text
alertVillage(village)
```

### Current implementation discrepancy

The general design prose describes an additional “~140 units from the village central point” condition.

The current code does **not** implement that center-distance test.

The actual trigger is hut proximity inside the island broad phase.

The configured field:

```text
combat.villageAlertHutRadius = 70
```

exists, but `tryVillageAlert()` currently uses literal `70`.

## 7. Which projectiles can alert villages?

Only cannonball impacts owned by the player call `tryVillageAlert()`.

In `updateCannonballs()`:

```text
if island collision:
    if owner == player:
        tryVillageAlert()
```

Therefore:

- player cannonballs can alert;
- enemy cannonballs cannot alert;
- arrows cannot alert;
- cannonballs that hit wildlife do not alert a village through this path;
- cannonballs that hit a ship do not alert a village.

The village trigger is specifically tied to the **island-collision impact branch**.

## 8. Alert state

Village fields:

```text
alerted
alertTimer
```

When `alertVillage()` runs:

```text
alerted = true
alertTimer = 14
```

If it was not already alerted, a toast announces the villagers have grabbed their bows.

If it is already alerted, the same 14-second timer is refreshed.

Therefore repeated hits can extend alert duration.

## 9. Alert duration

Each frame:

```text
alertTimer -= dt
```

When it reaches zero:

```text
alerted = false
```

No other persistence exists.

A village automatically becomes passive again after 14 seconds with no refreshing hit.

## 10. Villager rendering

While alerted, each hut gets an external villager figure.

The visual figure has:

- legs;
- tunic/body;
- head/hair;
- a drawn bow;
- bowstring;
- nocked arrow.

The figure is rendered outside the hut so the player can visually see which structures are active defenders.

This visual state is tied directly to `village.alerted`.

## 11. Archer firing

While the village is alerted and:

```text
gameState == "playing"
player.state == "active"
```

each hut independently handles its own archer cooldown.

For each hut:

```text
archerCooldown -= dt
```

When it reaches zero, the hut checks:

```text
distance(hut, player) < 380
```

If true, it fires.

After firing:

```text
archerCooldown = random(1.6, 2.8)
```

Each hut therefore has its own independent rhythm.

## 12. Archer range

Effective firing range:

```text
380 units
```

This is intentionally shorter than:

- player configured cannon range: 520;
- warship cannon range: 480.

This makes villagers a close-to-shore harassment system.

## 13. Archer aim

The archer aims with partial lead.

First:

```text
travelTime = distance / 300
```

Then:

```text
leadTime =
    clamp(travelTime, 0, 1.1) * 0.5
```

Then target point:

```text
targetX = player.x + player.velX() * leadTime
targetY = player.y + player.velY() * leadTime
```

`fireArrow()` then applies random aim spread:

```text
±0.09 radians
```

The result is intentionally imperfect predictive aiming.

## 14. Arrow projectile

Arrow fields:

```text
x, y
vx, vy
life
angle
trail[]
```

Movement:

```text
x += vx * dt
y += vy * dt
```

Speed:

```text
300 units/s
```

Lifetime:

```text
380 / 300 + 0.15
```

This is about 1.42 seconds.

## 15. Arrow damage

Every arrow that reaches the active player:

```text
player.damage(1, null)
```

Damage is exactly 1.

There is no arrow critical hit or variable damage.

## 16. Arrow collisions

Arrows:

- can hit the player;
- are removed on player hit;
- are removed on expiry;
- are removed if they collide with island land.

They do not damage:

- other ships;
- villagers;
- wildlife.

## 17. Village threat role

Village defense is not intended to be a full combat faction.

There is no:

- village HP;
- building destruction;
- villager HP;
- villager death;
- village loot;
- village capture;
- village conquest reward;
- permanent hostility;
- enemy spawning from villages.

Its mechanical purpose is:

```text
player fires on village
→ temporary visible warning
→ low-damage arrows for 14 seconds
→ village calms down
```

## 18. Village effects and particles

Ambient effects continue independently of alert state:

- campfire embers;
- hut smoke when configured.

Alert state adds the visible villager figures and arrows.

## 19. Reset behavior

`resetGame()` clears:

```text
village.alerted = false
village.alertTimer = 0
```

It does not regenerate village geometry.

Therefore every run uses the same villages for that page session.

## 20. Rebuild pseudocode

```text
generateVillage(island, docks):
    if island.radius < 205:
        return null

    if random() > 0.45:
        return null

    if island has dock:
        centerAngle = dock.angle
    else:
        centerAngle = randomAngle()

    hutCount = floor(random(5,10))
    tentCount = floor(random(1,4))

    create huts around centerAngle
    create tents around centerAngle
    create campfire near hut centroid

    return {
        huts,
        tents,
        campfire,
        centerAngle,
        alerted: false,
        alertTimer: 0,
        emberTimer: random(...)
    }
```

```text
onPlayerCannonballIslandImpact(x,y):
    for village:
        if distance(impact, village.island.center)
             <= village.island.radius * 1.3:

            if any hut within 70:
                village.alerted = true
                village.alertTimer = 14
```

```text
updateVillage(v):
    if alerted:
        alertTimer -= dt
        if alertTimer <= 0:
            alerted = false

        for each hut:
            archerCooldown -= dt

            if cooldown <= 0 and
               distance(hut, player) < 380 and
               player.state == active:

                fireArrow(hut, predictedPlayerPosition)
                cooldown = random(1.6,2.8)
```

## 21. Preservation checklist

Keep:

- 205 minimum island radius;
- 45% generation chance among eligible islands;
- current actual 5–9 hut count;
- current actual 1–3 tent count;
- dock-angle relationship;
- 14-second alert timer;
- 70-unit hut impact threshold;
- player-owned cannonball requirement;
- 380-unit archer range;
- 1 damage per arrow;
- 300-unit/s arrow speed;
- 1.6–2.8 s independent archer cooldowns;
- partial predictive lead;
- ±0.09 rad aim spread;
- no village destruction/loot/capture;
- reset clearing alert state only.
