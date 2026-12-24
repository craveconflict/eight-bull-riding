// Who stands for the arm pages, every pose an arm gets into, and the real skinned corners of one arm. Used by arms-wall.html and arms-check.html.
import * as THREE from 'three';
import { Human, Bull, Rider, Ragdoll } from '/src/actors.js';
import { createRide, DT } from '/src/sim.js';
import { Actor, HANDS, armInArm } from '/src/scenes.js';
import '/src/staff.js'; // hangs the two deck men in the cast
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
export const WHO = { woman: ['woman'], farmer: ['farmer'], casual: ['casual'], suit: ['suit'], swat: ['swat'], astronaut: ['astronaut'], plaster: ['farmer', { cast: true }], colt: ['colt'], gateman: ['gateman'], deck0: ['deck0'], deck1: ['deck1'], clown: ['clown'], doc: ['doc'], medic: ['folk9'], helper: ['folk7'], crowd0: ['folk0'], crowd2: ['folk2'], crowd4: ['folk4'], crowd8: ['folk8'] };
const RIDERS = /farmer|casual|suit|swat|astronaut|plaster|colt/;

// ---------- poses ----------
const both = (f) => (o, k, t, F) => f(o, k, F, o.h.points[k > 0 ? 'shoulderL' : 'shoulderR'] || o.h.m.rest[k > 0 ? 'UpperArm.L' : 'UpperArm.R'].p);
const bent = (deg, palm) => both((o, k, F, S) => { const a = (deg * Math.PI) / 180, L = o.h.len, u = V(k * 0.22, -1, 0.12).normalize(), x = V(-1, 0, 0).addScaledVector(u, u.x).normalize(), f = u.clone().applyAxisAngle(x, a); return { at: S.clone().addScaledVector(u, L.ua).addScaledVector(f, L.la + L.palm), dir: f, palm: palm ? V(0, palm, 0) : V(-k, 0, 0), el: u.clone().sub(f).add(V(k * 0.01, 0, -0.01)), curl: 0.35, still: true }; });
const reachTo = (d, dir, palm, el, curl = 0.3) => both((o, k, F, S) => ({ at: S.clone().add(V(k * d[0], d[1], d[2]).multiplyScalar(o.h.len.ua + o.h.len.la + o.h.len.palm)), dir: V(k * dir[0], dir[1], dir[2]).normalize(), palm: V(k * palm[0], palm[1], palm[2]), el: V(k * el[0], el[1], el[2]), curl, still: true }));
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }), THING = {
  rope: () => new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 10), mat('#a67c52')), cup: () => new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.037, 0.1, 14), mat('#e9dcc4')),
  money: () => { const g = new THREE.Group(); for (let i = -2; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.15, 0.0008).translate(0, 0.045, i * 0.0012), mat('#8fa679')); m.rotation.z = i * -0.16; g.add(m); } return g; },
};
const GESTURE = {
  hang: 'rest', straight: reachTo([0.97, -0.02, 0.06], [1, 0, 0.05], [0, -1, 0], [0, -0.4, -1], 0.1), front: reachTo([0, -0.02, 0.97], [0, 0, 1], [-1, 0, 0], [0.5, -1, 0], 0.15), bent45: bent(45), bent90: bent(90), bent140: bent(140), palmup: bent(80, 1), palmdown: bent(80, -1),
  over: reachTo([0.1, 0.96, 0.06], [0, 1, 0], [-0.3, 0, 1], [1, 0, -0.2]), behind: reachTo([-0.12, -0.52, -0.36], [-1, 0, -0.1], [0, 0, -1], [0.8, 0, -0.8], 0.4), fold: 'fold', hips: 'hips', brim: 'brim',
  point: both((o, k, F, S) => { const d = V(k * 0.15, 0.05, 1).normalize(); return { at: S.clone().addScaledVector(d, 0.45), dir: d, palm: V(-k * 0.5, -0.8, 0), el: V(k * 0.6, -0.8, -0.3), curl: 1.25, point: true, still: true }; }), rope: 'hold', cup: 'hold', money: 'hold',
};
const ride = (h, sc) => { const r = createRide({ bull: 'biscuit', seed: 4, grip: 'rope' }), bull = new Bull('biscuit').addTo(sc), rider = new Rider(h); return { r, s: r.s, bull, rider, key: (v) => (Math.abs(v) < 0.08 ? 0 : -Math.sign(v)) }; };
const RIDING = {
  wait: (h, sc, cb) => { const e = ride(h, sc); for (let i = 0; i < 60; i++) { e.bull.update(e.s, DT); e.rider.update(e.s, e.bull, DT); } cb('wait', { bull: e.bull }); e.bull.dispose(); },
  ride: (h, sc, cb) => { const e = ride(h, sc), at = [1.3, 2.6, 3.9, 5.2]; for (let n = 0, i = 0; n < 4 && i < 900; i++) { e.s.hold = 1; e.r.step({ f: e.key(e.s.A + e.s.Av * 0.2), s: e.key(e.s.B + e.s.Bv * 0.2) }); if (i % 60 < 14) e.s.arm = i % 120 < 60 ? 1 : -1; e.bull.update(e.s, DT); e.rider.update(e.s, e.bull, DT); if (i * DT >= at[n]) cb(`ride${++n}`, { bull: e.bull }); } e.bull.dispose(); },
  cocky: (h, sc, cb) => { const e = ride(h, sc); for (let i = 0; i < 220; i++) { Object.assign(e.s, { A: 0, B: 0, Av: 0, Bv: 0, felt: [0, 0, 0], pitch: 0, roll: 0, phase: 0, y: 0.95, balance: 1, cocky: i > 40 ? 1 : 0 }); e.s.t += DT; e.bull.update(e.s, DT); e.rider.update(e.s, e.bull, DT); if (i === 100 || i === 219) cb(i > 100 ? 'cocky2' : 'cocky1', { bull: e.bull }); } e.bull.dispose(); },
  fall: (h, sc, cb) => { for (const [cause, seed] of [['front', 1], ['back', 2], ['side', 3]]) { const e = ride(h, sc), s = e.s; for (let i = 0; i < 90; i++) { s.hold = 1; e.r.step({ f: e.key(s.A), s: e.key(s.B) }); if (i > 70) cause === 'side' ? (s.B = (i - 70) / 19) : (s.A = ((cause === 'front' ? 1 : -1) * (i - 70)) / 19); e.bull.update(s, DT); e.rider.update(s, e.bull, DT); }
    const f = V(Math.cos(s.psi), 0, -Math.sin(s.psi)), r = V(Math.sin(s.psi), 0, Math.cos(s.psi)), v = V(...s.seatVel).clampLength(0, 5.5), w = cause === 'side' ? f.clone().multiplyScalar(2.6) : r.clone().multiplyScalar(cause === 'front' ? -4.2 : 3.2); v.addScaledVector(cause === 'side' ? r : f, cause === 'back' ? -2 : 2.3).y += 2.2 - seed * 0.1;
    const rag = new Ragdoll(h, v, w, e.rider.j, { cause }); e.bull.dispose(); for (let t = 0; t < 4.2; t += 1 / 60) rag.update(1 / 60); cb(`fall ${cause}`, { low: true }); h.floor = 0; } },
};
export const POSES = [...Object.keys(GESTURE).slice(0, 1), 'walk', ...Object.keys(GESTURE).slice(1), 'link', ...Object.keys(RIDING)];
// Puts h into a pose and calls cb(name, { sides, others, low, bull }) for each picture it is worth.
export function strike(who, h, pose, sc, cb) {
  h.floor = 0; h.snap = null; if (RIDING[pose]) return RIDERS.test(who) && RIDING[pose](h, sc, cb);
  const a = new Actor(h, 0, 0, 0), run = (n) => { for (let i = 0; i < n; i++) a.tick(1 / 60); };
  if (pose === 'walk') { a.do('rest'); a.walk([0, 60], { sp: 1.1 }); run(75); for (let i = 0; i < 8; i++) { let n = 0; do run(1); while (Math.floor(a.ph * 8) !== i && n++ < 200); cb(`walk${i}`, {}); } return; }
  if (pose === 'link') { const lady = h.lady, p = new Human(lady ? 'colt' : 'woman'), b = new Actor(p, 0.4, 0, 0); sc.add(p.root); const him = lady ? b : a, her = lady ? a : b; armInArm(him, her, 1); for (let i = 0; i < 60; i++) { him.tick(1 / 60); her.tick(1 / 60); } cb('link', { sides: lady ? ['R', 'L'] : ['L'], others: [p], link: true }); p.dispose(); return; }
  const thing = THING[pose] && ['L', 'R'].map((s) => { const o = THING[pose](); o.traverse((x) => (x.castShadow = x.receiveShadow = true)); sc.add(o); a.give(s, o, [0, 0, 0], [0, 0, 0], { hold: { rope: 'pole', cup: 'cup', money: 'pinch' }[pose] }); return o; });
  a.do(typeof GESTURE[pose] === 'string' ? HANDS[GESTURE[pose]] : GESTURE[pose], 0.01); run(14); cb(pose, {}); thing?.forEach((o) => o.removeFromParent());
}

// ---------- the corners ----------
const PART = (n, s) => { const [b, e] = n.split('.'); if (e !== s) return ''; return /^UpperArm/.test(b) ? 'u' : /^LowerArm/.test(b) ? 'l' : b === 'Wrist' ? 'w' : /^Thumb/.test(b) ? 't' : /^(Index|Middle|Ring|Pinky)/.test(b) ? (b.endsWith('1') ? 'w' : 'f') : ''; };
const TOPO = new WeakMap(); // per finished shape, shared by everybody who wears it
// Every triangle of a person, welded: where it was built, what it is made of, which part of which arm it hangs from.
export function topo(h) {
  const meshes = []; h.root.traverse((o) => { if (o.isSkinnedMesh && o.name !== 'Skirt') meshes.push(o); }); const key = meshes[0].geometry; let T = TOPO.get(key); if (T) return { ...T, meshes }; const names = h.m.skeleton.bones.map((b) => b.name), at = names.map((n) => [PART(n, 'L'), PART(n, 'R')]), R = h.m.rest, sc = h.sc;
  const axis = ['L', 'R'].map((s) => [R[`UpperArm.${s}`].p, R[`LowerArm.${s}`].p, R[`Wrist.${s}`].p, R[`Middle2.${s}`].p]), weld = new Map(), id = (x, y, z) => { const k = `${Math.round(x * 5e3)},${Math.round(y * 5e3)},${Math.round(z * 5e3)}`; let i = weld.get(k); if (i === undefined) weld.set(k, (i = weld.size)); return i; };
  const v = V(), tris = []; meshes.forEach((m, mi) => { const A = m.geometry.attributes, ix = m.geometry.index?.array, n = ix ? ix.length : A.position.count;
    for (let i = 0; i < n; i += 3) { const c = [0, 1, 2].map((q) => (ix ? ix[i + q] : i + q)), t = { m: mi, c, skin: /skin/.test(m.name), hat: /felt|straw/.test(m.name), w: [{}, {}], b: {}, p: [], id: [] };
      for (const e of c) { v.fromBufferAttribute(A.position, e).multiplyScalar(sc); t.p.push(v.clone()); t.id.push(id(v.x, v.y, v.z)); for (let j = 0; j < 4; j++) { const w = A.skinWeight.getComponent(e, j) / 3; if (!w) continue; const b = A.skinIndex.getComponent(e, j); for (const s of [0, 1]) if (at[b][s]) t.w[s][at[b][s]] = (t.w[s][at[b][s]] || 0) + w; t.b[names[b].split('.')[0]] = (t.b[names[b].split('.')[0]] || 0) + w; } }
      const sum = t.w.map((o) => Object.values(o).reduce((a, b) => a + b, 0)), s = sum[0] > sum[1] ? 0 : 1; t.on = sum[s] >= 0.5 ? s : -1; if (t.on >= 0) { t.part = Object.entries(t.w[s]).sort((a, b) => b[1] - a[1])[0][0]; const [S, , W] = axis[s], c0 = V().add(t.p[0]).add(t.p[1]).add(t.p[2]).multiplyScalar(1 / 3), ax = V().copy(W).sub(S).normalize(); t.x = V().copy(c0).sub(S).dot(ax); } else t.bone = Object.entries(t.b).sort((a, b) => b[1] - a[1])[0][0];
      tris.push(t); } });
  T = { tris, arm: [0, 1].map((s) => tris.filter((t) => t.on === s)), body: tris.filter((t) => t.on < 0), axis }; TOPO.set(key, T); return { ...T, meshes };
}
// world place of the corners of some triangles, as the graphics card would put them
export function skinned(h, T, tris) {
  const bones = h.m.skeleton.bones, inv = h.m.skeleton.boneInverses; h.root.updateMatrixWorld(true); const M = T.meshes.map((m) => bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inv[i]).multiply(m.bindMatrix).elements)), out = [];
  for (const t of tris) { const A = T.meshes[t.m].geometry.attributes, P = A.position, J = A.skinIndex, W = A.skinWeight, E = M[t.m], p = []; for (const i of t.c) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), o = V(); for (let j = 0; j < 4; j++) { const w = W.getComponent(i, j); if (!w) continue; const e = E[J.getComponent(i, j)]; o.x += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); o.y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); o.z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); } p.push(o); } out.push(p); }
  return out;
}
export const turnOf = (h, n) => h.m.bones[n].getWorldQuaternion(Q()).multiply(h.m.rest[n].q.clone().invert());
