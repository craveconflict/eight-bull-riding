// The crowd: real people, baked. Each variant is a full Human posed on the bench, cut down to a few hundred triangles, and drawn as
// one instanced mesh. All key poses live in one float texture, so everybody in the stands can be doing something different.
import * as THREE from 'three';
import { Human } from './human.js';
import { surface, contact } from './materials.js';
import { rng, clamp } from './sim.js';
import { DeckMen, onView, clear } from './staff.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const eul = ([p = 0, y = 0, r = 0] = []) => Q().setFromEuler(new THREE.Euler(p, y, r, 'YXZ'));
export const SEAT_H = 0.433; // top of the bench above the top of the foot board
const FLOOR = -SEAT_H;

// ---------- pose sheets: metres from the point on the plank they sit on, x their left, y up, z out over their knees ----------
// faceL and faceR put a hand somewhere from the middle of the mouth instead, whoever's mouth it is and wherever it went
const legs = { ankleL: [0.13, FLOOR + 0.07, 0.37], ankleR: [-0.13, FLOOR + 0.07, 0.35], kneeL: [0.16, 1, 0.5], kneeR: [-0.16, 1, 0.5], footL: [0, 0.22], footR: [0, -0.22] };
const sat = (o) => ({ pelvis: [0, 0.005, 0], hips: [-0.1], ...legs, ...o });
const REST = { // how someone sits when nothing much is happening
  knees: sat({ chest: [0.14], head: [0.1], handL: [0.15, 0.15, 0.4], handR: [-0.15, 0.15, 0.39], elbowL: [0.9, -0.1, -0.4], elbowR: [-0.9, -0.1, -0.4], handDirL: [-0.1, -0.35, 0.9], handDirR: [0.1, -0.35, 0.9], palmL: [0, -1, -0.3], palmR: [0, -1, -0.3] }),
  elbows: sat({ hips: [0.12], chest: [0.62], head: [0.12], handL: [0.035, 0.17, 0.52], handR: [-0.035, 0.15, 0.53], elbowL: [0.8, -0.5, -0.2], elbowR: [-0.8, -0.5, -0.2], handDirL: [-0.6, -0.25, 0.7], handDirR: [0.6, -0.25, 0.7], palmL: [-0.6, -0.6, -0.3], palmR: [0.6, -0.6, -0.3], ankleL: [0.17, FLOOR + 0.07, 0.36], ankleR: [-0.17, FLOOR + 0.07, 0.32], kneeL: [0.35, 1, 0.5], kneeR: [-0.35, 1, 0.5] }),
  fold: sat({ hips: [-0.16], chest: [-0.02], head: [0.13], handL: [-0.13, 0.34, 0.2], handR: [0.13, 0.31, 0.2], elbowL: [0.8, -0.7, 0.1], elbowR: [-0.8, -0.7, 0.1], handDirL: [-1, 0.08, 0], handDirR: [1, 0.08, 0], palmL: [0, 0, -1], palmR: [0, 0, -1], ankleL: [0.12, FLOOR + 0.07, 0.42], ankleR: [-0.12, FLOOR + 0.07, 0.38] }),
  lap: sat({ chest: [0.08], head: [0.08], handL: [0.02, 0.17, 0.27], handR: [-0.03, 0.15, 0.25], elbowL: [0.9, -0.4, -0.3], elbowR: [-0.9, -0.4, -0.3], handDirL: [-0.8, -0.1, 0.5], handDirR: [0.8, -0.1, 0.5], palmL: [0, -1, 0], palmR: [0, -1, 0], ankleL: [0.08, FLOOR + 0.07, 0.35], ankleR: [-0.08, FLOOR + 0.07, 0.37], kneeL: [0.05, 1, 0.5], kneeR: [-0.05, 1, 0.5], footL: [0, 0.08], footR: [0, -0.08] }),
  mug: sat({ chest: [0.06], head: [0.1], handL: [0.15, 0.15, 0.38], handR: [-0.17, 0.2, 0.33], elbowL: [0.9, -0.1, -0.4], elbowR: [-0.8, -0.3, -0.6], handDirL: [-0.1, -0.35, 0.9], handDirR: [0.25, 0.05, 0.97], palmL: [0, -1, -0.3], palmR: [1, 0, -0.2] }),
  tub: sat({ chest: [0.1], head: [0.12], handL: [0.1, 0.2, 0.27], handR: [-0.02, 0.33, 0.27], elbowL: [0.9, -0.5, -0.3], elbowR: [-0.9, -0.5, -0.1], handDirL: [-0.75, 0.1, 0.6], handDirR: [0.35, -0.75, 0.3], palmL: [-0.5, 0, -0.8], palmR: [0.5, 0, -0.6] }),
  back: sat({ hips: [-0.32], chest: [-0.24], head: [0.3], handL: [0.27, 0.03, -0.03], handR: [-0.27, 0.03, -0.03], elbowL: [0.6, 0.1, -1], elbowR: [-0.6, 0.1, -1], handDirL: [0.5, -0.25, 0.7], handDirR: [-0.5, -0.25, 0.7], palmL: [0, -1, 0], palmR: [0, -1, 0], ankleL: [0.1, FLOOR + 0.07, 0.43], ankleR: [-0.15, FLOOR + 0.07, 0.37] }),
};
const up = (o) => ({ pelvis: [0, 0.32, 0.3], hips: [0], ankleL: [0.13, FLOOR + 0.07, 0.36], ankleR: [-0.13, FLOOR + 0.07, 0.34], footL: [0, 0.25], footR: [0, -0.25], ...o });
// face: [mouth open 0..1, smile -1..1, brow lift, eye size]
const SHEET = {
  rest: null, // filled from REST, two ways for each person
  rest2: null,
  keen: sat({ hips: [0.16], chest: [0.46], head: [-0.12], handL: [0.15, 0.17, 0.44], handR: [-0.1, 0.42, 0.42], elbowL: [0.9, 0, -0.5], elbowR: [-0.9, -0.5, -0.2], handDirL: [-0.2, -0.4, 0.8], handDirR: [0.3, 0.9, 0.1], palmL: [0, -1, -0.3], palmR: [0.5, 0, -0.8], ankleL: [0.15, FLOOR + 0.07, 0.34], ankleR: [-0.15, FLOOR + 0.07, 0.3], face: [0.35, 0.2, 0.7, 1.15] }),
  clap1: sat({ chest: [0.16], head: [-0.02], handL: [0.17, 0.44, 0.33], handR: [-0.17, 0.42, 0.33], elbowL: [0.9, -0.6, -0.1], elbowR: [-0.9, -0.6, -0.1], handDirL: [0.1, 0.75, 0.6], handDirR: [-0.1, 0.75, 0.6], palmL: [-1, 0, 0], palmR: [1, 0, 0], face: [0.3, 1, 0.4, 1] }),
  clap2: sat({ chest: [0.2], head: [0.02], handL: [0.022, 0.42, 0.36], handR: [-0.022, 0.4, 0.36], elbowL: [0.9, -0.6, -0.1], elbowR: [-0.9, -0.6, -0.1], handDirL: [-0.05, 0.75, 0.6], handDirR: [0.05, 0.75, 0.6], palmL: [-1, 0, 0], palmR: [1, 0, 0], face: [0.2, 1, 0.4, 1] }),
  shout: sat({ hips: [0.05], chest: [0.26, 0.1], head: [-0.2], handL: [0.2, 0.18, 0.38], handR: [-0.3, 0.92, 0.3], elbowL: [0.9, -0.1, -0.4], elbowR: [-1, -0.2, -0.2], handDirL: [-0.1, -0.35, 0.9], handDirR: [-0.1, 0.95, 0.15], palmL: [0, -1, -0.3], palmR: [0.6, 0, 0.8], fist: 1, face: [0.9, 0.4, 0.8, 1.1] }),
  rise: up({ pelvis: [0, 0.16, 0.2], hips: [0.35], chest: [0.42], head: [-0.2], handL: [0.27, 0.36, 0.5], handR: [-0.27, 0.38, 0.48], elbowL: [0.6, -0.6, -0.6], elbowR: [-0.6, -0.6, -0.6], handDirL: [-0.05, 0.1, 0.95], handDirR: [0.05, 0.1, 0.95], palmL: [-0.5, -0.8, 0], palmR: [0.5, -0.8, 0], face: [0.7, 0.8, 0.9, 1.2] }),
  yay1: up({ hips: [-0.04], chest: [-0.06], head: [-0.12], handL: [0.4, 1.4, 0.34], handR: [-0.42, 1.38, 0.36], elbowL: [1, -0.2, -0.3], elbowR: [-1, -0.2, -0.3], handDirL: [0.3, 1, 0.05], handDirR: [-0.3, 1, 0.05], palmL: [-0.2, 0, 1], palmR: [0.2, 0, 1], face: [1, 1, 1, 1.15] }),
  yay2: up({ pelvis: [0, 0.38, 0.31], hips: [0.05], chest: [0.05, -0.14], head: [-0.16, 0.1], handL: [0.34, 1.13, 0.42], handR: [-0.3, 1.16, 0.42], elbowL: [1, -0.6, -0.3], elbowR: [-1, -0.6, -0.3], handDirL: [0.15, 1, 0.2], handDirR: [-0.12, 1, 0.2], palmL: [-0.3, 0, 1], palmR: [0.3, 0, 1], ankleL: [0.13, FLOOR + 0.15, 0.32], ankleR: [-0.13, FLOOR + 0.13, 0.28], footL: [0.5, 0.2], footR: [0.45, -0.2], face: [0.7, 1, 0.9, 1] }),
  wince: sat({ hips: [-0.22], chest: [0.05], head: [0.3, 0.12, 0.08], handL: [0.09, 0.66, 0.2], handR: [-0.09, 0.67, 0.2], faceL: [0.07, 0.0, 0.0], faceR: [-0.07, 0.01, 0.0], elbowL: [0.6, -0.9, 0.2], elbowR: [-0.6, -0.9, 0.2], handDirL: [-0.1, 0.97, -0.15], handDirR: [0.1, 0.97, -0.15], palmL: [-1, 0, -0.5], palmR: [1, 0, -0.5], ankleL: [0.1, FLOOR + 0.07, 0.34], ankleR: [-0.1, FLOOR + 0.07, 0.36], face: [0.6, -1, 1, 1.25] }),
  prop: sat({ chest: [0.04], head: [-0.06], handL: [0.15, 0.15, 0.38], handR: [-0.05, 0.6, 0.27], faceR: [-0.05, -0.04, 0.07], elbowL: [0.9, -0.1, -0.4], elbowR: [-0.9, -0.6, 0.2], handDirL: [-0.1, -0.35, 0.9], handDirR: [0.3, 0.6, 0.72], palmL: [0, -1, -0.3], palmR: [0.9, -0.1, -0.3], face: [0.35, 0, 0.3, 0.9] }),
  film: sat({ chest: [0.1], head: [-0.03], handL: [0.075, 0.63, 0.42], handR: [-0.075, 0.63, 0.42], faceL: [0.07, 0.03, 0.27], faceR: [-0.085, 0.03, 0.27], elbowL: [0.6, -0.9, 0], elbowR: [-0.6, -0.9, 0], handDirL: [-0.25, 0.9, 0.3], handDirR: [0.25, 0.9, 0.3], palmL: [-0.9, 0, 0.1], palmR: [0.9, 0, 0.1], face: [0.1, 0.6, 0.6, 1] }),
  nap2: null,
  nap: sat({ hips: [-0.3], chest: [0.12], head: [0.72, 0.1, 0.22], handL: [-0.1, 0.26, 0.21], handR: [0.1, 0.23, 0.21], elbowL: [0.8, -0.7, 0.1], elbowR: [-0.8, -0.7, 0.1], handDirL: [-1, 0, 0.1], handDirR: [1, 0, 0.1], palmL: [0, 0, -1], palmR: [0, 0, -1], ankleL: [0.2, FLOOR + 0.07, 0.45], ankleR: [-0.18, FLOOR + 0.07, 0.42], face: [0.45, -0.2, 0, 0.12] }),
};
SHEET.nap2 = { ...SHEET.nap, hips: [-0.27], chest: [0.05], head: [0.5, 0.12, 0.26] };
const POSES = Object.keys(SHEET), P = Object.fromEntries(POSES.map((n, i) => [n, i]));
// how far the hands are closed in each pose, [left, right]: a sheet's own `curl` goes first, a held thing before both
const CURL = { rest: [0.5, 0.45], rest2: [0.45, 0.5], keen: [0.45, 0.6], clap1: [0.06, 0.06], clap2: [0.06, 0.06], shout: [0.5, 1.25], rise: [0.5, 0.5], yay1: [0.12, 0.18], yay2: [0.3, 0.25], wince: [0.2, 0.2], prop: [0.5, 0.6], film: [0.8, 0.8], nap: [0.5, 0.5], nap2: [0.5, 0.5] };
export { SHEET, REST, POSES, CURL };

// sheet -> what Human.pose wants
export function sheet(s) {
  const j = { pelvis: V(...s.pelvis), pelvisQ: eul(s.hips), chestQ: eul(s.chest), headQ: eul(s.head) };
  for (const n of ['handL', 'handR', 'ankleL', 'ankleR']) j[n] = V(...s[n]);
  for (const n of ['elbowL', 'elbowR', 'kneeL', 'kneeR', 'handDirL', 'handDirR', 'palmL', 'palmR']) if (s[n]) j[n] = V(...s[n]).normalize();
  for (const n of ['footL', 'footR']) if (s[n]) j[n] = eul(s[n]);
  return j;
}

// ---------- making a person small ----------
// Quadric edge collapse that only ever slides a vertex onto a neighbour, so every vertex left is an original one and can be skinned
// into any pose afterwards. `poses` are several views of the same mesh: knees and elbows survive because a bent pose is one of them.
// Each round is [triangles to stop at, corners that have to stay] and hands back the corners [a, b, c, kind, ...] it had there: one person, two sizes.
// The near size keeps its arms and hands exactly as they were made.
function simplify(poses, T, kind, weight, rounds) {
  const n = weight.length, m = kind.length, K = poses.length, S = 10 * K, q = new Float64Array(n * S), adj = Array.from({ length: n }, () => []), dead = new Uint8Array(m), gone = new Uint8Array(n);
  let left = m, stay;
  const plane = (v, k, a, b, c, d, w) => { let i = v * S + k * 10; q[i++] += w * a * a; q[i++] += w * a * b; q[i++] += w * a * c; q[i++] += w * a * d; q[i++] += w * b * b; q[i++] += w * b * c; q[i++] += w * b * d; q[i++] += w * c * c; q[i++] += w * c * d; q[i] += w * d * d; };
  const err = (v, u) => { let e = 0; for (let k = 0; k < K; k++) { const p = poses[k], x = p[u * 3], y = p[u * 3 + 1], z = p[u * 3 + 2], i = v * S + k * 10; e += q[i] * x * x + q[i + 4] * y * y + q[i + 7] * z * z + q[i + 9] + 2 * (q[i + 1] * x * y + q[i + 2] * x * z + q[i + 3] * x + q[i + 5] * y * z + q[i + 6] * y + q[i + 8] * z); } return e; };
  const nor = (p, a, b, c, o) => { const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az, vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az; o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; return Math.hypot(o[0], o[1], o[2]); };
  const N = [0, 0, 0], N2 = [0, 0, 0], edges = new Map();
  for (let t = 0; t < m; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; adj[a].push(t); adj[b].push(t); adj[c].push(t);
    for (let k = 0; k < K; k++) { const p = poses[k], l = nor(p, a, b, c, N); if (l < 1e-12) continue; const x = N[0] / l, y = N[1] / l, z = N[2] / l, d = -(x * p[a * 3] + y * p[a * 3 + 1] + z * p[a * 3 + 2]); plane(a, k, x, y, z, d, l); plane(b, k, x, y, z, d, l); plane(c, k, x, y, z, d, l); }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const e = u < v ? u * n + v : v * n + u, o = edges.get(e); if (o === undefined) edges.set(e, t); else edges.set(e, o >= 0 && kind[o] === kind[t] ? -1 : o >= 0 ? o : -1); }
  }
  // borders between colours and open edges hold their line: a wall at right angles to the surface
  for (const [e, t] of edges) if (t >= 0) { const u = Math.floor(e / n), v = e % n; for (let k = 0; k < K; k++) { const p = poses[k], l = nor(p, T[t * 3], T[t * 3 + 1], T[t * 3 + 2], N); if (l < 1e-12) continue;
    const ex = p[v * 3] - p[u * 3], ey = p[v * 3 + 1] - p[u * 3 + 1], ez = p[v * 3 + 2] - p[u * 3 + 2]; let x = ey * N[2] - ez * N[1], y = ez * N[0] - ex * N[2], z = ex * N[1] - ey * N[0]; const w = Math.hypot(x, y, z); if (w < 1e-14) continue; x /= w; y /= w; z /= w; const d = -(x * p[u * 3] + y * p[u * 3 + 1] + z * p[u * 3 + 2]), L = (ex * ex + ey * ey + ez * ez) * 4; plane(u, k, x, y, z, d, L); plane(v, k, x, y, z, d, L); } }
  // heap of [cost, vertex, stamp]
  const hc = [], hv = [], hs = [], stamp = new Uint32Array(n), to = new Int32Array(n).fill(-1);
  const push = (c, v, s) => { let i = hc.length; hc.push(c); hv.push(v); hs.push(s); while (i) { const j = (i - 1) >> 1; if (hc[j] <= c) break; hc[i] = hc[j]; hv[i] = hv[j]; hs[i] = hs[j]; i = j; } hc[i] = c; hv[i] = v; hs[i] = s; };
  const pop = () => { const r = [hc[0], hv[0], hs[0]], c = hc.pop(), v = hv.pop(), s = hs.pop(), L = hc.length; if (L) { let i = 0; for (;;) { let j = i * 2 + 1; if (j >= L) break; if (j + 1 < L && hc[j + 1] < hc[j]) j++; if (hc[j] >= c) break; hc[i] = hc[j]; hv[i] = hv[j]; hs[i] = hs[j]; i = j; } hc[i] = c; hv[i] = v; hs[i] = s; } return r; };
  const near = (u) => { const r = []; for (const t of adj[u]) if (!dead[t]) for (let i = 0; i < 3; i++) { const v = T[t * 3 + i]; if (v !== u && !r.includes(v)) r.push(v); } return r; };
  const folds = (u, v) => { for (const t of adj[u]) { if (dead[t]) continue; const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === v || b === v || c === v) continue; for (let k = 0; k < K; k++) { const p = poses[k], l = nor(p, a, b, c, N), l2 = nor(p, a === u ? v : a, b === u ? v : b, c === u ? v : c, N2); if (N[0] * N2[0] + N[1] * N2[1] + N[2] * N2[2] < 0.25 * l * l2) return true; } } return false; };
  const best = (u, safe) => { if (stay[u]) return; let c = Infinity, w = -1; const p = poses[0]; for (const v of near(u)) { const e = (err(u, v) + err(v, v)) * weight[u] + 1e-9 * ((p[u * 3] - p[v * 3]) ** 2 + (p[u * 3 + 1] - p[v * 3 + 1]) ** 2 + (p[u * 3 + 2] - p[v * 3 + 2]) ** 2); if (e < c && !(safe && folds(u, v))) { c = e; w = v; } } to[u] = w; if (w >= 0) push(c, u, ++stamp[u]); };
  return rounds.map(([target, mask]) => { stay = mask; hc.length = hv.length = hs.length = 0; for (let v = 0; v < n; v++) if (!gone[v]) best(v); while (left > target && hc.length) {
    const [, u, s] = pop(); if (gone[u] || s !== stamp[u]) continue; const v = to[u];
    if (gone[v] || folds(u, v)) { best(u, true); continue; }
    const ring = near(u); gone[u] = 1;
    for (const t of adj[u]) { if (dead[t]) continue; const i = t * 3; if (T[i] === v || T[i + 1] === v || T[i + 2] === v) { dead[t] = 1; left--; } else { for (let k = 0; k < 3; k++) if (T[i + k] === u) T[i + k] = v; adj[v].push(t); } }
    for (let i = 0; i < S; i++) q[v * S + i] += q[u * S + i];
    for (const w of ring) if (!gone[w]) best(w);
  }
  const out = []; for (let t = 0; t < m; t++) if (!dead[t]) out.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2], kind[t]); return out; });
}

// ---------- props: a few coloured triangles in somebody's hand ----------
const PROPS = {
  cup: { hand: 'R', grip: 'cup', parts: () => [[new THREE.CylinderGeometry(0.036, 0.028, 0.11, 6, 1), '#a63d2f', 0, 0.01, 0], [new THREE.CylinderGeometry(0.038, 0.038, 0.012, 6, 1), '#f3e2c0', 0, 0.07, 0]] },
  tub: { hand: 'L', grip: 0.3, parts: () => [[new THREE.CylinderGeometry(0.085, 0.06, 0.16, 6, 1), '#f3e2c0', -0.06, 0.03, 0.02], [new THREE.CylinderGeometry(0.0865, 0.077, 0.05, 6, 1, true), '#a63d2f', -0.06, 0.045, 0.02], [new THREE.IcosahedronGeometry(0.078, 0).scale(1, 0.5, 1), '#f1d58c', -0.06, 0.115, 0.02]] },
  phone: { hand: 'R', parts: () => [[new THREE.BoxGeometry(0.15, 0.08, 0.012), '#1d1a1a', 0.07, 0.03, 0.0]], turn: { rest: [1.2, 0.4], rest2: [1.2, 0.4] } },
  dog: { hand: 'R', grip: 'stick', parts: () => [[new THREE.CylinderGeometry(0.022, 0.024, 0.13, 5, 1), '#b5702f', 0, 0.1, 0], [new THREE.CylinderGeometry(0.005, 0.005, 0.12, 3, 1), '#f3e2c0', 0, 0, 0]] },
  finger: { hand: 'R', along: true, grip: 0.9, parts: () => [[new THREE.BoxGeometry(0.17, 0.19, 0.115), '#e0a93b', 0, 0.03, 0], [new THREE.BoxGeometry(0.06, 0.24, 0.065), '#e0a93b', -0.045, 0.24, 0], [new THREE.BoxGeometry(0.06, 0.06, 0.06), '#e0a93b', 0.1, 0.02, 0], [new THREE.BoxGeometry(0.175, 0.04, 0.12), '#a63d2f', 0, -0.06, 0]] },
};

// ---------- baking ----------
const FAR_ARM = 0.4; // from across the ring an arm makes do with this much of itself
const ring = (n, rx, ry) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.283 + 0.52) * rx, Math.sin((i / n) * 6.283 + 0.52) * ry]);
// flat eyes, brows and a mouth on the head's own relief (builder space); f = [open, smile, brow lift, eye size]
function face(f, Z, add) {
  const [open, smile, lift, eye] = f || [0, 0.3, 0, 1], on = (x, y, d) => [x, y, Z(x, y) + d];
  for (const k of [1, -1]) {
    const c = Math.cos(0.3 * k), n = Math.sin(0.3 * k), z0 = Z(k * 0.0445, 1.688), put = (x, y, d) => [k * 0.0445 + x * c + d * n, 1.688 + y, z0 + d * c - x * n], lid = 0.0125 * eye; // half open and relaxed, wider only when something happens
    add([[-0.018, 0], [-0.009, -lid], [0.01, -lid], [0.018, 0], [0.011, lid * 0.8], [-0.01, lid * 0.8]].map(([x, y]) => put(x, y, 0.0035)), 0); add(ring(6, 0.0098, Math.min(0.0118, lid)).map(([x, y]) => put(x, Math.min(y, lid * 0.75), 0.0065)), 1); add([[-0.021, lid * 0.55], [0.021, lid * 0.55], [0.0125, lid * 0.8 + 0.0052], [-0.0125, lid * 0.8 + 0.0052]].map(([x, y]) => put(x, y, 0.008)), 1);
    const b = 1.7175 + lift * 0.008; add([on(k * 0.0205, b - 0.004 + lift * 0.004, 0.0045), on(k * 0.064, b - 0.002 - lift * 0.003, 0.0045), on(k * 0.063, b + 0.0065 - lift * 0.003, 0.0045), on(k * 0.0205, b + 0.0065 + lift * 0.004, 0.0045)], 2, k < 0);
  }
  const w = 0.029 - 0.006 * open, col = [-1, -0.45, 0.45, 1], q = (u, s) => on(u * w, 1.6275 + smile * 0.011 * (u * u - 0.4) + s * (1 - u * u) * (0.002 + open * (s > 0 ? 0.006 : 0.019)) + s * 0.0012, 0.0035);
  add([...col.map((u) => q(u, -1)), ...col.slice().reverse().map((u) => q(u, 1))], 3);
}
const FACE_COL = ['#e9dcc4', '#1d120d', null, '#4a1a14'];

function matrices(h) { // bone matrices that carry a rest-pose point (metres) to where the pose puts it
  h.root.updateMatrixWorld(true); const m = new THREE.Matrix4();
  return h.m.skeleton.bones.map((b, k) => m.multiplyMatrices(b.matrixWorld, h.unrest[k]).elements.slice());
}
function carry(M, p, i, bi, bw, o, k, at = i) { // skin one point: place `at` in p, hung like corner i
  const x = p[at * 3], y = p[at * 3 + 1], z = p[at * 3 + 2]; let a = 0, b = 0, c = 0;
  for (let j = 0; j < 4; j++) { const w = bw[i * 4 + j]; if (!w) continue; const e = M[bi[i * 4 + j]]; a += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); b += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); c += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); }
  o[k] = a; o[k + 1] = b; o[k + 2] = c;
}

// everything the rig wears, as one welded triangle soup in metres. A kind is a cloth in one colour.
function soup(h) {
  const sk = h.m.skeleton, main = h.m.meshes.find((x) => x.isSkinnedMesh), sc = new THREE.Matrix4().makeScale(h.sc, h.sc, h.sc), inv = sc.clone().multiply(main.bindMatrix.clone().invert()).invert(), pos = [], bi = [], bw = [], tri = [], kind = [], kinds = [], blush = [], weld = new Map(), v = V(), col = new THREE.Color(), joint = Object.fromEntries(sk.bones.map((b, i) => [b.name, i])), head = joint.Head, legs = sk.bones.map((b) => /UpperLeg|LowerLeg/.test(b.name)), finger = sk.bones.map((b) => /Index|Middle|Ring|Pinky/.test(b.name));
  h.unrest = sk.boneInverses.map((b) => b.clone().multiply(inv)); h.root.updateMatrixWorld(true);
  const kindOf = (cloth, c) => { let k = kinds.findIndex((q) => q.cloth === cloth && (cloth === 'skin' || Math.abs(q.color.r - c.r) + Math.abs(q.color.g - c.g) + Math.abs(q.color.b - c.b) < 0.02)); if (k < 0) k = kinds.push({ cloth, color: c.clone() }) - 1; return k; };
  // coarser weld where the source spends most and nobody looks: fingers and hair
  const point = (x, y, z, f, J, W) => { const key = ((Math.round(x * f) + 6000) * 268435456 + (Math.round(y * f) + 6000) * 16384 + Math.round(z * f) + 6000) * 4 + (f === 1500 ? 0 : f === 100 ? 1 : 2); let k = weld.get(key); if (k === undefined) { k = pos.length / 3; weld.set(key, k); pos.push(x, y, z); let s = 0; for (let j = 0; j < 4; j++) s += W[j]; for (let j = 0; j < 4; j++) { bi.push(J[j]); bw.push(W[j] / (s || 1)); } blush.push(1, 1, 1); } return k; };
  const put = (a, b, c, k) => { if (a !== b && b !== c && a !== c) { tri.push(a, b, c); kind.push(k); } }, J = [0, 0, 0, 0], W = [0, 0, 0, 0];
  const dress = h.shape.skirt && new THREE.Color().fromBufferAttribute(h.skirt.mesh.geometry.attributes.color, 0); if (dress) dress.multiplyScalar(0.72);
  h.root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isInstancedMesh || o.name === 'Skirt') return; for (let p = o; p; p = p.parent) if (p === h.face?.g) return;
    const g = o.geometry, A = g.attributes, ix = g.index?.array, n = ix ? ix.length : A.position.count, mat = o.material, cloth = mat.name || o.name, id = [0, 0, 0]; let M = sc, bone = -1;
    if (!o.isSkinnedMesh) { let b = o; while (b && !b.isBone) b = b.parent; if (!b) return; bone = sk.bones.indexOf(b); M = h.unrest[bone].clone().invert().multiply(b.matrixWorld.clone().invert()).multiply(o.matrixWorld); }
    for (let i = 0; i < n; i += 3) {
      for (let q = 0; q < 3; q++) { const e = ix ? ix[i + q] : i + q; v.fromBufferAttribute(A.position, e).applyMatrix4(M); for (let j = 0; j < 4; j++) { J[j] = bone < 0 ? A.skinIndex.getComponent(e, j) : j ? 0 : bone; W[j] = bone < 0 ? A.skinWeight.getComponent(e, j) : j ? 0 : 1; }
        id[q] = point(v.x, v.y, v.z, cloth === 'hair' ? 100 : finger[J[0]] ? 700 : 1500, J, W); if (A.color) col.fromBufferAttribute(A.color, e); else col.copy(mat.color); if (!q) id.k = kindOf(cloth, col); if (cloth === 'skin') { const c = kinds[id.k].color, t = id[q] * 3; blush[t] = col.r / c.r; blush[t + 1] = col.g / c.g; blush[t + 2] = col.b / c.b; } }
      if (dress && Math.abs(col.r - dress.r) + Math.abs(col.g - dress.g) + Math.abs(col.b - dress.b) < 0.01) continue; put(id[0], id[1], id[2], id.k);
    }
  });
  const at = (x, y, z) => v.set(x, y, z).applyMatrix4(h.faceM);
  if (h.face) { // the eye sockets are cut out of the head: close them, the eyes go on top
    const g = h.shape.relief, plate = (h.plate = []), H = [head, 0, 0, 0], one = [1, 0, 0, 0], k = kindOf('skin'); h.faceM = h.unrest[head].clone().invert().multiply(h.face.g.matrix); h.Z = (x, y) => Math.max(0.1, g.at(x, y));
    for (const s of [1, -1]) { const c = [[0.0145, 1.664], [0.0745, 1.664], [0.0745, 1.7125], [0.0145, 1.7125]].map(([x, y]) => { at(s * x, y, h.Z(s * x, y)); let n = 0, t = [0, 0, 0]; for (let i = 0; i < pos.length; i += 3) if (bi[i / 3 * 4] === head && Math.abs(pos[i] - v.x) + Math.abs(pos[i + 1] - v.y) < 0.02 && pos[i + 2] > 0.06 && blush[i] !== 1) { n++; for (let q = 0; q < 3; q++) t[q] += blush[i + q]; } const id = point(v.x, v.y, v.z, 1500, H, one); if (n) for (let q = 0; q < 3; q++) blush[id * 3 + q] = t[q] / n; return id; }); const quad = (c) => (s > 0 ? (put(c[0], c[1], c[2], k), put(c[0], c[2], c[3], k)) : (put(c[0], c[2], c[1], k), put(c[0], c[3], c[2], k))); quad(c);
      const back = [[0.004, 1.648], [0.084, 1.648], [0.084, 1.728], [0.004, 1.728]].map(([x, y], i) => { at(s * x, y, h.Z(s * x, y) - 0.005); const id = point(v.x, v.y, v.z, 1500, H, one); for (let q = 0; q < 3; q++) blush[id * 3 + q] = blush[c[i] * 3 + q]; plate.push(id); return id; }); quad(back); // a plate behind, for when simplifying opens a slit along the lid
    }
  }
  if (h.shape.skirt) { col.set(h.skirt.mesh.material.color); const c = h.skirt.mesh.geometry.attributes.color; if (c) col.fromBufferAttribute(c, 0); const k = kindOf('cotton', col); let top = 0; for (const t of h.shape.skirt) for (const q of t) top = Math.max(top, q[1]); for (const t of h.shape.skirt) { const c = t.map((q) => { const up = q[1] > top - 0.02 ? 1 : 0, m = 1 - 0.05 * up; return point(q[0] * m * h.sc, (q[1] + 0.05 * up) * h.sc, (0.07 + (q[2] - 0.07) * m) * h.sc, 1500, q.slice(6, 10), q.slice(10, 14)); }); put(c[0], c[1], c[2], k); } }
  // trimmings are thinner than what simplifying moves the cloth under them: buttons, stitching and braces are left off
  const area = kinds.map(() => 0), a = V(), b = V(), c = V(); kind.forEach((k, t) => { a.fromArray(pos, tri[t * 3] * 3); b.fromArray(pos, tri[t * 3 + 1] * 3).sub(a); c.fromArray(pos, tri[t * 3 + 2] * 3).sub(a); area[k] += b.cross(c).length() / 2; });
  const keep = kinds.map((q, k) => q.cloth === 'skin' || q.cloth === 'hair' || area[k] > (h.shape.skirt ? 0.0055 : 0.065)), T = [], K = []; kind.forEach((k, t) => { const j = tri[t * 3]; if (keep[k] || (legs[bi[j * 4]] === false && pos[j * 3 + 1] < 0.12) || (bi[j * 4] === head && area[k] > 0.012)) { T.push(j, tri[t * 3 + 1], tri[t * 3 + 2]); K.push(k); } });
  return { h, pos, bi, bw, tri: T, kind: K, kinds, blush, head };
}

// which cloth is the shirt, which the trousers, what is on the head: judged by where the triangles hang
function roles(s) {
  const n = s.kinds.length, area = Array.from({ length: n }, () => ({ torso: 0, legs: 0, head: 0, high: 0 })), names = s.h.m.skeleton.bones.map((b) => b.name), a = V(), b = V(), c = V();
  s.kind.forEach((k, t) => { const i = s.tri[t * 3], bone = names[s.bi[i * 4]], g = /Head/.test(bone) ? 'head' : /Leg/.test(bone) ? 'legs' : /Chest|Torso|Abdomen|Hips|UpperArm|Shoulder/.test(bone) ? 'torso' : null; if (!g) return; a.fromArray(s.pos, i * 3); b.fromArray(s.pos, s.tri[t * 3 + 1] * 3).sub(a); c.fromArray(s.pos, s.tri[t * 3 + 2] * 3).sub(a); area[k][g] += b.cross(c).length(); if (g === 'head') area[k].high = Math.max(area[k].high, a.y / s.h.sc); });
  const cloth = (k) => s.kinds[k].cloth, skin = (k) => cloth(k) === 'skin', pick = (g, ok = () => true, no = -1) => { let w = -1; area.forEach((e, k) => { if (!skin(k) && k !== no && ok(e, k) && e[g] > (w < 0 ? 0.004 : area[w][g])) w = k; }); return w; };
  let shirt = pick('torso', (e) => e.legs < e.torso); if (shirt < 0) shirt = pick('torso'); const legs = pick('legs', undefined, shirt), hatK = pick('head', (e, k) => cloth(k) !== 'hair' && cloth(k) !== 'metal' && e.high > 1.78 && e.head > 0.03), hairK = pick('head', (e, k) => cloth(k) === 'hair');
  return { shirt, legs, top: hatK >= 0 ? hatK : hairK, hat: hatK >= 0, brow: hairK >= 0 && s.kinds[hairK].color, skin };
}

const mouth = (h) => { const b = h.m.bones.Head, r = h.m.rest.Head; return h.worldOf('Head').add(V(0, 1.6275 * h.sc - r.p.y, 0.13 * h.sc - r.p.z).applyQuaternion(b.getWorldQuaternion(Q()).multiply(r.q.clone().invert()))); };
const person = (d) => { const h = human(d); if (d.big) h.m.bones.Head.scale.multiplyScalar(d.big); h.floor = d.ground ?? FLOOR; if (d.at) h.floor = -9; return h; };
const human = (d) => { const o = { ...d.opts, light: true }; try { return new Human(d.look, o); } catch (e) { if (!d.alt) throw e; return new Human(d.alt, o); } };
// A dress has to lie along the thighs when its owner sits. The rig splits it between two legs, so it is laid out again here:
// every point keeps its place along the thigh line, its width, and as much of its depth as the lap leaves room for.
function skirt(s) {
  const n = s.pos.length / 3, on = new Uint8Array(n), hipY = s.h.m.rest['UpperLeg.L'].p.y, knee = s.h.m.rest['LowerLeg.L'].p.y; let mid = 0;
  s.kind.forEach((k, t) => { if (s.kinds[k].cloth === 'skin') return; for (let i = 0; i < 3; i++) { const v = s.tri[t * 3 + i] * 3; if (s.pos[v + 1] < hipY - 0.2 && s.pos[v + 1] > knee && Math.abs(s.pos[v]) < 0.02) mid++; } });
  if (mid < 3) return null;
  s.kind.forEach((k, t) => { if (s.kinds[k].cloth !== 'skin') for (let i = 0; i < 3; i++) if (s.pos[s.tri[t * 3 + i] * 3 + 1] < hipY + 0.02 && s.pos[s.tri[t * 3 + i] * 3 + 1] > knee - 0.12) on[s.tri[t * 3 + i]] = 1; });
  const hips = s.h.m.skeleton.bones.findIndex((b) => b.name === 'Hips'); for (let i = 0; i < n * 4; i++) if (s.pos[(i >> 2) * 3 + 1] > hipY - 0.02 && /UpperLeg/.test(s.h.m.skeleton.bones[s.bi[i]].name)) s.bi[i] = hips;
  let hem = 9; on.forEach((o, i) => { if (o) hem = Math.min(hem, s.pos[i * 3 + 1]); }); const T = [], K = []; s.kind.forEach((k, t) => { const c = s.tri.slice(t * 3, t * 3 + 3); if (s.kinds[k].cloth !== 'skin' || !c.every((i) => s.pos[i * 3 + 1] > hem + 0.03 && s.pos[i * 3 + 1] < hipY + 0.2 && /Leg|Hips/.test(s.h.m.skeleton.bones[s.bi[i * 4]].name))) { T.push(...c); K.push(k); } }); s.tri = T; s.kind = K; // nobody sees the thighs in there, they only poke through
  return { on, hipY };
}
function drape(K, pts, p, i, o, k) {
  const H = pts.hipL.clone().add(pts.hipR).multiplyScalar(0.5), d = pts.kneeL.clone().add(pts.kneeR).multiplyScalar(0.5).sub(H).normalize(), x = pts.hipL.clone().sub(pts.hipR).normalize(), u = x.clone().cross(d).normalize(); if (u.y + u.z < 0) u.negate();
  const down = K.hipY - p[i * 3 + 1], w = clamp((down + 0.02) / 0.1, 0, 1), bend = clamp(1 + d.y, 0, 1), z = p[i * 3 + 2] - 0.04, q = H.addScaledVector(d, down).addScaledVector(x, p[i * 3] * (1 - 0.22 * bend * clamp(down * 3, 0, 1))).addScaledVector(u, z * (1 - bend * (z > 0 ? 0.42 : 0.55)) + 0.012 * bend);
  if (bend > 0.6) q.y = Math.max(q.y, 0.004); o[k] += (q.x - o[k]) * w; o[k + 1] += (q.y - o[k + 1]) * w; o[k + 2] += (q.z - o[k + 2]) * w;
}
const cache = new Map(), C0 = new THREE.Color();
function bake(def, target) {
  const key = def.id + target[0]; if (cache.has(key)) return cache.get(key);
  const parts = (def.parts || [def]).map((d) => { const h = person(d); return { d, s: soup(h), h }; });
  const out = { pos: [], ix: [], far: [], col: [], wt: [], rows: POSES.map(() => []), mid: POSES.map(() => []), pivot: [], hat: false };
  let neck = 0;
  for (const { d, s, h } of parts) {
    const R = roles(s), n = s.pos.length / 3, names = h.m.skeleton.bones.map((b) => b.name), leg = h.len.ul + h.len.ll - 0.838, sheets = POSES.map((k) => { const x = d.sheets[k] || d.sheets.rest; return !d.at && x.pelvis[1] - Math.min(x.ankleL[1], x.ankleR[1]) > 0.55 ? { ...x, pelvis: [x.pelvis[0], x.pelvis[1] + leg, x.pelvis[2]] } : x; }), at = V(...(d.at || [0, 0, 0])); if (d.at) at.y += neck; const size = d.size || 1, bi = s.bi, bw = s.bw;
    const pr = PROPS[d.prop], M = sheets.map((x, j) => { const k = POSES[j], hold = pr && !d.off?.includes(k) && pr, curl = x.curl || CURL[k]; ['L', 'R'].forEach((q, i) => (hold?.hand === q && hold.grip ? (typeof hold.grip === 'string' ? h.grip(q, hold.grip) : h.fist(q, hold.grip)) : h.fist(q, curl[i]))); if (hold && typeof hold.grip === 'string' && k !== 'prop') x = { ...x, ['handDir' + hold.hand]: [0.3, 0.2, 0.95], ['palm' + hold.hand]: [0.95, 0, -0.3] }; // what is in the cup stays in the cup
      h.pose(sheet(x)); if (x.faceL || x.faceR) { const m = mouth(h); x = { ...x }; for (const q of ['L', 'R']) if (x['face' + q]) x['hand' + q] = x['face' + q].map((v, i) => m.getComponent(i) + (v * h.sc) / 0.94); h.pose(sheet(x)); }
      return { m: matrices(h), hold: hold && typeof hold.grip === 'string' && h.holdOf(hold.hand, hold.grip), pts: Object.fromEntries(Object.entries(h.points).map(([k, v]) => [k, v.clone()])), s: x }; });
    const lap = skirt(s), place = (m, i, o, k) => { carry(m.m, s.pos, i, bi, bw, o, k); if (lap?.on[i]) drape(lap, m.pts, s.pos, i, o, k); };
    neck ||= M[P.rest].pts.neck.y; const views = [P.rest, P.yay1].map((k) => { const o = new Float64Array(n * 3); for (let i = 0; i < n; i++) place(M[k], i, o, i * 3); return o; });
    // the line down the middle of an arm: half way between two poses the corners keep their distance to it, so no arm goes thin on its way up
    const line = (k) => ['UpperArm', 'LowerArm', 'Wrist', 'Middle3'].map((q) => h.m.rest[`${q}.${k > 0 ? 'L' : 'R'}`].p), along = (i) => { const [a, , c] = line(s.pos[i * 3]); return (s.pos[i * 3] - a.x) / (c.x - a.x); }, mids = new Map();
    const middle = (i) => { const L = line(s.pos[i * 3]), x = s.pos[i * 3]; let q = 0; while (q < 2 && Math.abs(x) > Math.abs(L[q + 1].x)) q++; const c = L[q].clone().lerp(L[q + 1], (x - L[q].x) / (L[q + 1].x - L[q].x)).toArray(), key = [...c.map((v) => Math.round(v * 250)), ...bi.slice(i * 4, i * 4 + 4), ...bw.slice(i * 4, i * 4 + 4).map((v) => Math.round(v * 8))].join(); let m = mids.get(key); if (!m) { mids.set(key, (m = out.mid[0].length / 4 + 1)); const o = [0, 0, 0]; M.forEach((e, j) => { carry(e.m, c, i, bi, bw, o, 0, 0); out.mid[j].push(o[0] * size + at.x, o[1] * size + at.y, o[2] * size + at.z, 1); }); } return m; };
    const imp = new Float64Array(n); for (let i = 0; i < n; i++) { const b = names[bi[i * 4]]; imp[i] = /Head/.test(b) ? (s.pos[i * 3 + 2] > 0.09 && s.pos[i * 3 + 1] < 1.66 ? 9 : 2.5) : /Index|Middle|Ring|Pinky/.test(b) ? 2 : /Wrist|Thumb/.test(b) ? 2 : /Foot/.test(b) ? 0.5 : 1; const y = s.pos[i * 3 + 1] / h.sc; if (/Hips|Abdomen|Torso/.test(b) && y > 0.985 && y < 1.21) imp[i] = lap ? 8 : 3; else if (/Shoulder|Chest|UpperArm/.test(b) && along(i) > -0.2) imp[i] = 6; } // belts and armholes hold their line
    const ys = 1.74 * h.sc; if (R.hat) { const t2 = [], k2 = []; s.kind.forEach((k, t) => { const i = s.tri.slice(t * 3, t * 3 + 3); if (R.skin(k) && i.every((v) => s.pos[v * 3 + 1] > ys)) return; t2.push(...i); k2.push(k); }); s.tri = t2; s.kind = k2; }
    const arm = names.map((b) => /(UpperArm|LowerArm|Wrist|Thumb|Index|Middle|Ring|Pinky)/.test(b)), stay = Uint8Array.from({ length: n }, (_, i) => [0, 1, 2, 3].reduce((a, j) => a + (arm[bi[i * 4 + j]] ? bw[i * 4 + j] : 0), 0) > 0.5); { const seam = new Set(); s.kind.forEach((_, t) => { const c = s.tri.slice(t * 3, t * 3 + 3); if (c.some((i) => stay[i])) c.forEach((i) => seam.add(i)); }); seam.forEach((i) => (stay[i] = 1)); h.plate?.forEach((i) => (stay[i] = 1)); } // the shoulder it is sewn to comes along
    const arms = s.kind.filter((_, t) => stay[s.tri[t * 3]] && stay[s.tri[t * 3 + 1]] && stay[s.tri[t * 3 + 2]]).length;
    const [near, far] = target.map((n) => Math.round(n * (d.share || 1))), rest = stay.map((v) => 1 - v), [R0, , R1] = simplify(views, Int32Array.from(s.tri), s.kind, imp, [[near + arms, stay], [far + arms, stay], [far + Math.round(arms * FAR_ARM), rest]]), sizes = [R0, R1], full = R0; out.arms = (out.arms || 0) + arms;
    // averaged normals and soft shade, both in the resting pose
    const N = new Float64Array(n * 3), v0 = views[0], a = V(), b = V(), c = V(); for (let t = 0; t < full.length; t += 4) { a.fromArray(v0, full[t] * 3); b.fromArray(v0, full[t + 1] * 3).sub(a); c.fromArray(v0, full[t + 2] * 3).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const i = full[t + k] * 3; N[i] += b.x; N[i + 1] += b.y; N[i + 2] += b.z; } }
    const J = M[P.rest].pts, mid = (p, q, k) => p.clone().lerp(q, k), balls = [[J.chest, 0.13], [J.pelvis, 0.14], [J.head, 0.1], ...['L', 'R'].flatMap((x) => [[mid(J['hip' + x], J['knee' + x], 0.55), 0.075], [J['knee' + x], 0.07], [mid(J['knee' + x], J['ankle' + x], 0.5), 0.06], [J['elbow' + x], 0.05], [J['hand' + x], 0.05]])];
    const shade = (p, q) => { let k = 1; for (const [o, r] of balls) { const dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z, l = Math.hypot(dx, dy, dz); if (l < r * 1.3) continue; k *= 1 - 0.95 * Math.max(0, (dx * q.x + dy * q.y + dz * q.z) / l) * Math.min(0.8, (r / l) ** 2 * 1.6); } const low = d.ground ?? FLOOR; return k * (0.62 + 0.38 * Math.min(1, Math.max(0, (p.y - low) / 0.5))) * (0.8 + 0.2 * Math.max(0, Math.min(1, q.y * 0.6 + 0.7))); };
    const seen = new Map(), base = (k) => s.kinds[k].color;
    const emit = (r, kk) => { // rest position, weights -> all poses
      const i = out.pos.length / 3; out.pos.push(...r.p); out.wt.push(r.hw, r.tw, r.tall || 0, r.mid || 0, ...r.n); out.col.push(...kk); return i; };
    sizes.forEach((list, z) => { for (let t = 0; t < list.length; t += 4) { const K = list[t + 3]; for (let k = 0; k < 3; k++) { const i = list[t + k], id = i * 64 + K; let o = seen.get(id);
      if (o === undefined) { a.fromArray(v0, i * 3); b.fromArray(N, i * 3).normalize(); const f = shade(a, b), role = R.skin(K) ? 2 : d.own ? 0 : K === R.shirt ? 1 : K === R.legs ? 4 : K === R.top ? 3 : 0, bone = names[bi[i * 4]], hw = /Head/.test(bone) ? 1 : bone === 'Neck' ? 0.5 : 0, tw = arm[bi[i * 4]] ? 0.3 * clamp(1 - along(i), 0, 1) : /Head|Neck|Chest|Shoulder/.test(bone) ? 0.3 : bone === 'Torso' ? 0.2 : bone === 'Abdomen' ? 0.1 : 0;
        C0.copy(base(K)); if (role) { if (role === 2) { const ref = s.skinRef || (s.skinRef = C0.clone()); C0.setRGB(...s.blush.slice(i * 3, i * 3 + 3)); } else C0.setRGB(1, 1, 1); }
        const tall = role === 3 && !R.hat ? Math.max(0, s.pos[i * 3 + 1] - 1.775 * h.sc) : 0; o = emit({ tall, mid: stay[i] ? middle(i) : 0, p: s.pos.slice(i * 3, i * 3 + 3), n: b, hw, tw }, [C0.r * f, C0.g * f, C0.b * f, role]); seen.set(id, o); const q = [0, 0, 0]; M.forEach((m, j) => { place(m, i, q, 0); out.rows[j].push(q[0] * size + at.x, q[1] * size + at.y, q[2] * size + at.z, 1); }); }
      (z ? out.far : out.ix).push(o); } } }); const same = out.ix.length;
    // face
    const first = out.pos.length / 3;
    if (h.face) M.forEach((m, j) => { let i = first; const e = m.m[s.head]; face(m.s.face, h.Z, (pts, c, rev) => { const i0 = i; for (const p of pts) { a.set(...p).applyMatrix4(h.faceM); const { x, y, z } = a; if (!j) { C0.set(FACE_COL[c] || '#3a2418'); if (c === 2 && R.brow) C0.copy(R.brow).multiplyScalar(0.6); emit({ p: [x, y, z], n: [0, 0, 1], hw: 1, tw: 0.3 }, [C0.r, C0.g, C0.b, 0]); } out.rows[j].push((e[0] * x + e[4] * y + e[8] * z + e[12]) * size + at.x, (e[1] * x + e[5] * y + e[9] * z + e[13]) * size + at.y, (e[2] * x + e[6] * y + e[10] * z + e[14]) * size + at.z, 1); i++; }
      if (!j) for (let k = 1; k < pts.length - 1; k++) rev ? out.ix.push(i0, i0 + k + 1, i0 + k) : out.ix.push(i0, i0 + k, i0 + k + 1); }); });
    // a hat for some of them: a few triangles that fold away on everybody else
    if (h.face && !R.hat && !d.own) { const e0 = out.pos.length / 3, v3 = [], f3 = [], N8 = 8; const rg = (rx, rz, y, curl) => { const o = v3.length; for (let i = 0; i < N8; i++) { const t = (i / N8) * 6.283 + 0.39, x = Math.cos(t) * rx; v3.push([x, y + curl * x * x, 0.032 + Math.sin(t) * rz]); } return o; }, join = (p, q, c) => { for (let i = 0; i < N8; i++) { const j = (i + 1) % N8; f3.push([p + i, q + i, q + j, c], [p + i, q + j, p + j, c]); } };
      const under = rg(0.108, 0.122, 1.752, 0), rim = rg(0.19, 0.2, 1.747, 1.35), r1 = rg(0.11, 0.124, 1.757, 0), r2 = rg(0.107, 0.12, 1.787, 0), r3 = rg(0.074, 0.1, 1.868, 0), lip = rg(0.19, 0.2, 1.75, 1.35), r2b = rg(0.107, 0.12, 1.787, 0); join(under, rim, 0.7); join(lip, r1, 1); join(r1, r2, 0.42); join(r2b, r3, 1); for (let i = 1; i < N8 - 1; i++) f3.push([r3, r3 + i + 1, r3 + i, 0.92]);
      const shadeOf = v3.map(() => 1); f3.forEach(([p, , , c]) => { shadeOf[p] = c; }); f3.forEach(([p, q, t, c]) => { shadeOf[p] = shadeOf[q] = shadeOf[t] = c; });
      v3.forEach((p, i) => { a.set(...p).applyMatrix4(h.faceM); const k = shadeOf[i]; emit({ p: [a.x, a.y, a.z], n: [0, 1, 0], hw: 1, tw: 0.3 }, [k, k, k, 6]); M.forEach((m, j) => { const e = m.m[s.head]; out.rows[j].push((e[0] * a.x + e[4] * a.y + e[8] * a.z + e[12]) * size + at.x, (e[1] * a.x + e[5] * a.y + e[9] * a.z + e[13]) * size + at.y, (e[2] * a.x + e[6] * a.y + e[10] * a.z + e[14]) * size + at.z, 1); }); }); for (const f of f3) out.ix.push(e0 + f[0], e0 + f[1], e0 + f[2]); }
    // something to hold
    if (pr) { const pt = 'hand' + pr.hand; for (const [g0, c, x, y, z] of pr.parts()) { const g = g0, G = g.attributes.position, i0 = out.pos.length / 3; C0.set(c); for (let i = 0; i < G.count; i++) emit({ p: [G.getX(i) + x, G.getY(i) + y, G.getZ(i) + z], n: [0, 1, 0], hw: 0, tw: 0 }, [C0.r, C0.g, C0.b, 5]); if (g.index) for (const i of g.index.array) out.ix.push(i0 + i); else for (let i = 0; i < G.count; i++) out.ix.push(i0 + i);
      M.forEach((m, j) => { const o = m.hold?.p || m.pts[pt], hd = V(...(m.s['handDir' + pr.hand] || [0, 1, 0])).normalize(), q = m.hold ? m.hold.q : pr.along ? Q().setFromUnitVectors(V(0, 1, 0), hd) : eul(pr.turn?.[POSES[j]]), show = d.off?.includes(POSES[j]) ? 0 : 1; for (let i = 0; i < G.count; i++) { a.set(G.getX(i) + x, G.getY(i) + y, G.getZ(i) + z).multiplyScalar(show).applyQuaternion(q).add(o); out.rows[j].push(a.x * size + at.x, a.y * size + at.y, a.z * size + at.z, 1); } }); g.dispose(); } }
    out.far.push(...out.ix.slice(same));
    if (!out.pivot.length) { out.pivot = M.map((m) => [m.pts.head.x * size + at.x, m.pts.head.y * size + at.y, m.pts.head.z * size + at.z]); out.hat = R.hat; out.own = { shirt: R.shirt >= 0 ? base(R.shirt).clone() : C0.set('#a63d2f').clone(), legs: R.legs >= 0 ? base(R.legs).clone() : C0.set('#3e5c76').clone(), top: R.top >= 0 ? base(R.top).clone() : C0.set('#4a2a19').clone(), skin: (s.skinRef || C0.set('#d8a27a')).clone() }; }
    h.dispose();
  }
  cache.set(key, out); return out;
}

// ---------- who comes to a rodeo ----------
const HOLDHAT = { ...SHEET.wince, faceL: [0.175, 0.105, -0.07], faceR: [-0.175, 0.105, -0.07], elbowL: [1, -0.2, 0.25], elbowR: [-1, -0.2, 0.25], handDirL: [-0.35, 0.85, 0.1], handDirR: [0.35, 0.85, 0.1], palmL: [-1, -0.2, 0], palmR: [1, -0.2, 0], curl: [0.6, 0.6] }; // hands to the hat, mouth open
const COVER = { ...SHEET.wince, faceL: null, handL: [0.15, 0.15, 0.38], handDirL: [-0.1, -0.35, 0.9], palmL: [0, -1, -0.3], elbowL: [0.9, -0.1, -0.4], faceR: [-0.015, 0, 0.035], elbowR: [-0.7, -0.9, 0.1], handDirR: [0.75, 0.6, 0], palmR: [0.1, 0, -1] }; // one hand over the mouth, the other holds on to a knee
const YAY = { // four ways to lose your voice
  both: {}, 
  fist: { yay1: up({ chest: [-0.02, 0.12], head: [-0.14], handL: [0.24, 0.62, 0.52], handR: [-0.24, 1.5, 0.36], elbowL: [0.9, -0.5, -0.2], elbowR: [-1, 0, -0.35], handDirL: [0.1, 0.6, 0.7], handDirR: [-0.05, 1, 0.1], palmL: [-0.8, 0, 0.3], palmR: [0.6, 0, 0.8], face: [1, 0.8, 1, 1.15] }), yay2: { ...SHEET.yay2, chest: [0.1, 0.2], handL: [0.26, 0.8, 0.58], handR: [-0.3, 1.18, 0.5] } },
  clap: { yay1: up({ chest: [0.02], head: [-0.1], handL: [0.2, 1.28, 0.52], handR: [-0.2, 1.28, 0.52], elbowL: [1, 0, -0.2], elbowR: [-1, 0, -0.2], handDirL: [-0.1, 1, 0.1], handDirR: [0.1, 1, 0.1], palmL: [-1, 0, 0], palmR: [1, 0, 0], face: [0.8, 1, 1, 1.1] }), yay2: { ...SHEET.yay2, handL: [0.022, 1.32, 0.56], handR: [-0.022, 1.32, 0.56], handDirL: [0, 1, 0.1], handDirR: [0, 1, 0.1], palmL: [-1, 0, 0], palmR: [1, 0, 0] } },
  holler: { yay1: up({ hips: [0.1], chest: [0.2], head: [-0.24], handL: [0.09, 0.96, 0.62], handR: [-0.09, 0.96, 0.62], faceL: [0.075, -0.02, 0.045], faceR: [-0.075, -0.02, 0.045], elbowL: [0.8, -0.7, 0], elbowR: [-0.8, -0.7, 0], handDirL: [-0.1, 0.65, 0.75], handDirR: [0.1, 0.65, 0.75], palmL: [-1, 0, 0], palmR: [1, 0, 0], face: [1.2, 0, 0.6, 0.9] }) },
};
const sit = (a, b, yay = 'both', more) => ({ ...SHEET, rest: REST[a], rest2: REST[b], ...YAY[yay], ...more });
const eat = { ...SHEET.prop, faceR: [-0.03, -0.045, 0.045], handDirR: [0.35, 0.85, -0.1], palmR: [0.3, 0, -1], curl: [0.3, 0.75], ...Object.fromEntries(['handL', 'handDirL', 'palmL', 'elbowL'].map((k) => [k, REST.tub[k]])) };
const bite = { ...SHEET.prop, faceR: [-0.01, -0.115, 0.115] };
const CAST = [
  { id: 'a', look: 'folk0', alt: 'woman', sheets: sit('knees', 'lap', 'both') },
  { id: 'b', look: 'folk9', alt: 'farmer', sheets: sit('mug', 'mug', 'fist', { wince: { ...HOLDHAT, faceR: null, handR: REST.mug.handR, elbowR: REST.mug.elbowR } }), prop: 'cup' },
  { id: 'c', look: 'folk6', alt: 'suit', sheets: sit('fold', 'knees', 'clap', { wince: COVER }), old: true },
  { id: 'd', look: 'folk2', alt: 'woman', sheets: sit('tub', 'tub', 'fist', { prop: eat, wince: { ...COVER, handL: [0.1, 0.24, 0.3], handDirL: REST.tub.handDirL, elbowL: REST.tub.elbowL, palmL: REST.tub.palmL } }), prop: 'tub' },
  { id: 'e', look: 'folk7', alt: 'casual', sheets: sit('elbows', 'back', 'both', { prop: bite, wince: { ...SHEET.wince, faceR: null, handR: REST.mug.handR, elbowR: REST.mug.elbowR } }), prop: 'dog' },
  { id: 'f', look: 'folk3', alt: 'woman', sheets: sit('lap', 'back', 'clap') },
  { id: 'h', look: 'folk5', alt: 'farmer', sheets: sit('knees', 'elbows', 'fist'), prop: 'finger' },
  { id: 'i', look: 'folk4', alt: 'woman', sheets: sit('lap', 'fold', 'holler', { prop: SHEET.film, wince: COVER }), prop: 'phone' },
  { id: 'j', look: 'folk8', alt: 'casual', sheets: sit('elbows', 'knees', 'holler') },
  { id: 'k', look: 'folk1', alt: 'woman', sheets: sit('knees', 'fold', 'clap', { wince: COVER }) },
];
const LEANERS = [[-2.3, 0], [-2.22, 1], [-1.98, 2], [-1.8, 0], [-1.5, 1], [-1.42, 0], [-0.9, 1], [-0.62, 2], [-0.2, 0], [-0.13, 1], [0.35, 0], [0.8, 1], [0.87, 0], [1.3, 2], [2.08, 1], [2.3, 0]];
const KEEP = { tub: 1, cup: 1, finger: 1 }; // hands full: no clapping
// ---- at the fence: up on the bottom rail (top at 0.325), arms over the top one (1.545), rails 0.24 in front ----
const C = 0.79, RUNG = 0.325, OVER = 1.56, gnd = (o) => ({ pelvis: [0, C - 0.01, -0.06], hips: [0.08], ankleL: [0.12, 0.07, -0.04], ankleR: [-0.12, 0.07, -0.1], footL: [0, 0.25], footR: [0, -0.25], ...o });
const rung = (o) => ({ ...o, pelvis: [0, RUNG + C - 0.01 + (o.hop || 0), -0.04 - (o.back || 0)], ankleL: [0.13, RUNG + 0.07 + (o.hop || 0), 0.17], ankleR: [-0.13, RUNG + 0.07 + (o.hop || 0), 0.17], kneeL: [0.3, 0, 1], kneeR: [-0.3, 0, 1], footL: [0, 0.2], footR: [0, -0.2] });
const lift = (x, y, z = 0) => { const o = { ...x }; for (const k of ['pelvis', 'handL', 'handR', 'ankleL', 'ankleR']) o[k] = [x[k][0], x[k][1] + y, x[k][2] + z]; return o; };
const RAIL = { ...Object.fromEntries(Object.entries({ ...SHEET, rest: REST.knees, rest2: REST.fold }).map(([k, v]) => [k, rung({ ...lift(v, RUNG + C - 0.01 - v.pelvis[1], -0.04 - v.pelvis[2]), hips: [0.02] })])),
  rest: rung({ hips: [0.12], chest: [0.3], head: [-0.14], handL: [-0.07, OVER + 0.02, 0.25], handR: [0.09, OVER, 0.23], elbowL: [1, -0.15, 0], elbowR: [-1, -0.15, 0], handDirL: [-1, 0, 0.1], handDirR: [1, 0, 0.1], palmL: [0, -1, 0], palmR: [0, -1, 0], face: [0, 0.3, 0, 1] }),
  rest2: rung({ hips: [0.06], chest: [0.16, -0.15], head: [-0.05], handL: [0.2, OVER + 0.01, 0.25], handR: [-0.2, OVER + 0.01, 0.25], elbowL: [0.45, -1, -0.4], elbowR: [-0.45, -1, -0.4], handDirL: [-0.25, -0.1, 0.95], handDirR: [0.25, -0.1, 0.95], palmL: [0, -1, -0.2], palmR: [0, -1, -0.2], face: [0, 0.2, 0.2, 1] }),
  keen: rung({ back: 0.07, hips: [0.16], chest: [0.36], head: [-0.22], handL: [0.23, OVER + 0.01, 0.25], handR: [-0.23, OVER + 0.01, 0.25], elbowL: [0.6, -0.8, -0.5], elbowR: [-0.6, -0.8, -0.5], handDirL: [-0.25, -0.1, 0.95], handDirR: [0.25, -0.1, 0.95], palmL: [0, -1, -0.2], palmR: [0, -1, -0.2], face: [0.5, 0.2, 0.9, 1.2] }),
};
{ const y = (v, hop) => rung({ ...lift(v, RUNG + C - 0.01 - v.pelvis[1] + hop, -0.04 - v.pelvis[2]), hop }); RAIL.yay1 = y(YAY.clap.yay1, 0); RAIL.yay2 = y(SHEET.yay2, 0.05); RAIL.shout = { ...RAIL.keen, handR: [-0.3, 2.06, 0.18], elbowR: [-1, -0.2, -0.2], handDirR: [-0.1, 0.95, 0.15], palmR: [0.6, 0, 0.8], face: SHEET.shout.face }; }
for (const [k, x] of [['clap1', 0.15], ['clap2', 0.022]]) RAIL[k] = { ...RAIL[k], handL: [x, OVER + 0.2, 0.24], handR: [-x, OVER + 0.18, 0.24], elbowL: [0.9, -0.4, -0.5], elbowR: [-0.9, -0.4, -0.5] }; // above the rail, not through it
RAIL.rise = RAIL.keen; RAIL.nap = RAIL.nap2 = RAIL.rest; export { RAIL, CAST as FOLK };
// ---- a kid up on somebody's shoulders ----
const ride = (o) => ({ pelvis: [0, 0, 0], hips: [0.02], ankleL: [0.17, -0.38, 0.3], ankleR: [-0.17, -0.38, 0.3], kneeL: [0.5, 0.4, 1], kneeR: [-0.5, 0.4, 1], ...o });
const KID = Object.fromEntries(Object.entries({ ...SHEET, rest: REST.lap, rest2: REST.knees }).map(([k, v]) => [k, ride({ ...lift(v, -v.pelvis[1], -v.pelvis[2]), pelvis: [0, 0, 0], ankleL: [0.17, -0.38, 0.3], ankleR: [-0.17, -0.38, 0.3], kneeL: [0.5, 0.4, 1], kneeR: [-0.5, 0.4, 1], footL: [0.5], footR: [0.5] })]));
const hug = { handL: [0.2, 0.46, 0.3], handR: [-0.2, 0.46, 0.3], elbowL: [1, -0.5, 0], elbowR: [-1, -0.5, 0], handDirL: [-0.5, 0.2, 0.8], handDirR: [0.5, 0.2, 0.8], palmL: [-0.8, 0, -0.4], palmR: [0.8, 0, -0.4] }; for (const k of ['rest', 'rest2', 'keen', 'prop', 'wince', 'nap', 'nap2']) Object.assign(KID[k], hug);
const grab = { handL: [0.11, 1.2, 0.2], handR: [-0.11, 1.2, 0.2], elbowL: [1, -0.7, 0], elbowR: [-1, -0.7, 0], handDirL: [-0.4, 0.6, -0.1], handDirR: [0.4, 0.6, -0.1], palmL: [-0.6, 0, -0.8], palmR: [0.6, 0, -0.8] };
const DAD = Object.fromEntries(POSES.map((k, i) => { const y = k === 'yay2' ? 0.05 : k === 'rise' || k === 'clap2' ? -0.05 : 0, g = { ...grab, handL: [0.11, 1.2 + y, 0.2], handR: [-0.11, 1.2 + y, 0.2] }; return [k, gnd({ ...g, pelvis: [i % 2 ? 0.03 : -0.02, C - 0.02 + y, -0.06], hips: [0], chest: [0.05], head: [0.12], face: (SHEET[k] || REST.knees).face })]; }));
const FENCE_FOLK = [
  { id: 'r1', look: 'folk7', alt: 'casual', sheets: RAIL, ground: 0, prop: 'cup', off: ['rest', 'rest2', 'keen', 'clap1', 'clap2', 'wince', 'film'] },
  { id: 'r2', look: 'folk0', alt: 'woman', sheets: { ...RAIL, prop: RAIL.film }, ground: 0 },
  { id: 'r3', parts: [{ look: 'folk9', alt: 'farmer', sheets: DAD, ground: 0, share: 0.6 }, { look: 'folk8', alt: 'casual', sheets: KID, at: [0, 0.02, -0.07], size: 0.52, big: 1.45, own: true, share: 0.45, ground: -0.5 }] },
];
const castOf = (low) => (low ? [...CAST.slice(0, 7), ...FENCE_FOLK.slice(0, 2)] : [...CAST, ...FENCE_FOLK]), TRIS = { low: [340, 220], high: [780, 300] }; // up close, and from across the ring
// bake everybody ahead of time, one per breath, so a loading screen keeps moving; new Crowd() is quick afterwards
export async function warmCrowd(quality = 'high', onProgress) { const all = castOf(quality === 'low'); for (let i = 0; i < all.length; i++) { bake(all[i], TRIS[quality] || TRIS.high); onProgress?.((i + 1) / all.length); await new Promise((r) => setTimeout(r)); } }
const CLOTH = ['#a63d2f', '#3e5c76', '#f3e2c0', '#7c8b5a', '#e0a93b', '#8a5a34', '#c9704f', '#5b7f8c', '#d8cdb4', '#6d3b3a', '#46584a', '#b9a07a', '#97acb8', '#efe6d2'], PANTS = ['#3e5c76', '#2f4257', '#4b4038', '#5f7488', '#77644a', '#2d2a2b'], HATS = ['#dcc79c', '#7a4a2a', '#3a2a22', '#e9dcc0', '#a98658', '#c9b48c'], HAIR = ['#4a2a19', '#241712', '#8a5a34', '#c79a5b', '#8f8a82', '#d9d3c6', '#8e3a22'], SKINS = ['#e0b08c', '#c98d63', '#8d5a3c', '#6f452e', '#d8a27a', '#eab995'];

// ---------- drawing ----------
function crowdMaterial(tex, time) {
  const m = surface('cotton', '#ffffff', { rough: 0.92, size: 0.8, bump: 0.25 }), base = m.onBeforeCompile; m.customProgramCacheKey = () => 'crowd';
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.tPose = { value: tex }; s.uniforms.uT = time;
    s.vertexShader = `uniform highp sampler2D tPose;uniform float uT;attribute vec4 aCol,iPose,iShirt;attribute vec4 aW;attribute vec4 iLegs,iTop;attribute vec3 iSkin;varying vec3 vCol;varying vec4 vCloth;
      vec3 at(float row,int c){return texelFetch(tPose,ivec2(c,int(row+.5)),0).xyz;}
      vec3 turn(vec3 p,vec3 c,float a){float s=sin(a),k=cos(a);p-=c;return vec3(p.x*k+p.z*s,p.y,p.z*k-p.x*s)+c;}
      ` + s.vertexShader.replace('#include <begin_vertex>', `
      vec3 pA=at(iPose.x,gl_VertexID+1),pB=at(iPose.y,gl_VertexID+1),transformed=mix(pA,pB,iPose.z),piv=mix(at(iPose.x,0),at(iPose.y,0),iPose.z);
      if(aW.w>.5){ int m=int(aW.w+.5); vec3 a=at(iPose.x,m),b=at(iPose.y,m),c=mix(a,b,iPose.z),o=transformed-c; float l=mix(distance(pA,a),distance(pB,b),iPose.z); transformed=c+o*min(l/max(length(o),1e-4),4.); }
      transformed=turn(transformed,piv,iPose.w*mix(aW.y,1.,step(.4,aW.x)*aW.x));
      { float ph=instanceMatrix[3].x*3.7+instanceMatrix[3].z*2.3,h=max(0.,transformed.y); transformed.x+=sin(uT*.9+ph)*.014*h; transformed.z+=sin(uT*1.6+ph*2.)*.006*h; }
      float role=aCol.a; vCol=aCol.rgb*(role<.5?vec3(1.):role<1.5?iShirt.rgb:role<2.5?iSkin:role<3.5?iTop.rgb:role<4.5?iLegs.rgb:role<5.5?vec3(1.):iTop.a<1.5?vec3(.72,.56,.33):iTop.a<2.5?vec3(.19,.075,.028):iTop.a<3.5?vec3(.045,.028,.02):vec3(.78,.7,.52));
      if((role>4.5&&role<5.5&&iLegs.a<.5)||(role>5.5&&iTop.a<.5)) transformed=piv; if(iTop.a>.5) transformed.y-=aW.z; vCloth=vec4(position,abs(role-1.)<.5?iShirt.a:0.);
      #include <begin_vertex>`).replace(/#include <begin_vertex>\n/, '\n');
    s.fragmentShader = 'varying vec3 vCol;varying vec4 vCloth;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      { vec3 c=vCol; if(vCloth.w>.5){ vec2 p=vec2(vCloth.x+vCloth.z,vCloth.y)*(vCloth.w>1.5?16.:26.),w=fwidth(p),l=smoothstep(.5-w,.5+w,abs(fract(p)-.5)*2.); float k=vCloth.w>1.5?(l.x+l.y)*.5:l.x; c*=mix(1.12,.62,mix(k,.5,clamp(max(w.x,w.y)*1.2,0.,1.))); } diffuseColor.rgb*=c; }`);
  };
  return m;
}

const NEAR = 14, BALL = new THREE.Sphere(new THREE.Vector3(), 1.25); // metres, at the ride camera's zoom
const STAND = [P.yay1, P.yay2], ease = (t) => t * t * (3 - 2 * t), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Crowd {
  constructor(scene, seats, { quality = 'high', fence = 13, spots = [] } = {}) {
    const low = quality === 'low', r = rng(23), pick = (a) => a[Math.floor(r() * a.length)], cast = low ? CAST.slice(0, 7) : CAST, tris = low ? TRIS.low : TRIS.high, t0 = performance.now();
    this.scene = scene; this.time = { value: 0 }; this.group = new THREE.Group(); scene.add(this.group); this.people = []; this.hype = 0; this.near = NEAR;
    const sets = castOf(low).map((d) => ({ d, b: bake(d, tris), who: [] }));
    let last = -1; seats.forEach((s, i) => { if (r() > (low ? 0.68 : 0.86)) return; let k; do k = Math.floor(r() * cast.length); while (k === last); last = k; sets[k].who.push(s); });
    // leaning on the outside of the fence, clear of the chute and of June
    LEANERS.forEach(([a0, k], i) => { if (low && (i % 2 || k > 1)) return; const a = k === 2 ? a0 : clear(a0, 0.24), R = fence + (k === 2 ? 0.62 : 0.17); sets[cast.length + k].who.push({ x: Math.cos(a) * R, y: 0, z: Math.sin(a) * R, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), rail: true }); });
    spots.filter((s) => s.y > 2).forEach((s, i) => sets[cast.length + (i % 2)].who.push({ x: s.x, y: s.y - RUNG, z: s.z, yaw: s.yaw, rail: true })); // the announcer up in his booth. The two on the chute deck are DeckMen, full size
    // one texture: a row per person type and pose, a column per vertex; column 0 is the neck they turn about
    const w = Math.max(...sets.map((s) => (s.b.pos.length / 3) + s.b.mid[0].length / 4)) + 1, H = sets.length * POSES.length, data = new Float32Array(w * H * 4);
    sets.forEach((s, k) => s.b.rows.forEach((row, j) => { const o = (k * POSES.length + j) * w * 4; data.set(s.b.pivot[j], o); data.set(row, o + 4); data.set(s.b.mid[j], o + 4 + row.length); }));
    this.tex = new THREE.DataTexture(data, w, H, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.mat = crowdMaterial(this.tex, this.time);
    const m = new THREE.Matrix4(), c = new THREE.Color(), nappers = new Set(), dark = []; this.tris = 0;
    // each kind of person is drawn at two sizes from one set of points. Everybody's numbers wait here; view() hands them to the size that needs them
    this.meshes = []; this.sets = sets.map((s, k) => {
      const n = s.who.length, b = s.b, wt = b.wt, nv = b.pos.length / 3, two = new Float32Array(nv * 4), nor = new Float32Array(nv * 3), all = {}; for (let i = 0; i < nv; i++) { for (let k = 0; k < 4; k++) two[i * 4 + k] = wt[i * 7 + k] + (k === 3 && wt[i * 7 + 3] ? nv : 0); for (let k = 0; k < 3; k++) nor[i * 3 + k] = wt[i * 7 + 4 + k]; }
      const base = { position: new THREE.Float32BufferAttribute(b.pos, 3), normal: new THREE.BufferAttribute(nor, 3), aW: new THREE.BufferAttribute(two, 4), aCol: new THREE.Float32BufferAttribute(b.col, 4) };
      const sizes = [b.ix, b.far].map((ix) => { const g = new THREE.BufferGeometry(); for (const q in base) g.setAttribute(q, base[q]); g.setIndex(ix); const mesh = new THREE.InstancedMesh(g, this.mat, Math.max(1, n)); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(mesh); this.meshes.push(mesh); return { mesh, g, who: [], was: '', tris: ix.length / 3 }; });
      const I = (name, size) => { const a = (all[name] = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * size), size)); for (const z of sizes) z.g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(a.array.length), size).setUsage(THREE.DynamicDrawUsage)); return a; }, pose = I('iPose', 4), shirt = I('iShirt', 4), skin = I('iSkin', 3), top = I('iTop', 4), pants = I('iLegs', 4), mats = new Float32Array(Math.max(1, n) * 16);
      s.who.forEach((p, i) => {
        const z = 0.94 + r() * 0.12, fat = z * (0.95 + r() * r() * 0.3); m.compose(V(p.x, p.y, p.z), Q().setFromAxisAngle(V(0, 1, 0), p.yaw + (r() - 0.5) * 0.24), V(fat, z, z)); m.toArray(mats, i * 16);
        const own = r() < 0.5; c.set(own ? b.own.shirt : pick(CLOTH)).offsetHSL(0, 0, (r() - 0.5) * 0.06); shirt.setXYZW(i, c.r, c.g, c.b, r() < 0.4 ? 1 + Math.floor(r() * 2) : 0); c.set(r() < 0.35 ? b.own.skin : pick(SKINS)); skin.setXYZ(i, c.r, c.g, c.b); c.set(own ? b.own.top : pick(b.hat ? HATS : HAIR)); top.setXYZW(i, c.r, c.g, c.b, !b.hat && r() < (s.d.sheets.wince === HOLDHAT ? 1 : 0.42) ? 1 + Math.floor(r() * 4) : 0); c.set(own ? b.own.legs : pick(PANTS)); const has = s.d.prop && r() < (s.d.prop === 'finger' ? 0.3 : s.d.prop === 'phone' ? 0.45 : 0.65); pants.setXYZW(i, c.r, c.g, c.b, has ? 1 : 0); const nap = !p.rail && !nappers.has(i) && s.d.old && nappers.size < 2 && r() < 0.35; if (nap) { nappers.add(i); c.set('#d9d3c6'); if (!b.hat) top.setXYZ(i, c.r, c.g, c.b); pants.setW(i, 0); }
        this.people.push({ i, pose, row: k * POSES.length, x: p.x, z: p.z, yaw: p.yaw, a: P.rest, b: r() < 0.5 ? P.rest : P.rest2, t: 1, d: 1, hold: r() * 6, next: [], tier: 0, delay: 0, keen: (r() - 0.5) * 0.3, nerve: 0.1 + r() * 0.5, lag: 1.5 + r() * 5, head: 0, away: 0, r: r(), nap, prop: has && !nap ? s.d.prop : null });
        const f = V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), q = Q().setFromAxisAngle(V(0, 1, 0), p.yaw); if (p.rail) dark.push(m.compose(V(p.x, p.y + 0.012, p.z).addScaledVector(f, -0.05), q, V(1.2, 1, 1.1)).clone()); else dark.push(m.compose(V(p.x, p.y + 0.004, p.z).addScaledVector(f, 0.03), q, V(1.1, 1, 0.75)).clone(), m.compose(V(p.x, p.y + FLOOR + 0.004, p.z).addScaledVector(f, 0.47), q, V(1, 1, 0.8)).clone());
      });
      return { who: s.who, sizes, all, mats, arms: b.arms };
    });
    const patch = contact(0.24, 0.24, 0.55); this.under = new THREE.InstancedMesh(patch.geometry, patch.material, dark.length); dark.forEach((x, i) => this.under.setMatrixAt(i, x)); this.under.frustumCulled = false; this.under.renderOrder = 1; this.group.add(this.under);
    this.deck = spots.length && !low ? new DeckMen(scene) : null; this.off = onView(scene, (f, cam) => this.view(f, cam)); this.ms = performance.now() - t0; this.update(0, { hype: 0.2 });
  }
  // Before each picture: skip whoever is out of sight, draw the near ones fine and the rest coarse
  view(f, cam) {
    const zoom = Math.tan((cam.fov * Math.PI) / 360) / 0.404, e = cam.matrixWorld.elements; this.tris = this.seen = 0;
    for (const s of this.sets) {
      s.sizes[0].who.length = s.sizes[1].who.length = 0; s.who.forEach((p, i) => { BALL.center.set(p.x, p.y + (p.rail ? 1.2 : 0.5), p.z); if (f.intersectsSphere(BALL)) s.sizes[Math.hypot(p.x - e[12], p.y - e[13], p.z - e[14]) * zoom < this.near ? 0 : 1].who.push(i); });
      for (const z of s.sizes) {
        const n = (z.mesh.count = z.who.length), A = z.g.attributes, key = z.who.join(), put = (from, to, k) => { for (let i = 0; i < n; i++) { const o = z.who[i] * k; for (let j = 0; j < k; j++) to.array[i * k + j] = from[o + j]; } to.needsUpdate = true; }; z.mesh.visible = n > 0; if (!n) continue; this.tris += z.tris * n; this.seen += n;
        put(s.all.iPose.array, A.iPose, 4); if (key !== z.was) { z.was = key; put(s.mats, z.mesh.instanceMatrix, 16); put(s.all.iShirt.array, A.iShirt, 4); put(s.all.iSkin.array, A.iSkin, 3); put(s.all.iTop.array, A.iTop, 4); put(s.all.iLegs.array, A.iLegs, 4); }
      }
    }
  }
  // one step of somebody's evening: 0 bored, 1 leaning in, 2 clapping, 3 on their feet, 4 cannot look
  act(p) {
    const R = Math.random, go = (b, d, hold = 0) => { const from = p.next.length ? p.next[p.next.length - 1].b : p.b; if (STAND.includes(from) !== STAND.includes(b) && from !== P.rise) p.next.push({ b: P.rise, d: d * 0.9, hold: 0 }); p.next.push({ b, d, hold }); };
    const full = KEEP[p.prop], film = p.prop === 'phone';
    if (p.nap) go(p.b === P.nap ? P.nap2 : P.nap, 1.6 + R(), 0.4 + R() * 2);
    else if (p.tier === 4) go(P.wince, 0.16, 0.8 + R());
    else if (film && p.tier < 3 && R() < 0.8) go(P.prop, 0.6, 3 + R() * 5);
    else if (p.tier === 0) go(p.prop && !film && R() < 0.4 ? P.prop : R() < 0.5 ? P.rest : P.rest2, 0.7 + R() * 0.8, (p.prop ? 1 : 1.5) + R() * 6);
    else if (p.tier === 1) R() < 0.18 ? go(P.shout, 0.3, 0.6 + R()) : go(R() < 0.7 ? P.keen : P.rest, 0.4 + R() * 0.3, 1 + R() * 3);
    else if (p.tier === 2) { if (full || R() < 0.25) { go(P.shout, 0.25, 0.3 + R() * 0.8); if (full) go(P.keen, 0.3, 0.2 + R()); } else for (let i = 0, d = 0.11 + p.r * 0.05; i < 5; i++) { go(P.clap2, d); go(P.clap1, d); } }
    else for (let i = 0; i < 3; i++) { go(P.yay2, 0.17 + p.r * 0.07, 0.03); go(P.yay1, 0.19 + p.r * 0.07, 0.02 + R() * 0.1); }
  }
  update(dt, { hype = 0.2, eye = null, wince = 0, cocky = 0 } = {}) { // cocky 0..1: the rider is showing off, and from 0.5 up more and more of them stand and whoop
    this.time.value += dt; this.hype += (hype - this.hype) * (1 - Math.exp(-dt * 6)); const H = this.hype;
    for (const p of this.people) {
      const L = H + p.keen * (1 - H), want = wince > p.nerve ? 4 : cocky > 0.5 && p.r < cocky * 0.9 ? 3 : L < 0.36 ? 0 : L < 0.58 ? 1 : L < 0.82 ? 2 : 3;
      // the news travels along the benches as a wave
      if (want !== p.want) { p.want = want; p.delay = want === 4 ? p.r * 0.18 : p.r * 0.3 + Math.abs(Math.sin((Math.atan2(p.z, p.x) - this.time.value * 0.9) / 2)) * 0.7; }
      if (p.want !== p.tier && (p.delay -= dt) <= 0) { p.tier = p.want; p.next.length = 0; p.hold = 0; if (p.t < 1) p.d = Math.min(p.d, 0.3); }
      if (p.t < 1) { p.t = Math.min(1, p.t + dt / p.d); } else if ((p.hold -= dt) <= 0) { if (!p.next.length) this.act(p); const n = p.next.shift(); p.a = p.b; p.b = n.b; p.d = n.d; p.hold = n.hold; p.t = Math.min(1, dt / n.d); }
      if (eye) { if ((p.away -= dt) < -4 - p.r * 9) p.away = 0.8 + p.r * 1.5; const to = p.away > 0 && p.tier < 2 ? (p.r - 0.5) * 2 : clamp(wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw), -1.05, 1.05); p.head += (to - p.head) * (1 - Math.exp(-dt * p.lag)); }
      const o = p.i * 4, A = p.pose.array; A[o] = p.row + p.a; A[o + 1] = p.row + p.b; A[o + 2] = ease(p.t); A[o + 3] = p.head;
    }
    this.deck?.tick(dt, eye || undefined);
  }
  dispose() { this.off(); this.deck?.dispose(); this.group.removeFromParent(); [...this.meshes, this.under].forEach((m) => { m.geometry.dispose(); m.dispose(); }); this.under.material.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
