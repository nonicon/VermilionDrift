// Builds the static world once: terrain mesh, river, runway and airfield,
// villages, bridges, pines and clouds — all merged into a few draw calls.
import { Geometry } from "./engine.js";
import { terrainHeight, terrainColor, riverX, fbm, hash2 } from "./terrain.js";
import { WORLD } from "./config.js";

const C = {
  water: [0.10, 0.52, 0.58], waterDeep: [0.06, 0.38, 0.52],
  asphalt: [0.16, 0.16, 0.19], paint: [0.95, 0.93, 0.86], paintGold: [0.98, 0.76, 0.28],
  pine: [0.13, 0.34, 0.22], pineDark: [0.09, 0.26, 0.18], trunk: [0.36, 0.22, 0.13],
  adobe: [0.88, 0.72, 0.52], adobe2: [0.80, 0.60, 0.42], roof: [0.62, 0.26, 0.18],
  hangar: [0.20, 0.48, 0.50], hangarRoof: [0.85, 0.38, 0.22],
  bridge: [0.55, 0.38, 0.24], cloud: [1.0, 0.93, 0.86], cloudShade: [0.94, 0.74, 0.78],
  rock: [0.60, 0.34, 0.24], lamp: [1.0, 0.82, 0.42],
};

function buildTerrain() {
  const g = new Geometry();
  const half = WORLD.size / 2, step = 62;
  const n = Math.floor(WORLD.size / step);
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++)
    heights[j * (n + 1) + i] = terrainHeight(-half + i * step, -half + j * step);
  const at = (i, j) => heights[j * (n + 1) + i];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * step, z = -half + j * step;
    const h00 = at(i, j), h10 = at(i + 1, j), h01 = at(i, j + 1), h11 = at(i + 1, j + 1);
    const slope = Math.min(1, Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step);
    const col = terrainColor(x + step / 2, z + step / 2, (h00 + h11) / 2, slope);
    const a = [x, h00, z], b = [x + step, h10, z], c = [x + step, h11, z + step], d = [x, h01, z + step];
    if ((i + j) % 2 === 0) { g.tri(a, d, b, col); g.tri(b, d, c, col); }
    else { g.tri(a, d, c, col); g.tri(a, c, b, col); }
  }
  return g;
}

function buildRiver() {
  const g = new Geometry();
  for (let z = -6100; z < 6100; z += 120) {
    const x1 = riverX(z), x2 = riverX(z + 120);
    const w = 58 + Math.sin(z * 0.002) * 14;
    const col = (Math.floor(z / 120) % 2 === 0) ? C.water : C.waterDeep;
    g.flatQuad([x1 - w, 2.5, z], [x1 + w, 2.5, z], [x2 + w, 2.5, z + 120], [x2 - w, 2.5, z + 120], col);
    // Pale foam edges where the current meets the sand.
    g.flatQuad([x1 - w - 7, 2.8, z], [x1 - w + 3, 2.8, z], [x2 - w + 3, 2.8, z + 120], [x2 - w - 7, 2.8, z + 120], [0.92, 0.95, 0.90]);
    g.flatQuad([x1 + w - 3, 2.8, z], [x1 + w + 7, 2.8, z], [x2 + w + 7, 2.8, z + 120], [x2 + w - 3, 2.8, z + 120], [0.92, 0.95, 0.90]);
  }
  return g;
}

function buildAirfield() {
  const g = new Geometry();
  const r = WORLD.runway, y = r.height + 0.6;
  // Apron, runway strip, threshold bars, centreline dashes and numbers pad.
  g.flatQuad([r.x - 190, y - 0.3, r.z - 620], [r.x + 190, y - 0.3, r.z - 620],
         [r.x + 190, y - 0.3, r.z + 620], [r.x - 190, y - 0.3, r.z + 620], [0.55, 0.46, 0.34]);
  g.flatQuad([r.x - r.width / 2, y, r.z - r.length / 2], [r.x + r.width / 2, y, r.z - r.length / 2],
         [r.x + r.width / 2, y, r.z + r.length / 2], [r.x - r.width / 2, y, r.z + r.length / 2], C.asphalt);
  for (const side of [-1, 1])
    g.flatQuad([r.x + side * (r.width / 2 - 2), y + 0.15, r.z - r.length / 2],
           [r.x + side * (r.width / 2 - 0.4), y + 0.15, r.z - r.length / 2],
           [r.x + side * (r.width / 2 - 0.4), y + 0.15, r.z + r.length / 2],
           [r.x + side * (r.width / 2 - 2), y + 0.15, r.z + r.length / 2], C.paint);
  for (let z = -r.length / 2 + 70; z < r.length / 2 - 60; z += 92)
    g.flatQuad([r.x - 1.1, y + 0.15, r.z + z], [r.x + 1.1, y + 0.15, r.z + z],
           [r.x + 1.1, y + 0.15, r.z + z + 42], [r.x - 1.1, y + 0.15, r.z + z + 42], C.paint);
  for (const end of [-1, 1]) for (let i = -3; i <= 3; i++)
    g.flatQuad([r.x + i * 6 - 1.6, y + 0.15, r.z + end * (r.length / 2 - 46)],
           [r.x + i * 6 + 1.6, y + 0.15, r.z + end * (r.length / 2 - 46)],
           [r.x + i * 6 + 1.6, y + 0.15, r.z + end * (r.length / 2 - 14)],
           [r.x + i * 6 - 1.6, y + 0.15, r.z + end * (r.length / 2 - 14)], C.paint);
  // Edge lamps (also drawn glowing at dusk by the lights pass in main).
  for (let z = -r.length / 2; z <= r.length / 2; z += 82) for (const side of [-1, 1]) {
    g.box(r.x + side * (r.width / 2 + 5), y + 1.2, r.z + z, 1.4, 2.4, 1.4, C.lamp);
  }
  // Hangars, tower, fuel drums, windsock pole and a parked spare plane shape.
  for (let i = 0; i < 3; i++) {
    const hx = r.x + 150, hz = r.z - 260 + i * 170;
    g.box(hx, y + 13, hz, 74, 26, 96, C.hangar);
    g.box(hx, y + 29, hz, 84, 7, 106, C.hangarRoof, 0, 0.0);
    g.box(hx - 38, y + 11, hz, 2, 22, 70, [0.12, 0.20, 0.24]);
  }
  g.box(r.x - 150, y + 26, r.z + 120, 22, 52, 22, C.adobe);
  g.box(r.x - 150, y + 57, r.z + 120, 32, 12, 32, [0.16, 0.34, 0.44]);
  g.cone(r.x - 150, y + 63, r.z + 120, 26, 14, C.roof, 4);
  for (let i = 0; i < 8; i++)
    g.tube(r.x + 96 + (i % 4) * 7, y + 3.4, r.z + 300 + Math.floor(i / 4) * 8,
           r.z + 300 + Math.floor(i / 4) * 8, 3, 3, i % 2 ? C.hangarRoof : C.paintGold, 8);
  g.box(r.x - 90, y + 15, r.z - 420, 1.2, 30, 1.2, C.paint);
  g.cone(r.x - 82, y + 27, r.z - 420, 3.2, 15, C.hangarRoof, 6);
  return g;
}

function village(g, cx, cz, count, seed) {
  for (let i = 0; i < count; i++) {
    const a = hash2(seed + i, 3) * Math.PI * 2;
    const dist = 40 + hash2(seed + i, 5) * 210;
    const x = cx + Math.cos(a) * dist, z = cz + Math.sin(a) * dist * 0.8;
    const y = terrainHeight(x, z);
    if (y < 8) continue;
    const w = 16 + hash2(seed + i, 7) * 20, d = 14 + hash2(seed + i, 9) * 18;
    const h = 9 + hash2(seed + i, 11) * 12, rot = hash2(seed + i, 13) * Math.PI;
    g.box(x, y + h / 2, z, w, h, d, i % 3 ? C.adobe : C.adobe2, rot);
    g.cone(x, y + h, z, Math.max(w, d) * 0.72, 7 + hash2(seed + i, 15) * 5, C.roof, 4);
    g.box(x, y + h * 0.45, z, w * 0.24, h * 0.4, d + 0.6, C.lamp, rot);
  }
  // Chapel tower with a lit belfry — a landmark from the air.
  const y = terrainHeight(cx, cz);
  g.box(cx, y + 24, cz, 15, 48, 15, C.adobe);
  g.cone(cx, y + 48, cz, 14, 18, C.hangar, 4);
  g.box(cx, y + 40, cz, 16, 9, 16, C.lamp);
}

function buildSettlementsAndNature() {
  const g = new Geometry();
  village(g, -1180, -60, 26, 101);          // ferry village (parcel pad 1)
  village(g, 1620, -1680, 22, 202);         // mesa town
  village(g, -1350, -420, 18, 303);
  village(g, 1700, -1560, 16, 404);
  village(g, -160, 1180, 20, 505);          // south hamlet
  village(g, 2350, 620, 18, 606);
  // Two timber bridges over the river.
  for (const bz of [420, -1080]) {
    const bx = riverX(bz);
    for (let i = -5; i <= 5; i++) {
      const t = i / 5, x = bx + t * 190;
      const y = 26 + (1 - t * t) * 30;
      g.box(x, y, bz, 42, 4, 22, C.bridge, 0, -t * 0.32);
      g.box(x, y + 5, bz - 10, 42, 1.6, 1.6, C.trunk, 0, -t * 0.32);
      g.box(x, y + 5, bz + 10, 42, 1.6, 1.6, C.trunk, 0, -t * 0.32);
    }
    for (const side of [-1, 1]) g.box(bx + side * 150, 14, bz, 14, 34, 26, C.rock);
  }
  // Pines on the benches, cactus-green scrub near the floor.
  let placed = 0;
  for (let i = 0; i < 2600 && placed < 950; i++) {
    const x = (hash2(i, 41) - 0.5) * 9800, z = (hash2(i, 43) - 0.5) * 9800;
    const y = terrainHeight(x, z);
    const dRiver = Math.abs(x - riverX(z));
    if (y < 26 || y > 620 || dRiver < 170) continue;
    if (Math.hypot(x - WORLD.runway.x, z - WORLD.runway.z) < 720) continue;
    if (fbm(x * 0.0011, z * 0.0011, 2) < 0.46) continue;
    const s = 0.8 + hash2(i, 47) * 0.9;
    g.box(x, y + 4 * s, z, 1.6 * s, 8 * s, 1.6 * s, C.trunk);
    g.cone(x, y + 6 * s, z, 7.5 * s, 20 * s, i % 2 ? C.pine : C.pineDark, 7);
    g.cone(x, y + 16 * s, z, 5 * s, 15 * s, C.pine, 7);
    placed++;
  }
  // Scattered boulders in the canyon.
  for (let i = 0; i < 220; i++) {
    const z = (hash2(i, 51) - 0.5) * 9000;
    const x = riverX(z) + (hash2(i, 53) - 0.5) * 900;
    const y = terrainHeight(x, z);
    const s = 4 + hash2(i, 57) * 13;
    g.cone(x, y - 1, z, s, s * 1.15, C.rock, 6);
  }
  return g;
}

function buildClouds() {
  const g = new Geometry();
  for (let i = 0; i < 46; i++) {
    const x = (hash2(i, 61) - 0.5) * 11000;
    const z = (hash2(i, 63) - 0.5) * 11000;
    const y = 980 + hash2(i, 65) * 620;
    const puffs = 4 + Math.floor(hash2(i, 67) * 4);
    for (let p = 0; p < puffs; p++) {
      const px = x + (hash2(i * 9 + p, 69) - 0.5) * 420;
      const pz = z + (hash2(i * 9 + p, 71) - 0.5) * 190;
      const py = y + (hash2(i * 9 + p, 73) - 0.5) * 46;
      const r = 95 + hash2(i * 9 + p, 75) * 130;
      // Flattened low-poly ellipsoid from stacked cones.
      g.cone(px, py - r * 0.20, pz, r, r * 0.34, C.cloudShade, 9);
      g.cone(px, py, pz, r * 0.82, r * 0.30, C.cloud, 9);
    }
  }
  return g;
}

export function buildWorld(renderer) {
  return {
    terrain: renderer.upload(buildTerrain()),
    river: renderer.upload(buildRiver()),
    airfield: renderer.upload(buildAirfield()),
    settlements: renderer.upload(buildSettlementsAndNature()),
    clouds: renderer.upload(buildClouds()),
  };
}
