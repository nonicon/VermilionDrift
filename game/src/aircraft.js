// The mail plane, the gold rings, parcel pads and parcels.
// Local aircraft axes: nose toward -Z, right wing toward +X, up +Y.
import { Geometry } from "./engine.js";
import { FLIGHT } from "./config.js";

const CREAM = [0.96, 0.90, 0.76], VERMILION = [0.86, 0.28, 0.16];
const TEAL = [0.10, 0.46, 0.50], GOLD = [0.98, 0.72, 0.24];
const DARK = [0.13, 0.13, 0.16], GLASS = [0.35, 0.68, 0.78];
const WOOD = [0.48, 0.30, 0.16], CANVAS = [0.78, 0.66, 0.46];

export function buildAircraft() {
  const g = new Geometry();
  // Fuselage: three tapered sections, cream over vermilion cheatline.
  g.tube(0, 0, 5.6, 1.4, 0.34, 0.92, VERMILION, 12, 1.12);
  g.tube(0, 0.06, 1.4, -2.4, 0.92, 0.98, CREAM, 12, 1.12);
  g.tube(0, 0.02, -2.4, -4.5, 0.98, 0.72, VERMILION, 12, 1.05);
  g.box(0, -0.28, -0.4, 1.9, 0.34, 6.4, TEAL);                 // cheatline band
  g.tube(0, 0.02, -4.5, -5.0, 0.72, 0.30, DARK, 12, 1.0);      // engine cowling
  // Canopy and windscreen.
  g.tube(0, 0.78, 0.9, -1.7, 0.55, 0.62, GLASS, 10, 0.82);
  g.box(0, 1.06, -0.4, 0.16, 0.34, 2.7, VERMILION);
  // High wing with dihedral, gold tips and teal roundels.
  for (const side of [-1, 1]) {
    g.box(side * 3.1, 1.02, -0.55, 6.2, 0.20, 2.05, CREAM, 0, side * 0.055);
    g.box(side * 6.35, 1.20, -0.55, 1.15, 0.22, 2.0, VERMILION, 0, side * 0.055);
    g.disc(side * 4.6, 1.16, -0.55, 0.78, TEAL, 18);
    g.disc(side * 4.6, 1.18, -0.55, 0.42, GOLD, 18);
    // Wing struts down to the fuselage.
    g.box(side * 1.65, 0.28, -1.15, 3.4, 0.13, 0.13, WOOD, 0, side * 0.42);
    g.box(side * 1.65, 0.28, 0.05, 3.4, 0.13, 0.13, WOOD, 0, side * 0.42);
    // Aileron hint at the trailing edge.
    g.box(side * 4.9, 1.10, 0.62, 3.4, 0.13, 0.5, TEAL, 0, side * 0.055);
  }
  // Tailplane and fin with a gold sun disc.
  for (const side of [-1, 1]) g.box(side * 1.55, 0.34, 5.15, 3.1, 0.16, 1.25, CREAM, 0, side * 0.04);
  g.box(0, 1.15, 5.2, 0.18, 1.9, 1.5, VERMILION);
  g.box(0, 1.55, 5.05, 0.22, 0.95, 0.95, GOLD);
  // Fixed tail-dragger gear with spatted wheels.
  for (const side of [-1, 1]) {
    g.box(side * 0.95, -0.95, -1.5, 0.16, 1.5, 0.16, WOOD, 0, side * 0.30);
    g.tube(side * 1.28, -1.72, -1.85, -1.15, 0.52, 0.52, DARK, 12, 1);
    g.tube(side * 1.28, -1.72, -1.88, -1.12, 0.24, 0.24, GOLD, 10, 1);
    g.box(side * 1.28, -1.28, -1.5, 0.34, 0.55, 1.5, VERMILION);
  }
  g.box(0, -0.62, 5.35, 0.16, 0.85, 0.16, WOOD);
  g.tube(0, -1.05, 5.2, 5.55, 0.26, 0.26, DARK, 10, 1);
  // Mail sacks lashed behind the cabin and a brass exhaust.
  g.box(-0.55, 0.72, 1.85, 0.85, 0.7, 1.1, CANVAS, 0.2);
  g.box(0.55, 0.70, 1.95, 0.8, 0.66, 1.0, [0.70, 0.56, 0.38], -0.15);
  g.tube(0.82, -0.42, -3.4, -2.2, 0.13, 0.13, [0.62, 0.46, 0.24], 8, 1);
  // Navigation lamps: red left, green right, white tail.
  g.box(-6.95, 1.24, -0.55, 0.3, 0.3, 0.3, [1.0, 0.16, 0.12]);
  g.box(6.95, 1.24, -0.55, 0.3, 0.3, 0.3, [0.16, 1.0, 0.42]);
  g.box(0, 0.45, 5.95, 0.26, 0.26, 0.26, [1.0, 0.96, 0.86]);
  return g;
}

// Spinning propeller, drawn separately so it can rotate about Z.
export function buildPropeller() {
  const g = new Geometry();
  for (const a of [0, Math.PI / 2]) {
    const dx = Math.cos(a), dy = Math.sin(a);
    g.box(dx * 0, dy * 0, 0, 0.34, 4.6, 0.10, WOOD, 0, a);
    g.box(-dy * 2.05, dx * 2.05, 0, 0.38, 0.62, 0.12, GOLD, 0, a);
    g.box(dy * 2.05, -dx * 2.05, 0, 0.38, 0.62, 0.12, GOLD, 0, a);
  }
  g.tube(0, 0, -0.28, 0.28, 0.34, 0.20, GOLD, 10, 1);
  return g;
}

// Translucent prop disc shown at high rpm.
export function buildPropDisc() {
  const g = new Geometry();
  const sides = 28;
  for (let i = 0; i < sides; i++) {
    const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
    g.quad([Math.cos(a1) * 0.4, Math.sin(a1) * 0.4, 0], [Math.cos(a1) * 2.35, Math.sin(a1) * 2.35, 0],
           [Math.cos(a2) * 2.35, Math.sin(a2) * 2.35, 0], [Math.cos(a2) * 0.4, Math.sin(a2) * 0.4, 0],
           [0.92, 0.88, 0.80]);
  }
  return g;
}

// A gate ring: torus tube in the XY plane, facing ±Z, with lamp studs.
export function buildRing(color) {
  const g = new Geometry();
  const R = FLIGHT.ringRadius, tube = 2.7, seg = 44, sides = 8;
  for (let i = 0; i < seg; i++) {
    const a1 = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
    for (let j = 0; j < sides; j++) {
      const b1 = (j / sides) * Math.PI * 2, b2 = ((j + 1) / sides) * Math.PI * 2;
      const p = (a, b) => [
        Math.cos(a) * (R + Math.cos(b) * tube),
        Math.sin(a) * (R + Math.cos(b) * tube),
        Math.sin(b) * tube,
      ];
      g.quad(p(a1, b1), p(a2, b1), p(a2, b2), p(a1, b2), color);
    }
    if (i % 4 === 0) {
      const a = a1;
      g.box(Math.cos(a) * R, Math.sin(a) * R, 0, 4.6, 4.6, 4.6, [1.0, 0.90, 0.55]);
    }
  }
  return g;
}

// Glowing parcel pad: concentric discs plus corner lamps.
export function buildPad() {
  const g = new Geometry();
  g.disc(0, 0, 0, FLIGHT.padRadius, [0.16, 0.50, 0.48], 36);
  g.disc(0, 0.5, 0, FLIGHT.padRadius * 0.72, [0.96, 0.90, 0.76], 36);
  g.disc(0, 1.0, 0, FLIGHT.padRadius * 0.46, [0.86, 0.28, 0.16], 36);
  g.disc(0, 1.5, 0, FLIGHT.padRadius * 0.20, [0.98, 0.72, 0.24], 24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.box(Math.cos(a) * FLIGHT.padRadius, 3, Math.sin(a) * FLIGHT.padRadius, 3, 6, 3, [1.0, 0.82, 0.42]);
  }
  return g;
}

export function buildParcel() {
  const g = new Geometry();
  g.box(0, 0, 0, 2.6, 2.0, 2.6, CANVAS);
  g.box(0, 0, 0, 2.75, 0.5, 0.7, VERMILION);
  g.box(0, 0, 0, 0.7, 0.5, 2.75, TEAL);
  g.cone(0, 2.2, 0, 3.4, 1.6, [0.96, 0.90, 0.76], 12);   // little parachute canopy
  return g;
}

// Vertical light pillar marking the active objective.
export function buildBeacon(color) {
  const g = new Geometry();
  // 400 m pillar along local Z; callers pitch it upright with no scaling.
  g.tube(0, 0, -200, 200, 4.5, 4.5, color, 12, 1);
  return g;
}
