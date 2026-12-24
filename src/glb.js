// Tiny .glb reader for the untextured rigged models in /models, and a driver that poses them.
// ponytail: only what these files use (no textures, no morphs, one skin layout). Use three's GLTFLoader if models get fancier.
import * as THREE from 'three';

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function parseGLB(buffer) {
  const dv = new DataView(buffer);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen)));
  const bin = 20 + jsonLen + 8;
  const read = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = TYPES[a.componentType], n = SIZE[a.type];
    const start = bin + (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || 0, el = n * T.BYTES_PER_ELEMENT;
    if (!stride || stride === el) return new T(buffer.slice(start, start + a.count * el));
    const out = new T(a.count * n);
    for (let k = 0; k < a.count; k++) out.set(new T(buffer.slice(start + k * stride, start + k * stride + el)), k * n);
    return out;
  };
  return { json, read };
}

// opts.color(materialName, color) may repaint; opts.skip(meshName) drops a part.
const CLIPS = {};
export function buildModel({ json, read, lady }, opts = {}) {
  const nodes = json.nodes.map((n) => {
    const o = json.skins.some((s) => s.joints.includes(json.nodes.indexOf(n))) ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name || '';
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => (n.children || []).forEach((c) => nodes[i].add(nodes[c])));
  const root = new THREE.Group();
  json.scenes[json.scene || 0].nodes.forEach((i) => root.add(nodes[i]));
  root.scale.setScalar(opts.scale || 1);
  root.updateMatrixWorld(true);

  const paint = (m) => {
    const c = new THREE.Color().fromArray(m.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1]);
    const mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0, flatShading: true, name: m.name });
    opts.color?.(m.name, mat);
    return mat;
  };
  const mats = (json.materials || []).map(paint);
  let skeleton = null;
  const meshes = [];
  json.nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    const def = json.meshes[n.mesh], skin = json.skins[n.skin];
    if (!skeleton) {
      const ibm = read(skin.inverseBindMatrices);
      skeleton = new THREE.Skeleton(skin.joints.map((j) => nodes[j]), skin.joints.map((_, k) => new THREE.Matrix4().fromArray(ibm, k * 16)));
    }
    if (opts.skip?.(def.name)) return;
    addParts(def, read, mats, nodes[i]);
  });
  function addParts(def, read, mats, parent) {
    for (const p of def.primitives) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(read(p.attributes.POSITION), 3));
      g.setAttribute('normal', (() => { const n = read(p.attributes.NORMAL); return new THREE.BufferAttribute(n, 3, n instanceof Int8Array); })());
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(read(p.attributes.JOINTS_0)), 4));
      const w = read(p.attributes.WEIGHTS_0);
      g.setAttribute('skinWeight', new THREE.BufferAttribute(w instanceof Float32Array ? w : Float32Array.from(w, (x) => x / (w instanceof Uint8Array ? 255 : 65535)), 4));
      g.setIndex(new THREE.BufferAttribute(read(p.indices), 1));
      const mesh = new THREE.SkinnedMesh(g, mats[p.material]);
      mesh.name = def.name; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      parent.add(mesh);
      meshes.push(mesh);
    }
  }
  // Borrow parts from another model on the same skeleton (one hero head on every outfit).
  if (opts.graft) {
    const { src, take } = opts.graft, order = src.json.skins[0].joints.map((j) => src.json.nodes[j].name).join();
    if (order !== skeleton.bones.map((b) => b.name).join()) throw new Error('graft: different skeleton');
    const gm = src.json.materials.map((m) => paint(m));
    src.json.meshes.filter((m) => take(m.name)).forEach((m) => addParts(m, src.read, gm, meshes[0].parent));
  }
  root.updateMatrixWorld(true);
  meshes.forEach((m) => m.bind(skeleton, new THREE.Matrix4()));

  // Rest pose in metres, straight from the bind matrices. Same frame for every model: feet at 0.
  const bones = {}, rest = {}, arm = meshes[0].parent.matrixWorld;
  skeleton.bones.forEach((b, k) => {
    bones[b.name] = b;
    const m = new THREE.Matrix4().multiplyMatrices(arm, skeleton.boneInverses[k].clone().invert());
    const r = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
    m.decompose(r.p, r.q, r.s);
    rest[b.name] = r;
  });
  const clips = {};
  // only farmer and woman carry clips; every other rig on that skeleton borrows them, matched by bone name
  const lib = json.animations?.length || !json.nodes.some((n) => n.name === 'Abdomen') ? { json, read } : CLIPS[lady ? 'woman' : 'man'] || { json, read }, named = Object.fromEntries(json.nodes.map((n, i) => [n.name, nodes[i]]));
  for (const a of lib.json.animations || []) {
    const name = a.name.split('|').pop();
    if (clips[name] || (opts.clips && !opts.clips.includes(name))) continue;
    clips[name] = new THREE.AnimationClip(name, -1, a.channels.filter((c) => c.target.path !== 'scale').map((c) => {
      const s = a.samplers[c.sampler], rot = c.target.path === 'rotation';
      return new (rot ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(
        named[lib.json.nodes[c.target.node].name].uuid + (rot ? '.quaternion' : '.position'), lib.read(s.input), lib.read(s.output));
    }));
  }
  return { root, bones, rest, meshes, clips, mats, skeleton, mixer: new THREE.AnimationMixer(root) };
}

export async function loadGLB(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const g = parseGLB(await r.arrayBuffer()); g.lady = /woman|lady/.test(url); if (g.json.animations?.length && !/bull/.test(url)) CLIPS[g.lady ? 'woman' : 'man'] = g;
  return g;
}

// ---- posing ----
const _m = new THREE.Matrix4(), _p = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export function basis(dir, pole, out = new THREE.Matrix4()) {
  _a.copy(dir).normalize();
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a));
  if (_b.lengthSq() < 1e-8) _b.set(_a.y, -_a.x, 0.01);
  _b.normalize(); _c.crossVectors(_a, _b);
  return out.makeBasis(_a, _b, _c);
}

// Put a bone at a world position and turn it so its rest direction/pole line up with new ones.
export class Driver {
  constructor(model) { this.m = model; this.ref = {}; }
  // dir0 and pole0 are measured on the rest pose, so left and right can never be mixed up
  define(name, dir0, pole0) { this.ref[name] = new THREE.Quaternion().setFromRotationMatrix(basis(dir0, pole0)).invert().multiply(this.m.rest[name].q); }
  aim(name, pos, dir, pole) {
    _q.setFromRotationMatrix(basis(dir, pole, _m)).multiply(this.ref[name]);
    this.put(name, pos, _q);
  }
  put(name, pos, quat) {
    const b = this.m.bones[name];
    b.parent.updateWorldMatrix(true, false);
    _p.copy(b.parent.matrixWorld).invert();
    _s.copy(this.m.rest[name].s);
    _m.compose(pos, quat, _s).premultiply(_p);
    _m.decompose(b.position, b.quaternion, _s);
    b.updateMatrix(); b.updateWorldMatrix(false, false);
  }
}

// Two-bone reach. The joint always bends toward `pole`, so elbows and knees cannot fold backwards.
export function reach(root, target, l1, l2, pole, midOut, endOut) {
  const d = _a.subVectors(target, root); let len = d.length();
  const max = (l1 + l2) * 0.995, min = Math.abs(l1 - l2) + 0.02;
  d.normalize(); len = Math.min(max, Math.max(min, len));
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  midOut.copy(root).addScaledVector(d, x).addScaledVector(_b, h);
  endOut.copy(root).addScaledVector(d, len);
}
