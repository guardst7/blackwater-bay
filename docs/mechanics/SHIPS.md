# Blackwater Bay — Ship Mechanics

## 1. Purpose

This document is the rebuild specification for every mobile vessel in Blackwater Bay.

All vessels use one runtime class:

```text
class Ship
```

Types are:

```text
player
merchant
warship
fishing
```

The same movement, collision, health, projectile, and rendering code is shared. The constructor options and type/role checks provide the differences.

## 2. Ship object schema

A rebuilt `Ship` must preserve these core fields and meanings:

```text
id
x, y
heading
speed
throttle
type
isPlayer
name
hull = { length, width }
hitRadius
maxHealth
health
maxSpeed
turnRate
cannonRange
cannonDamage
cannonCooldownMax
cannonCooldown
state
sinkTimer
goldValue
sailColor
hullColor
flagColor
trail[]
aiState
waypoint
aggroRange
hitFlash
repairCooldown
wakeTimer
ramCooldown
```

`repairCooldown` exists on the object but is not used by the current repair logic.

## 3. Ship state machine

### Runtime state

```text
active
  |
  | AI health <= 25% (AI ships only)
  v
surrendering
  |
  | health <= 0
  v
sinking
  |
  | sink timer <= 0
  v
removed
```

The player never enters `surrendering`.

The player follows:

```text
active → sinking → removed
```

### Important implementation caveat

The code sets `state = 'surrendering'`, but `Ship.update()` does not have a special early-return branch for surrendered ships.

Therefore:

- the surrender visual state is guaranteed;
- interaction can detect the surrendering ship;
- but the existing AI state is not explicitly disabled.

A warship that was already in `attack` can continue AI attack updates and firing after surrender. A merchant that was already in `flee` can continue its flee AI. Preserve this current behavior unless it is intentionally changed.

## 4. Hit points and damage

`damage(amount, source, meta={})` does:

```text
ignore if sinking or removed

health -= amount
hitFlash = 0.25

if AI and not already attack/flee:
    merchant → flee
    warship → attack

if AI health <= 25% of max and active:
    state = surrendering

if health <= 0:
    health = 0
    state = sinking
    sinkTimer = 2.0
    play sink audio

    if AI:
        award 60% of stored gold value
```

Damage does not have armor, penetration, critical hits, or directional modifiers.

`source` is retained for the call path but does not currently alter damage amount.

## 5. Player ship — The Wicked Wench

Created in `resetGame()`:

| Property | Current value |
|---|---:|
| Name | The Wicked Wench |
| Hull length | 52 |
| Hull width | 19 |
| Max HP | 120 |
| Max speed | 165 |
| Turn rate | 1.7 rad/s |
| Cannon range config | 520 |
| Cannon damage | 13 / ball |
| Cannon cooldown | 1.1 s |
| Gold value | 0 |
| Initial heading | `-PI/2` |

The player is never AI-controlled.

### Critical range caveat

`player.cannonRange = 520` is stored, but the current player firing path does **not** enforce a 520-unit maximum target distance.

`tryFire()` sends the mouse world position directly to `fireBroadside()`.

Therefore the current mechanic is:

- cannon range is a configured/statistical value;
- it is not a hard player aim-distance gate.

Do not add a range check during a refactor unless deliberately changing the mechanic.

## 6. Merchant ships

| Property | Current value |
|---|---:|
| Hull length | 64 |
| Hull width | 24 |
| HP | 55 |
| Max speed | 95 |
| Turn rate | 1.0 rad/s |
| Cannon range | 0 |
| Cannon damage | 0 |
| Cannon cooldown | 999 |
| Gold value roll | 50–110 |
| Aggro range | 1 |

Merchants are non-combatants in intent.

They patrol and can flee after damage.

They do not have a functional cannon attack.

### Current implementation caveat

The configured `aggroRange = 1` is used by the generic flee exit test:

```text
if distance > aggroRange * fleeExitMultiplier
    return to patrol
```

With `fleeExitMultiplier = 2`, the merchant exits flee at ~2 units from the player.

The design prose describes a longer flee behavior, but the current code produces this short exit threshold.

## 7. Warships

| Property | Current value |
|---|---:|
| Hull length | 58 |
| Hull width | 20 |
| HP | 90 |
| Max speed | 150 |
| Turn rate | 1.5 rad/s |
| Cannon range | 480 |
| Cannon damage | 9 / ball |
| Cannon cooldown | 1.5 s |
| Gold value roll | 70–130 |
| Aggro range | 650 |

Warships are the main active enemy.

### Patrol → attack

While patrolling:

```text
if player alive
and player not sinking
and distance < 650
and type == warship:
    aiState = attack
```

### Attack behavior

When attacking:

- leave attack if player is dead/sinking or distance > `650 * 1.6 = 1040`;
- choose an orbit radius of `480 * 0.7 = 336`;
- establish an orbit target around the player;
- when within 480 units, choose one broadside normal (left/right) closest to the player;
- steer toward that broadside orientation;
- throttle at 0.4 when very close to desired orbit radius and 1.0 farther away;
- fire when heading error is <= 0.5 rad and cooldown is ready.

This broadside-alignment behavior is important: warships are not supposed to point their bows directly at the player before firing.

## 8. Fishing vessels

Fishing vessels are neutral, non-combat AI vessels implemented with the shared `Ship` runtime. They reuse the same movement, island collision, ship-to-ship collision/ramming, damage, surrender, sinking, and rendering contracts as other vessels where applicable, but they run a dedicated fishing state machine.

They never intentionally ram, attack, or fire cannons. They may be damaged by combat and may accidentally participate in the shared ship-to-ship ram-damage system. When damaged, they use the same flee behavior used by merchants.

The fishing cycle is:

```text
searching → approachSchool → deployingNets → fishingPass → retrievingNets
     ↑                                                   │
     │                          cargo < capacity ───────┘
     │
     └──── unloading ← approachDock ← cargo full
```

The hold capacity is 120 fish. A completed school crossing catches 16–28 fish, clamped at remaining capacity. Fish schools are not depleted in this version.

Fishing vessels target the nearest existing `fishSchools` object. They cross the moving school using the school's current heading, then repeat passes until full.

When full they use `nearestDock(...)` and the **existing six docks** generated by `genDocks()`. No fishing docks are created. They move to the existing dock center, stop, play the unloading animation, and clear fish cargo. The player's existing `E`/right-click dock repair behavior is not involved in unloading and is unchanged.

Fish cargo is currently an AI simulation resource only; unloading does not award gold. Fishing vessels retain normal AI `goldValue`, surrender, sinking-payout, and player-plunder compatibility shared by non-player ships.

The in-game fishing vessel sprite is a true top-down asset with local +X as its bow axis. Net deployment, retrieval, cargo, unloading, and sinking effects rotate with `Ship.heading`.

## 9. Enemy gold value

Gold is rolled once when each enemy is spawned:

```text
warship: random 70–130
merchant: random 50–110
```

The stored `goldValue` survives until the ship is plundered or sunk.

It is not rerolled on surrender.

## 10. Movement physics

Every ship uses:

```text
targetSpeed = throttle * maxSpeed * windBonus(heading)
```

Speed eases toward target speed with acceleration.

Idle drag is applied while throttle is zero.

Turn factor:

```text
0.35 + 0.65 * clamp(abs(speed)/maxSpeed, 0, 1)
```

Therefore:

- turn rate never becomes completely zero;
- turning is weaker at low speed;
- turning is stronger at higher speed.

Reverse throttle for the player is:

```text
-0.5
```

Therefore reverse target speed is half of forward max speed before wind effects.

## 11. Wind interaction

The wind multiplier is approximately:

```text
0.78 to 1.22
```

depending on heading relative to the global wind direction.

The same multiplier is applied to all ship types.

## 12. Ship-to-island collision

On movement:

```text
next position = current position + velocity * dt
```

Then:

```text
ic = islandCollision(nextX, nextY, hitRadius)
```

If collided:

```text
next position += collision normal * overlap
speed *= 0.35
```

Then world boundaries are clamped.

There is no direct collision damage.

## 13. Ship-to-ship collision

Every ship loops over all ships. The existing collision is still a soft physical push, but overlapping vessels can now also produce a **ramming damage event** when the collision represents meaningful closing speed.

Ignore:

- self;
- ships where `alive` is false;
- ships in `sinking`.

For overlap:

```text
push = (sum of hit radii - distance) / 2
```

The ship is pushed away by `push`. Its speed is then damped by `0.9`, preserving the previous soft-collision response.

### Ship-to-ship ramming damage

Ramming is a consequence of the normal ship collision system. There is **no AI steering goal that attempts to ram**, so merchants and warships do not adopt ramming as a combat strategy. They may still accidentally collide while patrolling, fleeing, or attacking, and the same ramming rules apply to those collisions.

A ram event is evaluated once per colliding ship pair. A per-ship `ramCooldown` prevents repeated damage while hulls remain in contact. The cooldown is `0.9` seconds by default.

The implementation determines which vessel is doing the ramming from movement along the collision normal. A ship must be moving toward the other vessel faster than the configured `minImpactSpeed` (`18`) to qualify as the rammer. If both ships are approaching, the one with the greater approach speed is treated as the rammer.

Impact speed is normalized by the rammer's configured `maxSpeed`, then used in: 

```text
baseDamage = 4 + 28 * speedRatio
```

where `speedRatio` is `impactSpeed / rammer.maxSpeed`, clamped to `0..1`. Therefore faster impacts cause more damage.

Target damage is directional. The code compares the line from the target to the rammer against the target's `heading`: 

- a **broadside/side impact** receives the configured `1.45×` multiplier;
- a **bow/stern impact** receives the configured `0.75×` multiplier;
- intermediate angles interpolate between those values.

The vessel doing the ramming takes reduced damage:

```text
rammerDamage = baseDamage * 0.35
targetDamage  = baseDamage * impact-angle multiplier
```

Both amounts are rounded to whole points and have a minimum of 1. This intentionally makes the rammer suffer less damage than the vessel it strikes, while preserving meaningful self-damage.

Ramming damage goes through the existing `Ship.damage()` path, so all established consequences still apply: hit flash, surrender at the normal threshold, sinking at 0 HP, and the existing sinking/gold behavior. Ramming does not award a separate bonus or bypass the existing economy.

For incidental **AI-vs-AI** collisions, the damage call suppresses the normal damage-triggered AI state change. This prevents a merchant/warship that accidentally collides with another AI vessel from turning that collision into a new combat decision. Player-caused ramming still uses the normal target AI reaction.

## 14. Cannon system

`fireBroadside(targetX, targetY)` is the only ship cannon implementation.

### Side selection

Compute target direction from ship to target.

Compute:

```text
left = heading - PI/2
right = heading + PI/2
```

Whichever side has the smaller angular difference to the target is chosen.

### Three cannonballs

Current settings:

| Cannon property | Value |
|---|---:|
| Ball count | 3 |
| Spread | 0.1 rad between adjacent offsets |
| Muzzle speed | 380 |
| Along-hull factor | 0.28 |
| Side offset | 4 |
| Muzzle smoke | 6 particles |

For ball index `i`:

```text
spread = (i - 1) * 0.1
angle = chosenSide + spread
```

The muzzle position is offset along the ship hull so the three cannonballs originate at distinct gun positions.

Velocity:

```text
ball velocity =
    muzzle direction * 380
    + ship current velocity
```

Each ball receives the firing ship's `cannonDamage`.

### Cooldown

After a successful broadside:

```text
cannonCooldown = cannonCooldownMax
```

The cooldown ticks toward zero every update.

No ammo resource exists.

## 15. Cannonball resolution

See `GENERAL_GAME_MECHANICS.md` for the full projectile system.

The ship-related part is:

```text
if cannonball hits ship:
    target.damage(cannonball.dmg, cannonball.owner)
```

A ship cannot be hit by its own cannonball.

A ship already `sinking` or `removed` is skipped.

## 16. Surrender

When an AI ship's HP reaches <= 25% max:

```text
state = surrendering
```

Thresholds with current stats:

| Ship | 25% threshold |
|---|---:|
| Merchant | 13.75 HP |
| Warship | 22.5 HP |

Health is not rounded to an integer internally.

The renderer displays:

- a yellow health bar for surrendering ships;
- a white flag;
- the text `surrendering`.

## 17. Sinking

When health reaches zero:

```text
health = 0
state = sinking
sinkTimer = 2.0
```

During sinking:

- speed is repeatedly damped by `0.9`;
- the ship continues to drift with its current heading;
- bubble particles can appear;
- the ship cannot be damaged again;
- cannon collision ignores it;
- after 2 seconds, `state = removed`.

For a non-player ship, the 60% gold payout occurs at the moment it enters `sinking`.

For the player, reaching `removed` triggers the end screen.

### Pirate sinking presentation

The player pirate ship has a rendering-only sinking presentation during the same 2.0-second `sinking` state. The effect is staged as: intact/heeling → structural break → three clipped pieces separating → fragments sinking/fading, with water rings, bubbles, and small debris. The animation reads the existing `sinkTimer`; it does not change the timer, movement, health, collision, gold, AI, cannon logic, or the `sinking → removed` transition.

Only the `player`/pirate ship receives this specialized breakup animation in this milestone. Warship and merchant sinking visuals remain on the existing shared fade/bubble behavior until their own dedicated sinking art is intentionally added.

## 18. Plundering

A surrendering ship can be instantly removed by player context interaction.

Conditions and payout are documented fully in `PLUNDERING.md`.

## 19. AI waypoint and navigation system

`pickWaypoint()` remains responsible for selecting the patrol destination:

- has a 50% chance to choose a dock when docks exist;
- applies ±60 units of jitter around the selected dock center;
- otherwise chooses a random location within a 400-unit world margin.

A waypoint is replaced when the current one is within 120 units.

Milestone 1 adds an island-aware route-planning layer beneath this existing destination selection. When a patrol destination is unobstructed, the ship still steers directly to it. When an island blocks the direct segment, the navigation layer supplies safe intermediate points around the islands and the existing `steerToward()` function follows them.

Milestone 2 adds bounded visible-point lookahead and turn-aware throttle easing to patrol route following. These are navigation-steering aids only: they do not replace `steerToward()` or alter ship physics constants. Milestone 4 also routes warship attack orbit targets and merchant flee destinations through a throttled dynamic-target navigation bridge. The patrol ring offset is 40 world units in the current tuning so the ship has additional clearance while following a turning arc.

## 20. Combat-state navigation integration

### Warship attack

When a warship is in `attack`, the combat AI still computes the desired orbit point around the player. Milestone 4 passes that moving orbit point through `steerTowardNavigatedDynamic()`.

- If the orbit point is directly reachable, the existing broadside-alignment steering continues as before.
- If an island blocks the orbit point, the navigator supplies an island-safe route and the route steering temporarily controls movement.
- Broadside firing rules, cannon cooldown, attack distances, and orbit radius remain unchanged.

### Merchant flee

When a merchant is in `flee`, it still computes a point in the player-relative away direction. Milestone 4 passes that destination through `steerTowardNavigatedDynamic()` so an intervening island can be routed around. The existing flee state and exit condition are unchanged.

### Dynamic target refresh

Moving attack/flee targets are sampled using:

```text
dynamicTargetRefreshSeconds = 0.35
dynamicTargetRefreshDistance = 45
```

This avoids rebuilding routes every frame while keeping the route responsive to meaningful target movement.

## 20. Enemy spawn safety

New enemies are tested for:

- world boundary clearance;
- player exclusion radius of 900;
- island clearance of 260 beyond island radius;
- enemy-to-enemy separation of 180.

Initial enemies are sampled in a 1050–1800 ring around the player.

## 21. Rendering invariants

All ships are strictly **top-down**.

The local +X axis is the physical bow/forward direction.

The visual renderer rotates the whole ship by `heading`.

Do not reintroduce a three-quarter vertical compression or pseudo-3D hull projection. The turning ship must preserve its intrinsic top-down direction.

## 22. Rebuild checklist

A rebuilt ship system is not equivalent unless all of the following survive:

- shared `Ship` class;
- player/merchant/warship stats;
- active/surrendering/sinking/removed state flow;
- 25% surrender threshold for AI;
- 60% sink payout;
- 3-ball broadside;
- target-side selection;
- inherited firing-ship velocity;
- cannon cooldown;
- wind-affected acceleration;
- speed-scaled turning;
- island push-out;
- ship-to-ship soft collision;
- warship patrol/attack orbit;
- merchant damage → flee transition;
- exact player/AI cannon firing paths;
- enemy population cap and spawn safety;
- top-down orientation invariant.

## Rendering / visual contract

Sinking artwork is documented separately in `SHIP_SINKING_VISUALS.md`. The ship type controls only the rendering treatment; sinking state, timer, movement, collision, combat, rewards, and removal remain shared `Ship` mechanics.

### Wake rendering preservation

Ship wakes use the existing particle trail. The previous three long static wake guide lines are intentionally removed from the ship renderer because they visually competed with the top-down ship art. Future refactors must not reintroduce those three static lines.

## Fishing vessel net orientation

Fishing-vessel net deployment and retrieval is a rendering-only extension of the ship renderer. The canonical fishing sprite points bow-forward along local `+X`, matching `Ship.heading`; therefore the net must attach at the transom/stern on local `-X` and trail behind the vessel. Do not place the net at the bow and do not reverse the ship heading to compensate.



### Fishing vessels

Fishing vessels share the `Ship` runtime and the merchant-like non-combat posture. Their visual net is a separate top-down asset anchored at the stern; it must never affect movement, collision, heading, or fish collection calculations.


## Universal stuck recovery (Milestone 3)

All non-player ships share a generic stuck-recovery safety layer. It monitors low displacement while the ship has active movement intent near an island and can use repeated island collisions as evidence of a trapped condition. Recovery temporarily overrides AI steering, selects a geometry-derived escape heading, and uses the existing movement physics to clear the coastline. It requires measured physical displacement before release and can try alternate headings after a timeout. There is no teleportation. The safety net does not rewrite AI state, gameplay targets, fishing cargo, dock behavior, or ship statistics. Patrol route state may be discarded so patrol can safely replan.
