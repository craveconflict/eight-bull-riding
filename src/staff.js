// The three people with a job at the arena: the man on the gate, the clown who saves your life, and June on the rail.
// Each is a full rig. Hands and feet are planted on real things: feet only move by taking a step, hands hold the rope, the knee or the rail.
import * as THREE from 'three';
import { Human, SIDES, CAST } from './human.js';
import { surface, contact } from './materials.js';
import { clamp } from './sim.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t) => t * t * (3 - 2 * t), soft = (dt, k) => 1 - Math.exp(-dt * k);
const WALK = 1.27, RUN = 2.9; // metres a second the clips cover when played at normal speed
const made = (look, alt) => { try { return new Human(look); } catch { return new Human(...alt); } };
const PTS = ['pelvis', 'handL', 'handR', 'ankleL', 'ankleR'], DIRS = ['elbowL', 'elbowR', 'kneeL', 'kneeR', 'handDirL', 'handDirR', 'palmL', 'palmR'], TURNS = ['hips', 'chest', 'head'];

// Before each picture: tell whoever asked what the camera can see, so nobody behind it is drawn. fn(frustum, camera)
// Pictures taken into a texture (the soft background) are left alone: whoever takes them hides the people itself.
const FR = new THREE.Frustum(), FM = new THREE.Matrix4(), BALL = new THREE.Sphere();
export function onView(scene, fn) {
  const u = scene.userData; if (!u.view) { u.view = new Set(); scene.onBeforeRender = (r, s, cam, into) => { if (into) return; FR.setFromProjectionMatrix(FM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const f of u.view) f(FR, cam); }; }
  u.view.add(fn); return () => u.view.delete(fn);
}

// ---------- somebody on their own two feet ----------
class Body {
  constructor(scene, human, x, z, yaw) { this.scene = scene; this.h = human; scene.add(human.root); this.home = { x, z, yaw }; this.stand(); this.off = onView(scene, (f) => { BALL.center.set(this.x, this.y + 1, this.z); BALL.radius = 2; human.root.visible = f.intersectsSphere(BALL); }); }
  stand() { Object.assign(this, { y: 0 }, this.home, { v: 0, cur: null, feet: null, running: false, t: 0, eye: null }); this.h.snap = null; return this; }
  local(a, y = this.y) { return V(...a).applyAxisAngle(Y, this.yaw).add(V(this.x, y, this.z)); }
  // ease from the pose they are in towards sheet s (metres and radians in their own frame)
  pose(s, dt, rate = 8) {
    const h = this.h, k = this.cur ? soft(dt, rate) : 1; if (!this.cur) this.cur = {}; const c = this.cur;
    for (const n of [...PTS, ...DIRS, ...TURNS]) { const w = s[n] || (TURNS.includes(n) ? [0, 0, 0] : null); if (!w) { delete c[n]; continue; } if (!c[n]) c[n] = [w[0] || 0, w[1] || 0, w[2] || 0]; else for (let i = 0; i < 3; i++) c[n][i] += ((w[i] || 0) - c[n][i]) * k; }
    const yaw = Q().setFromAxisAngle(Y, this.yaw), rot = (a) => yaw.clone().multiply(Q().setFromEuler(new THREE.Euler(a[0], a[1], a[2], 'YXZ')));
    const j = { pelvis: this.local(c.pelvis), pelvisQ: rot(c.hips), chestQ: rot(c.chest), headQ: rot(c.head) };
    for (const n of ['handL', 'handR']) j[n] = s.world?.[n] ? s.world[n].clone() : this.local(c[n]);
    for (const n of DIRS) if (c[n]) j[n] = V(...c[n]).normalize().applyQuaternion(yaw);
    this.step(s, c, j, dt); h.floor = s.floor ?? this.home.y ?? 0; h.blob.visible = s.floor === undefined; h.strike(j, dt); this.running = false;
  }
  // feet stay where they were put until the body has moved on, then one at a time they lift and catch up
  step(s, c, j, dt) {
    if (!this.feet) this.feet = {}; const F = this.feet, busy = SIDES.some(([n]) => F[n]?.t < 1);
    let worst = null, far = 0;
    for (const [n] of SIDES) { const to = this.local(c['ankle' + n]), yaw = this.yaw + (n === 'L' ? 0.28 : -0.28), f = F[n] || (F[n] = { p: to.clone(), yaw, t: 1 }); f.to = to; f.toYaw = yaw; const d = Math.hypot(to.x - f.p.x, to.z - f.p.z) + Math.abs(wrap(yaw - f.yaw)) * 0.3 + Math.abs(to.y - f.p.y) * 3; if (s.loose || d > 0.7) { f.p.copy(to); f.yaw = yaw; f.t = 1; } else if (f.t >= 1 && d > far) { far = d; worst = f; } }
    if (!busy && worst && far > 0.11) { worst.t = 0; worst.from = worst.p.clone(); worst.yaw0 = worst.yaw; }
    for (const [n] of SIDES) { const f = F[n]; let up = 0; if (f.t < 1) { f.t = Math.min(1, f.t + dt / (s.quick || 0.24)); const e = ease(f.t); f.p.lerpVectors(f.from, f.to, e); f.yaw = f.yaw0 + wrap(f.toYaw - f.yaw0) * e; up = Math.sin(f.t * Math.PI) * 0.07; }
      j['ankle' + n] = f.p.clone(); j['ankle' + n].y += up; j['foot' + n] = Q().setFromAxisAngle(Y, f.yaw).multiply(Q().setFromAxisAngle(V(1, 0, 0), up * 4 + (s['toe' + n] || 0))); }
  }
  // clip on foot: the clip runs exactly as fast as the ground goes by
  go(dt, speed, name = speed > 1.9 ? 'Run' : 'Walk') {
    const h = this.h, base = name === 'Walk' ? WALK : RUN; if (!this.running || this.clip !== name) { h.hold(this.running ? 0.18 : 0.22); if (h.action) h.action.stop(); h.action = null; h.play(name, { fade: 0 }); this.running = true; this.clip = name; this.cur = null; this.feet = null; }
    h.action.timeScale = speed / base; h.floor = 0; h.blob.visible = true; h.stand(this.x, this.z, this.yaw, this.y); h.tick(dt);
  }
  // back to hand-built poses from a clip, without a snap
  halt() { if (this.running) { this.h.hold(0.24); if (this.grip) for (const [n] of SIDES) typeof this.grip === 'string' ? this.h.grip(n, this.grip) : this.h.fist(n, this.grip); this.running = false; this.cur = null; this.feet = null; } }
  face(yaw, dt, rate = 5) { this.yaw += wrap(yaw - this.yaw) * soft(dt, rate); }
  look(p, dt, w = 0.9) { this.eye = this.eye ? this.eye.lerp(p, soft(dt, 7)) : p.clone(); this.h.lookAt(this.eye, w); }
  dispose() { this.off(); this.h.dispose(); }
}

// ---------- a rope that hangs, tightens and never detaches from either end ----------
class Rope {
  constructor(scene, n = 24, r = 0.014) { this.n = n; this.m = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 6, 1, true), surface('rope', '#d8bf8a'), n); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; scene.add(this.m); this.p = Array.from({ length: n + 1 }, () => V()); this.M = new THREE.Matrix4(); this.q = Q(); this.d = V(); this.s = V(1, 1, 1); }
  // path[0] to path[1] is the working span, sagging by `sag` metres; the rest is the loose end in one easy curve
  draw(path, sag) {
    const { p, n } = this, first = 10, tail = (this.curve ||= new THREE.CatmullRomCurve3([], false, 'centripetal')); tail.points = path.slice(1);
    for (let i = 0; i <= first; i++) { const t = i / first; p[i].lerpVectors(path[0], path[1], t); p[i].y = Math.max(0.02, p[i].y - Math.sin(t * Math.PI) * sag); }
    for (let i = first + 1; i <= n; i++) { tail.getPoint((i - first) / (n - first), p[i]); p[i].y = Math.max(0.016, p[i].y); }
    for (let i = 0; i < n; i++) { this.d.subVectors(p[i + 1], p[i]); const L = Math.max(1e-4, this.d.length()); this.q.setFromUnitVectors(Y, this.d.multiplyScalar(1 / L)); this.s.y = L * 1.04; this.M.compose(this.d.addVectors(p[i], p[i + 1]).multiplyScalar(0.5), this.q, this.s); this.m.setMatrixAt(i, this.M); }
    this.m.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); this.m.dispose(); }
}

// ---------- the man on the gate ----------
const H = 0.79; // crotch height of a standing man
const OVER = { handDirL: [-0.8, -0.12, 0.6], handDirR: [0.8, -0.12, 0.6], palmL: [-0.15, -1, 0], palmR: [0.15, -1, 0] }; // fists over a rope that runs away in front
const GATE = {
  hold: { pelvis: [0.03, H - 0.03, 0], hips: [0, 0, 0.02], chest: [0.06], head: [0.04], ankleL: [0.14, 0.07, 0.1], ankleR: [-0.14, 0.07, -0.06], handL: [0.03, 1.0, 0.36], handR: [-0.05, 0.95, 0.19], elbowL: [0.9, -0.6, -0.3], elbowR: [-0.9, -0.6, -0.4], ...OVER },
  reach: { pelvis: [0, H - 0.09, 0.05], hips: [0.12], chest: [0.32], head: [-0.05], ankleL: [0.13, 0.07, 0.3], ankleR: [-0.15, 0.07, -0.2], handL: [0.02, 1.06, 0.6], handR: [-0.04, 1.02, 0.42], elbowL: [0.8, -0.7, -0.1], elbowR: [-0.8, -0.7, -0.2], ...OVER },
  haul: { pelvis: [0, H - 0.2, -0.24], hips: [-0.3], chest: [-0.42, -0.15], head: [0.12], ankleL: [0.14, 0.07, 0.3], ankleR: [-0.17, 0.07, -0.24], handL: [0.04, 0.98, 0.18], handR: [-0.1, 0.92, 0.02], elbowL: [0.7, -0.3, -0.8], elbowR: [-0.8, -0.2, -0.8], ...OVER },
};
const WATCH = { ...GATE.hold, chest: [0.12], head: [0.42, 0.25], handL: [0.03, 1.13, 0.27], elbowL: [0.9, -0.55, 0.1], handDirL: [-1, 0.12, 0.15], palmL: [0, -0.4, -1] };
const SPIT = { ...GATE.hold, chest: [0.16, 0.2], head: [0.3, 0.75, 0.1] };
export class GateMan {
  constructor(scene, arena) {
    this.arena = arena; const s = arena.gateSpot || { x: -6.6, z: -2.75, yaw: undefined }; this.b = new Body(scene, made('gateman', ['farmer', { tint: { LightBlue: '#5b4636', Brown: '#4d2f1d' } }]), s.x, s.z, 0);
    const g = arena.gate; this.set = g.set ? (k) => g.set(k) : (k) => (g.rotation.y = k * 2.0); this.k = 0;
    this.safe = arena.gateSafe || V(s.x - 0.95, 0, s.z - 0.35); this.b.home.yaw = Math.atan2(this.tie().x - s.x, this.tie().z - s.z); this.rope = new Rope(scene);
    this.drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.011, 0), new THREE.MeshStandardMaterial({ color: '#cbb89a', roughness: 0.3 })); this.drop.visible = false; scene.add(this.drop);
    arena.group?.traverse((o) => { if (o.material?.userData?.kind === 'rope' && !o.isInstancedMesh && o.geometry.attributes.position.count === 150) o.visible = false; }); // the arena's own slack gate rope: ours is held in two hands
    this.b.grip = 'pole'; this.b.h.grip('L', 'pole').grip('R', 'pole'); this.reset();
  }
  // where the rope is tied: the free end of the gate, wherever it has swung to
  tie() { const g = this.arena.gate.group || this.arena.gate; return V(0.06, 1.12, 1.66).applyAxisAngle(Y, g.rotation.y).add(g.position); }
  open() { if (this.mode === 'idle') { this.mode = 'pull'; this.t = 0; this.b.h.mood('grit'); } }
  reset() { this.k = 0; this.set(0); this.b.stand(); this.mode = 'idle'; this.act = null; this.t = 0; this.next = 2.5; this.b.h.mood('flat'); this.tick(0); }
  tick(dt, look, act) { // act: test pages hold a habit
    const b = this.b, h = b.h; if (act) { this.act = act; this.next = 1; } this.t += dt; b.t += dt; const rider = look || V(-9.55, 1.75, 0), tie = this.tie(); let sag = 0.16, w = 0.75, both = true;
    if (this.mode === 'idle') {
      if ((this.next -= dt) < 0) { this.act = this.act ? null : Math.random() < 0.5 ? 'watch' : 'spit'; this.next = this.act ? (this.act === 'watch' ? 2.2 : 1.1) : 3 + Math.random() * 5; this.spat = false; }
      const s = this.act === 'watch' ? WATCH : this.act === 'spit' ? SPIT : GATE.hold, sw = Math.sin(b.t * 0.55), q = { ...s, pelvis: [s.pelvis[0] * Math.sign(sw || 1) * Math.min(1, Math.abs(sw) * 3), s.pelvis[1] + Math.sin(b.t * 1.7) * 0.004, s.pelvis[2]], hips: [s.hips[0], 0, sw * 0.05] };
      b.face(b.home.yaw, dt); b.pose(q, dt, 6); w = this.act ? 0 : 0.85; both = this.act !== 'watch';
      if (this.act === 'spit' && !this.spat && this.next < 0.65) { this.spat = true; const p = h.worldOf('Head'), d = V(0, 0, 1).applyQuaternion(h.m.bones.Head.getWorldQuaternion(Q()).multiply(Q().copy(h.m.rest.Head.q).invert())); this.drop.position.copy(p).addScaledVector(d, 0.17).add(V(0, 0.1, 0)); this.dv = d.multiplyScalar(1.5).add(V(0, 0.7, 0)); this.drop.visible = true; }
    } else if (this.mode === 'pull') { // 0.12 s to take up the slack, 0.55 s to haul, then get out of the way
      const t = this.t, u = clamp((t - 0.12) / 0.55, 0, 1); this.k = u * u * (3 - 2 * u); this.set(this.k); b.face(Math.atan2(tie.x - b.x, tie.z - b.z), dt, 9); b.pose(t < 0.12 ? GATE.reach : { ...GATE.haul, quick: 0.18 }, dt, t < 0.12 ? 26 : 9); sag = 0.02; w = 0.4; if (t > 0.85) { this.mode = 'leave'; this.t = 0; h.mood('worry'); }
    } else { // backs off behind the open gate, eyes on the bull
      const dx = this.safe.x - b.x, dz = this.safe.z - b.z, d = Math.hypot(dx, dz);
      if (d > 0.06 && this.mode === 'leave') { const v = Math.min(1.5, d * 4 + 0.25); b.yaw += wrap(Math.atan2(dx, dz) - b.yaw) * soft(dt, 9); b.x += (dx / d) * v * dt; b.z += (dz / d) * v * dt; b.go(dt, v, 'Walk'); both = false; w = 0.5; }
      else { if (this.mode === 'leave') { this.mode = 'safe'; b.halt(); h.mood('calm'); } const f = Math.atan2(rider.x - b.x, rider.z - b.z); b.face(f, dt, 4); b.pose({ ...GATE.hold, chest: [0.12, Math.sin(b.t * 0.7) * 0.1] }, dt, 6); }
      sag = 0.34;
    }
    if (w) b.look(rider, dt, w); else b.eye = null;
    // hands and rope: the rope passes through both fists and its tail lies on the ground
    const hand = (s) => (b.running ? h.palmOf(s).p : h.holdOf(s, 'pole').p), L = hand('L'), R = hand('R'), f = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), r = V(-f.z, 0, f.x), tail = (out, y, on) => V(R.x, y, R.z).addScaledVector(r, out).addScaledVector(f, on);
    this.two = (this.two ?? 1) + ((both ? 1 : 0) - (this.two ?? 1)) * soft(dt, 9); if (this.mode === 'leave' || this.mode === 'safe') R.lerp(V(L.x, L.y - 0.07, L.z), 1 - this.two); else L.lerp(V().copy(R).lerp(tie, 0.12), 1 - this.two); // one hand holds it while the other is busy
    this.rope.draw([tie, L, R, tail(0.1, R.y * 0.45, -0.02), tail(0.16, 0.02, -0.05), tail(0.34, 0.02, -0.16), tail(0.42, 0.02, 0.08), tail(0.2, 0.025, 0.2)], sag);
    if (this.drop.visible && dt) { this.dv.y -= 9.8 * dt; this.drop.position.addScaledVector(this.dv, dt); if (this.drop.position.y < 0.01) this.drop.visible = false; }
  }
  dispose() { this.b.dispose(); this.rope.dispose(); this.drop.removeFromParent(); this.drop.geometry.dispose(); this.drop.material.dispose(); }
}

// ---------- two men on the deck by the chute who have never been on a bull ----------
const at = (g, x, y, z, rx = 0, s = [1, 1, 1]) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), Q().setFromEuler(new THREE.Euler(rx, 0, 0)), V(...s)));
const HEAD = { head: CAST.folk9.head, drop: CAST.folk9.drop }, bald = (k, y) => k.cut('head/Eyebrows|Skin', { y: [y, Infinity] }); // no hair where the hat is
CAST.deck0 = { ...CAST.folk6, ...HEAD, h: 1, paint: { ...CAST.folk6.paint, Skin: '#d9936e', Eyebrows: '#c49a50', Moustache: '#c49a50', Hair: '#c49a50' }, brow: '#c49a50', iris: '#4b86a8', trim: (k) => {
  CAST.folk6.trim(k); bald(k, 1.745); k.solid(at(new THREE.SphereGeometry(0.112, 12, 5, 0, 6.2832, 0, Math.PI / 2), 0, 1.736, 0.032, -0.07, [0.97, 1, 1.15]), 'Head', '#a63d2f', 'cotton', { part: 'head' }).solid(at(new THREE.CylinderGeometry(0.1, 0.1, 0.009, 12, 1, false, -Math.PI / 2, Math.PI), 0, 1.75, 0.105, 0.15, [0.93, 1, 1.08]), 'Head', '#8c3226', 'cotton', { part: 'head' });
} };
CAST.deck1 = { ...CAST.folk7, ...HEAD, headShape: undefined, legs: 'casual', paint: { ...CAST.folk7.paint, LightBlue: '#46566b', LightBrown: '#3f5f52' }, trim: (k) => {
  bald(k, 1.755); k.take('farmer', (p) => p.part === 'head' && /Beige|^Red$/.test(p.mat), { Beige: '#5b4130', Red: '#d8c08c' }, { Beige: 'felt', Red: 'leather' }); const box = (w, h, d, dz, c, kind) => k.solid(at(new THREE.BoxGeometry(w, h, d), 0, 1.018, k.front(1.018) + dz), 'Hips', c, kind);
  k.shell('body|legs', { x: [-0.24, 0.24], y: [1, 1.038] }, 0.01, '#3b2417', 'leather'); box(0.07, 0.056, 0.014, 0.012, '#d6b25a', 'metal'); box(0.04, 0.03, 0.018, 0.0125, '#8a5a34', 'leather');
} };
const DECK = 0.955; // floor of the deck
// one forearm along the hand rail, a cup of something in the other hand
const CUP = { hips: [0, 0, 0.05], chest: [0.05, -0.04, 0.09], head: [0, 0, -0.07], ankleL: [0.16, 0.07, 0.08], ankleR: [-0.1, 0.07, 0], handR: [-0.39, 1.095, 0.16], elbowR: [-0.5, -1, -0.4], handDirR: [-0.3, -0.12, 0.93], palmR: [0.1, -1, 0], handL: [0.17, 1.16, 0.3], elbowL: [0.6, -1, -0.3], handDirL: [-0.6, 0.1, 0.78], palmL: [-0.8, 0, -0.6] };
const SIP = { ...CUP, chest: [0, -0.04, 0.09], head: [-0.14, 0, -0.05], handL: [0.03, 1.49, 0.245], elbowL: [0.7, -1, 0.1], handDirL: [-0.8, 0.32, 0.35], palmL: [-0.4, 0, -0.9] };
// back against the padding, thumbs behind his belt
const BELT = { hips: [-0.12, 0, 0.03], chest: [-0.02], head: [0.04], ankleL: [0.16, 0.07, 0.17], ankleR: [-0.15, 0.07, 0.12], handL: [0.175, 0.975, 0.135], handR: [-0.175, 0.975, 0.135], elbowL: [1, 0, -0.45], elbowR: [-1, 0, -0.45], handDirL: [-0.3, -0.92, 0.18], handDirR: [0.3, -0.92, 0.18], palmL: [-0.3, 0, -1], palmR: [0.3, 0, -1] };
export class DeckMen {
  constructor(scene) {
    const one = (look, x, z, yaw, s) => { const h = new Human(look); return { b: new Body(scene, h, x, z, yaw), s, crotch: h.crotch.y - 0.012 }; };
    this.men = [one('deck0', -9.9, 1.95, 2.1, CUP), one('deck1', -9.3, 1.16, 1.2, BELT)]; for (const m of this.men) { m.b.home.y = DECK; m.b.stand(); }
    const cup = (this.cup = new THREE.Group()), tin = surface('paint', '#f3e2c0', { under: '#3e5c76', size: 0.3 }), add = (g, y) => { const m = new THREE.Mesh(g, tin); m.position.y = y; m.castShadow = true; cup.add(m); }; add(new THREE.CylinderGeometry(0.04, 0.036, 0.085, 10, 1, true), 0); tin.side = THREE.DoubleSide; add(new THREE.CircleGeometry(0.037, 10).rotateX(-Math.PI / 2), 0.02); scene.add(cup);
    this.men[0].b.h.fist('R', 0.35); this.men[0].b.h.grip('L', 'cup'); this.men[1].b.h.fist('L', 0.75); this.men[1].b.h.fist('R', 0.75); this.men[0].b.h.mood('fond'); this.men[1].b.h.mood('flat'); this.next = 4; this.tick(0);
  }
  tick(dt, look = V(-9.55, 1.2, 0), mode) {
    if (dt && !this.men.some((m) => m.b.h.root.visible)) return; // nobody is looking
    if ((this.next -= dt) < 0) { this.sip = !this.sip; this.next = this.sip ? 1.6 : 6 + Math.random() * 9; }
    // while the bull waits, one watches the rider; the other has his back to the rail and keeps an eye on the end with horns
    const wait = look.x < -9 && Math.abs(look.z) < 0.5, eyes = wait ? [V(look.x, 1.95, 0), V(look.x + 1.45, 1.35, 0)] : [look, look];
    this.men.forEach(({ b, s, crotch }, i) => { b.t += dt; const sw = Math.sin(b.t * 0.6 + i * 2), sip = !i && (mode === 'sip' || this.sip), p = { ...(sip ? SIP : s), pelvis: [sw * 0.01, crotch + Math.sin(b.t * 1.6 + i) * 0.003, 0] }; b.pose(p, dt, 5); if (sip) b.eye = null; else b.look(eyes[i], dt, 0.75); });
    const g = this.men[0].b.h.holdOf('L', 'cup'); this.cup.position.copy(g.p); this.cup.quaternion.copy(g.q);
  }
  dispose() { this.men.forEach((m) => m.b.dispose()); this.cup.removeFromParent(); this.cup.children.forEach((o) => o.geometry.dispose()); this.cup.children[0].material.dispose(); }
}

// ---------- the clown ----------
function barrel() { // a steel drum that has met several bulls
  const g = new THREE.Group(), R0 = 0.4, H0 = 1.02, side = new THREE.CylinderGeometry(R0, R0, H0, 20, 10, true), p = side.attributes.position, add = (geo, m, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const dents = [[0.4, 0.28, 0.09, 0.2], [2.1, 0.62, 0.07, 0.17], [3.7, 0.4, 0.1, 0.22], [5.0, 0.75, 0.06, 0.15]];
  const push = (o, y0) => { const q = o.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), y = q.getY(i) + y0, a = Math.atan2(z, x), r = Math.hypot(x, z); let k = 0; for (const [da, dy, depth, w] of dents) { const d = Math.hypot(wrap(a - da) * R0, y - dy) / w; if (d < 1) k += depth * (1 - d * d) ** 2; } q.setX(i, x * (1 - k / r)); q.setZ(i, z * (1 - k / r)); } o.computeVertexNormals(); return o; };
  push(side, H0 / 2); const red = surface('paint', '#a63d2f', { under: '#8d8a82', grime: 0.35, size: 0.9 }), cream = surface('paint', '#f3e2c0', { under: '#8d8a82', size: 0.9 }), blue = surface('paint', '#3e5c76', { under: '#8d8a82', size: 0.7 });
  add(side, red, H0 / 2); add(push(new THREE.CylinderGeometry(R0 + 0.006, R0 + 0.006, 0.34, 20, 4, true), 0.52), cream, 0.52); for (const y of [0.35, 0.69]) add(push(new THREE.CylinderGeometry(R0 + 0.014, R0 + 0.014, 0.035, 20, 1, true), y), blue, y);
  const rim = new THREE.TorusGeometry(R0, 0.02, 6, 20).rotateX(Math.PI / 2); add(rim, blue, H0); add(rim, blue, 0.02);
  const inside = add(new THREE.CylinderGeometry(R0 - 0.012, R0 - 0.012, H0, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#3a2620', roughness: 1, side: THREE.BackSide }), H0 / 2); inside.castShadow = false; const deep = add(new THREE.CircleGeometry(R0 - 0.012, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#140c09' }), 0.12); deep.castShadow = false;
  // a star, painted by somebody in a hurry
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + Math.PI / 2, r = i % 2 ? 0.05 : 0.125; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  for (const a of [0.9, 3.0, 5.2]) { const sg = new THREE.ShapeGeometry(star), q = sg.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), t = x / R0; q.setXYZ(i, Math.sin(t) * (R0 + 0.011), q.getY(i), Math.cos(t) * (R0 + 0.011)); } push(sg.rotateY(a), 0.52); add(sg, red, 0.52).castShadow = false; }
  const patch = contact(0.62, 0.62, 0.6); patch.position.y = 0.011; g.add(patch); return g;
}
const READY = { pelvis: [0, 0.6, -0.14], hips: [0.42], chest: [0.82], head: [0.02], ankleL: [0.24, 0.07, 0.04], ankleR: [-0.24, 0.07, 0.04], kneeL: [0.5, 0, 1], kneeR: [-0.5, 0, 1], handL: [0.23, 0.52, 0.32], handR: [-0.23, 0.52, 0.32], elbowL: [1, 0.2, -0.3], elbowR: [-1, 0.2, -0.3], handDirL: [-0.35, -0.75, 0.5], handDirR: [0.35, -0.75, 0.5], palmL: [0, -0.5, -0.9], palmR: [0, -0.5, -0.9], quick: 0.15 };
const HEY = (t) => { const a = Math.sin(t * 13), b = Math.sin(t * 13 + 2.2), hop = Math.abs(Math.sin(t * 6.5)); return { pelvis: [a * 0.03, 0.7 + hop * 0.03, 0], hips: [0.05, 0, a * 0.06], chest: [0.02, a * 0.12, -a * 0.08], head: [-0.05], ankleL: [0.24, 0.07, 0.05], ankleR: [-0.24, 0.07, -0.02], kneeL: [0.5, 0, 1], kneeR: [-0.5, 0, 1], handL: [0.42 + a * 0.16, 1.6 + b * 0.09, 0.12], handR: [-0.42 + b * 0.16, 1.6 + a * 0.09, 0.12], elbowL: [1, -0.2, -0.3], elbowR: [-1, -0.2, -0.3], handDirL: [0.25 + a * 0.4, 1, 0.1], handDirR: [-0.25 + b * 0.4, 1, 0.1], palmL: [0, 0, 1], palmR: [0, 0, 1], quick: 0.14 }; };
const PEEK = (t) => { const up = Math.sin(t * 1.1) * 0.05; return { floor: -9, pelvis: [0, 0.38 + up, -0.05], hips: [0.02], chest: [0.1], head: [-0.05], ankleL: [0.08, -0.35, 0], ankleR: [-0.08, -0.35, 0], handL: [0.27, 1.05, 0.2], handR: [-0.27, 1.05, 0.2], elbowL: [0.6, -1, -0.5], elbowR: [-0.6, -1, -0.5], handDirL: [0.1, 0.25, 1], handDirR: [-0.1, 0.25, 1], palmL: [0, -1, 0.2], palmR: [0, -1, 0.2], loose: true }; };
const LEAP = { floor: -9, pelvis: [0, 1.22, -0.05], hips: [1.75], chest: [2.0], head: [1.5], ankleL: [0.13, 1.35, -0.8], ankleR: [-0.13, 1.2, -0.7], kneeL: [0.2, -1, 0.1], kneeR: [-0.2, -1, 0.1], handL: [0.14, 1.0, 0.85], handR: [-0.14, 1.0, 0.85], elbowL: [0.8, 0.3, -0.2], elbowR: [-0.8, 0.3, -0.2], loose: true };
const LEGS_UP = (t) => { const a = Math.sin(t * 15) * 0.16, b = Math.sin(t * 15 + 1.8) * 0.16; return { floor: -9, pelvis: [0, 1.06, 0], hips: [Math.PI], chest: [Math.PI], head: [Math.PI], ankleL: [0.14, 1.72 + b * 0.3, a], ankleR: [-0.14, 1.72 + a * 0.3, b], kneeL: [0.2, 0.2, -1], kneeR: [-0.2, 0.2, -1], handL: [0.16, 0.42, 0.1], handR: [-0.16, 0.42, 0.1], elbowL: [0.4, 0, -0.6], elbowR: [-0.4, 0, -0.6], loose: true, flip: true }; };
export class Clown {
  constructor(scene) {
    this.scene = scene; this.b = new Body(scene, made('clown', ['casual', { hatless: true, tint: { LightBrown: '#e0a93b', LightBlue: '#a63d2f', Hair: '#c8622e' } }]), 4.05, -6.65, 0); this.barrel = barrel(); this.barrel.position.set(4.5, 0, -7.5); this.barrel.rotation.y = 0.6; scene.add(this.barrel);
    this.b.home.yaw = Math.atan2(-this.b.home.x, -this.b.home.z); this.b.grip = 0.5; this.b.h.fist('L', 0.5); this.b.h.fist('R', 0.5); this.pos = V(); this.reset();
  }
  reset() { this.b.stand(); this.mode = 'ready'; this.t = 0; this.tire = 0; this.wob = 0; this.b.h.mood('grit'); this.barrel.rotation.z = this.barrel.rotation.x = 0; this.b.pose(READY, 0); this.pos.set(this.b.x, 0, this.b.z); }
  // run towards x, z and slide round anything solid on the way; true when there
  run(dt, x, z, top, bull, man, near = 0.25) {
    const b = this.b, d = Math.hypot(x - b.x, z - b.z); if (d < near) return true;
    let vx = (x - b.x) / d, vz = (z - b.z) / d; const dodge = (ox, oz, r) => { const ax = b.x - ox, az = b.z - oz, L = Math.hypot(ax, az) || 1; if (L > r + 1.3) return; const in_ = -(vx * ax + vz * az) / L; if (in_ <= 0 && L > r) return; const side = Math.sign(ax * vz - az * vx) || 1, k = clamp((r + 1.3 - L) / 1.3, 0, 1); vx += (ax / L) * k * 1.1 + (-az / L) * side * k * 1.2; vz += (az / L) * k * 1.1 + (ax / L) * side * k * 1.2; };
    if (bull) dodge(bull.x, bull.z, 1.75); if (man) dodge(man.x, man.z, 0.7); if (this.mode !== 'dive') dodge(4.5, -7.5, 0.65);
    const n = Math.hypot(vx, vz) || 1; this.v = Math.min(top, (this.v || 0.8) + dt * 9); b.face(Math.atan2(vx / n, vz / n), dt, 10); const f = Math.max(0.25, Math.cos(wrap(Math.atan2(vx, vz) - b.yaw))), v = this.v * f; b.x += Math.sin(b.yaw) * v * dt; b.z += Math.cos(b.yaw) * v * dt; this.solid(bull, man); b.go(dt, Math.max(0.6, v)); return false;
  }
  solid(bull, man) { // last word: never inside a bull, a man, the drum or the fence
    const b = this.b, out = (x, z, r) => { const dx = b.x - x, dz = b.z - z, L = Math.hypot(dx, dz) || 1e-3; if (L < r) { b.x = x + (dx / L) * r; b.z = z + (dz / L) * r; } };
    if (bull) out(bull.x, bull.z, 1.55); if (man) out(man.x, man.z, 0.6); if (this.mode !== 'dive') out(4.5, -7.5, 0.72); const R = Math.hypot(b.x, b.z); if (R > 12.1) { b.x *= 12.1 / R; b.z *= 12.1 / R; } if (b.x < -6.6 && Math.abs(b.z) < 1.7) b.x = -6.6;
  }
  tick(dt, { bull = V(0, 0, 0), fallen = null, riding = false } = {}) {
    const b = this.b, h = b.h, toBull = Math.atan2(bull.x - b.x, bull.z - b.z), dB = Math.hypot(bull.x - b.x, bull.z - b.z), eye = V(bull.x, 1.15, bull.z); this.t += dt; b.t += dt; let w = 0.9;
    const to = (m) => { this.mode = m; this.t = 0; if (m !== 'save' && m !== 'flee' && m !== 'dive') this.v = 0; };
    if (fallen && this.mode === 'ready' && !this.done) { to('save'); h.mood('scream'); } if (!fallen) this.done = false;
    if (this.mode === 'ready') {
      const dh = Math.hypot(b.x - b.home.x, b.z - b.home.z);
      if (dB < 3.1) { to('flee'); h.mood('worry'); } else if (dh > 0.6) { if (this.run(dt, b.home.x, b.home.z, 1.9, bull, null, 0.3)) b.halt(); w = 0.7; }
      else { b.halt(); const sh = Math.sin(b.t * 0.8) * 0.16; const wx = b.home.x + Math.cos(b.yaw) * sh, wz = b.home.z - Math.sin(b.yaw) * sh; b.x += (wx - b.x) * soft(dt, 2); b.z += (wz - b.z) * soft(dt, 2); b.face(toBull, dt, 3); const k = Math.sin(b.t * 3.1) * 0.012, s = { ...READY, pelvis: [Math.sin(b.t * 0.8) * 0.04, READY.pelvis[1] + k, READY.pelvis[2]], hips: [0.42, 0, Math.sin(b.t * 0.8) * -0.05] }; b.pose(s, dt, 8); if (riding && Math.random() < dt * 0.1) h.mood(Math.random() < 0.5 ? 'worry' : 'grit'); }
    } else if (this.mode === 'flee') { // the bull came to him: get round the far side of the drum
      const a = Math.atan2(4.5 - bull.x, -7.5 - bull.z); if (this.run(dt, 4.5 + Math.sin(a) * 1.15, -7.5 + Math.cos(a) * 1.15, 3.6, bull, null, 0.3)) { b.halt(); b.face(toBull, dt, 7); b.pose(READY, dt, 9); } if (dB > 4.6 && this.t > 0.8) { to('ready'); h.mood('grit'); }
      if (dB < 2.1 && Math.hypot(4.5 - b.x, -7.5 - b.z) < 1.5) this.jump(to);
    } else if (this.mode === 'save') { // between the horns and the man
      const f = fallen || this.last || V(); this.last = f; const dx = bull.x - f.x, dz = bull.z - f.z, D = Math.hypot(dx, dz) || 1, r = Math.min(D * 0.5, 1.5); let tx = f.x + (dx / D) * r, tz = f.z + (dz / D) * r; if (D < 2.4) { tx = f.x - (dz / D) * 1.4 + (dx / D) * 0.6; tz = f.z + (dx / D) * 1.4 + (dz / D) * 0.6; }
      if (this.run(dt, tx, tz, 5.2, bull, f, 0.4)) { b.halt(); to('hey'); h.mood('happy'); }
    } else if (this.mode === 'hey') { // look at me, look at me
      b.face(toBull, dt, 9); b.pose(HEY(b.t), dt, 14); if (this.t > 1.7 || dB < 2.2) { to('lure'); h.mood('awe'); }
    } else if (this.mode === 'lure') { // and off he goes with a bull behind him, back to the drum
      const d = Math.hypot(4.5 - b.x, -7.5 - b.z); if (d < 1.35) { if (dB < 5.5 || this.t > 5) this.jump(to); else { b.halt(); b.face(toBull, dt, 8); b.pose(HEY(b.t), dt, 14); } } else this.run(dt, 4.5 - (4.5 - b.x) / d * 1.1, -7.5 - (-7.5 - b.z) / d * 1.1, dB < 3 ? 4.8 : 3.4, bull, fallen, 0.2); w = 0.3;
    } else if (this.mode === 'dive') { // over the rim, head first
      const k = clamp(this.t / 0.42, 0, 1), over = this.t < 0.42; b.x = this.from.x + (4.5 - this.from.x) * k; b.z = this.from.z + (-7.5 - this.from.z) * k; b.y = over ? Math.sin(k * 1.571) * 0.22 : Math.max(-0.12, 0.42 - (this.t - 0.42) * 0.4 - (this.t - 0.42) ** 2 * 9); b.pose(over ? LEAP : LEGS_UP(b.t), dt, over ? 15 : 13); w = 0; const s = this.t > 0.6 ? Math.sin(this.t * 15) * 0.05 * Math.exp(-(this.t - 0.6) * 1.1) : 0; this.barrel.rotation.x = s; this.barrel.rotation.z = s * 0.6; if (this.t > 2.3) b.y -= (this.t - 2.3) ** 2 * 7; if (this.t > 2.75) { to('peek'); b.h.snap = null; b.y = -1.1; b.cur = null; b.feet = null; h.mood('worry'); } // slides all the way in, turns round where nobody can see, comes up the right way
    } else if (this.mode === 'peek') { b.y = -1.1 * (1 - ease(clamp((this.t - 0.25) / 0.7, 0, 1))); b.face(toBull, dt, 3); b.pose(this.t < 1 ? { ...PEEK(b.t), handL: [0.12, 0.98, 0.1], handR: [-0.12, 0.98, 0.1], handDirL: [0, 1, 0.1], handDirR: [0, 1, 0.1] } : PEEK(b.t), dt, 10); if (!fallen && this.t > 2 && dB > 5) { to('ready'); this.done = true; b.x = 4.05; b.z = -6.65; b.y = 0; b.h.hold(0.35); b.cur = null; b.feet = null; } }
    if (w && !b.running) b.look(eye, dt, w); else if (w) h.lookAt(eye, w * 0.6); else b.eye = null;
    this.pos.set(b.x, 0, b.z);
  }
  jump(to) { this.b.halt(); this.from = V(this.b.x, 0, this.b.z); this.b.yaw = Math.atan2(4.5 - this.b.x, -7.5 - this.b.z); to('dive'); this.b.h.mood('scream'); this.done = true; }
  dispose() { this.b.dispose(); this.barrel.removeFromParent(); this.barrel.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}

// ---------- June, on the fence ----------
// She stands on the bottom rail so she can see over the top one. Frame: under her hips, rails 0.2 in front of her.
const TOP = 1.55, FOOT = 0.705, HIP = FOOT - 0.07 + 0.80;
const PERCH = { floor: FOOT - 0.07, pelvis: [0, HIP, -0.03], hips: [0.1], chest: [0.24], head: [0], ankleL: [0.11, FOOT, 0.13], ankleR: [-0.11, FOOT, 0.13], kneeL: [0.2, 0, 1], kneeR: [-0.2, 0, 1], handL: [0.24, TOP + 0.02, 0.2], handR: [-0.24, TOP + 0.02, 0.2], elbowL: [0.5, -0.3, -0.8], elbowR: [-0.5, -0.3, -0.8], handDirL: [-0.3, -0.45, 0.85], handDirR: [0.3, -0.45, 0.85], palmL: [0, -1, -0.2], palmR: [0, -1, -0.2] };
const JUNE = {
  calm: PERCH,
  keen: { ...PERCH, hips: [0.2], chest: [0.42], head: [-0.12] },
  fist: { ...PERCH, chest: [0.12, 0.15], handR: [-0.22, 2.27, 0.13], elbowR: [-1, -0.5, -0.1], handDirR: [0.12, 1, 0.05], palmR: [0.6, 0, 0.8] },
  gasp: { ...PERCH, hips: [0.04], chest: [0.1], head: [0.08], handL: [0.022, 2.012, 0.142], handR: [-0.022, 2.026, 0.172], elbowL: [0.5, -1, 0], elbowR: [-0.5, -1, 0], handDirL: [-0.55, 0.82, -0.1], handDirR: [0.55, 0.82, -0.1], palmL: [-0.1, -0.1, -1], palmR: [0.1, -0.1, -1] }, // both hands over her mouth
  despair: { ...PERCH, hips: [0.1], chest: [0.26], head: [0.34], handL: [0.088, 2.248, 0.1], handR: [-0.088, 2.248, 0.1], elbowL: [1, 0, 0.1], elbowR: [-1, 0, 0.1], handDirL: [-0.72, 0.6, -0.3], handDirR: [0.72, 0.6, -0.3], palmL: [-0.55, -0.8, 0], palmR: [0.55, -0.8, 0] }, // hands on her head
};
const joy = (t) => { const c = (t * 1.7) % 1, air = c > 0.3 && c < 0.8 ? Math.sin(((c - 0.3) / 0.5) * Math.PI) : 0, sq = c <= 0.3 ? Math.sin((c / 0.3) * Math.PI) * 0.1 : 0, y = air * 0.16 - sq, a = Math.sin(t * 9) * 0.05; return { ...PERCH, pelvis: [0, HIP + y, -0.03], hips: [0.02 + sq], chest: [0.02 + sq * 1.4, 0, a], head: [-0.1, 0, -a], ankleL: [0.11, FOOT + air * 0.12, 0.12 - air * 0.03], ankleR: [-0.11, FOOT + air * 0.12, 0.12 - air * 0.03], handL: [0.24 + a, 2.345 + y, 0.1], handR: [-0.24 + a, 2.345 + y, 0.1], elbowL: [1, 0, -0.2], elbowR: [-1, 0, -0.2], handDirL: [0.15, 1, 0.1], handDirR: [-0.15, 1, 0.1], palmL: [0, 0, 1], palmR: [0, 0, 1], loose: true }; };
// fence posts stand every BAY radians from 0.3 past the chute: nobody leans on the rail with a post in their lap
const BAY = (2 * Math.PI - 0.6) / 42; export const clear = (a, edge = 0.5) => { const t = ((a + 5 * Math.PI - 0.3) % (2 * Math.PI)) / BAY, i = Math.floor(t); return (i + clamp(t - i, edge, 1 - edge)) * BAY + Math.PI + 0.3; };
export class Rail {
  constructor(scene, arena) { const p = arena.railSpot || { x: -3.5, z: 12.6 }, a = clear(Math.atan2(p.z, p.x)), R = (arena.FENCE || 13) + 0.125, s = { x: Math.cos(a) * R, z: Math.sin(a) * R, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; this.b = new Body(scene, new Human('woman'), s.x, s.z, s.yaw); this.reset(); }
  hands() { const [l, r] = { keen: [0.8, 0.8], fist: [0.6, 1.25], gasp: [0.12, 0.12], despair: [0.3, 0.3], joy: [0.25, 0.25] }[this.mode] || [0.55, 0.55]; this.b.h.fist('L', l); this.b.h.fist('R', r); }
  reset() { this.b.stand(); this.mode = 'calm'; this.t = 0; this.glad = 0; this.was = false; this.hands(); this.b.h.mood('worry'); this.b.pose(PERCH, 0); }
  tick(dt, { balance = 0.7, qualified = false, fallen = false, look = null, mode = null } = {}) { // mode: test pages hold a pose
    const b = this.b, h = b.h; this.t += dt; b.t += dt; if (qualified && !this.was) this.glad = 3.2; this.was = qualified; this.glad -= dt;
    const want = mode || (this.glad > 0 && !(fallen && this.glad < 2.4) ? 'joy' : fallen ? (this.mode === 'despair' || (this.mode === 'gasp' && this.t > 1.5) ? 'despair' : 'gasp') : balance < 0.32 ? 'gasp' : balance > 0.72 ? (this.mode === 'fist' && this.t > 1.3 ? 'keen' : this.mode === 'fist' || (this.mode !== 'joy' && Math.random() < dt * 0.35) ? 'fist' : this.mode === 'keen' ? 'keen' : 'calm') : 'keen');
    if (want !== this.mode && (this.t > 0.45 || fallen || want === 'joy')) { this.mode = want; this.t = 0; this.hands(); h.mood({ calm: 'calm', keen: 'worry', fist: 'happy', gasp: 'scream', despair: 'sad', joy: 'happy' }[want]); }
    const m = this.mode, s = m === 'joy' ? joy(b.t) : { ...JUNE[m] }; if (m !== 'joy') { const k = m === 'keen' ? 0.02 : 0.01; s.pelvis = [Math.sin(b.t * 1.3) * k, HIP + Math.sin(b.t * 2.1) * 0.004, -0.03]; s.hips = [s.hips[0], 0, Math.sin(b.t * 1.3) * k]; if (m === 'fist') s.handR = [-0.22, 2.28 + Math.sin(b.t * 14) * 0.07, 0.13]; if (m === 'despair') { const y = Math.sin(b.t * 3) * 0.1; s.chest = [0.26, y, 0]; s.head = [0.34, y, 0]; } }
    b.pose(s, dt, m === 'joy' ? 22 : m === 'gasp' ? 13 : 8); if (look && m !== 'despair') b.look(look, dt, m === 'gasp' ? 0.45 : 0.85); else b.eye = null;
  }
  cheer() { this.glad = 1.6; this.was = true; } // somebody bought her something
  dispose() { this.b.dispose(); }
}
