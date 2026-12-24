// node tools/slim.mjs <in folder> <out folder>   Shrinks the rigs: drops unused attributes and clips, packs normals and weights into bytes.
// All men share farmer's clips and all women share woman's (checked: identical data), so only those two files keep them.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
const [src, out] = process.argv.slice(2), KEEP = new Set(['Death', 'Idle', 'Idle_Neutral', 'Interact', 'HitRecieve', 'HitRecieve_2', 'Kick_Left', 'Kick_Right', 'Punch_Left', 'Punch_Right', 'Roll', 'Run', 'Walk', 'Wave']); mkdirSync(out, { recursive: true });
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, T = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, C = new Map(Object.entries(T).map(([k, v]) => [v, +k]));
for (const f of readdirSync(src).filter((x) => x.endsWith('.glb'))) {
  const b = readFileSync(`${src}/${f}`), dv = new DataView(b.buffer, b.byteOffset, b.length), n = dv.getUint32(12, true), j = JSON.parse(b.subarray(20, 20 + n)), base = 20 + n + 8;
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], A = T[a.componentType], k = N[a.type], el = k * A.BYTES_PER_ELEMENT, st = v.byteStride || el, o = new A(a.count * k); for (let q = 0; q < a.count; q++) { const s = b.byteOffset + base + (v.byteOffset || 0) + (a.byteOffset || 0) + q * st; o.set(new A(b.buffer.slice(s, s + el)), q * k); } return o; };
  const acc = [], views = [], parts = []; let at = 0, seen = new Map();
  const put = (arr, type, key) => { if (key && seen.has(key)) return seen.get(key); const pad = (4 - (at % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } views.push({ buffer: 0, byteOffset: at, byteLength: arr.byteLength }); parts.push(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength)); at += arr.byteLength; acc.push({ bufferView: views.length - 1, componentType: C.get(arr.constructor), type, count: arr.length / N[type] }); if (key) seen.set(key, acc.length - 1); return acc.length - 1; };
  for (const m of j.meshes) for (const p of m.primitives) {
    const A = p.attributes, w = read(A.WEIGHTS_0), nn = read(A.NORMAL), q = new Uint8Array(w.length); const top = w instanceof Float32Array ? 1 : w instanceof Uint8Array ? 255 : 65535;
    for (let i = 0; i < w.length; i += 4) { const s = (w[i] + w[i + 1] + w[i + 2] + w[i + 3]) / top || 1, v = [0, 1, 2, 3].map((k) => Math.round((w[i + k] / top / s) * 255)); v[v.indexOf(Math.max(...v))] += 255 - v.reduce((a, c) => a + c, 0); q.set(v, i); }
    p.attributes = { POSITION: put(read(A.POSITION), 'VEC3', 'p' + A.POSITION), NORMAL: put(Int8Array.from(nn, (x) => Math.round(x * 127)), 'VEC3', 'n' + A.NORMAL), JOINTS_0: put(Uint8Array.from(read(A.JOINTS_0)), 'VEC4', 'j' + A.JOINTS_0), WEIGHTS_0: put(q, 'VEC4', 'w' + A.WEIGHTS_0) };
    const ix = read(p.indices); p.indices = put(acc[p.attributes.POSITION].count < 65536 ? Uint16Array.from(ix) : ix, 'SCALAR', 'i' + p.indices); delete p.targets;
  }
  for (const s of j.skins) s.inverseBindMatrices = put(read(s.inverseBindMatrices), 'MAT4');
  const have = new Set(); j.animations = /farmer|woman/.test(f) ? j.animations.filter((a) => { const k = a.name.split('|').pop(); return KEEP.has(k) && !have.has(k) && have.add(k); }) : [];
  for (const a of j.animations) { a.channels = a.channels.filter((c) => c.target.path !== 'scale'); for (const c of a.channels) if (!c.done) { const s = a.samplers[c.sampler]; if (!s.done) { s.input = put(read(s.input), 'SCALAR', 't' + s.input); s.output = put(read(s.output), c.target.path === 'rotation' ? 'VEC4' : 'VEC3', 'o' + s.output); s.done = 1; } } a.samplers = a.samplers.map((s) => ({ input: s.input, output: s.output, interpolation: s.interpolation })); }
  j.accessors = acc; j.bufferViews = views; j.buffers = [{ byteLength: at }]; delete j.textures; delete j.images; if (!j.animations.length) delete j.animations;
  let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const bin = Buffer.concat([...parts, Buffer.alloc((4 - (at % 4)) % 4)]), h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.write('BIN\0', 4);
  writeFileSync(`${out}/${f}`, Buffer.concat([h, js, h2, bin])); console.log(f.padEnd(16), (b.length / 1024).toFixed(0).padStart(5), '->', ((28 + js.length + bin.length) / 1024).toFixed(0), 'KB');
}
