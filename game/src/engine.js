// A small WebGL1 renderer: one lambert-plus-fog shader, vertex colours,
// merged static geometry for the world and dynamic meshes for the plane,
// rings and parcels. No library, no network, no build step.
import { PALETTE } from "./config.js";

const VERT = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNorm; varying float vDepth; varying vec3 vWorld;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vCol = aCol;
  vec4 clip = uMVP * vec4(aPos, 1.0);
  vDepth = clip.w;
  gl_Position = clip;
}`;

const FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNorm; varying float vDepth; varying vec3 vWorld;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uFogCol;
uniform vec3 uCamPos; uniform float uFogDensity; uniform float uAlpha; uniform float uEmissive;
void main() {
  vec3 n = normalize(vNorm);
  float diff = max(dot(n, uSunDir), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 lit = vCol * (uSkyCol * (0.34 + 0.38 * hemi) + uSunCol * diff * 1.05);
  lit = mix(lit, vCol * 1.12, clamp(uEmissive, 0.0, 1.0));
  float fog = 1.0 - exp(-uFogDensity * vDepth);
  vec3 col = mix(lit, uFogCol, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, uAlpha);
}`;

export class Geometry {
  constructor() { this.pos = []; this.norm = []; this.col = []; }
  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.norm.push(nx, ny, nz);
      this.col.push(color[0], color[1], color[2]);
    }
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  // Flat ground quad given NW, NE, SE, SW corners: normal faces up.
  flatQuad(a, b, c, d, color) { this.quad(a, d, c, b, color); }
  // Quad with a colour per corner (sky gradient), corners a, b, c, d.
  quadColors(a, b, c, d, ca, cb, cc, cd) {
    const tri = (p, q, r, cp, cq, cr) => {
      for (const [pt, col] of [[p, cp], [q, cq], [r, cr]]) {
        this.pos.push(pt[0], pt[1], pt[2]);
        this.norm.push(0, 1, 0);
        this.col.push(col[0], col[1], col[2]);
      }
    };
    tri(a, b, c, ca, cb, cc);
    tri(a, c, d, ca, cc, cd);
  }
  // Axis-aligned box, optionally rotated about Y, centred at (x,y,z).
  box(x, y, z, w, h, d, color, rotY = 0, rotZ = 0) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const cy = Math.cos(rotY), sy = Math.sin(rotY);
    const cz = Math.cos(rotZ), sz = Math.sin(rotZ);
    const corner = (px, py, pz) => {
      const rx = px * cz - py * sz, ry = px * sz + py * cz;
      return [x + rx * cy + pz * sy, y + ry, z - rx * sy + pz * cy];
    };
    const c = [
      corner(-hw, -hh, -hd), corner(hw, -hh, -hd), corner(hw, hh, -hd), corner(-hw, hh, -hd),
      corner(-hw, -hh, hd), corner(hw, -hh, hd), corner(hw, hh, hd), corner(-hw, hh, hd),
    ];
    const faces = [[3, 2, 1, 0], [6, 7, 4, 5], [7, 3, 0, 4], [2, 6, 5, 1], [7, 6, 2, 3], [0, 1, 5, 4]];
    for (const f of faces) this.quad(c[f[0]], c[f[1]], c[f[2]], c[f[3]], color);
  }
  cone(x, y, z, radius, height, color, sides = 7) {
    const apex = [x, y + height, z];
    for (let i = 0; i < sides; i++) {
      const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
      this.tri([x + Math.cos(a2) * radius, y, z + Math.sin(a2) * radius],
               [x + Math.cos(a1) * radius, y, z + Math.sin(a1) * radius], apex, color);
    }
  }
  // Tapered tube along +Z from z0 to z1 (fuselages, booms, pillars).
  tube(x, y, z0, z1, r0, r1, color, sides = 10, squashY = 1) {
    for (let i = 0; i < sides; i++) {
      const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
      const p = (a, r, z) => [x + Math.cos(a) * r, y + Math.sin(a) * r * squashY, z];
      this.quad(p(a1, r0, z0), p(a2, r0, z0), p(a2, r1, z1), p(a1, r1, z1), color);
    }
    const cap = (z, r, flip) => {
      for (let i = 0; i < sides; i++) {
        const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
        const p = (a) => [x + Math.cos(a) * r, y + Math.sin(a) * r * squashY, z];
        if (flip) this.tri([x, y, z], p(a2), p(a1), color);
        else this.tri([x, y, z], p(a1), p(a2), color);
      }
    };
    cap(z0, r0, true); cap(z1, r1, false);
  }
  disc(x, y, z, radius, color, sides = 24) {
    for (let i = 0; i < sides; i++) {
      const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
      this.tri([x, y, z],
        [x + Math.cos(a2) * radius, y, z + Math.sin(a2) * radius],
        [x + Math.cos(a1) * radius, y, z + Math.sin(a1) * radius], color);
    }
  }
}

export function identity() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }

export function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f;
  o[10] = (far + near) / (near - far); o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}

// View matrix from camera position and yaw/pitch/roll (radians).
export function viewMatrix(cam, yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // Yaw is a compass heading: 0 faces north (-Z), positive turns east.
  const fwd = [sy * cp, sp, -cy * cp];
  let right = [cy, 0, sy];
  let up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  const r2 = right.map((v, i) => v * cr + up[i] * sr);
  const u2 = up.map((v, i) => v * cr - right[i] * sr);
  right = r2; up = u2;
  const o = identity();
  o[0] = right[0]; o[4] = right[1]; o[8] = right[2];
  o[1] = up[0]; o[5] = up[1]; o[9] = up[2];
  o[2] = -fwd[0]; o[6] = -fwd[1]; o[10] = -fwd[2];
  o[12] = -(right[0] * cam[0] + right[1] * cam[1] + right[2] * cam[2]);
  o[13] = -(up[0] * cam[0] + up[1] * cam[1] + up[2] * cam[2]);
  o[14] = fwd[0] * cam[0] + fwd[1] * cam[1] + fwd[2] * cam[2];
  return o;
}

// Model matrix for an object at pos with heading/pitch/roll.
// Heading 0 faces north (-Z); positive pitch climbs; positive roll banks right.
export function modelMatrix(pos, heading, pitch, roll, scale = 1) {
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // Basis columns: right, up, back(+Z local points to the tail).
  const right = [ch * cr - sh * sp * sr, cp * sr, sh * cr + ch * sp * sr];
  const up = [-ch * sr - sh * sp * cr, cp * cr, -sh * sr + ch * sp * cr];
  const back = [-sh * cp, -sp, ch * cp];
  const o = identity();
  o[0] = right[0] * scale; o[1] = right[1] * scale; o[2] = right[2] * scale;
  o[4] = up[0] * scale; o[5] = up[1] * scale; o[6] = up[2] * scale;
  o[8] = back[0] * scale; o[9] = back[1] * scale; o[10] = back[2] * scale;
  o[12] = pos[0]; o[13] = pos[1]; o[14] = pos[2];
  return o;
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL unavailable");
    this.gl = gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;
    this.loc = {};
    for (const name of ["aPos", "aNorm", "aCol"]) this.loc[name] = gl.getAttribLocation(prog, name);
    for (const name of ["uMVP", "uModel", "uSunDir", "uSunCol", "uSkyCol", "uFogCol", "uCamPos", "uFogDensity", "uAlpha", "uEmissive"])
      this.loc[name] = gl.getUniformLocation(prog, name);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.sunDir = [-0.72, 0.34, -0.35];
    this.dusk = 0;
  }
  upload(geometry) {
    const gl = this.gl;
    const make = (data) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return buf;
    };
    return {
      pos: make(geometry.pos), norm: make(geometry.norm), col: make(geometry.col),
      count: geometry.pos.length / 3,
    };
  }
  begin(width, height, dusk) {
    const gl = this.gl;
    this.dusk = dusk;
    gl.viewport(0, 0, width, height);
    const fog = PALETTE.fog.map((v, i) => v * (1 - dusk * 0.55) + [0.16, 0.14, 0.30][i] * dusk * 0.55);
    this.fogCol = fog;
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const elev = 0.34 - dusk * 0.24;
    const len = Math.hypot(-0.74, elev, -0.30);
    this.sunDir = [-0.74 / len, elev / len, -0.30 / len];
  }
  draw(mesh, viewProj, model, opts = {}) {
    const gl = this.gl, loc = this.loc;
    const mvp = multiply(viewProj, model);
    gl.uniformMatrix4fv(loc.uMVP, false, mvp);
    gl.uniformMatrix4fv(loc.uModel, false, model);
    gl.uniform3fv(loc.uSunDir, this.sunDir);
    const d = this.dusk;
    gl.uniform3f(loc.uSunCol, 1.0 - d * 0.35, 0.72 - d * 0.30, 0.48 - d * 0.18);
    gl.uniform3f(loc.uSkyCol, 0.52 - d * 0.28, 0.50 - d * 0.24, 0.72 - d * 0.20);
    gl.uniform3fv(loc.uFogCol, this.fogCol);
    gl.uniform1f(loc.uFogDensity, opts.fog ?? 0.000085);
    gl.uniform1f(loc.uAlpha, opts.alpha ?? 1);
    gl.uniform1f(loc.uEmissive, opts.emissive ?? 0);
    if (opts.alpha !== undefined && opts.alpha < 1) gl.depthMask(false);
    const bind = (buf, attr) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr, 3, gl.FLOAT, false, 0, 0);
    };
    bind(mesh.pos, loc.aPos); bind(mesh.norm, loc.aNorm); bind(mesh.col, loc.aCol);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    gl.depthMask(true);
  }
}
