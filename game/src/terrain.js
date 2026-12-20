// Analytic canyon terrain: a winding river carved between banded mesas,
// with a flattened plateau for Vermilion Field. The same height function
// drives the mesh, collision, trees and villages, so they always agree.
import { WORLD } from "./config.js";

function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.55, freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    amp *= 0.52; freq *= 2.13;
  }
  return sum;
}

// Centre line of the river, as an x offset for a given z.
export function riverX(z) {
  return Math.sin(z * 0.00062) * 620 + Math.sin(z * 0.0017 + 1.3) * 260;
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function terrainHeight(x, z) {
  const dRiver = Math.abs(x - riverX(z));
  // Canyon walls rise away from the water in broad terraces.
  const wall = Math.pow(smoothstep(90, 1750, dRiver), 1.35) * 640;
  const terraces = Math.floor(wall / 95) * 22 + (wall % 95) * 0.55;
  const rolling = (fbm(x * 0.00055 + 7, z * 0.00055 - 3) - 0.5) * 300;
  const detail = (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 34;
  const rim = smoothstep(3800, 6100, Math.hypot(x, z)) * 520;
  let h = -6 + terraces + rolling * smoothstep(160, 900, dRiver) + detail * smoothstep(60, 420, dRiver) + rim;
  // Vermilion Field plateau.
  const r = WORLD.runway;
  const dField = Math.hypot((x - r.x) / 780, (z - r.z) / 980);
  const flat = 1 - smoothstep(0.55, 1.25, dField);
  h = h * (1 - flat) + r.height * flat;
  return h;
}

// Vertex colour for a terrain point: sand at the water, sage benches,
// vermilion and ochre strata on the walls, pale caps on the high mesas.
export function terrainColor(x, z, h, slope) {
  const dRiver = Math.abs(x - riverX(z));
  const grain = fbm(x * 0.006 + 21, z * 0.006, 3);
  const band = Math.sin(h * 0.055 + grain * 2.2);
  let r, g, b;
  if (h < 14 && dRiver < 150) { r = 0.86; g = 0.70; b = 0.47; }            // river sand
  else if (slope > 0.62) {                                                  // steep rock strata
    const t = 0.5 + 0.5 * band;
    r = 0.52 + 0.30 * t; g = 0.24 + 0.17 * t; b = 0.16 + 0.10 * t;
  } else if (h > 560) { r = 0.70; g = 0.53; b = 0.40; }                    // mesa caps
  else if (h > 300) { r = 0.64; g = 0.38; b = 0.23; }                      // ochre benches
  else {                                                                    // sage scrub flats
    const t = grain;
    r = 0.30 + 0.20 * t; g = 0.38 + 0.15 * t; b = 0.18 + 0.07 * t;
  }
  const shade = 0.88 + grain * 0.24;
  return [r * shade, g * shade, b * shade];
}

export { hash2, valueNoise, smoothstep };
