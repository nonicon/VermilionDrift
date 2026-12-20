// Canvas HUD: compass tape, airspeed and altitude tapes with big labelled
// readouts, round steam gauges, mission card, warnings and title screens.
import { headingDegrees, clamp } from "./physics.js";

const INK = "#fff3dc", DIM = "rgba(255,243,220,0.72)", GOLD = "#ffc65c";
const TEAL = "#39d0c4", RED = "#ff6a55", PANEL = "rgba(24,16,38,0.62)";

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = "rgba(255,198,92,0.45)"; ctx.lineWidth = 1.4; ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1;
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}

function compassTape(ctx, w, headingDeg) {
  const cx = w / 2, y = 34, tapeW = Math.min(560, w * 0.52);
  panel(ctx, cx - tapeW / 2, y - 22, tapeW, 44, 12);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (headingDeg % 5)) * (tapeW / 150);
    if (x < cx - tapeW / 2 + 8 || x > cx + tapeW / 2 - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? GOLD : DIM; ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x, y + (major ? 2 : 7)); ctx.stroke();
    if (major) text(ctx, names[deg], x, y - 9, 17, deg === 0 ? GOLD : INK, "center", 800);
    else if (deg % 30 === 0) text(ctx, String(deg / 10).padStart(2, "0"), x, y - 9, 13, DIM, "center", 600);
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(cx - 8, y + 24); ctx.lineTo(cx + 8, y + 24); ctx.lineTo(cx, y + 13); ctx.closePath(); ctx.fill();
  text(ctx, `HDG ${String(Math.round(headingDeg)).padStart(3, "0")}°`, cx, y + 40, 17, GOLD, "center", 800);
}

function verticalTape(ctx, x, y, h, value, label, unit, step, format, dangerBelow = null, centerFormat = null) {
  panel(ctx, x - 46, y - h / 2, 92, h, 12);
  const pxPerUnit = h / (step * 8);
  for (let i = -4; i <= 4; i++) {
    const v = Math.round(value / step) * step + i * step;
    if (v < 0) continue;
    const yy = y - (v - value) * pxPerUnit;
    if (yy < y - h / 2 + 14 || yy > y + h / 2 - 14) continue;
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + 18, yy); ctx.lineTo(x + 34, yy); ctx.stroke();
    text(ctx, format(v), x + 12, yy, 14, DIM, "right", 600);
  }
  panel(ctx, x - 44, y - 24, 88, 48, 9);
  const danger = dangerBelow !== null && value < dangerBelow;
  text(ctx, (centerFormat || format)(Math.round(value)), x, y - 7, 25, danger ? RED : INK, "center", 850);
  text(ctx, `${label} ${unit}`, x, y + 15, 12.5, GOLD, "center", 800);
}

function gauge(ctx, x, y, r, label, frac, color, valueText) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(18,12,30,0.78)"; ctx.fill();
  ctx.strokeStyle = "rgba(255,198,92,0.65)"; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = DIM; ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 11), y + Math.sin(a) * (r - 11)); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, label, x, y + r * 0.48, 11.5, DIM, "center", 800);
  text(ctx, valueText, x, y - r * 0.44, 14, INK, "center", 800);
}

function attitudeBall(ctx, x, y, r, pitch, roll, label = true) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-roll);
  const off = clamp(pitch, -0.7, 0.7) * r * 1.15;
  ctx.fillStyle = "#3d7ea6"; ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a4a2b"; ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, off); ctx.lineTo(r * 1.6, off); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,198,92,0.65)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + 6);
  ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y); ctx.stroke();
  if (label) text(ctx, "ATTITUDE", x, y + r + 13, 11.5, DIM, "center", 800);
}

export function drawHud(ctx, w, h, s, mission, objective, opts = {}) {
  ctx.clearRect(0, 0, w, h);
  const headingDeg = headingDegrees(s.heading);
  const knots = s.speed * 1.944;
  const feet = Math.max(0, s.pos[1] * 3.281);
  if (opts.cockpit) drawCockpitFrame(ctx, w, h, s);
  compassTape(ctx, w, headingDeg);
  verticalTape(ctx, 76, h / 2, Math.min(380, h * 0.52), knots, "SPEED", "KT", 20,
    (v) => String(v), 62);
  verticalTape(ctx, w - 76, h / 2, Math.min(380, h * 0.52), feet, "ALTITUDE", "FT", 500,
    (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v), null,
    (v) => v.toLocaleString("en-US"));
  // Big plain-language strip so the three numbers read at a glance.
  if (!opts.cockpit) {
    panel(ctx, w / 2 - 252, h - 58, 504, 44, 12);
    text(ctx, `ALT ${Math.round(feet).toLocaleString("en-US")} FT`, w / 2 - 168, h - 36, 20, INK, "center", 850);
    text(ctx, `SPD ${Math.round(knots)} KT`, w / 2, h - 36, 20, INK, "center", 850);
    text(ctx, `HDG ${String(Math.round(headingDeg)).padStart(3, "0")}°`, w / 2 + 168, h - 36, 20, INK, "center", 850);
  }

  // Mission card, top left.
  panel(ctx, 18, 18, 330, 118, 14);
  text(ctx, mission.name.toUpperCase(), 36, 42, 17, GOLD, "left", 850);
  text(ctx, objective.title, 36, 70, 19, INK, "left", 800);
  text(ctx, objective.detail, 36, 97, 15, DIM, "left", 600);
  const mm = String(Math.floor(s.time / 60)).padStart(2, "0");
  const ss = String(Math.floor(s.time % 60)).padStart(2, "0");
  text(ctx, `SCORE ${s.score}   TIME ${mm}:${ss}   PARCELS ${s.parcels}`, 36, 121, 14.5, TEAL, "left", 800);

  // Gauges, bottom left; throttle and configuration, bottom right.
  // (The cockpit panel carries its own instruments instead.)
  if (!opts.cockpit) {
  const gy = h - 96;
  attitudeBall(ctx, 92, gy, 52, s.pitch, s.roll);
  gauge(ctx, 212, gy, 46, "FUEL", s.fuel / 100, s.fuel < 22 ? RED : GOLD, `${Math.round(s.fuel)}%`);
  gauge(ctx, 316, gy, 46, "HULL", s.hull / 100, s.hull < 40 ? RED : TEAL, `${Math.round(s.hull)}%`);
  panel(ctx, w - 238, h - 196, 220, 120, 14);
  text(ctx, "THROTTLE", w - 222, h - 172, 13, DIM, "left", 800);
  ctx.fillStyle = "rgba(255,243,220,0.18)";
  ctx.beginPath(); ctx.roundRect(w - 222, h - 158, 188, 16, 8); ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.roundRect(w - 222, h - 158, 188 * s.throttle, 16, 8); ctx.fill();
  text(ctx, `${Math.round(s.throttle * 100)}%`, w - 222, h - 126, 17, INK, "left", 850);
  text(ctx, `FLAPS ${s.flaps ? "DOWN" : "UP"} · GEAR ${s.gear ? "DOWN" : "UP"}`, w - 34, h - 126, 13.5,
    s.gear ? TEAL : RED, "right", 800);
  const vs = Math.round(s.verticalSpeed * 196.85);
  text(ctx, `V/S ${vs >= 0 ? "+" : ""}${vs} FT/MIN`, w - 128, h - 98, 13.5, DIM, "center", 700);
  }

  // Centre reticle and objective direction arrow.
  const cx = w / 2, cy = h / 2;
  ctx.strokeStyle = "rgba(255,243,220,0.85)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 22, cy);
  ctx.moveTo(cx + 22, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 34); ctx.lineTo(cx, cy - 22);
  ctx.stroke();
  if (objective.bearing !== null && objective.bearing !== undefined) {
    let rel = objective.bearing - headingDeg;
    rel = ((rel + 540) % 360) - 180;
    const a = (rel * Math.PI) / 180 - Math.PI / 2;
    const ax = cx + Math.cos(a) * 86, ay = cy + Math.sin(a) * 86;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(10, 10); ctx.lineTo(0, 4); ctx.lineTo(-10, 10);
    ctx.closePath(); ctx.fill(); ctx.restore();
    text(ctx, objective.distanceText || "", cx, cy + 118, 16, GOLD, "center", 850);
  }

  // Warnings and transient messages.
  const warnings = [];
  if (s.stalled) warnings.push("STALL — NOSE DOWN, ADD POWER");
  if (s.fuel < 18 && s.fuel > 0) warnings.push("LOW FUEL");
  if (s.fuel <= 0) warnings.push("ENGINE STARVED — GLIDE HOME");
  if (s.hull < 40) warnings.push("HULL CRITICAL");
  if (s.airborne && !s.gear && feet < 700) warnings.push("GEAR UP");
  warnings.forEach((msg, i) => {
    const blink = Math.floor(performance.now() / 420) % 2 === 0;
    panel(ctx, cx - 230, 108 + i * 42, 460, 36, 10);
    text(ctx, msg, cx, 126 + i * 42, 18, blink ? RED : GOLD, "center", 850);
  });
  if (s.message && performance.now() < s.messageUntil) {
    const my = opts.cockpit ? h * 0.60 : h - 150;
    panel(ctx, cx - 262, my, 524, 46, 12);
    text(ctx, s.message, cx, my + 23, 20, TEAL, "center", 850);
  }
}

// Lit instrument panel and nose framing for the cockpit camera.
export function drawCockpitFrame(ctx, w, h, s) {
  const base = h * 0.775;
  const grad = ctx.createLinearGradient(0, base, 0, h);
  grad.addColorStop(0, "#4a2c20"); grad.addColorStop(1, "#241428");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, base + 54);
  ctx.quadraticCurveTo(w / 2, base - 66, w, base + 54);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,198,92,0.8)"; ctx.lineWidth = 3; ctx.stroke();
  // Glareshield lamps.
  for (let i = 0; i < 9; i++) {
    const x = w / 2 + (i - 4) * 74;
    const y = base + 8 - Math.abs(i - 4) * -4;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? TEAL : GOLD; ctx.fill();
  }
  const knots = s.speed * 1.944, feet = Math.max(0, s.pos[1] * 3.281);
  gauge(ctx, w / 2 - 250, base + 86, 50, "AIRSPEED KT", knots / 240, GOLD, `${Math.round(knots)}`);
  attitudeBall(ctx, w / 2 - 108, base + 82, 52, s.pitch, s.roll, false);
  gauge(ctx, w / 2 + 40, base + 86, 50, "ALTITUDE FT", feet / 9000, TEAL,
    `${Math.round(feet).toLocaleString("en-US")}`);
  gauge(ctx, w / 2 + 182, base + 86, 50, "FUEL", s.fuel / 100, GOLD, `${Math.round(s.fuel)}%`);
  gauge(ctx, w / 2 + 316, base + 86, 44, "HULL", s.hull / 100, TEAL, `${Math.round(s.hull)}%`);
  text(ctx, "VERMILION DRIFT · MAIL PLANE No. 7", w / 2, base + 152, 15, GOLD, "center", 850);
  // Window pillars.
  ctx.fillStyle = "rgba(36,20,40,0.92)";
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0); ctx.lineTo(88, base + 40); ctx.lineTo(0, base + 90);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w - 30, 0); ctx.lineTo(w - 88, base + 40); ctx.lineTo(w, base + 90);
  ctx.closePath(); ctx.fill();
}

export function drawTitle(ctx, w, h, missions, selected) {
  ctx.clearRect(0, 0, w, h);
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "rgba(20,12,34,0.88)");
  grad.addColorStop(0.58, "rgba(20,12,34,0.55)");
  grad.addColorStop(1, "rgba(20,12,34,0.05)");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const x = Math.max(44, w * 0.055);
  text(ctx, "VERMILION DRIFT", x, h * 0.16, Math.min(76, w * 0.058), INK, "left", 900);
  text(ctx, "CANYON MAIL RUN", x + 4, h * 0.16 + 52, 27, GOLD, "left", 850);
  text(ctx, "Thread the gold rings, drop the parcels, land before the light goes.",
    x + 4, h * 0.16 + 92, 19, DIM, "left", 600);
  missions.forEach((m, i) => {
    const y = h * 0.40 + i * 104;
    const active = i === selected;
    panel(ctx, x, y - 42, Math.min(600, w * 0.52), 88, 16);
    if (active) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(x, y - 42, Math.min(600, w * 0.52), 88, 16); ctx.stroke();
    }
    text(ctx, `${i + 1}`, x + 34, y, 34, active ? GOLD : DIM, "center", 900);
    text(ctx, m.name, x + 72, y - 16, 22, INK, "left", 850);
    wrapText(ctx, m.brief, x + 72, y + 14, Math.min(500, w * 0.52 - 96), 16, DIM);
  });
  const cy = h * 0.40 + missions.length * 104 + 26;
  text(ctx, "Press 1–3 to choose a sortie · ENTER or click to take off", x + 4, cy, 20, TEAL, "left", 850);
  text(ctx, "W/S throttle · Arrows or A/D fly · Q/E rudder · F flaps · G gear · SPACE drop parcel",
    x + 4, cy + 34, 16.5, DIM, "left", 600);
  text(ctx, "C camera (chase / cockpit / orbit) · B brakes · P pause · R restart · M mute · Mouse drag steers",
    x + 4, cy + 60, 16.5, DIM, "left", 600);
}

function wrapText(ctx, str, x, y, maxWidth, size, color) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      text(ctx, line.trim(), x, yy, size, color, "left", 600);
      line = ""; yy += size + 5;
    }
    line += word + " ";
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color, "left", 600);
}

export function drawEndCard(ctx, w, h, title, lines, accent = GOLD) {
  ctx.fillStyle = "rgba(18,10,30,0.55)"; ctx.fillRect(0, 0, w, h);
  const bw = Math.min(680, w * 0.8), bh = 150 + lines.length * 36;
  panel(ctx, w / 2 - bw / 2, h / 2 - bh / 2, bw, bh, 20);
  text(ctx, title, w / 2, h / 2 - bh / 2 + 52, 40, accent, "center", 900);
  lines.forEach((line, i) =>
    text(ctx, line, w / 2, h / 2 - bh / 2 + 108 + i * 36, 20, i === lines.length - 1 ? TEAL : INK, "center", 700));
}
