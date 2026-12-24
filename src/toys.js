// Prize toys, and the small workshop that makes them (fair.js builds the midway with the same tools).
// toy(id, size) sits on y = 0, faces +Z, and is safe to hold, scale or hang anywhere.
import * as THREE from 'three';
import { surface } from './materials.js';
import { rng } from './sim.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const pose = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
export { pose };

// ---------- looks: one shared material per kind of stuff ----------
const LOOKS = {
  planks: () => surface('planks'), paint: () => surface('paint', '#ffffff', { under: '#7d5c3e' }), dirt: () => surface('dirt'), straw: () => surface('straw'), metal: () => surface('metal', '#ffffff', { rough: 0.5, metal: 0.35, under: '#8a5236' }),
  iron: () => surface('iron', '#ffffff', { rough: 0.6, metal: 0.3, under: '#8a5236' }), rope: () => surface('rope'), plaster: () => surface('plaster', '#ffffff', { chips: 0 }), leather: () => surface('leather'), rock: () => surface('rock'), hide: () => surface('hide'),
  canvas: () => surface('canvas', '#ffffff', { mat: { side: THREE.DoubleSide } }), cotton: () => surface('cotton', '#ffffff', { mat: { side: THREE.DoubleSide } }), denim: () => surface('denim', '#ffffff', { mat: { side: THREE.DoubleSide } }),
  plush: () => surface('plush', '#ffffff', { flat: false, rough: 1, size: 0.21, bump: 0.75 }), yarn: () => surface('rope', '#ffffff', { size: 0.05, flat: false }), gloss: () => surface('skin', '#ffffff', { flat: false, rough: 0.24, strength: 0.4 }),
  leaf: () => surface('plush', '#ffffff', { size: 1.4, bump: 5, mat: { side: THREE.DoubleSide } }), light: () => new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true }),
};
const GLOW = { plush: 'outgoingLight+=diffuseColor.rgb*pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.4)*.34;', canvas: 'outgoingLight+=diffuseColor.rgb*vec3(.20,.14,.08);' }; // fur catches the light at the edge, thin canvas lets some through
export function bakeable(m, key) { // read colour and texture position from the vertices a Kit writes
  const was = m.onBeforeCompile; m.vertexColors = true; m.customProgramCacheKey = () => 'kit-' + key;
  m.onBeforeCompile = (s) => {
    was(s); s.vertexShader = 'attribute vec3 dp,dn;\n' + s.vertexShader.replace('vDP=position*sc+off; vDN=normal/max(sc,vec3(1e-4));', 'vDP=dp*sc; vDN=dn;');
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace('vec2 dUV=detUV()', 'diffuseColor.rgb*=vColor.rgb;\nvec2 dUV=detUV()').replace('#include <opaque_fragment>', (GLOW[key] || '') + '\n#include <opaque_fragment>');
  };
  return m;
}
const made = {};
export const look = (k) => (made[k] ||= k === 'tag' ? tagSheet().mat : k === 'light' ? LOOKS.light() : bakeable(LOOKS[k](), k));

// ---------- kit: bakes thousands of small parts into one mesh per kind of stuff ----------
export class Kit {
  constructor(seed = 1) { this.bins = new Map(); this.r = rng(seed); this.stack = [new THREE.Matrix4()]; this.tag = null; }
  at(m, f) { this.stack.push(new THREE.Matrix4().multiplyMatrices(this.stack.at(-1), m)); f(this); this.stack.pop(); return this; }
  as(tag, f) { this.tag = tag; f(this); this.tag = null; return this; } // parts that can be taken away later
  add(kind, geo, color = '#ffffff', m, { grain = 'x', vary = 0 } = {}) {
    const c = new THREE.Color(color), r = this.r; if (vary) c.multiplyScalar(1 + (r() - 0.5) * 2 * vary);
    if (!this.bins.has(kind)) this.bins.set(kind, []);
    this.bins.get(kind).push({ geo, c, grain, tag: this.tag, off: [r() * 7, r() * 7, r() * 7], M: m ? new THREE.Matrix4().multiplyMatrices(this.stack.at(-1), m) : this.stack.at(-1).clone() }); return this;
  }
  // a board: chamfered, grain along its longest side
  box(kind, color, w, h, d, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, b = Math.min(w, h, d) * 0.14, vary = 0.09, grain } = {}) {
    return this.add(kind, b ? slab(w, h, d, b) : new THREE.BoxGeometry(w, h, d), color, pose(x, y, z, rx, ry, rz), { vary, grain: grain || (h >= w && h >= d ? 'y' : d >= w ? 'z' : 'x') });
  }
  rod(kind, color, a, b, r0, r1 = r0, n = 8, o = {}) { // round bar between two points
    const d = V().subVectors(b, a), L = d.length(); return this.add(kind, new THREE.CylinderGeometry(r1, r0, L, n), color, new THREE.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), { grain: 'y', ...o });
  }
  ball(kind, color, x, y, z, a, b = a, c = a, n = 8, o = {}) { return this.add(kind, new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.7))), color, pose(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, a, b, c), o); }
  get tris() { let n = 0; for (const p of this.bins.values()) for (const { geo } of p) n += (geo.index || geo.attributes.position).count / 3; return n; }
  build(parent, { cast = true, receive = true, mats = {} } = {}) {
    const meshes = [], spans = {};
    for (const [kind, parts] of this.bins) {
      let n = 0; for (const p of parts) n += (p.geo.index || p.geo.attributes.position).count;
      const mat = mats[kind] || look(kind), P = new Float32Array(n * 3), D = new Float32Array(n * 3), N = new Int8Array(n * 4), F = new Int8Array(n * 4), C = new Float32Array(n * 3), U = mat.map ? new Float32Array(n * 2) : null;
      const g = new THREE.BufferGeometry(), p = V(), q = V(), nm = new THREE.Matrix3(), sc = V(); let o = 0;
      const mesh = new THREE.Mesh(g, mat);
      for (const { geo, c, M, grain, off, tag } of parts) {
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const A = geo.attributes, ix = geo.index?.array, cnt = ix ? ix.length : A.position.count, flip = M.determinant() < 0, gx = grain === 'x' ? 0 : grain === 'y' ? 1 : 2;
        nm.getNormalMatrix(M); sc.setFromMatrixScale(M); if (tag) (spans[tag] ||= []).push([mesh, o, cnt]);
        for (let i = 0; i < cnt; i++, o++) {
          const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i, v = ix ? ix[j] : j;
          p.fromBufferAttribute(A.position, v); q.fromBufferAttribute(A.normal, v);
          const d = [p.x * sc.x, p.y * sc.y, p.z * sc.z], e = [q.x / sc.x, q.y / sc.y, q.z / sc.z], L = Math.hypot(...e) || 1;
          if (gx) { [d[0], d[gx]] = [d[gx], d[0]]; [e[0], e[gx]] = [e[gx], e[0]]; }
          for (let k = 0; k < 3; k++) { D[o * 3 + k] = d[k] + off[k]; F[o * 4 + k] = (e[k] / L) * 127; }
          p.applyMatrix4(M).toArray(P, o * 3); q.applyMatrix3(nm).normalize(); N[o * 4] = q.x * 127; N[o * 4 + 1] = q.y * 127; N[o * 4 + 2] = q.z * 127;
          const w = A.color; C[o * 3] = c.r * (w ? w.getX(v) : 1); C[o * 3 + 1] = c.g * (w ? w.getY(v) : 1); C[o * 3 + 2] = c.b * (w ? w.getZ(v) : 1);
          if (U && A.uv) { U[o * 2] = A.uv.getX(v); U[o * 2 + 1] = A.uv.getY(v); }
        }
      }
      const B = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z)); B('position', P, 3); B('normal', N, 4, true); B('color', C, 3); B('dp', D, 3); B('dn', F, 4, true); if (U) B('uv', U, 2);
      mesh.name = kind; mesh.castShadow = typeof cast === 'function' ? cast(kind) : cast; mesh.receiveShadow = receive && kind !== 'light'; parent.add(mesh); meshes.push(mesh);
    }
    // take(tag): fold a tagged part away. Returns false when it is already gone.
    return { meshes, take(tag) { if (!spans[tag]) return false; for (const [m, o, n] of spans[tag]) { const a = m.geometry.attributes.position; a.array.fill(-50, o * 3, (o + n) * 3); a.needsUpdate = true; } delete spans[tag]; return true; } };
  }
}

// ---------- shapes ----------
const slabs = new Map();
export function slab(w, h, d, b) { // box with chamfered edges, 44 triangles
  const key = [w, h, d, b].map((x) => x.toFixed(4)).join(); if (slabs.has(key)) return slabs.get(key);
  const p = [], X = w / 2, Y = h / 2, Z = d / 2, x = X - b, y = Y - b, z = Z - b, tri = (...v) => { const [a, c, e] = v, n = V(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(V(e[0] - a[0], e[1] - a[1], e[2] - a[2])); (n.dot(V(a[0] + c[0] + e[0], a[1] + c[1] + e[1], a[2] + c[2] + e[2])) < 0 ? [a, e, c] : v).forEach((q) => p.push(...q)); }, quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (const s of [-1, 1]) { quad([s * X, -y, -z], [s * X, y, -z], [s * X, y, z], [s * X, -y, z]); quad([-x, s * Y, -z], [x, s * Y, -z], [x, s * Y, z], [-x, s * Y, z]); quad([-x, -y, s * Z], [x, -y, s * Z], [x, y, s * Z], [-x, y, s * Z]);
    for (const t of [-1, 1]) { quad([-x, s * Y, t * z], [x, s * Y, t * z], [x, s * y, t * Z], [-x, s * y, t * Z]); quad([s * X, -y, t * z], [s * X, y, t * z], [s * x, y, t * Z], [s * x, -y, t * Z]); quad([s * X, t * y, -z], [s * X, t * y, z], [s * x, t * Y, z], [s * x, t * Y, -z]); for (const u of [-1, 1]) tri([s * X, t * y, u * z], [s * x, t * Y, u * z], [s * x, t * y, u * Z]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); slabs.set(key, g); return g;
}
// a grid bent by f(u, v) -> [x, y, z]; paint(u, v) -> colour per tile
export function sheet(nu, nv, f, paint, round = false) {
  const p = [], c = [], n = [], P = [], K = new THREE.Color(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  const at = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + (round ? (i + nu) % nu : clamp(i, 0, nu))], N = (i, j) => { const a = at(i + 1, j), b = at(i - 1, j), d = at(i, j + 1), e = at(i, j - 1); return V(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(V(d[0] - e[0], d[1] - e[1], d[2] - e[2])).normalize().toArray(); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { p.push(...at(i + a, j + b)); n.push(...N(i + a, j + b)); if (paint) { K.set(paint((i + 0.5) / nu, (j + 0.5) / nv)); c.push(K.r, K.g, K.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); if (paint) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
// a soft tapering lock of wool or a rope through points; r(t) is its thickness
export function strand(points, r, { n = 8, k = 6, flat = 1 } = {}) {
  const c = new THREE.CatmullRomCurve3(points), fr = c.computeFrenetFrames(n), P = Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n));
  return sheet(k, n, (u, v) => { const i = Math.round(v * n), a = u * TAU, R = Math.max(1e-4, typeof r === 'function' ? r(v) : r), N = fr.normals[i], B = fr.binormals[i], x = Math.cos(a) * R, y = Math.sin(a) * R * flat; return [P[i].x + N.x * x + B.x * y, P[i].y + N.y * x + B.y * y, P[i].z + N.z * x + B.z * y]; }, null, true);
}
export const lathe = (pts, n = 12) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

// ---------- stuffed shapes: soft lumps that melt into each other, skinned with an even net ----------
export const E = (x, y, z, a, b = a, c = a, o = {}) => ({ e: 1, p: [x, y, z], r: [a, b, c], ...o }); // egg. o: rot [x,y,z], k blend, cut, col
export const L = (a, b, ra, rb = ra, o = {}) => ({ a, b, ra, rb, ...o }); // limb between two points
// paint(x, y, z, nearest) -> colour per tile (soft: blended). bands(x, y, z) -> number: tiles are cut where it crosses a whole number, so stripes stay crisp.
export function blob(prims, { h = 0.02, k = 0.03, lump = 0, freq = 30, paint, soft = false, bands } = {}) {
  for (const q of prims) if (q.rot) q.R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...q.rot)).transpose().elements;
  const one = (q, x, y, z) => {
    if (q.e) { let a = x - q.p[0], b = y - q.p[1], c = z - q.p[2]; if (q.R) { const R = q.R; [a, b, c] = [R[0] * a + R[4] * b + R[8] * c, R[1] * a + R[5] * b + R[9] * c, R[2] * a + R[6] * b + R[10] * c]; } const [i, j, l] = q.r, s = Math.hypot(a / i, b / j, c / l), t = Math.hypot(a / (i * i), b / (j * j), c / (l * l)); return t < 1e-9 ? -Math.min(i, j, l) : (s * (s - 1)) / t; }
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], dz = q.b[2] - q.a[2], a = x - q.a[0], b = y - q.a[1], c = z - q.a[2], t = clamp((a * dx + b * dy + c * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(a - dx * t, b - dy * t, c - dz * t) - lerp(q.ra, q.rb, t);
  };
  const f = (x, y, z) => { let d = 9; for (const q of prims) { const e = one(q, x, y, z), K = q.k ?? k; if (q.cut) { const m = Math.max(K - Math.abs(d + e), 0) / K; d = Math.max(d, -e) + (m * m * K) / 4; } else { const m = Math.max(K - Math.abs(d - e), 0) / K; d = Math.min(d, e) - (m * m * K) / 4; } } return lump ? d + lump * (Math.sin(x * freq + 1.3) * Math.sin(y * freq * 0.9 + 0.4) * Math.sin(z * freq * 1.1 + 2)) : d; };
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const q of prims) if (!q.cut) for (let i = 0; i < 3; i++) { const m = q.e ? Math.max(...q.r) : 0; lo[i] = Math.min(lo[i], q.e ? q.p[i] - (q.R ? m : q.r[i]) : Math.min(q.a[i] - q.ra, q.b[i] - q.rb)); hi[i] = Math.max(hi[i], q.e ? q.p[i] + (q.R ? m : q.r[i]) : Math.max(q.a[i] + q.ra, q.b[i] + q.rb)); }
  const S = lo.map((a, i) => Math.ceil((hi[i] - a + 2 * k) / h) + 3), O = lo.map((a) => a - k - h * 1.37), [nx, ny, nz] = S, G = new Float32Array(nx * ny * nz), id = (i, j, l) => (l * ny + j) * nx + i;
  for (let l = 0; l < nz; l += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) { // skip blocks of the grid that are nowhere near the skin
    const c = f(O[0] + (i + 1.5) * h, O[1] + (j + 1.5) * h, O[2] + (l + 1.5) * h), far = Math.abs(c) > h * 5 + k; for (let n = l; n < Math.min(nz, l + 4); n++) for (let m = j; m < Math.min(ny, j + 4); m++) for (let q = i; q < Math.min(nx, i + 4); q++) G[id(q, m, n)] = far ? c : f(O[0] + q * h, O[1] + m * h, O[2] + n * h); }
  const norm = (x, y, z, e = h * 0.15) => { const p = f(x + e, y - e, z - e), q = f(x - e, y - e, z + e), r = f(x - e, y + e, z - e), s = f(x + e, y + e, z + e), a = p - q - r + s, b = r + s - p - q, c = q + s - p - r, L = Math.hypot(a, b, c) || 1; return [a / L, b / L, c / L]; };
  const near = (p, n = 6) => { const q = [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]]; let m; for (let i = 0; i < n; i++) { const d = f(...q); m = norm(...q); for (let a = 0; a < 3; a++) q[a] -= m[a] * d * 0.95; } return { p: V(...q), n: V(...m) }; }; // closest point on the skin
  const at = new Int32Array(G.length).fill(-1), P = [], N = [];
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, x = 0, y = 0, z = 0; const g = []; for (let c = 0; c < 8; c++) g.push(G[id(i + (c & 1), j + ((c >> 1) & 1), l + (c >> 2))]);
    if (g.every((v) => v > 0) || g.every((v) => v <= 0)) continue;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const u = g[a], v = g[a | b]; if (u > 0 === v > 0) continue; const t = u / (u - v); x += (a & 1) + (b === 1 ? t : 0); y += ((a >> 1) & 1) + (b === 2 ? t : 0); z += (a >> 2) + (b === 4 ? t : 0); m++; }
    const q = near([O[0] + (i + x / m) * h, O[1] + (j + y / m) * h, O[2] + (l + z / m) * h], 2); at[id(i, j, l)] = P.length; P.push(q.p); N.push(q.n);
  }
  const p = [], n = [], c = [], K = new THREE.Color(), hue = (x, y, z) => { let w = 0, e = 9; prims.forEach((q, i) => { const v = q.cut && !q.col ? 9 : Math.abs(one(q, x, y, z)); if (v < e) { e = v; w = i; } }); return K.set(paint ? paint(x, y, z, w) : prims[w].col || '#ffffff'); }, dyed = paint || prims.some((q) => q.col);
  const face = (v) => { if (dyed && !soft) { let x = 0, y = 0, z = 0; for (const [q] of v) { x += q.x / 3; y += q.y / 3; z += q.z / 3; } hue(x, y, z); } for (const [q, m] of v) { if (dyed && soft) hue(q.x, q.y, q.z); p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); c.push(K.r, K.g, K.b); } };
  const cut = (v) => { // split a triangle where the bands change; each corner carries its band number
    const lo = Math.floor(Math.min(...v.map((q) => q[2])) + 1e-4) + 1; if (Math.max(...v.map((q) => q[2])) <= lo + 1e-4) return face(v);
    const A = [], B = []; v.forEach((a, i) => { const b = v[(i + 1) % 3], x = a[2], y = b[2]; (x < lo ? A : B).push(a); if (x < lo !== y < lo) { const t = (lo - x) / (y - x), m = [a[0].clone().lerp(b[0], t), a[1].clone().lerp(b[1], t), lo]; A.push(m); B.push(m); } });
    for (let i = 1; i < A.length - 1; i++) face([A[0], A[i], A[i + 1]]); for (let i = 1; i < B.length - 1; i++) cut([B[0], B[i], B[i + 1]]); };
  const tri = (...v) => (bands ? cut : face)(v.map((i) => [P[i], N[i], bands ? bands(...P[i]) : 0]));
  const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) [b, e] = [e, b]; if (P[a].distanceToSquared(P[d]) < P[b].distanceToSquared(P[e])) { tri(a, b, d); tri(a, d, e); } else { tri(b, d, e); tri(b, e, a); } };
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v = G[id(i, j, l)] > 0;
    if (v !== G[id(i + 1, j, l)] > 0) quad(at[id(i, j - 1, l - 1)], at[id(i, j, l - 1)], at[id(i, j, l)], at[id(i, j - 1, l)], v);
    if (v !== G[id(i, j + 1, l)] > 0) quad(at[id(i - 1, j, l - 1)], at[id(i - 1, j, l)], at[id(i, j, l)], at[id(i, j, l - 1)], v);
    if (v !== G[id(i, j, l + 1)] > 0) quad(at[id(i - 1, j - 1, l)], at[id(i, j - 1, l)], at[id(i, j, l)], at[id(i - 1, j, l)], v); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return { geo, f, near };
}

// ---------- sewing ----------
const threads = {}; const thread = (l, w) => (threads[[l.toFixed(4), w.toFixed(4)]] ||= new THREE.CylinderGeometry(w * 0.62, w * 0.62, l, 4, 1, true).rotateZ(Math.PI / 2));
const onto = (p, n, t) => { const y = n.clone().normalize(), x = t.clone().addScaledVector(y, -t.dot(y)).normalize(), z = V().crossVectors(x, y); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p); }; // x along the thread, y out of the cloth
// a row of stitches over a stuffed shape. cross: 1 = little bars across the line, 2 = both
export function sew(kit, b, pts, { col = '#3a2a20', w = 0.003, len = 0.014, gap = 0.008, cross = 0, kind = 'cotton' } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n = Math.max(1, Math.round(c.getLength() / (len + gap)));
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, s = b.near(c.getPoint(t)), d = c.getTangent(t); if (cross) kit.add(kind, thread(len, w), col, onto(s.p, s.n, V().crossVectors(d, s.n))); if (cross !== 1) kit.add(kind, thread(cross ? len + gap : len, w), col, onto(s.p, s.n, d)); }
}
export const line = (kit, b, pts, col, r = 0.002, kind = 'cotton', n = 10) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))); kit.add(kind, strand(Array.from({ length: n + 1 }, (_, i) => b.near(c.getPoint(i / n)).p), (t) => r * (0.55 + 0.45 * Math.sin(Math.PI * clamp(t, 0.12, 0.88))), { n, k: 5 }), col); };
// a piece of felt laid on the shape. edge(angle) -> radius
export function felt(kit, b, c, edge, col, { up = V(0, 1, 0), n = 16, lift = 0.002, stitch, kind = 'cotton' } = {}) {
  const s = b.near(c), y = s.n, x = V().crossVectors(up, y).normalize(), u = V().crossVectors(y, x), pt = (a, k) => { const r = (typeof edge === 'function' ? edge(a) : edge) * k, q = b.near(V().copy(s.p).addScaledVector(x, Math.cos(a) * r).addScaledVector(u, Math.sin(a) * r), 4); return q.p.addScaledVector(q.n, lift * (k > 0.95 ? 0.2 : 1)); };
  kit.add(kind, sheet(n, 3, (a, k) => pt(-a * TAU, [0.001, 0.55, 0.9, 1][Math.round(k * 3)]).toArray()), col);
  if (stitch) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU, p = pt(a, 1.0), q = pt(a, 0.8); kit.add('cotton', thread(p.distanceTo(q) * 1.3, lift * 1.2), stitch, onto(p.lerp(q, 0.4), b.near(p, 2).n, V().subVectors(q, p))); }
}
const button = (kit, p, n, r, col, { thread = '#efe3c8', tilt = 0 } = {}) => kit.at(onto(p, n, V(Math.cos(tilt), Math.sin(tilt), 0.01)), (k) => { k.add('gloss', lathe([[0, 0.16], [0.62, 0.16], [0.72, 0.3], [0.9, 0.32], [1, 0.18], [1, 0]].map(([a, b]) => [a * r, b * r]), 12), col); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('gloss', new THREE.CircleGeometry(r * 0.13, 6).rotateX(-Math.PI / 2), '#1a100c', pose(x * r * 0.25, r * 0.17, z * r * 0.25)); for (const a of [Math.PI / 4, -Math.PI / 4]) k.box('cotton', thread, r * 0.8, r * 0.09, r * 0.12, 0, r * 0.2, 0, { ry: a, vary: 0 }); });
const puff = (kit, x, y, z, r, n = 5) => { for (let i = 0; i < n; i++) kit.ball('plush', '#fffaf0', x + (kit.r() - 0.5) * r * 1.6, y + (kit.r() - 0.4) * r * 1.6, z + (kit.r() - 0.5) * r * 1.4, r * (0.5 + kit.r() * 0.4), undefined, undefined, 7); }; // stuffing on its way out
const glint = (kit, p, r) => kit.add('light', new THREE.IcosahedronGeometry(r, r > 0.004 ? 1 : 0), '#ffffff', pose(...p));
// half a ball lying on the skin, for beads, whites and lids. cover < 1 keeps only a cap of it
const dome = (kit, p, n, t, a, b, c, col, { kind = 'gloss', cover = 0.5, seg = 12, turn = 0 } = {}) => kit.add(kind, new THREE.SphereGeometry(1, seg, 5, 0, TAU, 0, Math.PI * cover).applyMatrix4(new THREE.Matrix4().makeRotationX(turn)), col, onto(p, n, t).multiply(pose(0, 0, 0, 0, 0, 0, a, b, c)));

// ---------- printed cards ----------
export class Print { // one canvas full of cards, so any number of signs is one draw call
  constructor(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; this.g = c.getContext('2d'); this.w = w; this.h = h; this.x = this.y = this.row = 0; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; }
  card(w, h, draw) { // pixels; returns the spot as [u0, v0, u1, v1]
    if (this.x + w > this.w) { this.x = 0; this.y += this.row + 4; this.row = 0; } if (this.y + h > this.h) console.warn('print sheet full', this.y + h, this.h); const { g, x, y } = this;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); this.x += w + 4; this.row = Math.max(this.row, h); this.tex.needsUpdate = true; return [(x + 1) / this.w, 1 - (y + h - 1) / this.h, (x + w - 1) / this.w, 1 - (y + 1) / this.h, x, y, w, h];
  }
}
export function quad(w, h, [a, b, c, d]) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, lerp(a, c, u.getX(i)), lerp(b, d, u.getY(i))); return g; }
export const FONT = 'Rockwell, "Roboto Slab", "Rokkitt", Georgia, serif';
// lines of brush lettering: [text, size, colour?]. Every letter sits a little off the line, like a person painted it.
export function letters(g, w, h, lines, { fg = '#2b1d16', pad = 0.06, seed = 3, wob = 0.012, font = FONT, weight = 900, align = 'center' } = {}) {
  const r = rng(seed), tot = lines.reduce((a, l) => a + l[1] * 1.12, 0); let y = (h - tot) / 2; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  for (const [text, size, col] of lines) { let f = size; g.font = `${weight} ${f}px ${font}`; const W = g.measureText(text).width, max = w * (1 - 2 * pad); if (W > max) { f *= max / W; g.font = `${weight} ${f}px ${font}`; } y += size * 1.12; let x = align === 'left' ? w * pad : (w - g.measureText(text).width) / 2; const by = y - size * 0.3 + (f - size) * 0.35;
    for (const ch of text) { g.save(); g.translate(x, by + (r() - 0.5) * f * wob * 3); g.rotate((r() - 0.5) * wob * 3); g.fillStyle = col || fg; g.globalAlpha = 0.9 + r() * 0.1; g.fillText(ch, 0, 0); g.restore(); x += g.measureText(ch).width; } }
}
let tags; const TAG = { // what the little cards say
  button: null, sock: ['ONE SOCK', 'other one lost'], potato: ['POTATO', 'do not wash'], duck: ['DUCK', 'neck not included'], frog: ['FROG', 'sees most things'], bear: ['BEAR', 'has seen things'], pony: ['KEITH', 'a horse'], goose: ['GOOSE', 'do not pet'], llama: ['LLAMA', '90% neck'], gerald: ['GERALD', 'not for sale'],
};
function tagSheet() {
  if (tags) return tags; const p = new Print(1024, 1024); tags = { spot: {} };
  for (const id in TAG) if (TAG[id]) tags.spot[id] = p.card(240, 130, (g, w, h) => { g.fillStyle = '#eadbb6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a63d2f'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#6b4a32'; g.beginPath(); g.arc(25, h / 2, 7, 0, 7); g.fill(); g.translate(18, 0); letters(g, w - 18, h, [[TAG[id][0], 56, '#a63d2f'], [TAG[id][1], 30]], { seed: id.length }); });
  tags.spot.button = p.card(300, 380, (g, w, h) => { g.fillStyle = '#efe0bb'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a63d2f'; g.lineWidth = 7; g.strokeRect(12, 12, w - 24, h - 24); g.save(); letters(g, w, 118, [['PRIZE!', 86, '#a63d2f']]); g.restore(); g.translate(0, h - 82); letters(g, w, 66, [['1 (one) button', 34], ['not a toy', 24, '#6b4a32']]); });
  tags.mat = bakeable(surface('plaster', '#ffffff', { size: 0.4, bump: 0.1, strength: 0.45, chips: 0, mat: { map: p.tex, side: THREE.DoubleSide } }), 'cotton'); return tags;
}
// card on a bit of string: p is where the string is tied, end is the middle of the card
const label = (kit, id, p, end, size = 0.05, { ry = 0, rz = 0.1 } = {}) => { const w = size * 1.85; kit.add('tag', quad(w, size, tagSheet().spot[id]), '#ffffff', pose(...end, -0.12, ry, rz)); const hole = V(-w * 0.4, 0, 0.001).applyMatrix4(pose(...end, -0.12, ry, rz)), a = V(...p); kit.add('cotton', strand([a, a.clone().lerp(hole, 0.5).add(V(0, -size * 0.12, size * 0.15)), hole], size * 0.022, { n: 5, k: 4 }), '#e9dcc0'); };

// ---------- the prizes ----------
const INK = '#1a120e', arc = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const BUILD = {
  // Technically a prize.
  button(t) {
    const w = 0.056, h = 0.071; t.at(pose(0, h / 2 - 0.001, 0, -0.16), () => {
      t.add('tag', quad(w, h, tagSheet().spot.button)); t.box('plaster', '#cdb98d', w, h, 0.0012, 0, 0, -0.0009, { b: 0, vary: 0 });
      t.at(pose(0, 0.003, 0.0006, Math.PI / 2), () => t.add('gloss', lathe([[0, 0.0022], [0.0125, 0.0022], [0.0138, 0.004], [0.0158, 0.0043], [0.0172, 0.003], [0.0174, 0]].reverse(), 22), '#c9402f'));
      for (const k of [-1, 1]) { t.add('light', new THREE.CircleGeometry(0.0033, 14), INK, pose(k * 0.0052, 0.0072, 0.0032)); t.add('light', new THREE.CircleGeometry(0.0009, 8), '#fff6e0', pose(k * 0.0052 + 0.001, 0.0084, 0.0034)); t.add('light', new THREE.CircleGeometry(0.0021, 10), INK, pose(k * 0.0052, -0.0022, 0.0032)); }
      t.add('cotton', strand([V(-0.0052, -0.0022, 0.003), V(-0.0033, -0.0043, 0.0042), V(0, -0.0052, 0.0044), V(0.0033, -0.0043, 0.0042), V(0.0052, -0.0022, 0.003)], 0.0008, { n: 10, k: 5 }), '#f6ead0');
    });
    t.box('plaster', '#cdb98d', 0.03, 0.06, 0.001, 0, 0.029, -0.02, { rx: 0.32, b: 0, vary: 0 });
  },
  // A sock with opinions.
  sock(t) {
    const cols = ['#e8dcc2', '#b8483a', '#e8dcc2', '#3e5c76'], bands = (x, y, z) => (y * 1.05 + Math.max(0, z) * 0.9) / 0.0235;
    const b = blob([L([0, 0.042, -0.014], [0, 0.1, -0.024], 0.043, 0.04), L([0, 0.1, -0.024], [0, 0.185, -0.018], 0.04, 0.043), E(0, 0.215, -0.015, 0.05, 0.048, 0.05), L([0, 0.232, 0.02], [0, 0.243, 0.088], 0.046, 0.036), L([0, 0.2, 0.02], [0, 0.183, 0.07], 0.036, 0.026), E(0, 0.207, 0.108, 0.05, 0.0085, 0.052, { cut: 1, k: 0.006, col: '#7d2c22' })], { h: 0.0112, k: 0.028, lump: 0.0016, freq: 70, bands, paint: (x, y, z, i) => { const v = Math.floor(bands(x, y, z)); return i === 5 && z > 0.035 ? '#7d2c22' : v > 12 ? '#3e5c76' : cols[v % 4]; } });
    t.add('plush', b.geo); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; t.box('cotton', '#b8483a', 0.0165, 0.034, 0.009, Math.sin(a) * 0.043, 0.017, Math.cos(a) * 0.043 - 0.013, { ry: a, vary: 0.05 }); } // ribbed cuff
    t.add('cotton', sheet(4, 7, (u, v) => { const x = (u - 0.5) * 0.034 * (1 - 6 * 0.75 * Math.max(0, v - 0.6) ** 2), s = v * 0.085; return [x + 0.006 * v, 0.2 - Math.max(0, v - 0.42) ** 1.5 * 0.13 + Math.abs(u - 0.5) * 0.006, 0.057 + s * (1 - 0.35 * v)]; }), '#e2707a');
    for (const [k, r, dx, dy] of [[-1, 0.0195, 0.005, -0.004], [1, 0.0255, -0.006, 0.008]]) { const s = b.near([k * 0.026, 0.275, 0.1]), f = V(k * 0.14, 0.3, 1).normalize(); dome(t, s.p, f, V(1, 0, 0), r, r * 0.62, r, '#fdf8ea'); const c = s.p.clone().addScaledVector(f, r * 0.5).add(V(dx, dy, 0)); dome(t, c, f, V(1, 0, 0), r * 0.52, r * 0.2, r * 0.52, INK); glint(t, c.clone().addScaledVector(f, r * 0.19).add(V(-r * 0.2, r * 0.18, 0)), r * 0.1); }
    felt(t, b, [0.05, 0.115, 0.012], (a) => 0.017 * (0.9 + 0.12 * Math.sin(a * 4 + 0.6)), '#7c8b5a', { stitch: '#efe3c8', n: 10 }); // darned
    for (const [k, y] of [[-1, 0.291], [1, 0.3]]) t.add('yarn', strand([V(k * 0.044, y - 0.007, 0.082), V(k * 0.028, y + 0.003, 0.09), V(k * 0.011, y - 0.003 * k, 0.088)], 0.0036, { n: 4, k: 5 }), '#1f1813');
    label(t, 'sock', [-0.036, 0.03, 0.02], [-0.045, 0.045, 0.062], 0.034, { rz: -0.12, ry: -0.25 });
  },
  // It is a potato.
  potato(t) {
    const b = blob([E(0, 0.066, 0, 0.056, 0.066, 0.046), E(0.016, 0.1, 0.004, 0.044, 0.036, 0.04), E(-0.022, 0.04, 0.004, 0.042, 0.036, 0.04), ...[[0.05, 0.05, 0.02], [-0.052, 0.082, 0.014], [0.03, 0.024, 0.036], [-0.034, 0.02, 0.03], [-0.03, 0.09, -0.036], [0.04, 0.09, -0.03]].map(([x, y, z]) => E(x, y, z, 0.007, 0.004, 0.007, { cut: 1, k: 0.007, col: '#7a5230' }))], { h: 0.0084, k: 0.03, lump: 0.0022, freq: 62, paint: (x, y, z, i) => (i > 2 ? '#7d5733' : ['#b98a54', '#bf9058', '#b3844e', '#a97a45'][Math.floor((Math.sin(x * 90 + y * 41) + Math.sin(y * 73 - z * 60) + 2) * 0.99) % 4]), soft: true });
    t.add('hide', b.geo); for (const [x, y, z, a] of [[0.05, 0.051, 0.021, 1], [-0.051, 0.083, 0.015, -1]]) t.add('gloss', strand([V(x, y, z), V(x + a * 0.007, y + 0.003, z + 0.002), V(x + a * 0.01, y + 0.012, z + 0.003)], (v) => 0.0028 * (1 - v * 0.6), { n: 4, k: 5 }), '#e3dba6'); // sprouting
    for (const k of [-1, 1]) { const s = b.near([k * 0.019, 0.083, 0.06]), n = V(k * 0.1, 0.02, 1); dome(t, s.p, n, V(1, 0, 0), 0.0112, 0.0055, 0.0112, '#f7f0dd'); dome(t, s.p.clone().add(V(0, -0.0022, 0.0042)), n, V(1, 0, 0), 0.0046, 0.0022, 0.0046, INK); dome(t, s.p, n, V(1, 0, 0), 0.0124, 0.0074, 0.0124, '#a4743f', { kind: 'hide', turn: -1.42 }); }
    line(t, b, [[-0.017, 0.052, 0.06], [0, 0.0515, 0.06], [0.017, 0.053, 0.06]], '#3d2413', 0.0023, 'cotton', 8);
    t.at(pose(0.012, 0.127, 0, -0.08, 0, -0.16), () => cowboy(t, 0.047, '#7a4a2a', '#a63d2f')); label(t, 'potato', [-0.045, 0.03, 0.02], [-0.05, 0.016, 0.052], 0.028, { ry: -0.3 });
  },
  // The head went in and never came out.
  duck(t) {
    const Yd = '#f0b92e', b = blob([E(0, 0.056, -0.008, 0.073, 0.056, 0.088), L([0, 0.075, -0.07], [0, 0.123, -0.112], 0.034, 0.011), E(0, 0.088, 0.028, 0.063, 0.028, 0.055), ...[-1, 1].map((k) => E(k * 0.068, 0.068, -0.018, 0.015, 0.027, 0.046, { rot: [0.35, k * 0.12, 0], k: 0.01 }))], { h: 0.0125, k: 0.03 });
    t.add('gloss', b.geo, Yd); const hd = blob([E(0, 0.106, 0.034, 0.053, 0.046, 0.05), E(0, 0.151, 0.02, 0.01, 0.012, 0.018, { rot: [-0.7, 0, 0], k: 0.02 })], { h: 0.0105 }); t.add('gloss', hd.geo, '#f6c23a');
    t.add('gloss', new THREE.TorusGeometry(0.0565, 0.011, 7, 18).rotateX(Math.PI / 2), Yd, pose(0, 0.099, 0.03, 0.12, 0, 0, 1, 1, 0.98)); // the neck, all of it
    const bill = blob([E(0, 0.102, 0.092, 0.027, 0.0085, 0.028, { rot: [0.16, 0, 0] }), E(0, 0.091, 0.086, 0.021, 0.006, 0.021, { rot: [0.3, 0, 0], k: 0.004 }), E(0, 0.107, 0.078, 0.015, 0.012, 0.014)], { h: 0.0075, k: 0.01 }); t.add('gloss', bill.geo, '#d9651f'); line(t, bill, [[-0.026, 0.096, 0.094], [0, 0.094, 0.122], [0.026, 0.096, 0.094]], '#8a3a12', 0.0011, 'gloss');
    for (const [k, px, py] of [[-1, 0, -0.0042], [1, -0.0065, -0.0032]]) { const s = hd.near([k * 0.026, 0.127, 0.08]); dome(t, s.p, s.n, V(1, 0, 0), 0.0145, 0.0036, 0.0165, '#fffaf0'); let c = hd.near([k * 0.026 + px * -k * 0.6, 0.127 + py, 0.09]); c = c.p.addScaledVector(c.n, 0.0036); dome(t, c, s.n, V(1, 0, 0), 0.0066, 0.0022, 0.0078, INK); glint(t, c.clone().add(V(-0.0018, 0.003, 0.0018)), 0.0013); dome(t, s.p, s.n, V(1, 0, 0), 0.0162, 0.0058, 0.0178, '#e3a826', { turn: -1.88 }); }
    label(t, 'duck', [0.055, 0.07, 0.05], [0.058, 0.04, 0.082], 0.033, { ry: 0.35, rz: -0.1 });
  },
  // One eye open, one eye crossed out.
  frog(t) {
    const G = '#7f9a4c', D = '#5f7a38', b = blob([E(0, 0.1, -0.01, 0.068, 0.092, 0.058), E(0, 0.205, 0.006, 0.098, 0.058, 0.072), E(-0.052, 0.262, 0.008, 0.034, 0.036, 0.032), E(0.052, 0.262, 0.008, 0.034, 0.036, 0.032), ...[-1, 1].flatMap((k) => [L([k * 0.06, 0.148, 0.01], [k * 0.105, 0.09, 0.03], 0.018, 0.0145), L([k * 0.105, 0.09, 0.03], [k * 0.1, 0.022, 0.066], 0.0145, 0.0135), L([k * 0.045, 0.034, 0.01], [k * 0.115, 0.05, 0.075], 0.027, 0.019), L([k * 0.115, 0.05, 0.075], [k * 0.072, 0.018, 0.172], 0.018, 0.0145), L([k * 0.072, 0.018, 0.172], [k * 0.088, 0.02, 0.232], 0.0145, 0.016)])], { h: 0.0128, k: 0.022, lump: 0.0016, freq: 44, paint: (x, y, z) => (y > 0.1 && z < -0.02 && Math.sin(x * 80) + Math.sin(y * 70) > 0.9 ? D : G), soft: true });
    t.add('plush', b.geo); felt(t, b, [0, 0.096, 0.06], (a) => 0.05 + 0.012 * Math.abs(Math.sin(a)), '#e2d9a0', { stitch: '#4a5c2c', n: 18 });
    for (const k of [-1, 1]) for (const s of [-1, 0, 1]) { t.add('cotton', strand([V(k * 0.088, 0.03, 0.236), V(k * 0.092 + s * 0.012, 0.044, 0.25), V(k * 0.096 + s * 0.026, 0.066, 0.256)], (v) => 0.004 + 0.0065 * v, { n: 4, k: 6, flat: 0.45 }), D); t.add('cotton', strand([V(k * 0.1, 0.02, 0.07), V(k * 0.1 + s * 0.007, 0.012, 0.084), V(k * 0.1 + s * 0.015, 0.008, 0.097)], (v) => 0.0035 + 0.0035 * v, { n: 3, k: 6, flat: 0.5 }), D); }
    line(t, b, arc(9, (u) => { const a = (u - 0.5) * 2.7; return [Math.sin(a) * 0.105, 0.208 - 0.017 * Math.cos(a * 2.1), 0.006 + Math.cos(a) * 0.08]; }), '#39401e', 0.0032, 'cotton', 26); for (const k of [-1, 1]) felt(t, b, [k * 0.074, 0.196, 0.06], 0.0125, '#d98a70', { n: 10 });
    const e = b.near([-0.054, 0.272, 0.05]), n = V(-0.05, 0.12, 1).normalize(); dome(t, e.p, n, V(1, 0, 0), 0.0235, 0.014, 0.0235, '#e9b934'); dome(t, e.p.clone().addScaledVector(n, 0.0095), n, V(1, 0, 0), 0.0165, 0.0068, 0.0105, INK); glint(t, e.p.clone().addScaledVector(n, 0.0148).add(V(-0.006, 0.005, 0)), 0.0026);
    for (const s of [-1, 1]) line(t, b, [[0.033, 0.272 - s * 0.018, 0.045], [0.052, 0.272, 0.05], [0.071, 0.272 + s * 0.018, 0.045]], '#2a1d14', 0.0042, 'cotton', 6);
    label(t, 'frog', [0.02, 0.152, 0.052], [0.018, 0.112, 0.074], 0.04, { rz: -0.08 });
  },
  // Keith, a very small horse.
  pony(t) {
    const B = '#a86b3c', D = '#4a2f1f', hair = (i) => (i % 2 ? '#3a2417' : '#4f3220'), b = blob([E(0, 0.118, -0.045, 0.062, 0.056, 0.088), L([0, 0.14, 0.015], [0, 0.222, 0.052], 0.042, 0.033), E(0, 0.235, 0.07, 0.037, 0.034, 0.036), L([0, 0.228, 0.082], [0, 0.118, 0.155], 0.031, 0.024), ...[-1, 1].flatMap((k) => [L([k * 0.036, 0.09, 0.015], [k * 0.038, 0.03, 0.02], 0.021, 0.0165), L([k * 0.036, 0.09, -0.1], [k * 0.038, 0.03, -0.1], 0.023, 0.0165), E(k * 0.027, 0.272, 0.052, 0.011, 0.024, 0.008, { rot: [-0.1, 0, k * -0.35], k: 0.01 })])], { h: 0.0116, k: 0.024, lump: 0.0012, freq: 50 });
    t.add('plush', b.geo, B); felt(t, b, [0, 0.185, 0.135], (a) => 0.0105 / Math.max(0.17, Math.abs(Math.cos(a))) ** 0.98, '#f3e6ca', { n: 20, lift: 0.0015 }); const m = blob([E(0, 0.112, 0.158, 0.031, 0.027, 0.028)], { h: 0.0094 }); t.add('plush', m.geo, '#d9bd92'); for (const k of [-1, 1]) dome(t, m.near([k * 0.0125, 0.118, 0.19]).p, V(k * 0.35, 0.1, 1), V(1, 0, 0), 0.0048, 0.002, 0.0066, D); line(t, m, [[-0.022, 0.098, 0.18], [0, 0.0945, 0.187], [0.022, 0.098, 0.18]], D, 0.0017);
    for (const z of [0.021, -0.1]) for (const k of [-1, 1]) t.add('leather', lathe([[0.0215, 0], [0.0185, 0.022], [0.0001, 0.022]], 10), '#3a271b', pose(k * 0.038, 0, z));
    for (const k of [-1, 1]) { const s = b.near([k * 0.036, 0.232, 0.096]), n = V(k * 0.8, 0.15, 0.7); dome(t, s.p, n, V(0, 1, 0), 0.0125, 0.0065, 0.0105, INK); glint(t, s.p.clone().add(V(k * 0.004, 0.0052, 0.006)), 0.0024); line(t, b, [[k * 0.02, 0.255, 0.1], [k * 0.034, 0.258, 0.092], [k * 0.042, 0.25, 0.075]], D, 0.0024, 'cotton', 6); }
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.0072; t.add('yarn', strand([V(x * 0.5, 0.272, 0.052), V(x, 0.277, 0.082), V(x * 1.35, 0.262, 0.105), V(x * 1.4, 0.2495 - (i % 2) * 0.004, 0.109)], (v) => 0.0052 * (1 - v * 0.35), { n: 5, k: 5 }), hair(i)); } // bowl cut
    for (let i = 0; i < 8; i++) { const v = i / 7, k = i % 2 ? 1 : -1; t.add('yarn', strand([V(0, 0.268 - v * 0.085, 0.034 - v * 0.028), V(k * 0.022, 0.262 - v * 0.085, 0.014 - v * 0.03), V(k * 0.036, 0.228 - v * 0.075, 0.012 - v * 0.03)], (u) => 0.0075 * (1 - u * 0.5), { n: 5, k: 5 }), hair(i >> 1)); }
    for (let i = 0; i < 5; i++) t.add('yarn', strand([V(0, 0.15, -0.125), V((i - 2) * 0.006, 0.15, -0.158), V((i - 2) * 0.01, 0.1, -0.172), V((i - 2) * 0.012, 0.045 + (i % 2) * 0.01, -0.168)], (u) => 0.0082 * (1 - u * 0.6), { n: 6, k: 5 }), hair(i));
    t.add('cotton', sheet(10, 6, (u, v) => { const a = (u - 0.5) * 2.5, s = b.near([Math.sin(a) * 0.075, 0.118 + Math.cos(a) * 0.07, lerp(-0.095, -0.01, v)], 4); return s.p.addScaledVector(s.n, 0.0028).toArray(); }, (u) => (u < 0.1 || u > 0.9 ? '#e0a93b' : '#a63d2f')));
    label(t, 'pony', [0.03, 0.165, 0.045], [0.052, 0.13, 0.075], 0.036, { ry: 0.3, rz: -0.1 });
  },
  // Do not ask him.
  bear(t) {
    const B = '#8f6238', D = '#6f4826', b = blob([E(0, 0.115, -0.005, 0.088, 0.105, 0.076), E(0, 0.285, 0.004, 0.103, 0.092, 0.086), E(0.078, 0.36, -0.006, 0.033, 0.033, 0.017), E(-0.074, 0.345, -0.006, 0.012, 0.009, 0.01), ...[-1, 1].flatMap((k) => [L([k * 0.078, 0.18, 0], [k * 0.118, 0.06, 0.038], 0.031, 0.034), L([k * 0.05, 0.045, 0.03], [k * 0.078, 0.046, 0.135], 0.043, 0.041)])], { h: 0.0165, k: 0.026, lump: 0.003, freq: 34, paint: (x, y, z) => (Math.sin(x * 41 + 2) * Math.sin(y * 37) * Math.sin(z * 45 + 1) > 0.42 ? '#9c7448' : B), soft: true });
    t.add('plush', b.geo); const m = blob([E(0, 0.257, 0.08, 0.044, 0.034, 0.03)], { h: 0.0125 }); t.add('plush', m.geo, '#c9a878');
    dome(t, V(0, 0.272, 0.1035), V(0, 0.35, 1), V(1, 0, 0), 0.0155, 0.009, 0.0105, INK); line(t, m, [[0, 0.262, 0.115], [0, 0.243, 0.112]], '#2a1a12', 0.0018); line(t, m, [[-0.022, 0.238, 0.11], [0, 0.2405, 0.113], [0.022, 0.236, 0.11]], '#2a1a12', 0.0022, 'cotton', 8);
    for (const [k, r] of [[-1, 0.026], [1, 0.029]]) { const s = b.near([k * 0.042, 0.303, 0.09]), f = V(k * 0.22, 0.04, 1); felt(t, b, [k * 0.043, 0.297, 0.09], (a) => r * (1.12 + 0.12 * Math.max(0, -Math.sin(a))), '#54351f', { n: 14, lift: 0.0015 }); dome(t, s.p, f, V(1, 0, 0), r, 0.0085, r, '#f1e6cb'); dome(t, s.p.clone().add(V(k * 0.0015, 0, 0.0076)), f, V(1, 0, 0), 0.0058, 0.0022, 0.0058, INK); }
    line(t, b, [[-0.072, 0.342, 0.06], [-0.046, 0.344, 0.075], [-0.024, 0.336, 0.085]], '#3a2415', 0.0036, 'cotton', 7); line(t, b, [[0.024, 0.338, 0.085], [0.046, 0.348, 0.075], [0.074, 0.342, 0.06]], '#3a2415', 0.0036, 'cotton', 7);
    sew(t, b, [[0.01, 0.375, 0.04], [0.032, 0.345, 0.08], [0.074, 0.29, 0.07], [0.094, 0.24, 0.035]], { col: '#e9d9b8', cross: 2, len: 0.018, gap: 0.006, w: 0.0032 });
    puff(t, -0.077, 0.352, -0.002, 0.014, 6); puff(t, -0.094, 0.172, 0.022, 0.012, 5); sew(t, b, [[-0.078, 0.215, 0.03], [-0.1, 0.185, 0.03], [-0.108, 0.14, 0.04]], { col: '#2f2018', cross: 1, len: 0.014, gap: 0.004, w: 0.0026 });
    felt(t, b, [0.03, 0.1, 0.075], (a) => 0.034 / Math.max(Math.abs(Math.cos(a + 0.2)), Math.abs(Math.sin(a + 0.2))), '#4a6a86', { stitch: '#efe3c8', n: 20 }); for (const k of [-1, 1]) felt(t, b, [k * 0.081, 0.048, 0.18], 0.028, '#c9a878', { stitch: D, n: 12 });
    felt(t, b, [0.078, 0.361, 0.012], 0.019, '#c9a878', { n: 10 }); label(t, 'bear', [-0.035, 0.19, 0.066], [-0.044, 0.147, 0.09], 0.044, { ry: -0.15 });
  },
  // He knows what he did, and so do you.
  goose(t) {
    const W = '#f4eee0', O = '#dc7424', b = blob([E(0, 0.112, -0.025, 0.083, 0.074, 0.112), L([0, 0.12, -0.11], [0, 0.165, -0.17], 0.042, 0.012), L([0, 0.13, 0.045], [0, 0.215, 0.078], 0.05, 0.033), L([0, 0.215, 0.078], [0, 0.3, 0.05], 0.032, 0.029), E(0, 0.34, 0.062, 0.05, 0.043, 0.05), E(0.074, 0.12, -0.035, 0.02, 0.043, 0.082, { rot: [0.2, 0.1, 0], k: 0.012 })], { h: 0.0128, k: 0.03, lump: 0.0012, freq: 45 });
    t.add('plush', b.geo, W); const cone = (a, c, r0, sy) => t.add('cotton', strand([V(...a), V(...a).lerp(V(...c), 0.5), V(...c)], (v) => r0 * (1 - v * 0.72), { n: 5, k: 8, flat: sy }), O);
    cone([0, 0.343, 0.096], [0, 0.352, 0.172], 0.026, 0.6); cone([0, 0.313, 0.09], [0, 0.278, 0.146], 0.023, 0.5); t.ball('cotton', '#6d1f18', 0, 0.327, 0.099, 0.02, 0.02, 0.016, 8); t.add('cotton', strand([V(0, 0.32, 0.1), V(0, 0.313, 0.128), V(0.003, 0.318, 0.15)], (v) => 0.0085 * (1 - v * 0.6), { n: 5, k: 6, flat: 0.4 }), '#e2707a');
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) t.add('cotton', new THREE.ConeGeometry(0.0034, 0.008, 4), '#fbf3df', pose(k * (0.0165 - i * 0.0026), 0.3315 + i * 0.0018, 0.114 + i * 0.012, Math.PI)); // felt teeth
    for (const k of [-1, 1]) { const s = b.near([k * 0.034, 0.358, 0.1]); dome(t, s.p, V(k * 0.4, 0.1, 1), V(1, 0, 0), 0.0185, 0.008, 0.0185, '#fdf8ea'); dome(t, s.p.clone().add(V(-k * 0.004, -0.003, 0.0066)), V(k * 0.4, 0.05, 1), V(1, 0, 0), 0.0078, 0.0026, 0.0078, INK); t.box('cotton', INK, 0.05, 0.0125, 0.009, k * 0.03, 0.3745, 0.1105, { rz: k * 0.42, ry: k * 0.36, vary: 0 }); }
    // the wing. Felt. Probably.
    t.at(pose(-0.076, 0.145, 0.012, 0.12, -0.35, 0.5), () => {
      const F = (pts, d, col) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); t.add('cotton', new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0022, bevelSegments: 1 }), col, pose(0, 0, -d / 2)); };
      F([[-0.02, -0.03], [0.02, -0.03], [0.019, 0.055], [-0.019, 0.055]], 0.011, W); F([[-0.026, 0.055], [0.026, 0.055], [0.026, 0.064], [-0.026, 0.064]], 0.013, '#5b3a24'); F([[-0.021, 0.064], [0.019, 0.064], [0.02, 0.17], [0.012, 0.198], [-0.006, 0.226], [-0.019, 0.19]], 0.006, '#b9c0c2'); F([[0.0075, 0.07], [0.017, 0.07], [0.017, 0.166], [0.0075, 0.184]], 0.0075, '#dfe4e2');
      for (let i = 0; i < 5; i++) t.box('cotton', '#7c8486', 0.0016, 0.012, 0.0112, -0.0155, 0.082 + i * 0.022, 0, { b: 0, vary: 0 });
    });
    for (const k of [-1, 1]) { t.rod('cotton', O, V(k * 0.036, 0.05, 0), V(k * 0.04, 0.008, 0.012), 0.0085, 0.0075, 7); for (const s of [-1, 0, 1]) t.add('cotton', strand([V(k * 0.04, 0.0085, 0.006), V(k * 0.042 + s * 0.013, 0.0075, 0.036), V(k * 0.044 + s * 0.023, 0.0055, 0.06 - Math.abs(s) * 0.008)], (v) => 0.0062 + 0.0045 * v, { n: 4, k: 6, flat: 0.55 }), O); }
    sew(t, b, arc(8, (u) => [0, 0.09 + u * 0.17, 0.1 + Math.sin(u * 3) * 0.02]), { col: '#c9bfa8', len: 0.008, gap: 0.006, cross: 1, w: 0.002 }); label(t, 'goose', [0.03, 0.2, 0.09], [0.034, 0.158, 0.122], 0.044, { ry: 0.15, rz: -0.09 });
  },
  // Mostly neck.
  llama(t) {
    const W = '#e6d3ae', b = blob([E(0, 0.155, -0.045, 0.07, 0.062, 0.098), L([0, 0.17, 0.03], [0, 0.34, 0.05], 0.044, 0.033), L([0, 0.34, 0.05], [0, 0.575, 0.036], 0.033, 0.032), E(0, 0.61, 0.05, 0.052, 0.046, 0.05), E(0, 0.18, -0.15, 0.024, 0.032, 0.022), ...[-1, 1].flatMap((k) => [L([k * 0.036, 0.12, 0.02], [k * 0.038, 0.03, 0.024], 0.024, 0.0175), L([k * 0.036, 0.12, -0.105], [k * 0.038, 0.03, -0.105], 0.025, 0.0175), E(k * 0.036, 0.676, 0.036, 0.012, 0.036, 0.011, { rot: [0, 0, k * -0.16], k: 0.012 })])], { h: 0.0155, k: 0.026, lump: 0.0026, freq: 58 });
    t.add('plush', b.geo, W); const m = blob([E(0, 0.59, 0.101, 0.034, 0.028, 0.033)], { h: 0.009 }); t.add('plush', m.geo, '#f6ead0');
    for (const z of [0.024, -0.105]) for (const k of [-1, 1]) t.add('leather', lathe([[0.021, 0], [0.018, 0.02], [0.0001, 0.02]], 9), '#4a3222', pose(k * 0.038, 0, z));
    dome(t, m.near([0, 0.603, 0.15]).p, V(0, 0.3, 1), V(1, 0, 0), 0.0115, 0.005, 0.0072, '#5b3a2c'); line(t, m, [[-0.024, 0.584, 0.13], [-0.004, 0.577, 0.135], [0.023, 0.59, 0.13]], '#4a2c1c', 0.0023); for (const k of [-1, 1]) t.box('gloss', '#fff6df', 0.0084, 0.0155, 0.004, k * 0.0046 + 0.001, 0.5695, 0.1315, { vary: 0, b: 0.001, rx: -0.1 });
    for (const k of [-1, 1]) { const s = b.near([k * 0.036, 0.626, 0.09]), n = V(k * 0.55, 0.05, 1); dome(t, s.p, n, V(1, 0, 0), 0.0152, 0.009, 0.0152, INK); glint(t, s.p.clone().add(V(-0.003, -0.001, 0.0092)), 0.0026); dome(t, s.p, n, V(1, 0, 0), 0.0172, 0.0112, 0.0172, '#cdb58a', { kind: 'plush', turn: -1.32 }); line(t, b, [[k * 0.02, 0.62, 0.1], [k * 0.038, 0.612, 0.096], [k * 0.052, 0.622, 0.084]], '#2a1a12', 0.002, 'cotton', 5); }
    for (let i = 0; i < 9; i++) t.ball('plush', i % 2 ? '#f3e4c4' : W, Math.sin(i * 2.4) * 0.026, 0.655 + (i % 3) * 0.009, 0.055 + Math.cos(i * 2.4) * 0.023, 0.0205, 0.0175, 0.0205, 6); // the fringe
    [['#a63d2f', '#e0a93b'], ['#3e5c76', '#f3e2c0'], ['#7c8b5a', '#e79aa4']].forEach(([a, c], i) => { const y = 0.285 + i * 0.105, z = 0.046 - i * 0.004; t.add('cotton', new THREE.TorusGeometry(0.0375 - i * 0.0015, 0.0115, 6, 14).rotateX(Math.PI / 2), a, pose(0, y, z, 0.12, 0, i % 2 ? 0.08 : -0.08, 1, 1.25, 1)); t.add('cotton', sheet(2, 6, (u, v) => [(i % 2 ? -0.017 : 0.017) + (u - 0.5) * 0.024, y - v * 0.066, z + 0.047 + Math.sin(v * 4) * 0.004], (u, v) => (Math.floor(v * 6) % 2 ? c : a))); }); // a neck this long needs three scarves
    const cl = ['#a63d2f', '#e0a93b', '#3e5c76', '#f3e2c0', '#7c8b5a']; t.add('cotton', sheet(14, 7, (u, v) => { const a = (u - 0.5) * 2.7, s = b.near([Math.sin(a) * 0.085, 0.155 + Math.cos(a) * 0.08, lerp(-0.105, 0, v)], 4); return s.p.addScaledVector(s.n, 0.004).toArray(); }, (u) => cl[Math.floor(u * 14) % 5])); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const s = b.near([k * 0.083, 0.12, lerp(-0.1, -0.005, i / 5)], 4).p; t.ball('plush', cl[i % 3], s.x + k * 0.006, s.y - 0.006, s.z, 0.0085, undefined, undefined, 6); }
    label(t, 'llama', [0.03, 0.225, 0.075], [0.03, 0.185, 0.105], 0.05, { rz: -0.08 });
  },
  // Not for sale.
  gerald(t, { body = '#fffdf8', mane = ['#eb9aa8', '#f3b98a', '#f4da8b', '#a5cbaa', '#93bdd6', '#b9a5d4'], horn = '#e6b344' } = {}) {
    const b = blob([E(0, 0.29, 0, 0.25, 0.28, 0.225), E(0, 0.2, 0.03, 0.27, 0.2, 0.245), E(0, 0.8, 0.03, 0.262, 0.225, 0.235), E(-0.1, 0.725, 0.1, 0.15, 0.13, 0.135), E(0.1, 0.725, 0.1, 0.15, 0.13, 0.135), ...[-1, 1].flatMap((k) => [L([k * 0.13, 0.125, 0.12], [k * 0.215, 0.115, 0.36], 0.125, 0.105), L([k * 0.205, 0.47, 0.05], [k * 0.315, 0.3, 0.2], 0.08, 0.076, { k: 0.03 }), E(k * 0.18, 1.025, 0, 0.06, 0.1, 0.036, { rot: [-0.05, 0, k * -0.42], k: 0.035 })])], { h: 0.045, k: 0.06, lump: 0.004, freq: 17 });
    t.add('plush', b.geo, body); const m = blob([E(0, 0.695, 0.2, 0.155, 0.108, 0.125)], { h: 0.029 }); t.add('plush', m.geo, '#f8d9cd');
    for (const k of [-1, 1]) {
      const hf = blob([E(k * 0.232, 0.113, 0.43, 0.107, 0.107, 0.075, { rot: [0, k * 0.3, 0] })], { h: 0.038 }), hh = blob([E(k * 0.332, 0.258, 0.228, 0.08, 0.066, 0.08)], { h: 0.034 }); t.add('plush', hf.geo, '#ecd29b'); t.add('plush', hh.geo, '#ecd29b');
      felt(t, hf, [k * 0.255, 0.115, 0.53], heart(0.052), '#f1a9a6', { n: 24, lift: 0.004 }); // hearts on his feet
      felt(t, b, [k * 0.182, 1.02, 0.05], (a) => 0.03 + 0.04 * Math.abs(Math.sin(a)) ** 1.5, '#f3b7b2', { n: 14, lift: 0.004, up: V(k * 0.42, 1, 0) }); felt(t, b, [k * 0.198, 0.735, 0.25], (a) => 0.047 - 0.012 * Math.abs(Math.sin(a)), '#f2a8a2', { n: 14, lift: 0.004 });
      // sleepy eyes: a big dark bead, a soft lid, three lashes
      const s = b.near([k * 0.122, 0.842, 0.27]), n = V(k * 0.36, 0.04, 1).normalize(), out = V(1, k * -0.3, 0); dome(t, s.p, n, V(1, 0, 0), 0.044, 0.025, 0.055, '#2b1a14', { seg: 18 }); glint(t, s.p.clone().addScaledVector(n, 0.0215).add(V(-0.014, 0.004, 0.001)), 0.0115); glint(t, s.p.clone().addScaledVector(n, 0.0205).add(V(0.013, -0.022, 0)), 0.0058);
      dome(t, s.p, n, out, 0.05, 0.033, 0.061, '#f8e9de', { kind: 'plush', turn: -1.88, seg: 18 }); for (let i = 0; i < 3; i++) { const p = s.p.clone().add(V(k * (0.04 - i * 0.004), 0.008 + i * 0.012, 0.004 + i * 0.003)); t.add('cotton', strand([p, p.clone().add(V(k * 0.013, -0.001 + i * 0.002, 0.003)), p.clone().add(V(k * 0.024, 0.006 + i * 0.004, 0))], (v) => 0.0036 * (1 - v * 0.7), { n: 4, k: 5 }), '#3a231a'); }
      dome(t, m.near([k * 0.048, 0.728, 0.33]).p, V(k * 0.2, 0.25, 1), V(1, 0, 0), 0.0095, 0.004, 0.0135, '#a86a62');
    }
    line(t, m, arc(7, (u) => { const x = (u - 0.5) * 2; return [x * 0.062, 0.655 + 0.022 * x * x, 0.33 - Math.abs(x) * 0.02]; }), '#7a4038', 0.0052, 'cotton', 12);
    felt(t, b, [0, 0.315, 0.27], (a) => 0.112 + 0.02 * Math.abs(Math.sin(a)), '#fdeedd', { stitch: '#e0b9a4', n: 26, lift: 0.004 }); sew(t, b, arc(6, (u) => [0, 0.99 - u * 0.2, 0.2 + u * 0.08]), { col: '#e3d3bd', len: 0.016, gap: 0.012, cross: 1, w: 0.0038 });
    // a soft gold horn with a lazy twist
    t.add('gloss', sheet(12, 22, (u, v) => { const a = u * TAU, r = (0.054 * (1 - v) + 0.007) * (1 + 0.15 * Math.sin(a + v * 24)); return [Math.sin(a) * r + v * v * 0.018, v * 0.235, Math.cos(a) * r + v * 0.045]; }, null, true), horn, pose(0, 0.995, 0.105, 0.12)); t.ball('gloss', horn, 0.018, 1.226, 0.178, 0.0085, undefined, undefined, 6);
    const lock = (pts, r, i, n = 8) => t.add('plush', strand(pts.map((p) => V(...p)), (v) => r * (v < 0.35 ? 0.45 + 1.57 * v : 1 - ((v - 0.35) / 0.65) ** 2 * 0.86), { n: n - 1, k: 6 }), mane[i % mane.length]);
    for (let i = 0; i < 6; i++) { const x = -0.07 + i * 0.024; lock([[0.03 + x * 0.4, 1.005, -0.02], [x * 1.2 - 0.01, 1.055 - i * 0.004, 0.085], [x * 1.7 - 0.05, 1.0 - i * 0.003, 0.19], [x * 1.9 - 0.075, 0.925 + i * 0.006, 0.245], [x * 1.9 - 0.105, 0.905 + i * 0.008, 0.268]], 0.033, i, 8); } // forelock, swept to one side
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { const k = i - 1.5 + (j % 2 ? 0.35 : -0.35), y = 1.02 - j * 0.105 - (i % 2) * 0.035, q = b.near([k * 0.07, y, -0.3]).p, o = (d, u, x = 0) => { const X = q.x * (1 + u * 0.7) + x, Y = q.y - u * 0.23; return [X, Y, b.near([X, Y, -0.3], 4).p.z - d]; }, w = i % 2 ? 1 : -1; lock([o(-0.01, -0.1), o(0.035, 0.2), o(0.055, 0.6), o(0.04, 0.95, w * 0.03), o(0.062, 1.12, w * 0.065)], 0.05, i + j, 8); }
    for (let i = 0; i < 6; i++) lock([[0, 0.2, -0.22], [0.05 + i * 0.012, 0.23 - i * 0.012, -0.3], [0.16 + i * 0.015, 0.15 - i * 0.01, -0.33 + i * 0.016], [0.27 + i * 0.01, 0.05 + (i % 3) * 0.02, -0.27 + i * 0.03]], 0.04, i, 8);
    // ribbon tied round his neck, bow and tag
    const ring = (y, l) => arc(25, (u) => { const a = u * TAU, q = b.near([Math.sin(a) * 0.21, y, Math.cos(a) * 0.2]); return q.p.addScaledVector(q.n, l); }), hoop = [ring(0.515, 0.006), ring(0.54, 0.014), ring(0.567, 0.006)]; t.add('cotton', sheet(24, 2, (u, v) => hoop[Math.round(v * 2)][Math.round(u * 24)].toArray(), null, true), '#a63d2f');
    const bow = b.near([0, 0.525, 0.25]).p.add(V(0, 0, 0.022));
    for (const k of [-1, 1]) { t.add('cotton', sheet(8, 6, (u, v) => { const a = u * TAU; return [bow.x + k * v * 0.115, bow.y + Math.sin(a) * (0.014 + 0.046 * Math.sin(Math.min(1, v * 1.25) * 1.9)) + v * 0.006, bow.z + Math.cos(a) * (0.01 + 0.016 * Math.sin(v * 3)) - v * v * 0.02]; }, null, true), '#b8483a'); t.add('cotton', sheet(2, 5, (u, v) => [bow.x + k * (0.012 + v * 0.06) + (u - 0.5) * 0.042, bow.y - v * 0.125 + (v > 0.9 && u === 0.5 ? 0.016 : 0), bow.z + 0.006 + v * 0.012]), '#a63d2f'); }
    t.ball('cotton', '#8f3227', bow.x, bow.y, bow.z + 0.008, 0.024, 0.028, 0.019, 8);
    label(t, 'gerald', [0.115, 0.53, 0.18], [0.15, 0.42, 0.262], 0.078, { ry: 0.22, rz: -0.12 });
  },
};
const heart = (r) => (a) => { const s = Math.sin(a), c = Math.abs(Math.cos(a)); return r * (s > 0 ? 0.62 + 0.42 * c * (1 - c * 0.25) : 0.95 - 0.25 * Math.sin(Math.acos(c) * 2)); };
// A felt cowboy hat, brim radius r, sitting on y = 0 with its front to +Z. The brim rolls up at the sides and dips front and back;
// the crown has a crease down the middle and a pinch either side of the front.
export function cowboy(t, r, col, band) {
  const bump = (x, w) => Math.exp(-((x / w) ** 2)), put = (kind, dir, nv, f, c) => t.add(kind, sheet(26, nv, (u, v) => f(dir * u * TAU, Math.round(v * nv)).map((q) => q * r), null, true), c);
  const K = [0.5, 0.72, 0.9, 1, 1.005, 0.9, 0.72, 0.5], T = [0, 0, 0, -0.004, -0.03, -0.036, -0.036, -0.03];
  put('leather', 1, 7, (a, i) => { const c = Math.cos(a), s = Math.sin(a), k = K[i], q = (k - 0.5) * 2, roll = c * c * c * c * 0.4 * q ** 1.7, dip = s * s * 0.13 * q * q; return [c * k * (1 - 0.1 * c * c * q ** 3), roll - dip + 0.02 + T[i], s * k * 1.2]; }, col);
  const W = [1, 0.985, 0.95, 0.89, 0.77, 0.55, 0.28, 0.001], Y = [0, 0.2, 0.42, 0.58, 0.67, 0.7, 0.7, 0.7];
  put('leather', -1, 7, (a, i) => { const c = Math.cos(a), s = Math.sin(a), up = i / 7, off = Math.abs(Math.atan2(c, s)), pinch = bump(off - 0.85, 0.42) * Math.min(1, up * 1.9), x = c * W[i] * 0.545 * (1 - 0.3 * pinch) * (1 - 0.1 * up * Math.max(0, s)), z = s * W[i] * 0.625 * (1 - 0.05 * up), top = i > 3 ? 1 : 0;
    return [x, Y[i] * (1 + 0.09 * z) - top * (0.17 * bump(x, 0.15) * (1 - 0.55 * bump(z + 0.62, 0.2)) + 0.05 * pinch) - (i === 3 ? 0.05 * bump(x, 0.12) : 0), z]; }, col);
  put('cotton', -1, 2, (a, i) => { const c = Math.cos(a), s = Math.sin(a); return [c * [0.562, 0.562, 0.545][i], [0.01, 0.135, 0.142][i], s * [0.642, 0.64, 0.62][i]]; }, band); t.add('cotton', slab(0.05 * r, 0.12 * r, 0.16 * r, 0.012 * r), band, pose(0.566 * r, 0.075 * r, 0));
}
export const TOYS = Object.keys(BUILD);
const cache = {}, CAST = new Set(['plush', 'gloss', 'hide', 'leather', 'tag']);
// put a toy into a bigger kit (a whole shelf is then one mesh per kind of stuff)
export function stitch(kit, id, m = new THREE.Matrix4(), opts) {
  const key = id + JSON.stringify(opts || ''), k = (cache[key] ||= (() => { const t = new Kit(id.length * 7 + 1); BUILD[id](t, opts); return t; })()), top = new THREE.Matrix4().multiplyMatrices(kit.stack.at(-1), m);
  for (const [kind, parts] of k.bins) { if (!kit.bins.has(kind)) kit.bins.set(kind, []); for (const p of parts) kit.bins.get(kind).push({ ...p, tag: kit.tag, M: new THREE.Matrix4().multiplyMatrices(top, p.M) }); } return kit;
}
export function toy(id, size = 1, opts) { const g = new THREE.Group(); g.name = id; stitch(new Kit(1), id, undefined, opts).build(g, { cast: (n) => CAST.has(n) }); g.scale.setScalar(size); return g; }
export const unicorn = (size = 1, colours) => toy('gerald', size, colours);
