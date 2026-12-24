// How deep one part of a person sits inside another part, or inside somebody else. Bones are matched by name, places are in metres.
import * as THREE from 'three';
const A = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
export function part(h, re, no = /^$/, least = 0.5) { // world triangles that hang mostly from the bones in re
  const out = [], yes = h.m.skeleton.bones.map((b) => re.test(b.name) && !no.test(b.name)); h.root.updateMatrixWorld(true);
  for (const m of h.m.meshes) { const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (!si) continue; const on = (i) => { let w = 0; for (let q = 0; q < 4; q++) if (yes[si.getComponent(i, q)]) w += sw.getComponent(i, q); return w > least; };
    for (let i = 0; i < si.count; i += 3) if (on(i) && on(i + 1) && on(i + 2)) { const t = [0, 1, 2].map((k) => m.getVertexPosition(i + k, new THREE.Vector3()).applyMatrix4(m.matrixWorld)), n = new THREE.Vector3().crossVectors(B.subVectors(t[1], t[0]), C.subVectors(t[2], t[0])); if (n.length() > 1e-9) out.push({ t: new THREE.Triangle(...t), n: n.normalize(), c: t[0] }); } }
  return out;
}
export const spots = (T) => { const s = new Map(); for (const { t } of T) for (const v of [t.a, t.b, t.c]) s.set(v.toArray().map((x) => x.toFixed(4)).join(), v); return [...s.values()]; };
// the deepest of these points under that surface { d, p }, and how near the nearest one comes (nearest triangle decides which side)
export function deep(P, T, far = 0.1) {
  const best = { d: 0, p: null, near: 9 };
  for (const p of P) { let d = far, side = 0; for (const { t, n, c } of T) { if (Math.abs(p.y - c.y) > 0.25 || Math.abs(p.x - c.x) > 0.25 || Math.abs(p.z - c.z) > 0.25) continue; t.closestPointToPoint(p, A); const l = A.distanceTo(p), s = N.subVectors(p, A).dot(n); if (l < d - 1e-6 || (l < d + 1e-6 && Math.abs(s) > Math.abs(side))) { d = l; side = s; } }
    if (d < far) { best.near = Math.min(best.near, side < 0 ? -d : d); if (side < 0 && d > best.d) { best.d = d; best.p = p; } } }
  return best;
}
export const flex = (h, s) => { const P = h.points; return Math.round(P[`wrist${s}`].clone().sub(P[`elbow${s}`]).angleTo(h.limb[s].hd) * 57.3); };
