// Pose sheets used by the people test pages: the ones scenes.js uses, plus a few awkward ones.
import * as THREE from 'three';
import { bump } from '../src/sim.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
export function rig(h, b, s) {
  const yaw = Q().setFromAxisAngle(V(0, 1, 0), b.yaw), W = (a) => V(...a).applyQuaternion(yaw).add(V(b.x, b.y || 0, b.z)), rot = ([p = 0, y = 0, r = 0] = []) => yaw.clone().multiply(Q().setFromEuler(new THREE.Euler(p, y, r, 'YXZ'))), D = (a) => V(...a).normalize().applyQuaternion(yaw);
  const j = { pelvis: W(s.pelvis), pelvisQ: rot(s.hips), chestQ: rot(s.chest), headQ: rot(s.head) };
  for (const n of ['handL', 'handR', 'ankleL', 'ankleR']) j[n] = W(s[n]); for (const n of ['elbowL', 'elbowR', 'kneeL', 'kneeR', 'handDirL', 'handDirR', 'palmL', 'palmR']) if (s[n]) j[n] = D(s[n]); for (const n of ['footL', 'footR']) if (s[n]) j[n] = rot(s[n]);
  return j;
}
const C = (h) => h.crotch.y;
const joyF = (hug) => (h, t) => {
  const c = (t * 1.5) % 1, air = c > 0.32 && c < 0.8 ? Math.sin(((c - 0.32) / 0.48) * Math.PI) : 0, squat = 0.13 * bump(c, 0.08, 0.38) + 0.12 * bump(c, 0.76, 1), y = air * 0.27 - squat, pump = air * 0.42, sw = Math.sin(t * 5) * 0.04, k = air * 0.2;
  const s = { pelvis: [sw, C(h) + y, 0], hips: [0.1 + squat, 0, sw], chest: [0.08 + squat * 1.5 - air * 0.1, sw * 2, -sw], head: [-0.18 + squat, 0, Math.sin(t * 3) * 0.14], ankleL: [0.11, 0.075 + air * 0.27 + k, -k * 1.2], ankleR: [-0.11, 0.075 + air * 0.27 + k * 0.7, -k * 0.7], footL: [k * 3], footR: [k * 2.4],
    handL: [0.21, 1.18 + y + pump, 0.27 - air * 0.12], handR: [-0.21, 1.18 + y + pump, 0.27 - air * 0.12], elbowL: [0.8, -0.6, -0.1], elbowR: [-0.8, -0.6, -0.1], handDirL: [-0.15, 1, 0.1], handDirR: [0.15, 1, 0.1] };
  if (hug) Object.assign(s, { handL: [0.0, 0.93 + y, 0.4], handR: [-0.02, 1.08 + y, 0.41], elbowL: [1, -0.4, -0.1], elbowR: [-1, -0.4, -0.1], handDirL: [-1, 0, 0.12], handDirR: [1, 0, 0.12], palmL: [0, 0, -1], palmR: [0, 0, -1] });
  return s;
};
const sit = (slump, look) => (h, t) => ({ pelvis: [0, 0.47, 0], hips: [-0.12], chest: [slump + Math.sin(t * 1.4) * 0.015, look * 0.3], head: [slump * 0.9, look, Math.sin(t * 0.7) * 0.03], ankleL: [0.17, 0.075, 0.44], ankleR: [-0.17, 0.075, 0.36], kneeL: [0.25, 0.7, 0.7], kneeR: [-0.25, 0.7, 0.7], footL: [0, 0.25], footR: [0, -0.25], handL: [0.15, 0.62, 0.44], handR: [-0.15, 0.62, 0.4], elbowL: [0.9, -0.1, -0.4], elbowR: [-0.9, -0.1, -0.4], handDirL: [-0.3, -0.5, 0.8], handDirR: [0.3, -0.5, 0.8] });
export const SHEETS = {
  joy: joyF(false), hug: joyF(true), sit: sit(0.35, 0), sit2: sit(0.16, -0.55),
  kneel: (h, t) => ({ pelvis: [0, 0.33, 0], hips: [0.25], chest: [0.42 + Math.sin(t * 7) * 0.02], head: [0.5, 0, Math.sin(t * 2.2) * 0.1], ankleL: [0.11, 0.08, -0.34], ankleR: [-0.11, 0.08, -0.34], kneeL: [0.2, -0.45, 1], kneeR: [-0.2, -0.45, 1], footL: [1.35], footR: [1.35], handL: [0.14, 0.52 + Math.sin(t * 9) * 0.02, 0.56], handR: [-0.14, 0.5 + Math.sin(t * 9 + 1) * 0.02, 0.58], elbowL: [0.9, -0.2, -0.4], elbowR: [-0.9, -0.2, -0.4] }),
  stand: (h, t) => ({ pelvis: [0, C(h), 0], ankleL: [0.1, 0.075, 0], ankleR: [-0.1, 0.075, 0], handL: [0.26, 0.86, 0.1], handR: [-0.26, 0.86, 0.1] }),
  tpose: (h) => ({ pelvis: [0, C(h), 0], ankleL: [0.1, 0.075, 0], ankleR: [-0.1, 0.075, 0], handL: [0.8, h.m.rest['UpperArm.L'].p.y, 0.02], handR: [-0.8, h.m.rest['UpperArm.L'].p.y, 0.02] }),
  reach: (h) => ({ pelvis: [0, C(h), 0], ankleL: [0.1, 0.075, 0], ankleR: [-0.1, 0.075, 0], handL: [0.15, 1.3, 0.5], handR: [-0.35, 1.75, 0.15] }),
  // everything wrong on purpose: impossible hands, elbows aimed inwards, knees backwards
  bad: (h) => ({ pelvis: [0, C(h), 0], ankleL: [0.1, 0.075, 0], ankleR: [-0.1, 0.075, 0], handL: [0.2, 1.1, 0.35], handR: [-0.3, 1.5, 0.3], handDirL: [0, 0, -1], handDirR: [0, -1, -0.2], palmL: [0, 1, 0], palmR: [-1, 0, 0], elbowL: [-1, 1, 0], elbowR: [1, 1, 0.2], kneeL: [0, 0, -1], kneeR: [0.5, 0, -1] }),
};
