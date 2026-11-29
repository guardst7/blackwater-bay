/*
 * Blackwater Bay — Milestone 1 navigation smoke test.
 *
 * This test extracts the actual Milestone 1 navigation helper block from
 * Blackwater_Bay.html and executes it against synthetic islands. It does not
 * modify the game or use a browser DOM.
 */
const fs = require('fs');
const vm = require('vm');

const htmlPath = require('path').join(__dirname, '..', 'Blackwater_Bay.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const marker = '// Island-aware navigation — Milestone 1';
const start = html.indexOf(marker);
const end = html.indexOf('function findClearSpawn');
if (start < 0 || end < 0) throw new Error('Milestone 1 navigation block not found');
const helperSource = html.slice(html.lastIndexOf('// ---------------------------------------------------------------------', start), end);

const context = {
  console,
  Math,
  TAU: Math.PI * 2,
  WORLD: { size: 6400 },
  CONFIG: {
    runtime: { worldBoundary: 40 },
    ships: { ai: { navigation: {
      enabled: true,
      sampleCount: 16,
      clearancePadding: 38,
      edgeSampleStep: 28,
      nearestNeighborCount: 6,
      arrivalDistance: 55,
      replanCooldownSeconds: 0.5,
      validationIntervalSeconds: 0.55,
      relevanceCorridorPadding: 260,
      maxRelevantIslands: 6,
      ringOffset: 40
    }}}
  },
  clamp: (v,a,b) => Math.max(a, Math.min(b,v)),
  lerp: (a,b,t) => a + (b-a)*t,
  dist: (ax,ay,bx,by) => Math.hypot(ax-bx, ay-by),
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
vm.runInContext(helperSource, context);

function island(x,y,r) { return { x, y, radii: Array(32).fill(r) }; }
function ship() { return { hitRadius: 35 }; }
function assert(ok, message) { if (!ok) throw new Error(message); }

// Direct open-water patrol remains a single segment.
context.islands = [island(300,300,50)];
let s = ship();
let route = context.planIslandAwareRoute(s, {x:50,y:50}, {x:150,y:150});
assert(route && route.length === 1, 'Open-water route should remain direct.');

// A single blocking island produces a detour and every segment remains safe.
context.islands = [island(300,300,120)];
route = context.planIslandAwareRoute(s, {x:100,y:300}, {x:500,y:300});
assert(route && route.length > 1, 'Blocked route should contain detour points.');
let prev = {x:100,y:300};
for (const point of route) {
  assert(context.segmentClearForShip(prev, point, s), 'Single-island route crosses protected coastline.');
  prev = point;
}
const safeTarget = context.sanitizeNavigationTarget(s, {x:500,y:300});
assert(Math.hypot(prev.x-safeTarget.x, prev.y-safeTarget.y) < 1e-6, 'Route must terminate at the sanitized patrol target.');

// Multiple islands: every chosen segment must clear every island.
context.islands = [island(250,300,95), island(450,300,95)];
route = context.planIslandAwareRoute(s, {x:80,y:300}, {x:620,y:300});
assert(route && route.length > 1, 'Multi-island route should contain detour points.');
prev = {x:80,y:300};
for (const point of route) {
  assert(context.segmentClearForShip(prev, point, s), 'Multi-island route crosses protected coastline.');
  prev = point;
}
const multiSafeTarget = context.sanitizeNavigationTarget(s, {x:620,y:300});
assert(Math.hypot(prev.x-multiSafeTarget.x, prev.y-multiSafeTarget.y) < 1e-6, 'Multi-island route must terminate at the sanitized target.');

// Simplification may remove points only when the new segment is safe.
const simplified = context.simplifyNavigationPath([{x:80,y:300}, ...route.slice(0,-1), multiSafeTarget], s);
prev = simplified[0];
for (let i=1; i<simplified.length; i++) {
  assert(context.segmentClearForShip(prev, simplified[i], s), 'Simplification created an unsafe segment.');
  prev = simplified[i];
}

// Corrective regression: a route blocked by land must not be replaced by a direct target.
context.islands = [island(300,300,120)];
const blockedRoute = context.planIslandAwareRoute(s, {x:100,y:300}, {x:500,y:300});
assert(blockedRoute && blockedRoute.length > 1, 'Corrective regression: blocked route must never collapse to direct target.');

// Corrective regression: validate that a route point can be approached without
// entering the protected coastline under the existing ship steering geometry.
let simShip = {
  x:100, y:300, hitRadius:35, heading:0, speed:0, maxSpeed:150, turnRate:1.5,
  navRoute:null, navIndex:0, navTarget:null, navReplanCooldown:0, navValidationTimer:0,
  steerToward(tx,ty,dt,throttleScale){
    const desired = Math.atan2(ty-this.y,tx-this.x);
    let diff = desired-this.heading;
    while(diff>Math.PI) diff-=Math.PI*2;
    while(diff<-Math.PI) diff+=Math.PI*2;
    this.turnInput = context.clamp(diff*2.2,-1,1);
    this.throttle = throttleScale*(Math.abs(diff)>2.4?0.3:1);
  }
};
for(let frame=0; frame<1800; frame++){
  const dt=1/60;
  context.steerTowardNavigated(simShip,{x:500,y:300},dt,0.55);
  const targetSpeed=simShip.throttle*simShip.maxSpeed;
  simShip.speed += (targetSpeed-simShip.speed)*context.clamp(60*dt/(simShip.maxSpeed*0.6+1),0,1);
  const turnFactor=0.35+0.65*context.clamp(Math.abs(simShip.speed)/simShip.maxSpeed,0,1);
  simShip.heading += simShip.turnInput*simShip.turnRate*turnFactor*dt;
  const nx=simShip.x+Math.cos(simShip.heading)*simShip.speed*dt;
  const ny=simShip.y+Math.sin(simShip.heading)*simShip.speed*dt;
  assert(!context.segmentBlockedByIsland({x:simShip.x,y:simShip.y},{x:nx,y:ny},context.islands[0],simShip.hitRadius), 'Steering simulation entered the protected island corridor.');
  simShip.x=nx; simShip.y=ny;
  if(Math.hypot(simShip.x-500,simShip.y-300)<10) break;
}

// Performance sanity: direct open-water routing should stay extremely cheap.
context.islands = [island(1000,1000,150),island(3000,2000,200),island(4500,4500,250)];
const perfStart=process.hrtime.bigint();
for(let i=0;i<5000;i++) context.planIslandAwareRoute(s,{x:100,y:6000},{x:6000,y:6000});
const perfMs=Number(process.hrtime.bigint()-perfStart)/1e6;
assert(perfMs<500, `Direct-route performance regression: 5000 plans took ${perfMs.toFixed(1)} ms.`);

console.log('Milestone 1 navigation smoke test passed (corrective revision).');
