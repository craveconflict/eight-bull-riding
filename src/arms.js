// Arms from the shoulder to the wrist ring, sleeves included. The rigs come with six-sided arms that fold flat at the elbow and pinch at the wrist,
// so every human loses them just past the shoulder and gets these, hung on the same bones. Builder space, before the body is shaped.
// A place along the arm is s: 0 shoulder joint, 1 elbow, 2 wrist. A ring has 12 corners: 0 thumb side (front), 3 back of the hand (up),
// 6 little finger side (where the elbow points), 9 palm side (down).
import * as THREE from 'three';
import { wristRing } from './hands.js';

const N = 12, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// s, half widths to the front, up, back and down, how flat the planes are, corners that stick out: { corner: metres }, and how far the front slides along
// the arm: inside the elbow two rings meet in one crease and their neighbours stand back, so there is no lip to fold over
const MAN = [
  [0.22, 0.0475, 0.075, 0.063, 0.0435, 0.4], [0.35, 0.052, 0.071, 0.06, 0.046, 0.5], [0.5, 0.0555, 0.0605, 0.0575, 0.05, 0.6], [0.66, 0.0565, 0.05, 0.0545, 0.05, 0.6], [0.82, 0.049, 0.045, 0.0495, 0.0475, 0.5], [0.91, 0.0425, 0.0455, 0.0445, 0.047, 0.5, 0, -0.014],
  [0.95, 0.0435, 0.0475, 0.0445, 0.048, 0.45, { 6: 0.001, 2: 0.0025, 10: 0.0025, 3: 0.0025, 9: 0.0025 }, 0.0125], [1.05, 0.0435, 0.049, 0.0445, 0.0485, 0.45, { 6: 0.0018, 2: 0.0025, 10: 0.0025, 3: 0.0025, 9: 0.0025 }, -0.0115], [1.1, 0.0425, 0.052, 0.042, 0.0485, 0.5, { 6: 0.002 }, 0.012], [1.22, 0.05, 0.051, 0.0415, 0.0485, 0.55, { 1: 0.0015, 6: 0.0015 }], [1.38, 0.048, 0.0465, 0.041, 0.0455, 0.6], [1.55, 0.043, 0.0385, 0.0385, 0.0385, 0.6],
  [1.72, 0.0375, 0.0305, 0.0355, 0.0305, 0.55], [1.87, 0.0335, 0.0243, 0.0335, 0.0243, 0.3, { 5: 0.0025, 4: 0.0015 }]];
const LADY = [
  [0.2, 0.0415, 0.056, 0.042, 0.031, 0.35], [0.33, 0.042, 0.053, 0.044, 0.035, 0.45], [0.48, 0.0445, 0.0475, 0.0455, 0.0395, 0.5], [0.66, 0.044, 0.041, 0.0435, 0.0405, 0.5], [0.82, 0.0395, 0.038, 0.0405, 0.0385, 0.4], [0.91, 0.0355, 0.038, 0.0365, 0.0385, 0.4, 0, -0.012],
  [0.95, 0.0365, 0.0385, 0.0365, 0.039, 0.4, { 6: 0.001, 2: 0.0025, 10: 0.0025, 3: 0.0025, 9: 0.0025 }, 0.012], [1.05, 0.0365, 0.0395, 0.0365, 0.0395, 0.4, { 6: 0.0015, 2: 0.0025, 10: 0.0025, 3: 0.0025, 9: 0.0025 }, -0.0105], [1.1, 0.0352, 0.0415, 0.0345, 0.0395, 0.4, { 6: 0.0015 }, 0.01], [1.22, 0.0405, 0.0415, 0.035, 0.0395, 0.45, { 6: 0.001 }], [1.38, 0.0395, 0.0385, 0.0345, 0.0375, 0.5], [1.55, 0.0355, 0.0325, 0.0325, 0.0325, 0.5],
  [1.72, 0.0318, 0.0264, 0.0302, 0.0264, 0.45], [1.87, 0.0289, 0.0211, 0.0289, 0.0211, 0.3, { 5: 0.002, 4: 0.001 }]];
// which bones carry a ring. The joints bend on the A bones alone and on rings that are close together, so nothing thins out
const HANG = [[0.12, { UpperArmA: 0.85, UpperArmB: 0.15 }], [0.36, { UpperArmA: 0.2, UpperArmB: 0.8 }], [0.46, { UpperArmB: 0.9, UpperArm: 0.1 }], [0.9, { UpperArm: 1 }], [0.92, { UpperArm: 1 }], [0.945, { LowerArmA: 1 }], [1.055, { LowerArmA: 1 }], [1.08, { LowerArmB: 1 }], [1.18, { LowerArmB: 1 }], [1.9, { LowerArm: 1 }], [2, { LowerArm: 0.5, Wrist: 0.5 }]];
const between = (T, s) => { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; return [T[i], T[i + 1], clamp((s - T[i][0]) / (T[i + 1][0] - T[i][0]), 0, 1)]; };
const weights = (s) => { const [a, b, t] = between(HANG, s), w = {}; for (const n in a[1]) w[n] = a[1][n] * (1 - t); for (const n in b[1]) w[n] = (w[n] || 0) + b[1][n] * t; return Object.entries(w).filter((e) => e[1] > 0.001); };

// One arm: where its rings go. at = raw(file).at, joint = raw(file).joint
class Arm {
  constructor(at, joint, lady, side) { this.k = side === 'L' ? 1 : -1; this.side = side; const r = wristRing(lady); this.T = [...(lady ? LADY : MAN), [2, r[0][2], r[3][1], r[0][2], r[3][1], 0]]; this.joint = joint; this.p = ['UpperArm', 'LowerArm', 'Wrist'].map((n) => at[`${n}.${side}`]); }
  mid(s) { const i = s < 1 ? 0 : 1; return new THREE.Vector3().lerpVectors(this.p[i], this.p[i + 1], s - i); }
  s(x) { const [a, b, c] = this.p.map((p) => p.x * this.k); return x < b ? (x - a) / (b - a) : 1 + (x - b) / (c - b); }
  hang(v, s) { const w = weights(s); for (let i = 0; i < 4; i++) { v[6 + i] = w[i] ? this.joint[`${w[i][0]}.${this.side}`] : 0; v[10 + i] = w[i]?.[1] || 0; } v[14] = 1; return v; }
  // 12 corners at s, pushed out by pad (a number, or a function of the corner). shift: half a corner on, so the skin between two rings stays taut whichever way the arm turns
  ring(s, pad = 0, shift = 0) {
    const [a, b, t] = between(this.T, s), c = this.mid(s), run = this.p[s < 1 ? 1 : 2].clone().sub(this.p[s < 1 ? 0 : 1]).normalize(), slide = (t === 1 ? b[7] : t === 0 && a[7]) || 0, R = [1, 2, 3, 4, 5].map((n) => lerp(a[n], b[n], t)), bump = (i) => lerp(a[6]?.[i % N] || 0, b[6]?.[i % N] || 0, t);
    const out = Array.from({ length: N }, (_, j) => {
      const i = j + shift, A = (i / N) * Math.PI * 2, C = Math.cos(A), S = Math.sin(A), z = C * R[C > 0 ? 0 : 2], y = S * R[S > 0 ? 1 : 3], r = Math.hypot(y, z), d = Math.abs(i - 3 * Math.round(i / 3)), flat = d < 1 ? R[4] * (1 - 0.866 / Math.cos((d * Math.PI) / 6)) : 0;
      const l = r * (1 - flat) + (shift ? (bump(j) + bump(j + 1)) / 2 : bump(j)) + (typeof pad === 'function' ? pad(i) : pad); const g = slide * Math.max(0, C) ** 2; return this.hang([c.x + run.x * g, c.y + run.y * g + (y / r) * l, c.z + run.z * g + (z / r) * l, 0, y / r, z / r], s);
    }); out.shift = shift; return out;
  }
}
// the skin between two rings. Square on, a quad is split along the diagonal that bulges
const band = (a, b, k, out) => { for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length, p = a[i], q = b[i], r = b[j], s = a[j], far = (u, v) => Math.hypot(u[1] + v[1] - (p[1] + r[1] + q[1] + s[1]) / 2 + p[4] + s[4], u[2] + v[2] - (p[2] + r[2] + q[2] + s[2]) / 2 + p[5] + s[5]), way = b.shift - a.shift || far(q, s) - far(p, r); for (const t of way > 0 ? [[p, q, s], [q, r, s]] : [[p, q, r], [p, r, s]]) out.push(k > 0 ? t : [t[0], t[2], t[1]]); } };
const loft = (rings, k) => { const out = []; for (let i = 0; i < rings.length - 1; i++) band(rings[i], rings[i + 1], k, out); return out; };
// sew a ring onto the uneven edge the body was cut along: both go round the same way, the corner that comes next takes the triangle
const sew = (edge, ring, k) => {
  const turn = (P, from) => { const [y, z] = [1, 2].map((a) => P.reduce((n, v) => n + v[a], 0) / P.length), at = (v) => Math.atan2(v[1] - y, v[2] - z), near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b)); let i0 = 0; if (from !== undefined) P.forEach((v, i) => { if (Math.abs(near(at(v), from) - from) < Math.abs(near(at(P[i0]), from) - from)) i0 = i; }); let a = near(at(P[i0]), from ?? 0); const out = P.map((_, i) => { const v = P[(i0 + i) % P.length]; if (i) a = Math.max(a, near(at(v), a)); return { v, a }; }); return [...out, { v: out[0].v, a: out[0].a + Math.PI * 2 }]; };
  const A = turn(edge), B = turn(ring, A[0].a), out = []; let i = 0, j = 0; while (i < A.length - 1 || j < B.length - 1) { const t = j >= B.length - 1 || (i < A.length - 1 && A[i + 1].a <= B[j + 1].a) ? [A[i].v, B[j].v, A[++i].v] : [A[i].v, B[j].v, B[++j].v]; out.push(k > 0 ? t : [t[0], t[2], t[1]]); }
  return out;
};
// the open edge a cut left at |x|, in order, front corner towards the top
const rim = (parts, k, x) => {
  const at = new Map(), on = (v) => Math.abs(v[0] * k - x) < 1e-6 && v[1] > 1.3, key = (v) => `${Math.round(v[1] * 5e3)},${Math.round(v[2] * 5e3)}`, get = (v, p) => at.get(key(v)) || (at.set(key(v), { v, p, near: new Set() }), at.get(key(v))); let src;
  for (const p of parts) for (const t of p.tris) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (on(a) && on(b) && key(a) !== key(b)) { get(a, p).near.add(get(b, p)); get(b).near.add(get(a)); src ||= p; } }
  const out = []; let q = [...at.values()][0]; while (q && !out.includes(q)) { out.push(q); q = [...q.near].find((n) => !out.includes(n)); }
  let area = 0; out.forEach(({ v }, i) => { const w = out[(i + 1) % out.length].v; area += v[2] * w[1] - w[2] * v[1]; }); if (area < 0) out.reverse(); return { src, at: out.map((q) => q.v), of: new Map(out.map((q) => [q.v, q.p])) };
};

// Sleeves are a second skin round the same arm: [s, how far off the skin, more on the inside of the elbow, how deep the folds]. Every one ends in a hem that turns in.
const HALF = new Set([0.33, 0.35, 0.66, 0.91, 1.1, 1.38, 1.72]), SPARE = new Set([0.2, 0.22, 0.48, 0.5, 0.74, 0.82, 1.22, 1.3, 1.38, 1.64, 1.72]), short = ([s, ...r]) => [s > 1.5 ? 1.5 + (s - 1.5) * 0.74 : s, ...r]; // rings that sit half a corner on, rings the crowd does without, a sleeve that ends where a glove begins
const LONG = [[0.22, 0.004], [0.35, 0.007], [0.5, 0.006], [0.66, 0.0075], [0.82, 0.006], [0.91, 0.0085, 0.004], [0.95, 0.006, -0.001], [1.05, 0.006, -0.001], [1.1, 0.0085, 0.004], [1.22, 0.007], [1.38, 0.0085], [1.55, 0.009], [1.72, 0.0105]];
const upTo = (T, end, pad) => [...T.filter((r) => r[0] < end - 0.05), [end, pad]];
const hem = (end, pad, thick = 0.0045) => [[end + 0.012, pad - thick * 0.4], [end + 0.008, 0.0012], [end - 0.07, 0.0008]];
const roll = (a, b, pad) => [[a, pad - 0.005], [a + 0.025, pad], [(a + b) / 2, pad + 0.003], [b, pad], [b + 0.012, pad - 0.006], [b + 0.006, 0.0012], [b - 0.08, 0.0008]];
const creased = (more, deep) => [...LONG, [0.74, 0.005], [1.3, 0.006], [1.64, 0.008]].sort((a, b) => a[0] - b[0]).map(([s, p, q = 0]) => [s, p + more, q, s < 0.3 ? 0 : deep]);
const SLEEVES = { // by the rig a shirt comes from. end = where bare skin starts, over = a second band: [cloth it is cut from, its rows]
  casual: { end: 0.74, rows: [...upTo(LONG, 0.74, 0.01), ...hem(0.74, 0.01)] }, lady1: { end: 0.46, rows: [[0.2, 0.004], [0.33, 0.007], [0.46, 0.0085], ...hem(0.46, 0.0085)] },
  farmer: { end: 0.86, rows: upTo(LONG, 0.74, 0.007), over: ['Beige', roll(0.68, 0.86, 0.0125)] }, adventurer: { end: 0.88, rows: [[0.22, 0.004], [0.35, 0.009], [0.5, 0.0125], [0.62, 0.0155], [0.695, 0.0145], [0.71, 0.004]], over: ['Green', roll(0.68, 0.88, 0.0105)] },
  suit: { end: 1.95, rows: [...LONG, [1.84, 0.0096], ...hem(1.84, 0.0096)], over: ['White', [[1.8, 0.0065], [1.93, 0.0062], ...hem(1.93, 0.0062, 0.003)]] },
  hoodie: { end: 1.92, rows: [...creased(0.0045, 0.0032), [1.8, 0.014], ...hem(1.8, 0.014)], over: ['Purple', roll(1.78, 1.92, 0.0068)] },
  swat: { end: 1.9, rows: [...creased(0.0035, 0.004), [1.84, 0.0115], [1.9, 0.0105], ...hem(1.9, 0.0105)] }, tight: { end: 1.86, rows: [...LONG.map(([s, p, q = 0]) => [s, p * 0.5, q / 2]), [1.86, 0.0045], ...hem(1.86, 0.0045, 0.002)] },
};
SLEEVES.worker = SLEEVES.casual; const HARD = /astronaut/, COVER = 1.83; // hard plates bend well enough as they are: they keep their shape down to the glove, get better weights and a lid at the end

const CUT = 0.12, KEEP = /cuff|cast|ink|arm|hand|nail/; // where the body ends and the arm begins; what is not the rig's
// Where arm and body meet, corners that lie well in the rest pose fold over each other once the arm comes down. So they settle in the poses people
// are seen in: hang the arm, let every corner near the joint move towards its neighbours, and carry it back to rest.
const soften = (K, A, share) => {
  const at = new Map(), J = A.p[0], M4 = THREE.Matrix4, out = A.p[1].clone().sub(J).normalize(), key = (v) => `${Math.round(v[0] * 5e3)},${Math.round(v[1] * 5e3)},${Math.round(v[2] * 5e3)}`, far = (v) => Math.hypot(v[0] - J.x, v[1] - J.y, v[2] - J.z);
  for (const p of K.pick('body')) if (!/solid|hand|nail/.test(p.mat)) for (const t of p.tris) if (t.some((v) => far(v) < 0.13)) { const e = t.map((v) => { const k = key(v); let q = at.get(k); if (!q) { const w = v.slice(); share(w); at.set(k, (q = { p: new THREE.Vector3(...v), w, vs: [], near: new Set(), soft: 0.5 * (1 - clamp((far(v) - 0.075) / 0.035, 0, 1)), r: far(v), cap: clamp(((v[1] - J.y) / far(v) - 0.15) / 0.5, 0, 1) })); } q.vs.push(v); return q; }); e.forEach((q, i) => q.near.add(e[(i + 1) % 3]).add(e[(i + 2) % 3])); }
  for (const [x, y, z, n] of [[0.13, -1, 0.05, 6], [0.15, -0.75, 0.65, 5], [0.13, -1, 0.05, 4]]) {
    const turn = new THREE.Quaternion().setFromUnitVectors(out, new THREE.Vector3(x * A.k, y, z).normalize()), full = new M4().makeTranslation(J.x, J.y, J.z).multiply(new M4().makeRotationFromQuaternion(turn)).multiply(new M4().makeTranslation(-J.x, -J.y, -J.z)), mid = new M4().makeTranslation(J.x, J.y, J.z).multiply(new M4().makeRotationFromQuaternion(new THREE.Quaternion().slerp(turn, 0.5))).multiply(new M4().makeTranslation(-J.x, -J.y, -J.z)), one = new M4(), half = K.joint[`UpperArmA.${A.side}`], arm = ['UpperArm', 'UpperArmB', 'LowerArmA', 'LowerArmB', 'LowerArm', 'Wrist'].map((b) => K.joint[`${b}.${A.side}`]);
    for (const q of at.values()) { const m = (q.m = new M4()); m.elements.fill(0); for (let i = 0; i < 4; i++) { const w = q.w[10 + i], b = q.w[6 + i], T = b === half ? mid : arm.includes(b) ? full : one; for (let e = 0; e < 16; e++) m.elements[e] += T.elements[e] * w; } q.p.applyMatrix4(m); }
    const soft = [...at.values()].filter((q) => q.soft); for (let i = 0; i < n; i++) for (const [q, c] of soft.map((q) => { const c = new THREE.Vector3(); for (const o of q.near) c.add(o.p); return [q, c.divideScalar(q.near.size)]; })) q.p.lerp(c, q.soft);
    for (const q of at.values()) q.p.applyMatrix4(q.m.invert());
  }
  // the round of the shoulder keeps its size: only its bumps are evened out, not how far it stands off the joint
  const all = [...at.values()]; for (let i = 0; i < 5; i++) for (const [q, r] of all.filter((q) => q.soft).map((q) => { let r = 0; for (const o of q.near) r += o.r; return [q, r / q.near.size]; })) q.r = lerp(q.r, r, q.soft);
  for (const q of all) if (q.soft) q.p.sub(J).multiplyScalar(lerp(1, q.r / q.p.length(), q.cap)).add(J);
  for (const q of all) if (q.soft) for (const v of q.vs) { v[0] = q.p.x; v[1] = q.p.y; v[2] = q.p.z; }
};
// Take the rig's arms off a Kit and put ours on, dressed as they were. After hands(): file = the rig the body came from, at = raw(file).at, light = for the crowd
export function arms(K, { file, at, lady, light, share }) {
  const own = () => K.pick('body').filter((p) => !KEEP.test(p.mat)), skin = K.pick('body/Skin').find((p) => p.kind === 'skin'), gloved = K.pick('body/hand').some((p) => p.kind !== 'skin'), add = (src, tris) => K.parts.push({ part: 'body', mat: 'arm', kind: src.kind, color: src.color.clone(), tris });
  if (lady) for (const p of K.pick('body/Skin').filter((p) => p.kind !== 'skin' && p.tris.some((t) => t[0][1] > 1.3 && Math.abs(t[0][0]) < 0.2))) K.dye('body/Skin', { x: [-0.15, 0.15], y: [1.3, 1.535] }, p.color, p.kind).dye('body/LimeGreen', { y: [1.3, 1.6] }, p.color, p.kind); // a blouse goes over the shoulder, not from it
  for (const side of ['L', 'R']) {
    const k = side === 'L' ? 1 : -1, A = new Arm(at, K.joint, lady, side), hard = HARD.test(file), x0 = A.mid(hard ? COVER : CUT).x * k, wrist = A.ring(2);
    // the crowd has six corners and fewer rings
    const rings = (rows) => rows.filter((r) => !light || !SPARE.has(r[0])).map(([s, pad, fold = 0, deep = 0]) => { const r = A.ring(s, (i) => pad + (light ? 0.003 : 0) + (i < 2 || i > 10 ? fold : 0) + deep * Math.sin(i * 1.05 + s * 31), !light && HALF.has(s) ? 0.5 : 0); return light ? r.filter((_, i) => !(i % 2)) : r; });
    const seam = (ring) => { add(top.src, sew(top.at, ring, k)); if (new Set(top.of.values()).size < 2) soften(K, A, share); }; // a yoke in another colour keeps its straight edge
    const cloth = {}; for (const p of own()) cloth[p.mat] ||= p; K.cut(`body/${Object.keys(cloth).join('|')}`, { x: k > 0 ? [x0, Infinity] : [-Infinity, -x0], y: [1.3, 1.6] });
    const top = rim(own().filter((p) => !/shell|solid/.test(p.mat)), k, x0), end = (R) => [...loft(R, k), ...sew(R[R.length - 1], wrist, k)];
    K.parts = K.parts.filter((p) => p.mat !== 'shell' || p.kind !== top.src.kind || !p.color.equals(top.src.color)); // a band of the shirt's own cloth on the shirt: nobody sees it, but it crumples
    if (hard) { K.each((v, p) => { const s = A.s(v[0] * k); if (s > CUT && v[1] > 1.3 && p.part === 'body' && !KEEP.test(p.mat)) A.hang(v, s); }); const R = rings([[COVER + 0.004, -0.002], [1.9, -0.002]]); add(cloth.SciFi_MainDark || top.src, [...sew(top.at, R[0], k), ...end(R)]); continue; }
    let S = top.src.kind !== 'skin' && SLEEVES[top.src.mat === 'Skin' ? 'tight' : file]; if (S && gloved) S = { ...S, rows: S.rows.map(short), over: S.over && [S.over[0], S.over[1].map(short)] };
    const bare = A.T.slice(0, -1).filter((r) => !S || r[0] > S.end - 0.2).map((r) => [r[0], gloved && r[0] > 1.7 ? -0.003 : 0]); if (S && light) bare.unshift([S.end - 0.13, -0.002]); // whatever rings the crowd does without, one always sits up inside the sleeve
    const R = rings(bare); if (!S) { add(top.src, end(R)); seam(R[0]); continue; }
    const C = rings(S.rows); add(skin || top.src, end(R)); add(top.src, loft(C, k)); if (S.over) add(cloth[S.over[0]] || top.src, loft(rings(S.over[1]), k)); seam(C[0]);
  }
}
