// The rider on the bull, and the falling body.
import * as THREE from 'three';
import { clamp, lerp, SEAT } from './sim.js';
import { SIDES, frameQ, LIE, GRIP } from './human.js';
import { reach } from './glb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- followers: move toward a target with weight, at any frame rate ----------
class Drag { // damp 1 = never overshoots, below 1 = swings past a little
  constructor(w, damp = 1) { this.w = w; this.damp = damp; this.x = null; this.v = V(); }
  to(t, dt, w = this.w) {
    if (!this.x) this.x = t.clone(); const f = 1 + 2 * dt * this.damp * w, oo = w * w, det = 1 / (f + dt * dt * oo);
    for (const k of ['x', 'y', 'z']) { const x = this.x[k], v = this.v[k]; this.x[k] = (f * x + dt * v + dt * dt * oo * t[k]) * det; this.v[k] = (v + dt * oo * (t[k] - x)) * det; } return this.x;
  }
}
class Turn { // the same for rotations: two easings in a row start and stop softly
  constructor(w) { this.w = w; this.a = null; }
  to(q, dt) { if (!this.a) { this.a = q.clone(); this.q = q.clone(); } const e = 1 - Math.exp(-dt * this.w); this.a.slerp(q, e); return this.q.slerp(this.a, e); }
}

// ---------- rider on the bull ----------
// What the riding hand is closed round, at rest on the bull: its middle, the way it runs out past his thumb, how thick, and the grip that fits
export const HOLD = {
  rope: (b, F) => ({ at: b.at(F, V(0, b.handle.y + 0.019, b.handle.z)), y: V(-1, 0, 0).applyQuaternion(F.q), r: 0.017, grip: 'pole' }),
  mane: (b, F) => ({ at: b.at(F, V(0.026, b.mane, MANE)), y: V(-0.95, 0.1, -0.3).normalize().applyQuaternion(F.q), r: 0.01, grip: 'stick' }),
  horns: (b) => ({ at: V(0.062, 0.02, 0.018).applyQuaternion(b.head.q).add(b.horn), y: V(-0.88, 0, -0.47).applyQuaternion(b.head.q), r: 0.044, grip: 'cup' }),
}, MANE = SEAT[0] + 0.42;
// Where the spare hand clamps down beside it: on the rope next to the handle, in the same hair, flat on the neck (n: straight out of the hide)
const beside = (b, grip) => {
  if (grip === 'mane') return { at: V(-0.072, b.mane - 0.004, MANE + 0.004), y: V(0.95, 0.1, -0.25).normalize(), r: 0.01, grip: 'stick' };
  const rope = grip === 'rope', h = b.hit(SEAT[0] + (rope ? 0.17 : 0.68), Math.PI / 2 + (rope ? 0.44 : 0.3), 1), n = V().copy(h.d).normalize(); return { at: V().copy(h.p).addScaledVector(n, rope ? 0.016 : 0.004), y: V(1, 0, 0).addScaledVector(n, -n.x).normalize(), r: rope ? 0.016 : 0, grip: rope ? 'pole' : 'flat', n: rope ? null : n };
};
// a handful of hair standing up into his fist: root on the hide, waist in the hand, loose ends out of both sides
function tuft(bull) {
  const P = [], top = bull.surface(MANE, Math.PI / 2, 1), rnd = (i, n) => hash(i * 3.1 + n) - 0.5; bull.mane = top + 0.042;
  for (let i = 0; i < 22; i++) { const k = i % 2 ? 1 : -1, row = [V(0.015 + rnd(i, 1) * 0.1, top - 0.012, MANE + rnd(i, 2) * 0.09), V(0.015 + k * 0.026 + rnd(i, 3) * 0.02, bull.mane - 0.012, MANE + rnd(i, 4) * 0.016), V(0.015 + k * (0.052 + rnd(i, 5) * 0.02), bull.mane + rnd(i, 6) * 0.014, MANE + rnd(i, 7) * 0.02), V(0.015 + k * (0.085 + rnd(i, 8) * 0.03), bull.mane - 0.012 + rnd(i, 9) * 0.03, MANE + 0.02 + rnd(i, 10) * 0.05)], w = [0.011, 0.008, 0.007, 0.0005];
    const ring = row.map((c, n) => [0, 1, 2].map((q) => { const d = V().copy(row[Math.min(3, n + 1)]).sub(row[Math.max(0, n - 1)]).normalize(), a = V().crossVectors(d, Z).normalize(), b = V().crossVectors(d, a), t = q * 2.094 + i; return V().copy(c).addScaledVector(a, Math.cos(t) * w[n]).addScaledVector(b, Math.sin(t) * w[n]); })); for (let n = 0; n < 3; n++) for (let q = 0; q < 3; q++) { const u = (q + 1) % 3; P.push(ring[n][q], ring[n + 1][q], ring[n][u], ring[n][u], ring[n + 1][q], ring[n + 1][u]); } }
  const g = new THREE.BufferGeometry().setFromPoints(P); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(bull.look.stripe).lerp(new THREE.Color(bull.look.belly), 0.12), roughness: 0.95, flatShading: true, side: THREE.DoubleSide })); m.castShadow = true; bull.rig.add(m);
}
const SHIFT = { rope: 0, mane: 0.14, horns: 0.5 };
export class Rider {
  constructor(human) { this.h = human; this.reset(); }
  reset() {
    this.arm = new Drag(12.5, 0.5); this.wrist = new Drag(20, 0.5); this.chest = new Turn(38); this.head = new Turn(21); this.lean = new Drag(30); this.feet = { L: new Drag(17, 0.6), R: new Drag(17, 0.6) }; this.shift = new Drag(14); this.gut = new Drag(18, 0.7); this.hand = null; this.save = this.back = 0;
    this.wave = 0; this.show = 0; this.hatT = 0; this.go = 0; this.idle = 0; this.free = null; this.held = this.two = null; this.fore = { L: V(-0.2, -0.6, 0.77), R: V(0.2, -0.6, 0.77) }; this.h.hat(true); this.shape('loose');
  }
  shape(n) { if (this.free === n) return; this.free = n; if (GRIP[n]) this.h.grip('R', n); else this.h.fist('R', { lap: 0.26 }[n] ?? 0.5); }
  // where a shoulder ends up for a pelvis and a chest, before pose() is asked
  shoulder(s, j) {
    const h = this.h, R = h.m.rest;
    return V().copy(R[`UpperArm.${s}`].p).sub(R.Chest.p).applyQuaternion(j.chestQ).add(V().copy(R.Chest.p).sub(R.Abdomen.p).applyQuaternion(Q().slerpQuaternions(j.pelvisQ, j.chestQ, 0.55))).add(V().copy(R.Abdomen.p).sub(h.crotch).applyQuaternion(j.pelvisQ)).add(j.pelvis);
  }
  update(s, bull, dt) {
    if (dt <= 0) return;
    const h = this.h, F = bull.F.chest, up = V().copy(Y).applyQuaternion(F.q), bf = V().copy(Z).applyQuaternion(F.q), br = V(-1, 0, 0).applyQuaternion(F.q);
    const f = V(Math.cos(s.psi), 0, -Math.sin(s.psi)), right = V(Math.sin(s.psi), 0, Math.cos(s.psi)), A = clamp(s.A, -1.2, 1.2), B = clamp(s.B, -1.2, 1.2);
    const shift = this.shift.to(V(SHIFT[s.grip]), dt).x, over = shift / 0.5, save = (this.save += ((s.save || 0) - this.save) * (1 - Math.exp(-dt * 16)));
    // what the body feels: thrown weight arrives a little late and bends him
    const press = clamp(s.squeeze || 0, 0, 1), show = (this.show += ((h.cast ? 0 : clamp(s.cocky || 0, 0, 1) * (1 - press)) - this.show) * (1 - Math.exp(-dt * 7))), felt = this.gut.to(V(clamp(s.felt[0], -25, 25), clamp(s.felt[1], -25, 30), clamp(s.felt[2], -25, 25)), dt), load = clamp(felt.y / 25, -0.6, 1);
    // pelvis: rides the hide, slides around the barrel, lifts when the bull drops away
    const seat = bull.at(F, V(0, bull.seatTop - 0.018 + over * 0.05, SEAT[0] + shift - 0.055 + over * 0.035)).addScaledVector(up, s.lift - s.slide * s.slide * 1.1 - s.jolt * 0.03).addScaledVector(br, s.slide);
    // riding hand never leaves its hold, so the body has to give instead: he sits back far enough for the arm to pass in front of his belly
    const max = (h.len.ua + h.len.la) * 0.955 + h.len.palm * 0.75; if (s.grip === 'mane' && !bull.mane) tuft(bull);
    const T = HOLD[s.grip](bull, F); if (this.held !== T.grip) h.grip('L', (this.held = T.grip));
    // the palm lies on it and the fingers run on from the forearm, so the wrist stays straight whatever the bull does
    const lay = (T, s) => { const g = GRIP[T.grip], d = V().copy(this.fore[s]).applyQuaternion(F.q), S = h.len.palm / 0.08; if (T.n) d.addScaledVector(T.n, -0.85 * d.dot(T.n)); d.addScaledVector(T.y, -0.55 * d.dot(T.y)).normalize(); const n = V().crossVectors(d, T.y).multiplyScalar(s === 'L' ? 1 : -1).normalize(); return { d, n, at: V().copy(T.at).addScaledVector(n, (T.r - g.n) * S - T.r).addScaledVector(d, -g.d * S) }; };
    let hold = lay(T, 'L').at;
    this.back = lerp(this.back ?? 0, clamp((0.27 - V().copy(hold).sub(seat).dot(f)) * 0.9, 0, 0.16), 1 - Math.exp(-dt * 25)); seat.addScaledVector(bf, -this.back);
    const tilt = this.lean.to(V(Math.tan(A * 0.95) + over * 0.75, 0, Math.tan(B * 0.95)), dt), lean = V().copy(Y).addScaledVector(f, tilt.x).addScaledVector(right, tilt.z).normalize();
    const pUp = V().copy(up).lerp(lean, 0.5).addScaledVector(br, s.slide * 1.1).normalize(), pelvisQ = frameQ(bf, pUp).multiply(Q().setFromAxisAngle(X, -0.14 + load * 0.08));
    // chest: rounded over the hand, free shoulder back, folding a bit more under load. It follows the turn, never snaps to it.
    let chestQ = frameQ(V().copy(f).lerp(bf, 0.35).addScaledVector(right, 0.2 - s.headYaw * 0.22 - save * 0.35), lean).multiply(Q().setFromAxisAngle(X, 0.3 + 0.1 * Math.abs(s.cf) + load * 0.14 + save * 0.18 + press * 0.32 - show * 0.3));
    // a held key bends him that way at once, on top of whatever the bull is doing to him
    const kf = clamp(s.cf || 0, -1, 1), kr = clamp(s.cs || 0, -1, 1) + show * 0.45 * (s.cockySide || 0), by = V().addScaledVector(f, kf * (kf > 0 ? 0.5 - over * 0.2 : 0.62)).addScaledVector(right, kr * 0.58), bent0 = by.length() * (1 - 0.55 * clamp(by.dot(V().addScaledVector(f, tilt.x).addScaledVector(right, tilt.z)) * 1.6, 0, 1)), keyQ = Q(); if (bent0 > 1e-3) keyQ.setFromAxisAngle(V().crossVectors(Y, by).normalize(), bent0);
    chestQ = this.chest.to(chestQ, dt).clone().premultiply(keyQ); seat.addScaledVector(bf, Math.max(0, -kf) * 0.05).addScaledVector(br, -kr * 0.025); const twist = pelvisQ.angleTo(chestQ); if (twist > 1.15) chestQ = Q().slerpQuaternions(pelvisQ, chestQ, 1.15 / twist);
    // head: chin tucked, eyes on the bull's head, always a beat behind the chest
    const look = V().copy(bull.head.p).sub(seat).normalize().lerp(f, 0.5).addScaledVector(Y, -0.1), headQ = this.head.to(frameQ(look, V().copy(Y).lerp(lean, 0.45).normalize()), dt).clone().premultiply(Q().slerp(keyQ, 0.5));
    const j = { pelvis: seat, pelvisQ, chestQ, headQ, firm: 'L' };

    if (s.grip === 'horns') { const w = step(0.55, 1.05, hold.distanceTo(this.shoulder('L', j)) - max); if (w) { T.at.lerp(V(0, 0.17, -0.02).applyQuaternion(bull.head.q).add(bull.head.p).lerp(bull.at(F, V(0, bull.seatTop, SEAT[0] + 0.6)), 0.5), w); T.y.lerp(br, w).normalize(); } } // head tucked out of reach: he has the crest of the neck instead
    const G = lay(T, 'L'); hold = G.at; this.hand = hold; j.handL = hold; j.palmL = G.n; j.handDirL = G.d;
    j.elbowL = V().copy(right).multiplyScalar(-0.8).addScaledVector(bf, -0.45).addScaledVector(up, -0.1);
    // out of reach: first the spine folds toward the hand, then the seat slides up the neck. Both grow smoothly with the gap, so nothing snaps.
    const far = () => { const e = V().copy(this.hand).sub(this.shoulder('L', j)), gap = Math.max(0, e.length() - max); return { e: e.normalize(), gap }; };
    let r = far(); if (r.gap > 0) { const spine = V().copy(Y).applyQuaternion(j.chestQ), ax = spine.cross(r.e), n = ax.length(); if (n > 0.05) j.chestQ = Q().setFromAxisAngle(ax.multiplyScalar(1 / n), Math.min(s.grip === 'rope' ? 1 : 0.8, r.gap * (s.grip === 'rope' ? 2.3 : 1.7)) * Math.min(1, n * 1.5)).multiply(j.chestQ); }
    r = far(); if (r.gap > 0) { const along = r.e.dot(bf); j.pelvis = V().copy(j.pelvis).addScaledVector(bf, clamp(r.gap / Math.max(0.45, along), 0, s.grip === 'rope' ? 0.1 : 0.3)); r = far(); j.pelvis.addScaledVector(r.e, Math.min(r.gap, 0.2)); }

    // free arm. Riding: upper arm out and a little down, elbow bent about 110 degrees, forearm up and out, wrist straight. It has weight: it trails every jerk.
    const sh = this.shoulder('R', j), P = h.points, arm = clamp(s.arm, -1, 1), throwL = Math.max(0, arm), throwR = Math.max(0, -arm), { ua, la, palm } = h.len, L = (ua + la) / 0.392, bent = !!h.cast, w = Math.sin(clamp(save, 0, 1) * Math.PI * 0.5), mix3 = (r, u, d) => V().addScaledVector(right, r).addScaledVector(Y, u).addScaledVector(f, d).normalize();
    this.go = s.t > 0 ? Math.min(1, this.go + dt / 0.35) : 0; const go = bent ? 1 : step(0, 1, this.go);
    const swing = clamp(-B * 0.35 - felt.z * 0.02, -0.45, 0.45), dip = clamp(-load * 0.4, -0.35, 0.25), hang = clamp(-felt.x * 0.02 + A * 0.15, -0.35, 0.35), flex = V().copy(sh).addScaledVector(mix3(0.92, -0.26 + dip * 0.6, 0.22 + hang * 0.5), ua).addScaledVector(mix3(0.42 + swing, 0.86 + dip, 0.2 + hang), la + palm);
    flex.addScaledVector(right, (throwR * 0.14 - throwL * 0.44) * L).addScaledVector(Y, (throwL * 0.06 - throwR * 0.2) * L).addScaledVector(f, (throwL * 0.14 - throwR * 0.06) * L); if (w > 0.01) flex.lerp(V().copy(sh).addScaledVector(right, 0.3 * L).addScaledVector(Y, 0.3 * L).addScaledVector(f, -0.24 * L), w); // hauling himself back: a long swing behind
    if (bent) flex.copy(sh).addScaledVector(right, -0.17).addScaledVector(lean, -0.24).addScaledVector(f, 0.23);
    const pole = V().copy(right).multiplyScalar(0.95).addScaledVector(Y, -0.55 + throwR * 0.2).addScaledVector(f, -0.12 + throwL * 0.3);
    // clamped down: the spare hand takes hold as well, once it has finished swinging
    const clamped = bent ? 0 : press * (1 - step(0.1, 0.45, Math.abs(arm))), two = this.two ||= beside(bull, s.grip), G2 = clamped > 0.02 && lay({ ...two, at: bull.at(F, two.at), y: V().copy(two.y).applyQuaternion(F.q), n: two.n && V().copy(two.n).applyQuaternion(F.q) }, 'R'); if (G2) flex.lerp(G2.at, clamped);
    // showing off: big loose circles over his head, soon with his hat in them. The hand fetches the hat and brings it back.
    this.wave += dt * lerp(5, 7.4, show); const lid = h.shape.hat && show > 0.35 && (s.cocky || 0) > 0.3; this.hatT = clamp(this.hatT + (lid ? dt : -dt) / 0.32, 0, 1.7); const off = this.hatT > 0.5;
    if (show > 0.02) { const a = this.wave, sd = (s.cockySide || 0) * 0.07; flex.lerp(V().copy(sh).addScaledVector(right, (0.2 + sd + Math.sin(a) * 0.2) * L).addScaledVector(Y, (0.47 + Math.sin(a * 2 + 1) * 0.025) * L).addScaledVector(f, (Math.cos(a) * 0.17 - 0.02) * L), show); }
    // waiting in the chute: hand at rest on his thigh, now and then a tug on the hat brim
    let lap = null; if (go < 1) { const near = P.kneeR && P.hipR.distanceTo(j.pelvis) < 0.5, hip = near ? P.hipR : V().copy(j.pelvis).addScaledVector(right, 0.09), td = near ? V().copy(P.kneeR).sub(hip) : V().copy(right).multiplyScalar(0.25).addScaledVector(f, 0.3).addScaledVector(Y, -0.1), n = V().copy(Y).addScaledVector(td, -td.y / td.lengthSq()).addScaledVector(right, 0.25).normalize();
      lap = { at: V().copy(hip).addScaledVector(td, 0.56).addScaledVector(n, 0.092 * h.sc), d: V().copy(td).normalize().addScaledVector(right, -0.3).normalize(), n: n.negate() }; this.idle += dt; flex.lerp(lap.at, 1 - go); }
    const tugT = this.idle % 7.5 - 5, tug = lap && h.shape.hat ? step(0, 0.5, tugT) * (1 - step(1.15, 1.7, tugT)) * (1 - go) : 0, fetch = Math.max(tug, this.hatT < 1 ? Math.sin(Math.PI * clamp(this.hatT, 0, 1)) ** 0.7 : 0); let brim = null;
    if (fetch > 0.01) { const g = GRIP.pinch, S = palm / 0.08, m = V(0.57, 0, -0.82).applyQuaternion(headQ), u = V(0, 1, 0).applyQuaternion(headQ), c = Math.cos(g.tip), q = Math.sin(g.tip), d = V().copy(u).multiplyScalar(c).addScaledVector(m, -q), n = V().copy(u).multiplyScalar(q).addScaledVector(m, c), t = V().crossVectors(d, n);
      brim = { at: V(-0.112, 1.745 + tug * 0.004, 0.2).multiplyScalar(h.sc).sub(h.m.rest.Head.p).applyQuaternion(headQ).add(P.head || sh).addScaledVector(n, -g.n * S).addScaledVector(d, -g.d * S).addScaledVector(t, -g.t * S), d, n }; flex.lerp(brim.at, fetch); }
    const rel = V().copy(flex).sub(j.pelvis), still = Math.max(1 - go, fetch), free = this.arm.to(rel, dt, 12.5 + 12 * Math.max(Math.abs(arm), w, show, press, 1 - go, fetch * 1.5)), far1 = lerp(0.26, 0.02, step(0.6, 1, fetch)) * (1 - step(0.6, 1, clamped)); if (free.distanceTo(rel) > far1) free.sub(rel).setLength(far1 || 1e-6).add(rel);
    j.handR = V().copy(free).add(j.pelvis); if (bent) { j.handDirR = V().copy(right).multiplyScalar(-0.75).addScaledVector(f, 0.6).addScaledVector(Y, 0.2).normalize(); j.elbowR = V().copy(right).multiplyScalar(0.6).addScaledVector(Y, -0.8).addScaledVector(f, -0.3); }
    else {
      if (show > 0.02) pole.lerp(V().copy(right).addScaledVector(f, -0.25).addScaledVector(Y, -0.25), show); if (G2) pole.lerp(V().copy(right).addScaledVector(Y, -0.2).addScaledVector(f, -0.4), clamped); if (lap) pole.lerp(V().copy(right).multiplyScalar(0.75).addScaledVector(f, -0.6).addScaledVector(Y, -0.35), 1 - go); if (fetch > 0.02) pole.lerp(V().copy(right).addScaledVector(Y, -0.6).addScaledVector(f, 0.15), fetch);
      // a straight wrist: the hand points where the forearm points, trailing it by a hair
      const el = V(), wr = V(); reach(sh, j.handR, ua, la + palm, pole, el, wr); const dir = wr.sub(el).normalize(), n = V().crossVectors(dir, V().copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()).normalize(), flop = this.wrist.to(this.arm.v, dt); dir.addScaledVector(flop, -0.07 * (1 - still)).normalize();
      if (G2) { dir.lerp(G2.d, clamped); n.lerp(G2.n, clamped); }
      if (show > 0.02) { dir.lerp(V().copy(Y).addScaledVector(right, 0.15 + Math.sin(this.wave) * 0.45).addScaledVector(f, Math.cos(this.wave) * 0.4), show); n.lerp(off ? V().copy(f).addScaledVector(right, 0.35) : V().copy(right).multiplyScalar(-0.8).addScaledVector(f, 0.55), show); }
      if (lap) { dir.lerp(lap.d, 1 - go); n.lerp(lap.n, 1 - go); } if (brim) { const k = step(0.35, 1, fetch); dir.lerp(brim.d, k); n.lerp(brim.n, k); }
      j.handDirR = dir.normalize(); j.palmR = n.normalize(); j.elbowR = pole;
    }
    this.shape(off || tug > 0.6 || fetch > 0.6 ? 'pinch' : clamped > 0.5 ? two.grip : lap && go < 0.5 ? 'lap' : 'loose');

    // legs: knees clamp the barrel, toes out, feet flop when daylight shows and swing when spurring
    for (const [n, k] of SIDES) {
      const spur = s.spur * Math.sin(s.t * 19 + (k > 0 ? 0 : 0.5)) * 0.15, loose = clamp(s.lift * 2.2, 0, 0.22) + s.spur * 0.045 + save * 0.09, foot = this.feet[n];
      foot.v.add(V(k * 0.5, 0, -0.3).multiplyScalar(Math.max(0, s.jolt) * dt * 14)); const at = foot.to(V(k * (0.36 + loose), -0.53 + loose * 0.5, 0.17 + spur + shift * 0.5 - load * 0.05 + save * 0.16), dt);
      j[`ankle${n}`] = V().copy(at).add(V(0, bull.seatTop, SEAT[0])).sub(bull.pivot).applyQuaternion(F.q).add(F.p); j[`knee${n}`] = V(k * (0.75 - press * 0.12), 0.35, 0.8).applyQuaternion(F.q);
      j[`foot${n}`] = Q().copy(F.q).multiply(Q().setFromAxisAngle(Y, k * 0.5)).multiply(Q().setFromAxisAngle(X, 0.1 - loose * 0.8 + spur));
    }
    h.pose(j); this.j = j; { const q = Q().copy(F.q).invert(); for (const [n] of SIDES) this.fore[n].copy(P[`wrist${n}`]).sub(P[`elbow${n}`]).normalize().applyQuaternion(q); }
    if (h.shape.hat) { const hat = h.hat(!off); if (off) { const g = h.holdOf('R', 'pinch'), z = V(0, 0, 1).applyQuaternion(g.q), e = V().copy(h.limb.R.pv); e.addScaledVector(z, -e.dot(z)).normalize(); hat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(e, z), z, V().copy(e).negate())); hat.position.copy(g.p).addScaledVector(e, 0.19 * h.sc).addScaledVector(V(0, 1, 0).applyQuaternion(g.q), -0.02); const k = 1 - step(0.5, 1.05, this.hatT); if (k) { hat.position.lerp(V(0, 1.752, 0.036).multiplyScalar(h.sc).sub(h.m.rest.Head.p).applyQuaternion(h.skull.q).add(h.skull.p), k); hat.quaternion.slerp(h.skull.q, k); } h.root.parent?.add(hat); } } // held by the front of the brim, thumb on top
    h.mood(save > 0.35 ? 'shock' : show > 0.4 && s.balance > 0.4 ? 'happy' : press > 0.5 && s.balance > 0.35 ? 'grit' : s.balance < 0.42 || s.hold < 0.2 ? 'scream' : s.balance < 0.68 ? 'worry' : s.qualified ? 'happy' : 'grit'); h.face?.gaze(bull.head.p); h.after(dt);
  }
}

// ---------- the fall ----------
// Fifteen weighted points that fly, land and slide. Muscles pull them toward a shape he would really make (reach, round, tuck, lie),
// always about his own middle, so where he goes and how he lands stays physics. pose() has the last word on every joint.
const PTS = ['pelvis', 'neck', 'head', 'shoulderL', 'shoulderR', 'hipL', 'hipR', 'elbowL', 'elbowR', 'handL', 'handR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'];
const LINKS = [['pelvis', 'neck'], ['pelvis', 'hipL'], ['pelvis', 'hipR'], ['hipL', 'hipR'], ['neck', 'shoulderL'], ['neck', 'shoulderR'], ['shoulderL', 'shoulderR'], ['pelvis', 'shoulderL', 0.6], ['pelvis', 'shoulderR', 0.6], ['neck', 'hipL', 0.6], ['neck', 'hipR', 0.6], ['neck', 'head'], ['shoulderL', 'elbowL'], ['shoulderR', 'elbowR'], ['elbowL', 'handL'], ['elbowR', 'handR'], ['hipL', 'kneeL'], ['hipR', 'kneeR'], ['kneeL', 'ankleL'], ['kneeR', 'ankleR']];
const R = { pelvis: 0.115, neck: 0.1, head: 0.13, shoulderL: 0.07, shoulderR: 0.07, hipL: 0.1, hipR: 0.1, elbowL: 0.045, elbowR: 0.045, handL: 0.028, handR: 0.028, kneeL: 0.062, kneeR: 0.062, ankleL: 0.06, ankleR: 0.06 };
const LIGHT = { pelvis: 0.3, neck: 0.45, head: 0.8, shoulderL: 0.5, shoulderR: 0.5, hipL: 0.4, hipR: 0.4, elbowL: 1.2, elbowR: 1.2, handL: 1.7, handR: 1.7, kneeL: 0.8, kneeR: 0.8, ankleL: 1.3, ankleR: 1.3 }; // one over the mass
const MASS = PTS.reduce((m, n) => m + 1 / LIGHT[n], 0);
const HURT = { head: 1.15, neck: 1.15, handL: 0.5, handR: 0.5, elbowL: 0.5, elbowR: 0.5, kneeL: 0.75, kneeR: 0.75, ankleL: 0.8, ankleR: 0.8 };
// shapes, in his own upright frame: x his left, y up, z forward, hips at the origin. k = the side he falls to (1 left)
const AIR = {
  reach: () => ({ hips: [0.1], chest: [0.3], head: [-0.15], ankleL: [0.13, -0.66, -0.3], ankleR: [-0.15, -0.72, -0.14], kneeL: [0.15, 0, 1], kneeR: [-0.15, 0, 1], handL: [0.25, 0.72, 0.42], handR: [-0.25, 0.68, 0.44], elbowL: [1, -0.5, -0.1], elbowR: [-1, -0.5, -0.1], handDirL: [-0.1, 0.8, 0.45], handDirR: [0.1, 0.8, 0.45], palmL: [0, -0.45, 0.8], palmR: [0, -0.45, 0.8] }),
  skid: () => ({ hips: [-0.02], chest: [-0.12], head: [-0.42], ankleL: [0.17, -0.8, -0.1], ankleR: [-0.13, -0.74, -0.2], kneeL: [0.3, 0, 1], kneeR: [-0.3, 0, 1], handL: [0.3, 0.72, 0.17], handR: [-0.33, 0.6, 0.17], elbowL: [1, -0.4, 0.1], elbowR: [-1, -0.4, 0.1], handDirL: [-0.15, 1, 0.1], handDirR: [0.2, 1, 0.1], palmL: [0, 0, 1], palmR: [0, 0, 1] }),
  ball: () => ({ hips: [-0.35], chest: [0.62], head: [1.0], ankleL: [0.13, -0.36, 0.3], ankleR: [-0.13, -0.42, 0.24], kneeL: [0.25, 0.5, 1], kneeR: [-0.25, 0.5, 1], handL: [0.24, 0.2, 0.52], handR: [-0.24, 0.24, 0.52], elbowL: [1, -0.3, -0.1], elbowR: [-1, -0.3, -0.1], handDirL: [-0.3, 0.5, 0.7], handDirR: [0.3, 0.5, 0.7], palmL: [-0.8, 0, 0], palmR: [0.8, 0, 0] }),
  round: () => ({ hips: [-0.2], chest: [0.3], head: [0.72], ankleL: [0.18, -0.55, 0.36], ankleR: [-0.17, -0.44, 0.44], kneeL: [0.3, 0.4, 1], kneeR: [-0.3, 0.4, 1], handL: [0.46, 0.2, 0.2], handR: [-0.46, 0.24, 0.22], elbowL: [0.6, -0.4, -0.8], elbowR: [-0.6, -0.4, -0.8], handDirL: [0.45, -0.5, 0.55], handDirR: [-0.45, -0.5, 0.55], palmL: [0.4, -0.4, -0.8], palmR: [-0.4, -0.4, -0.8] }),
  lean: (k) => { const [a, b] = k > 0 ? ['L', 'R'] : ['R', 'L']; return { hips: [0, 0, -k * 0.05], chest: [0.3, k * 0.25, -k * 0.2], head: [0.4, k * 0.2, k * 0.25], [`hand${a}`]: [k * 0.4, 0.6, 0.36], [`elbow${a}`]: [k, -0.8, -0.2], [`handDir${a}`]: [k * 0.45, 0.6, 0.5], [`palm${a}`]: [k * 0.7, 0.2, 0.3], [`hand${b}`]: [-k * 0.1, 0.5, 0.44], [`elbow${b}`]: [-k, -0.6, 0], [`handDir${b}`]: [k * 0.4, 0.7, 0.2], [`palm${b}`]: [k * 0.3, -0.2, 0.7], [`ankle${a}`]: [k * 0.12, -0.6, 0.18], [`ankle${b}`]: [-k * 0.12, -0.72, -0.08], kneeL: [0.25, 0.2, 1], kneeR: [-0.25, 0.2, 1] }; },
};
const HOP = { // jumping off: in the air, then on his feet. Heights from the hips in the air, from the ground after that
  air: { hips: [0.04], chest: [0.14], head: [0.22], ankleL: [0.15, -0.62, 0.1], ankleR: [-0.15, -0.68, -0.06], kneeL: [0.15, 0, 1], kneeR: [-0.15, 0, 1], handL: [0.52, 0.42, 0.16], handR: [-0.5, 0.5, 0.12], elbowL: [0.5, -0.8, -0.5], elbowR: [-0.5, -0.8, -0.5], handDirL: [0.7, 0.35, 0.4], handDirR: [-0.7, 0.45, 0.4], palmL: [0, -1, 0.3], palmR: [0, -1, 0.3] },
  fours: (h, t) => ({ pelvis: [0, 0.42, 0], hips: [1.0], chest: [1.36 + breath(t) * 2], head: [1.05], ankleL: [0.12, 0.085, -0.4], ankleR: [-0.12, 0.085, -0.36], kneeL: [0.15, -0.6, 1], kneeR: [-0.15, -0.6, 1], footL: [1.35], footR: [1.35], handL: [0.2, 0.05, 0.56], handR: [-0.21, 0.05, 0.48], elbowL: [0.8, 0, -0.6], elbowR: [-0.8, 0, -0.6], handDirL: [0.12, -0.05, 1], handDirR: [-0.12, -0.05, 1], palmL: [0, -1, 0], palmR: [0, -1, 0] }),
  sit: () => ({ pelvis: [0, 0.1, 0], hips: [-0.2], chest: [0.35], head: [0.25], ankleL: [0.16, 0.075, 0.52], ankleR: [-0.14, 0.075, 0.68], kneeL: [0.2, 1, 0.2], kneeR: [-0.2, 1, 0.2], handL: [0.3, 0.05, -0.2], handR: [-0.2, 0.36, 0.42], elbowL: [0.5, 0, -1], elbowR: [-1, -0.2, 0], handDirL: [0.5, -0.1, -0.8], handDirR: [0.3, -0.3, 0.9], palmL: [0, -1, 0], palmR: [0, -1, 0] }),
  squat: () => ({ pelvis: [0, 0.42, 0.16], hips: [0.45], chest: [0.85], head: [0.3], ankleL: [0.15, 0.075, 0.3], ankleR: [-0.15, 0.09, 0.08], kneeL: [0.2, 0.2, 1], kneeR: [-0.2, 0.2, 1], handL: [0.2, 0.55, 0.5], handR: [-0.22, 0.42, 0.42], elbowL: [1, 0, -0.3], elbowR: [-1, 0, -0.3], handDirL: [-0.35, -0.4, 0.8], handDirR: [0.3, -0.5, 0.8], palmL: [0, -1, 0], palmR: [0, -1, 0] }),
  up: (h) => ({ pelvis: [0, h.crotch.y - 0.015, 0.2], hips: [0.03], chest: [0.08], head: [0.05], ankleL: [0.11, 0.075, 0.28], ankleR: [-0.11, 0.075, 0.14], handL: [0.27, h.crotch.y - 0.03, 0.3], handR: [-0.27, h.crotch.y - 0.03, 0.28] }),
};
const breath = (t) => Math.sin(t * 2.6) * 0.014;
const flip = (s) => { const o = {}; for (const n in s) { const m = n.endsWith('L') ? n.slice(0, -1) + 'R' : n.endsWith('R') ? n.slice(0, -1) + 'L' : n, v = s[n]; o[m] = /^(hips|chest|head|foot)/.test(n) ? [v[0] || 0, -(v[1] || 0), -(v[2] || 0)] : [-v[0], v[1], v[2]]; } return o; };
export const REST = { // how a man lies when he has stopped, all measured with the ground at 0
  back: LIE.back, side: LIE.side, front: LIE.front,
  knee: (h, t) => ({ ...LIE.back(h, t), ankleL: [0.16, 0.075, 0.5], kneeL: [0.25, 1, 0.2], handL: [0.1, 0.27, -0.24], elbowL: [1, -0.2, 0.3], handDirL: [-0.9, 0.1, 0.35], palmL: [0, -1, 0], head: [-1.36, -0.4, -0.05] }),
  prone: (h, t) => ({ ...LIE.front(h, t), handL: [0.46, 0.062, 0.78], elbowL: [1, 0.1, -0.3], handDirL: [-0.25, 0.06, 1], palmL: [0, -1, 0], handR: [-0.45, 0.062, 0.66], elbowR: [-1, 0.1, -0.3], handDirR: [0.1, 0.06, 1], palmR: [0, -1, 0], ankleR: [-0.25, 0.075, -0.6], kneeR: [-1, -0.5, 0] }),
};
for (const n of ['back', 'side', 'front', 'knee', 'prone']) REST[n + '2'] = (h, t) => flip(REST[n](h, t));
const DEAD = ['back', 'back2', 'front', 'front2'];
// a sheet turned by q and set down at a place
const place = (s, q, at) => {
  const j = {}, e = ([p = 0, y = 0, r = 0] = []) => Q().copy(q).multiply(Q().setFromEuler(new THREE.Euler(p, y, r, 'YXZ'))); j.pelvis = V(...(s.pelvis || [0, 0, 0])).applyQuaternion(q).add(at); j.pelvisQ = e(s.hips); j.chestQ = e(s.chest); j.headQ = e(s.head);
  for (const n in s) if (/^(hand[LR]|ankle)/.test(n)) j[n] = V(...s[n]).applyQuaternion(q).add(at); else if (/^(elbow|knee|handDir|palm)/.test(n)) j[n] = V(...s[n]).normalize().applyQuaternion(q); else if (/^foot/.test(n)) j[n] = e(s[n]); return j;
};
const blendJ = (a, b, w) => { const o = { ...a }; for (const n in b) if (b[n]?.isQuaternion) o[n] = a[n] ? a[n].clone().slerp(b[n], w) : b[n]; else if (b[n]?.isVector3) o[n] = a[n] ? a[n].clone().lerp(b[n], w) : b[n]; return o; };
const ZERO = V(), ONE = Q();
const hash = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };

export class Ragdoll {
  // cause: front, back, well, outside, side, hand, dismount, bailed. Set .dead = true at any time and he goes limp and stays down.
  constructor(human, vel, spin, j0, { cause } = {}) {
    this.h = human; this.p = {}; this.o = {}; this.impact = 0; this.t = 0; this.still = 0; this.hits = []; this.acc = 0; this.dead = false; this.hit = 0; this.rest = null; this.restT = 0; this.rolled = this.turned = this.fly = 0; this.j = j0;
    const P = human.points, f = V().crossVectors(V().copy(P.hipL).sub(P.hipR), V().copy(P.neck).sub(P.pelvis)).normalize(), go = V(vel.x, 0, vel.z), along = go.dot(f), left = V(f.z, 0, -f.x).normalize(), sd = Math.sign(go.dot(left)) || 1, dice = hash(vel.x + vel.z * 3.7);
    this.sd = sd; this.f = f; human.hat(true); for (const n of PTS) this.p[n] = P[n].clone(); this.cause = cause ||= Math.abs(go.dot(left)) > Math.abs(along) ? 'side' : along > 0 ? 'front' : 'back'; f.setY(0).normalize(); if (go.length() < 0.5) go.copy(f); go.normalize(); human.fist('L', 0.35); human.fist('R', 0.35);
    if (/dismount|bailed/.test(cause)) { this.hop = { at: j0.pelvis.clone(), v: vel.clone(), yaw: Math.atan2(go.x * 0.9 + f.x * 0.6, go.z * 0.9 + f.z * 0.6), t1: 0, H: human.crotch.y - 0.02, foot: {} }; return; }
    const floor = human.floor; human.floor = -9; const T = (s) => { human.pose(place(s, ONE, ZERO)); const c = this.middle(human.points), q = {}; for (const n of PTS) q[n] = human.points[n].clone().sub(c); return { s, q, c }; };
    // what he does in the air, how he meets the ground, and which way up: far enough round to land on something softer than his head
    const over = (this.over = cause === 'front' && dice > 0.62), kind = cause === 'front' ? (over ? ['ball', 'round'] : ['reach', 'skid']) : cause === 'back' ? ['round', 'ball'] : ['lean', 'ball']; const a0 = AIR[kind[0]](sd); this.air = T(a0); this.kick = kind[0] === 'lean' ? this.air : T(flip(a0)); this.land = T(AIR[kind[1]](sd)); if (kind[1] === 'ball') this.land = this.mixed(this.land, T(AIR.round()), 0.45);
    human.floor = floor; const pitch = (ax, a) => Q().setFromAxisAngle((this.way = ax), a);
    if (/front|back/.test(cause)) { const face = f.clone().addScaledVector(go, cause === 'front' ? 0.4 : -0.15).addScaledVector(left, (dice - 0.5) * 0.7).normalize(); this.aim = pitch(V().crossVectors(Y, face).multiplyScalar(cause === 'front' ? 1 : -1), cause === 'back' ? 1.45 + dice * 0.35 : over ? 3.6 : 1.6 + dice * 0.3).multiply(frameQ(face, Y)); }
    else { const up = go.clone().addScaledVector(f, 0.55).addScaledVector(Y, 0.02).normalize(); this.aim = frameQ(V().crossVectors(up, Y).multiplyScalar(sd).normalize().addScaledVector(Y, dice * 0.9 - 0.5).normalize(), up); }
    this.q = frameQ(V().crossVectors(V().copy(P.hipL).sub(P.hipR), V().copy(this.p.neck).sub(this.p.pelvis)).normalize(), V().copy(this.p.neck).sub(this.p.pelvis).normalize()); this.tgt = {}; for (const n of PTS) this.tgt[n] = this.air.q[n].clone(); const c = this.middle(this.p); for (let i = 0; i < 30; i++) this.fit(c);
    const qi = this.q.clone().invert(); for (const n of PTS) this.tgt[n] = V().copy(this.p[n]).sub(c).applyQuaternion(qi);
    this.links = LINKS.map(([a, b, k = 1]) => [a, b, this.p[a].distanceTo(this.p[b]), k]); const w = this.steer(c, vel) || spin, H = 1 / 120;
    for (const n of PTS) this.o[n] = V().copy(this.p[n]).addScaledVector(V().crossVectors(w, V().copy(this.p[n]).sub(c)).add(vel), -H);
    if (j0) human.pose(j0);
  }
  mixed(a, b, k) { const q = {}; for (const n of PTS) q[n] = a.q[n].clone().lerp(b.q[n], k); return { s: a.s, q, c: a.c }; }
  middle(p) { const c = V(); for (const n of PTS) c.addScaledVector(p[n], 1 / LIGHT[n]); return c.multiplyScalar(1 / MASS); }
  // turn this.q so the target shape lies best over the points (Mueller 2016)
  fit(c) {
    const A = [V(), V(), V()], d = V(), B = [V(), V(), V()]; for (const n of PTS) { d.copy(this.p[n]).sub(c).multiplyScalar(1 / LIGHT[n]); const t = this.tgt[n]; A[0].addScaledVector(d, t.x); A[1].addScaledVector(d, t.y); A[2].addScaledVector(d, t.z); }
    for (let i = 0; i < 3; i++) { new THREE.Matrix4().makeRotationFromQuaternion(this.q).extractBasis(...B); const w = V(), t = V(); let s = 1e-6; for (let k = 0; k < 3; k++) { w.add(t.crossVectors(B[k], A[k])); s += B[k].dot(A[k]); } w.multiplyScalar(1 / Math.abs(s)); const a = w.length(); if (a < 1e-6) break; this.q.premultiply(Q().setFromAxisAngle(w.multiplyScalar(1 / a), Math.min(a, 0.5))).normalize(); }
  }
  // the turn that brings him round to his landing by the time he gets there
  steer(c, v) { const y = Math.max(0.05, c.y - 0.3), t = (v.y + Math.sqrt(Math.max(0.01, v.y * v.y + 19.62 * y))) / 9.81, d = this.aim.clone().multiply(this.q.clone().invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const s = Math.hypot(d.x, d.y, d.z), w = V(d.x, d.y, d.z); if (s < 1e-4) return w; let a = 2 * Math.atan2(s, d.w); if (this.way && a > 1.7 && w.dot(this.way) < 0) a -= 2 * Math.PI; return w.multiplyScalar(a / s / Math.max(t, 0.12)).clampLength(0, 5.6); } // over the top means over the top, never back the way he came
  step(dt, solids) {
    const { p, o } = this, c = this.middle(p), vel = V(), L = V(), v = {}, r = {}, air = !this.hit, I = [0, 0, 0, 0, 0, 0]; if (this.hit) this.hit += dt;
    for (const n of PTS) { v[n] = V().copy(p[n]).sub(o[n]).multiplyScalar(1 / dt); vel.addScaledVector(v[n], 1 / LIGHT[n] / MASS); r[n] = V().copy(p[n]).sub(c); }
    for (const n of PTS) { const m = 1 / LIGHT[n], a = r[n]; L.addScaledVector(V().crossVectors(a, v[n]), m); I[0] += m * (a.y * a.y + a.z * a.z); I[1] += m * (a.x * a.x + a.z * a.z); I[2] += m * (a.x * a.x + a.y * a.y); I[3] -= m * a.x * a.y; I[4] -= m * a.x * a.z; I[5] -= m * a.y * a.z; }
    const w0 = L.applyMatrix3(new THREE.Matrix3().set(I[0], I[3], I[4], I[3], I[1], I[5], I[4], I[5], I[2]).invert()), w = w0.clone(), up = V().copy(p.neck).sub(p.pelvis).normalize();
    if (air) w.add(this.steer(c, vel).sub(w).clampLength(0, 14 * dt));
    // nobody spins like a drill: the turn about his own length is capped and used up, and so is the tumble
    const roll = w.dot(up), cap = air ? 3.5 : 4.2 * clamp(1.25 - this.rolled / 2.6, 0, 1); w.addScaledVector(up, clamp(roll, -cap, cap) - roll); w.clampLength(0, air ? 6.2 : 6.5 * clamp(1.3 - this.turned / 4.2, 0.05, 1)); if (!air) { this.rolled += Math.min(Math.abs(roll), cap) * dt; this.turned += w.length() * dt; }
    if (!air) vel.y = Math.min(vel.y, 0.35); // dirt does not bounce
    if (!air && !this.over && up.y < 0.12) { const ax = V().crossVectors(up, Y), n = ax.length(), k = n > 0.05 ? w.dot(ax.multiplyScalar(1 / n)) : 0; if (k < 0) w.addScaledVector(ax, -k * clamp((0.12 - up.y) / 0.2, 0, 1)); } // he skids on a shoulder, his legs do not go up over his head
    if (this.rest) { const e = Math.exp(-dt * 6); vel.x *= e; vel.z *= e; }
    const keep = this.dead ? 0.94 : 0.86; for (const n of PTS) { v[n].sub(vel).sub(V().crossVectors(w0, r[n])).multiplyScalar(keep).clampLength(0, 5).add(vel).add(V().crossVectors(w, r[n])); o[n].copy(p[n]); p[n].addScaledVector(v[n], dt); p[n].y -= 9.81 * dt * dt; }
    // muscle: in the air arms and legs paddle a little
    const want = air ? this.air : this.rest || this.land, k = 1 - Math.exp(-dt * (air ? 9 : 11)), sw = air ? 0.5 - 0.5 * Math.cos(this.fly += dt * 8) : 0; for (const n of PTS) this.tgt[n].lerp(sw ? V().copy(want.q[n]).lerp(this.kick.q[n], sw) : want.q[n], k); const m = this.middle(p); let tone = this.dead ? 0.05 : air ? 0.2 : lerp(0.07, 0.16, step(0.05, 0.3, this.hit));
    if (this.rest) { this.restT += dt; this.settle(m); tone = 0.16 * step(0, 0.5, this.restT); } else this.fit(m);
    for (const n of PTS) p[n].lerp(V().copy(this.tgt[n]).applyQuaternion(this.q).add(m), tone);
    for (let i = 0; i < 6; i++) {
      for (const [a, b, l, k] of this.links) { const d = V().copy(p[b]).sub(p[a]), n = d.length() || 1e-6; d.multiplyScalar(((n - l) / n / (LIGHT[a] + LIGHT[b])) * k); p[a].addScaledVector(d, LIGHT[a]); p[b].addScaledVector(d, -LIGHT[b]); }
      for (const n of PTS) solids?.(p[n], R[n]);
      for (const n of PTS) if (p[n].y < R[n]) {
        const vy = (o[n].y - p[n].y) / dt, dig = R[n] - p[n].y; if (i === 0 && vy > 1.2) { this.impact = Math.max(this.impact, vy * (HURT[n] || 1)); this.hits.push([n, p[n].clone(), vy]); if (!this.hit) this.hit = dt; }
        p[n].y = R[n]; o[n].y = p[n].y + Math.max(0, vy) * dt * -0.1; const sx = p[n].x - o[n].x, sz = p[n].z - o[n].z, s = Math.hypot(sx, sz), g = Math.min(1, (0.55 * dig) / (s || 1)); o[n].x += sx * g; o[n].z += sz * g; // dirt drags
      }
    }
    if (this.hit && !this.rest) { const s = Math.hypot(vel.x, vel.z) + Math.abs(vel.y); if ((this.hit > 0.4 && s < 1.5 && c.y < 0.5) || this.hit > 1.1) this.lie(m); }
  }
  // pick the way of lying that is closest to how he already is, so nothing has to flip over
  lie(c) {
    const h = this.h, floor = h.floor, save = {}; for (const n in h.points) save[n] = h.points[n]; let best = null; h.floor = 0;
    for (const n in REST) { if (this.dead && !DEAD.includes(n)) continue; const f = REST[n], T = (h.pose(place(f(h, 0), ONE, ZERO)), { f, n, c: this.middle(h.points), q: {} }); for (const k of PTS) T.q[k] = h.points[k].clone().sub(T.c); T.yaw = this.yaw(T.q, c); const y = Q().setFromAxisAngle(Y, T.yaw); T.e = PTS.reduce((e, k) => e + V().copy(T.q[k]).applyQuaternion(y).add(c).distanceToSquared(this.p[k]) / LIGHT[k], 0) * (0.75 + 0.5 * hash(this.t * 31 + n.length + f(h, 0).handL[0])); if (!best || T.e < best.e) best = T; }
    h.floor = floor; Object.assign(h.points, save); this.rest = best; this.restT = 0; h.fist('L', 0.16); h.fist('R', 0.16);
  }
  yaw(q, c) { let s = 0, k = 0; for (const n of PTS) { const m = 1 / LIGHT[n], a = q[n], x = this.p[n].x - c.x, z = this.p[n].z - c.z; k += m * (a.x * x + a.z * z); s += m * (a.z * x - a.x * z); } return Math.atan2(s, k); }
  settle(m) { const e = this.rest, y = Q().setFromAxisAngle(Y, (e.yaw = this.yaw(e.q, m))); this.q.slerp(y, 0.05 + 0.2 * step(0, 0.6, this.restT)); m.y += (e.c.y - m.y) * 0.08; }
  // he jumped: a real landing on two feet, knees soft, a step or two to lose the speed. Bailing out early ends on hands and knees.
  jump(dt, solids) {
    const h = this.h, b = this.hop, { at, v, H, foot } = b, q = Q().setFromAxisAngle(Y, b.yaw), W = (x, z) => V(x, 0, z).applyQuaternion(q).add(at), push = () => { const c = at.clone().addScaledVector(Y, 0.2), o = c.clone(); solids?.(c, 0.22); at.x += c.x - o.x; at.z += c.z - o.z; }; let j;
    if (!this.hit) {
      v.y -= 9.81 * dt; at.addScaledVector(v, dt); push(); const w = step(0, 0.34, this.t), left = clamp((at.y - H * 0.94) / Math.max(1, -v.y * 4), 0, 1), s = { ...HOP.air }; for (const n of ['L', 'R']) { const a = s[`ankle${n}`]; s[`ankle${n}`] = [a[0], lerp(-(H * 0.94 - 0.075), a[1], left), a[2] + (1 - left) * 0.08]; }
      const from = { ...this.j }; for (const n in from) if (/^(hand[LR]|ankle|pelvis)/.test(n) && n !== 'pelvisQ') from[n] = from[n].clone().sub(this.j.pelvis).add(at); j = blendJ(from, place(s, q, at), w); const over = this.sd > 0 ? 'ankleR' : 'ankleL'; j[over].addScaledVector(Y, Math.sin(Math.PI * w) * 0.34).addScaledVector(this.f, -Math.sin(Math.PI * w) * 0.22); // the far leg swings over the bull's back
      if (at.y <= H * 0.94 && v.y < 0) { this.hit = dt; this.impact = -v.y * 0.8; for (const n of ['L', 'R']) { const k = n === 'L' ? 1 : -1; foot[n] = { p: W(k * 0.14, 0.06 + k * this.sd * -0.09).setY(0.075), s: -1 }; this.hits.push([`ankle${n}`, foot[n].p.clone(), -v.y]); } }
    } else {
      const t = (this.hit += dt), w0 = 8.5; v.y += (-w0 * w0 * (at.y - H) - 1.9 * w0 * v.y) * dt; at.y = Math.max(H * 0.52, at.y + v.y * dt); const slow = Math.exp(-dt * (this.cause === 'bailed' ? 1.6 : 3.4)); v.x *= slow; v.z *= slow; at.x += v.x * dt; at.z += v.z * dt; push();
      const sp = Math.hypot(v.x, v.z), sq = (b.sq = lerp(b.sq || 0, clamp((H - at.y) / 0.3, 0, 1.3), 1 - Math.exp(-dt * 11))), calm = step(0.45, 1.3, t);
      for (const [n, k] of SIDES) { const f = foot[n], o = foot[n === 'L' ? 'R' : 'L'], home = W(k * 0.115, 0.03).add(V(v.x, 0, v.z).multiplyScalar(0.24)).setY(0.075); if (f.s < 0 && o.s < 0 && f.p.distanceTo(home) > (sp > 0.3 ? 0.24 : 0.1) && f.p.distanceTo(home) >= o.p.distanceTo(W(-k * 0.115, 0.03)) - 0.12) { f.s = 0; f.a = f.p.clone(); } if (f.s >= 0) { f.s = Math.min(1, f.s + dt / 0.24); f.p.lerpVectors(f.a, home, step(0, 1, f.s)); f.p.y = 0.075 + Math.sin(f.s * Math.PI) * 0.1; if (f.s >= 1) f.s = -1; } }
      const arms = (n, k) => [k * lerp(0.5, 0.27, calm), lerp(0.36 - sq * 0.22, -0.03, calm) + at.y, lerp(0.2 + sq * 0.12, 0.09, calm)];
      j = place({ hips: [0.05 + sq * 0.42], chest: [0.1 + sq * 0.72 + breath(this.t) * calm], head: [0.05 + sq * 0.3], kneeL: [0.2, 0, 1], kneeR: [-0.2, 0, 1], handL: arms('L', 1), handR: arms('R', -1), elbowL: [0.6, -0.4, -0.7], elbowR: [-0.6, -0.4, -0.7], ankleL: [0, 0, 0], ankleR: [0, 0, 0], handDirL: [lerp(0.7, 0.05, calm), lerp(0.1, -1, calm), 0.35], handDirR: [lerp(-0.7, -0.05, calm), lerp(0.1, -1, calm), 0.35], palmL: [lerp(0, -1, calm), lerp(-1, 0, calm), 0], palmR: [lerp(0, 1, calm), lerp(-1, 0, calm), 0] }, q, V(at.x, 0, at.z)); j.pelvis.y = at.y; j.ankleL = foot.L.p.clone(); j.ankleR = foot.R.p.clone();
      if (this.cause === 'bailed') { const w = step(0.16, 0.72, t); if (w > 0) { b.down ||= foot.L.p.clone().lerp(foot.R.p, 0.5).add(V(v.x, 0, v.z).multiplyScalar(0.2)).add(V(0, 0, 0.36).applyQuaternion(q)).setY(0); j = blendJ(j, place(HOP.fours(h, this.t), q, b.down), w); if (w > 0.7 && this.hits.length < 3) for (const n of ['handL', 'handR', 'kneeL', 'kneeR']) this.hits.push([n, h.points[n].clone().setY(0.05), 2.6]); if (w >= 1) { at.x = b.down.x; at.z = b.down.z; v.set(0, 0, 0); } } }
      this.still = t > 1.05 ? this.still + dt : 0;
    }
    h.mood(this.dead ? 'out' : this.cause === 'bailed' ? (this.hit > 0.8 ? 'worry' : 'shock') : this.hit > 0.7 ? 'happy' : 'grit'); h.face?.gaze(null); this.now = j; h.pose(j); h.after(dt); for (const n of PTS) this.p[n].copy(h.points[n]);
  }
  // Getting up from however he lies, no flipping over: call it every frame until it says true. .stood = { x, z, yaw } is where he then stands.
  rise(dt) {
    const h = this.h; if (this.dead) return false; if (!this.get) {
      const n = this.rest?.n.replace('2', ''), y = this.rest ? this.rest.yaw : this.hop.yaw, c = this.rest ? V().copy(this.rest.c).applyAxisAngle(Y, y).negate().add(this.middle(this.p)).setY(0) : (this.hop.down || this.hop.at).clone().setY(0), yaw = n === 'side' ? y + Math.PI : y, q = Q().setFromAxisAngle(Y, yaw), P = (f) => place(f(h, 0), q, c);
      const keys = this.cause === 'dismount' ? [] : /back|knee/.test(n || '') ? [[P(HOP.sit), 0.55], [P(HOP.squat), 0.5], [P(HOP.up), 0.5]] : n ? [[P(HOP.fours), 0.6], [P(HOP.squat), 0.5], [P(HOP.up), 0.5]] : [[P(HOP.squat), 0.45], [P(HOP.up), 0.5]]; this.get = { keys, i: 0, t: 0, from: this.now }; const e = keys.length ? V(0, 0, 0.2).applyQuaternion(q).add(c) : this.hop.at; this.stood = { x: e.x, z: e.z, yaw };
    }
    const g = this.get, k = g.keys[g.i]; if (!k) return true; g.t += dt; const j = blendJ(g.from, k[0], step(0, 1, g.t / k[1])); if (g.t >= k[1]) { g.from = k[0]; g.i++; g.t = 0; } h.mood('flat'); h.pose(j); h.after(dt); return g.i >= g.keys.length;
  }
  update(dt, solids) {
    if (this.hop) { this.t += dt; return this.jump(dt, solids); }
    const H = 1 / 120, h = this.h, p = {}; this.t += dt; this.acc = Math.min(this.acc + dt, 0.05); const done = this.restT > 1.1;
    while (this.acc >= H) { if (!done) this.step(H, solids); this.acc -= H; }
    const t = done ? 1 : this.acc / H; for (const n of PTS) p[n] = V().copy(this.o[n]).lerp(this.p[n], t); // between two physics steps, so slow motion is smooth
    const up = V().copy(p.neck).sub(p.pelvis).normalize(), f1 = V().crossVectors(V().copy(p.hipL).sub(p.hipR), up).normalize(), f2 = V().crossVectors(V().copy(p.shoulderL).sub(p.shoulderR), up).normalize(), soft = (k, q) => { const a = this[k]; if (!a) return (this[k] = q.clone()); const d = a.angleTo(q); return a.slerp(q, d > 8 * dt ? (8 * dt) / d : 1); }, pq = soft('pq', frameQ(f1, up)), cq = soft('cq', frameQ(f2, up)), c = this.middle(p);
    // the points say where he is, the shape he is making says how hands, feet and head are held
    const src = this.rest ? this.rest.f(h, 0) : (this.hit ? this.land : this.air).s, a = place(src, this.q, c); let j = { ...a, pelvis: V().copy(h.crotch).sub(h.m.rest.Hips.p).applyQuaternion(pq).add(p.pelvis), pelvisQ: pq, chestQ: cq, limp: 0.45 }; delete j.footL; delete j.footR;
    if (this.last) for (const n of ['headQ', 'handDirL', 'handDirR', 'palmL', 'palmR']) { const l = this.last[n], b = j[n]; if (!l || !b) continue; const e = 1 - Math.exp(-dt * 10); j[n] = b.isQuaternion ? l.clone().slerp(b, e) : l.clone().lerp(b, e).normalize(); } this.last = j;
    for (const s of ['L', 'R']) { const S = p[`shoulder${s}`], E = p[`elbow${s}`], W = p[`hand${s}`]; j[`hand${s}`] = W.clone(); j[`elbow${s}`] = V().copy(E).multiplyScalar(2).sub(S).sub(W); j[`knee${s}`] = V().copy(p[`knee${s}`]).multiplyScalar(2).sub(p[`hip${s}`]).sub(p[`ankle${s}`]); j[`ankle${s}`] = p[`ankle${s}`].clone(); const fd = V().copy(W).sub(E).normalize(); j[`handDir${s}`] = V().copy(j[`handDir${s}`] || fd).lerp(fd, 0.5).normalize(); if (h.cast && s === 'R') j[`hand${s}`].y = Math.max(j[`hand${s}`].y, 0.065); }
    if (this.rest) { const e = this.rest, w = step(0.15, 1.05, this.restT), y = Q().setFromAxisAngle(Y, e.yaw), at = V().copy(e.c).applyQuaternion(y).negate().add(c).setY(0); j = blendJ(j, place(e.f(h, this.dead ? 0 : this.t), y, at), w); if (w >= 1) delete j.limp; }
    this.still = this.restT > 0.75 ? this.still + dt : 0;
    h.mood(this.dead ? 'out' : this.rest ? 'worry' : this.hit ? 'grit' : 'scream'); h.face?.gaze(null); this.now = j; h.pose(j); h.after(dt);
  }
}
