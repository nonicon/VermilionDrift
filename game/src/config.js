// Vermilion Drift — mission definitions, palette and tuning constants.
// A sunset mail run over a winding canyon river: thread the gold rings,
// drop parcels on the lit pads, mind fuel and hull, then land back home.

export const WORLD = {
  size: 12400,            // terrain spans this many metres, centred on origin
  runway: { x: 1180, z: 2350, length: 980, width: 48, height: 118, heading: 0 },
  ceiling: 2600,
};

export const PALETTE = {
  skyTop: [0.16, 0.22, 0.48],
  skyMid: [0.55, 0.36, 0.62],
  skyLow: [0.98, 0.55, 0.34],
  horizon: [1.0, 0.72, 0.46],
  sun: [1.0, 0.82, 0.52],
  fog: [0.93, 0.58, 0.42],
};

// Each sortie: rings to thread in order, parcel pads, weather and light.
// Ring positions are absolute world coordinates (x east, y up, z south).
export const MISSIONS = [
  {
    id: "canyon-post",
    name: "Sortie 1 · Canyon Post",
    brief: "Six gold rings down the river, one parcel for the ferry village, then land at Vermilion Field.",
    wind: 2.2, gust: 1.6, fuel: 100, parTime: 300,
    sunElevation: 0.32, dusk: 0.0,
    rings: [
      [760, 430, 1500], [180, 380, 820], [-420, 460, 180],
      [-760, 540, -620], [-240, 620, -1420], [520, 560, -1980],
    ],
    pads: [[-1180, -60]],
  },
  {
    id: "storm-ledger",
    name: "Sortie 2 · Storm Ledger",
    brief: "Eight rings in a rising crosswind, two parcels, thin fuel. The ledger must reach the mesa towns tonight.",
    wind: 7.5, gust: 5.5, fuel: 82, parTime: 380,
    sunElevation: 0.20, dusk: 0.45,
    rings: [
      [700, 500, 1420], [60, 360, 700], [-560, 430, -40], [-980, 640, -820],
      [-420, 780, -1560], [380, 700, -2050], [1080, 560, -1280], [1240, 470, -260],
    ],
    pads: [[-1350, -420], [1620, -1680]],
  },
  {
    id: "night-freight",
    name: "Sortie 3 · Night Freight",
    brief: "Last light, lit rings and a lit runway. Eight gates, three parcels, no second chances on fuel.",
    wind: 4.5, gust: 3.0, fuel: 74, parTime: 420,
    sunElevation: 0.07, dusk: 1.0,
    rings: [
      [720, 460, 1460], [120, 340, 760], [-480, 420, 60], [-900, 600, -760],
      [-360, 760, -1500], [420, 680, -2020], [1120, 540, -1180], [1260, 430, -120],
    ],
    pads: [[-1280, -300], [1700, -1560], [-160, 1180]],
  },
];

export const FLIGHT = {
  stallSpeed: 27,        // m/s indicated, flaps lower it
  rotateSpeed: 34,
  maxSpeed: 118,
  cruiseThrottle: 0.62,
  ringRadius: 34,
  padRadius: 85,
};
