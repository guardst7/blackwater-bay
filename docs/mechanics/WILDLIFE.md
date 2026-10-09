# Blackwater Bay — Wildlife Mechanics

## 1. Purpose

Wildlife consists of whales and dolphins that normally behave as ambient world creatures.

They become dangerous only when the player deliberately attacks them.

The key rule is:

**one player cannonball hitting any whale or dolphin enrages the entire sea for the rest of the run.**

## 2. Wildlife object model

Both creature types use:

```text
class SeaCreature
```

with:

```text
type = "whale" | "dolphin"
x, y
heading
targetHeading
baseSpeed
speed
turnRate
bodyLen
bodyWid
z
vz
wanderTimer
rippleTimer
enraged
ramCooldown
visibility
state
stateTimer
```

Dolphins also use:

```text
leaping
leapT
nextLeap
```

Whales may use:

```text
blowQueued
nextBlow
```

## 3. Spawn population

### Whales

```text
6 whales
```

Each is spawned in water with:

- 600-unit spawn margin;
- 300-unit island clearance;
- base speed 34;
- turn rate 0.35;
- body length 78;
- body width 26.

### Dolphin pods

```text
5 pods
```

Each pod size is generated with:

```text
floor(random(3,6))
```

which produces:

```text
3, 4, or 5
```

dolphins.

So the current world normally contains 5 loose pods with 3–5 dolphins each.

Configured `dolphinPodSizeMax = 6` is exclusive because of `Math.floor()`.

Each dolphin is placed within ±40 units of the pod spawn center.

Pod members initially share a heading, but there is no separate persistent “pod AI” object; each dolphin is an independent `SeaCreature`.

## 4. Wildlife world persistence

Wildlife is spawned once when the script loads:

```text
const wildlife = spawnWildlife()
```

The array is not rebuilt by `resetGame()`.

This means the same whale/dolphin objects stay in the world across restarts.

`resetGame()` only explicitly clears:

```text
enraged = false
ramCooldown = 0
```

It does not recreate locations or fully reset ambient state timers.

## 5. Ambient whale state machine

Whales start:

```text
visibility = 0.1
state = under
stateTimer = random(4,14)
```

Normal cycle:

```text
under
  ↓
rising
  ↓
surfaced
  ↓
diving
  ↓
under
```

### Under

- visibility eases toward 0.12;
- speed = base speed × 0.85;
- timer counts down;
- on expiry → rising.

### Rising

- visibility eases toward 0.95;
- state lasts 1.1 s;
- on expiry → surfaced.

### Surfaced

- visibility eases toward 0.95;
- state lasts 4–7.5 s;
- may blow 1–2 times;
- creates ripples;
- on expiry → diving.

### Diving

- visibility eases toward 0.08;
- state lasts 1.0 s;
- then returns to under with a new 10–22 s under timer;
- emits a splash at the transition.

## 6. Whale blow behavior

When a whale reaches surfaced state:

```text
blowQueued = 2 if random() < 0.55 else 1
nextBlow = 0.15
```

Blows then occur on a 1.5–2.6 s randomized interval until the queue is exhausted.

Each blow produces:

- upward mist particles;
- a synthesized blow sound only when `audio.wildlifeEnabled` is `true`.

Ripples occur on a 0.5–0.9 s interval while surfaced.

## 7. Ambient dolphin state machine

Dolphins start:

```text
visibility = 0.2
state = under
stateTimer = random(2,7)
```

Cycle:

```text
under
  ↓
surfaced
  ↓
under
```

### Under

- visibility eases toward 0.22;
- speed = base × 0.9;
- on timer expiry → surfaced.

### Surfaced

- visibility eases toward 1;
- speed = base × 1.05 when not leaping;
- periodically attempts a leap;
- after surface timer expiry → under.

## 8. Dolphin leaping

Leap timer behavior:

- `leapChance = 0.7`;
- normal attempt delay 0.6–2.2 s;
- failed attempt retries after 1–2.4 s;
- leap duration 0.7 s;
- post-leap delay 2–5 s.

During a leap:

```text
z = sin(normalizedLeapTime * PI) * 22
```

The creature moves using:

```text
speed = base * 1.5
```

Splash effects occur at takeoff and landing.

## 9. Shared wildlife wandering

When not enraged, both creature types use a shared wander timer.

Every 3–7 seconds:

```text
targetHeading += random(-1.1, +1.1)
```

They then steer toward the target with their configured turn rate.

If an island collision is detected, the target heading is overridden to point away from the island collision normal.

Wildlife positions are then moved and clamped to the world boundary.

## 10. Wildlife have no normal HP

Whales and dolphins do not use `damage()` and have no health values.

Normally:

- cannons do not damage them in an HP sense;
- there is no harvest action;
- there is no wildlife loot.

A cannonball hitting wildlife is instead a global rage trigger.

## 11. Projectile hit trigger

`updateCannonballs()` checks wildlife after island collision and before ship collision.

If a cannonball hits any creature:

```text
hit = true
splashAt(...)
```

If the cannonball owner is the player:

```text
triggerWildlifeRage()
```

Enemy/AI cannonballs do **not** trigger wildlife rage.

This owner check is essential.

## 12. Global rage trigger

`triggerWildlifeRage()`:

1. sets global `wildlifeEnraged = true`;
2. shows one warning toast the first time;
3. sets `enraged = true` on every `SeaCreature` in the world.

There is:

- no radius;
- no propagation delay;
- no per-creature chance;
- no line-of-sight;
- no individual aggro target selection.

The whole wildlife population reacts immediately.

## 13. Enraged wildlife behavior

When `enraged === true`, the normal surface/dive/leap state machine is skipped.

Each creature:

- has visibility forced to 1;
- sets `targetHeading` directly toward the player's live position every frame;
- uses increased speed;
- keeps using the normal steering/movement and island avoidance block.

Current speed multipliers:

| Creature | Enraged multiplier |
|---|---:|
| Whale | 2.1× |
| Dolphin | 1.9× |

Approximate enraged speeds:

- whale: 71.4 units/s;
- dolphin: 117.8 units/s.

## 14. Player homing target

While player is alive and not sinking:

```text
targetHeading =
    atan2(player.y - creature.y,
          player.x - creature.x)
```

The creature homes continuously.

If player is unavailable or already sinking, enraged creatures resume simple wandering rather than deleting or despawning.

## 15. Ramming attack

After movement, an enraged creature checks contact with the player.

Contact test:

```text
distance < creature.bodyWid * 0.55 + player.hitRadius
```

and:

```text
ramCooldown <= 0
```

On contact:

### Whale

Random damage:

```text
16–24
```

### Dolphin

Random damage:

```text
7–12
```

Then:

```text
player.damage(damage, creature)
ramCooldown = 1.5
```

The player speed is also forced to at least 55 in magnitude to create a small impact bump.

### Config caveat

`combat.playerHitKnockbackSpeed` exists as a config field, but the implementation currently uses literal `55` in the ram response.

## 16. Ram cooldown

Each creature has its own cooldown.

This means multiple whales/dolphins can damage the player on independent 1.5-second timers.

There is no global ram cooldown.

## 17. Rage persistence

Rage lasts for the remainder of the current run.

There is no:

- calm timer;
- proximity-based forgiveness;
- creature-specific reset;
- kill/defeat state;
- appeasement action.

Only `resetGame()` clears rage.

## 18. Wildlife and land collision

Wildlife uses the same `islandCollision()` helper as ships.

This is important because the wildlife state machine is separate, but the land collision system is intentionally shared.

## 19. Rendering invariant

Wildlife rendering uses:

```text
g.translate(x-camera.x, y-camera.y-z)
g.rotate(heading)
```

The local +X axis is the nose/forward direction.

The local -X axis is the tail.

Do not move tail/fluke geometry to positive X during visual refactors.

## 20. Wildlife audio behavior

Wildlife audio is currently disabled by configuration while the wildlife system remains fully active. The authoritative setting is:

```json
"audio": {
  "wildlifeEnabled": false
}
```

When `wildlifeEnabled` is `false`, wildlife does **not** emit its ambient whale-blow sound, dolphin/whale soft-splash sound, or wildlife ram impact sound. The setting is audio-only: it does not change wildlife spawning, movement, surfacing, leaping, rage behavior, collisions, damage, or particle effects.

Do not disable the global audio system to achieve this. Other game sounds (cannons, combat impacts, ship sinking, plundering, treasure, and coins) must continue to work normally.

## 21. Ambient effects

Wildlife contributes to the shared particle system:

- whale spout mist;
- wildlife splashes;
- ripples.

These are not gameplay entities.

## 22. Rebuild pseudocode

```text
spawnWildlife():
    create 6 whales

    create 5 dolphin pods
    for each pod:
        size = floor(random(3,6))
        create that many dolphins near pod center
```

```text
onCannonballHitWildlife(ball, creature):
    consume ball
    splash()

    if ball.owner == player:
        triggerWildlifeRage()
```

```text
triggerWildlifeRage():
    if wildlifeEnraged == false:
        wildlifeEnraged = true
        show warning toast

    for creature in wildlife:
        creature.enraged = true
```

```text
update(creature):
    if enraged:
        targetHeading = directionToPlayer
        speed = baseSpeed * rageMultiplier
    else:
        run whale/dolphin surface-state machine

    steer toward targetHeading
    avoid islands
    move

    if enraged and contact player and cooldown <= 0:
        apply damage
        cooldown = 1.5
```

## 23. Preservation checklist

Keep:

- six whales;
- five dolphin pods;
- 3–5 dolphins per pod;
- ambient surface/under/leap state machines;
- global player-only rage trigger;
- instant all-creature rage;
- permanent run-long rage;
- full visibility while enraged;
- whale 2.1× speed;
- dolphin 1.9× speed;
- whale 16–24 damage;
- dolphin 7–12 damage;
- 1.5 s per-creature ram cooldown;
- shared island collision;
- no wildlife HP/loot;
- reset clears rage without regenerating the world.


## 10. Fish schools

Fish schools are ambient resource populations used by the implemented fishing-vessel system. Fishing vessels can find schools, tow nets through them, and receive fish in their own cargo. The schools themselves remain non-combat, non-colliding resource objects: there is **no school depletion, school damage, school gold value, or fish-specific audio mechanic** yet.

### Population and spawning

The world creates a configured number of persistent fish-school objects at page initialization. They use a **dedicated fish-school RNG stream** derived from `runtime.worldSeed`, so adding or retuning fish-school placement does not reshuffle the existing island, whale, dolphin, dock, village, enemy, or treasure RNG sequences.

Each school has:

```text
x, y
heading
speed
turnRate
radius
fishCount
members[]
wanderTimer
targetHeading
animTime
```

Each member has a fixed local offset plus cosmetic phase/size/angle data. Members move as a visual aggregation around the school center; they are not separate physics or gameplay entities.

### Slow movement

Schools move continuously and slowly through open water. Their heading changes only on a 12–24 second randomized wander interval by a small angle. The school turns away from island collision geometry and remains inside a configurable world-boundary margin.

The current default tuning is:

```text
9 fish schools
14–24 fish per school
9–16 units/second
42–78 unit school radius
12–24 second heading-change interval
```

### Rendering

Fish are drawn as small top-down silhouettes with mild per-fish variation and a very subtle school-density shimmer. They render in the existing wildlife pass before islands, so shoreline/island art remains in front of a school when appropriate.

Fish schools have no synthesized audio. This remains true regardless of `audio.wildlifeEnabled` because the fish currently have no sound hooks at all.

### Combat isolation

Fish schools are deliberately **not stored in the `wildlife` array** used by wildlife rage and cannonball-hit logic. A cannonball hit therefore cannot damage or enrage fish schools, and an enraged whale/dolphin state does not affect fish schools.

This separation is an intentional future-extension boundary: a later fishing system can query `fishSchools` and add catch/depletion behavior without changing whale/dolphin combat semantics.

### Reset and persistence

Like the existing whale/dolphin objects, fish schools are created once at page load and persist as world objects. `resetGame()` does not regenerate their positions. They continue moving while the game is on menus or in an ended state because `updateWildlife()` is called every frame.

### Mechanics-preservation requirements

Future refactors must preserve:

1. Fish schools remain ambient wildlife and do not become combat targets accidentally.
2. Fish-school movement remains slow and non-aggressive.
3. Fish schools must not be added to the whale/dolphin rage list.
4. Fish-school RNG must remain separate from the main world-generation RNG unless deliberately redesigning deterministic generation.
5. The current build has no fish-catching or fish-depletion mechanic; adding one is a separate feature change.

## Fishing vessels

Fishing vessels consume the existing `fishSchools` resource but are not part of the whale/dolphin `wildlife` array. Their full AI and cargo rules are documented in `docs/mechanics/FISHING.md`.
