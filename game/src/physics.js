// Arcade-but-honest flight model: throttle, drag, gravity along the flight
// path, bank-to-turn, stall with buffet, flaps, gear drag, wind and gusts,
// ground roll, landing judgement and hull damage.
import { FLIGHT, WORLD } from "./config.js";
import { terrainHeight } from "./terrain.js";

export function newPlaneState(mission) {
  const r = WORLD.runway;
  return {
    pos: [r.x, r.height + 2.2, r.z + 380],
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: mission.fuel, hull: 100,
    flaps: 0, gear: true, brakes: false,
    airborne: false, stalled: false, buffet: 0,
    parcels: mission.pads.length, score: 0, time: 0,
    message: "", messageUntil: 0,
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function stepFlight(s, input, mission, dt, elapsed) {
  s.time += dt;
  // Throttle lever.
  if (input.throttleUp) s.throttle = clamp(s.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) s.throttle = clamp(s.throttle - dt * 0.55, 0, 1);
  if (s.fuel <= 0) s.throttle = 0;

  const stallSpeed = FLIGHT.stallSpeed - s.flaps * 4.5;
  s.stalled = s.airborne && s.speed < stallSpeed;
  const authority = clamp(s.speed / 46, 0.18, 1.15) * (s.stalled ? 0.45 : 1);

  // Pitch and roll answer at every speed, sluggishly when slow.
  const pitchTarget = input.pitch * 0.52;
  s.pitch += (pitchTarget - s.pitch) * Math.min(1, dt * 2.6 * authority);
  if (s.stalled) s.pitch -= dt * 0.55;                       // nose drops in the stall
  const rollTarget = input.roll * 1.05;
  s.roll += (rollTarget - s.roll) * Math.min(1, dt * 3.1 * authority);
  if (s.airborne) {
    const turn = Math.tan(clamp(s.roll, -1.1, 1.1)) * 9.81 / Math.max(s.speed, 24);
    s.heading += (turn + input.rudder * 0.16) * dt;
  } else {
    s.heading += input.rudder * clamp(s.speed / 30, 0, 1) * 0.5 * dt;
    s.roll *= Math.max(0, 1 - dt * 6);
    if (s.speed < FLIGHT.rotateSpeed) s.pitch = Math.min(s.pitch, 0.02);
  }
  s.buffet = s.stalled ? Math.min(1, s.buffet + dt * 3) : Math.max(0, s.buffet - dt * 3);

  // Energy: engine thrust, drag (flaps and gear add plenty), gravity.
  const thrust = s.throttle * 15.5 * (s.fuel > 0 ? 1 : 0);
  const dragK = 0.00115 + s.flaps * 0.0011 + (s.gear ? 0.00045 : 0);
  const drag = dragK * s.speed * s.speed + (s.brakes && !s.airborne ? 9 : 0);
  const gravityAlongPath = -Math.sin(s.pitch) * 9.81;
  s.speed = clamp(s.speed + (thrust - drag + gravityAlongPath) * dt, 0, FLIGHT.maxSpeed);
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * (0.04 + s.throttle * 0.26));

  // Wind: steady crosswind plus slow gusts, stronger with altitude.
  const gust = Math.sin(elapsed * 0.7) * mission.gust + Math.sin(elapsed * 2.3) * mission.gust * 0.35;
  const windX = (mission.wind + gust) * clamp(s.pos[1] / 500, 0.25, 1);
  const windZ = Math.cos(elapsed * 0.4) * mission.gust * 0.6;

  const cp = Math.cos(s.pitch);
  const vx = Math.sin(s.heading) * cp * s.speed + (s.airborne ? windX : 0);
  const vz = -Math.cos(s.heading) * cp * s.speed + (s.airborne ? windZ : 0);
  let vy = Math.sin(s.pitch) * s.speed;
  if (s.stalled) vy -= (stallSpeed - s.speed) * 0.85 + 4;
  if (!s.airborne) vy = 0;
  s.verticalSpeed = vy;
  s.pos[0] += vx * dt;
  s.pos[1] += vy * dt;
  s.pos[2] += vz * dt;
  s.pos[1] = Math.min(s.pos[1], WORLD.ceiling);

  // Ground contact.
  const ground = terrainHeight(s.pos[0], s.pos[2]);
  const wheelY = ground + 2.2;
  const events = [];
  if (s.pos[1] <= wheelY) {
    const r = WORLD.runway;
    const onRunway = Math.abs(s.pos[0] - r.x) < r.width / 2 + 14 &&
                     Math.abs(s.pos[2] - r.z) < r.length / 2 + 30;
    const sink = -s.verticalSpeed;
    if (s.airborne) {
      if (!s.gear) { s.hull -= 46; events.push("gear-up"); }
      else if (sink > 9 || Math.abs(s.roll) > 0.55) { s.hull -= 38; events.push("hard"); }
      else if (sink > 5) { s.hull -= 14; events.push("firm"); }
      else events.push(onRunway ? "touchdown" : "field");
      if (!onRunway && s.speed > 44) { s.hull -= 30; events.push("rough"); }
    }
    s.pos[1] = wheelY;
    s.airborne = false;
    if (s.throttle < 0.25) s.speed = Math.max(0, s.speed - dt * 7);
    if (onRunway && s.speed < 2) events.push("stopped-runway");
  } else if (s.pos[1] > wheelY + 1.2 && s.speed > FLIGHT.rotateSpeed * 0.8) {
    if (!s.airborne) events.push("liftoff");
    s.airborne = true;
  }
  return events;
}

export function headingDegrees(heading) {
  let deg = (heading * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

export { clamp };
