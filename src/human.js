// People: outfits, the cast, faces, cloth, bodies. Everything here poses real rigs from joint targets.
// Model space: +Z forward, +Y up, +X the character's left. Builder space is the same, before the body is scaled (a 1.83 m man).
import * as THREE from 'three';
import { loadGLB, buildModel, Driver, reach } from './glb.js';
import { surface, contact, tile } from './materials.js';
import { seat, hands, hinge } from './hands.js';
import { clamp, lerp } from './sim.js';
import { arms } from './arms.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const smooth = (t) => t * t * (3 - 2 * t), step = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const RAD = Math.PI / 180;
export const HUMAN = 0.94;
export const SIDES = [['L', 1], ['R', -1]];
export const frameQ = (fwd, up) => { const x = V().crossVectors(up, fwd).normalize(), z = V().crossVectors(x, up).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)); };

// ---------- wardrobe: cuts, shells and solids ----------
// A corner is [x y z, nx ny nz, joint x4, weight x4]. Parts are lists of triangles, so they can be cut, recoloured and padded out.
const mix = (a, b, t) => {
  const r = []; for (let i = 0; i < 6; i++) r.push(lerp(a[i], b[i], t));
  const w = {}; for (let i = 0; i < 4; i++) { w[a[6 + i]] = (w[a[6 + i]] || 0) + a[10 + i] * (1 - t); w[b[6 + i]] = (w[b[6 + i]] || 0) + b[10 + i] * t; }
  const top = Object.entries(w).filter((e) => e[1] > 0).sort((p, q) => q[1] - p[1]).slice(0, 4); while (top.length < 4) top.push([0, 0]); const s = top.reduce((n, e) => n + e[1], 0) || 1;
  return r.concat(top.map((e) => +e[0]), top.map((e) => e[1] / s));
};
const half = (poly, ax, sg, at) => { // the part of a polygon where sg * (coordinate - at) <= 0
  const o = [], f = (v) => sg * (v[ax] - at); for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], p = f(a), q = f(b); if (p <= 0) o.push(a); if ((p < 0 && q > 0) || (p > 0 && q < 0)) o.push(mix(a, b, p / (p - q))); } return o.length > 2 ? o : null;
};
const planes = (box) => ['x', 'y', 'z'].flatMap((k, i) => (box[k] ? [[i, -1, box[k][0]], [i, 1, box[k][1]]].filter((p) => isFinite(p[2])) : []));
const inside = (tri, box) => { let p = tri; for (const [a, s, b] of planes(box)) if (!(p = half(p, a, s, b))) return null; return p; };
const outside = (tri, box) => { const out = []; let p = tri; for (const [a, s, b] of planes(box)) { const o = half(p, a, -s, b); if (o) out.push(o); if (!(p = half(p, a, s, b))) return [tri]; } return out; };
// worn cloth: darker where it folds and rubs, dust on the shins. Not for the townspeople, the crowd sorts them by flat colour
const DUST = new THREE.Color('#b08355');
const wear = (v, p, c, elbow) => {
  const [x, y, z] = v, ax = Math.abs(x); if (p.part === 'head' || p.kind === 'metal' || p.kind === 'plaster') return; const near = (a, b, r) => Math.exp(-(((a - b) / r) ** 2));
  const k = (1 - 0.2 * near(ax, 0.17, 0.035) * step(1.2, 1.3, y) * (1 - step(1.36, 1.42, y)) - 0.16 * near(y, 1.03, 0.03) * (ax < 0.25) - 0.22 * (1 - step(0.01, 0.055, ax)) * (1 - step(0.86, 0.94, y)) - 0.1 * near(ax, elbow, 0.03) * (y > 1.3)) * (1 - 0.07 * Math.abs(Math.sin(x * 41 + y * 67) * Math.sin(z * 53 - y * 29 + x * 17)));
  c.multiplyScalar(k); if (y < 0.4) c.lerp(DUST, 0.32 * (1 - y / 0.4) ** 1.5);
};
const fan = (p) => { const t = []; for (let i = 1; i < p.length - 1; i++) t.push([p[0], p[i], p[i + 1]]); return t; };
const I = Infinity;

// Helper bones that share out a joint's turn, so skin rolls over a shoulder, elbow, hip or knee instead of folding flat.
// A sits half way through the joint; B follows the limb but not its twist. [name, the bone it sits on, the bone above]
const HALVES = ['L', 'R'].flatMap((s) => [['UpperArmA', 'UpperArm', 'Shoulder'], ['UpperArmB', 'UpperArm', 'Shoulder'], ['LowerArmA', 'LowerArm', 'UpperArm'], ['LowerArmB', 'LowerArm', 'UpperArm'], ['UpperLegA', 'UpperLeg', 'Hips'], ['LowerLegA', 'LowerLeg', 'UpperLeg']].map(([a, b, c]) => [`${a}.${s}`, `${b}.${s}`, c === 'Hips' ? c : `${c}.${s}`]));
const share = (J, at) => (v) => { // move a corner's weights onto the helpers
  if (v[14]) return; // our own arms bring theirs
  const w = {}; for (let i = 0; i < 4; i++) if (v[10 + i]) w[v[6 + i]] = (w[v[6 + i]] || 0) + v[10 + i];
  const s = v[0] > 0 ? 'L' : 'R', half = (A, H, B) => { const b = w[J[B]] || 0, a = A.reduce((n, k) => n + (w[k] || 0), 0); if (!a || !b) return; const t = b / (a + b), k = Math.max(0, 1 - 2 * t) / (1 - t); for (const n of A) if (w[n]) w[n] *= k; w[J[H]] = (a + b) * (1 - Math.abs(1 - 2 * t)); w[J[B]] = (a + b) * Math.max(0, 2 * t - 1); };
  const along = (B, H, end) => { const b = w[J[B]]; if (!b) return; const f = step(0.05, 0.95, (Math.abs(v[0]) - Math.abs(at[B].x)) / (Math.abs(at[end].x) - Math.abs(at[B].x))); w[J[B]] = b * f; w[J[H]] = (w[J[H]] || 0) + b * (1 - f); }, U = `UpperArm.${s}`, L = `LowerArm.${s}`, G = `UpperLeg.${s}`;
  if (w[J[U]] || w[J[L]]) { half([J[`Shoulder.${s}`], J.Chest, J.Torso, J.Neck, J.Abdomen], `UpperArmA.${s}`, U); half([J[U]], `LowerArmA.${s}`, L); along(U, `UpperArmB.${s}`, L); along(L, `LowerArmB.${s}`, `Wrist.${s}`); }
  if (w[J[G]]) half([J.Hips, J.Abdomen, J.Body], `UpperLegA.${s}`, G); if (w[J[`LowerLeg.${s}`]]) half([J[G]], `LowerLegA.${s}`, `LowerLeg.${s}`);
  const top = Object.entries(w).filter((e) => e[1] > 1e-4).sort((p, q) => q[1] - p[1]).slice(0, 4), n = top.reduce((a, e) => a + e[1], 0) || 1; for (let i = 0; i < 4; i++) { v[6 + i] = top[i] ? +top[i][0] : 0; v[10 + i] = top[i] ? top[i][1] / n : 0; }
};
// The rigs come with an upper arm shorter than the forearm and hands that end at the belt. Once per file the arms are drawn out along
// their bones: mesh, bind matrices and nodes together, so rest poses, clips and everything built on them agree.
const LONG = [[1.43, 1.02], [1.155, 0.973]]; // upper arm, forearm: men, women. A grown man then has 0.245 and 0.226, a woman 0.226 and 0.206
function lengthen(g) {
  const { json: J, read } = g, [fu, fl] = LONG[+!!g.lady], sk = J.skins[0], names = sk.joints.map((i) => J.nodes[i].name), arm = names.map((n) => /^(UpperArm|LowerArm|Wrist|Index|Middle|Ring|Pinky|Thumb)/.test(n) && n.slice(-1)), at = names.map(() => null), fix = new Map();
  for (const n of J.nodes) { const f = /^LowerArm/.test(n.name) ? fu : /^Wrist/.test(n.name) ? fl : 1; if (f !== 1) n.translation = n.translation.map((x) => x * f); }
  const M = new THREE.Matrix4(), ib = read(sk.inverseBindMatrices), pos = (n) => V().setFromMatrixPosition(M.fromArray(ib, names.indexOf(n) * 16).invert()), A = {}, p = V(), d = V();
  for (const s of ['L', 'R']) { const S = pos(`UpperArm.${s}`), E = pos(`LowerArm.${s}`), W = pos(`Wrist.${s}`), u = E.clone().sub(S), l = W.sub(E), dE = u.clone().multiplyScalar(fu - 1), dW = l.clone().multiplyScalar(fl - 1); A[s] = (p, out) => { const a = out.copy(p).sub(S).dot(u) / u.lengthSq(), b = clamp(out.copy(p).sub(E).dot(l) / l.lengthSq(), 0, 1); return a < 1 ? out.copy(dE).multiplyScalar(Math.max(0, a)) : out.copy(dE).addScaledVector(dW, b); }; names.forEach((n, i) => { if (arm[i] === s) at[i] = A[s](pos(n), V()); }); }
  for (const { inverseBindMatrices: b } of J.skins) { const m = read(b); at.forEach((v, i) => { if (v) M.fromArray(m, i * 16).multiply(new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z)).toArray(m, i * 16); }); fix.set(b, m); }
  for (const me of J.meshes) for (const { attributes: a } of me.primitives) { const P = read(a.POSITION), j = read(a.JOINTS_0), w = read(a.WEIGHTS_0), one = w instanceof Float32Array ? 1 : w instanceof Uint8Array ? 255 : 65535; let moved = false;
    for (let i = 0; i < P.length / 3; i++) { let k = 0, s = null; for (let c = i * 4; c < i * 4 + 4; c++) if (w[c] && arm[j[c]]) { k += w[c] / one; s = arm[j[c]]; } if (!s) continue; A[s](p.fromArray(P, i * 3), d); p.addScaledVector(d, Math.min(1, k * 1.5)).toArray(P, i * 3); moved = true; } if (moved) fix.set(a.POSITION, P); }
  g.read = (i) => fix.get(i)?.slice() || read(i); g.long = true; return g;
}
const RAW = {}, RELIEF = {};
function raw(file) { // every triangle of a rig in builder space, once per file
  if (RAW[file]) return RAW[file];
  const m = buildModel(files[file], { scale: 1, clips: [] }), M = m.meshes[0].parent.matrixWorld, N = new THREE.Matrix3().getNormalMatrix(M), order = m.skeleton.bones.map((b) => b.name), out = [];
  for (const me of m.meshes) {
    const g = me.geometry, A = g.attributes, p = V(), n = V(), vs = [], keys = [], acc = new Map();
    for (let i = 0; i < A.position.count; i++) {
      p.fromBufferAttribute(A.position, i).applyMatrix4(M); n.fromBufferAttribute(A.normal, i).applyMatrix3(N).normalize(); const key = (Math.round(p.x * 5e3) + 8e3) * 268435456 + (Math.round(p.y * 5e3) + 8e3) * 16384 + Math.round(p.z * 5e3) + 8e3; if (!acc.has(key)) acc.set(key, V()); acc.get(key).add(n); keys.push(key);
      vs.push([p.x, p.y, p.z, 0, 0, 0, ...[0, 1, 2, 3].map((k) => A.skinIndex.getComponent(i, k)), ...[0, 1, 2, 3].map((k) => A.skinWeight.getComponent(i, k))]);
    }
    vs.forEach((v, i) => { const a = acc.get(keys[i]); const l = a.length() || 1; v[3] = a.x / l; v[4] = a.y / l; v[5] = a.z / l; }); // smooth normals: padding along them keeps shells closed
    const ix = g.index.array, tris = []; for (let i = 0; i < ix.length; i += 3) tris.push([vs[ix[i]], vs[ix[i + 1]], vs[ix[i + 2]]]);
    out.push({ mesh: me.name, part: /Head/.test(me.name) ? 'head' : /Body/.test(me.name) ? 'body' : /Legs|Pants/.test(me.name) ? 'legs' : /Feet/.test(me.name) ? 'feet' : 'other', mat: me.material.name, color: me.material.color.clone(), tris }); g.dispose();
  }
  // the rigs hang the armpit from the arm in one hard step: let the weights bleed into each other round the shoulder
  const W = new Map(), K = (v) => `${Math.round(v[0] * 2e3)},${Math.round(v[1] * 2e3)},${Math.round(v[2] * 2e3)}`, S = [m.rest['UpperArm.L'].p, m.rest['UpperArm.R'].p]; for (const p of out) if (p.part === 'body') for (const t of p.tris) { const e = t.map((v) => { const k = K(v); let q = W.get(k); if (!q) { const w = {}; for (let i = 0; i < 4; i++) if (v[10 + i]) w[v[6 + i]] = (w[v[6 + i]] || 0) + v[10 + i]; W.set(k, (q = { w, vs: new Set(), near: new Set(), on: 1 - step(0.07, 0.16, Math.min(...S.map((s) => Math.hypot(v[0] - s.x, v[1] - s.y, v[2] - s.z)))) })); } q.vs.add(v); return q; }); e.forEach((q, i) => q.near.add(e[(i + 1) % 3]).add(e[(i + 2) % 3])); }
  for (let i = 0; i < 5; i++) for (const q of [...W.values()].filter((q) => q.on > 0).map((q) => { const w = {}, n = q.near.size, k = 0.6 * q.on; for (const b in q.w) w[b] = q.w[b] * (1 - k); for (const o of q.near) for (const b in o.w) w[b] = (w[b] || 0) + (o.w[b] * k) / n; return [q, w]; })) q[0].w = q[1];
  for (const q of W.values()) if (q.on > 0) { const e = Object.entries(q.w).sort((a, b) => b[1] - a[1]).slice(0, 4), n = e.reduce((s, x) => s + x[1], 0); for (const v of q.vs) for (let i = 0; i < 4; i++) { v[6 + i] = e[i] ? +e[i][0] : 0; v[10 + i] = e[i] ? e[i][1] / n : 0; } }
  const joint = Object.fromEntries(order.map((n, i) => [n, i])); HALVES.forEach(([n], i) => (joint[n] = order.length + i));
  // the numbers in the wardrobe below were measured on the arms as they came: ax turns such an x into one on the drawn-out arm, old turns it back
  const [xs, xe, xw] = ['UpperArm.L', 'LowerArm.L', 'Wrist.L'].map((n) => m.rest[n].p.x), [fu, fl] = LONG[+!!files[file].lady], oe = xs + (xe - xs) / fu, ow = oe + (xw - xe) / fl, map = (a, b, c, d) => (x) => { const v = Math.abs(x); return Math.sign(x) * (v < xs ? v : v < a ? xs + ((v - xs) * (c - xs)) / (a - xs) : v < b ? c + ((v - a) * (d - c)) / (b - a) : v + d - b); };
  return (RAW[file] = { parts: out, joint, at: Object.fromEntries(order.map((n) => [n, m.rest[n].p.clone()])), ax: map(oe, ow, xe, xw), old: map(xe, xw, oe, ow) });
}
const KIND = { Skin: 'skin', Skin_Darker: 'skin', Eye: 'hair', Eyebrows: 'hair', Hair: 'hair', Hair_Blond: 'hair', Hair_Brown: 'hair', Hair_White: 'hair', Moustache: 'hair', LightBlue: 'denim', Beige: 'cotton', Black: 'leather', Grey: 'leather', Brown2: 'leather', Brown: 'leather', Gold: 'metal', Metal: 'metal', Metal_Dark: 'metal', Earrings: 'metal', Suit: 'suit', Swat: 'canvas', Swat_Black: 'canvas', Visor: 'metal', SciFi_Light: 'canvas', SciFi_Light_Accent: 'canvas', SciFi_Main: 'canvas', SciFi_MainDark: 'canvas' };
const FABRIC = {
  skin: () => surface('skin', '#fff', { rough: 0.72, mat: { vertexColors: true } }), hair: () => surface('hide', '#fff', { size: 0.17, bump: 0.35, strength: 1, rough: 0.78, grain: 'y', mat: { vertexColors: true } }),
  cotton: () => surface('cotton', '#fff', { bump: 0.6, strength: 1.2, rough: 0.95, mat: { vertexColors: true } }), denim: () => surface('denim', '#fff', { bump: 1.2, rough: 0.95, grime: 0.24, mat: { vertexColors: true } }),
  suit: () => surface('denim', '#fff', { size: 0.12, bump: 0.5, strength: 0.6, rough: 0.9, grime: 0.12, mat: { vertexColors: true } }), leather: () => surface('leather', '#fff', { rough: 0.76, bump: 0.45, strength: 0.5, grime: 0.1, mat: { vertexColors: true } }),
  felt: () => surface('plush', '#fff', { size: 0.09, bump: 0.2, strength: 0.4, rough: 0.98, mat: { vertexColors: true } }), straw: () => surface('straw', '#fff', { size: 0.3, bump: 0.35, strength: 0.7, rough: 0.95, mat: { vertexColors: true } }),
  canvas: () => surface('canvas', '#fff', { size: 0.8, bump: 0.35, rough: 0.92, grime: 0.15, mat: { vertexColors: true } }), metal: () => surface('metal', '#fff', { chips: 0.35, under: '#6b4a34', metal: 0.55, rough: 0.5, mat: { vertexColors: true } }),
  plaster: () => surface('plaster', '#fff', { size: 0.5, chips: 0, bump: 0.8, mat: { vertexColors: true } }),
};
class Kit { // what one person is made of
  constructor(raw) { this.parts = []; this.joint = raw.joint; this.ax = raw.ax; this.old = raw.old; }
  take(file, test, paint, kinds = {}) {
    for (const p of raw(file).parts) if (test(p)) this.parts.push({ ...p, file, tris: p.tris.map((t) => t.map((v) => v.slice())), kind: kinds[`${p.part}/${p.mat}`] || kinds[p.mat] || KIND[p.mat] || 'cotton', color: new THREE.Color(paint[`${p.part}/${p.mat}`] || paint[p.mat] || p.color) });
    return this;
  }
  pick(s) { const [part, mat] = s.split('/'); return this.parts.filter((p) => (part === '*' || part.split('|').includes(p.part)) && (!mat || mat.split('|').includes(p.mat))); }
  cut(s, box) { for (const p of this.pick(s)) p.tris = p.tris.flatMap((t) => outside(t, box).flatMap((o) => (o === t ? [t] : fan(o)))); return this; }
  // paint a boxed area another colour or cloth, with a clean edge
  dye(s, box, color, kind) { for (const p of this.pick(s)) { const q = { ...p, color: new THREE.Color(color), kind: kind || p.kind, tris: [] }; p.tris = p.tris.flatMap((t) => { const i = inside(t, box); if (!i) return [t]; q.tris.push(...fan(i)); return outside(t, box).flatMap((o) => (o === t ? [] : fan(o))); }); if (q.tris.length) this.parts.push(q); } return this; }
  // lay a second skin over an area: belts, pockets, vests, aprons, plaster. It moves with whatever is under it.
  shell(s, box, off, color, kind = 'cotton', { part = 'body', mat = 'shell', off2 = off } = {}) {
    const out = [], P = planes(box), up = (v, d) => { const r = v.slice(); for (let i = 0; i < 3; i++) r[i] += v[3 + i] * d; return r; }, span = box.y ? box.y[1] - box.y[0] : 1, o = (v) => (off2 === off ? off : lerp(off, off2, clamp((v[1] - box.y[0]) / span, 0, 1)));
    for (const p of this.pick(s)) for (const t of p.tris) {
      const poly = inside(t, box); if (!poly) continue; out.push(...fan(poly.map((v) => up(v, o(v)))));
      for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (P.some(([ax, , at]) => Math.abs(a[ax] - at) < 1e-6 && Math.abs(b[ax] - at) < 1e-6)) { const a1 = up(a, o(a)), b1 = up(b, o(b)), a0 = up(a, -0.004), b0 = up(b, -0.004); out.push([a1, a0, b1], [b1, a0, b0]); } }
    }
    if (out.length) this.parts.push({ part, mat, kind, color: new THREE.Color(color), tris: out }); return this;
  }
  solid(geo, bones, color, kind = 'cotton', { part = 'body', mat = 'solid' } = {}) { // any three geometry, hung on one bone or a mix of them
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, w = typeof bones === 'string' ? [[bones, 1]] : bones, tris = [];
    const J = (x, y, z) => { const l = typeof w === 'function' ? w(x, y, z) : w, j = [0, 0, 0, 0], k = [0, 0, 0, 0]; l.slice(0, 4).forEach(([b, a], i) => { j[i] = this.joint[b]; k[i] = a; }); return [...j, ...k]; };
    for (let i = 0; i < P.count; i += 3) tris.push([0, 1, 2].map((k) => { const x = P.getX(i + k), y = P.getY(i + k), z = P.getZ(i + k); return [x, y, z, N.getX(i + k), N.getY(i + k), N.getZ(i + k), ...J(x, y, z)]; }));
    this.parts.push({ part, mat, kind, color: new THREE.Color(color), tris }); return this;
  }
  front(y, x = 0, sel = 'body|legs') { let z = 0; for (const p of this.pick(sel)) for (const [a, b, c] of p.tris) { const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, w = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; if (u >= 0 && w >= 0 && u + w <= 1) z = Math.max(z, u * a[2] + w * b[2] + (1 - u - w) * c[2]); } return z; }
  // melt a hard ledge in the rig: corners in a box move toward their neighbours
  melt(s, box, times = 2) {
    const at = new Map(), key = (v) => `${Math.round(v[0] * 2e3)},${Math.round(v[1] * 2e3)},${Math.round(v[2] * 2e3)}`, P = planes(box); for (const p of this.pick(s)) for (const t of p.tris) { const e = t.map((v) => { const k = key(v); let q = at.get(k); if (!q) at.set(k, (q = { p: v.slice(0, 3), vs: [], near: new Set(), on: P.every(([a, sg, b]) => sg * (v[a] - b) <= 0) })); q.vs.push(v); return q; }); e.forEach((q, i) => q.near.add(e[(i + 1) % 3]).add(e[(i + 2) % 3])); }
    for (let i = 0; i < times; i++) for (const [q, n] of [...at.values()].filter((q) => q.on).map((q) => [q, [0, 1, 2].map((a) => { let m = 0; for (const o of q.near) m += o.p[a]; return lerp(q.p[a], m / q.near.size, 0.5); })])) q.p = n;
    for (const q of at.values()) if (q.on) for (const v of q.vs) for (let a = 0; a < 3; a++) v[a] = q.p[a]; return this;
  }
  // f adds things measured on the arms as they came; they are drawn out with the arm
  onArm(f) { const n = this.parts.length; f(this); for (const p of this.parts.slice(n)) for (const t of p.tris) for (const v of t) v[0] = this.ax(v[0]); return this; }
  each(f) { const seen = new Set(); for (const p of this.parts) for (const t of p.tris) for (const v of t) if (!seen.has(v)) { seen.add(v); f(v, p); } }
}
const geo = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), Q().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)));
const cube = (w, h, d, ...r) => geo(new THREE.BoxGeometry(w, h, d), ...r), ball = (r, d, ...a) => geo(new THREE.IcosahedronGeometry(r, d), ...a), tube = (r0, r1, h, n, ...a) => geo(new THREE.CylinderGeometry(r0, r1, h, n, 1), ...a);
const skin2 = (rows, n, f, flip) => { const p = []; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const A = f(i / n, j), B = f((i + 1) / n, j), C = f(i / n, j + 1), D = f((i + 1) / n, j + 1); p.push(...(flip ? [...A, ...B, ...C, ...B, ...D, ...C] : [...A, ...C, ...B, ...B, ...C, ...D])); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
const loft = (rings, n = 12) => { // rings of [y, cx, cz, rx, rz], open at both ends
  if (rings[0][0] < rings[rings.length - 1][0]) rings = [...rings].reverse();
  const p = [], at = (r, i) => { const a = (i / n) * Math.PI * 2; return [r[1] + Math.sin(a) * r[3], r[0], r[2] + Math.cos(a) * r[4]]; };
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = at(rings[j], i), b = at(rings[j], i + 1), c = at(rings[j + 1], i), d = at(rings[j + 1], i + 1); p.push(...a, ...c, ...b, ...b, ...c, ...d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
};
// small tailoring jobs used by more than one person
const belt = (k, y, leather, buckle, big = 1) => { // the buckle lies on the belt itself, leaning a little if the belt does
  k.shell('body|legs', { x: [-0.24, 0.24], y: [y, y + 0.036] }, 0.009, leather, 'leather'); const at = (h) => k.front(y + h, 0, 'body/shell'), z = at(0.018), lean = clamp(Math.atan2(at(0.03) - at(0.006), 0.024), 0, 0.14);
  return k.solid(cube(0.05 * big, 0.042 * big, 0.02, 0, y + 0.018, z, lean), 'Hips', buckle, 'metal').solid(cube(0.026 * big, 0.02 * big, 0.0245, 0, y + 0.018, z, lean), 'Hips', leather, 'leather'); };
const buttons = (k, ys, color, kind = 'plaster', x = 0) => { for (const y of ys) k.solid(geo(new THREE.CylinderGeometry(0.0075, 0.0075, 0.006, 6), x, y, k.front(y, x) + 0.004, Math.PI / 2), y > 1.27 ? 'Chest' : y > 1.16 ? 'Torso' : 'Abdomen', color, kind); return k; };
const stitch = (k, sel, x0, x1, y0, y1, color, off = 0.0075) => k.shell(sel, { x: [x0, x1], y: [y0, y0 + 0.004], z: [0.06, I] }, off, color).shell(sel, { x: [x0, x0 + 0.004], y: [y0, y1], z: [0.06, I] }, off, color).shell(sel, { x: [x1 - 0.004, x1], y: [y0, y1], z: [0.06, I] }, off, color);
const pocket = (k, sel, x, y, w, h, color, kind, thread) => { k.shell(sel, { x: [x - w / 2, x + w / 2], y: [y - h, y], z: [0.05, I] }, 0.006, color, kind); return thread ? stitch(k, sel, x - w / 2 + 0.005, x + w / 2 - 0.005, y - h + 0.005, y - 0.003, thread, 0.0078) : k; };
const scarf = (k, color, y = 1.492) => { // a bandana: rolled round the neck, its corner lying on the chest in soft folds
  const d = y - 1.492, w = [['Neck', 0.4], ['Chest', 0.6]], tint = new THREE.Color(color), F = []; for (let j = 0; j <= 5; j++) F.push([-1, -0.5, 0, 0.5, 1].map((u) => { const x = u * 0.088 * (1 - j / 5) ** 0.75, Y1 = 1.532 + d - (j / 5) * 0.128 - Math.abs(u) * 0.006; return [x, Y1, Math.max(k.front(Y1, x), j ? 0 : 0.1) + 0.0125 + (j < 5 ? 0.005 * Math.cos(u * 6 + j) : 0)]; }));
  k.solid(loft([[1.504 + d, 0, 0.036, 0.09, 0.08], [1.522 + d, 0, 0.037, 0.09, 0.083], [1.543 + d, 0, 0.037, 0.07, 0.069], [1.556 + d, 0, 0.037, 0.056, 0.056]], 13), w, color);
  k.solid(skin2(5, 4, (u, j) => F[j][Math.round(u * 4)]), [['Neck', 0.12], ['Chest', 0.88]], color); return k.solid(ball(0.016, 1, 0, 1.522 + d, 0.036 + 0.088, 0.3, 0, 0, 1.25, 0.9, 0.8), w, tint.multiplyScalar(0.9)); };
// one tapering limb from the elbow to the hand: the rigs pinch the wrist and step the glove
const taper = (k, lady) => { const T = lady ? [[0.33, 0.034], [0.42, 0.032], [0.5, 0.0265], [0.56, 0.0235], [0.62, 0.024]] : [[0.33, 0.045], [0.4, 0.045], [0.47, 0.0385], [0.54, 0.0315], [0.62, 0.031]]; const gl = k.parts.some((p) => p.kind === 'leather' && p.part === 'body' && p.tris.some((t) => Math.abs(t[0][0]) > 0.6)); if (gl) k.cut('body/Skin', { x: [k.ax(0.511), k.ax(0.64)] }).cut('body/Skin', { x: [-k.ax(0.64), -k.ax(0.511)] }); k.each((v, p) => {
  const x = k.old(Math.abs(v[0])); if (x < 0.33 || x > 0.62 || v[1] < 1.36 || !/skin|leather/.test(p.kind) || p.mat === 'cuff' || p.part !== 'body') return; let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const R = lerp(T[i][1], T[i + 1][1], (x - T[i][0]) / (T[i + 1][0] - T[i][0])) + (p.kind === 'leather' ? (x < 0.59 ? -0.003 : 0.002) : 0), w = step(0.33, 0.37, x) * (1 - step(0.585, 0.62, x)), z0 = lerp(0.057, 0.086, clamp((x - 0.334) / 0.234, 0, 1)), y = v[1] - 1.432, z = v[2] - z0, r = Math.hypot(y, z) || 1e-6, r1 = r > R ? R + (r - R) * 0.12 : Math.max(r, R * 0.9), m = lerp(1, r1 / r, w); v[1] = 1.432 + y * m; v[2] = z0 + z * m; }); };
const shades = (k, color, tone) => { for (const s of [1, -1]) k.solid(geo(new THREE.TorusGeometry(0.0235, 0.0028, 4, 12), s * 0.044, 1.688, 0.166, 0, s * 0.24, 0), 'Head', color, 'metal', { part: 'head' }).solid(cube(0.003, 0.004, 0.105, s * 0.0925, 1.692, 0.105, 0, -s * 0.16, 0), 'Head', color, 'metal', { part: 'head' }); for (const s of [1, -1]) k.solid(cube(0.032, 0.004, 0.004, s * 0.0795, 1.692, 0.157, 0, s * 0.3, 0), 'Head', color, 'metal', { part: 'head' }); return k.solid(cube(0.036, 0.004, 0.004, 0, 1.692, 0.176), 'Head', color, 'metal', { part: 'head' }); };
// A cowboy hat, brim level just above the ears: brim curled up at the sides and dipped front and back, crown creased and pinched.
const HAT = { y: 1.752, z: 0.036, rx: 0.103, rz: 0.13 };
export const cowboy = (k, color, band, kind = 'felt', big = 1) => {
  if (k.hatless) return k; const H = HAT, hump = (x, w) => Math.exp(-((x / w) ** 2)), at = (x, y, z) => [x * big, H.y + y, H.z + z * big];
  const brim = (low) => (u, j) => { const a = u * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), t = [0, 0.3, 0.68, 1][j], out = t * 0.083, side = Math.abs(s) ** 3; return at(s * (H.rx + out * (1 - 0.3 * side * t)), 0.004 + side * 0.074 * t ** 1.7 - c * c * 0.02 * t * t - (low ? 0.007 * (1 - 0.45 * t) : 0), c * (H.rz + out * (c > 0 ? 1.02 : 0.95))); };
  const R = [[0, 1], [0.042, 0.97], [0.082, 0.91], [0.106, 0.8], [0.112, 0.62], [0.11, 0.3], [0.11, 0.001]], crown = (u, j) => {
    const a = u * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), [y, r] = R[j], up = y / 0.112, pinch = hump(Math.atan2(Math.abs(s), c) - 0.62, 0.42) * up, x = s * r * H.rx * (1 - 0.34 * pinch) * (1 - 0.12 * up * Math.max(0, c)), z = c * r * H.rz * (1 - 0.04 * up); return at(x, y * (1 + 0.1 * c * r) - (j > 2 ? 0.034 * hump(x, 0.03) * (0.5 + 0.5 * r) : 0) - 0.012 * pinch, z); };
  const tape = (u, j) => { const a = u * Math.PI * 2; return at(Math.sin(a) * (H.rx + [0.003, 0.0035, 0.0015][j]), [0.004, 0.026, 0.028][j], Math.cos(a) * (H.rz + [0.003, 0.003, 0.001][j])); }, put = (g, c) => k.solid(g, 'Head', c, kind, { part: 'head', mat: 'hat' });
  for (const p of k.pick('head/Eyebrows|Skin|Hair')) { p.tris = p.tris.filter((t) => !t.every((v) => v[1] > 1.79)); for (const t of p.tris) for (const v of t) if (v[1] > 1.74) { v[0] *= 0.93; v[2] = H.z + (v[2] - H.z) * 0.93; } } // nothing of the head can poke through the crown
  put(skin2(3, 22, brim(false)), color); put(skin2(3, 22, brim(true), true), color); put(skin2(1, 22, (u, j) => brim(!!j)(u, 3)), color); put(skin2(6, 18, crown, true), color); put(skin2(2, 18, tape, true), band);
  return put(cube(0.006, 0.018, 0.026, ...at(H.rx + 0.005, 0.016, 0)), band);
};
const cap = (k, color, y = 1.752) => k.solid(geo(new THREE.SphereGeometry(0.112, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, y, 0.034, -0.06, 0, 0, 1, 0.98, 1.13), 'Head', color, 'cotton', { part: 'head' }).solid(cube(0.15, 0.012, 0.1, 0, y + 0.004, 0.185, 0.16), 'Head', color, 'cotton', { part: 'head' });
const plaster = (k) => { // a cast from the elbow to the knuckles, signed by people who should know better
  const w = (x) => { const t = step(0.545, 0.6, -x); return [['LowerArm.R', 1 - t], ['Wrist.R', t]]; }, zc = (x) => lerp(0.06, 0.087, clamp((-x - 0.334) / 0.234, 0, 1));
  k.solid(geo(loft([[-0.105, 0, zc(-0.385), 0.05, 0.05], [-0.105, 0, zc(-0.385), 0.066, 0.064], [-0.04, 0, zc(-0.45), 0.063, 0.061], [0.03, 0, zc(-0.52), 0.056, 0.053], [0.085, 0, zc(-0.575), 0.045, 0.05], [0.14, 0, 0.082, 0.034, 0.052], [0.14, 0, 0.082, 0.021, 0.04]], 10), -0.49, 1.4325, 0, 0, 0, Math.PI / 2), w, '#efe9dc', 'plaster', { mat: 'cast' });
  const ink = ['#a63d2f', '#2f4f78', '#2b1d16', '#6d8a4a'];
  [[-0.41, 0.3, 0.5], [-0.42, -0.2, -0.6], [-0.445, 0.5, 0.9], [-0.455, 0, 0], [-0.47, 0.4, -0.8], [-0.485, -0.3, 0.7], [-0.5, 0.2, -0.3], [-0.43, 1.2, 0.3], [-0.46, 1.5, -0.5], [-0.49, 1.1, 1], [-0.44, -1.2, 0.4], [-0.475, -1.4, -0.7]].forEach(([x, a, r], i) => { const R = lerp(0.0655, 0.0575, clamp((-x - 0.4) / 0.1, 0, 1)); k.solid(geo(new THREE.BoxGeometry(0.026, 0.0035, 0.0045), 0, 0, 0, 0, r * 0.8, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(a).setPosition(x, 1.4325 + Math.cos(a) * R, zc(x) + Math.sin(a) * R)), 'LowerArm.R', ink[i % 4], 'plaster', { mat: 'ink' }); });
};
const bun = (k, color, y = 1.735, z = -0.085, r = 0.052) => k.cut('head/Red', { z: [-I, -0.078] }).solid(ball(r, 1, 0, y, z, 0.2, 0.3, 0, 1.08, 0.95, 0.95), 'Head', color, 'hair', { part: 'head' }).solid(geo(new THREE.TorusGeometry(r * 0.62, 0.008, 4, 9), 0, y - 0.004, z + r * 0.75, 0.1, 0, 0), 'Head', '#e0a93b', 'cotton', { part: 'head' });
const hoops = (k, color = '#d6b25a') => { for (const s of [1, -1]) k.solid(geo(new THREE.TorusGeometry(0.014, 0.0026, 4, 10), s * 0.097, 1.648, 0.03, 0, Math.PI / 2, 0), 'Head', color, 'metal', { part: 'head' }); return k; };
const braces = (k, color, kind = 'cotton') => { for (const s of [1, -1]) k.shell('body', { x: s > 0 ? [0.066, 0.096] : [-0.096, -0.066], y: [1.0, 1.56] }, 0.007, color, kind); return k; };
const sleeves = (k, color, to = 0.5) => { for (const s of [1, -1]) k.dye('body/Skin', { x: s > 0 ? [0.14, k.ax(to)] : [-k.ax(to), -0.14], y: [1.3, 1.6] }, color, 'cotton'); return k; };
const beard = (k, color, long = 0) => k.shell('head/Skin', { x: [-0.095, 0.095], y: [1.545, 1.622], z: [0.052, I] }, 0.015 + long, color, 'hair', { part: 'head', mat: 'beard', off2: 0.006 }).shell('head/Skin', { x: [0.066, 0.12], y: [1.615, 1.682], z: [0.064, 0.1] }, 0.005, color, 'hair', { part: 'head' }).shell('head/Skin', { x: [-0.12, -0.066], y: [1.615, 1.682], z: [0.064, 0.1] }, 0.005, color, 'hair', { part: 'head' });

// ---------- looks ----------
const SKIN = { Skin: '#d8a27a', Skin_Darker: '#c48f66', Eyebrows: '#3a2418', Eye: '#1d1310', Hair: '#4a2a19' };
export const OUTFITS = {
  farmer: { name: 'Work clothes', file: 'farmer', price: 0, note: 'Honest denim. No surprises.', paint: { LightBlue: '#3e5c76', Brown: '#8a5a34', Brown2: '#5b3a24', Beige: '#dcc79c', Red: '#a63d2f' }, mod: {},
    trim: (k) => { k.dye('body/Brown', { x: [-k.ax(0.5), k.ax(0.5)] }, '#b8483a', 'cotton'); scarf(k, '#2f7468'); pocket(k, 'body/LightBlue', 0, 1.29, 0.13, 0.1, '#466683', 'denim', '#d9b877'); k.shell('body/LightBlue', { x: [-0.12, 0.12], y: [1.366, 1.37], z: [0.08, I] }, 0.004, '#d9b877'); for (const s of [1, -1]) k.solid(geo(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 8), s * 0.083, 1.375, k.front(1.375, s * 0.083) + 0.006, Math.PI / 2 - 0.2), 'Chest', '#c99a45', 'metal'); k.shell('legs', { y: [0.13, 0.195] }, 0.007, '#6d8aa3', 'denim'); } },
  casual: { name: 'Date-night shirt', file: 'casual', price: 80, note: 'Light and quick, sits tight. Falls hurt 15% more.', paint: { White: '#f3e2c0', LightBlue: '#35506a', Red_Dark: '#a63d2f', LightBrown: '#d8c094' }, mod: { lean: 1.08, leanLag: 0.6, hold: 1.14, armour: -0.15 },
    trim: (k) => { k.shell('body/LightBrown', { x: [-0.016, 0.016], y: [1.0, 1.49], z: [0.06, I] }, 0.004, '#e6d3ac').shell('body/LightBrown', { x: [-0.32, 0.32], y: [1.4, 1.44], z: [-I, I] }, 0.0, '#d8c094'); buttons(k, [1.08, 1.17, 1.26, 1.35, 1.43], '#7a4a2a', 'leather'); pocket(k, 'body/LightBrown', 0.072, 1.37, 0.07, 0.075, '#cdb283', 'cotton', '#a63d2f'); belt(k, 1.0, '#5b3a24', '#d6b25a'); } },
  suit: { name: 'Lucky suit', file: 'suit', price: 260, note: 'Pays 40% more. Slippery trousers.', paint: { Suit: '#3b3f4a', Black: '#2a2220', White: '#f3e2c0', Tie: '#a63d2f' }, mod: { hold: 0.86, pay: 1.4 },
    trim: (k) => { buttons(k, [1.13, 1.21], '#1d1a1c', 'leather', 0.012); k.shell('body/Suit', { x: [0.075, 0.125], y: [1.335, 1.343], z: [0.05, I] }, 0.005, '#2c2f38', 'suit').solid(cube(0.034, 0.03, 0.006, 0.1, 1.352, k.front(1.35, 0.1) + 0.004, -0.15, 0.3, 0.3), 'Chest', '#e0a93b'); belt(k, 0.998, '#2a1c16', '#d6b25a', 0.8); } },
  swat: { name: 'Riot gear', file: 'swat', price: 420, helmet: true, note: 'Halves the damage. Slow to lean.', paint: { Swat: '#4c5a4a', Swat_Black: '#2f2f2c', Visor: '#1b2226' }, mod: { armour: 0.55, leanLag: 1.5, lean: 0.92 }, glove: { color: '#2b2b27', plate: '#46523f', tuck: 1 } },
  astronaut: { name: 'Moon suit', file: 'astronaut', price: 700, helmet: true, note: 'Floats over the bumps. Turns like a fridge.', paint: { SciFi_Light: '#efe6d2', SciFi_Light_Accent: '#c8622e', SciFi_Main: '#59636b', SciFi_MainDark: '#30363b', Grey: '#77706a' }, mod: { force: 0.6, leanLag: 1.9, armour: 0.3, armKick: 0.7 }, glove: { fat: 3.6, plate: '#efe6d2', tuck: 1 } },
};
export const painter = (...maps) => (name, mat) => { for (const m of maps) if (m[name]) { mat.color.set(m[name]); return; } };

// Everybody else. body / legs / feet / head name the rig each piece comes from, so ten townspeople are ten people.
const WADE = { worn: 1, head: 'farmer', drop: /^$/, brow: '#3a2418', iris: '#6b4426', lip: '#9a5a48', stubble: 0.5 };
const MAN = { brow: '#2f1d14', iris: '#5b3a20', lip: '#9a5a48', stubble: 0.35 }, LADY = { lady: 1, brow: '#4a2a19', iris: '#5b3a20', lip: '#b0503f', lash: 0.8 };
const REDHEAD = { file: 'woman', mouthY: 1.6165, headKinds: { Red: 'hair' } }, BLONDE = { file: ['lady1', 'woman'], mouthY: 1.6165 };
export const CAST = {
  woman: { worn: 1, lady: 1, file: 'woman', paint: { Skin: '#eab995', Red: '#8e3a22', Brown: '#3a2418', LimeGreen: '#7c8b5a', Gold: '#8a5a34' }, brow: '#7a2f1c', iris: '#4f7a4a', lip: '#b8493c', lash: 1, headKinds: { Red: 'hair' }, dress: '#7c8b5a', hem: '#eadcb8', mouthY: 1.6165, trim: (k) => { k.melt('body', { y: [1.2, 1.34], z: [0.06, I] }, 3); k.pick('feet/Red').forEach((p) => { p.kind = 'leather'; p.color.set('#8a4a30'); }); k.pick('body/Gold').forEach((p) => (p.kind = 'leather')); k.solid(cube(0.034, 0.03, 0.01, 0, 1.18, k.front(1.18) + 0.005), 'Torso', '#d6b25a', 'metal'); buttons(k, [1.25, 1.295, 1.34], '#eadcb8'); } },
  // the rival: tall, spotless, moustache, a buckle you can see from the car park
  colt: { worn: 1, ...MAN, file: ['adventurer', 'casual'], legs: 'casual', feet: ['worker', 'suit'], head: ['worker', 'farmer'], drop: /head\/(Worker_Yellow|Beige|Red)/, h: 1.07, wide: 1.07, headShape: [1.03, 1.05, 1.02], brow: '#17100c', browSize: 1.25, iris: '#3f7fae', stubble: 0.55,
    paint: { Skin: '#cb8f62', Green: '#f4eee0', LightGreen: '#f4eee0', LightBrown: '#f4eee0', LightBlue: '#2a2d36', Black: '#1a1513', Grey: '#231c19', Eyebrows: '#17100c', Moustache: '#17100c' },
    trim: (k) => { k.cut('head/Eyebrows|Skin', { y: [1.785, I] }); cowboy(k, '#25211f', '#d8d2c4'); belt(k, 1.0, '#231712', '#e6bd55', 1.75); k.dye('body/Green|LightGreen|LightBrown', { x: [-0.196, 0.196], y: [1.395, 1.6] }, '#23262e', 'cotton'); buttons(k, [1.09, 1.17, 1.25, 1.33], '#d8d2c4', 'metal'); k.solid(loft([[1.47, 0, 0.055, 0.1, 0.09], [1.5, 0, 0.05, 0.088, 0.078], [1.53, 0, 0.046, 0.066, 0.066]], 10), [['Neck', 0.45], ['Chest', 0.55]], '#a63d2f'); } },
  // has opened that gate since before the bull was born
  gateman: { worn: 1, ...MAN, file: ['worker', 'farmer'], drop: /head\/(Worker_Yellow|Beige|Red)/, h: 0.97, wide: 1.13, belly: 0.05, headShape: [1.05, 0.97, 1], brow: '#d3ccbf', browSize: 1.5, iris: '#5f7d92', blush: 1.9, stubble: 0,
    paint: { Skin: '#c98a63', LightBrown: '#8396a3', Worker_Vest: '#6b4d35', Worker_Yellow: '#58402c', Brown: '#6f6250', Brown2: '#4d3b2a', Black: '#3b2a20', Grey: '#5b3a24', Eyebrows: '#cfc8ba', Moustache: '#e2dccf' }, kinds: { Worker_Vest: 'leather', Worker_Yellow: 'leather', Brown: 'canvas', Brown2: 'canvas' },
    trim: (k) => { k.cut('head/Eyebrows|Skin', { y: [1.785, I] }); cowboy(k, '#b08d55', '#4d3b2a', 'straw'); beard(k, '#ded7c9'); belt(k, 0.998, '#3b2a20', '#9a8f7d'); } },
  clown: { worn: 1, ...MAN, file: ['hoodie', 'casual'], h: 1, wide: 1.14, belly: 0.03, limb: 1.13, glove: { fat: 4, tuck: 1 }, brow: '#c8421f', browSize: 1.5, iris: '#3f7fae', lip: '#c1271d', lips: 2, mouthW: 1.35, blush: 0, stubble: 0, lid: '#7fb0dc',
    paint: { 'head/Skin': '#f5ebe0', Skin: '#d8a27a', 'body/Purple': '#e8b23a', 'feet/Purple': '#a63d2f', LightBrown: '#e8b23a', LightBlue: '#3b6f95', Hair: '#e2601c', Eyebrows: '#e2601c', White: '#f3e2c0' }, kinds: { 'body/Purple': 'cotton', 'feet/Purple': 'leather', White: 'leather' },
    trim: (k) => {
      for (const s of [1, -1]) { k.dye('body/Skin', { x: s > 0 ? [k.ax(0.5), 1.2] : [-1.2, -k.ax(0.5)] }, '#f3ece0', 'cotton'); k.solid(geo(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 10), s * 0.061, 1.65, k.front(1.65, s * 0.061, 'head/Skin') + 0.0015, Math.PI / 2, 0, -s * 0.5), 'Head', '#d8493a', 'cotton', { part: 'head' }); }
      for (let i = 0; i < 6; i++) k.dye('legs/Skin', { y: [0.13 + i * 0.07, 0.165 + i * 0.07] }, '#c8421f', 'cotton'); k.dye('legs/Skin', { y: [0, 0.56] }, '#f3ece0', 'cotton'); braces(k, '#c1271d'); for (const s of [1, -1]) k.solid(ball(0.024, 0, s * 0.08, 1.09, k.front(1.09, s * 0.08) + 0.012), 'Abdomen', '#f3ece0', 'plaster');
      k.solid(ball(0.026, 1, 0, 1.657, 0.183), 'Head', '#d42a1e', 'cotton', { part: 'head' });
      if (!k.hatless) k.solid(tube(0.055, 0.06, 0.085, 9, 0.035, 1.885, 0.03, 0, 0, -0.22), 'Head', '#3b6f95', 'felt', { part: 'head' }).solid(tube(0.1, 0.1, 0.01, 11, 0.027, 1.845, 0.03, 0, 0, -0.22), 'Head', '#3b6f95', 'felt', { part: 'head' }).solid(tube(0.0615, 0.0625, 0.02, 9, 0.0285, 1.858, 0.03, 0, 0, -0.22), 'Head', '#e8b23a', 'cotton', { part: 'head' });
    } },
  doc: { worn: 1, ...MAN, file: 'suit', h: 1.01, wide: 0.98, headShape: [0.97, 1.03, 1], brow: '#8d867b', iris: '#4d6a58', stubble: 0.1, paint: { Skin: '#e0b08c', 'body/Suit': '#f1eee6', 'legs/Suit': '#59616b', Black: '#4a3226', White: '#a9c2cc', Tie: '#2f6f6b', Hair: '#a39c90', Eyebrows: '#8d867b' }, kinds: { 'body/Suit': 'cotton' },
    trim: (k) => { shades(k, '#2a2422'); buttons(k, [1.06, 1.14, 1.22], '#c9c2b2'); pocket(k, 'body/Suit', 0.098, 1.352, 0.07, 0.07, '#e6e1d6', 'cotton', '#c9c2b2'); for (const [x, c] of [[0.083, '#a63d2f'], [0.098, '#2f4f78']]) k.solid(tube(0.0042, 0.0042, 0.05, 6, x, 1.36, k.front(1.35, x) + 0.012), 'Chest', c, 'plaster');
      k.solid(loft([[1.03, 0, 0.05, 0.166, 0.122], [0.9, 0, 0.05, 0.198, 0.152], [0.76, 0, 0.05, 0.212, 0.17], [0.62, 0, 0.05, 0.22, 0.184], [0.62, 0, 0.05, 0.212, 0.176], [0.95, 0, 0.05, 0.18, 0.135]], 16), (x, y) => { const d = step(1.0, 0.75, y) * 0 + clamp((1.0 - y) / 0.3, 0, 1) * 0.55, l = clamp(0.5 + x * 4, 0, 1); return [['Hips', 1 - d], ['UpperLeg.L', d * l], ['UpperLeg.R', d * (1 - l)]]; }, '#f1eee6');
      k.solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.055, 1.31], [0.075, 1.38], [0.08, 1.45], [0.074, 1.5], 0, 0, 0, [-0.074, 1.5], [-0.08, 1.45], [-0.072, 1.37], [-0.052, 1.29]].map((q, i) => (q ? V(q[0], q[1], k.front(q[1], q[0]) + 0.012) : [V(0.07, 1.553, 0.03), V(0, 1.558, -0.028), V(-0.07, 1.553, 0.03)][i - 4]))), 30, 0.0065, 5), [['Chest', 0.85], ['Neck', 0.15]], '#2f3336', 'leather'); k.solid(geo(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 9), -0.052, 1.278, k.front(1.278, -0.052) + 0.008, Math.PI / 2), 'Chest', '#c9ccce', 'metal'); } },
  // townspeople: five women, five men, nobody the same height
  folk0: { ...LADY, ...BLONDE, h: 1.01, paint: { Skin: '#efc3a0', White: '#b8483a', Orange: '#4a6580', Grey: '#7a4a2a', Hair_Blond: '#d9b265', Hair_Brown: '#a67c42' }, kinds: { Orange: 'denim' }, brow: '#a67c42', iris: '#4b86a8', trim: (k) => { belt(k, 1.1, '#5b3a24', '#d6b25a', 0.8); k.shell('body/White', { x: [-0.3, 0.3], y: [1.235, 1.262] }, 0.003, '#f3e2c0').shell('body/White', { x: [-0.3, 0.3], y: [1.3, 1.327] }, 0.003, '#f3e2c0').shell('body/White', { x: [-0.3, 0.3], y: [1.17, 1.197] }, 0.003, '#f3e2c0'); } },
  folk1: { ...LADY, ...REDHEAD, h: 1.05, wide: 1.02, paint: { Skin: '#8a5534', 'head/Red': '#1f1613', 'feet/Red': '#e0a93b', Brown: '#1f1613', LimeGreen: '#e0a93b', Gold: '#7a3b22' }, brow: '#1a120f', iris: '#3a2114', lip: '#8f3a34', dress: '#e0a93b', hem: '#a63d2f', trim: (k) => { bun(k, '#1f1613', 1.775, -0.07, 0.062); hoops(k); } },
  folk2: { ...LADY, ...REDHEAD, h: 0.93, wide: 1.17, belly: 0.03, headShape: [1.06, 0.97, 1.02], paint: { Skin: '#e6b698', 'head/Red': '#c9c4ba', 'feet/Red': '#4a3a3c', Brown: '#8d867b', LimeGreen: '#8a5a78', Gold: '#5b3a4c' }, brow: '#a19a8e', iris: '#6a7f8c', lash: 0.3, blush: 1.6, lip: '#a85a55', dress: '#8a5a78', hem: '#d8c6d2', hemY: 0.55, trim: (k) => { bun(k, '#c9c4ba', 1.7, -0.09, 0.05); shades(k, '#8a5a34'); sleeves(k, '#d8cbb0', 0.52); k.shell('body/LimeGreen', { x: [-0.3, 0.3], y: [1.3, 1.6] }, 0.006, '#d8cbb0'); } },
  folk3: { ...LADY, ...BLONDE, legs: 'woman', feet: 'woman', h: 0.98, paint: { Skin: '#cf976c', White: '#f1e6cf', LimeGreen: '#a8472f', Hair_Blond: '#4d2c1b', Hair_Brown: '#3a2114', 'feet/Red': '#6b4426' }, brow: '#3a2114', iris: '#6b4a26', dress: '#a8472f', hem: '#e0a93b', trim: (k) => { belt(k, 1.115, '#5b3a24', '#d6b25a', 0.7); if (!k.hatless) k.solid(tube(0.105, 0.128, 0.1, 12, 0, 1.838, 0.025, -0.08), 'Head', '#d9bd7a', 'straw', { part: 'head' }).solid(tube(0.225, 0.24, 0.012, 14, 0, 1.79, 0.028, -0.08), 'Head', '#d9bd7a', 'straw', { part: 'head' }).solid(tube(0.1285, 0.131, 0.026, 12, 0, 1.809, 0.027, -0.08), 'Head', '#a8472f', 'cotton', { part: 'head' }); } },
  folk4: { ...LADY, ...BLONDE, head: 'woman', headKinds: { Red: 'hair' }, h: 1.07, wide: 0.96, paint: { Skin: '#6b4029', White: '#2f7d7a', Orange: '#d9c7a0', Grey: '#a63d2f', 'head/Red': '#2b1a14', Brown: '#1a120f' }, kinds: { Orange: 'canvas' }, brow: '#17100d', iris: '#2f1b12', lip: '#7e3330', trim: (k) => { hoops(k); scarf(k, '#e0a93b', 1.5); belt(k, 1.1, '#a63d2f', '#d6b25a', 0.8); } },
  folk5: { ...MAN, file: ['punk', 'casual'], h: 1.0, wide: 0.93, paint: { Skin: '#e8bd9c', Red: '#2f8f7a', Red_Dark: '#3b5a50', Black: '#2a2526', White: '#d9d2c4', LightBlue: '#3a4a5c' }, kinds: { 'body/Black': 'leather' }, headKinds: { Red: 'hair', Red_Dark: 'hair' }, brow: '#2c463e', iris: '#4f7a4a', stubble: 0.15 },
  folk6: { ...MAN, file: 'casual', head: ['king', 'suit'], feet: 'suit', drop: /head\/Gold/, h: 0.94, wide: 1.1, belly: 0.06, paint: { Skin: '#dba27f', Hair_White: '#e4dfd3', Hair: '#e4dfd3', LightBrown: '#7f93a8', LightBlue: '#6a5540', Black: '#3b2a20' }, kinds: { LightBlue: 'canvas' }, brow: '#e4dfd3', browSize: 1.4, iris: '#5f7d92', blush: 1.7, stubble: 0, trim: (k) => { braces(k, '#8e3a22', 'leather'); buttons(k, [1.09, 1.18, 1.27, 1.36], '#e6dcc4'); belt(k, 0.998, '#4d3222', '#a99a7d', 0.9); } },
  folk7: { ...MAN, file: ['adventurer', 'casual'], legs: ['worker', 'casual'], feet: ['worker', 'suit'], h: 1.07, wide: 1.2, belly: 0.05, headShape: [1.07, 1, 1.03], paint: { Skin: '#d79a72', Hair: '#a24f22', Eyebrows: '#8a3f1a', Green: '#3f5f52', LightGreen: '#c9a25a', LightBrown: '#3f5f52', Brown: '#4a5c70', Brown2: '#3a4858', Black: '#3b2a20', Grey: '#5b3a24' }, kinds: { Brown: 'denim', Brown2: 'denim' }, brow: '#8a3f1a', browSize: 1.35, iris: '#5b7a48', blush: 1.4, stubble: 0 },
  folk8: { ...MAN, file: ['hoodie', 'casual'], h: 0.89, wide: 0.9, headShape: [1.07, 1.02, 1.05], paint: { Skin: '#7a4a2e', Purple: '#c8622e', 'feet/Purple': '#f3e2c0', Hair: '#1b1311', Eyebrows: '#1b1311', LightBlue: '#59606a' }, kinds: { Purple: 'cotton', 'feet/Purple': 'canvas' }, brow: '#17100d', iris: '#2f1b12', lip: '#7a4036', stubble: 0 },
  folk9: { ...MAN, file: ['beach', 'casual'], head: ['worker', 'farmer'], feet: ['hoodie', 'casual'], drop: /head\/(Worker_Yellow|Beige|Red)/, h: 1.03, wide: 1.13, belly: 0.09, paint: { Skin: '#e39a78', Red_Dark: '#3f6f8a', LightBrown: '#f1e6cf', White: '#f3e2c0', Purple: '#7a5a3c', Eyebrows: '#c49a50', Moustache: '#c49a50', Hair: '#c49a50' }, kinds: { Purple: 'canvas' }, brow: '#c49a50', browSize: 1.2, iris: '#4b86a8', blush: 2, trim: (k) => { if (!k.hatless) cap(k, '#a63d2f'); } },
};

export const files = {};
export async function loadAll(onProgress) {
  const must = ['bull', 'farmer', 'casual', 'suit', 'swat', 'astronaut', 'woman'], extra = ['worker', 'punk', 'king', 'adventurer', 'hoodie', 'beach', 'lady1'], names = [...must, ...extra]; let done = 0;
  const skins = ['leather', 'metal'].map((k) => tile(k)); // photo tiles arrive late and draw black until they do
  await Promise.all(names.map(async (n) => { try { files[n] = await loadGLB(`models/${n}.glb`); if (n !== 'bull') lengthen(files[n]); } catch (e) { if (must.includes(n)) throw e; } onProgress?.(++done / names.length); }));
  for (let i = 0; i < 40 && !skins.every((t) => t.image); i++) await new Promise((r) => setTimeout(r, 50));
}

// ---------- faces ----------
// The rigs come with painted-on eyes. This cuts two sockets in the head, sets eyeballs behind them and stretches real lids
// over the balls, then adds brows and a mouth. Everything sits on the head's own surface.
const MOODS = { // smile, mouth open, brow height, brow slant (+ = cross), eye opening, lower lid up, teeth, smirk
  calm: [0.45, 0, 0.1, -0.08, 0.92, 0.1, 0, 0], happy: [1, 0.5, 0.45, -0.15, 0.9, 0.5, 0.6, 0], awe: [0.55, 0.75, 1.2, -0.28, 1.2, 0, 0.3, 0], fond: [0.9, 0, 0.35, -0.32, 0.8, 0.4, 0, 0], worry: [-0.5, 0.16, 0.7, -0.8, 1.06, 0, 0.4, 0],
  grit: [-0.12, 0.5, -0.55, 0.62, 0.74, 0.55, 1, 0], scream: [-0.2, 1.7, 0.9, -0.4, 1.24, 0, 0.45, 0], sad: [-0.9, 0, 0.35, -0.9, 0.74, 0.15, 0, 0], shock: [-0.05, 1.2, 1.4, -0.2, 1.3, 0, 0.15, 0],
  smug: [0.6, 0, 0.3, 0.12, 0.62, 0.35, 0, 1], out: [-0.25, 0.24, 0.05, -0.12, 0, 0, 0, 0], flat: [-0.1, 0, 0, 0.02, 0.78, 0.1, 0, 0], wry: [0.35, 0, 0.45, 0.1, 0.82, 0.2, 0, 0.75],
};
const EYE = { x: 0.0445, y: 1.688, a: 0.0204, up: 0.0108, lo: 0.0074, x0: 0.0145, x1: 0.0745, y0: 1.664, y1: 1.7125, R: 0.036, tilt: 0.25, n: 24 };
class Relief { // height of the face at (x, y), read off the triangles once
  constructor(tris) {
    const n = (this.n = 121), m = (this.m = 141); this.g = new Float32Array(n * m).fill(-1);
    for (const [a, b, c] of tris) { if (Math.max(a[2], b[2], c[2]) < 0.03) continue; const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) + 0.12) * 500)), i1 = Math.min(n - 1, Math.ceil((Math.max(a[0], b[0], c[0]) + 0.12) * 500)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1], c[1]) - 1.5) * 500)), j1 = Math.min(m - 1, Math.ceil((Math.max(a[1], b[1], c[1]) - 1.5) * 500));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i / 500 - 0.12, y = j / 500 + 1.5, u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, w = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; if (u >= -1e-3 && w >= -1e-3 && u + w <= 1.001) this.g[j * n + i] = Math.max(this.g[j * n + i], u * a[2] + w * b[2] + (1 - u - w) * c[2]); } }
  }
  soft() { if (this.smooth) return this.smooth; const { n, m, g } = this, o = Object.create(this), q = (o.g = g.slice()); for (let t = 0; t < 2; t++) { const s = q.slice(); for (let j = 3; j < m - 3; j++) for (let i = 3; i < n - 3; i++) { let a = 0, w = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const v = s[(j + y) * n + i + x]; if (v > 0) { a += v; w++; } } if (w && s[j * n + i] > 0) q[j * n + i] = a / w; } } return (this.smooth = o); }
  at(x, y) { const { n, m, g } = this, u = clamp((x + 0.12) * 500, 0, n - 1.001), v = clamp((y - 1.5) * 500, 0, m - 1.001), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j; return lerp(lerp(g[j * n + i], g[j * n + i + 1], s), lerp(g[(j + 1) * n + i], g[(j + 1) * n + i + 1], s), t); }
}
// warm cheeks and nose, darker sockets, a hint of stubble: multiplies the skin colour
const blush = (look) => (x, y, z, out) => {
  const f = step(0.03, 0.1, z), d = (cx, cy, r) => Math.exp(-((Math.abs(x) - cx) ** 2 + (y - cy) ** 2) / (r * r)), ck = (d(0.06, 1.65, 0.026) * 0.9 + (z > 0.158 ? 0.55 : 0)) * f * (look.blush ?? 1), so = d(EYE.x, 1.697, 0.022) * f, st = (look.stubble || 0) * f * (1 - step(1.62, 1.648, y)) * step(1.53, 1.56, y), ear = Math.abs(x) > 0.098 && y > 1.6 ? 0.4 : 0, under = (1 - step(1.5, 1.575, y)) * step(1.49, 1.51, y) * f * 0.12;
  out.setRGB((1 + ck * 0.03) * (1 - so * 0.07) * (1 - st * 0.17) * (1 - under), (1 - ck * 0.17 - ear * 0.18) * (1 - so * 0.13) * (1 - st * 0.16) * (1 - under), (1 - ck * 0.19 - ear * 0.2) * (1 - so * 0.13) * (1 - st * 0.08) * (1 - under)); return out;
};
class Face {
  constructor(head, rest, scale, S, look) {
    this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; const R = S.soft();
    this.g.matrix.compose(rest.p, rest.q, rest.s).invert().multiply(new THREE.Matrix4().makeScale(scale, scale, scale)); if (look.headShape) this.g.matrix.multiply(headM(look.headShape)); head.add(this.g);
    const skin = new THREE.Color(look.paint['head/Skin'] || look.paint.Skin || SKIN.Skin), col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k), lash = look.lash || 0, E = EYE, dark = col('#241510'), lidC = skin.clone().multiply(col(look.lid || (lash ? '#e8c9bd' : '#f0ddd2'))), T = blush(look), tmp = new THREE.Color(), lip = col(look.lip), brow = col(look.brow);
    const tone = (o) => tmp.copy(skin).multiply(T(o[0], o[1], o[2], new THREE.Color())).clone();
    this.v = [...MOODS.calm]; this.to = MOODS.calm; this.lid = 1; this.look2 = { x: 0, y: 0, tx: 0, ty: 0, wait: 0 }; this.balls = []; this.rings = []; const ix = [], cs = []; let n = 0;
    // a ring is a row of points; joined rings make a strip. `still` rings never move.
    const ring = (len, f, c, join, still = false, closed = false) => { const r = { f, len, at: n, still }; this.rings.push(r); for (let i = 0; i < len; i++) cs.push(c); if (join) for (let i = 0; i < (closed ? len : len - 1); i++) { const a = n - len + i, b = n - len + ((i + 1) % len), p = n + i, q = n + ((i + 1) % len); ix.push(a, p, b, b, p, q); } n += len; };
    for (const k of [1, -1]) {
      const zc = S.at(k * E.x, E.y) - 0.0019, B = V(k * (E.x - E.R * Math.sin(E.tilt)), E.y, zc - E.R * Math.cos(E.tilt)), bz = (x, y) => B.z + Math.sqrt(Math.max(1e-6, E.R * E.R - (x - B.x) ** 2 - (y - B.y) ** 2));
      const U = [], H = []; for (let i = 0; i < E.n; i++) { const a = (i / E.n) * Math.PI * 2; U.push(Math.cos(a)); H.push(Math.sin(a)); }
      const wide = E.x1 - E.x, near = E.x - E.x0, hi = E.y1 - E.y, low = E.y - E.y0, edge = U.map((u, i) => { const w = u > 0 ? wide : near, h = H[i] >= 0 ? hi : low, t = Math.min(1 / Math.max(1e-6, Math.abs(u) / w), 1 / Math.max(1e-6, Math.abs(H[i]) / h)); return [E.x + u * t, E.y + H[i] * t]; });
      for (const [cx, cy] of [[E.x1, E.y1], [E.x0, E.y1], [E.x1, E.y0], [E.x0, E.y0]]) { let best = 0, d = 9; edge.forEach(([x, y], i) => { const q = Math.hypot(x - cx, y - cy); if (q < d) { d = q; best = i; } }); edge[best] = [cx, cy]; }
      const base = (u) => E.y + 0.0011 * u, top = (u) => base(u) + E.up * Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.3), 0.85), shut = (u) => base(u) - 0.0042 * (1 - u * u), F = this;
      const lidY = (i) => { const u = U[i], c = shut(u); return H[i] >= 0 ? lerp(c, top(u) + F.lift * (1 - u * u), F.openK) : lerp(c, base(u) - (E.lo + F.drop) * (1 - Math.abs(u) ** 2.2) * (1 - 0.5 * F.v[5]), Math.min(1, F.openK * 1.6)); };
      const ex = (u) => E.x + E.a * u, crease = (i) => [ex(U[i] * 1.13), base(U[i]) + (H[i] >= 0 ? 0.0136 : 0.0104) * H[i]];
      const put = (o, x, y, z) => { o[0] = k * x; o[1] = y; o[2] = z; }, on = (o, x, y, d, s = R) => put(o, x, y, s.at(k * x, y) + d);
      const skinAt = (f) => { const o = [0, 0, 0]; return (i) => { f(i, o); return tone(o); }; }, len = E.n, st = [true, true];
      const g0 = (i, o) => on(o, edge[i][0], edge[i][1], 0.0002, S), f0 = (i, o) => { g0(i, o); if (edge[i][0] > E.x1 - 0.002) { o[0] += k * 0.002; o[2] -= 0.0027; } }, f2 = (i, o) => { const c = crease(i); put(o, c[0], c[1], Math.max(R.at(k * c[0], c[1]) - 0.0026, bz(k * c[0], c[1]) - 0.0006)); }, f1 = (i, o) => { const a = [0, 0, 0], b = [0, 0, 0]; g0(i, a); f2(i, b); for (let c = 0; c < 3; c++) o[c] = lerp(b[c], a[c], 0.45); o[2] += H[i] > 0.2 ? 0.0011 : 0.0004; };
      ring(len, f0, skinAt(g0), false, true); ring(len, f1, skinAt(f1), true, true, true); ring(len, f2, (i) => skin.clone().multiplyScalar(H[i] > 0 ? 0.8 : 0.88), true, true, true);
      ring(len, (i, o) => { const c = crease(i), y = lidY(i), t = H[i] >= 0 ? 0.45 : 0.5, x = lerp(ex(U[i]), c[0], t), yy = lerp(y, c[1], t); put(o, x, yy, bz(k * x, yy) + 0.0017); }, () => lidC.clone(), true, false, true);
      const rim = (lift, out, z) => (i, o) => { const u = U[i], h = H[i] >= 0 ? 1 : -0.35, x = ex(u) + out * Math.max(0, u) ** 3 * (H[i] >= 0 ? 1 : 0), y = lidY(i) + h * lift * (1 - 0.75 * u * u) + (H[i] >= 0 ? out * 0.5 * Math.max(0, u) ** 3 : 0); put(o, x, y, bz(k * ex(u), y) + z); };
      ring(len, rim(0.0009 + lash * 0.0008, lash * 0.0034, 0.0019), () => lidC.clone(), true, false, true); ring(len, rim(0.0009 + lash * 0.0008, lash * 0.0034, 0.002), (i) => (H[i] >= -0.01 ? dark.clone() : skin.clone().multiplyScalar(0.72)), false, false, true);
      ring(len, rim(0, 0, 0.0016), (i) => (H[i] >= -0.01 ? dark.clone() : skin.clone().multiplyScalar(0.8)), true, false, true); ring(len, rim(-0.0004, 0, -0.0016), (i) => (H[i] >= 0 ? dark.clone() : skin.clone().multiplyScalar(0.6)), true, false, true);
      // the white stays still, so it can never slide out at a corner. Only the iris, a cap on the same ball, turns.
      const eyeW = (r, sink) => (i, o) => { const a = (i / 18) * 6.2832, x = k * E.x + Math.cos(a) * r, y = E.y + Math.sin(a) * r * 0.72; o[0] = x; o[1] = y; o[2] = bz(x, y) - sink; }; [[0, 0, '#f1e7d8'], [0.0125, 0, '#eee2d2'], [0.0185, 0.0003, '#dcc0ad'], [0.0225, 0.0045, '#c99f8b']].forEach(([r, d, c], j) => ring(18, eyeW(r, d), () => col(c), j > 0, true, true));
      const iris = col(look.iris), rg = [[0, '#0f0a08'], [0.0042, '#0f0a08'], [0.0042, iris.clone().multiplyScalar(1.4)], [0.0068, iris], [0.0084, iris.clone().multiplyScalar(0.65)], [0.0084, iris.clone().multiplyScalar(0.28)], [0.0094, iris.clone().multiplyScalar(0.3)]], m = 20, bp = [], bc = [], bn = [], bi = [];
      rg.forEach(([r, c], j) => { const q = new THREE.Color(c), z = Math.sqrt(E.R * E.R - r * r); for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2; bp.push(Math.cos(a) * r, Math.sin(a) * r, z + 0.0003); bn.push((Math.cos(a) * r) / E.R, (Math.sin(a) * r) / E.R, z / E.R); bc.push(q.r, q.g, q.b); if (j) { const p = j * m, o = p - m, e = (i + 1) % m; bi.push(o + i, p + i, p + e, o + i, p + e, o + e); } } });
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); bg.setIndex(bi);
      const b = new THREE.Mesh(bg, (this.white ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: '#7d6a58', emissiveIntensity: 0.16 }))); b.position.copy(B); b.receiveShadow = true; this.g.add(b); this.balls.push({ m: b, k, B, bz, top: (x) => { const u = (k * x - E.x) / E.a; return Math.abs(u) >= 1 ? -1 : lerp(shut(u), top(u) + F.lift * (1 - u * u), F.openK); } });
      // one small highlight, always up and to the sun side
      const ey = this.balls[this.balls.length - 1], spot = (r) => (i, o) => { const c = ey.c, x = c.x + 0.0038 + Math.cos((i / 6) * 6.283) * r * ey.on, y = c.y + 0.0041 + Math.sin((i / 6) * 6.283) * r * ey.on; o[0] = x; o[1] = y; o[2] = bz(x, y) + 0.0007; }; ring(6, spot(0), () => col('#fff', 1.5), false); ring(6, spot(0.0019), () => col('#fff', 1.5), true, false, true);
      // brow
      const bl = 8, th = look.browSize ?? (lash ? 0.62 : 1), by = (i, w) => { const t = i / (bl - 1), v = F.v, up = v[2] + (k < 0 ? v[7] * 0.9 : -v[7] * 0.25), body = Math.sin(Math.PI * Math.min(1, t * 0.72 + 0.16)); return [0.0205 + t * 0.044, 1.7165 + up * 0.0058 + body * 0.0048 - t * t * 0.0052 + v[3] * (t - 0.42) * 0.019 + w * th * (0.0043 - 0.0032 * t * t - (t < 0.08 ? 0.0012 : 0))]; };
      [[-1, 0.0004], [0, 0.0042], [1, 0.0008]].forEach(([w, d], j) => ring(bl, (i, o) => { const [x, y] = by(i, w); on(o, x, y, d * (j === 1 ? th : 1) + 0.0012 * (x > 0.055 ? (x - 0.055) / 0.0095 : 0)); o[2] = Math.max(o[2], S.at(k * x, y) + 0.0003); }, () => brow.clone().multiplyScalar(j === 2 ? 1.12 : 1), j > 0));
    }
    // mouth: lips, a dark inside, a row of teeth
    const M = 13, my = look.mouthY ?? 1.6275, L = (i) => { const u = (i / (M - 1)) * 2 - 1, v = this.v, s = this.say, open = this.gape, w = (0.0245 + 0.0062 * Math.max(0, v[0]) + 0.004 * v[6] * Math.min(1, v[1] * 2) - 0.006 * Math.min(1, s * 1.3 + Math.max(0, v[1] - 0.9))) * (look.mouthW ?? 1), a = Math.max(0, 1 - u * u); return { u, a, x: u * w + v[7] * 0.003, y: my + v[0] * 0.0086 * (u * u - 0.42) - v[7] * u * 0.0036, open: open * Math.pow(a, 0.6), full: look.lips ?? (lash ? 1.25 : 0.85) }; };
    const lipR = (dy, dz, c, join) => ring(M, (i, o) => { const l = L(i), y = l.y + dy(l), x = l.x; o[0] = x; o[1] = y; o[2] = Math.max(S.at(x, y), R.at(x, y)) + dz * (0.35 + 0.65 * l.a) + 0.0006; }, () => c.clone(), join), cup = (l) => l.a * (0.0047 - 0.0013 * Math.exp(-l.u * l.u * 40)) * l.full, hiY = (l) => l.open * 0.36, loY = (l) => -l.open * 0.64 - 0.0004 * l.a, bite = (l) => lerp(hiY(l), loY(l), Math.min(1, l.a * 8) * (this.v[6] > 0.9 && this.say < 0.05 ? 0.97 : clamp(this.v[6] * 0.75, 0, 0.8)) * (l.open > 0.0035 ? 1 : 0));
    const inside = col('#3b1512'), teeth = col('#efe5d2');
    lipR((l) => hiY(l) + cup(l), 0.0003, lip.clone().lerp(skin, 0.35), false); lipR((l) => hiY(l) + cup(l) * 0.45, 0.0026, lip.clone().multiplyScalar(0.94), true); lipR(hiY, 0.0012, lip.clone().multiplyScalar(0.62), true);
    lipR(hiY, 0.0008, teeth, false); lipR(bite, 0.0008, teeth.clone().multiplyScalar(0.86), true); lipR(bite, 0.0006, inside, false); lipR(loY, 0.0006, inside, true);
    lipR(loY, 0.0012, lip.clone().multiplyScalar(0.8), false); lipR((l) => loY(l) - l.a * 0.0026 * l.full, 0.0032, lip.clone().multiplyScalar(1.06), true); lipR((l) => loY(l) - l.a * 0.0056 * l.full, 0.0002, lip.clone().lerp(skin, 0.5), true);
    this.openK = 0.92; this.lift = this.drop = 0; this.say = 0; this.gape = 0; this.pos = new Float32Array(n * 3); const C = new Float32Array(n * 3); this.eyeAt(); this.rings.forEach((r, j) => { let a = r.at; for (let i = 0; i < r.len; i++, a++) { const c = cs[a](i); C[a * 3] = c.r; C[a * 3 + 1] = c.g; C[a * 3 + 2] = c.b; } });
    const geo = (this.geo = new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(ix);
    const mt = FABRIC.skin(); mt.side = THREE.DoubleSide; this.skin = new THREE.Mesh(geo, mt); this.skin.frustumCulled = false; this.skin.receiveShadow = true; this.g.add(this.skin);
    this.t = Math.random() * 3; this.blink = 1 + Math.random() * 2; this.talk = false; this.want = null; this.shape(true);
  }
  // look at a point in the world, or null to let the eyes wander
  gaze(p) { this.want = p ? (this.want || V()).copy(p) : null; if (p) this.look2.wait = 0; return this; }
  blinkAt(k) { this.force = k; this.tick(1); return this; } // test pages: hold the lids at k, null lets go
  eyeAt() { for (const b of this.balls) { const yaw = b.k * (EYE.tilt - 0.035) + (b.yaw || 0) * 0.42, pit = -(b.pit || 0) * 0.42; b.m.rotation.set(pit, yaw, 0, 'YXZ'); b.c = V(0, 0, EYE.R).applyEuler(b.m.rotation).add(b.B); const y = b.c.y + 0.0046; b.on = clamp((b.top(b.c.x + 0.0038) - y) / 0.0012, 0, 1); } }
  shape(all) { const o = [0, 0, 0], P = this.pos; for (const r of this.rings) if (all || !r.still) for (let i = 0, a = r.at * 3; i < r.len; i++, a += 3) { r.f(i, o); P[a] = o[0]; P[a + 1] = o[1]; P[a + 2] = o[2]; } this.geo.attributes.position.needsUpdate = true; }
  tick(dt) {
    if (dt <= 0) return; this.t += dt; const e = 1 - Math.exp(-dt * 13), v = this.v, L = this.look2; let moved = 0; for (let i = 0; i < 8; i++) { const d = (this.to[i] - v[i]) * e; v[i] += d; moved += Math.abs(d); }
    // eyes: jump to a target, rest there, jump again
    if ((L.wait -= dt) <= 0) { const w = this.want ? 0.3 : 1; L.wait = 0.5 + Math.random() * 1.9; L.tx = (Math.random() - 0.5) * 0.36 * w; L.ty = (Math.random() - 0.55) * 0.16 * w; }
    const s = 1 - Math.exp(-dt * 26), asleep = this.to === MOODS.out; let inv; if (this.want) inv = this.g.matrixWorld.clone().invert(); let pit = 0;
    for (const b of this.balls) { let y = L.tx, p = L.ty; if (this.want) { const d = V().copy(this.want).applyMatrix4(inv).sub(V(b.k * EYE.x, EYE.y, 0.12)); y += Math.atan2(d.x, Math.max(0.05, d.z)); p += Math.atan2(d.y, Math.hypot(d.x, d.z)); } if (asleep) y = p = 0; y = clamp(y, -0.52, 0.52); p = clamp(p, -0.36, 0.3); const a = (y - (b.yaw || 0)) * s, c = (p - (b.pit || 0)) * s; b.yaw = (b.yaw || 0) + a; b.pit = (b.pit || 0) + c; moved += Math.abs(a) + Math.abs(c); pit = b.pit; }
    if ((this.blink -= dt) < -0.16) this.blink = Math.random() < 0.15 ? 0.12 : 1.8 + Math.random() * 3.4; const shut = this.blink < 0 ? 1 - Math.sin((clamp(-this.blink / 0.16, 0, 1)) * Math.PI) : 1, k = this.force ?? Math.max(0, v[4]) * shut, was = this.openK, g0 = this.gape;
    this.openK = this.force !== undefined && this.force !== null ? k : lerp(this.openK, k, Math.min(1, dt * 45)); this.lift = pit * 0.006; this.drop = -Math.min(0, pit) * 0.004;
    const t = this.t; this.say = this.talk ? this.voice?.() ?? Math.max(0, Math.sin(t * 16) * 0.45 + Math.sin(t * 26.3 + 1) * 0.35 + Math.sin(t * 7.1) * 0.2 + 0.28) : Math.max(0, this.say - dt * 8); this.gape = (Math.max(0, v[1]) + this.say * 0.8) * 0.0135;
    if (moved + Math.abs(this.openK - was) + Math.abs(this.gape - g0) * 60 > 0.0006) { this.eyeAt(); this.shape(false); }
  }
}
const headM = ([a, b, c]) => new THREE.Matrix4().makeTranslation(0, 1.56, 0.04).multiply(new THREE.Matrix4().makeScale(a, b, c)).multiply(new THREE.Matrix4().makeTranslation(0, -1.56, -0.04));

// ---------- cloth ----------
// June's skirt: columns of points hanging from the waist. World space, so it can lie on her lap, on a bale or on the ground.
const COLS = 24, ROWS = 7;
class Skirt {
  constructor(h, tris, look) {
    const sc = h.sc, r = h.m.rest, c = r.Hips.p, y0 = 1.142, y1 = look.hemY ?? 0.655, zc = 0.07; this.h = h; this.sc = sc; this.n = COLS * ROWS;
    // take the shape of the skirt that was there, so she looks the same standing up
    const ray = (y, a) => { const dx = Math.sin(a), dz = Math.cos(a); let far = 0; for (const t of tris) { for (let i = 0; i < 3; i++) { const p = t[i], q = t[(i + 1) % 3], o = t[(i + 2) % 3]; if ((p[1] - y) * (q[1] - y) > 0 || (p[1] - y) * (o[1] - y) > 0 || p[1] === q[1] || p[1] === o[1]) continue; const A = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])), B = lerp(p[2], q[2], (y - p[1]) / (q[1] - p[1])) - zc, C = lerp(p[0], o[0], (y - p[1]) / (o[1] - p[1])), D = lerp(p[2], o[2], (y - p[1]) / (o[1] - p[1])) - zc; const ex = C - A, ez = D - B, det = dx * -ez + ex * dz; if (Math.abs(det) < 1e-9) continue; const s = (A * -ez + ex * B) / det, u = (dx * B - dz * A) / det; if (u >= -0.01 && u <= 1.01) far = Math.max(far, s); } } return far; };
    this.rest = []; for (let j = 0; j < ROWS; j++) { const k = j / (ROWS - 1), y = lerp(y0, y1, k); for (let i = 0; i < COLS; i++) { const a = (i / COLS) * Math.PI * 2, ry = clamp(y, 0.81, 1.128), R = Math.max(0.09, ray(ry, a)) + (y < 0.81 ? (0.81 - y) * 0.13 : 0) + (j ? 0.004 : 0) + (i % 2 ? 0.006 : -0.004) * k; this.rest.push(V(Math.sin(a) * R, y, Math.cos(a) * R + zc).multiplyScalar(sc).sub(c)); } }
    this.p = new Float32Array(this.n * 3); this.o = new Float32Array(this.n * 3); const D = (a, b) => this.rest[a].distanceTo(this.rest[b]), at = (j, i) => j * COLS + ((i + COLS) % COLS); this.links = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const a = at(j, i); if (j) this.links.push([at(j - 1, i), a, D(at(j - 1, i), a), 1]); if (j) this.links.push([a, at(j, i + 1), D(a, at(j, i + 1)), 0.8]); if (j) { this.links.push([at(j - 1, i), at(j, i + 1), D(at(j - 1, i), at(j, i + 1)), 0.25]); this.links.push([at(j - 1, i + 1), at(j, i), D(at(j - 1, i + 1), at(j, i)), 0.25]); } if (j > 1) this.links.push([at(j - 2, i), a, D(at(j - 2, i), a), 0.12]); if (j) this.links.push([a, at(j, i + 2), D(a, at(j, i + 2)), 0.08]); }
    const K = this.links.length; this.la = new Uint16Array(K * 2); this.ls = new Float32Array(K * 2); this.links.forEach(([a, b, l, s], i) => { this.la[i * 2] = a; this.la[i * 2 + 1] = b; this.ls[i * 2] = l; this.ls[i * 2 + 1] = s; });
    // drawn mesh: outside, a hem band in its own colour, and a turned-in lip so the edge has thickness
    const src = [], HEM = 0.7, cs = [], ix = [], main = new THREE.Color(look.dress), hem = new THREE.Color(look.hem || look.dress), row = (j, c, up = 0, lip = 0) => { for (let i = 0; i < COLS; i++) { src.push([at(j, i), up, lip]); cs.push(c.r, c.g, c.b); } return src.length - COLS; }, sew = (a, b) => { for (let i = 0; i < COLS; i++) { const e = (i + 1) % COLS; if (i % 2) ix.push(a + i, b + i, a + e, a + e, b + i, b + e); else ix.push(a + i, b + e, a + e, a + i, b + i, b + e); } };
    let a = row(0, main); for (let j = 1; j < ROWS - 1; j++) { const b = row(j, main); sew(a, b); a = b; } const L = ROWS - 1, E = row(L, main, 1 - HEM), h0 = row(L, hem, 1 - HEM), h1 = row(L, hem), h2 = row(L, hem.clone().multiplyScalar(0.7), 0.5, 1); sew(a, E); sew(h0, h1); sew(h1, h2);
    this.src = src; this.pos = new Float32Array(src.length * 3); const g = (this.geo = new THREE.BufferGeometry()), rp = new Float32Array(src.length * 3), rn = new Float32Array(src.length * 3);
    src.forEach(([k], i) => { const v = this.rest[k]; rp.set([v.x, v.y, v.z], i * 3); rn.set([v.x, 0, v.z], i * 3); });
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(rn.slice(), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setAttribute('rp', new THREE.BufferAttribute(rp, 3)); g.setAttribute('rn', new THREE.BufferAttribute(rn, 3)); g.setIndex(ix);
    const m = FABRIC.cotton(), base = m.onBeforeCompile, key = m.customProgramCacheKey; m.side = THREE.DoubleSide; m.name = 'skirt'; m.customProgramCacheKey = () => key() + '-cloth'; // the weave follows the cloth, not the world
    m.onBeforeCompile = (s) => { base(s); s.vertexShader = 'attribute vec3 rp,rn;\n' + s.vertexShader.replace(/vDP=position\*sc\+off;\s*vDN=[^;]+;/, 'vDP=rp; vDN=rn;'); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'Skirt'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = this.mesh.matrixWorldAutoUpdate = false; h.root.add(this.mesh);
    this.w = V(); this.hp = V(); this.hq = Q(); this.caps = null; this.dt = 1 / 60;
  }
  frame() { // where the body is now
    const h = this.h, B = h.m.bones, r = h.m.rest, w = (n) => B[n].getWorldPosition(V()), q = B.Hips.getWorldQuaternion(Q()).multiply(r.Hips.q.clone().invert()), p = w('Hips'), caps = [], sc = this.sc;
    for (const [s] of SIDES) { const a = w(`UpperLeg.${s}`), k = w(`LowerLeg.${s}`), f = w(`Foot.${s}`); f.y += 0.05; caps.push([a, k, 0.072 * sc, 0.064 * sc], [k, f, 0.062 * sc, 0.045 * sc]); }
    const up = V(0, 1, 0).applyQuaternion(q), fw = V(0, 0, 1).applyQuaternion(q), l = V(1, 0, 0).applyQuaternion(q), m = V().copy(caps[0][0]).add(caps[2][0]).multiplyScalar(0.5); this.fw = fw;
    caps.push([m.clone().addScaledVector(l, 0.048 * sc).addScaledVector(up, 0.02), m.clone().addScaledVector(l, -0.048 * sc).addScaledVector(up, 0.02), 0.092 * sc, 0.092 * sc]); return { p, q, caps };
  }
  pin(i, p, q) { return this.w.copy(this.rest[i]).applyQuaternion(q).add(p); }
  reset(F) { // hang it off a standing body, then bend the legs to where they really are
    const { p, o } = this, S = { p: F.p, q: F.q, caps: F.caps.map((c) => [c[0].clone(), c[1].clone(), c[2], c[3]]) }, up = V(0, 1, 0).applyQuaternion(F.q), r = this.h.m.rest, off = (n, m) => V().copy(r[n].p).sub(r[m].p).applyQuaternion(F.q);
    SIDES.forEach(([s], i) => { S.caps[i * 2][1].copy(S.caps[i * 2][0]).add(off(`LowerLeg.${s}`, `UpperLeg.${s}`)); S.caps[i * 2 + 1][0].copy(S.caps[i * 2][1]); S.caps[i * 2 + 1][1].copy(S.caps[i * 2][1]).addScaledVector(up, -0.4); });
    for (let i = 0; i < this.n; i++) { const v = this.pin(i, F.p, F.q); p[i * 3] = o[i * 3] = v.x; p[i * 3 + 1] = o[i * 3 + 1] = v.y; p[i * 3 + 2] = o[i * 3 + 2] = v.z; }
    const C = F.caps, now = { p: F.p, q: F.q, caps: S.caps.map((c) => [c[0].clone(), c[1].clone(), c[2], c[3]]) }, L = [C[0][0].distanceTo(C[0][1]), C[1][0].distanceTo(C[1][1])];
    for (let k = 1; k <= 70; k++) { const w = smooth(Math.min(1, k / 45)); for (const i of [0, 2]) { now.caps[i][1].copy(S.caps[i][1]).lerp(C[i][1], w).sub(C[i][0]).setLength(L[0]).add(C[i][0]); now.caps[i + 1][0].copy(now.caps[i][1]); now.caps[i + 1][1].copy(S.caps[i + 1][1]).lerp(C[i + 1][1], w).sub(now.caps[i][1]).setLength(L[1]).add(now.caps[i][1]); } this.step(1 / 90, now, now, 1, 0.9, w > 0.6); }
    for (let i = 0; i < p.length; i++) o[i] = p[i];
  }
  step(h, A, B, t, damp, ground = true) {
    const { p, o, n, rest, la, ls } = this, P = V().copy(A.p).lerp(B.p, t), q = Q().slerpQuaternions(A.q, B.q, t), g = -9.8 * h * h, ratio = Math.min(2, h / this.last || 1) * damp; this.last = h;
    const caps = B.caps.map((c, i) => [V().copy(A.caps[i][0]).lerp(c[0], t), V().copy(A.caps[i][1]).lerp(c[1], t), c[2], c[3]]), seat = this.h.seat, knee = seat ? Math.max(V().copy(caps[0][1]).sub(caps[0][0]).dot(this.fw), V().copy(caps[2][1]).sub(caps[2][0]).dot(this.fw)) - 0.03 : 0, H = seat ? V().copy(caps[0][0]).add(caps[2][0]).multiplyScalar(0.5) : null, floor = this.h.floor ?? 0, down = V(0, -1, 0).applyQuaternion(q), hang = clamp((V().copy(caps[0][1]).sub(caps[0][0]).normalize().dot(down) + V().copy(caps[2][1]).sub(caps[2][0]).normalize().dot(down)) / 2, 0, 1) ** 2;
    for (let i = 0; i < n; i++) {
      const a = i * 3, row = (i / COLS) | 0, v = this.pin(i, P, q);
      if (!row) { p[a] = o[a] = v.x; p[a + 1] = o[a + 1] = v.y; p[a + 2] = o[a + 2] = v.z; continue; }
      const k = row === 1 ? 0.35 : row === 2 ? 0.02 + 0.08 * hang : 0.002 + 0.045 * hang; // snug over the hips, starch further down that gives way when she sits
      for (let c = 0; c < 3; c++) { let x = p[a + c], d = (x - o[a + c]) * ratio; d = clamp(d, -0.05, 0.05); o[a + c] = x; x += d + (c === 1 ? g : 0); p[a + c] = x + ((c === 0 ? v.x : c === 1 ? v.y : v.z) - x) * (c === 1 && row > 1 ? k * 0.2 : k); }
    }
    for (let it = 0; it < 5; it++) {
      for (let m = 0; m < la.length; m += 2) { const a = la[m], l = ls[m], s = ls[m + 1], i = a * 3, j = la[m + 1] * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6, wa = a < COLS ? 0 : 1, f = (((d - l) / d) * s) / (wa + 1); if (s < 0.2 && d > l) continue; p[i] += x * f * wa; p[i + 1] += y * f * wa; p[i + 2] += z * f * wa; p[j] -= x * f; p[j + 1] -= y * f; p[j + 2] -= z * f; }
      if (it % 2) continue;
      for (let i = COLS; i < n; i++) {
        const a = i * 3;
        for (let q = 0; q < caps.length; q++) { const c0 = caps[q][0], c1 = caps[q][1], r0 = caps[q][2], r1 = caps[q][3], x = c1.x - c0.x, y = c1.y - c0.y, z = c1.z - c0.z, u = p[a] - c0.x, v = p[a + 1] - c0.y, w = p[a + 2] - c0.z, s = clamp((u * x + v * y + w * z) / (x * x + y * y + z * z), 0, 1), R = r0 + (r1 - r0) * s + 0.014; const dx = u - x * s, dy = v - y * s, dz = w - z * s, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R) continue; const d = Math.sqrt(d2) || 1e-5, m = (R - d) / d; p[a] += dx * m; p[a + 1] += dy * m; p[a + 2] += dz * m; for (let k = 0; k < 3; k++) o[a + k] += (p[a + k] - o[a + k]) * 0.25; }
        if (seat && p[a + 1] < seat + 0.012 && (p[a] - H.x) * this.fw.x + (p[a + 2] - H.z) * this.fw.z < knee) { p[a + 1] = seat + 0.012; o[a] += (p[a] - o[a]) * 0.4; o[a + 2] += (p[a + 2] - o[a + 2]) * 0.4; }
        if (ground && p[a + 1] < floor + 0.012) { p[a + 1] = floor + 0.012; o[a] += (p[a] - o[a]) * 0.4; o[a + 2] += (p[a + 2] - o[a + 2]) * 0.4; }
      }
    }
    // never longer than the cloth: walk down each column
    for (let i = COLS; i < n; i++) { const a = i * 3, b = a - COLS * 3, x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], d = Math.sqrt(x * x + y * y + z * z), l = this.links.len?.[i] ?? ((this.links.len ||= [])[i] = rest[i].distanceTo(rest[i - COLS])) * 1.12; if (d > l * 1.12) { const m = (l * 1.12) / d; p[a] = p[b] + x * m; p[a + 1] = p[b + 1] + y * m; p[a + 2] = p[b + 2] + z * m; } }
  }
  tick(dt) {
    const F = this.frame(), C = this.was; if (!isFinite(F.p.x)) return;
    const jump = !C || C.p.distanceTo(F.p) > 0.12 + dt * 6 || C.q.angleTo(F.q) > 0.4 + dt * 8 || [0, 2].some((i) => V().copy(C.caps[i][1]).sub(C.caps[i][0]).angleTo(V().copy(F.caps[i][1]).sub(F.caps[i][0])) > 0.35 + dt * 12); // cut to a new place or pose: no body moves that fast
    if (jump || !(this.span() < 0.8)) this.reset(F);
    else if (dt > 0) { const T = Math.min(dt, 0.1), n = Math.ceil(T * 100); for (let i = 1; i <= n; i++) this.step(T / n, C, F, i / n, 0.984); } // the body moves in small bites so a leg never jumps through the cloth
    else return;
    this.was = F; const { p, pos, src } = this, c = F.p; src.forEach(([k, up, lip], i) => { const a = k * 3; let x = p[a], y = p[a + 1], z = p[a + 2]; if (up) { const b = (k - COLS) * 3; x = lerp(x, p[b], up); y = lerp(y, p[b + 1], up); z = lerp(z, p[b + 2], up); } if (lip) { const dx = c.x - x, dz = c.z - z, l = 0.008 / (Math.hypot(dx, dz) || 1); x += dx * l; z += dz * l; } pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; }); this.geo.attributes.position.needsUpdate = true;
  }
  span() { const { p } = this, c = this.was.p; let m = 0; for (let i = 0; i < p.length; i += 3) m = Math.max(m, Math.hypot(p[i] - c.x, p[i + 1] - c.y, p[i + 2] - c.z)); return m; } // farthest thread from the hips, NaN if it broke
}
// real thighs and shorts under any skirt, so there is something to sit on
const shorts = (k, color, hem = 0.72) => {
  k.solid(loft([[1.13, 0, 0.074, 0.106, 0.07], [1.06, 0, 0.066, 0.126, 0.088], [0.99, 0, 0.056, 0.142, 0.098], [0.93, 0, 0.055, 0.125, 0.088], [0.9, 0, 0.055, 0.06, 0.05], [0.895, 0, 0.055, 0.002, 0.002]], 14), 'Hips', color, 'cotton', { part: 'legs' });
  for (const [s, x] of SIDES) k.solid(loft([[1.02, x * 0.083, 0.05, 0.05, 0.072], [0.95, x * 0.09, 0.052, 0.07, 0.078], [0.86, x * 0.1, 0.054, 0.071, 0.075], [hem, x * 0.106, 0.053, 0.073, 0.077], [hem, x * 0.106, 0.053, 0.06, 0.064]], 12), (a, y) => { const w = 1 - step(0.93, 1.03, y); return [[`UpperLeg.${s}`, w], ['Hips', 1 - w]]; }, color, 'cotton', { part: 'legs' });
};

// ---------- people ----------
const WRIST = { flex: 45 * RAD, side: 20 * RAD, twist: 78 * RAD }, FOLD = 142 * RAD; // what a wrist can do, measured from the forearm, and how far an elbow folds
const held = (a, lim, from = 2.2) => Math.sign(a) * Math.min(Math.abs(a), lim) * (1 - step(from, Math.PI, Math.abs(a))); // an angle kept inside a limit. Asked for the exact opposite it lets go, so it never jumps from one side to the other
// How each grip holds things. The middle of the thing sits this far (metres, for a grown man) from the palm point h.points.handL/R:
// n = out of the palm (h.limb[s].pv), d = along the fingers (h.limb[s].hd), t = towards the thumb. r = the thickness it is shaped for.
//   pinch: n, d, t is the spot between thumb pad and first finger. A note or a ticket stands on it: run it about 0.03 m below the spot
//          (its -Y, down along the other fingers) and up past the thumb as far as it is long. Its flat face looks along Z.
//   pole:  a stick, a rope, a corn dog, a hat brim edge. Its middle line passes the spot along Y, in one side of the fist and out past the thumb.
//   cup:   the middle line of the cup, standing along Y (thumb up), at the height of the hand.
//   flat:  an open hand. The thing rests on the spot, on the palm side.
//   link:  a hand lying over somebody's forearm. The spot is the middle line of that forearm, running along Y, thumb hooked over the near side.
// h.holdOf(side, grip) gives { p, q } with all of that worked out, ready for object.position / object.quaternion.
export const GRIP = {
  pinch: { n: 0.0783, d: -0.0045, t: 0.0195, r: 0, tip: 0.03, curl: [[0.02, 1.43, 0.34, 0], [0.03, 1.59, 0.06, 0], [0.05, 1.42, 0.2, 0.05], [0.08, 1.31, 0.12, 0.1]], thumb: [[1.55, -0.65, -0.27], [-0.04, -0.13, 0.06], [-0.02, -0.18, 0.09]] },
  pole: { n: 0.035, d: 0.015, t: 0, r: 0.02, curl: [[0.01, 0.35, 1.22, 0.57], [0.02, 0.43, 1.33, 0.6], [0.04, 0.26, 1.29, 0.59], [0.07, 0, 0.91, 0.62]], thumb: [[1.62, -0.49, -0.1], [0.03, 0.11, -0.05], [-0.01, -0.08, 0.04]] },
  stick: { n: 0.0205, d: 0.011, t: 0, r: 0.006, curl: [[0.02, 0.5, 2.06, 0.56], [0.03, 0.63, 2.1, 0.66], [0.06, 0.3, 2.1, 0.65], [0.1, 0.5, 1.95, 0.7]], thumb: [[1, -0.71, 0.08], [0.25, 0.86, -0.36], [-0.02, -0.15, 0.07]], tight: 0.5 },
  cup: { n: 0.0555, d: 0.007, t: 0, r: 0.04, curl: [[0.01, 0.44, 0.68, 0.42], [0.02, 0.5, 0.74, 0.46], [0.04, 0.35, 0.75, 0.44], [0.07, 0.02, 0.72, 0.37]], thumb: [[1.14, -1.07, -0.67], [0.18, 0.63, -0.26], [-0.02, -0.15, 0.07]], her: [[1.27, -0.95, -0.6], [0.04, 0.13, -0.05], [0.01, 0.1, -0.05]] },
  flat: { n: 0.018, d: 0.01, t: 0, r: 0, spread: 0.5, curl: [[0, 0.06, 0.1, 0.08], [0, 0.06, 0.1, 0.08], [0, 0.06, 0.1, 0.08], [0, 0.1, 0.1, 0.08]], thumb: [[0.05, -0.12, 0.05], [0, 0, 0], [0, 0, 0]] },
  link: { n: 0.0535, d: 0.004, t: 0, r: 0.038, curl: [[0.01, 0.5, 0.72, 0.41], [0.02, 0.57, 0.78, 0.43], [0.04, 0.42, 0.79, 0.43], [0.07, 0.05, 0.8, 0.36]], thumb: [[0.96, -1.19, -0.73], [0.26, 0.89, -0.37], [-0.02, -0.17, 0.08]], her: [[0.97, -1.19, -0.74], [0.2, 0.73, -0.31], [-0.02, -0.13, 0.07]] },
};
// four curls from flat to fist: [curl, bends of the four fingers, turns of the thumb]
const CURL = [[0, [[0, 0, 0.02, 0.02], [0, 0, 0.02, 0.02], [0, 0.01, 0.03, 0.02], [0, 0.03, 0.04, 0.02]], [[0.1, -0.05, 0.1], [0, 0, 0], [0, 0, 0]]], [0.4, [[0.03, 0.22, 0.4, 0.22], [0.035, 0.27, 0.44, 0.25], [0.065, 0.31, 0.48, 0.27], [0.12, 0.35, 0.52, 0.29]], [[0.33, -0.01, 0.19], [0, 0.01, 0], [0, 0.03, -0.01]]], [0.8, [[0.03, 0.72, 1.1, 0.45], [0.04, 0.78, 1.15, 0.47], [0.08, 0.82, 1.18, 0.48], [0.15, 0.86, 1.2, 0.5]], [[0.28, -0.24, 0.15], [0.1, 0.34, -0.14], [0.02, 0.15, -0.08]]], [1.25, [[0.03, 1.56, 2.2, 0.7], [0.04, 1.56, 2.2, 0.7], [0.1, 1.55, 2.2, 0.7], [0.19, 1.52, 2.2, 0.72]], [[0.72, -0.33, -0.38], [0.2, 0.7, -0.29], [-0.02, -0.18, 0.09]]]];
const SHAPES = {}; // finished geometry per look, shared by everyone who wears it
export class Human {
  constructor(look, { hatless = false, tint = {}, cast = false, light = false } = {}) {
    const fit = OUTFITS[look], o = fit ? { ...WADE, ...fit } : CAST[look] || CAST.woman, file = typeof o.file === 'string' ? o.file : o.file.find((f) => files[f]); let n = 0;
    const sc = (this.sc = (o.lady ? 0.9 : HUMAN) * (o.h || 1)); this.look = look; this.lady = !!o.lady; this.cast = cast;
    this.m = buildModel(files[file], { scale: sc, skip: () => n++ > 0 }); seat(this.m, o.lady, sc); this.m.meshes.splice(0).forEach((x) => { x.removeFromParent(); x.geometry.dispose(); x.material.dispose(); }); this.root = this.m.root;
    const made = this.shape = SHAPES[[look, hatless, cast, light, JSON.stringify(tint)]] ||= build(o, file, { hatless, tint, cast, light }), toBone = raw(file).toBone ||= buildModel(files[file], { scale: 1, clips: [] }).meshes[0].parent.matrixWorld.clone().invert();
    this.halves(); for (const kind in made.geo) { const mt = FABRIC[kind](); mt.name = kind; const x = new THREE.SkinnedMesh(made.geo[kind], mt); x.name = kind; x.castShadow = x.receiveShadow = true; x.frustumCulled = false; this.root.add(x); x.bind(this.m.skeleton, toBone); this.m.meshes.push(x); }
    if (made.relief) this.face = new Face(this.m.bones.Head, this.m.rest.Head, sc, made.relief, o);
    const d = (this.d = new Driver(this.m)), r = this.m.rest;
    for (const [s, k] of SIDES) {
      const to = (a, b) => V().copy(r[`${b}.${s}`].p).sub(r[`${a}.${s}`].p).normalize(), ax = ((this.axis ||= {})[s] = [to('UpperArm', 'LowerArm'), to('LowerArm', 'Wrist'), V(k, 0, 0)]); // the rigs do not hold their arms quite along X; the hand is built along it
      d.define(`UpperArm.${s}`, ax[0], V(0, 0, -1)); d.define(`LowerArm.${s}`, ax[1], V(0, 0, -1)); d.define(`Wrist.${s}`, ax[2], V(0, -1, 0));
      d.define(`UpperLeg.${s}`, V(0, -1, 0), Z); d.define(`LowerLeg.${s}`, V(0, -1, 0), Z);
    }
    const len = (a, b) => r[a].p.distanceTo(r[b].p);
    this.len = { ua: len('UpperArm.L', 'LowerArm.L'), la: len('LowerArm.L', 'Wrist.L'), ul: len('UpperLeg.L', 'LowerLeg.L'), ll: r['LowerLeg.L'].p.y - 0.0705, palm: (o.lady ? 0.0715 : 0.08) * (o.h || 1) };
    this.crotch = V(0, r['UpperLeg.L'].p.y - 0.115, 0.045); this.sole = made.sole.map((p) => V(p[0], 0, p[1]).multiplyScalar(sc).sub(V(r['LowerLeg.L'].p.x, 0.0705, r['Foot.L'].p.z)));
    this.fist('L', 0); this.fist('R', 0); this.home = this.bones.map((b) => [b, b.position.clone(), b.quaternion.clone(), /Index|Middle|Ring|Pinky|Thumb/.test(b.name)]); this.pure = this.home.filter((h) => !h[3]).map(([b]) => [b, V(), Q()]); this.kept = this.posed = false;
    this.points = {}; this.limb = { L: {}, R: {} }; this.fist('L', 0.4); this.fist('R', 0.4);
    if (made.skirt) { this.skirt = new Skirt(this, made.skirt, tint.LimeGreen ? { ...o, dress: tint.LimeGreen, hem: tint.LimeGreen } : o); this.m.meshes.push(this.skirt.mesh); }
    // soft dark patches where feet, or a whole body, meet the ground
    const c = contact(1, 1, 0.42), b = (this.blob = new THREE.InstancedMesh(c.geometry, c.material, 3)); b.renderOrder = 1; b.frustumCulled = false; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; this.root.add(b); this.floor = 0;
  }

  halves() {
    const { skeleton: sk, bones: B, rest: R } = this.m, names = [...new Set(HALVES.flatMap((h) => [h[1], h[2]]))]; this.bones = [...sk.bones]; const inv = Object.fromEntries(names.map((n) => [n, R[n].q.clone().invert()])), P = {}, D = {}, S = {}; for (const n of names) { P[n] = V(); D[n] = Q(); S[n] = V(); }
    const made = HALVES.map(([n, on, up]) => { const b = new THREE.Bone(); b.name = n; sk.bones.push(b); sk.boneInverses.push(sk.boneInverses[this.bones.indexOf(B[on])].clone()); const end = /UpperArm/.test(on) ? on.replace('Upper', 'Lower') : on.replace('LowerArm', 'Wrist'); return { b, on, up, arm: /Arm/.test(n), half: /A\./.test(n), ax: V().copy(R[end].p).sub(R[on].p).normalize() }; }), a = V(), q = Q(), u = Q(); sk.init();
    const hub = new THREE.Object3D(); hub.name = 'halves'; this.root.add(hub);
    hub.updateMatrixWorld = () => { for (const n of names) { B[n].matrixWorld.decompose(P[n], D[n], S[n]); D[n].multiply(inv[n]); }
      for (const h of made) { if (h.arm) { a.copy(h.ax).applyQuaternion(D[h.on]).applyQuaternion(u.copy(D[h.up]).invert()); q.setFromUnitVectors(h.ax, a).premultiply(D[h.up]); if (/^U/.test(h.on)) q.slerp(D[h.on], h.half ? 0.35 : 0.6); } else q.copy(D[h.on]); if (h.half) q.slerp(D[h.up], 0.5); h.b.matrixWorld.compose(P[h.on], q.multiply(R[h.on].q), S[h.on]); } };
  }

  mood(n) { if (this.face) this.face.to = MOODS[n] || MOODS.calm; return this; }

  // curl fingers once; the wrist carries them after that. 0.4 hangs loose, 1.25 is a fist
  fist(side, amount) { let i = 0; while (i < CURL.length - 2 && amount > CURL[i + 1][0]) i++; const [a, b] = [CURL[i], CURL[i + 1]], t = clamp((amount - a[0]) / (b[0] - a[0]), 0, 1), mid = (n) => a[n].map((r, j) => r.map((x, q) => lerp(x, b[n][j][q], t))); this.fingers(side, mid(1), mid(2), 0, step(0.6, 1.25, amount)); }
  // a hand shaped round something: 'pinch', 'pole', 'stick', 'cup', 'flat' or 'link'. Where the thing goes: see GRIP and holdOf().
  grip(side, name) { const g = GRIP[name]; this.fingers(side, g.curl, (this.lady && g.her) || g.thumb, g.spread, g.tight); return this; }
  // four rows of finger bends (first, middle, ring, little; radians) and three thumb turns, all for a left hand; the right one mirrors.
  // The fingers lie together unless spread says otherwise (0 to 1); tight packs them for a fist (0 to 1).
  fingers(side, rows, thumb, spread = 0, tight = 0) {
    const k = side === 'L' ? 1 : -1, r = this.m.rest, turn = (n, q) => { const b = this.m.bones[n]; if (!b || !r[n]) return; const p = r[b.parent.name].q; b.quaternion.copy(p).invert().multiply(q).multiply(r[n].q); b.position.copy(r[n].p).sub(r[b.parent.name].p).applyQuaternion(p.clone().invert()).divide(r[b.parent.name].s); };
    ['Index', 'Middle', 'Ring', 'Pinky'].forEach((f, i) => rows[i].forEach((a, n) => { const h = hinge(f, n, tight), q = Q().setFromAxisAngle(h.set(h.x, h.y * k, h.z * k), a); if (n === 1 && spread) q.premultiply(Q().setFromAxisAngle(Y, [-0.14, -0.03, 0.08, 0.22][i] * k * spread)); turn(`${f}${n + 1}.${side}`, q); })); thumb.forEach((v, n) => { const a = Math.hypot(...v); turn(`Thumb${n + 1}.${side}`, a ? Q().setFromAxisAngle(V(v[0] / a, (v[1] / a) * k, (v[2] / a) * k), a) : Q()); });
  }
  // His hat as a loose thing: hat(false) takes it off his head and returns it (parent it and place it yourself, its middle is the opening,
  // front along Z), hat(true) puts it back. Null for anyone without a cowboy hat.
  hat(on) {
    const worn = this.m.meshes.find((x) => /felt|straw/.test(x.name)); if (!worn || !this.shape.hat) return null; if (!this.loose) { const m = (this.loose = new THREE.Mesh(worn.geometry.clone().translate(0, -HAT.y, -HAT.z).scale(this.sc, this.sc, this.sc), worn.material)); m.name = 'hat'; m.castShadow = true; }
    worn.visible = on; if (on) this.loose.removeFromParent(); return this.loose;
  }
  // World place and turn for a thing held in that grip, after pose(). Its Y runs out past the thumb, its Z along the fingers
  // (pinch: Z goes straight through the sheet, from the thumb to the fingers).
  holdOf(side, name) {
    const g = GRIP[name], A = this.limb[side], k = side === 'L' ? 1 : -1, S = this.len.palm / 0.08, y = V().crossVectors(A.pv, A.hd).multiplyScalar(k).normalize(), z = V().copy(A.hd).multiplyScalar(Math.cos(g.tip || 0)).addScaledVector(A.pv, Math.sin(g.tip || 0)), x = V().crossVectors(y, z).normalize();
    return { p: V().copy(this.points[`hand${side}`]).addScaledVector(A.pv, (g.n - g.r) * S + g.r).addScaledVector(A.hd, g.d * S).addScaledVector(y, g.t * S), q: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y))) };
  }

  // Which way an elbow likes to point (chest frame): down and out with the hand in front, turned along as the arm goes anywhere else, so it is never
  // undecided within reach. Behind the back and overhead it goes out to the side.
  elbowWay(n, k) { const n0 = V(k * 0.25, -0.35, 0.9).normalize(), p = V(k * 0.5, -0.85, -0.25), out = V(k, -0.15, -0.3); p.addScaledVector(n0, -p.dot(n0)).normalize().applyQuaternion(Q().setFromUnitVectors(n0, n)); out.addScaledVector(n, -out.dot(n)); return p.lerp(out, Math.max(0.85 * step(0.05, 0.6, -n.z), 0.4 * step(0.3, 0.9, n.y))).normalize(); }
  // A hand asked to be low beside the body is an arm left hanging. w: how sure we are. The rest is where a relaxed arm has its wrist, swung as
  // far as the hand was asked to be: from the shoulder, the elbow folding on the way forward and opening on the way back, the hand trailing a touch.
  hang(s, v, dir, k, upright) {
    const L = this.len, R = L.ua + L.la + L.palm, x = v.x * k, w = step(0.6, 0.72, -v.y / R) * step(0.6, 0.85, upright) * (1 - step(0.34, 0.5, x / R)) * step(-0.2, -0.02, x / R) * (1 - step(0.45, 0.62, Math.abs(v.z) / R)) * (dir ? step(0.45, 0.8, -dir.y) : 1); if (w <= 0) return null;
    const f = clamp(Math.atan2(v.z, -v.y), -0.6, 0.6), was = this.swung?.[s], slow = was === undefined || Math.abs(was - f) > 0.8 ? f : was + (f - was) * (1 - Math.exp(-(this.dt || 9) * 20)); (this.swing ||= {})[s] = slow;
    const b = 17 * RAD * Math.exp(slow * 1.7), c = clamp((slow - f) * 0.55, -0.2, 0.2), h = L.la + L.palm; let a = Math.asin(clamp((clamp(x, 0.045, 0.14) + h * Math.sin(b) * 0.25) / (L.ua + h * Math.cos(b)), 0, 0.5)); const t = f + 0.05 - 0.6 * b;
    const S = this.sc, o = this.from[k], waist = this.shape.girth[clamp(Math.round(((o.y - L.ua * 0.95) / S - 0.8) / 0.05), 0, 14)][0] * S + 0.046 * (this.shape.limb || 1) - 0.008 - o.x * k; a = Math.max(a, Math.asin(clamp(waist / L.ua, 0, 0.42))); // a wide body holds its arms out
    const u = V(k * Math.sin(a), -Math.cos(a) * Math.cos(t), Math.cos(a) * Math.sin(t)), p = V(k * 0.25, 0, -1); p.addScaledVector(u, -p.dot(u)).normalize(); const go = (n) => V().copy(u).multiplyScalar(Math.cos(n)).addScaledVector(p, -Math.sin(n));
    return { w, wr: V().copy(u).multiplyScalar(L.ua).addScaledVector(go(b), L.la), dir: go(b + c), palm: V(-k, 0, -0.12), pole: p };
  }
  // Solve one arm. The hand asks for a place, a direction and a palm; the elbow, the forearm and then the wrist answer with what a body can do.
  arm(s, root, target, cq, { dir, palm, pole, firm, free } = {}) {
    const k = s === 'L' ? 1 : -1, L = this.len, full = L.ua + L.la, out = {}, ci = cq.clone().invert(), cast = this.cast && s === 'R', loc = (v) => V().copy(v).applyQuaternion(ci), glo = (v) => v.applyQuaternion(cq); target = V().copy(target); dir = dir && V().copy(dir).normalize(); palm = palm && V().copy(palm).normalize(); (this.from ||= {})[k] = loc(V().copy(root).sub(this.points.chest)).add(this.m.rest.Chest.p); if (!firm) this.clearHead(target, dir, palm);
    let H = null; if (!firm) { const v = loc(V().copy(target).sub(root)), sh = this.lady ? 0.106 : 0.143, x = v.x * k; if (!free) H = this.hang(s, v, dir && loc(dir), k, V(0, 1, 0).applyQuaternion(cq).y); v.x = k * Math.max(x, lerp(-2 * sh - 0.08, -sh - 0.01, step(0.06, -0.06, v.z))); v.z = Math.max(v.z, -0.42 * full); this.clearBody(v, k, 0.022); target.copy(glo(v).add(root)); } // a hand never ends up inside the ribs
    const w = H ? H.w : 0; if (H) { for (const n of ['wr', 'dir', 'palm', 'pole']) glo(H[n]); H.wr.add(root); if (dir) dir.lerp(H.dir, w).normalize(); if (palm) palm.lerp(H.palm, w).normalize(); }
    const X1 = V(), Y1 = V(), Z1 = V(), M = new THREE.Matrix4(), Fq = Q(), q = Q(), cap = (n) => 0.12 + 0.88 * step(0.1, 0.8, n.y);
    // the arm with its elbow on the p side: what forearm and wrist would have to do. over: how far past its reach the wrist is
    const bend = (d, l, p) => {
      const x = (L.ua * L.ua - L.la * L.la + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L.ua * L.ua - x * x)), sn = h / L.la, cs = (l - x) / L.la, r = { p: V().copy(p), el: V().copy(root).addScaledVector(d, x).addScaledVector(p, h), fd: V().copy(d).multiplyScalar(cs).addScaledVector(p, -sn), bend: V().copy(p).multiplyScalar(cs).addScaledVector(d, sn), tw: 0, ry: 0, rz: 0, over: 0, far: 0, T: 0, sure: 0 };
      const fd = r.fd.normalize(), pn = Y1.crossVectors(fd, r.bend).multiplyScalar(-k); r.F = Q().setFromRotationMatrix(M.makeBasis(fd, pn, Z1.crossVectors(fd, pn))); if (cast) return r;
      const a = dir ? X1.copy(dir).add(tip).normalize() : (w ? X1.copy(fd).lerp(H.dir, w).normalize() : null); if (palm && a) { const pv = V().copy(palm).addScaledVector(a, -a.dot(palm)); r.sure = step(0.05, 0.45, pv.length()); if (r.sure) { q.setFromRotationMatrix(M.makeBasis(a, pv.normalize(), Z1.crossVectors(a, pv))).premultiply(Fq.copy(r.F).invert()); r.T = 2 * Math.atan2(q.x, q.w); if (r.T > Math.PI) r.T -= 2 * Math.PI; if (r.T < -Math.PI) r.T += 2 * Math.PI; r.sure *= step(0.17, 0.5, Math.hypot(q.x, q.w)); } }
      else if (palm) { const pv = V().copy(palm).addScaledVector(fd, -fd.dot(palm)); r.T = Math.atan2(V().crossVectors(pn, pv).dot(fd), pn.dot(pv)); r.sure = step(0.05, 0.45, pv.length()); }
      r.tw = held(r.T, WRIST.twist) * r.sure; if (!a) { r.rz = 0.1; return r; }
      const v = V().copy(a).applyQuaternion(Fq.copy(r.F).invert()), y = v.y * Math.cos(r.tw) + v.z * Math.sin(r.tw), z = v.z * Math.cos(r.tw) - v.y * Math.sin(r.tw), m = Math.hypot(y, z), far = Math.atan2(m, v.x), an = held(far, 3, 2.6); r.far = m > 1e-6 ? far * Math.hypot(z / m / WRIST.side, y / m / WRIST.flex) : 0; if (m > 1e-6) { r.ry = (-z / m) * an; r.rz = (y / m) * an; } r.over = Math.hypot(r.ry / WRIST.side, r.rz / WRIST.flex); return r;
    };
    const t = V(), d = V(); const shove = V(), tip = V(), fat = cast ? 0.02 : 0; let hd = dir && V().copy(dir), r, help = 0;
    for (let i = 0; i < (hd ? 5 : 2); i++) {
      t.copy(target); if (hd) t.addScaledVector(hd, -L.palm); if (H) t.lerp(H.wr, w); if (!firm) { t.add(shove); const v = loc(d.copy(t).sub(root)); this.clearBody(v, k, 0.024 + fat); t.copy(glo(v).add(root)); }
      // reach: no shorter than a folded elbow, and the last few percent come slower and slower, so an arm never snaps straight
      d.copy(t).sub(root); let l = d.length(); const lo = Math.sqrt(L.ua * L.ua + L.la * L.la + 2 * L.ua * L.la * Math.cos(FOLD)); if (l < lo) { d.addScaledVector(glo(V(k * 0.45, -0.3, 0.85)), (lo - l) * 1.5); l = lo; } d.normalize(); const e = l / full - 0.95; if (e > 0) l = lerp(full * (1 - 0.049 * Math.exp(-e / 0.049)) - full * 0.001, Math.min(l, full * 0.9985), w);
      const n = loc(d), nat = glo(this.elbowWay(n, k)); if (H) nat.lerp(H.pole, w).addScaledVector(d, -nat.dot(d)).normalize();
      let p = nat.clone(); if (i) p.applyAxisAngle(d, help); else if (pole) { p.copy(pole).addScaledVector(d, -d.dot(pole)); const sure = step(0, 0.25, p.length()); if (sure) { p.normalize(); let a = held(Math.atan2(V().crossVectors(nat, p).dot(d), nat.dot(p)), 62 * RAD) * sure * (1 - w); for (let g = 0; g < 3; g++) { const c = loc(p.copy(nat).applyAxisAngle(d, a)); a *= 1 - clamp(Math.max(c.y - cap(n), -c.x * k - 0.15) * 1.5, 0, 0.6); } p.copy(nat).applyAxisAngle(d, a); } else p.copy(nat); }
      // elbows stay out of the ribs and out of the ground
      const clear = (p) => { for (let g = 0; g < 3; g++) { r = bend(d, l, p); const dep = firm ? 0 : this.clearBody(loc(V().copy(r.el).sub(root)), k, 0.045 + fat), dig = Math.max(0, this.floor + 0.045 - r.el.y); if (dep + dig < 0.002) break; p.addScaledVector(V(k, 0, 0).applyQuaternion(cq), dep * 5).addScaledVector(Y, dig * 8).addScaledVector(d, -p.dot(d)).normalize(); } return r; }; r = clear(p);
      // a hand turned further than forearm and wrist allow: the elbow swings round to help
      const lack = (r) => Math.min(1.5, Math.max(0, r.far - 1) + Math.max(0, Math.abs(r.T) - WRIST.twist) * 0.6 * r.sure), need = i || cast || !hd || w === 1 ? 0 : step(0, 0.5, lack(r)); if (need) { let sum = 1e-9, at = 0; const own = r.p; for (let a = -60; a <= 60; a += 20) { const o = a ? bend(d, l, V().copy(own).applyAxisAngle(d, a * RAD)) : r, c = loc(o.p), v = loc(V().copy(o.el).sub(root)), bad = firm ? 0 : this.clearBody(v, k, 0.03), g = Math.exp(-(((a / 50) ** 2) * (pole ? 6 : 0.5) + 2.5 * lack(o) + 9 * Math.max(0, c.y - cap(n)) + 6 * Math.max(0, -c.x * k - 0.1) + bad * 40) / 0.4); sum += g; at += g * a; } r = clear(V().copy(own).applyAxisAngle(d, (at / sum) * need * (1 - w) * RAD)); }
      if (!i) help = Math.atan2(V().crossVectors(nat, r.p).dot(d), nat.dot(r.p)); // settled once; the other rounds only bring the palm to its place
      if (r.over > 1) { r.ry /= r.over; r.rz /= r.over; }
      const an = Math.hypot(r.ry, r.rz), h = r.F.multiply(q.setFromAxisAngle(X, r.tw)); if (an > 1e-6) h.multiply(q.setFromAxisAngle(V(0, r.ry / an, r.rz / an), an)); out.hd = V(1, 0, 0).applyQuaternion(h); out.pv = V(0, 1, 0).applyQuaternion(h);
      if (!firm) { // the middle of the forearm stays out of a belly too, and fingers lie along a body instead of poking into it
        const wr = V().copy(r.el).addScaledVector(r.fd, L.la), v = loc(V().copy(r.el).lerp(wr, 0.55).sub(root)), was = v.clone(); if (this.clearBody(v, k, 0.04 + fat)) shove.addScaledVector(glo(v.sub(was)), 1.5); if (dir) { v.copy(wr).addScaledVector(out.hd, L.palm * 2).sub(root).applyQuaternion(ci); was.copy(v); if (this.clearBody(v, k, 0.03)) { glo(v.sub(was)); tip.addScaledVector(v, 0.5 / L.palm); shove.addScaledVector(v, 0.35); } }
      }
      if (hd) hd = i ? hd.clone().add(out.hd).normalize() : out.hd;
    }
    return Object.assign(out, { root, side: r.p, el: r.el, wr: V().copy(root).addScaledVector(d, V().copy(r.el).addScaledVector(r.fd, L.la).sub(root).dot(d)), bend: r.bend, roll: V().copy(r.bend).applyAxisAngle(r.fd, r.tw * 0.8) });
  }
  // The collarbone: lifts once the upper arm (u, chest frame) passes 60 degrees, slides forward with a reach and round with a hand across the chest.
  shrug(u, k) { const x = Math.acos(clamp(-u.y, -1, 1)) - 1.05, up = 0.15 * (x + Math.sqrt(x * x + 0.05)) - 0.1, fw = 0.32 * Math.max(0, u.z) - 0.1 * Math.max(0, -u.z) + 0.15 * Math.max(0, -u.x * k); return Q().setFromAxisAngle(Y, -k * fw).multiply(Q().setFromAxisAngle(Z, k * up)); }
  // crossed forearms rest on each other instead of passing through
  uncross(arms, cq, firm) {
    const thick = 0.074 * this.sc, a = arms.L, b = arms.R, f = V(0, 0, 1).applyQuaternion(cq), over = clamp((V().copy(a.at).sub(b.at).dot(f) + 0.012) / 0.06, -1, 1), sg = Math.sign(over); // the hand further forward goes over the other; the closer they are to swapping, the less they push
    for (let i = 0; i < 2; i++) {
      const p = a.A.el, q = b.A.el, tip = (x) => V().copy(x.A.wr).addScaledVector(x.A.hd, this.len.palm * 1.3).sub(x.A.el), u = tip(a), v = tip(b), w = V().copy(p).sub(q), uu = u.dot(u), uv = u.dot(v), vv = v.dot(v), uw = u.dot(w), vw = v.dot(w), D = uu * vv - uv * uv, soft = 0.03 * uu * vv; let s = clamp((uv * vw - vv * uw + soft * 0.5) / (D + soft), 0, 1); const t = clamp((uv * s + vw) / vv, 0, 1); s = clamp((uv * t - uw) / uu, 0, 1);
      const d = V().copy(p).addScaledVector(u, s).sub(q).addScaledVector(v, -t), need = thick * (1 - 0.38 * step(0.75, 0.95, Math.max(s, t))), e = V().copy(d).addScaledVector(f, -d.dot(f)).multiplyScalar(sg).addScaledVector(f, need * 0.6).normalize(), z = d.dot(e) * sg, gap = need * need - d.lengthSq() + z * z; // the short way round: up or down past each other as well as forward
      const g = gap > 0 ? (Math.sqrt(gap) - z) * Math.abs(over) * step(0.02, 0.2, Math.min(s, t)) : 0; if (!(g > 0.002)) return;
      const out = (x, k, m) => { x.at.addScaledVector(e, (g * k) / Math.max(0.5, m)); x.A = x.solve(x.at); }; if (firm === 'L') out(b, -sg, t); else if (firm === 'R') out(a, sg, s); else if (sg > 0) out(a, 1, s); else out(b, 1, t);
    }
  }
  // distance a point (chest space, from the shoulder) sits inside the body; pushes it out
  clearBody(v, k, pad) {
    const S = this.sc, G = this.shape.girth, o = this.from[k], x = (v.x + o.x) / S, y = (v.y + o.y) / S, z = (v.z + o.z) / S, i = clamp((y - 0.8) / 0.05, 0, 13.999), a = G[i | 0], b = G[(i | 0) + 1], t = i % 1; if (y > 1.52 || y < 0.78) return 0;
    const fat = pad * (this.shape.limb || 1) / S, rx = lerp(a[0], b[0], t) + fat, z1 = lerp(a[1], b[1], t), z0 = lerp(a[2], b[2], t), zc = (z1 + z0) / 2, rz = (z1 - z0) / 2 + fat, e = (Math.abs(x / rx) ** 2.5 + Math.abs((z - zc) / rz) ** 2.5) ** 0.4; if (e >= 1) return 0;
    const m = lerp(1, 1 / Math.max(e, 0.05), Math.min(1, (1.52 - y) / 0.08, (y - 0.78) / 0.08)) - 1, dx = x * m * S, dz = (z - zc) * m * S; v.x += dx; v.z += dz; return Math.hypot(dx, dz);
  }
  // hands lie on a head, a hat or a neck, never in it: moves the palm out to the surface and lays the fingers along it
  clearHead(at, dir, palm) {
    const H = this.skull; if (!H) return; const S = this.sc, R = this.m.rest.Head.p, v = V().copy(at).sub(H.p).applyQuaternion(Q().copy(H.q).invert()).add(R).multiplyScalar(1 / S), up = step(1.54, 1.64, v.y), on = step(1.4, 1.5, v.y), cy = lerp(1.53, 1.7, up), rx = lerp(0.066, 0.1, up) + 0.03, rz = lerp(0.066, 0.118, up) + 0.03, ry = lerp(0.2, lerp(0.14, this.shape.top - 1.7, step(1.66, 1.74, v.y)) + 0.03, up), cz = lerp(0.03, 0.045, up); // the neck below, the head above
    const n = V(v.x / rx, (v.y - cy) / ry, (v.z - cz) / rz), e = n.length(); if (e > 1.45 || !on) return; const was = V().copy(at); const out = V(n.x / rx, n.y / ry, n.z / rz).normalize().applyQuaternion(H.q); if (e < 1) { n.multiplyScalar(1 / Math.max(e, 0.05)); at.copy(V(n.x * rx, n.y * ry + cy, n.z * rz + cz).multiplyScalar(S).sub(R).applyQuaternion(H.q).add(H.p)); at.lerpVectors(was, at.clone(), on); }
    const w = on * (1 - step(1.05, 1.45, e)); if (dir) { const into = dir.dot(out); if (into < 0) dir.addScaledVector(out, -into * w * 1.1); if (dir.lengthSq() < 1e-3) dir.set(0, 1, 0); dir.normalize(); } if (palm) palm.lerp(out.negate(), w * 0.8).normalize();
  }
  aimArm(s, A) { const d = this.d; d.aim(`UpperArm.${s}`, A.root, V().copy(A.el).sub(A.root), A.side); d.aim(`LowerArm.${s}`, A.el, V().copy(A.wr).sub(A.el), A.roll); d.aim(`Wrist.${s}`, A.wr, A.hd, A.pv); }
  // the arms of a clip go through the same rules as every other arm
  tidy() {
    const B = this.m.bones, r = this.m.rest, turn = (n) => B[n].getWorldQuaternion(Q()).multiply(Q().copy(r[n].q).invert()), cq = turn('Chest'); this.skull = { p: this.worldOf('Head'), q: turn('Head') }; this.points.chest = this.worldOf('Chest');
    for (const [s] of SIDES) { const S = this.worldOf(`UpperArm.${s}`), E = this.worldOf(`LowerArm.${s}`), W = this.worldOf(`Wrist.${s}`), wq = turn(`Wrist.${s}`), hd = V().copy(this.axis[s][2]).applyQuaternion(wq), l = V().copy(W).sub(S).normalize(), pole = E.sub(S); pole.addScaledVector(l, -pole.dot(l)); this.lay(s, this.arm(s, S, V().copy(W).addScaledVector(hd, this.len.palm), cq, { dir: hd, palm: V(0, -1, 0).applyQuaternion(wq), pole })); }
  }
  lay(s, A) { const P = this.points; this.limb[s] = A; this.aimArm(s, A); P[`shoulder${s}`] = A.root; P[`elbow${s}`] = A.el; P[`wrist${s}`] = A.wr; P[`hand${s}`] = V().copy(A.wr).addScaledVector(A.hd, this.len.palm); }
  // The last look at both arms, after every blend: an elbow folds one way and only so far, a hand stays within reach of its forearm.
  guard() {
    const B = this.m.bones, r = this.m.rest;
    for (const [s] of SIDES) {
      const [au, al, ah] = this.axis[s], U = B[`UpperArm.${s}`], L = B[`LowerArm.${s}`], W = B[`Wrist.${s}`], ru = r[U.name].q, rl = r[L.name].q, rw = r[W.name].q, e = Q().copy(ru).multiply(L.quaternion).multiply(Q().copy(rl).invert()), f = V().copy(al).applyQuaternion(e), fold = f.angleTo(au), q = Q(); let fix = false;
      const g = V().copy(f).addScaledVector(au, -f.dot(au)), z = V(0, 0, 1).addScaledVector(au, -au.z), off = Math.atan2(V().crossVectors(g, z).dot(au), g.dot(z)), roll = Math.sign(off) * Math.max(0, Math.abs(off) - 0.2) * step(0.12, 0.3, fold); if (Math.abs(roll) > 1e-3) { U.quaternion.multiply(Q().copy(ru).invert().multiply(q.setFromAxisAngle(au, -roll)).multiply(ru)); e.premultiply(q.setFromAxisAngle(au, roll)); f.copy(al).applyQuaternion(e); fix = true; } // the upper arm rolls until the hinge faces the fold
      if (fold > FOLD + 0.06) { e.premultiply(q.setFromAxisAngle(V().crossVectors(f, au).normalize(), fold - FOLD - 0.06)); fix = true; } if (fix) L.quaternion.copy(ru).invert().multiply(e).multiply(rl);
      const h = Q().copy(rl).multiply(W.quaternion).multiply(Q().copy(rw).invert()), v = V().copy(ah).applyQuaternion(h), bent = v.angleTo(al), n = V(0, -1, 0).applyQuaternion(h), m = V().copy(v).addScaledVector(al, -v.dot(al)).normalize(), up = Math.abs(m.dot(n)), lim = 1.06 / Math.hypot(up / WRIST.flex, Math.sqrt(Math.max(0, 1 - up * up)) / WRIST.side); if (bent > lim) { h.premultiply(q.setFromAxisAngle(V().crossVectors(v, al).normalize(), bent - lim)); W.quaternion.copy(rl).invert().multiply(h).multiply(rw); }
    }
  }

  // j: pelvis {p,q}, chest q, head q, hand/ankle targets, poles. Whole body follows from these.
  pose(j) {
    const { m, d } = this, r = m.rest, t = V(), P = this.points; this.posed = true;
    const put = (n, pos, fq) => d.put(n, pos, Q().copy(fq).multiply(r[n].q));
    const from = (n, pos, fq, child) => V().copy(r[child].p).sub(r[n].p).applyQuaternion(fq).add(pos);
    const base = V().copy(j.pelvis), pel = (v) => V().copy(v).sub(this.crotch).applyQuaternion(j.pelvisQ).add(base), full = (this.len.ul + this.len.ll) * 0.988;
    // standing legs are never locked: if a foot on the ground is out of reach the hips come down to it
    if (j.pelvisQ && V(0, 1, 0).applyQuaternion(j.pelvisQ).y > 0.8) { let drop = 0; for (const [s] of SIDES) { const a = j[`ankle${s}`]; if (a.y > this.floor + 0.1) continue; const h = pel(r[`UpperLeg.${s}`].p), f = Math.hypot(h.x - a.x, h.z - a.z); if (f < full) drop = Math.max(drop, h.y - a.y - Math.sqrt(full * full - f * f)); } base.y -= Math.min(drop, 0.07); }
    put('Body', pel(r.Body.p), j.pelvisQ); put('Hips', pel(r.Hips.p), j.pelvisQ);
    const qa = Q().slerpQuaternions(j.pelvisQ, j.chestQ, 0.28), qt = Q().slerpQuaternions(j.pelvisQ, j.chestQ, 0.68), rel = j.chestQ.angleTo(j.headQ), hq = rel > 1.15 ? Q().slerpQuaternions(j.chestQ, j.headQ, 1.15 / rel) : j.headQ, qn = Q().slerpQuaternions(j.chestQ, hq, 0.45);
    const pa = pel(r.Abdomen.p); put('Abdomen', pa, qa);
    const pt = from('Abdomen', pa, qa, 'Torso'); put('Torso', pt, qt);
    const pc = from('Torso', pt, qt, 'Chest'); put('Chest', pc, j.chestQ);
    const pn = from('Chest', pc, j.chestQ, 'Neck'); put('Neck', pn, qn);
    const ph = from('Neck', pn, qn, 'Head'); put('Head', ph, hq);
    P.pelvis = pel(r.Hips.p); P.chest = pc; P.neck = pn; P.head = ph;
    const lying = V(0, 1, 0).applyQuaternion(j.pelvisQ).y < 0.6, arms = {}; this.skull = { p: ph, q: hq };
    for (const [s, k] of SIDES) {
      const sh = from('Chest', pc, j.chestQ, `Shoulder.${s}`), at = j[`hand${s}`], dir = j[`handDir${s}`], way = j[`elbow${s}`], ci = Q().copy(j.chestQ).invert(), g = V().copy(at).sub(from('Chest', pc, j.chestQ, `UpperArm.${s}`)); if (dir) g.addScaledVector(dir, -this.len.palm); g.applyQuaternion(ci); // roughly where the upper arm will go
      const l = clamp(g.length(), 0.15, (this.len.ua + this.len.la) * 0.99), gx = (this.len.ua ** 2 - this.len.la ** 2 + l * l) / (2 * l), n = g.normalize(), gp = this.elbowWay(n, k); if (way) gp.add(V().copy(way).applyQuaternion(ci)).addScaledVector(n, -gp.dot(n)).normalize(); const u = n.multiplyScalar(gx).addScaledVector(gp, Math.sqrt(Math.max(0, this.len.ua ** 2 - gx * gx))).normalize();
      const qs = Q().copy(j.chestQ).multiply(this.shrug(u, k)); put(`Shoulder.${s}`, sh, qs);
      const root = from(`Shoulder.${s}`, sh, qs, `UpperArm.${s}`), solve = (at) => this.arm(s, root, at, j.chestQ, { dir: j[`handDir${s}`], palm: j[`palm${s}`], pole: j[`elbow${s}`], firm: j.firm === s, free: j.free === true || j.free === s }); arms[s] = { at: V().copy(j[`hand${s}`]), solve, A: solve(j[`hand${s}`]) };
    }
    this.uncross(arms, j.chestQ, j.firm);
    for (const [s, k] of SIDES) {
      this.lay(s, arms[s].A);

      const hip = pel(r[`UpperLeg.${s}`].p), kn = V(), an = V(), at = V().copy(j[`ankle${s}`]), gq = j[`foot${s}`]; let fq, kb;
      for (let i = 0; i < 2; i++) {
        // knees fold forward: whatever pole was asked for stays within 60 degrees of that
        const dl = V().copy(at).sub(hip).normalize(), nat = V(k * 0.12, 0, 1).applyQuaternion(j.pelvisQ), dn = V(0, -1, 0).applyQuaternion(j.pelvisQ); nat.applyQuaternion(Q().setFromUnitVectors(dn, dl)); nat.addScaledVector(dl, -nat.dot(dl)).normalize();
        const kp = V().copy(j[`knee${s}`] || nat); kp.addScaledVector(dl, -kp.dot(dl)); if (kp.lengthSq() < 1e-5) kp.copy(nat); kp.normalize(); const a = Math.atan2(V().crossVectors(nat, kp).dot(dl), nat.dot(kp)), lim = 60 * RAD; if (Math.abs(a) > lim) kp.copy(nat).applyAxisAngle(dl, Math.sign(a) * lim);
        reach(hip, at, this.len.ul, this.len.ll, kp, kn, an);
        const dig = this.floor + 0.065 - kn.y; if (lying && dig > 0) { const u = V(0, 1, 0).addScaledVector(dl, -dl.y), at0 = clamp(a, -lim, lim); if (u.lengthSq() > 1e-3) { let turn = Math.atan2(V().crossVectors(nat, u).dot(dl), nat.dot(u)) - at0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); kp.copy(nat).applyAxisAngle(dl, clamp(at0 + clamp(turn, -dig * 9, dig * 9), -85 * RAD, 85 * RAD)); reach(hip, at, this.len.ul, this.len.ll, kp, kn, an); } } // lying down, a leg rolls out sideways before its knee goes under
        kb = kp;
        const shin = V().copy(an).sub(kn).normalize(), up = V().copy(shin).negate(), front = V().copy(kb).addScaledVector(up, -kb.dot(up)).normalize(), rest = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, front), up, front));
        const limp = j.limp ?? (lying ? 0.45 : 0), flat = !gq && !limp ? 1 - step(this.floor + 0.1, this.floor + 0.2, at.y) : 0; fq = gq ? Q().copy(gq) : rest.clone().multiply(Q().setFromAxisAngle(Y, limp ? k * 0.45 : 0)).multiply(Q().setFromAxisAngle(X, limp)); if (flat) { const f = V(kb.x, 0, kb.z).addScaledVector(V(0, 0, 1).applyQuaternion(j.pelvisQ).setY(0), 0.4); if (f.lengthSq() > 1e-4) fq.slerp(frameQ(f.normalize(), Y), flat); } if (gq) { const w = rest.angleTo(fq); if (w > 1.3) fq.copy(rest.slerp(fq, 1.3 / w)); }
        // soles meet the ground: never through it, never a finger above it
        let low = 9; for (const p of this.sole) low = Math.min(low, V(p.x * k, p.y, p.z).applyQuaternion(fq).y); low += an.y - this.floor; if (low < -0.02 && !gq) { const lie = Math.min(1.25, -low * 7); fq.multiply(Q().setFromAxisAngle(X, lie)); low = 9; for (const p of this.sole) low = Math.min(low, V(p.x * k, p.y, p.z).applyQuaternion(fq).y); low += an.y - this.floor; }
        if (i || low > 0.02 || (low >= 0 && low < 0.003)) break; at.y -= low - 0.001;
      }
      d.aim(`UpperLeg.${s}`, hip, V().copy(kn).sub(hip), kb); d.aim(`LowerLeg.${s}`, kn, V().copy(an).sub(kn), kb);
      const a0 = V(r[`LowerLeg.${s}`].p.x, 0.0705, r[`Foot.${s}`].p.z); put(`Foot.${s}`, V().copy(r[`Foot.${s}`].p).sub(a0).applyQuaternion(fq).add(an), fq);
      P[`hip${s}`] = hip; P[`knee${s}`] = kn; P[`ankle${s}`] = an;
    }
  }

  // clip playback for story scenes, always cross-faded
  play(name, { fade = 0.25, speed = 1, once = false } = {}) {
    const c = this.m.clips[name]; if (!c) return;
    const a = this.m.mixer.clipAction(c); this.goHome();
    if (this.action === a) return a;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true; a.timeScale = speed;
    a.play(); if (this.action) a.crossFadeFrom(this.action, fade, false);
    return (this.action = a);
  }
  // ---- clip mode: root stands somewhere, a clip plays, then hands and head are aimed on top ----
  stand(x, z, yaw, y = 0) { this.root.position.set(x, y, z); this.root.rotation.set(0, yaw, 0); return this; }
  // remember the body as it is now, so the next clip or pose grows out of it instead of snapping
  hold(seconds) {
    this.snap = []; this.snapT = 0; this.snapLen = seconds;
    this.root.updateMatrixWorld(true);
    for (const b of this.bones) { if (b.name === 'Root' || /Index|Middle|Ring|Pinky|Thumb/.test(b.name)) continue; const top = b.parent.name === 'Root'; this.snap.push([b, top, top ? b.matrixWorld.clone() : null, b.position.clone(), b.quaternion.clone()]); }
    return this;
  }
  // The mixer leaves a bone alone when its track did not change, or when it has none. So a hand-built pose is cleared
  // before a clip takes over, and everything laid on top of a clip (blends, armTo, lookAt) is lifted off before the next frame.
  goHome() {
    if (!this.posed) return; this.posed = this.kept = false; for (const [b, p, q, finger] of this.home) if (!finger) { b.position.copy(p); b.quaternion.copy(q); }
    const a = this.action; if (a && a.isRunning()) { const t = a.time; a.stop(); a.play(); a.time = t; }
  }
  tick(dt) {
    this.goHome(); if (this.kept) for (const [b, p, q] of this.pure) { b.position.copy(p); b.quaternion.copy(q); }
    this.m.mixer.update(dt); for (const [b, p, q] of this.pure) { p.copy(b.position); q.copy(b.quaternion); } this.kept = true; this.dt = dt; this.swung = { ...this.swing }; this.root.updateMatrixWorld(true); this.tidy(); this.blend(dt);
  }
  // same idea for hand-built poses: root goes back to the origin because pose() works in world space
  strike(j, dt) { this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.updateMatrixWorld(true); this.dt = dt; this.swung = { ...this.swing }; this.pose(j); this.blend(dt); }
  blend(dt) {
    if (this.snap) {
      this.snapT += dt; const w = 1 - smooth(clamp(this.snapT / this.snapLen, 0, 1)), M = new THREE.Matrix4(), p = V(), q = Q(), sc = V();
      this.root.updateMatrixWorld(true);
      for (const [b, top, wm, lp, lq] of this.snap) {
        if (top) M.copy(b.parent.matrixWorld).invert().multiply(wm).decompose(p, q, sc); else { p.copy(lp); q.copy(lq); }
        b.position.lerp(p, w); b.quaternion.slerp(q, w); b.updateMatrix(); if (top) b.updateWorldMatrix(false, false);
      }
      if (w <= 0) this.snap = null;
    }
    this.guard(); this.after(dt);
  }
  after(dt) { this.root.updateMatrixWorld(true); this.face?.tick(dt); this.skirt?.tick(dt); this.ground(); }
  ground() { // contact patches under the feet, and under the body when it is down
    if (!this.blob.visible) return; const M = new THREE.Matrix4(), one = (i, x, y, z, rx, rz, yaw, far) => { const k = clamp(1 - (y - this.floor) / far, 0, 1); this.blob.setMatrixAt(i, M.compose(V(x, this.floor + 0.012, z), Q().setFromAxisAngle(Y, yaw), V(rx * k, 1, rz * k))); };
    SIDES.forEach(([s], i) => { const f = this.worldOf(`Foot.${s}`), z = V(0, 0, 1).applyQuaternion(this.m.bones[`Foot.${s}`].getWorldQuaternion(Q()).multiply(Q().copy(this.m.rest[`Foot.${s}`].q).invert())); one(i, f.x + z.x * 0.07, f.y - 0.02, f.z + z.z * 0.07, 0.1, 0.19, Math.atan2(z.x, z.z), 0.3); });
    const a = this.worldOf('Hips'), b = this.worldOf('Neck'); one(2, (a.x + b.x) / 2, (a.y + b.y) / 2 - 0.1, (a.z + b.z) / 2, 0.3, 0.52, Math.atan2(b.x - a.x, b.z - a.z), 0.4); this.blob.instanceMatrix.needsUpdate = true;
  }
  worldOf(n) { return this.m.bones[n].getWorldPosition(V()); }
  // middle of the palm and how the hand is turned (z = fingers, -y = palm side), for hanging things on
  palmOf(s) { const b = this.m.bones[`Wrist.${s}`], q = b.getWorldQuaternion(Q()).multiply(this.m.rest[`Wrist.${s}`].q.clone().invert()), k = s === 'L' ? 1 : -1; return { p: b.getWorldPosition(V()).add(V(k * this.len.palm, -0.03, 0).applyQuaternion(q)), q: q.multiply(Q().setFromAxisAngle(Y, k * Math.PI / 2)) }; }
  dirOf(v) { return V().copy(v).applyQuaternion(this.root.quaternion); }
  armTo(s, target, w = 1, dir, palm) {
    if (w <= 0) return;
    const names = ['UpperArm', 'LowerArm', 'Wrist'].map((n) => this.m.bones[`${n}.${s}`]), was = names.map((b) => b.quaternion.clone()), at = names.map((b) => b.position.clone()), cq = this.m.bones.Chest.getWorldQuaternion(Q()).multiply(Q().copy(this.m.rest.Chest.q).invert()), root = this.worldOf(`UpperArm.${s}`);
    this.points.chest = this.worldOf('Chest'); const hb = this.m.bones.Head; this.skull = { p: hb.getWorldPosition(V()), q: hb.getWorldQuaternion(Q()).multiply(Q().copy(this.m.rest.Head.q).invert()) }; this.aimArm(s, (this.limb[s] = this.arm(s, root, target, cq, { dir: dir || V().copy(target).sub(root).normalize(), palm })));
    names.forEach((b, i) => { b.quaternion.copy(was[i].slerp(b.quaternion, w)); b.position.copy(at[i]); }); this.guard();
    this.root.updateMatrixWorld(true);
  }
  lookAt(target, w = 1, roll = 0) {
    const b = this.m.bones.Head, p = this.worldOf('Head').add(V(0, 0.1, 0)), rest = this.m.rest.Head.q, chest = this.m.bones.Chest.getWorldQuaternion(Q()).multiply(Q().copy(this.m.rest.Chest.q).invert());
    const d = V().copy(target).sub(p).normalize().applyQuaternion(Q().copy(chest).invert()); // relative to the chest, inside what a neck can do
    const yaw = clamp(Math.atan2(d.x, d.z), -1.1, 1.1), pitch = clamp(Math.asin(clamp(d.y, -1, 1)), -0.6, 0.5);
    const q = Q().copy(chest).multiply(Q().setFromAxisAngle(Y, yaw * 0.88)).multiply(Q().setFromAxisAngle(X, -pitch * 0.85)).multiply(Q().setFromAxisAngle(Z, roll)).multiply(rest); // the eyes do the last bit
    const local = b.parent.getWorldQuaternion(Q()).invert().multiply(q);
    b.quaternion.slerp(local, w); b.updateMatrix(); b.updateWorldMatrix(false, true); this.face?.gaze(w > 0.3 ? target : null);
  }
  dispose() { this.root.removeFromParent(); this.m.meshes.forEach((x) => { x.geometry.dispose(); x.material.dispose(); }); this.face?.g.traverse((x) => x.geometry?.dispose()); this.face?.geo.dispose(); this.face?.skin.material.dispose(); this.face?.white.dispose(); this.blob.dispose(); this.loose?.removeFromParent(); this.loose?.geometry.dispose(); this.m.skeleton.dispose(); }
}

// put a look together: pick parts, tailor them, shape the body, bake one mesh per cloth
function build(o, file, { hatless, tint, cast, light }) {
  if (hatless) o = { ...o, helmet: false }; // the helmet comes off too, his own head is under it
  const K = new Kit(raw(file)), paint = { ...SKIN, ...o.paint, ...tint }, drop = o.drop || /^$/, from = (part) => { const f = o[part] ? [].concat(o[part]).find((x) => files[x]) : file; return o.helmet ? file : f || file; };
  for (const part of ['body', 'legs', 'feet']) K.take(from(part), (p) => p.part === part && !drop.test(`${part}/${p.mat}`), paint, o.kinds);
  let hf = from('head'); if (hf === 'farmer' && hatless) hf = files.hoodie ? 'hoodie' : 'casual'; const hp = { ...paint, ...o.headPaint };
  K.take(hf, (p) => p.part === 'head' && !(/Beige|^Red$/.test(p.mat) && hf === 'farmer') && !drop.test(`head/${p.mat}`), hp, { Beige: 'felt', Red: 'leather', ...o.kinds, ...o.headKinds });
  if (!o.helmet) for (const p of K.pick('head/Eye|Eyebrows|Brown|Hair_White|Hair_Brown')) p.tris = p.tris.filter((t) => { const c = [0, 1, 2].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3); return !(c[2] > 0.128 && c[1] > 1.67 && c[1] < 1.728 && Math.abs(c[0]) < 0.082); });
  taper(K, o.lady); K.hatless = hatless; if (hf === 'farmer' && o.head === 'farmer') cowboy(K, '#dcc79c', '#a63d2f'); o.trim?.(K); hands(K, raw(file).at, { lady: o.lady, light, glove: o.glove }); arms(K, { file: from('body'), at: raw(from('body')).at, lady: o.lady, light, share: share(K.joint, raw(file).at) }); if (cast) K.onArm(plaster);
  const out = { geo: {}, wide: o.wide || 1, top: 1.8, hat: K.parts.some((p) => p.mat === 'hat') }; for (const p of K.pick('head')) for (const t of p.tris) for (const v of t) if (Math.hypot(v[0], v[2] - 0.04) < 0.07) out.top = Math.max(out.top, v[1]);
  if (o.dress) { out.skirt = K.pick('legs/LimeGreen').flatMap((p) => p.tris); K.pick('legs/LimeGreen').forEach((p) => (p.tris = [])); shorts(K, new THREE.Color(o.dress).multiplyScalar(0.72)); }
  const fx = [], fz = []; for (const p of K.pick('feet')) for (const t of p.tris) for (const v of t) if (v[1] < 0.05 && v[0] > 0) { fx.push(v[0]); fz.push(v[2]); }
  const x0 = Math.min(...fx), x1 = Math.max(...fx), z0 = Math.min(...fz), z1 = Math.max(...fz); out.sole = [[x0 + 0.015, z0 + 0.01], [x1 - 0.015, z0 + 0.01], [x0 + 0.02, z1 - 0.03], [x1 - 0.02, z1 - 0.03], [(x0 + x1) / 2, z1]];
  const skins = K.pick('head/Skin|Skin_Darker'), bl = blush(o), tc = new THREE.Color(); for (const p of skins) if (p.mat === 'Skin_Darker') p.color = K.pick('head/Skin')[0].color.clone();
  if (!o.helmet) { out.relief = RELIEF[hf] ||= new Relief(skins.flatMap((p) => p.tris)); const E = EYE; for (const k of [1, -1]) K.cut('head/Skin|Skin_Darker', { x: k > 0 ? [E.x0, E.x1] : [-E.x1, -E.x0], y: [E.y0, E.y1], z: [0.06, I] }); }
  // body shape, by which bone a corner hangs from
  const B = {}; for (const n in K.joint) { const j = K.joint[n]; B[j] = /Hips|Body|Abdomen|Torso|Chest/.test(n) ? 't' : /Shoulder/.test(n) ? 's' : /UpperArm|LowerArm/.test(n) ? 'a' : /UpperLeg|LowerLeg/.test(n) ? 'l' : n === 'Head' ? 'h' : 'o'; }
  const wd = o.wide || 1, limb = o.limb || 1 + (wd - 1) * 0.6, belly = o.belly || 0, hs = o.headShape && headM(o.headShape), hv = V();
  if (wd !== 1 || limb !== 1 || belly || hs) K.each((v) => { const w = { t: 0, s: 0, a: 0, l: 0, h: 0, o: 0 }; for (let i = 0; i < 4; i++) w[B[v[6 + i]]] += v[10 + i]; const [x, y, z] = v, tw = 1 + (wd - 1) * (w.t + w.s * 0.6), b = belly * Math.exp(-(((y - 1.1) / 0.11) ** 2)) * w.t, sx = Math.sign(x);
    v[0] = x * tw + x * b * 1.6; v[2] = 0.045 + (z - 0.045) * tw + (z > 0.05 ? b * (1 - Math.min(1, (x / 0.2) ** 2)) : 0); if (w.a) { v[1] += (y - 1.432) * (limb - 1) * w.a; v[2] += (z - 0.06) * (limb - 1) * w.a; } if (w.l) { v[0] += (x - sx * 0.115) * (limb - 1) * w.l; v[2] += (z - 0.06) * (limb - 1) * w.l; }
    if (hs && w.h > 0) { hv.set(x, y, z).applyMatrix4(hs); v[0] = lerp(v[0], hv.x, w.h); v[1] = lerp(v[1], hv.y, w.h); v[2] = lerp(v[2], hv.z, w.h); } });
  // how thick the body is at every height, so hands and arms can stay outside it: [half width, front, back] every 5 cm from the thighs to the shoulders
  out.limb = limb; out.girth = [...Array(15)].map(() => [0, -9, 9]); K.each((v, p) => { if (p.part !== 'body' && p.part !== 'legs') return; let w = 0; for (let i = 0; i < 4; i++) if (/t|l/.test(B[v[6 + i]])) w += v[10 + i]; if (w < 0.65) return; const y = (v[1] - 0.8) / 0.05; for (let i = Math.max(0, Math.ceil(y - 1.1)); i <= Math.min(14, y + 1.1); i++) { const g = out.girth[i]; g[0] = Math.max(g[0], Math.abs(v[0])); g[1] = Math.max(g[1], v[2]); g[2] = Math.min(g[2], v[2]); } });
  out.girth.forEach((g, i, G) => { if (!g[0]) G[i] = G.slice(0, i).reverse().find((o) => o[0]) || G.find((o) => o[0]); });
  K.each(share(K.joint, raw(file).at));
  const by = {}; for (const p of K.parts) if (p.tris.length) (by[p.kind] ||= []).push(p);
  for (const kind in by) {
    const n = by[kind].reduce((s, p) => s + p.tris.length, 0) * 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), J = new Uint16Array(n * 4), W = new Float32Array(n * 4), a = V(), b = V(), c = V(); let i = 0;
    for (const p of by[kind]) for (const t of p.tris) { a.set(t[0][0], t[0][1], t[0][2]); b.set(t[1][0], t[1][1], t[1][2]).sub(a); c.set(t[2][0], t[2][1], t[2][2]).sub(a); b.cross(c).normalize(); for (const v of t) { P.set([v[0], v[1], v[2]], i * 3); N.set([b.x, b.y, b.z], i * 3); if (kind === 'skin') bl(v[0], v[1], v[2], tc).multiply(p.color); else { tc.copy(p.color); if (o.worn) wear(v, p, tc, K.ax(0.335)); } C.set([tc.r, tc.g, tc.b], i * 3); J.set(v.slice(6, 10), i * 4); W.set(v.slice(10, 14), i * 4); i++; } }
    const g = (out.geo[kind] = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  }
  return out;
}

// Resting poses in the scenes' local sheet format (x his left, y up, z forward): LIE.back(h, t) and so on.
const breathe = (t) => Math.sin(t * 1.5) * 0.012;
export const LIE = {
  back: (h, t) => ({ pelvis: [0, 0.108, 0], hips: [-1.52, 0, 0], chest: [-1.5 + breathe(t), 0.05, 0], head: [-1.38, 0.35, 0.05], ankleL: [0.2, 0.062, 0.82], ankleR: [-0.17, 0.062, 0.76], kneeL: [0.35, 1, 0.1], kneeR: [-0.6, 1, 0.1], handL: [0.5, 0.04, -0.12], handR: [-0.42, 0.04, -0.66], elbowL: [0.6, -0.4, -0.5], elbowR: [-1, -0.4, 0.3], handDirL: [0.45, 0, 0.7], handDirR: [-0.1, 0, -1], palmL: [0, 1, 0], palmR: [0, 1, 0] }),
  side: (h, t) => ({ pelvis: [0, (h.lady ? 0.19 : 0.176) * (h.shape.wide || 1), 0], hips: [0, 1.5, -1.43], chest: [0.1 + breathe(t), 1.35, -1.36], head: [0.25, 1.35, -1.78], ankleL: [0.06, 0.055, 0.8], ankleR: [0.24, 0.07, 0.62], kneeL: [1, 0, 0], kneeR: [1, 0.15, 0], handL: [0.52, 0.035, -0.52], handR: [0.36, 0.088, -0.2], handDirR: [0.7, 0.05, 0.5], elbowL: [0, -0.2, 1], elbowR: [-0.6, 0.8, 0.3], palmL: [0, 1, 0], palmR: [0, -1, 0] }),
  front: (h, t) => ({ pelvis: [0, 0.01 + 0.142 * (h.shape.wide || 1), 0], hips: [1.55, 0, 0], chest: [1.53 + breathe(t), 0, 0.06], head: [1.42, 0.1, 0.95], ankleL: [0.17, 0.075, -0.8], ankleR: [-0.2, 0.075, -0.74], kneeL: [0.35, -1, 0], kneeR: [-0.6, -0.8, 0], handL: [0.44, 0.068, 0.76], handDirL: [0.1, 0.1, 1], handR: [-0.38, 0.045, 0.06], handDirR: [-0.1, 0.05, -1], elbowL: [1, 0.1, -0.4], elbowR: [-1, 0.3, 0.2], palmL: [0, -1, 0], palmR: [0, 1, 0] }),
};
