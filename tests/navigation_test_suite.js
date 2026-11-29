#!/usr/bin/env node
/*
 * Blackwater Bay — Navigation Test Suite
 *
 * Runs against the navigation code embedded in the actual game HTML.
 * No external npm dependencies are required.
 *
 * Usage:
 *   node tests/navigation_test_suite.js
 *   node tests/navigation_test_suite.js --strict
 *   node tests/navigation_test_suite.js --json
 *   node tests/navigation_test_suite.js --repeat 5
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HTML_PATH = path.join(__dirname, '..', 'Blackwater_Bay.html');
const html = fs.readFileSync(HTML_PATH, 'utf8').replace(/\r\n/g, '\n');
const NAV_MARKER = '// Island-aware navigation — Milestone 1';
const NAV_END_MARKER = 'function findClearSpawn';
const navStart = html.indexOf(NAV_MARKER);
const navEnd = html.indexOf(NAV_END_MARKER, navStart);
const landStart = html.indexOf('function islandCollision');
if (navStart < 0 || navEnd < 0 || landStart < 0) throw new Error('Could not locate navigation block in Blackwater_Bay.html');
const helperSource = html.slice(landStart, navEnd);

const strict = process.argv.includes('--strict');
const json = process.argv.includes('--json');
const repeatArg = process.argv.indexOf('--repeat');
const repeat = repeatArg >= 0 ? Math.max(1, Number(process.argv[repeatArg + 1]) || 1) : 1;

function makeContext() {
  const context = {
    console,
    Math,
    TAU: Math.PI * 2,
    WORLD: { size: 6400 },
    CONFIG: {
      runtime: { worldBoundary: 40 },
      worldGeneration: { islandCollisionBroadPhaseFactor: 1.6, islandCollisionRadiusFactor: 0.6 },
      ships: { ai: { steerInputGain: 2.2, navigation: {
        enabled: true,
        sampleCount: 24,
        clearancePadding: 38,
        edgeSampleStep: 28,
        nearestNeighborCount: 6,
        arrivalDistance: 55,
        replanCooldownSeconds: 0.5,
        validationIntervalSeconds: 0.55,
        relevanceCorridorPadding: 260,
        maxRelevantIslands: 6,
        ringOffset: 40,
        lookAheadPoints: 4,
        turnSlowStartRadians: 0.8,
        turnSlowMinFactor: 0.55,
        courseChangeCooldownSeconds: 0.25,
        stuckDetectionEnabled: true,
        stuckDetectionIntervalSeconds: 0.25,
        stuckNoProgressSeconds: 1.5,
        stuckMinDisplacement: 12,
        stuckTriggerThrottle: 0.35,
        stuckNearIslandPadding: 34,
        stuckRecoveryDistance: 170,
        stuckRecoveryMinSpeed: 18,
        stuckRecoveryMaxSeconds: 4.5,
        stuckRecoveryCooldownSeconds: 2.0,
        stuckRecoveryTurnThrottle: 0.35,
        stuckRecoveryCruiseThrottle: 0.85,
        stuckRecoveryProbeDistance: 220,
        stuckRecoveryReleasePadding: 75,
        stuckRecoveryMaxAttempts: 4
      }}}
    },
    clamp: (v,a,b) => Math.max(a, Math.min(b,v)),
    lerp: (a,b,t) => a + (b-a)*t,
    dist: (ax,ay,bx,by) => Math.hypot(ax-bx, ay-by),
    angDiff: (a,b) => {
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    }
  };
  context.radiusAt = (isl, theta) => {
    const n = isl.radii.length;
    const t = ((theta % context.TAU) + context.TAU) % context.TAU;
    const idx = t / context.TAU * n;
    const i0 = Math.floor(idx) % n;
    const i1 = (i0 + 1) % n;
    const frac = idx - Math.floor(idx);
    return context.lerp(isl.radii[i0], isl.radii[i1], frac);
  };
  vm.createContext(context);
  vm.runInContext(helperSource, context, { filename: 'Blackwater_Bay.html:navigation' });
  return context;
}

function island(x, y, r, wobble = 0) {
  const radii = Array.from({ length: 32 }, (_, i) => {
    const t = i / 32 * Math.PI * 2;
    return r * (1 + wobble * Math.sin(3 * t + 0.4) * 0.55 + wobble * Math.sin(5 * t - 0.7) * 0.3);
  });
  return { x, y, radii };
}

function ship(hitRadius = 35) {
  return { hitRadius };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertSafeRoute(ctx, start, route, sh, label) {
  assert(route && route.length >= 1, `${label}: route was not produced`);
  let prev = start;
  for (const point of route) {
    assert(ctx.segmentClearForShip(prev, point, sh), `${label}: unsafe route segment (${prev.x.toFixed(1)},${prev.y.toFixed(1)}) → (${point.x.toFixed(1)},${point.y.toFixed(1)})`);
    prev = point;
  }
  return prev;
}

function simulateSteering(ctx, start, target, islands, options = {}) {
  ctx.islands = islands;
  const sh = Object.assign({
    x: start.x, y: start.y, hitRadius: options.hitRadius ?? 35,
    heading: options.heading ?? 0, speed: 0, maxSpeed: options.maxSpeed ?? 150,
    turnRate: options.turnRate ?? 1.5,
    navRoute: null, navIndex: 0, navTarget: null, navSourceTarget: null,
    navReplanCooldown: 0, navValidationTimer: 0,
    steerToward(tx, ty, dt, throttleScale) {
      const desired = Math.atan2(ty - this.y, tx - this.x);
      let diff = ctx.angDiff(this.heading, desired);
      this.turnInput = ctx.clamp(diff * 2.2, -1, 1);
      this.throttle = Math.max(0, Math.min(1, throttleScale)) * (Math.abs(diff) > 2.4 ? 0.3 : 1);
    }
  }, options.ship || {});

  const dt = 1 / 60;
  const maxFrames = options.maxFrames ?? 3600;
  let minTargetDistance = Infinity;
  let collisions = 0;
  let frames = 0;
  for (; frames < maxFrames; frames++) {
    ctx.steerTowardNavigated(sh, target, dt, options.throttle ?? 0.55);
    const targetSpeed = sh.throttle * sh.maxSpeed;
    sh.speed += (targetSpeed - sh.speed) * ctx.clamp(60 * dt / (sh.maxSpeed * 0.6 + 1), 0, 1);
    const turnFactor = 0.35 + 0.65 * ctx.clamp(Math.abs(sh.speed) / sh.maxSpeed, 0, 1);
    sh.heading += sh.turnInput * sh.turnRate * turnFactor * dt;
    const nx = sh.x + Math.cos(sh.heading) * sh.speed * dt;
    const ny = sh.y + Math.sin(sh.heading) * sh.speed * dt;
    if (islands.some(isl => ctx.pointInsideExpandedIsland(nx, ny, isl, ctx.navigationClearance(sh)))) collisions++;
    sh.x = nx; sh.y = ny;
    const td = Math.hypot(sh.x - target.x, sh.y - target.y);
    minTargetDistance = Math.min(minTargetDistance, td);
    if (td <= (options.arrivalDistance ?? 20)) break;
    if (Math.abs(sh.x) > 100000 || Math.abs(sh.y) > 100000) break;
  }
  return { ship: sh, frames, collisions, minTargetDistance, reached: minTargetDistance <= (options.arrivalDistance ?? 20) };
}

function simulatePatrolSequence(ctx, start, targets, islands, options = {}) {
  ctx.islands = islands;
  const sh = Object.assign({
    x:start.x, y:start.y, hitRadius:options.hitRadius ?? 35,
    heading:options.heading ?? 0, speed:0, maxSpeed:options.maxSpeed ?? 150,
    turnRate:options.turnRate ?? 1.5, navRoute:null, navIndex:0, navTarget:null,
    navSourceTarget:null, navReplanCooldown:0, navValidationTimer:0,
    navSteerIndex:0, navCourseChangeCooldown:0,
    steerToward(tx,ty,dt,throttleScale){
      const desired=Math.atan2(ty-this.y,tx-this.x);
      const diff=ctx.angDiff(this.heading,desired);
      this.turnInput=ctx.clamp(diff*2.2,-1,1);
      this.throttle=Math.max(0,Math.min(1,throttleScale))*(Math.abs(diff)>2.4?0.3:1);
    }
  }, options.ship || {});
  const dt=1/60;
  const maxFramesPerLeg=options.maxFramesPerLeg ?? 2400;
  let collisions=0;
  const legs=[];
  for(const target of targets){
    let reached=false;
    let frames=0;
    for(;frames<maxFramesPerLeg;frames++){
      ctx.steerTowardNavigated(sh,target,dt,options.throttle ?? 0.55);
      const targetSpeed=sh.throttle*sh.maxSpeed;
      sh.speed += (targetSpeed-sh.speed)*ctx.clamp(60*dt/(sh.maxSpeed*0.6+1),0,1);
      const turnFactor=0.35+0.65*ctx.clamp(Math.abs(sh.speed)/sh.maxSpeed,0,1);
      sh.heading += sh.turnInput*sh.turnRate*turnFactor*dt;
      const nx=sh.x+Math.cos(sh.heading)*sh.speed*dt;
      const ny=sh.y+Math.sin(sh.heading)*sh.speed*dt;
      if(islands.some(isl=>ctx.pointInsideExpandedIsland(nx,ny,isl,ctx.navigationClearance(sh)))) collisions++;
      sh.x=nx; sh.y=ny;
      if(Math.hypot(sh.x-target.x,sh.y-target.y)<(options.arrivalDistance??28)){reached=true;break;}
    }
    legs.push({target,frames,reached,x:sh.x,y:sh.y});
    if(!reached) break;
  }
  return {ship:sh,collisions,legs,reachedAll:legs.length===targets.length&&legs.every(x=>x.reached)};
}

// A tiny source-inspection helper catches future regressions where attack/fishing
// behavior bypasses the navigation layer entirely.
function sourceBetween(startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  const b = html.indexOf(endMarker, a + startMarker.length);
  return a >= 0 && b >= 0 ? html.slice(a, b) : '';
}

function runOnce(runIndex) {
  const ctx = makeContext();
  const sh = ship();
  const results = [];
  const test = (name, fn, status = 'required') => {
    try { fn(); results.push({ name, status: 'PASS', expected: status }); }
    catch (error) { results.push({ name, status: status === 'known-gap' && !strict ? 'KNOWN_GAP' : 'FAIL', expected: status, error: error.message }); }
  };

  test('Open water remains direct', () => {
    ctx.islands = [island(300,300,50)];
    const r = ctx.planIslandAwareRoute(sh, {x:50,y:50}, {x:150,y:150});
    assert(r && r.length === 1, 'clear route should be one direct segment');
  });

  test('Single blocking island produces safe detour', () => {
    ctx.islands = [island(300,300,120)];
    const start = {x:100,y:300};
    const target = {x:500,y:300};
    const r = ctx.planIslandAwareRoute(sh, start, target);
    const last = assertSafeRoute(ctx, start, r, sh, 'single island');
    const safeTarget = ctx.sanitizeNavigationTarget(sh, target);
    assert(Math.hypot(last.x-safeTarget.x,last.y-safeTarget.y) < 1e-6, 'route must terminate at sanitized target');
  });

  test('Multi-island route remains safe', () => {
    ctx.islands = [island(250,300,95), island(450,300,95)];
    const start = {x:80,y:300};
    const target = {x:620,y:300};
    const r = ctx.planIslandAwareRoute(sh, start, target);
    assertSafeRoute(ctx, start, r, sh, 'multi island');
  });

  test('Irregular island geometry remains safe', () => {
    ctx.islands = [island(400,300,135,0.35)];
    const start = {x:110,y:300};
    const target = {x:690,y:300};
    const r = ctx.planIslandAwareRoute(sh, start, target);
    assertSafeRoute(ctx, start, r, sh, 'irregular island');
  });

  test('Target inside island is sanitized outside coastline', () => {
    ctx.islands = [island(400,300,140)];
    const target = {x:400,y:300};
    const safe = ctx.sanitizeNavigationTarget(sh, target);
    assert(!ctx.pointInsideExpandedIsland(safe.x, safe.y, ctx.islands[0], ctx.navigationClearance(sh)+18), 'sanitized target remained inside expanded island');
  });

  test('Narrow passage remains safe', () => {
    ctx.islands = [island(330,300,115), island(560,300,115)];
    const start = {x:120,y:145};
    const target = {x:770,y:145};
    const r = ctx.planIslandAwareRoute(sh, start, target);
    assertSafeRoute(ctx, start, r, sh, 'narrow passage');
  });

  test('Route simplification never creates unsafe segment', () => {
    ctx.islands = [island(300,300,120)];
    const safeRoute = ctx.planIslandAwareRoute(sh, {x:100,y:300}, {x:500,y:300});
    assert(safeRoute && safeRoute.length > 1, 'fixture route was not produced');
    const raw = [{x:100,y:300}, ...safeRoute];
    const simplified = ctx.simplifyNavigationPath(raw, sh);
    let prev = simplified[0];
    for (let i=1;i<simplified.length;i++) {
      assert(ctx.segmentClearForShip(prev, simplified[i], sh), 'simplification created an unsafe segment');
      prev = simplified[i];
    }
  });

  test('Steering simulation reaches target without island entry', () => {
    const islands = [island(400,300,120)];
    const sim = simulateSteering(ctx, {x:100,y:300}, {x:700,y:300}, islands, { arrivalDistance: 28 });
    assert(sim.collisions === 0, `steering simulation had ${sim.collisions} island entries`);
    assert(sim.reached, `steering simulation did not reach target; min distance ${sim.minTargetDistance.toFixed(1)}`);
  });

  test('Unobstructed route planning is inexpensive', () => {
    ctx.islands = [island(1000,1000,150), island(3000,2000,200), island(4500,4500,250)];
    const t0 = process.hrtime.bigint();
    for (let i=0;i<5000;i++) ctx.planIslandAwareRoute(sh, {x:100,y:6000}, {x:6000,y:6000});
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    assert(ms < 500, `5000 direct plans took ${ms.toFixed(1)} ms`);
  });

  // Randomized deterministic fuzzing around multiple irregular islands.
  test('Deterministic randomized route fuzzing (100 cases)', () => {
    let seed = 0xC0FFEE;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
    ctx.islands = [
      island(1800,1800,210,0.28), island(3000,1800,250,0.22), island(4200,2600,180,0.32),
      island(2400,3600,220,0.25), island(3800,4200,260,0.20)
    ];
    let checked = 0;
    for (let i=0;i<100;i++) {
      const start = {x:600 + rand()*5000, y:600 + rand()*5000};
      const target = {x:600 + rand()*5000, y:600 + rand()*5000};
      const r = ctx.planIslandAwareRoute(sh, start, target);
      if (!r) continue;
      assertSafeRoute(ctx, start, r, sh, `fuzz case ${i}`);
      checked++;
    }
    assert(checked >= 70, `only ${checked}/100 randomized cases produced routes; expected at least 70`);
  });

  test('Patrol detour chooses a stable side of a blocking island', () => {
    ctx.islands=[island(400,300,130)];
    const r=ctx.planIslandAwareRoute(sh,{x:90,y:300},{x:710,y:300});
    assert(r && r.length>=2, 'blocked patrol should have intermediate route points');
    const sides=r.slice(0,-1).map(p=>Math.sign(p.y-300)).filter(v=>v!==0);
    assert(sides.length>0, 'detour has no identifiable obstacle side');
    assert(sides.every(v=>v===sides[0]), 'patrol detour switches obstacle side');
  });

  test('Navigation lookahead skips only already-visible safe route points', () => {
    ctx.islands=[island(400,300,120)];
    const sh2=Object.assign(ship(),{x:100,y:300,navIndex:0,navSteerIndex:0,navRoute:ctx.planIslandAwareRoute(sh,{x:100,y:300},{x:700,y:300})});
    assert(sh2.navRoute && sh2.navRoute.length>=2, 'fixture route missing');
    const chosen=ctx.chooseNavigationLookaheadPoint(sh2);
    assert(chosen && chosen.index>=0, 'lookahead point not selected');
    for(let i=sh2.navIndex+1;i<=chosen.index;i++){
      assert(ctx.segmentClearForShip({x:sh2.x,y:sh2.y},sh2.navRoute[i],sh2), 'lookahead selected an unsafe point');
    }
  });

  test('Navigation slows throttle before meaningful patrol turns', () => {
    const s2={x:0,y:0,heading:0,speed:40,maxSpeed:150,turnRate:1.5,hitRadius:35,steerToward(tx,ty,dt,scale){this.receivedScale=scale;}};
    ctx.steerTowardNavigatedPoint(s2,{x:0,y:-100},1/60,0.55);
    assert(s2.receivedScale<0.55, `turn easing did not reduce throttle: ${s2.receivedScale}`);
    assert(s2.receivedScale>0.3, `turn easing reduced throttle too aggressively: ${s2.receivedScale}`);
  });

  test('Long patrol sequence remains stable across multiple destinations', () => {
    const patrolIslands=[
      island(430,330,125,0.18),
      island(720,500,145,0.22),
      island(470,720,115,0.16)
    ];
    const targets=[{x:860,y:330},{x:260,y:650},{x:900,y:780},{x:220,y:220},{x:930,y:250}];
    const sim=simulatePatrolSequence(ctx,{x:90,y:330},targets,patrolIslands,{maxFramesPerLeg:2600});
    assert(sim.collisions===0, `long patrol sequence entered an island ${sim.collisions} times`);
    assert(sim.reachedAll, `long patrol sequence failed on leg ${sim.legs.length+1}`);
  });

  test('M2 navigation steering remains lightweight after tuning', () => {
    ctx.islands=[island(400,300,120)];
    const ships=Array.from({length:6},(_,i)=>({
      x:90, y:160+i*45, hitRadius:35, heading:0, speed:0, maxSpeed:150, turnRate:1.5,
      navRoute:null,navIndex:0,navTarget:null,navSourceTarget:null,navReplanCooldown:0,navValidationTimer:0,navSteerIndex:0,navCourseChangeCooldown:0,
      steerToward(tx,ty,dt,scale){const desired=Math.atan2(ty-this.y,tx-this.x);const diff=ctx.angDiff(this.heading,desired);this.turnInput=ctx.clamp(diff*2.2,-1,1);this.throttle=scale*(Math.abs(diff)>2.4?0.3:1);}
    }));
    const t0=process.hrtime.bigint();
    for(let frame=0;frame<1800;frame++){
      for(const s2 of ships) ctx.steerTowardNavigated(s2,{x:750,y:330},1/60,0.55);
    }
    const ms=Number(process.hrtime.bigint()-t0)/1e6;
    assert(ms<500, `1800×6 navigation steering calls took ${ms.toFixed(1)} ms`);
  });

  // Milestone 4/5 integration checks.
  const attackBlock = sourceBetween("} else if(this.aiState==='attack')", "} else if(this.aiState==='flee')");
  test('Warship attack branch routes orbit targets through navigation', () => {
    assert(/steerTowardNavigatedDynamic\(this/.test(attackBlock), 'attack branch is not using dynamic island-aware navigation');
    assert(!/\bthis\.steerToward\(/.test(attackBlock), 'attack branch still bypasses navigation with direct steering');
    assert(/attackBroadsideAngleTolerance/.test(attackBlock), 'existing broadside alignment logic was removed');
  });

  const fleeBlock = sourceBetween("} else if(this.aiState==='flee')", "  }\n  steerToward(tx,ty,dt,throttleScale)");
  test('Merchant flee branch routes escape targets through navigation', () => {
    assert(/steerTowardNavigatedDynamic\(this/.test(fleeBlock), 'flee branch is not using dynamic island-aware navigation');
    assert(!/\bthis\.steerToward\(/.test(fleeBlock), 'flee branch still bypasses navigation with direct steering');
    assert(/Math\.atan2\(this\.y-player\.y, this\.x-player\.x\)/.test(fleeBlock), 'flee direction no longer derives from the player-relative vector');
  });

  test('Dynamic target navigation refreshes without per-frame target churn', () => {
    ctx.islands=[];
    const s2={x:0,y:0,hitRadius:35,heading:0,speed:40,maxSpeed:150,turnRate:1.5,
      navRoute:null,navIndex:0,navTarget:null,navSourceTarget:null,navReplanCooldown:0,navValidationTimer:0,
      navSteerIndex:0,navCourseChangeCooldown:0,navDynamicTarget:null,navDynamicRefreshTimer:0,
      steerToward(tx,ty,dt,scale){this.received={tx,ty,scale};}};
    ctx.steerTowardNavigatedDynamic(s2,{x:500,y:0},1/60,0.5);
    const first={x:s2.navDynamicTarget.x,y:s2.navDynamicTarget.y};
    ctx.steerTowardNavigatedDynamic(s2,{x:510,y:0},1/60,0.5);
    assert(s2.navDynamicTarget.x===first.x && s2.navDynamicTarget.y===first.y,'dynamic target refreshed too eagerly for a small movement');
    ctx.steerTowardNavigatedDynamic(s2,{x:510,y:0},0.5,0.5);
    assert(s2.navDynamicTarget.x===510,'dynamic target did not refresh on the configured time cadence');
  });

  test('Blocked dynamic orbit target can produce an island-safe route', () => {
    ctx.islands=[island(400,300,125)];
    const s2=Object.assign(ship(),{x:90,y:300,heading:0,speed:0,maxSpeed:150,turnRate:1.5,
      navRoute:null,navIndex:0,navTarget:null,navSourceTarget:null,navReplanCooldown:0,navValidationTimer:0,
      navSteerIndex:0,navCourseChangeCooldown:0,navDynamicTarget:null,navDynamicRefreshTimer:0,
      steerToward(tx,ty,dt,scale){const desired=Math.atan2(ty-this.y,tx-this.x);const diff=ctx.angDiff(this.heading,desired);this.turnInput=ctx.clamp(diff*2.2,-1,1);this.throttle=scale;}});
    ctx.steerTowardNavigatedDynamic(s2,{x:710,y:300},1/60,0.8);
    assert(s2.navRoute && s2.navRoute.length>=2,'blocked dynamic target did not create a detour route');
    assertSafeRoute(ctx,{x:s2.x,y:s2.y},s2.navRoute,s2,'dynamic attack/flee target');
  });

  const fishingBlock = sourceBetween('function updateFishingVesselAI', 'class Ship');
  test('Fishing vessel destination states use shared navigation', () => {
    const rawSteerCount = (fishingBlock.match(/ship\.steerToward\(/g) || []).length;
    const navDynamicCount = (fishingBlock.match(/steerTowardNavigatedDynamic\(/g) || []).length;
    const navStaticCount = (fishingBlock.match(/steerTowardNavigated\(/g) || []).length;
    assert(rawSteerCount === 0, `fishing AI still has ${rawSteerCount} direct steer calls`);
    assert(navDynamicCount + navStaticCount >= 6, `fishing AI has only ${navDynamicCount + navStaticCount} navigated steering calls`);
  });

  test('Fishing school approach and pass targets use dynamic island-aware navigation', () => {
    assert(/fishingState==='approachSchool'[\s\S]*?steerTowardNavigatedDynamic\(ship/.test(fishingBlock), 'approachSchool does not use dynamic navigation');
    assert(/fishingState==='deployingNets'[\s\S]*?steerTowardNavigatedDynamic\(ship/.test(fishingBlock), 'deployingNets does not use dynamic navigation');
    assert(/fishingState==='fishingPass'[\s\S]*?steerTowardNavigatedDynamic\(ship/.test(fishingBlock), 'fishingPass does not use dynamic navigation');
  });

  test('Fishing dock approach uses shared island-aware navigation', () => {
    const dockBlock = sourceBetween("if(ship.fishingState==='approachDock')", "if(ship.fishingState==='unloading')");
    assert(/steerTowardNavigated\(ship,\{x:d\.cx,y:d\.cy\}/.test(dockBlock), 'approachDock bypasses navigation');
  });

  test('Fishing fallback waypoint uses shared island-aware navigation', () => {
    assert(/ship\.waypoint = ship\.waypoint \|\| pickWaypoint\(ship\);[\s\S]*?steerTowardNavigated\(ship,ship\.waypoint/.test(fishingBlock), 'fishing search fallback bypasses navigation');
  });

  test('Fishing flee destination uses dynamic island-aware navigation', () => {
    assert(/aiState==='flee'[\s\S]*?steerTowardNavigatedDynamic\(ship/.test(fishingBlock), 'fishing flee bypasses navigation');
  });

  test('Fishing destination route can clear a blocking island', () => {
    ctx.islands=[island(400,300,125)];
    const s2=Object.assign(ship(),{x:90,y:300,heading:0,speed:0,maxSpeed:82,turnRate:1.05,
      navRoute:null,navIndex:0,navTarget:null,navSourceTarget:null,navReplanCooldown:0,navValidationTimer:0,
      navSteerIndex:0,navCourseChangeCooldown:0,navDynamicTarget:null,navDynamicRefreshTimer:0,
      steerToward(tx,ty,dt,scale){const desired=Math.atan2(ty-this.y,tx-this.x);const diff=ctx.angDiff(this.heading,desired);this.turnInput=ctx.clamp(diff*2.2,-1,1);this.throttle=scale;}});
    ctx.steerTowardNavigatedDynamic(s2,{x:710,y:300},1/60,0.72);
    assert(s2.navRoute && s2.navRoute.length>=2,'fishing destination did not produce a detour');
    assertSafeRoute(ctx,{x:s2.x,y:s2.y},s2.navRoute,s2,'fishing destination');
  });

  test('Generic stuck-recovery logic exists in shared Ship runtime', () => {
    const classStart = html.indexOf('class Ship{');
    const shipSource = classStart >= 0 ? html.slice(classStart) : '';
    assert(/stuckRecoveryActive/.test(shipSource) && /updateStuckRecoveryControl/.test(html), 'shared stuck-recovery state/control is missing');
  });

  test('Stuck recovery activates from repeated island collision with movement intent', () => {
    ctx.islands=[island(400,300,120)];
    const s2={x:275,y:300,hitRadius:35,heading:0,speed:8,throttle:0.8,state:'active',isPlayer:false,aiState:'fishing',
      stuckSampleTimer:0,stuckLastSampleX:275,stuckLastSampleY:300,stuckTimer:0,stuckRecentCollisionTimer:0,stuckRecoveryCooldown:0,
      stuckRecoveryActive:false,stuckRecoveryAttempt:0,stuckRecoveryMonitorTimer:0,stuckRecoveryTimer:0,stuckRecoveryStartX:275,stuckRecoveryStartY:300,stuckRecoveryHeading:0,
      navRoute:[{x:100,y:100}],navIndex:0,navTarget:{x:100,y:100},navSourceTarget:{x:100,y:100},navReplanCooldown:0,navValidationTimer:0,navSteerIndex:0,navCourseChangeCooldown:0};
    for(let i=0;i<8;i++) ctx.observeStuckState(s2,0.25,true);
    assert(s2.stuckRecoveryActive,'recovery did not activate after sustained collision/low progress');
    assert(s2.aiState==='fishing','recovery changed the AI state');
  });

  test('Stuck recovery moves the ship away without teleporting', () => {
    ctx.islands=[island(400,300,120)];
    const s2={x:275,y:300,hitRadius:35,heading:0,speed:0,maxSpeed:150,turnRate:1.5,throttle:0.8,turnInput:0,state:'active',isPlayer:false,aiState:'attack',
      stuckSampleTimer:0,stuckLastSampleX:275,stuckLastSampleY:300,stuckTimer:0,stuckRecentCollisionTimer:0,stuckRecoveryCooldown:0,
      stuckRecoveryActive:false,stuckRecoveryAttempt:0,stuckRecoveryMonitorTimer:0,stuckRecoveryTimer:0,stuckRecoveryStartX:275,stuckRecoveryStartY:300,stuckRecoveryHeading:0,
      navRoute:null,navIndex:0,navTarget:null,navSourceTarget:null,navReplanCooldown:0,navValidationTimer:0,navSteerIndex:0,navCourseChangeCooldown:0};
    for(let i=0;i<8;i++) ctx.observeStuckState(s2,0.25,true);
    assert(s2.stuckRecoveryActive,'recovery did not activate');
    const startX=s2.x,startY=s2.y; let moved=0;
    for(let frame=0;frame<600;frame++){
      const active=ctx.updateStuckRecoveryControl(s2,1/60); if(!active) break;
      const targetSpeed=s2.throttle*s2.maxSpeed;
      s2.speed+=(targetSpeed-s2.speed)*ctx.clamp(60*(1/60)/(s2.maxSpeed*0.6+1),0,1);
      const turnFactor=0.35+0.65*ctx.clamp(Math.abs(s2.speed)/s2.maxSpeed,0,1);
      s2.heading+=s2.turnInput*s2.turnRate*turnFactor*(1/60);
      s2.x+=Math.cos(s2.heading)*s2.speed*(1/60); s2.y+=Math.sin(s2.heading)*s2.speed*(1/60);
      moved=Math.hypot(s2.x-startX,s2.y-startY);
      if(moved>=ctx.CONFIG.ships.ai.navigation.stuckRecoveryDistance) break;
    }
    assert(moved>=ctx.CONFIG.ships.ai.navigation.stuckRecoveryDistance,`recovery moved only ${moved.toFixed(1)} units`);
    assert(s2.x!==startX||s2.y!==startY,'recovery did not move the ship');
  });

  test('Stuck recovery retries with an alternate escape heading after timeout', () => {
    ctx.islands=[island(400,300,120)];
    const s2={x:275,y:300,hitRadius:35,heading:0,speed:0,maxSpeed:150,turnRate:1.5,throttle:0.8,turnInput:0,state:'active',isPlayer:false,aiState:'attack',
      stuckSampleTimer:0,stuckLastSampleX:275,stuckLastSampleY:300,stuckTimer:0,stuckRecentCollisionTimer:0,stuckRecoveryCooldown:0,
      stuckRecoveryActive:true,stuckRecoveryAttempt:0,stuckRecoveryMonitorTimer:1,stuckRecoveryTimer:0,stuckRecoveryStartX:275,stuckRecoveryStartY:300,stuckRecoveryHeading:0};
    const first=s2.stuckRecoveryHeading;
    const active=ctx.updateStuckRecoveryControl(s2,1/60);
    assert(active,'recovery did not remain active for alternate attempt');
    assert(s2.stuckRecoveryAttempt===1,'recovery did not advance to alternate attempt');
    assert(Number.isFinite(s2.stuckRecoveryHeading),'alternate recovery heading is invalid');
    assert(Math.abs(ctx.angDiff(first,s2.stuckRecoveryHeading))>0.001,'alternate attempt reused the exact same heading');
  });

  test('Stuck detector ignores low progress in open water', () => {
    ctx.islands=[];
    const s2={x:275,y:300,hitRadius:35,heading:0,speed:0,throttle:0.8,state:'active',isPlayer:false,aiState:'patrol',
      stuckSampleTimer:0,stuckLastSampleX:275,stuckLastSampleY:300,stuckTimer:0,stuckRecentCollisionTimer:0,stuckRecoveryCooldown:0,
      stuckRecoveryActive:false,stuckRecoveryAttempt:0,stuckRecoveryMonitorTimer:0,stuckRecoveryTimer:0,stuckRecoveryStartX:275,stuckRecoveryStartY:300,stuckRecoveryHeading:0};
    for(let i=0;i<20;i++) ctx.observeStuckState(s2,0.25,false);
    assert(!s2.stuckRecoveryActive,'open-water ship incorrectly entered stuck recovery');
  });

  test('Stuck detector ignores deliberate zero-throttle stops', () => {
    ctx.islands=[island(400,300,120)];
    const s2={x:275,y:300,hitRadius:35,heading:0,speed:0,throttle:0,state:'active',isPlayer:false,aiState:'patrol',
      stuckSampleTimer:0,stuckLastSampleX:275,stuckLastSampleY:300,stuckTimer:0,stuckRecentCollisionTimer:0,stuckRecoveryCooldown:0,
      stuckRecoveryActive:false,stuckRecoveryAttempt:0,stuckRecoveryMonitorTimer:0,stuckRecoveryTimer:0,stuckRecoveryStartX:275,stuckRecoveryStartY:300,stuckRecoveryHeading:0};
    for(let i=0;i<20;i++) ctx.observeStuckState(s2,0.25,false);
    assert(!s2.stuckRecoveryActive,'deliberately stationary ship incorrectly entered stuck recovery');
  });

  test('Stuck recovery preserves AI state and clears patrol navigation safely', () => {
    ctx.islands=[island(400,300,120)];
    const s2={x:275,y:300,hitRadius:35,heading:0,speed:0,throttle:0.8,state:'active',isPlayer:false,aiState:'patrol',
      stuckSampleTimer:0,stuckLastSampleX:275,stuckLastSampleY:300,stuckTimer:0,stuckRecentCollisionTimer:0,stuckRecoveryCooldown:0,
      stuckRecoveryActive:false,stuckRecoveryAttempt:0,stuckRecoveryMonitorTimer:0,stuckRecoveryTimer:0,stuckRecoveryStartX:275,stuckRecoveryStartY:300,stuckRecoveryHeading:0,
      navRoute:[{x:500,y:200}],navIndex:0,navTarget:{x:500,y:200},navSourceTarget:{x:500,y:200},navReplanCooldown:0,navValidationTimer:0,navSteerIndex:0,navCourseChangeCooldown:0};
    for(let i=0;i<8;i++) ctx.observeStuckState(s2,0.25,true);
    assert(s2.stuckRecoveryActive,'recovery did not activate');
    assert(s2.navRoute===null&&s2.navIndex===0,'patrol navigation route was not cleared');
    assert(s2.aiState==='patrol','recovery changed patrol AI state');
  });



  // -------------------------------------------------------------------
  // Milestone 6 — full navigation stress/regression coverage
  // These tests intentionally combine completed navigation systems rather
  // than replacing them with mock routing logic. They focus on regression
  // contracts at the boundaries between routing, ship state, and combat.
  // -------------------------------------------------------------------
  test('Dock target beside island remains routable', () => {
    const isl = island(420, 300, 140, 0.2);
    ctx.islands = [isl];
    const theta = 0.15;
    const rr = ctx.radiusAt(isl, theta) + ctx.navigationClearance(sh) + 44;
    const dockTarget = {x: isl.x + Math.cos(theta) * rr, y: isl.y + Math.sin(theta) * rr};
    const start = {x: 110, y: 300};
    const route = ctx.planIslandAwareRoute(sh, start, dockTarget);
    assertSafeRoute(ctx, start, route, sh, 'dock beside island');
    const last = route[route.length - 1];
    assert(Math.hypot(last.x-dockTarget.x, last.y-dockTarget.y) < 1e-6, 'dock target was not preserved');
  });

  test('Warship patrol-to-attack transition preserves navigated attack movement', () => {
    const attackBlock = sourceBetween("} else if(this.aiState==='attack')", "} else if(this.aiState==='flee')");
    assert(/steerTowardNavigatedDynamic\(this,\{x:tx,y:ty\}/.test(attackBlock), 'attack branch does not route its orbit target through shared navigation');
    assert(!/steerToward\(tx,ty/.test(attackBlock), 'attack branch contains a direct steer bypass for the orbit target');
  });

  test('Merchant patrol-to-flee transition preserves navigated escape movement', () => {
    const classStart = html.indexOf('class Ship{');
    const shipSource = classStart >= 0 ? html.slice(classStart) : '';
    assert(/else if\(this\.aiState==='flee'\)/.test(shipSource), 'shared merchant flee branch is missing');
    const fleeBlock = sourceBetween("} else if(this.aiState==='flee')", "  }\n  steerToward(tx,ty,dt,throttleScale)");
    assert(/steerTowardNavigatedDynamic\(this,\{x:tx,y:ty\}/.test(fleeBlock), 'merchant flee branch does not route its escape target through shared navigation');
  });

  test('Fishing school-to-dock cycle remains navigation-backed across every destination state', () => {
    const fishingStart = html.indexOf('function updateFishingVesselAI');
    const classStart = html.indexOf('class Ship{', fishingStart);
    const fishingBlock = fishingStart >= 0 && classStart >= 0 ? html.slice(fishingStart, classStart) : '';
    const requiredStates = ['searching','approachSchool','deployingNets','fishingPass','retrievingNets','approachDock','unloading'];
    for (const state of requiredStates) assert(fishingBlock.includes(`ship.fishingState==='${state}'`) || fishingBlock.includes(`ship.fishingState===\"${state}\"`), `missing fishing state ${state}`);
    const destinationCalls = (fishingBlock.match(/steerTowardNavigated(?:Dynamic)?\(/g)||[]).length;
    assert(destinationCalls >= 6, `expected navigation-backed fishing destinations, found ${destinationCalls}`);
    assert(!/ship\.steerToward\(/.test(fishingBlock), 'fishing AI contains a direct steering bypass');
    assert(/fishCargo=0/.test(fishingBlock) && /fishingState='searching'/.test(fishingBlock), 'fishing cycle does not reset cargo and return to searching');
  });

  test('Ship-to-ship collision during routed movement does not disable navigation', () => {
    const collisionSource = sourceBetween("// ship-ship collision (soft push)", "  }\n  runAI(dt, world)");
    assert(/for\(const other of allShips\(\)\)/.test(collisionSource), 'ship collision loop missing');
    assert(/resolveShipRamDamage\(this,other,d\)/.test(collisionSource), 'ram damage is not resolved during ship collision');
    assert(/this\.speed \*= CONFIG\.combat\.shipCollisionDamping/.test(collisionSource), 'existing soft collision damping missing');
    assert(!/clearShipNavigation\(this\)/.test(collisionSource), 'ship-to-ship collision unexpectedly clears navigation state');
  });

  test('Ramming during routed movement remains accidental and bounded by cooldown', () => {
    const fnStart = html.indexOf('function resolveShipRamDamage');
    const fnEnd = html.indexOf('\n\n// ---------------------------------------------------------------------', fnStart);
    assert(fnStart >= 0 && fnEnd > fnStart, 'ramming resolver function not found');
    const fnSource = html.slice(fnStart, fnEnd);
    const combatCfg = { ramming: {
      enabled:true, minImpactSpeed:18, baseDamage:4, speedDamage:28,
      rammingShipDamageMultiplier:0.35, broadsideDamageMultiplier:1.45,
      bowSternDamageMultiplier:0.75, broadsideThreshold:0.35,
      bowSternThreshold:0.8, cooldownSeconds:0.9
    }};
    ctx.CONFIG.combat = combatCfg;
    vm.runInContext(fnSource, ctx, { filename:'Blackwater_Bay.html:ramming' });
    const a={x:100,y:300,heading:0,speed:120,maxSpeed:150,ramCooldown:0,alive:true,state:'active',isPlayer:false,
      velX(){return Math.cos(this.heading)*this.speed;}, velY(){return Math.sin(this.heading)*this.speed;},
      health:100, damage(amount){this.health-=amount;}};
    const b={x:150,y:300,heading:Math.PI/2,speed:0,maxSpeed:150,ramCooldown:0,alive:true,state:'active',isPlayer:false,
      velX(){return Math.cos(this.heading)*this.speed;}, velY(){return Math.sin(this.heading)*this.speed;},
      health:100, damage(amount){this.health-=amount;}};
    const beforeA=a.health, beforeB=b.health;
    ctx.resolveShipRamDamage(a,b,50);
    assert(a.health<beforeA && b.health<beforeB, 'routed collision did not produce bounded ram damage');
    assert(a.ramCooldown===0.9 && b.ramCooldown===0.9, 'ram cooldown was not applied to both ships');
    const a2=a.health,b2=b.health;
    ctx.resolveShipRamDamage(a,b,50);
    assert(a.health===a2 && b.health===b2, 'ramming damage repeated before cooldown expired');
  });

  test('Sinking during routing stops movement AI cleanly without corrupting other navigation state', () => {
    const classStart = html.indexOf('class Ship{');
    const updateStart = html.indexOf('  update(dt, world){', classStart);
    const updateEnd = html.indexOf('  runAI(dt, world){', updateStart);
    const updateBlock = html.slice(updateStart, updateEnd);
    assert(updateBlock.includes("if(this.state==='sinking')"), 'sinking guard is missing from Ship.update');
    assert(updateBlock.indexOf("if(this.state==='sinking')") < updateBlock.indexOf('runAI'), 'sinking guard no longer precedes AI execution');
  });

  test('Long-running mixed-fleet navigation remains bounded and route-safe', () => {
    // Six deterministic ship profiles repeatedly patrol a square around a
    // multi-island cluster. Each leg uses the production navigator and the
    // existing Ship-style steering simulation. This is deliberately a long,
    // stable patrol stress test rather than an artificial impossible route.
    const islands = [
      island(500,500,120,0.18),
      island(1100,500,150,0.20),
      island(800,1050,155,0.18)
    ];
    const targets=[
      {x:180,y:180}, {x:1420,y:180}, {x:1420,y:1420}, {x:180,y:1420}
    ];
    const starts=[
      {x:180,y:180,heading:0}, {x:1420,y:180,heading:Math.PI/2},
      {x:1420,y:1420,heading:Math.PI}, {x:180,y:1420,heading:-Math.PI/2},
      {x:220,y:760,heading:0.2}, {x:1380,y:760,heading:Math.PI-0.2}
    ];
    const profiles=[
      [92,0.9,28],[108,1.05,32],[125,1.2,35],[98,0.95,30],[120,1.1,33],[135,1.25,36]
    ];
    let aggregateCollisions=0;
    for(let i=0;i<starts.length;i++){
      const [maxSpeed,turnRate,hitRadius]=profiles[i];
      const start=starts[i];
      const rotatedTargets=targets.map((_,k)=>targets[(k+i)%targets.length]);
      const result=simulatePatrolSequence(ctx,{x:start.x,y:start.y},rotatedTargets,islands,{maxSpeed,turnRate,hitRadius,throttle:0.62,maxFramesPerLeg:1500,arrivalDistance:38});
      aggregateCollisions+=result.collisions;
      assert(result.reachedAll, `mixed-fleet patrol profile ${i+1} failed to complete all destinations`);
      assert(Number.isFinite(result.ship.x)&&Number.isFinite(result.ship.y),'mixed-fleet patrol produced invalid position');
      assert(Math.abs(result.ship.x)<ctx.WORLD.size&&Math.abs(result.ship.y)<ctx.WORLD.size,'mixed-fleet patrol left world bounds');
    }
    assert(aggregateCollisions===0, `mixed-fleet patrol encountered ${aggregateCollisions} island entries`);
  });

  test('Long fishing-cycle contract remains intact across navigation and dock phases', () => {
    const fishingStart = html.indexOf('function updateFishingVesselAI');
    const classStart = html.indexOf('class Ship{', fishingStart);
    const fishingBlock = fishingStart >= 0 && classStart >= 0 ? html.slice(fishingStart, classStart) : '';
    const transitions = [
      /fishingState='approachSchool'/,
      /fishingState='deployingNets'/,
      /fishingState='fishingPass'/,
      /fishingState='retrievingNets'/,
      /fishingState='approachDock'/,
      /fishingState='unloading'/,
      /fishingState='searching'/
    ];
    for(const re of transitions) assert(re.test(fishingBlock), `fishing cycle transition missing: ${re}`);
    assert(/fishCargo>=ship\.fishHoldCapacity/.test(fishingBlock), 'full-hold dock transition missing');
    assert(/ship\.fishCargo=0/.test(fishingBlock), 'dock unload does not clear fish cargo');
    assert((fishingBlock.match(/steerTowardNavigatedDynamic\(ship/g)||[]).length>=4, 'dynamic fish-school navigation calls missing');
    assert((fishingBlock.match(/steerTowardNavigated\(ship/g)||[]).length>=2, 'static dock/search navigation calls missing');
  });

  test('Stress suite source contracts preserve non-combat AI rules', () => {
    const ramStart = html.indexOf('function resolveShipRamDamage');
    const ramEnd = html.indexOf('\n\n// ---------------------------------------------------------------------', ramStart);
    const ramSource = html.slice(ramStart, ramEnd);
    assert(/!rammer\.isPlayer && !target\.isPlayer/.test(ramSource), 'AI-vs-AI ram reaction suppression contract missing');
    assert(!/aiState='attack'/.test(ramSource), 'ram resolver creates a new AI attack state');
    assert(!/aiState='flee'/.test(ramSource), 'ram resolver creates a new AI flee state');
    assert(/cooldownSeconds/.test(ramSource), 'ram cooldown contract missing');
  });

  return { runIndex, results };
}

const runs = [];
for (let i=0;i<repeat;i++) runs.push(runOnce(i+1));

const flat = runs.flatMap(r => r.results);
const passes = flat.filter(r => r.status === 'PASS').length;
const gaps = flat.filter(r => r.status === 'KNOWN_GAP').length;
const fails = flat.filter(r => r.status === 'FAIL').length;
const summary = { runs: repeat, passes, knownGaps: gaps, failures: fails, strict, htmlPath: HTML_PATH };

if (json) {
  console.log(JSON.stringify({ summary, runs }, null, 2));
} else {
  console.log('\nBlackwater Bay — Navigation Test Suite');
  console.log('Target:', HTML_PATH);
  console.log('Mode:', strict ? 'STRICT' : 'STANDARD');
  console.log('');
  for (const r of flat) {
    const tag = r.status.padEnd(10);
    console.log(`${tag} ${r.name}${r.error ? ` — ${r.error}` : ''}`);
  }
  console.log('');
  console.log(`PASS: ${passes} | KNOWN GAP: ${gaps} | FAIL: ${fails}`);
  if (gaps) console.log('Known gaps are expected until their later navigation milestones are implemented.');
  if (strict && gaps) console.log('Strict mode treats known gaps as failures for milestone gating.');
}

if (fails > 0 || (strict && gaps > 0)) process.exitCode = 1;
