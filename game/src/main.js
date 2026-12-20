// Vermilion Drift — Canyon Mail Run.
// Game loop, input, objectives (rings, parcel pads, landing), cameras,
// particles and the title / pause / end states. Rendering lives in
// engine.js, the world in world.js, flight in physics.js, HUD in hud.js.
import { Renderer, Geometry, identity, multiply, perspective, viewMatrix, modelMatrix } from "./engine.js";
import { buildWorld } from "./world.js";
import { buildAircraft, buildPropeller, buildPropDisc, buildRing, buildPad, buildParcel, buildBeacon } from "./aircraft.js";
import { newPlaneState, stepFlight, headingDegrees, clamp } from "./physics.js";
import { drawHud, drawTitle, drawEndCard } from "./hud.js";
import { FlightAudio } from "./audio.js";
import { MISSIONS, WORLD, FLIGHT, PALETTE } from "./config.js";
import { terrainHeight } from "./terrain.js";

const canvas = document.getElementById("scene");
const hudCanvas = document.getElementById("hud");
const hud = hudCanvas.getContext("2d");
let renderer;
try {
  renderer = new Renderer(canvas);
} catch (err) {
  document.getElementById("fallback").style.display = "grid";
  throw err;
}

const world = buildWorld(renderer);
const planeMesh = renderer.upload(buildAircraft());
const propMesh = renderer.upload(buildPropeller());
const propDiscMesh = renderer.upload(buildPropDisc());
const ringGold = renderer.upload(buildRing([1.0, 0.72, 0.20]));
const ringNext = renderer.upload(buildRing([1.0, 0.85, 0.34]));
const ringDone = renderer.upload(buildRing([0.16, 0.78, 0.72]));
const padMesh = renderer.upload(buildPad());
const parcelMesh = renderer.upload(buildParcel());
const beaconMesh = renderer.upload(buildBeacon([1.0, 0.80, 0.36]));
const puffMesh = renderer.upload((() => { const g = new Geometry(); g.box(0, 0, 0, 1, 1, 1, [0.96, 0.88, 0.82]); return g; })());
const birdMesh = renderer.upload((() => {
  const g = new Geometry();
  g.tri([-3.4, 0, 0], [0, 0.7, 0.9], [0, 0, -0.9], [0.16, 0.12, 0.22]);
  g.tri([3.4, 0, 0], [0, 0, -0.9], [0, 0.7, 0.9], [0.16, 0.12, 0.22]);
  return g;
})());

// Sky dome with baked sunset gradient and sun glow, centred on the camera.
function buildSky(dusk) {
  const g = new Geometry();
  const R = 9200, latSteps = 42, lonSteps = 48;
  const sunDir = [-0.74, 0.34 - dusk * 0.24, -0.30];
  const sl = Math.hypot(...sunDir); sunDir.forEach((v, i) => sunDir[i] = v / sl);
  const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const colorAt = (dir) => {
    const t = clamp(dir[1], -0.08, 1);
    let col = t < 0.16
      ? mix3(PALETTE.horizon, PALETTE.skyLow, clamp(t / 0.16, 0, 1))
      : t < 0.48
        ? mix3(PALETTE.skyLow, PALETTE.skyMid, (t - 0.16) / 0.32)
        : mix3(PALETTE.skyMid, PALETTE.skyTop, (t - 0.48) / 0.52);
    const sunDot = Math.max(0, dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2]);
    col = mix3(col, PALETTE.sun, Math.pow(sunDot, 18) * 0.75);
    col = mix3(col, [1.0, 0.94, 0.78], Math.pow(sunDot, 320));
    const night = [0.05, 0.07, 0.20];
    return mix3(col, night, dusk * clamp(0.25 + t, 0, 1) * 0.72);
  };
  const point = (lat, lon) => [
    Math.cos(lat) * Math.sin(lon) * R, Math.sin(lat) * R, Math.cos(lat) * Math.cos(lon) * R,
  ];
  for (let j = 0; j < latSteps; j++) {
    const lat1 = -0.10 + (j / latSteps) * (Math.PI / 2 + 0.10);
    const lat2 = -0.10 + ((j + 1) / latSteps) * (Math.PI / 2 + 0.10);
    for (let i = 0; i < lonSteps; i++) {
      const lon1 = (i / lonSteps) * Math.PI * 2, lon2 = ((i + 1) / lonSteps) * Math.PI * 2;
      const a = point(lat1, lon1), b = point(lat1, lon2), c = point(lat2, lon2), d = point(lat2, lon1);
      const dirOf = (p) => [p[0] / R, p[1] / R, p[2] / R];
      g.quadColors(a, b, c, d, colorAt(dirOf(a)), colorAt(dirOf(b)), colorAt(dirOf(c)), colorAt(dirOf(d)));
    }
  }
  return renderer.upload(g);
}
const skyMeshes = [buildSky(0), buildSky(0.45), buildSky(1)];

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");

let missionIndex = clamp(parseInt(params.get("mission") || "0", 10) || 0, 0, MISSIONS.length - 1);
let mission = MISSIONS[missionIndex];
let state = "title";           // title | flying | paused | crashed | complete
let s = newPlaneState(mission);
let ringIndex = 0;
let padsDone = new Set();
let parcelsInFlight = [];
let puffs = [];
let cameraMode = 0;            // 0 chase, 1 cockpit, 2 orbit
let propAngle = 0;
let elapsed = 0;
let dropCooldown = 0;
let alarmTimer = 0;
const audio = new FlightAudio();
const keys = new Set();
const mouseSteer = { pitch: 0, roll: 0, dragging: false, x: 0, y: 0 };

function say(message, seconds = 3.2) {
  s.message = message;
  s.messageUntil = performance.now() + seconds * 1000;
}

function resetSortie(index) {
  missionIndex = index;
  mission = MISSIONS[index];
  s = newPlaneState(mission);
  ringIndex = 0;
  padsDone = new Set();
  parcelsInFlight = [];
  puffs = [];
  cameraMode = 0;
}

function startSortie(index) {
  resetSortie(index);
  state = "flying";
  audio.ensure();
  say("Throttle up with W — rotate at 66 knots, then follow the gold arrow.", 5);
}

function ringHeading(i) {
  const pts = [[WORLD.runway.x, WORLD.runway.height + 300, WORLD.runway.z], ...mission.rings];
  const from = pts[i], to = pts[i + 1];
  return Math.atan2(to[0] - from[0], -(to[2] - from[2]));
}

function objective() {
  if (ringIndex < mission.rings.length) {
    const target = mission.rings[ringIndex];
    return {
      title: `Thread ring ${ringIndex + 1} of ${mission.rings.length}`,
      detail: padsDone.size
        ? `Parcels delivered ${padsDone.size} of ${mission.pads.length} · SPACE drops a parcel`
        : "SPACE drops a parcel over a lit pad",
      target,
    };
  }
  const remaining = mission.pads.findIndex((_, i) => !padsDone.has(i));
  if (remaining >= 0) {
    const pad = mission.pads[remaining];
    return {
      title: `Deliver parcel ${padsDone.size + 1} of ${mission.pads.length}`,
      detail: "Slow down, line up over the lit pad, press SPACE",
      target: [pad[0], terrainHeight(pad[0], pad[1]) + 60, pad[1]],
    };
  }
  return {
    title: "Land at Vermilion Field",
    detail: "Gear down, flaps down, gentle sink — then roll to a stop",
    target: [WORLD.runway.x, WORLD.runway.height + 40, WORLD.runway.z - 200],
  };
}

function bearingAndDistance(target) {
  const dx = target[0] - s.pos[0], dz = target[2] - s.pos[2];
  const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const dist = Math.hypot(dx, target[1] - s.pos[1], dz);
  return { bearing, distanceText: dist > 1000 ? `${(dist / 1000).toFixed(1)} KM` : `${Math.round(dist)} M` };
}

function dropParcel() {
  if (state !== "flying" || !s.airborne || s.parcels <= 0 || dropCooldown > 0) return;
  s.parcels--;
  dropCooldown = 1.2;
  const fwd = [Math.sin(s.heading) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.heading) * Math.cos(s.pitch)];
  parcelsInFlight.push({
    pos: [s.pos[0], s.pos[1] - 2.5, s.pos[2]],
    vel: fwd.map((v) => v * s.speed * 0.92),
    landed: false, hit: false, spin: Math.random() * 3,
  });
  say(s.parcels > 0 ? "Parcel away!" : "Last parcel away!", 2);
}

function updateParcels(dt) {
  for (const p of parcelsInFlight) {
    if (p.landed) continue;
    p.vel[1] -= 9.81 * dt;
    p.vel[1] = Math.max(p.vel[1], -13);            // parachute terminal sink
    p.vel[0] *= 1 - dt * 0.55; p.vel[2] *= 1 - dt * 0.55;
    p.pos[0] += p.vel[0] * dt; p.pos[1] += p.vel[1] * dt; p.pos[2] += p.vel[2] * dt;
    p.spin += dt * 0.8;
    const ground = terrainHeight(p.pos[0], p.pos[2]);
    if (p.pos[1] <= ground + 1.4) {
      p.pos[1] = ground + 1.4;
      p.landed = true;
      let best = -1, bestDist = Infinity;
      mission.pads.forEach((pad, i) => {
        if (padsDone.has(i)) return;
        const d = Math.hypot(p.pos[0] - pad[0], p.pos[2] - pad[1]);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      if (best >= 0 && bestDist < FLIGHT.padRadius) {
        padsDone.add(best);
        p.hit = true;
        const points = Math.round(400 * (1 - bestDist / (FLIGHT.padRadius * 1.6)));
        s.score += points;
        say(`Parcel delivered, ${Math.round(bestDist)} m from the pad centre. +${points}`, 4);
        audio.parcel();
      } else {
        say("Parcel lost in the scrub. The village will send a mule.", 4);
        audio.thump();
      }
    }
  }
}

function checkRingCrossing(prevPos) {
  if (ringIndex >= mission.rings.length) return;
  const ring = mission.rings[ringIndex];
  const h = ringHeading(ringIndex);
  const normal = [Math.sin(h), 0, -Math.cos(h)];
  const signed = (p) => (p[0] - ring[0]) * normal[0] + (p[2] - ring[2]) * normal[2];
  const before = signed(prevPos), after = signed(s.pos);
  if (before === 0 || Math.sign(before) === Math.sign(after)) return;
  const t = before / (before - after);
  const cross = prevPos.map((v, i) => v + (s.pos[i] - v) * t);
  const radial = Math.hypot(cross[0] - ring[0], cross[1] - ring[1],
    (cross[2] - ring[2]) * Math.cos(h) + (cross[0] - ring[0]) * Math.sin(h) * 0);
  const flatRadial = Math.hypot(
    (cross[0] - ring[0]) * Math.cos(h) + (cross[2] - ring[2]) * Math.sin(h),
    cross[1] - ring[1]);
  const offset = Math.min(radial, flatRadial + Math.abs(cross[1] - ring[1]) * 0);
  if (flatRadial < FLIGHT.ringRadius) {
    const centreBonus = Math.round(150 * (1 - flatRadial / FLIGHT.ringRadius));
    s.score += 250 + centreBonus;
    ringIndex++;
    say(flatRadial < 9
      ? `Dead centre! Ring ${ringIndex} of ${mission.rings.length}. +${250 + centreBonus}`
      : `Ring ${ringIndex} of ${mission.rings.length} threaded. +${250 + centreBonus}`, 3.4);
    audio.ring();
    burst(ring, 26, [1.0, 0.80, 0.36]);
  } else if (flatRadial < FLIGHT.ringRadius + 20) {
    s.hull -= 9;
    say("Clipped the ring frame — hull dented!", 3);
    audio.thump();
  }
  void offset;
}

function burst(pos, count, color) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6;
    puffs.push({
      pos: [...pos],
      vel: [Math.cos(a) * Math.cos(e) * 16, Math.sin(e) * 16 + 4, Math.sin(a) * Math.cos(e) * 16],
      life: 0.9 + Math.random() * 0.7, size: 2.2 + Math.random() * 2.4, color,
    });
  }
}

function readInput() {
  const input = {
    throttleUp: keys.has("KeyW") || keys.has("ShiftLeft") || keys.has("ShiftRight"),
    throttleDown: keys.has("KeyS") || keys.has("ControlLeft"),
    pitch: 0, roll: 0, rudder: 0,
  };
  if (keys.has("ArrowUp")) input.pitch -= 1;        // push: nose down
  if (keys.has("ArrowDown")) input.pitch += 1;      // pull: nose up
  if (keys.has("ArrowLeft") || keys.has("KeyA")) input.roll -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) input.roll += 1;
  if (keys.has("KeyQ")) input.rudder -= 1;
  if (keys.has("KeyE")) input.rudder += 1;
  input.pitch = clamp(input.pitch + mouseSteer.pitch, -1, 1);
  input.roll = clamp(input.roll + mouseSteer.roll, -1, 1);
  s.brakes = keys.has("KeyB");
  return input;
}

function handleFlightEvents(events) {
  for (const ev of events) {
    if (ev === "liftoff") say("Airborne. Follow the gold arrow to ring 1.", 3.4);
    if (ev === "touchdown") { say("Smooth touchdown at Vermilion Field.", 3); audio.thump(); }
    if (ev === "firm") { say("Firm arrival — the gear took it.", 3); audio.thump(); }
    if (ev === "hard") { say("Hard landing! Hull damaged.", 3.6); audio.thump(); burst(s.pos, 18); }
    if (ev === "gear-up") { say("Gear-up landing — belly scraped raw!", 3.6); audio.thump(); burst(s.pos, 22); }
    if (ev === "field") say("Down in the scrub. Taxi is not an option out here.", 3.6);
    if (ev === "rough") { say("Rough ground tore at the airframe.", 3.6); }
    if (ev === "stopped-runway") {
      const done = ringIndex >= mission.rings.length && padsDone.size >= mission.pads.length;
      if (done && state === "flying") {
        const timeBonus = Math.max(0, Math.round((mission.parTime - s.time) * 2));
        const careBonus = Math.round(s.hull * 3 + s.fuel * 2);
        s.score += 500 + timeBonus + careBonus;
        state = "complete";
        audio.fanfare();
      } else if (state === "flying" && (s.fuel < 96 || s.hull < 96)) {
        s.fuel = Math.min(100, s.fuel + 34);
        s.hull = Math.min(100, s.hull + 30);
        say("Ground crew refuelled and patched the hull. Roll again when ready.", 4.5);
      }
    }
  }
  if (s.hull <= 0 && state === "flying") {
    s.hull = 0;
    state = "crashed";
    burst(s.pos, 46);
    audio.thump();
  }
}

// Title-screen autopilot: a lazy banked circle over the canyon.
function titleFlight(dt) {
  elapsed += dt;
  const a = elapsed * 0.055 + 2.2;
  const cx = -260, cz = -160, radius = 1150;
  s.pos = [cx + Math.cos(a) * radius, 640 + Math.sin(elapsed * 0.21) * 60, cz + Math.sin(a) * radius];
  s.heading = Math.atan2(-Math.sin(a), -Math.cos(a)) + Math.PI;
  s.heading = Math.atan2(Math.cos(a + Math.PI / 2) - Math.cos(a), -(Math.sin(a + Math.PI / 2) - Math.sin(a)));
  s.pitch = 0.03; s.roll = -0.42; s.speed = 58; s.throttle = 0.68;
  s.fuel = 100; s.hull = 100; s.airborne = true;
}

function update(dt) {
  elapsed += dt;
  dropCooldown = Math.max(0, dropCooldown - dt);
  propAngle += dt * (4 + s.throttle * 46);
  if (state === "title") { titleFlight(dt); }
  else if (state === "flying") {
    const prevPos = [...s.pos];
    const events = stepFlight(s, readInput(), mission, dt, elapsed);
    checkRingCrossing(prevPos);
    updateParcels(dt);
    handleFlightEvents(events);
    if (s.stalled || (s.fuel < 18 && s.fuel > 0)) {
      alarmTimer -= dt;
      if (alarmTimer <= 0) { audio.alarm(); alarmTimer = 1.1; }
    }
    // Exhaust puffs and wingtip vapour in hard turns.
    if (s.throttle > 0.25 && Math.random() < 0.75) {
      const back = [-Math.sin(s.heading), 0, Math.cos(s.heading)];
      puffs.push({
        pos: [s.pos[0] + back[0] * 5.5, s.pos[1] - 0.4, s.pos[2] + back[2] * 5.5],
        vel: [back[0] * 7, 1.6, back[2] * 7],
        life: 0.8 + Math.random() * 0.6, size: 1.1 + s.throttle * 1.6,
      });
    }
    if (Math.abs(s.roll) > 0.72 && s.speed > 52) {
      for (const side of [-1, 1]) {
        const right = [Math.cos(s.heading), 0, Math.sin(s.heading)];
        puffs.push({
          pos: [s.pos[0] + right[0] * side * 6.8, s.pos[1] + 1.1, s.pos[2] + right[2] * side * 6.8],
          vel: [0, -0.6, 0], life: 0.55, size: 1.5,
        });
      }
    }
  }
  for (const p of puffs) {
    p.life -= dt;
    p.pos[0] += p.vel[0] * dt; p.pos[1] += p.vel[1] * dt; p.pos[2] += p.vel[2] * dt;
    p.size += dt * 3.2;
  }
  puffs = puffs.filter((p) => p.life > 0).slice(-260);
  audio.update(state === "title" ? 0.4 : s.throttle, s.speed, s.airborne);
}

function cameraForFrame() {
  const fwd = [Math.sin(s.heading) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.heading) * Math.cos(s.pitch)];
  if (state === "title") {
    const a = elapsed * 0.07 + 0.8;
    const cam = [s.pos[0] + Math.cos(a) * 46, s.pos[1] + 13 + Math.sin(elapsed * 0.13) * 6, s.pos[2] + Math.sin(a) * 46];
    const yaw = Math.atan2(-(s.pos[0] - cam[0]), -(s.pos[2] - cam[2])) + Math.PI;
    const lookYaw = Math.atan2(s.pos[0] - cam[0], -(s.pos[2] - cam[2]));
    void yaw;
    return { cam, yaw: lookYaw, pitch: -0.10, roll: 0, fov: 1.02 };
  }
  if (cameraMode === 1) {
    const cam = [s.pos[0] + fwd[0] * 0.6, s.pos[1] + 1.55, s.pos[2] + fwd[2] * 0.6];
    const shake = s.buffet * 0.012;
    return {
      cam, yaw: s.heading + Math.sin(elapsed * 31) * shake,
      pitch: s.pitch + Math.cos(elapsed * 27) * shake, roll: s.roll, fov: 1.12,
    };
  }
  if (cameraMode === 2) {
    const a = elapsed * 0.16;
    const cam = [s.pos[0] + Math.cos(a) * 58, s.pos[1] + 20, s.pos[2] + Math.sin(a) * 58];
    return { cam, yaw: Math.atan2(s.pos[0] - cam[0], -(s.pos[2] - cam[2])), pitch: -0.24, roll: 0, fov: 1.0 };
  }
  // Chase: behind and above, lagging the bank so the horizon stays readable.
  const backDist = 25 + s.speed * 0.065;
  const cam = [
    s.pos[0] - fwd[0] * backDist,
    s.pos[1] - fwd[1] * backDist * 0.55 + 8.5,
    s.pos[2] - fwd[2] * backDist,
  ];
  const ground = terrainHeight(cam[0], cam[2]) + 4;
  cam[1] = Math.max(cam[1], ground);
  const shake = s.buffet * 0.02;
  return {
    cam, yaw: s.heading + Math.sin(elapsed * 29) * shake,
    pitch: s.pitch * 0.72 - 0.055, roll: s.roll * 0.52, fov: 1.04 + clamp(s.speed / FLIGHT.maxSpeed, 0, 1) * 0.14,
  };
}

function render() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  const w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
    hudCanvas.width = w; hudCanvas.height = h;
  }
  renderer.begin(w, h, mission.dusk);
  const { cam, yaw, pitch, roll, fov } = cameraForFrame();
  const viewProj = multiply(perspective(fov, w / h, 0.5, 16000), viewMatrix(cam, yaw, pitch, roll));
  const gl = renderer.gl;

  gl.depthMask(false);
  renderer.draw(skyMeshes[missionIndex], viewProj,
    modelMatrix(cam, 0, 0, 0), { emissive: 1, fog: 0 });
  gl.depthMask(true);
  renderer.draw(world.terrain, viewProj, identity());
  renderer.draw(world.river, viewProj, identity(), { emissive: 0.22 });
  renderer.draw(world.airfield, viewProj, identity());
  renderer.draw(world.settlements, viewProj, identity());
  renderer.draw(world.clouds, viewProj, identity(), { alpha: 0.94, emissive: 0.88, fog: 0.000045 });

  // Parcel pads with a soft beacon over the one still waiting.
  mission.pads.forEach((pad, i) => {
    const y = terrainHeight(pad[0], pad[1]);
    renderer.draw(padMesh, viewProj, modelMatrix([pad[0], y + 1.2, pad[1]], 0, 0, 0),
      { emissive: padsDone.has(i) ? 0.05 : 0.42 });
    if (!padsDone.has(i) && ringIndex >= mission.rings.length) {
      renderer.draw(beaconMesh, viewProj,
        modelMatrix([pad[0], y + 200, pad[1]], 0, Math.PI / 2, 0),
        { alpha: 0.09, emissive: 0.8, fog: 0.00004 });
    }
  });

  // Rings: next one bright and pulsing, done ones teal, the rest gold.
  mission.rings.forEach((ring, i) => {
    const mesh = i < ringIndex ? ringDone : i === ringIndex ? ringNext : ringGold;
    const pulse = i === ringIndex ? 1 + Math.sin(elapsed * 3.4) * 0.035 : 1;
    renderer.draw(mesh, viewProj, modelMatrix(ring, ringHeading(i), 0, 0, pulse),
      { emissive: i === ringIndex ? 0.85 : 0.38 });
    if (i === ringIndex) {
      renderer.draw(beaconMesh, viewProj,
        modelMatrix([ring[0], ring[1] - 200, ring[2]], 0, Math.PI / 2, 0),
        { alpha: 0.07, emissive: 0.8, fog: 0.00004 });
    }
  });

  for (const p of parcelsInFlight)
    renderer.draw(parcelMesh, viewProj, modelMatrix(p.pos, p.spin, 0, Math.sin(p.spin) * 0.2),
      { emissive: p.hit ? 0.4 : 0.1 });

  // Birds riding a thermal over the river bend.
  for (let i = 0; i < 7; i++) {
    const a = elapsed * 0.11 + i * 0.55;
    const bx = -420 + Math.cos(a) * (150 + i * 26);
    const bz = 180 + Math.sin(a) * (150 + i * 26);
    const by = 560 + Math.sin(elapsed * 0.8 + i) * 22 + i * 7;
    renderer.draw(birdMesh, viewProj,
      modelMatrix([bx, by, bz], Math.atan2(-Math.sin(a), -Math.cos(a)) + Math.PI, 0,
        Math.sin(elapsed * 6 + i * 1.7) * 0.45, 1.6), { fog: 0.00006 });
  }

  // The plane itself (hidden in cockpit view, where the panel frames it).
  if (cameraMode !== 1 || state === "title") {
    const planeModel = modelMatrix(s.pos, s.heading, s.pitch, s.roll);
    renderer.draw(planeMesh, viewProj, planeModel, { emissive: 0.06 });
    const propLocal = modelMatrix([0, 0.02, -5.25], 0, 0, propAngle);
    renderer.draw(propMesh, viewProj, multiply(planeModel, propLocal), { emissive: 0.08 });
    if (s.throttle > 0.35)
      renderer.draw(propDiscMesh, viewProj,
        multiply(planeModel, modelMatrix([0, 0.02, -5.3], 0, 0, 0)),
        { alpha: 0.16 + s.throttle * 0.14, emissive: 0.5, fog: 0 });
  }

  for (const p of puffs)
    renderer.draw(puffMesh, viewProj, modelMatrix(p.pos, p.life * 2, 0, 0, p.size),
      { alpha: clamp(p.life, 0, 1) * 0.34, emissive: 0.35, fog: 0.00005 });

  // HUD layer.
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
  const hw = window.innerWidth, hh = window.innerHeight;
  if (state === "title") {
    drawTitle(hud, hw, hh, MISSIONS, missionIndex);
  } else {
    const obj = objective();
    const nav = bearingAndDistance(obj.target);
    drawHud(hud, hw, hh, s, mission,
      { title: obj.title, detail: obj.detail, bearing: nav.bearing, distanceText: nav.distanceText },
      { cockpit: cameraMode === 1 });
    if (state === "paused")
      drawEndCard(hud, hw, hh, "PAUSED", [
        "The mail waits for no one — except now.",
        "P resume · R restart sortie · C camera",
      ]);
    if (state === "crashed")
      drawEndCard(hud, hw, hh, "DOWN IN THE CANYON", [
        `Score ${s.score} · rings ${ringIndex} of ${mission.rings.length} · parcels ${padsDone.size} of ${mission.pads.length}`,
        "The ferry village will fish the mail out of the river.",
        "Press R to fly the sortie again · ENTER for the title",
      ], "#ff6a55");
    if (state === "complete") {
      const mm = String(Math.floor(s.time / 60)).padStart(2, "0");
      const ss = String(Math.floor(s.time % 60)).padStart(2, "0");
      drawEndCard(hud, hw, hh, "MAIL DELIVERED", [
        `${mission.name} complete in ${mm}:${ss}`,
        `Score ${s.score} · hull ${Math.round(s.hull)}% · fuel ${Math.round(s.fuel)}% remaining`,
        missionIndex < MISSIONS.length - 1
          ? "Press ENTER for the next sortie · R to fly this one again"
          : "Every route flown. Press ENTER to return to the title.",
      ], "#39d0c4");
    }
  }
}

// Deterministic screenshot poses (?shot=1..4): real renders of the game,
// arranged so each frame shows a different face of the sortie.
function applyShot(shot) {
  if (shot === "1") {
    startSortie(0);
    Object.assign(s, {
      pos: [401, 438, 1078], heading: -0.71, pitch: -0.015, roll: -0.30,
      speed: 63, throttle: 0.74, fuel: 88, hull: 100, airborne: true, score: 250, time: 74,
    });
    ringIndex = 1;
    say("Ring 1 threaded. The river bends left — stay with it.", 60);
  } else if (shot === "2") {
    startSortie(0);
    Object.assign(s, {
      pos: [349, 408, 1018], heading: -0.71, pitch: 0.01, roll: -0.16,
      speed: 58, throttle: 0.70, fuel: 81, hull: 96, airborne: true, score: 500, time: 132,
    });
    ringIndex = 1;
    cameraMode = 1;
    say("Cockpit view — instruments lit, ring ahead.", 60);
  } else if (shot === "3") {
    startSortie(0);
    Object.assign(s, {
      pos: [WORLD.runway.x + 14, WORLD.runway.height + 168, WORLD.runway.z + 980],
      heading: -0.03, pitch: -0.055, roll: 0.05,
      speed: 41, throttle: 0.30, fuel: 34, hull: 92, airborne: true,
      score: 2350, time: 286, flaps: 1, gear: true, parcels: 0,
    });
    ringIndex = mission.rings.length;
    padsDone = new Set([0]);
    say("Final approach — gear down, flaps down, runway ahead.", 60);
  } else if (shot === "4") {
    resetSortie(0);
    state = "title";
    elapsed = 9;
    titleFlight(0);
  }
}

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  audio.ensure();
  if (state === "title") {
    if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3")
      resetSortie(parseInt(e.code.slice(-1), 10) - 1);
    if (e.code === "Enter" || e.code === "Space") startSortie(missionIndex);
    return;
  }
  if (e.code === "KeyC" && state === "flying") {
    cameraMode = (cameraMode + 1) % 3;
    say(["Chase camera", "Cockpit camera — instruments lit", "Orbit camera"][cameraMode], 2.2);
  }
  if (e.code === "KeyF" && state === "flying") {
    s.flaps = s.flaps ? 0 : 1;
    say(s.flaps ? "Flaps down — slower stall, more drag." : "Flaps up.", 2.2);
  }
  if (e.code === "KeyG" && state === "flying" && s.airborne) {
    s.gear = !s.gear;
    say(s.gear ? "Gear down and locked." : "Gear up — cleaner and faster.", 2.2);
  }
  if (e.code === "Space") dropParcel();
  if (e.code === "KeyP") {
    if (state === "flying") state = "paused";
    else if (state === "paused") state = "flying";
  }
  if (e.code === "KeyM") say(audio.toggleMute() ? "Sound muted." : "Sound on.", 2);
  if (e.code === "KeyR" && state !== "title") startSortie(missionIndex);
  if (e.code === "Enter" && state === "complete") {
    if (missionIndex < MISSIONS.length - 1) startSortie(missionIndex + 1);
    else { resetSortie(0); state = "title"; }
  }
  if (e.code === "Enter" && state === "crashed") { resetSortie(missionIndex); state = "title"; }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

canvas.addEventListener("pointerdown", (e) => {
  audio.ensure();
  if (state === "title") { startSortie(missionIndex); return; }
  mouseSteer.dragging = true; mouseSteer.x = e.clientX; mouseSteer.y = e.clientY;
});
window.addEventListener("pointermove", (e) => {
  if (!mouseSteer.dragging) return;
  mouseSteer.roll = clamp((e.clientX - mouseSteer.x) / 190, -1, 1);
  mouseSteer.pitch = clamp((e.clientY - mouseSteer.y) / 190, -1, 1);
});
window.addEventListener("pointerup", () => {
  mouseSteer.dragging = false; mouseSteer.pitch = 0; mouseSteer.roll = 0;
});
window.addEventListener("wheel", (e) => {
  if (state === "flying") s.throttle = clamp(s.throttle - Math.sign(e.deltaY) * 0.07, 0, 1);
}, { passive: true });

if (shotMode) applyShot(shotMode);

let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (state !== "paused" && !shotMode) update(dt);
  else if (shotMode) { propAngle += dt * 30; elapsed += dt * 0.25; }
  render();
  frames++;
  if (shotMode && frames === 12) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
