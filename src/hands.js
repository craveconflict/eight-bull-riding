// One low-poly hand for every human: bare, slimmer for women, thicker and cuffed as a glove, a mitten for the crowd.
// Numbers are millimetres on a grown man, a left hand lying palm down: [d from the wrist to the fingers, b out of the back of the
// hand, t towards the thumb]. The rig's own finger bones are moved to these joints (seat), so skin and bones always agree.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp;
const MAN = { k: 1 / 940, d: 1, b: 1, t: 1, slim: 1, rim: [21, 30] }, LADY = { k: 1 / 900, d: 0.892, b: 0.84, t: 0.865, slim: 1, rim: [17.5, 25] };
// each finger: its knuckle, how far it leans in, three bone lengths, half width at root, middle and end, height of the knuckle
const ROW = {
  Index: { at: [88, 0, 26.5], to: 0, len: [40, 26, 23], w: [10.4, 9.8, 8.5], up: 13.2 },
  Middle: { at: [90, 1.5, 5.3], to: 0.04, len: [44, 29, 24], w: [10.4, 10, 8.7], up: 13 },
  Ring: { at: [86, 0.5, -15.3], to: 0.073, len: [41, 28, 24], w: [9.9, 9.5, 8.2], up: 12.8 },
  Pinky: { at: [80, -3, -34.4], to: 0.108, len: [32, 21, 21], w: [8.9, 8.4, 7.2], up: 12.2 },
}, NAMES = Object.keys(ROW);
const THUMB = { at: [[20, -7, 18], [56, -14, 37.5], [87, -18.5, 48], [114, -20, 52.5]], nail: [-0.4, 0.45, 0.8], w: [12, 10.6, 9.6] };
// two rings between wrist and knuckles, from the thumb side over the back to the little finger and home under the palm
const PALM = [
  [[25, -6.5, 34], [24, 8.5, 29], [28, 16.5, 14], [28, 17.5, -2], [28, 16.5, -18], [28, 9.5, -30.5], [28, -3, -37], [28, -14, -33.5], [28, -20.5, -21], [28, -18.5, -4], [28, -21.5, 11], [27, -19, 25.5]],
  [[60, -8, 28], [55, 6, 31], [60, 13.6, 13.5], [60, 14.4, -4.5], [58, 12.8, -21.5], [55, 7.5, -37], [54, -3, -44.5], [55, -13.5, -40], [60, -16.5, -23.5], [62, -11.5, -4.5], [61, -13.5, 12.5], [54, -15.5, 25.5]],
];
// what each joint of a finger turns round on a left hand: rolled a little, so curled fingers lie side by side (more in a tight fist)
const ROLL = { Index: [0, 0.01, -0.1, -0.12], Middle: [0, 0, 0, 0], Ring: [0, 0.02, 0.07, 0.09], Pinky: [0, 0.12, 0.09, 0.18] }, SHUT = { Index: [0, -0.03, -0.22, -0.33], Middle: ROLL.Middle, Ring: [0, 0.03, 0.19, 0.3], Pinky: [0, 0.08, 0.52, 0.75] };
export const hinge = (f, n, tight = 0) => V(Math.sin(ROW[f].to), -lerp(ROLL[f][n], SHUT[f][n], tight), -1).normalize();
const put = (S, [d, b, t]) => V(d * S.d * S.k, b * S.b * S.k, t * S.t * S.k);
const seats = (S) => { // the joints, from the wrist, left hand, builder space
  const J = {}; for (const f of NAMES) { const r = ROW[f], a = V(Math.cos(r.to), 0, Math.sin(r.to)), p = put(S, r.at), on = (l) => p.addScaledVector(a, l * S.d * S.k).clone(); J[f + 1] = put(S, [22, 2, r.at[2] * 0.62]); J[f + 2] = p.clone(); J[f + 3] = on(r.len[0]); J[f + 4] = on(r.len[1]); J[f + 5] = on(r.len[2]); }
  THUMB.at.forEach((p, i) => (J['Thumb' + (i + 1)] = put(S, p))); return J;
};
// The ring arm and hand share: 12 corners round the Wrist bone from the thumb side over the back, offsets in builder space.
// Weights before share(): half LowerArm, half Wrist.
export const wristRing = (lady) => { const S = lady ? LADY : MAN; return Array.from({ length: 12 }, (_, i) => { const a = (i / 6) * Math.PI; return [0, Math.sin(a) * S.rim[0] * S.k, Math.cos(a) * S.rim[1] * S.k]; }); };

// Put a fresh model's finger bones on our joints, before anything copies its rest places. Clips keep their hands off the fingers.
export function seat(m, lady, sc) {
  const J = seats(lady ? LADY : MAN), M = new THREE.Matrix4(), arm = m.meshes[0].parent.matrixWorld, ours = new Set();
  for (const s of ['L', 'R']) for (const n in J) { const b = m.bones[`${n}.${s}`], r = m.rest[`${n}.${s}`]; if (!b) continue; r.p.copy(J[n]).multiplyScalar(sc); if (s === 'R') r.p.x *= -1; r.p.add(m.rest[`Wrist.${s}`].p); m.skeleton.boneInverses[m.skeleton.bones.indexOf(b)].copy(M.compose(r.p, r.q, r.s).invert().multiply(arm)); ours.add(b.uuid); }
  for (const c of Object.values(m.clips)) c.tracks = c.tracks.filter((t) => !ours.has(t.name.split('.')[0]));
}

// Triangles of a left hand: corners are { p: [d, b, t] in builder metres from the wrist, w: { bone: weight } }.
function shape(S, fat, light) {
  const tris = [], nails = [], J = seats(S), k = S.k, P = (p, w) => ({ p, w }), at = (q, w, o = 0) => { const v = put(S, q), l = Math.hypot(q[1], q[2]) || 1; v.y += (q[1] / l) * o * k; v.z += (q[2] / l) * o * k; return P(v, w); };
  const tri = (a, b, c) => tris.push([a, b, c]), band = (A, B, skip = []) => A.forEach((a, i) => { const n = (i + 1) % A.length; if (!skip.includes(i)) { tri(a, B[i], A[n]); tri(A[n], B[i], B[n]); } });
  const zip = (A, B) => { let i = 0, j = 0; const d = (a, b) => a.p.distanceToSquared(b.p); while (i < A.length - 1 || j < B.length - 1) if (j === B.length - 1 || (i < A.length - 1 && d(A[i + 1], B[j]) < d(A[i], B[j + 1]))) { tri(A[i], B[j], A[i + 1]); i++; } else { tri(A[i], B[j], B[j + 1]); j++; } };
  // six corners round a finger: two on its flat back, one a side, two on the pad. o = how far back, sides and pad sit along it
  const six = (c, a, n, w, up, pad, o, W, flat = 0.6) => { const s = V().crossVectors(a, n); return [[flat, up, o[0]], [-flat, up, o[0]], [-1, 0, o[1]], [-flat, -pad, o[2]], [flat, -pad, o[2]], [1, 0, o[1]]].map(([x, y, z], i) => P(V().copy(c).addScaledVector(s, x * w * k).addScaledVector(n, y * k).addScaledVector(a, z * k), Array.isArray(W) ? W[[0, 0, 1, 2, 2, 1][i]] : W)); };
  const cap = (R, tip, w) => R.forEach((a, i) => tri(a, P(tip, w), R[(i + 1) % 6])), nail = (A, B, lo, hi) => { const mid = (a, b, t) => V().lerpVectors(a.p, b.p, t), q = [[A, 0], [A, 1], [B, 1], [B, 0]].map(([R, i]) => { const e = R === A ? 0.42 : 0.96, l = mid(A[0], B[0], e), r = mid(A[1], B[1], e); return V().lerpVectors(l, r, i ? 0.88 : 0.12); }), n = V().crossVectors(V().subVectors(q[3], q[0]), V().subVectors(q[1], q[0])).normalize(); const c = q.map((v, i) => P(v.addScaledVector(n, 0.4 * k), i < 2 ? lo : hi)); nails.push([c[0], c[3], c[1]], [c[1], c[3], c[2]]); };
  const Y = V(0, 1, 0), rim = Array.from({ length: 12 }, (_, i) => { const a = (i / 6) * Math.PI, g = light ? 0 : fat && fat + 1.8; return P(V(0, Math.sin(a) * (S.rim[0] + g) * k, Math.cos(a) * (S.rim[1] + g) * k), { LowerArm: 0.5, Wrist: 0.5 }); });
  const T = THUMB.at.map((_, i) => J['Thumb' + (i + 1)]), th = [0, 1, 2].map((i) => V().subVectors(T[i + 1], T[i]).normalize()), up = (a) => { const n = V(...THUMB.nail); return n.addScaledVector(a, -n.dot(a)).normalize(); }, sl = S.slim, thick = S.b * sl;
  if (light) { // a mitten: palm, one block of four fingers that still bends, a thumb
    const X = V(1, 0, 0), c = (d, t) => put(S, [d, 0, t]), pair = (n, o) => [0, 1, 2, 3, 4, 5].map((i) => ({ [(i < 1 || i > 3 ? 'Index' : 'Ring') + n]: 1 - o, ...(o ? { [(i < 1 || i > 3 ? 'Index' : 'Ring') + (n + 1)]: o } : {}) })), slab = (d, t, w, u, p, W) => six(c(d, t), X, Y, (w + fat) * S.t, (u + fat) * thick, (p + fat) * thick, [0, 0, 0], 0, 0.82).map((q, i) => ({ ...q, w: W[i] }));
    const rows = [slab(50, 1, 39, 14.5, 17, Array(6).fill({ Wrist: 1 })), slab(90, 1, 40.5, 12.5, 13, pair(1, 0.4)), slab(125, 1.5, 37, 10, 8.5, pair(2, 0)), slab(133, 1.5, 35.5, 9.5, 8, pair(3, 0)), slab(170, 1, 29, 6, 7, pair(4, 0))];
    rows[0].forEach((h, j) => { const [a, b, c] = [2, 3, 4].map((q) => rim[(2 * j + q) % 12]), n = rows[0][(j + 1) % 6]; tri(a, h, b); tri(b, h, n); tri(b, n, c); }); rows.forEach((r, i) => i && band(rows[i - 1], r)); cap(rows[4], put(S, [182, -1, 1]), { Middle4: 1 });
    const a = V().subVectors(T[2], T[0]).normalize(), n = up(a), q = [[T[0], 13, { Wrist: 0.5, Thumb1: 0.5 }], [T[1], 12, { Thumb1: 0.5, Thumb2: 0.5 }], [T[2], 10.5, { Thumb2: 0.5, Thumb3: 0.5 }], [V().lerpVectors(T[2], T[3], 0.8), 8.5, { Thumb3: 1 }]].map(([p, w, W]) => six(p, a, n, (w + fat) * sl, (w * 0.8 + fat) * sl, (w * 0.8 + fat) * sl, [0, 0, 0], W)); for (let i = 1; i < 4; i++) band(q[i - 1], q[i]); cap(q[3], T[3], { Thumb3: 1 }); return { tris, nails, rim };
  }
  const near = (t) => { const x = NAMES.map((f) => ROW[f].at[2]); for (let i = 0; i < 3; i++) if (t > x[i + 1]) { const u = Math.max(0, Math.min(1, (x[i] - t) / (x[i] - x[i + 1]))); return { [NAMES[i] + 1]: 1 - u, [NAMES[i + 1] + 1]: u }; } return { Pinky1: 1 }; }, some = (w, m) => Object.fromEntries(Object.entries(w).map(([b, x]) => [b, x * m]));
  const P1 = PALM[0].map((q, i) => at(q, { 0: { Wrist: 0.45, Thumb1: 0.55 }, 1: { Wrist: 0.7, Thumb1: 0.3 }, 10: { Wrist: 0.65, Thumb1: 0.35 }, 11: { Wrist: 0.4, Thumb1: 0.6 } }[i] || { Wrist: 1 }, fat)), P2 = PALM[1].map((q, i) => { const g = { 0: 0.45, 1: 0.12, 11: 0.35, 10: 0.12 }[i] || 0, w = some(near(q[2]), 0.6 * (1 - g)); w.Wrist = 0.4 * (1 - g); if (g) w.Thumb1 = g; return at(q, w, fat); });
  band(rim, P1); band(P1, P2, [0, 11]);
  const root = NAMES.map((f, i) => { const r = ROW[f], a = V(Math.cos(r.to), 0, Math.sin(r.to)), g = fat * 0.45, [A, B] = [f + 1, f + 2]; return six(J[B], a, Y, (r.w[0] * S.t + g), (r.up + fat) * S.b, (14 + r.at[1] + fat) * S.b, [0, 11 * S.d, 11 * S.d], [{ [A]: 0.72, [B]: 0.28 }, { [A]: 0.55, [B]: 0.45 }, { [A]: 0.5, [B]: 0.5 }]); });
  for (let i = 0; i < 3; i++) { const a = root[i][2], b = root[i + 1][5], w = some(a.w, 0.5); for (const n in b.w) w[n] = b.w[n] * 0.5; root[i][2] = root[i + 1][5] = P(V().addVectors(a.p, b.p).multiplyScalar(0.5).add(V(0, -1 * k, 0)), w); }
  zip(P2.slice(0, 7), [root[0][5], ...root.flatMap((r) => [r[0], r[1]]), root[3][2]]); zip([...P2.slice(6), P2[0]], [root[3][2], ...[3, 2, 1, 0].flatMap((i) => [root[i][3], root[i][4]]), root[0][5]]);
  for (let i = 0; i < 3; i++) { const W = root[i][2]; tri(root[i][1], W, root[i + 1][0]); tri(root[i + 1][4], W, root[i][3]); }
  NAMES.forEach((f, i) => {
    const r = ROW[f], a = V(Math.cos(r.to), 0, Math.sin(r.to)), b = (n) => f + n, h = (n) => ({ [b(n)]: 0.5, [b(n + 1)]: 0.5 }), one = (n) => ({ [b(n)]: 1 }), [w0, w1, w2] = r.w.map((x) => x * sl + fat * 0.75), g = fat * 0.25, R = (c, w, u, p, o, W) => six(J[c], a, Y, w * S.t, u * S.b + g, p * S.b + g, o.map((x) => x * S.d), W);
    const q = [root[i], R(b(2), w0, w0 * 1.12, w0 * 0.98, [9, 15, 18], one(2)), R(b(3), w1, w1 * 0.96, w1 * 0.95, [-5, -6, -8], one(2)), R(b(3), w1 * 1.04, w1 * 1.16, w1 * 0.78, [0, 0, 0], h(2)), R(b(3), w1 * 0.97, w1 * 0.92, w1 * 0.95, [4.5, 6, 8], one(3)), R(b(4), w2 * 1.04, w2 * 0.98, w2 * 0.9, [0, 0, 0], h(3)), R(b(5), w2 * 0.9, w2 * 0.6, w2 * 0.84, [-4, -4.5, -5], one(4))];
    for (let j = 0; j < q.length - 1; j++) band(q[j], q[j + 1]); cap(q[6], V().copy(J[b(5)]).add(V(0, -1.6 * k * S.b, 0)), one(4)); if (!fat) nail(q[5], q[6], { [b(3)]: 0.29, [b(4)]: 0.71 }, one(4));
  });
  { const [w0, w1, w2] = THUMB.w.map((x) => x * sl + fat * 0.8), a1 = V().addVectors(th[0], th[1]).normalize(), a2 = V().addVectors(th[1], th[2]).normalize(), Z = S.t, one = (n) => ({ ['Thumb' + n]: 1 }), R = (i, a, w, u, p, o, W) => six(T[i], a, up(a), w * Z, u * thick, p * thick, o, W);
    const q = [[P1[0], P1[1], P2[1], P2[0], P2[11], P1[11]], R(1, a1, w0, w0 * 0.92, w0 * 0.95, [-3, -1, 1], one(1)), R(1, a1, w0 * 0.97, w0 * 0.9, w0 * 0.9, [4, 7, 9], one(2)), R(2, a2, w1, w1 * 0.86, w1 * 0.88, [-5, -5, -7], one(2)), R(2, a2, w1 * 1.03, w1 * 0.98, w1 * 0.76, [0, 0, 0], { Thumb2: 0.5, Thumb3: 0.5 }), R(2, a2, w1, w1 * 0.8, w1 * 0.92, [5, 6, 8], one(3)), R(3, th[2], w2 * 0.9, w2 * 0.52, w2 * 0.76, [-4, -4.5, -5], one(3))];
    for (let j = 0; j < q.length - 1; j++) band(q[j], q[j + 1]); cap(q[6], V().copy(T[3]).addScaledVector(up(th[2]), -1.6 * k), one(3)); if (!fat) nail(q[5], q[6], one(3), one(3)); }
  const plate = []; // a stiff pad on the back of a glove, like the lid of a small tin
  if (fat) {
    const blend = (a, b, t, up) => { const w = some(a.w, 1 - t); for (const n in b.w) w[n] = (w[n] || 0) + b.w[n] * t; return P(V().lerpVectors(a.p, b.p, t).add(V(0, up * k, 0)), w); }, knob = [root[0][1], root[1][1], root[2][1]], A = [2, 3, 4].map((i) => [P1[i], P2[i], 0.25]), rows = (up) => [A.map((q) => blend(...q, up)), A.map((q) => blend(q[1], q[1], 0, up)), A.map((q, i) => blend(q[1], knob[i], 0.72, up))], T = rows(2.4), B = rows(-1.5), loop = (R) => [...R[0], R[1][2], ...[...R[2]].reverse(), R[1][0]], top = loop(T), low = loop(B);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) plate.push([T[j][i], T[j + 1][i], T[j][i + 1]], [T[j][i + 1], T[j + 1][i], T[j + 1][i + 1]]); top.forEach((a, i) => { const n = (i + 1) % 8; plate.push([a, top[n], low[i]], [top[n], low[n], low[i]]); });
  }
  return { tris, nails, rim, plate };
}
// a glove's short cuff: runs back over the forearm with a sewn hem and a real edge that turns in, or slips up a long sleeve (tuck)
function cuff(S, rim, axis, fat, tuck) {
  const tris = [], hem = [], k = S.k, ring = (l, o, w = 1) => rim.map((q, i) => { const a = (i / 6) * Math.PI, g = l / 46; return { p: V().copy(axis).multiplyScalar(l * k).add(V(0, Math.sin(a) * (lerp(S.rim[0], S.rim[0] + 6, g) + o) * k, Math.cos(a) * (lerp(S.rim[1], S.rim[1] + 3, g) + o) * k)), w: { LowerArm: lerp(0.5, 1, w), Wrist: lerp(0.5, 0, w) } }; });
  const q = tuck ? [ring(62, 1.2), ring(46, 2.4), ring(30, fat * 0.8 + 0.6), ring(12, fat + 1.4, 0.6), rim] : [ring(34, -1.5), ring(47, 0.6), ring(48, fat + 3), ring(38, fat + 3), ring(37, fat + 1.4), ring(12, fat + 1.6, 0.6), rim]; for (let j = 0; j < q.length - 1; j++) q[j].forEach((a, i) => { const n = (i + 1) % 12; (!tuck && j > 0 && j < 4 ? hem : tris).push([a, q[j + 1][i], q[j][n]], [q[j][n], q[j + 1][i], q[j + 1][n]]); }); return [tris, hem];
}

const MADE = {}, box = new THREE.Color();
// Take the rig's own hands off a Kit and put ours on, in whatever the rig wore there: skin stays skin, cloth or leather becomes a glove.
// glove = { color, kind } puts one on somebody whose rig came barehanded, fat makes it thicker (millimetres), plate colours a
// hard pad on its back and the hem, tuck lets it end inside a long sleeve instead of over a bare arm.
export function hands(K, at, { lady, light, glove = {} } = {}) {
  const fat = glove.fat || 2.2;
  const S = lady ? LADY : MAN, own = K.parts.filter((p) => p.file && p.part === 'body'), wx = at['Wrist.L'].x; let most = null;
  for (const p of own) { let n = 0; for (const t of p.tris) if (Math.min(...t.map((v) => Math.abs(v[0]))) > wx + 0.03) n++; if (n && (!most || n > most.n)) most = { n, kind: p.kind, color: p.color }; } if (!most) return; if (glove.color) { most.kind = glove.kind || 'leather'; most.color = new THREE.Color(glove.color); }
  if (own.length) { const all = `body/${[...new Set(own.map((p) => p.mat))].join('|')}`; K.cut(all, { x: [wx, Infinity] }).cut(all, { x: [-Infinity, -wx] }); }
  const bare = most.kind === 'skin', key = [!!lady, !!light, bare || fat].join(), { tris, nails, rim, plate } = (MADE[key] ||= shape(S, bare ? 0 : fat, light));
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    const w = at[`Wrist.${s}`], e = at[`LowerArm.${s}`], seen = new Map(), corner = (c) => { let v = seen.get(c); if (!v) { const b = Object.entries(c.w).filter((q) => q[1] > 0).sort((p, q) => q[1] - p[1]).slice(0, 4), n = b.reduce((a, q) => a + q[1], 0); while (b.length < 4) b.push(['Wrist', 0]); seen.set(c, (v = [w.x + x * c.p.x, w.y + c.p.y, w.z + c.p.z, 0, 1, 0, ...b.map((q) => K.joint[`${q[0]}.${s}`]), ...b.map((q) => q[1] / n)])); } return v; };
    const add = (list, color, mat) => list.length && K.parts.push({ part: 'body', mat, kind: most.kind, color: color.clone(), tris: list.map((t) => { const q = t.map(corner); return x > 0 ? q : [q[0], q[2], q[1]]; }) });
    add(tris, most.color, 'hand'); add(nails, box.copy(most.color).lerp(new THREE.Color('#ffe9dc'), 0.3), 'nail'); if (bare || light) continue;
    const [sleeve, hem] = cuff(S, rim, V(Math.abs(e.x) - Math.abs(w.x), e.y - w.y, e.z - w.z).normalize(), fat, glove.tuck), trim = glove.plate && new THREE.Color(glove.plate); add(sleeve, most.color, 'hand'); add(hem, trim || most.color, 'hand'); if (trim) add(plate, trim, 'hand');
  }
}
