// Dry Spit county fairground: arena, fence, stands, chute, buildings, land, sky, dust. One low warm sun, behind and right of the chute.
import * as THREE from 'three';
import { rng } from './sim.js';
import { surface, contact, tile } from './materials.js';
export { unicorn } from './toys.js';
export const PAL = { dirt: '#b98b5e', cream: '#f3e2c0', red: '#a63d2f', denim: '#3e5c76', sage: '#7c8b5a', mustard: '#e0a93b', ink: '#2b1d16', wood: '#8a6442', pale: '#c7a57a' };
const FENCE = 13, SUN = new THREE.Vector3(-0.745, 0.44, 0.502).normalize(), HAZE = '#e4b89c', PI = Math.PI;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4();
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const canvas = (w, h = w, o) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', o)]; };
const noise = (seed) => { const g = rng(seed), t = Float32Array.from({ length: 4096 }, () => g()), q = (i, j) => t[((i & 63) << 6) | (j & 63)]; return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); return lerp(lerp(q(i, j), q(i + 1, j), f), lerp(q(i, j + 1), q(i + 1, j + 1), f), h); }; };
const n1 = noise(5), n2 = noise(8), n3 = noise(13);
export const at = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => M4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(sx, sy, sz));
const turn = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s));
export function instanced(geo, material, list, cast = false) { // list of [matrix, color?]
  const m = new THREE.InstancedMesh(geo, material, list.length), c = new THREE.Color(); list.forEach(([x, k], i) => { m.setMatrixAt(i, x); if (k) m.setColorAt(i, c.set(k)); }); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; return m;
}

// ---------- hand painted signs ----------
const FONT = 'Rockwell, "Roboto Slab", "Rockwell Nova", Georgia, serif';
function paint(g, W, H, lines, { bg = PAL.cream, fg = PAL.ink, border = PAL.red, seed = 3, boards = 3, bare = false } = {}) { // sizes are for a sign 1024 wide
  const s = W / 1024, r = rng(seed * 77 + 5);
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  if (!bare) {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '255,255,255' : '120,70,30'},.05)`; g.fillRect(r() * W - 100 * s, r() * H, W * (0.3 + r() * 0.5), (14 + r() * 40) * s); }
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,36,20' : '255,240,210'},${0.13 * r()})`; g.fillRect(r() * W, r() * H, (60 + r() * 300) * s, Math.max(1, 2 * s)); }
    if (border) { g.strokeStyle = border; g.lineWidth = 17 * s; g.strokeRect(24 * s, 24 * s, W - 48 * s, H - 48 * s); g.lineWidth = 4 * s; g.strokeRect(43 * s, 43 * s, W - 86 * s, H - 86 * s); }
  }
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const top = lines[0][1] * 0.2 * s, span = lines.reduce((a, l) => a + l[1], 0) * 1.12 * s - top - lines.at(-1)[1] * 0.24 * s, fit = Math.min(1, (H - (border && !bare ? 112 : 24) * s) / span); let y = H / 2 - (span / 2 + top) * fit; // lettering stays inside the border
  for (const [txt, full, col, soft] of lines) {
    const size = full * fit; let f = size * s; const face = () => (g.font = `${soft ? 'italic 700' : '900'} ${f}px ${soft ? 'Georgia, serif' : FONT}`), max = W - 130 * s; face(); while (g.measureText(txt).width > max && f > 8) { f *= 0.95; face(); }
    y += size * s * 0.56; let x = (W - g.measureText(txt).width) / 2;
    for (const ch of txt) { const w = g.measureText(ch).width; g.save(); g.translate(x + w / 2, y + (r() - 0.5) * f * 0.035); g.rotate((r() - 0.5) * 0.035); if (!soft && !bare) { g.fillStyle = 'rgba(43,29,22,.32)'; g.fillText(ch, -w / 2 + f * 0.035, f * 0.045); } g.fillStyle = g.strokeStyle = col || fg; g.lineWidth = f * 0.018; g.fillText(ch, -w / 2, 0); g.strokeText(ch, -w / 2, 0); g.restore(); x += w; }
    y += size * s * 0.56;
  }
  // wear: flaked paint, plank joints, dust along the bottom, rust under the nails
  if (bare) g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 46; i++) { let x = r() * W, yy = r() < 0.5 ? (r() < 0.5 ? r() * 0.12 : 1 - r() * 0.14) * H : r() * H; const k = (0.3 + r() * r() * 1.5) * s; g.fillStyle = bare ? '#000' : ['#8b6846', '#7a5a3c', '#9a7a55'][i % 3]; g.beginPath(); for (let q = 0; q < 7; q++) { g.lineTo(x + (r() - 0.2) * 34 * k, yy + (r() - 0.5) * 9 * k); x += 9 * k; } g.fill(); }
  if (!bare) {
    for (let i = 1; i < boards; i++) { const yy = (H * i) / boards + (r() - 0.5) * 6 * s; g.fillStyle = 'rgba(45,26,14,.7)'; g.fillRect(0, yy, W, 4.5 * s); g.fillStyle = 'rgba(255,244,220,.25)'; g.fillRect(0, yy + 5 * s, W, 3 * s); }
    const d = g.createLinearGradient(0, H * 0.6, 0, H); d.addColorStop(0, 'rgba(160,112,70,0)'); d.addColorStop(1, 'rgba(160,112,70,.42)'); g.fillStyle = d; g.fillRect(0, 0, W, H);
    for (const x of [16, 1008]) for (let i = 0; i < boards; i++) { const yy = (H * (i + 0.5)) / boards; g.fillStyle = 'rgba(120,60,25,.35)'; g.fillRect(x * s - 3 * s, yy, 6 * s, 40 * s); g.fillStyle = '#4a3426'; g.beginPath(); g.arc(x * s, yy, 7 * s, 0, 7); g.fill(); }
  }
  g.restore();
}
const tex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, o); };
export function sign(lines, w, h, o = {}) {
  const [c, g] = canvas(1024, Math.round((1024 * h) / w)); paint(g, c.width, c.height, lines, { seed: lines[0]?.[0].length || 1, ...o });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.9 }));
}

// ---------- sky: a gradient, the sun, and clouds painted once with the light on the sun's side ----------
const cloudT = {};
function clouds(sun) {
  const key = sun.map((x) => x.toFixed(2)).join(); if (cloudT[key]) return cloudT[key];
  const W = 4096, H = 1024, [c, g] = canvas(W, H), r = rng(41), su = (Math.atan2(sun[2], sun[0]) / (2 * PI) + 0.5) * W, sv = H * (1 - Math.asin(sun[1] / Math.hypot(...sun)) / 1.25);
  const soft = (q, x, y, R, col, a, hard = 0.3, sq = 1) => { q.save(); q.translate(x, y); q.scale(1, sq); const k = q.createRadialGradient(0, 0, R * hard, 0, 0, R); k.addColorStop(0, `rgba(${col},${a})`); k.addColorStop(1, `rgba(${col},0)`); q.fillStyle = k; q.fillRect(-R, -R, 2 * R, 2 * R); q.restore(); };
  const stamp = (t, x, y) => { for (const o of [-W, 0, W]) if (x + o < W && x + o + t.width > 0) g.drawImage(t, x + o, y); };
  // a cloud is a heap of puffs cut out as one shape, washed with light from the sun's side, then modelled with soft lumps
  const cumulus = (cx, cy, w, h) => {
    const P = 50, [t, q] = canvas(Math.ceil(w * 2 + P * 2), Math.ceil(h * 1.6 + P * 2)), by = t.height - P, mx = t.width / 2, B = [], peaks = Array.from({ length: 3 + Math.floor(r() * 4) }, () => [(r() * 2 - 1) * 0.6, 0.35 + r() * 0.6, 0.16 + r() * 0.22]); peaks[0][0] *= 0.4; peaks[0][1] = 1;
    const env = (u) => Math.max(...peaks.map(([p, a, s]) => a * Math.exp(-(((u - p) / s) ** 2)))) * Math.sqrt(Math.max(0, 1 - u * u)); let dx = su - cx; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W; const L = Math.hypot(dx, sv - cy) || 1, near = clamp(1 - L / 1300), lx = clamp(dx / L, -0.8, 0.8);
    for (let i = 0; i < 260; i++) { const u = (r() * 2 - 1) * (0.55 + r() * 0.45), e = env(u) * h; if (e < h * 0.05) continue; const v = Math.sqrt(r()), R = (0.05 + 0.13 * r() * r()) * h * (1.35 - v * 0.75) + e * 0.1 + 4; B.push([mx + u * w, by - R * 0.55 - v * Math.max(0, e - R * 0.5), R]); }
    for (const [x, y, R] of B) soft(q, x, y, R, '255,255,255', 0.75, 0.45);
    q.globalCompositeOperation = 'source-atop'; const G = q.createLinearGradient(mx + lx * w * 0.5, by - h * 1.05, mx - lx * w * 0.35, by); G.addColorStop(0, near > 0.45 ? '#fff0cf' : '#fdf0dc'); G.addColorStop(0.45, near > 0.45 ? '#ffdcae' : '#f8dcc0'); G.addColorStop(0.8, '#e3b7a6'); G.addColorStop(1, '#cfa39d'); q.fillStyle = G; q.fillRect(0, 0, t.width, t.height);
    B.sort((a, b) => a[1] - b[1]); for (const [x, y, R] of B) { soft(q, x - lx * R * 0.4, y + R * 0.65, R * 1.15, '206,152,148', 0.1, 0); soft(q, x + lx * R * 0.3, y - R * 0.3, R * 0.9, '255,244,224', 0.2, 0); }
    q.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 30; i++) soft(q, mx + (r() * 2 - 1) * w, by + 6 + r() * 8, h * 0.1 + r() * 16, '0,0,0', 0.5, 0, 0.5); // ragged flat base
    stamp(t, cx - mx, cy - by);
  };
  const wisps = (n, y0, y1, len, thick, a) => { for (let i = 0; i < n; i++) { const [t, q] = canvas(len * 2, 160), k = 26 + r() * 20, bend = (r() - 0.5) * 60; for (let j = 0; j < k; j++) { const u = j / k; soft(q, len * 0.2 + u * len * 1.6, 80 + Math.sin(u * 3) * bend * 0.6 + (r() - 0.5) * 22, thick * (0.5 + r()) * (1 - Math.abs(u - 0.5)), r() < 0.6 ? '255,232,204' : '240,188,172', a, 0, 0.22); } stamp(t, r() * W - len, H * lerp(y0, y1, r())); } };
  wisps(34, -0.02, 0.5, 330, 90, 0.2); wisps(26, 0.62, 0.86, 260, 60, 0.26);
  for (let i = 0; i < 22; i++) cumulus(((i + r() * 0.8) / 22) * W, H * (0.9 + r() * 0.05), 90 + r() * 150, 40 + r() * 60);
  for (let i = 0; i < 11; i++) cumulus(((i + 0.15 + r() * 0.6) / 11) * W, H * (0.58 + r() * 0.22), 150 + r() * 190, 90 + r() * 120);
  { const m = 40, [c2, q] = canvas(W + 2 * m, H); for (const o of [-W, 0, W]) q.drawImage(c, m + o, 0); g.clearRect(0, 0, W, H); g.filter = 'blur(2.6px)'; g.drawImage(c2, -m, 0); g.filter = 'none'; } // as soft as the rest of the distance
  return (cloudT[key] = tex(c, { wrapS: THREE.RepeatWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter, anisotropy: 1 }));
}
export function sky(scene, { top = '#4f8fc2', mid = '#f6d9ae', low = HAZE, sun = SUN.toArray(), cloud = 1 } = {}) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) }, s: { value: V(...sun).normalize() }, t: { value: clouds(sun) }, k: { value: cloud } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `varying vec3 d;uniform vec3 a,b,c,s;uniform sampler2D t;uniform float k;
    void main(){vec3 v=normalize(d);float h=max(v.y,0.),g=max(dot(v,s),0.),el=asin(clamp(v.y,-1.,1.));
    vec3 q=mix(c,b,smoothstep(.0,.09,h));q=mix(q,mix(a,vec3(.62,.72,.8),.45),smoothstep(.06,.24,h)*(1.-.7*pow(g,4.))*.8);q=mix(q,a,smoothstep(.16,.62,h)*(1.-.4*pow(g,3.)));
    q+=vec3(1.,.66,.32)*(pow(g,5.)*.16+pow(g,40.)*.3);q+=vec3(1.,.86,.6)*(smoothstep(.9986,.9992,g)*3.+pow(g,900.)*.7);
    vec4 w=texture2D(t,vec2(atan(v.z,v.x)/6.2831853+.5,el/1.25));float n=w.a*k*(1.-smoothstep(1.,1.24,el));
    vec3 cl=w.rgb*(1.+pow(g,8.)*.4);cl=mix(c*1.05,cl,smoothstep(.0,.16,h)*.8+.2);q=mix(q,cl,n*.94);gl_FragColor=vec4(q,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o); return o; // drawn last, only where nothing else is
}
export function lights(scene, dir = [-9, 7.5, 6], size = 7, { map = 2048, area = 0 } = {}) {
  const sun = new THREE.DirectionalLight('#ffd8a6', 4.2), sh = sun.shadow, D = V(...dir); sun.castShadow = true; sh.bias = -0.0003; sh.normalBias = 0.012; sh.radius = 2.4;
  if (area) { // one fixed map over the whole arena, so nothing swims when the bull moves. The box is flat because the sun is low.
    D.setLength(46); sh.mapSize.set(map, Math.round(map * 0.625)); Object.assign(sh.camera, { left: -area, right: area, top: area * 0.6, bottom: -area * 0.5, near: 12, far: 84 }); sh.bias = -0.00016;
  } else { sh.mapSize.set(map, map); Object.assign(sh.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 40 }); }
  const hemi = new THREE.HemisphereLight('#b9d2f0', '#b98d66', 1.85), bounce = new THREE.DirectionalLight('#ffa873', 1.0); bounce.position.set(8, 3.5, -3);
  sun.userData.dir = D; scene.add(sun, sun.target, hemi, bounce);
  sun.follow = (p) => { sun.target.position.copy(area ? sun.target.position : p); sun.position.copy(sun.target.position).add(D); };
  sun.follow(V()); return sun;
}

// ---------- the kit: every board, pipe, rope and sheet is merged into one mesh per material ----------
// Pieces keep their own local metres (aDP, aDN), so grain follows each board however it is turned. aDN.w = how much the wind moves it. color.a = soft shade.
const _a = V(), _x = V(), _y = V(), _z = V(), _p = V(), _q = V(), _c = new THREE.Color();
class Kit {
  constructor(seed = 3, ground = true) { this.m = M4(); this.b = {}; this.r = rng(seed); this.ground = ground; this.base = 0; this.vary = 0.2; }
  on(m, fn) { const o = this.m; this.m = o.clone().multiply(m); fn(this); this.m = o; return this; }
  buf(k) { return (this.b[k] ??= { p: [], n: [], c: [], d: [], e: [], i: [], k: 0 }); }
  tint(color, vary = this.vary) { const c = _c.set(color), k = 1 + (this.r() - 0.5) * vary * 2; return [c.r * k, c.g * (k + (this.r() - 0.5) * vary * 0.12), c.b * (k + (this.r() - 0.5) * vary * 0.25)]; }
  v(b, p, n, c, shade, dx, dy, dz, ex, ey, ez, wind = 0) {
    _p.copy(p).applyMatrix4(this.m); _q.copy(n).transformDirection(this.m); if (this.ground) shade *= clamp(0.6 + (_p.y - this.base) * 0.8, 0.6, 1);
    b.p.push(_p.x, _p.y, _p.z); b.n.push(_q.x * 127, _q.y * 127, _q.z * 127, 0); b.c.push(c[0] * 65535, c[1] * 65535, c[2] * 65535, shade * 65535); b.d.push(dx, dy, dz); b.e.push(ex * 127, ey * 127, ez * 127, wind * 127); return b.k++;
  }
  // a straight piece from a to b. w = across, h = up (standing pieces: w along x, h along z).
  bar(kind, color, a, b, w, h, { n = 0, bev = 0.12, seg = 1, sag = 0, bow = 0, taper = 1, roll = 0, cap = 3, up, shade = 1, shades, vary } = {}) {
    const B = this.buf(kind), c = this.tint(color, vary), A = _a.fromArray(a), X = _x.fromArray(b).sub(A), L = X.length(); X.divideScalar(L);
    const Y = up ? _y.fromArray(up) : _y.set(0, 1, 0); if (Math.abs(X.dot(Y)) > 0.95) Y.set(0, 0, 1); const Z = _z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X);
    if (roll) { const s = Math.sin(roll), q = Math.cos(roll), y = Y.clone(); Y.multiplyScalar(q).addScaledVector(Z, s); Z.multiplyScalar(q).addScaledVector(y, -s); }
    const H = h / 2, W = w / 2, e = n ? 0 : bev * Math.min(h, w), S = n ? Array.from({ length: n }, (_, i) => { const t = (i / n) * PI * 2, q = Math.cos(t), s = Math.sin(t); return [q * H, s * W, q, s]; }) : [[H, e - W, 1, 0], [H, W - e, 1, 0], [H - e, W, 0, 1], [e - H, W, 0, 1], [-H, W - e, -1, 0], [-H, e - W, -1, 0], [e - H, -W, 0, -1], [H - e, -W, 0, -1]];
    const N = S.length, o = this.r() * 7, o2 = this.r() * 7, base = B.k, p = V(), nn = V(), put = (t, j, k, end) => { const [y, z, ny, nz] = S[j], s = 1 + (taper - 1) * t, u = 4 * t * (1 - t), yy = y * s - sag * u, zz = z * s + bow * u; p.copy(A).addScaledVector(X, L * t).addScaledVector(Y, yy).addScaledVector(Z, zz); if (end) nn.copy(X).multiplyScalar(end); else nn.copy(Y).multiplyScalar(ny).addScaledVector(Z, nz); return this.v(B, p, nn, c, k, L * t + o, y + o2, z + o2 * 1.7, end || 0, end ? 0 : ny, end ? 0 : nz); };
    for (let i = 0; i <= seg; i++) for (let j = 0; j < N; j++) put(i / seg, j, shades ? lerp(shades[0], shades[1], i / seg) : shade);
    for (let i = 0; i < seg; i++) for (let j = 0; j < N; j++) { if (!n && !e && j % 2) continue; const q = (j + 1) % N, m = base + i * N; B.i.push(m + j, m + q, m + N + j, m + q, m + N + q, m + N + j); }
    for (const [bit, t, end] of [[1, 0, -1], [2, 1, 1]]) if (cap & bit) { const m = B.k, E = n || e ? S.map((_, j) => j) : [0, 1, 4, 5]; for (const j of E) put(t, j, (shades ? shades[t] : shade) * 0.86, end); for (let j = 1; j < E.length - 1; j++) end > 0 ? B.i.push(m, m + j, m + j + 1) : B.i.push(m, m + j + 1, m + j); }
    return this;
  }
  pole(kind, color, a, b, r0, r1 = r0, o = {}) { return this.bar(kind, color, a, b, r0 * 2, r0 * 2, { n: 7, taper: r1 / r0, ...o }); }
  // a box by centre and size, laid along its longest side
  box(kind, color, x, y, z, w, h, d, o = {}) { return w >= h && w >= d ? this.bar(kind, color, [x - w / 2, y, z], [x + w / 2, y, z], d, h, o) : h >= d ? this.bar(kind, color, [x, y - h / 2, z], [x, y + h / 2, z], w, d, o) : this.bar(kind, color, [x, y, z - d / 2], [x, y, z + d / 2], w, h, o); }
  tube(kind, color, pts, r, n = 5, { vary, shade = 1 } = {}) { // rope, wire, bent pipe
    const B = this.buf(kind), c = this.tint(color, vary), base = B.k, T = V(), U = V(0, 1, 0), S = V(), p = V(), nn = V(); let arc = this.r() * 3;
    pts.forEach((q, i) => { T.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize(); if (Math.abs(T.dot(U)) > 0.93) U.set(1, 0, 0.2); S.crossVectors(T, U).normalize(); U.crossVectors(S, T).normalize(); if (i) arc += q.distanceTo(pts[i - 1]); const R = typeof r === 'function' ? r(i / (pts.length - 1)) : r; for (let j = 0; j < n; j++) { const t = (j / n) * PI * 2; nn.copy(U).multiplyScalar(Math.cos(t)).addScaledVector(S, Math.sin(t)); p.copy(q).addScaledVector(nn, R); this.v(B, p, nn, c, shade, arc, t * R, 0, 0, 0, 1); } });
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) { const q = (j + 1) % n, m = base + i * n; B.i.push(m + j, m + q, m + n + j, m + q, m + n + q, m + n + j); } return this;
  }
  // a sheet of n x m cells. P(u, v) -> Vector3, C(i, j) -> colour or null for a hole, D(u, v) -> [metres along the grain, metres across], W(u, v) wind
  grid(kind, n, m, P, C, D, { flip = false, W, shade = () => 1, vary = 0.05 } = {}) {
    const B = this.buf(kind), e1 = V(), e2 = V();
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const col = C(i, j); if (!col) continue; const c = this.tint(col, vary), q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / n, b / m]), p = q.map(([u, v]) => P(u, v)); e1.copy(p[2]).sub(p[0]); e2.copy(p[3]).sub(p[1]); const nn = e1.cross(e2).normalize(); if (flip) nn.negate(); const k = p.map((x, h) => { const [a, b] = D(...q[h]); return this.v(B, x, nn, c, shade(...q[h]), a, b, 0, 0, 0, 1, W ? W(...q[h]) : 0); }); flip ? B.i.push(k[0], k[2], k[1], k[0], k[3], k[2]) : B.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
    return this;
  }
  // turned shape: profile [[radius, y], ...] from the bottom up
  lathe(kind, color, prof, n = 12, { skew = 0, jag = 0, vary, grain = 0, shade } = {}) { const f = typeof color === 'function' ? color : () => color, m = prof.length - 1; let len = 0; const L = prof.map((p, i) => (len += i ? Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0)), J = Array.from({ length: n }, () => (this.r() - 0.5) * jag); return this.grid(kind, n, m, (u, v) => { const i = Math.round(v * m), t = u * PI * 2 + skew, k = J[Math.round(u * n) % n]; return V(Math.sin(t) * prof[i][0] * (1 + k), prof[i][1], Math.cos(t) * prof[i][0] * (1 + k)); }, f, (u, v) => { const a = u * PI * 2 * Math.max(...prof.map((p) => p[0])), b = L[Math.round(v * m)]; return grain ? [b, a] : [a, b]; }, { vary, shade }); }
  geo(kind, color, g, { shade = 1, vary, wind = 0 } = {}) { const B = this.buf(kind), P = g.attributes.position, N = g.attributes.normal, c = this.tint(color, vary), m = B.k, o = this.r() * 5, p = V(), n = V(); for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); this.v(B, p, n, c, typeof shade === 'function' ? shade(p) : shade, p.x + o, p.y + o, p.z + o, n.x, n.y, n.z, wind); } if (g.index) for (const i of g.index.array) B.i.push(m + i); else for (let i = 0; i < P.count; i++) B.i.push(m + i); return this; }
  // a flat outline [[x, y], ...] pushed from z0 to z1
  prism(kind, color, pts, z0, z1, { shade = 1, vary } = {}) {
    let O = pts.map(([x, y]) => new THREE.Vector2(x, y)); if (THREE.ShapeUtils.area(O) < 0) O = O.reverse();
    const B = this.buf(kind), c = this.tint(color, vary), T = THREE.ShapeUtils.triangulateShape(O, []);
    for (const [z, s] of [[z0, -1], [z1, 1]]) { const m = B.k; O.forEach((q) => this.v(B, V(q.x, q.y, z), V(0, 0, s), c, shade, q.x, q.y, z, 0, 0, s)); for (const [a, b, d] of T) s > 0 ? B.i.push(m + a, m + b, m + d) : B.i.push(m + a, m + d, m + b); }
    O.forEach((q, i) => { const w = O[(i + 1) % O.length], l = q.distanceTo(w) || 1, n = V((w.y - q.y) / l, (q.x - w.x) / l, 0), m = B.k; for (const [a, z] of [[q, z0], [w, z0], [w, z1], [q, z1]]) this.v(B, V(a.x, a.y, z), n, c, shade, a.x, a.y, z, n.x, n.y, 0); B.i.push(m, m + 1, m + 2, m, m + 2, m + 3); });
    return this;
  }
  bolt(x, y, z, nx, ny, nz, r = 0.026) { return this.bar('steel_', '#6b625a', [x, y, z], [x + nx * r * 0.7, y + ny * r * 0.7, z + nz * r * 0.7], r * 2, r * 2, { n: 5, taper: 0.7, cap: 2 }); }
  geometry(k) {
    const b = this.b[k], g = new THREE.BufferGeometry(), A = THREE.BufferAttribute; g.setAttribute('position', new A(new Float32Array(b.p), 3)); g.setAttribute('normal', new A(Int8Array.from(b.n), 4, true)); g.setAttribute('color', new A(Uint16Array.from(b.c, (x) => clamp(x, 0, 65535)), 4, true)); g.setAttribute('aDP', new A(new Float32Array(b.d), 3)); g.setAttribute('aDN', new A(Int8Array.from(b.e), 4, true)); g.setIndex(new A(new Uint32Array(b.i), 1)); return g;
  }
  build(mats, parent, cast = true) { // a kind that ends in _ is drawn but throws no shadow
    const out = []; for (const k in this.b) { const m = new THREE.Mesh(this.geometry(k), mats[k.replace('_', '')]); m.castShadow = cast && k !== 'glow' && !k.endsWith('_'); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = k; parent.add(m); out.push(m); } return out; }
}
// surface() adapted to the kit: colour per piece under the chips, soft shade, wind, and a fade for whatever sits right on the lens
function kitMat(kind, o, time, near) {
  const m = surface(kind, '#ffffff', { ...o, mat: { vertexColors: true, ...o.mat } }), old = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => `${key()}-kit-${!!near}`;
  m.onBeforeCompile = (s) => {
    old(s); s.uniforms.uT = time; if (near) s.uniforms.uNear = near;
    s.vertexShader = 'attribute vec3 aDP;attribute vec4 aDN;uniform float uT;\n' + s.vertexShader.replace('vDH=(modelMatrix*gp).y;', `vDH=(modelMatrix*gp).y; vDP=aDP; vDN=aDN.xyz;
      if(aDN.w>0.){ float ph=position.x*1.3+position.z*1.9; transformed+=normal*(sin(uT*2.3+ph)*.6+sin(uT*5.1+ph*2.7)*.25+.25*sin(uT*.6))*aDN.w*.16; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace('vec2 dUV=detUV()', 'diffuseColor.rgb*=vColor.rgb; vec2 dUV=detUV()').replace('#include <roughnessmap_fragment>', 'diffuseColor.rgb*=vColor.a;\n#include <roughnessmap_fragment>');
    if (near) s.fragmentShader = 'uniform float uNear;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if(uNear>0.){float nd=length(vViewPosition);if(nd<uNear&&fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))>smoothstep(uNear*.45,uNear,nd))discard;}\n#include <map_fragment>');
  };
  return m;
}
// foliage: round lumps with a leafy texture whose outline is eaten away, so nothing ends in a smooth ball
function leafMat(time) {
  const m = kitMat('plush', { size: 6.5, bump: 22, strength: 1.6, flat: false }, time), old = m.onBeforeCompile; m.customProgramCacheKey = () => 'surf-leaf';
  m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `if(det.g<.62-abs(dot(normal,normalize(vViewPosition)))*1.15) discard; if(det.g<.3) diffuseColor.rgb*=.72;
#include <normal_fragment_maps>`).replace('float faceDirection', 'float faceDirection'); }; return m;
}
const kitMats = (time, near) => ({
  wood: kitMat('planks', { grime: 0.45, bump: 1.3 }, time, near), paint: kitMat('paint', { under: '#8f6c49', grime: 0.4 }, time, near), steel: kitMat('metal', { under: '#7d4526', rough: 0.55, metal: 0.2, grime: 0.3, grain: 'y', strength: 0.55 }, time, near), iron: kitMat('iron', { under: '#8a4f2c', rough: 0.55, metal: 0.25 }, time, near),
  straw: kitMat('straw', {}, time, near), cloth: kitMat('canvas', { mat: { side: THREE.DoubleSide } }, time, near), rope: kitMat('rope', {}, time, near), misc: kitMat('leather', { strength: 0.6, rough: 0.6 }, time, near), rock: kitMat('rock', { bump: 0.6 }, time, near), leaf: leafMat(time),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
});
const wire = (a, b, sag, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.clone().lerp(b, t).setY(lerp(a.y, b.y, t) - 4 * sag * t * (1 - t)); });

// all lettering in the arena shares one picture
class Signs {
  constructor(size = 2048) { [this.c, this.g] = canvas(size); this.size = size; this.x = this.y = this.row = 0; this.uv = {}; this.q = { p: [], n: [], t: [], i: [], k: 0 }; }
  add(key, w, h, lines, o) { if (this.x + w > this.size) { this.x = 0; this.y += this.row + 4; this.row = 0; } this.g.save(); this.g.translate(this.x, this.y); paint(this.g, w, h, lines, { seed: key.length * 7 + key.charCodeAt(0), ...o }); this.g.restore(); const s = this.size; this.uv[key] = [(this.x + 1) / s, 1 - (this.y + h - 1) / s, (this.x + w - 1) / s, 1 - (this.y + 1) / s]; this.x += w + 4; this.row = Math.max(this.row, h); }
  // faces +z of the matrix. bend = radius of the drum it is painted on
  put(key, m, w, h, bend = 0, q = this.q) { const [u0, v0, u1, v1] = this.uv[key], n = bend ? 10 : 1; for (let i = 0; i <= n; i++) { const t = i / n - 0.5, a = bend ? (t * w) / bend : 0; for (const y of [0, 1]) { const p = (bend ? V(Math.sin(a) * bend, (y - 0.5) * h, Math.cos(a) * bend - bend) : V(t * w, (y - 0.5) * h, 0)).applyMatrix4(m), d = V(Math.sin(a), 0, Math.cos(a)).transformDirection(m); q.p.push(p.x, p.y, p.z); q.n.push(d.x, d.y, d.z); q.t.push(lerp(u0, u1, i / n), y ? v1 : v0); q.k++; } if (i) { const k = q.k; q.i.push(k - 4, k - 2, k - 3, k - 3, k - 2, k - 1); } } }
  mesh(mat, q = this.q) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.t, 2)); g.setIndex(q.i); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; }
}

// ---------- the far world: painted once into soft rings of picture, then thrown away ----------
// layers, farthest first: { g: group to paint, R: metres to the ring it is shown on, blur: degrees, lo, hi: slope down and up that the
// picture covers, foot(a): ground height under the ring, show: also in the picture, cut: only hides what is behind it }.
// It happens inside the first frame, because only then is there a renderer, and with the same programs the frame itself uses.
// The pictures are kept under `key`: the next time the place is built its layers may be empty groups. painted(key) says so.
const PICS = {}; export const painted = (key) => !!PICS[key];
export function backdrop(scene, root, layers, { eye = V(0, 1.9, 0), low, key } = {}) {
  const W = low ? 2048 : 4096, N = 24, SEG = 96, flat = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', rings = [], pics = PICS[key] || [];
  for (const k in PICS) if (k !== key && k.slice(0, 4) === key.slice(0, 4)) { PICS[k].forEach((p) => p.dispose()); delete PICS[k]; } // the other quality
  const picture = (H, o) => { const t = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, ...o }); t.texture.wrapS = THREE.RepeatWrapping; t.texture.internalFormat = 'RGBA8'; return t; };
  layers.forEach((l, i) => {
    const { R, lo = -0.14, hi = 0.36, foot } = l, P = [], U = [], F = [], I = [], rows = foot ? 3 : 2; l.g.visible = false;
    for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * 2 * PI - PI, y0 = foot ? foot(a) - eye.y : lo * R, ys = foot ? [y0 - 0.3, y0 + R * 0.012, hi * R] : [y0, hi * R]; ys.forEach((y, j) => { P.push(eye.x + Math.cos(a) * R, eye.y + y, eye.z + Math.sin(a) * R); U.push(k / SEG, (y / R - lo) / (hi - lo)); F.push(foot && !j ? 0 : 1); if (k && j) { const b = k * rows + j; I.push(b, b - 1, b - rows, b - rows, b - 1, b - rows - 1); } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('f', new THREE.Float32BufferAttribute(F, 1)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: pics[i]?.texture || null } }, vertexShader: 'attribute float f;varying vec2 u;varying float k;void main(){u=uv;k=f;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 u;varying float k;void main(){gl_FragColor=texture2D(t,u)*k;}' }));
    m.frustumCulled = false; m.renderOrder = i - 20; m.name = 'backdrop'; root.add(m); rings.push(m);
  });
  const bake = (gl) => {
    const was = [gl.getRenderTarget(), gl.getClearColor(new THREE.Color()), gl.getClearAlpha(), gl.shadowMap.autoUpdate, gl.autoClear], cam = new THREE.PerspectiveCamera(), off = [], seen = (o, v) => { if (o.visible !== v) { off.push([o, !v]); o.visible = v; } };
    gl.setClearColor(0, 0); gl.shadowMap.autoUpdate = false; gl.autoClear = true; for (const o of scene.children) if (o !== root && !o.isLight) seen(o, false);
    const S = new THREE.Scene(), blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, q: { value: new THREE.Vector2() } }, vertexShader: flat, fragmentShader: `uniform sampler2D t;uniform vec2 q;varying vec2 u;
      void main(){vec3 c=vec3(0.);float a=0.;for(int i=0;i<64;i++){float f=float(i)+.5,g=f*2.39996;vec4 s=texture2D(t,u+vec2(cos(g),sin(g))*sqrt(f/64.)*q);c+=pow(s.rgb,vec3(2.2))*s.a;a+=s.a;}
      gl_FragColor=vec4(pow(c/max(a,.001),vec3(1./2.2))*a/64.,a/64.);}` }), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur); quad.frustumCulled = false; S.add(quad); // a round lens, in linear light
    layers.forEach(({ g, lo = -0.14, hi = 0.36, blur: deg, show = [], cut = [] }, i) => {
      const H = Math.round((W / 2 / PI) * (hi - lo)), raw = picture(H, { depthBuffer: true }), pic = picture(H), t = Math.tan(PI / N), w = W / N, back = off.length; raw.isXRRenderTarget = true; raw.texture.colorSpace = THREE.SRGBColorSpace; raw.scissorTest = true; // this flag makes three draw exactly as it draws to the screen: tone mapped, once
      for (const o of root.children) seen(o, o === g || show.includes(o) || cut.includes(o)); cut.forEach((o) => { o.material.colorWrite = false; }); [...show, ...cut].forEach((o) => { o.material.depthWrite = true; });
      for (let k = 0; k < N; k++) { const a = ((k + 0.5) / N) * 2 * PI - PI, x = Math.round(k * w), x1 = Math.round((k + 1) * w); raw.viewport.set(x, 0, x1 - x, H); raw.scissor.copy(raw.viewport); cam.position.copy(eye); cam.lookAt(eye.x + Math.cos(a), eye.y, eye.z + Math.sin(a)); cam.projectionMatrix.makePerspective(-t, t, hi, lo, 1, 500); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); gl.setRenderTarget(raw); gl.render(scene, cam); }
      cut.forEach((o) => { o.material.colorWrite = true; }); [...show, ...cut].forEach((o) => { o.material.depthWrite = false; }); while (off.length > back) { const [o, v] = off.pop(); o.visible = v; }
      const rad = (deg / 360) * W; blur.uniforms.t.value = raw.texture; blur.uniforms.q.value.set(rad / W, rad / H); gl.setRenderTarget(pic); gl.render(S, cam); raw.dispose(); pics.push(pic); rings[i].material.uniforms.t.value = pic.texture;
    });
    for (const [o, v] of off) o.visible = v; quad.geometry.dispose(); blur.dispose(); gl.setRenderTarget(was[0]); gl.setClearColor(was[1], was[2]); gl.shadowMap.autoUpdate = was[3]; gl.autoClear = was[4];
    layers.forEach(({ g }) => { g.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); g.removeFromParent(); }); PICS[key] = pics;
  };
  if (!pics.length) rings[0].onBeforeRender = (gl) => { rings[0].onBeforeRender = () => {}; bake(gl); };
}

// ---------- land ----------
// Flat for people and bull inside the fence and level enough for the stands; rolling beyond.
const land = (x, z) => { const r = Math.hypot(x, z); return r < 13.4 ? 0 : (n2(x / 2.3, z / 2.3) - 0.5) * 0.09 * ss(13.4, 15, r) + (n2(x / 11, z / 11) - 0.5) * 0.9 * ss(24, 48, r) + (n1(x / 36 + 9, z / 36 + 4) - 0.45) * 6 * ss(30, 85, r) + ss(85, 190, r) * 7 * n1(x / 50, z / 50); };
const ROAD = [[-150, 62], [-95, 38], [-58, 30], [-34, 24], [-14, 27], [14, 31], [40, 27], [70, 38], [150, 30]], TRACKS = [[[-34, 24], [-26, 10], [-22, -4], [-24, -20], [-24, -34]], [[14, 31], [30, 16], [44, 6]], [[-24, -20], [-8, -30], [6, -40]]];
const chuteSide = (a) => Math.abs(Math.atan2(Math.sin(a - PI), Math.cos(a - PI))); // angle away from the chute

// Colour of the ground for 320 m around, 1 texel = 16 cm: grass, fields, dirt, road, and the long shadows of everything outside the live shadow map.
function landMap(size, casters, blobs) {
  const [c, g] = canvas(size), S = size / 320, r = rng(23), X = (x) => (x + 160) * S, dot = (x, z, q, col, a, sq = 1, ro = 0) => { g.save(); g.translate(X(x), X(z)); g.rotate(ro); g.scale(1, sq); const k = g.createRadialGradient(0, 0, 0, 0, 0, q * S); k.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); k.addColorStop(1, col + '00'); g.fillStyle = k; g.fillRect(-q * S, -q * S, 2 * q * S, 2 * q * S); g.restore(); };
  const line = (pts, w, col, a = 1, off = 0) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w * S; g.lineJoin = g.lineCap = 'round'; const p = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z))).getPoints(80); g.beginPath(); p.forEach((q, i) => { const t = (p[Math.min(i + 1, 80)].clone().sub(p[Math.max(i - 1, 0)])).normalize(); g.lineTo(X(q.x - t.z * off), X(q.z + t.x * off)); }); g.stroke(); g.globalAlpha = 1; };
  g.fillStyle = '#b4935a'; g.fillRect(0, 0, size, size);
  // fields: wheat, plough, hay stubble, each with its own rows and a dark hedge line
  for (const [x, z, w, d, ro, a, b] of [[62, -58, 62, 44, 0.3, '#cda24b', '#b98a3a'], [4, -92, 70, 40, -0.12, '#87643f', '#735334'], [-68, -66, 60, 46, 0.5, '#c79f52', '#a9813c'], [-92, -8, 50, 60, 0.1, '#8d8a4c', '#77743d'], [98, 8, 56, 70, -0.15, '#d0aa58', '#b88f42'], [40, 84, 76, 50, 0.2, '#91703f', '#7d5d36'], [-46, 92, 80, 46, -0.25, '#c9a453', '#a98540'], [-20, 142, 90, 40, 0, '#8a8a4e', '#7b7a42'], [92, -112, 70, 46, 0.1, '#8a6843', '#a07a4b'], [-10, -140, 90, 40, 0.1, '#c5a050', '#b08c40']]) {
    g.save(); g.translate(X(x), X(z)); g.rotate(ro); g.fillStyle = a; g.fillRect((-w / 2) * S, (-d / 2) * S, w * S, d * S); g.fillStyle = b; for (let k = -w / 2; k < w / 2; k += 1.7) { g.globalAlpha = 0.35 + r() * 0.4; g.fillRect(k * S, (-d / 2) * S, 0.8 * S, d * S); } g.globalAlpha = 0.55; g.strokeStyle = '#6d6638'; g.lineWidth = 1.6 * S; g.strokeRect((-w / 2) * S, (-d / 2) * S, w * S, d * S); g.restore(); g.globalAlpha = 1;
  }
  for (let i = 0; i < 1500; i++) { const a = r() * 6.283, R = 16 + Math.sqrt(r()) * 144; dot(Math.cos(a) * R, Math.sin(a) * R, 2 + r() * 8, ['#d3b26c', '#96803f', '#a8743f', '#8b8745', '#dcc288', '#7f6f3a'][i % 6], 0.16 + r() * 0.26, 0.4 + r() * 0.6, r() * 3); }
  // trampled ground round the ring, yard behind the chute, roads with two wheel tracks
  dot(0, 0, 33, '#bd946a', 1); for (let i = 0; i < 240; i++) { const a = r() * 6.283, R = 13 + r() * 13; dot(Math.cos(a) * R, Math.sin(a) * R, 0.8 + r() * 3.4, r() < 0.5 ? '#bd9265' : r() < 0.6 ? '#a57a50' : '#cba375', 0.5); }
  for (const [x, z, q] of [[-22, 2, 14], [-26, 14, 12], [-24, -32, 10], [44, 14, 17], [5, -44, 7]]) dot(x, z, q, '#b8895b', 0.85);
  for (const p of [ROAD, ...TRACKS]) { const w = p === ROAD ? 6 : 4; line(p, w + 1.4, '#a98254', 0.5); line(p, w, '#c39a6b', 0.95); for (const o of [-0.95, 0.95]) { line(p, 0.62, '#94693f', 0.75, o); line(p, 0.2, '#dcb98a', 0.6, o + 0.42); } line(p, 0.7, '#a98d55', 0.55); }
  for (let i = 0; i < 26; i++) { const x = -18 - r() * 14, z = -6 + r() * 26; line([[x, z], [x + (r() - 0.5) * 9, z + 3 + r() * 5], [x + (r() - 0.5) * 12, z + 9 + r() * 5]], 0.26, '#8f6540', 0.45); }
  g.fillStyle = '#ba9268'; g.beginPath(); g.arc(X(0), X(0), 13.1 * S, 0, 7); g.fill();
  // long evening shadows, one flat layer so overlaps do not double up
  const [c2, q] = canvas(size), kx = -SUN.x / SUN.y, kz = -SUN.z / SUN.y; q.fillStyle = '#000'; let n = 0; q.beginPath();
  for (const m of casters) { const P = m.geometry.attributes.position, I = m.geometry.index.array, M = m.matrixWorld, p = [V(), V(), V()]; for (let i = 0; i < I.length; i += 3) { const s = p.map((v, k) => { v.fromBufferAttribute(P, I[i + k]).applyMatrix4(M); const h = Math.max(0, v.y - land(v.x, v.z)); return [X(v.x + kx * h), X(v.z + kz * h)]; }); const ar = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (Math.abs(ar) < 0.05) continue; const [a, b, d] = ar > 0 ? s : [s[0], s[2], s[1]]; q.moveTo(...a); q.lineTo(...b); q.lineTo(...d); if (++n % 400 === 0) { q.fill(); q.beginPath(); } } } q.fill();
  for (const [x, z, w, h] of blobs) { q.save(); q.translate(X(x), X(z)); q.rotate(Math.atan2(kz, kx)); const L = h * Math.hypot(kx, kz); q.beginPath(); q.ellipse(L * 0.55 * S, 0, L * 0.5 * S, w * S, 0, 0, 7); q.fill(); q.fillRect(0, -0.12 * S, L * 0.4 * S, 0.24 * S); q.restore(); }
  q.globalCompositeOperation = 'source-in'; q.fillStyle = '#5b4a5e'; q.fillRect(0, 0, size, size); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.8; g.drawImage(c2, 0, 0); return c;
}

// The arena floor, 34 m across: rake lines, scoops, hoof prints, skids. Kept as slope (r, g), shade (b) and damp (a) so close-ups stay soft.
const NEAR = 34;
function hoof(g, x, y, a, s, deep = 0.55) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgba(255,255,255,${deep * 0.5})`; g.beginPath(); g.ellipse(-s * 0.16, 0, s * 1.2, s * 1.1, 0, 0, 7); g.fill(); g.fillStyle = `rgba(0,0,0,${deep})`; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(0, k * s * 0.36, s * 0.78, s * 0.27, -k * 0.16, 0, 7); g.fill(); } g.restore(); }
function arenaMap(size) {
  const [c, g] = canvas(size, size, { willReadFrequently: true }), S = size / NEAR, r = rng(31), X = (x) => (x + NEAR / 2) * S; g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  // the drag harrow went round and round, in overlapping passes that wander
  for (let k = 0; k < 46; k++) { const R = 1.5 + r() * 10.2, cx = (r() - 0.5) * 2.4, cz = (r() - 0.5) * 2.4, a = r() * 6.28, l = 0.5 + r() * 1.5, sq = 0.9 + r() * 0.2, al = 0.05 + r() * 0.09; for (let i = 0; i < 9; i++) for (const [o, col] of [[0, '0,0,0'], [0.045, '255,255,255']]) { const q = Math.min(R + i * 0.13 + o, 12.55); g.strokeStyle = `rgba(${col},${al * (0.6 + r() * 0.8)})`; g.lineWidth = 0.05 * S; g.beginPath(); g.ellipse(X(cx * (1 - q / 13)), X(cz * (1 - q / 13)), q * S, q * sq * S * (q > 11 ? 1 / sq : 1), 0, a + r() * 0.12, a + l + r() * 0.12); g.stroke(); } }
  const mound = (x, z, q, dark, al) => { const k = g.createRadialGradient(X(x), X(z), 0, X(x), X(z), q * S); k.addColorStop(0, `rgba(${dark ? '0,0,0' : '255,255,255'},${al})`); k.addColorStop(1, `rgba(${dark ? '0,0,0' : '255,255,255'},0)`); g.fillStyle = k; g.fillRect(X(x - q), X(z - q), 2 * q * S, 2 * q * S); };
  for (let i = 0; i < 2600; i++) { const a = r() * 6.283, R = r() < 0.4 ? r() * 6 : Math.sqrt(r()) * 16.5, x = Math.cos(a) * R - (i % 5 ? 0 : 3), z = Math.sin(a) * R * (i % 5 ? 1 : 0.3); mound(x, z, 0.06 + r() * r() * 0.42, r() < 0.55, 0.12 + r() * 0.3); }
  // dragged riders: smooth scrapes with a lip
  for (const [x, z, a, l] of [[-3, 1.8, 0.3, 3.4], [2.4, -3.6, 2.2, 2.6], [5, 3.6, -0.8, 3], [-1, -7, 0.1, 2.4], [0.6, 6.8, 2.9, 3.6]]) { g.save(); g.translate(X(x), X(z)); g.rotate(a); g.lineCap = 'round'; for (const [w, k, o] of [[0.62, '255,255,255', 0.22], [0.42, '0,0,0', 0.34]]) { g.strokeStyle = `rgba(${k},${o})`; g.lineWidth = w * S; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5 * S, 0.5 * S, l * S, 0.1 * S); g.stroke(); } for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.25)`; g.lineWidth = 0.03 * S; g.beginPath(); g.moveTo(0, (i - 2) * 0.07 * S); g.quadraticCurveTo(l * 0.5 * S, (0.5 + (i - 2) * 0.07) * S, l * S, (0.1 + (i - 2) * 0.07) * S); g.stroke(); } g.restore(); }
  // hoof tracks out of the gate and around, boot prints near the chute
  for (let k = 0; k < 24; k++) { let x = k < 9 ? -7 : (r() - 0.5) * 18, z = k < 9 ? (r() - 0.5) * 0.9 : (r() - 0.5) * 18, a = k < 9 ? (r() - 0.5) * 0.7 : r() * 6.28, w = (r() - 0.5) * 0.24; for (let i = 0; i < 24 && Math.hypot(x, z) < 12.2; i++) { for (const s of [-1, 1]) hoof(g, X(x - Math.sin(a) * s * 0.2 + s * Math.cos(a) * 0.3), X(z + Math.cos(a) * s * 0.2 + s * Math.sin(a) * 0.3), a + (r() - 0.5) * 0.4, 0.1 * S, 0.22 + r() * 0.55); x += Math.cos(a) * 0.62; z += Math.sin(a) * 0.62; a += w + (r() - 0.5) * 0.2; } }
  for (let k = 0; k < 10; k++) { let x = -10 + r() * 5, z = (r() < 0.5 ? -1 : 1) * (2.6 + r() * 5), a = r() * 6.28; for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; g.save(); g.translate(X(x - Math.sin(a) * s * 0.1), X(z + Math.cos(a) * s * 0.1)); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(0.03 * S, 0, 0.1 * S, 0.047 * S, 0, 0, 7); g.fill(); g.fillRect(-0.15 * S, -0.035 * S, 0.06 * S, 0.07 * S); g.restore(); x += Math.cos(a) * 0.36; z += Math.sin(a) * 0.36; a += (r() - 0.5) * 0.3; } }
  const h = g.getImageData(0, 0, size, size).data, m = 192, [ct, t] = canvas(m), im = t.createImageData(m, m);
  for (let j = 0, i = 0; j < m; j++) for (let k = 0; k < m; k++, i += 4) { const x = (k / m - 0.5) * NEAR, z = (j / m - 0.5) * NEAR, f = n1(x / 3.1, z / 3.1) * 0.55 + n2(x / 1.2 + 4, z / 1.2) * 0.3 + n3(x / 0.5, z / 0.5) * 0.15; im.data[i] = 128 + (n2(x / 4.6, z / 4.6 + 7) - 0.5) * 78 + (n3(x / 1.4, z / 1.4) - 0.5) * 34; im.data[i + 1] = ss(0.6, 0.74, f) * 235; im.data[i + 3] = 255; } t.putImageData(im, 0, 0); g.drawImage(ct, 0, 0, size, size);
  const w = g.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4), K = (1.6 * size) / 2048;
  for (let j = 0, i = 0; j < size; j++) for (let k = 0; k < size; k++, i += 4) { const l = k ? i - 4 : i, q = k < size - 1 ? i + 4 : i, u = j ? i - size * 4 : i, d = j < size - 1 ? i + size * 4 : i; out[i] = clamp(128 + (h[q] - h[l]) * K, 0, 255); out[i + 1] = clamp(128 + (h[d] - h[u]) * K, 0, 255); out[i + 2] = clamp(w[i] + (h[i] - 128) * 0.72, 0, 255); out[i + 3] = w[i + 1]; }
  const T = new THREE.DataTexture(out, size, size); Object.assign(T, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true }); return T;
}
function ground(far, near, low, from, to) {
  const rings = [0, 3, 6, 9, 11, 12.2, 12.6, 12.84, 13.02, 13.22, 13.5, 14, 15, 16.5, 18.5, 21, 24, 28, 32, 37, 43, 50, 58, 68, 80, 94, 112, 135, 165, 215].filter((q) => q >= from && q <= to), N = low ? 88 : 126, P = [], n = [], I = [];
  const h = (x, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x), gap = ss(0.24, 0.36, chuteSide(a)); return land(x, z) + gap * 0.13 * Math.exp(-(((r - 13.03) / 0.24) ** 2)) * (0.35 + n2(a * 16, 3) * 1.1); }; // soil banked up along the rail
  rings.forEach((R) => { for (let i = 0; i < N; i++) { const a = (i / N) * 2 * PI + R * 0.01, x = Math.cos(a) * R, z = Math.sin(a) * R, e = 0.1 + R * 0.01, q = V(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize(); P.push(x, h(x, z), z); n.push(q.x, q.y, q.z); } });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * N + i, b = k * N + ((i + 1) % N); I.push(a, b, a + N, b, b + N, a + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(I);
  const m = surface('dirt', '#ffffff', { flat: false, bump: 0.95, strength: 0.7, rough: 0.97 }), old = m.onBeforeCompile, u = { tFar: { value: far }, tNear: { value: near } }; m.userData.maps = [far, near];
  m.customProgramCacheKey = () => 'surf-ground'; m.onBeforeCompile = (s) => {
    old(s); Object.assign(s.uniforms, u);
    s.fragmentShader = 'uniform sampler2D tFar,tNear;vec4 nr;float inN;\n' + s.fragmentShader
      .replace('vec2 dUV=detUV()', `vec2 wp=vDP.xz; nr=texture2D(tNear,wp/${NEAR}.+.5); inN=1.-smoothstep(14.4,16.6,length(wp)); diffuseColor.rgb=texture2D(tFar,wp/320.+.5).rgb; vec2 dUV=vDP.xz*uDet.x`)
      .replace('#include <color_fragment>', `
      float far=smoothstep(18.,60.,length(vViewPosition)),d2=texture2D(tDet,mat2(.8,.6,-.6,.8)*wp*.093).r,d3=texture2D(tDet,mat2(.28,.96,-.96,.28)*wp*.021+.3).r; // the same tile twice more, turned and far larger, hides the repeat
      diffuseColor.rgb*=mix(1.,d2*2.,.55)*mix(1.,d3*2.,.45+far*.3);
      diffuseColor.rgb*=mix(1.,nr.b*2.,inN*.85); diffuseColor.rgb*=mix(vec3(1.),vec3(.76,.71,.68),nr.a*inN);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 q=(nr.rg*255.-128.)/127.*inN; normal=normalize(normal-(viewMatrix*vec4(q.x,0.,q.y,0.)).xyz*1.15); roughnessFactor-=nr.a*inN*.22; }`);
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'ground'; if (from) { m.depthWrite = false; o.renderOrder = 7; } return o; // the outer land lies behind everything, so the soft pictures may be laid over it
}

// ---------- things that grow ----------
const GRASS = (time) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, vertexColors: true }); m.onBeforeCompile = (s) => { s.uniforms.uT = time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.9;float w=position.y*position.y;transformed.x+=(sin(uT*1.9+ph)*.12+sin(uT*4.3+ph*3.)*.05+.06)*w*2.;transformed.z+=cos(uT*1.6+ph)*.08*w*2.;}'); }; return m; };
function tuft(blades, seed, spread = 0.12) { // normals point up so the tuft is lit like the ground it stands on
  const r = rng(seed), p = [], n = [], c = [], I = []; for (let b = 0; b < blades; b++) { const a = r() * 6.283, h = 0.45 + r() * 0.55, x = Math.cos(a * 3) * spread * r(), z = Math.sin(a * 3) * spread * r(), w = 0.022 + r() * 0.02, l = 0.1 + r() * 0.3, dx = Math.cos(a), dz = Math.sin(a), k = p.length / 3; for (const [t, o] of [[0, -1], [0, 1], [0.55, -0.7], [0.55, 0.7], [1, 0]]) { const f = l * t * t; p.push(x + dx * f - dz * w * o, h * t * (1 - l * 0.25 * t), z + dz * f + dx * w * o); n.push(dx * 0.3, 1, dz * 0.3); const q = 0.42 + t * 0.75; c.push(q, q, q * 0.95); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); g.setIndex(I); return g;
}
// lumpy foliage: a few pushed-about balls, dark underneath
function leaves(K, color, x, y, z, w, h, n, r, det = 1) { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.8, k = i ? 0.55 + r() * 0.35 : 0, q = i ? 0.38 + r() * 0.3 : 0.8, g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position; for (let j = 0; j < P.count; j++) { const v = V().fromBufferAttribute(P, j), f = 0.78 + 0.5 * n3(v.x * 2.7 + i * 3 + 9, v.y * 2.7 + v.z * 1.9 + 9); P.setXYZ(j, v.x * f, v.y * f, v.z * f); } K.on(at(x + Math.cos(a) * w * k, y + (i ? (r() - 0.4) * h * 0.95 : h * 0.1), z + Math.sin(a) * w * k, r() * 6, w * q, h * q * 0.9, w * q), () => K.geo('leaf', color, g, { shade: (p) => 0.5 + 0.68 * ss(-0.9, 0.9, p.y), vary: 0.16 })); } }

// ---------- fence ----------
const GAP = 0.3, BAYS = 42, ring = (a, R, y = 0) => [Math.cos(a) * R, y, Math.sin(a) * R], WOODS = ['#8a6a4a', '#9a7a58', '#7b5a3d', '#a18a70', '#8f7355'];
function panel(K, a, b, color = '#8a9490', h = 1.5) { // pipe livestock panel
  const p = (t, y) => [lerp(a[0], b[0], t), y, lerp(a[1], b[1], t)]; for (const t of [0.02, 0.98]) { K.pole('steel', color, p(t, 0), p(t, h), 0.03, 0.03, { n: 6, cap: 2 }); K.box('steel', color, ...p(t, 0.015), 0.16, 0.03, 0.16); }
  for (let i = 0; i < 5; i++) K.pole('steel', color, p(0.02, 0.28 + (i * (h - 0.32)) / 4), p(0.98, 0.28 + (i * (h - 0.32)) / 4), 0.023, 0.023, { n: 5, cap: 0 }); for (const t of [0.35, 0.67]) K.bar('steel', color, p(t, 0.26), p(t, h - 0.03), 0.05, 0.02, { bev: 0 });
}
const ADS = { 3: 'dewey', 7: 'chili', 11: 'colt', 15: 'ropes', 19: 'bank', 23: 'boots', 27: 'motel', 31: 'hats', 35: 'pie', 39: 'bones' };
function fence(K, S, r) {
  const A = (i) => PI + GAP + (i / BAYS) * (2 * PI - 2 * GAP), mounds = [];
  for (let i = 0; i <= BAYS; i++) {
    const a = A(i), [x, , z] = ring(a, 13.06), h = 1.56 + r() * 0.16, tx = (r() - 0.5) * 0.09, tz = (r() - 0.5) * 0.09, R = 0.092 + r() * 0.022, c = WOODS[i % 5];
    K.pole('wood', c, [x - tx, -0.12, z - tz], [x + tx, h, z + tz], R * 1.08, R * 0.93, { n: 7, cap: 0 }).pole('wood', c, [x + tx, h, z + tz], [x + tx, h + 0.05, z + tz], R * 0.93, R * 0.6, { n: 7, cap: 2 });
    mounds.push([turn(x, -0.03, z, 0, r() * 6, 0).scale(V(0.24 + r() * 0.12, 0.1 + r() * 0.07, 0.24 + r() * 0.12)), '#b98f63']);
  }
  for (let i = 0; i < BAYS; i++) {
    const a = A(i), b = A(i + 1), m = (a + b) / 2; if (i < 2 || i >= BAYS - 2) { const p = ring(a + 0.01, 12.92), q = ring(b - 0.01, 12.92); panel(K, [p[0], p[2]], [q[0], q[2]], i % 2 ? '#7f9a92' : '#8f9691'); continue; }
    const top = i % 6 < 4 ? PAL.cream : PAL.red, broke = i === 9 || i === 26;
    [0.24, 0.55, 0.86, 1.16, 1.45].forEach((y, k) => {
      const w = k === 4 ? 0.19 : 0.15 + r() * 0.035, e = () => (r() - 0.5) * (k === 4 ? 0.025 : 0.055), over = 0.01 + r() * 0.008, y0 = y + e(), y1 = y + e(), p = ring(a - over, 12.925 - (i % 2) * 0.006, y0), q = ring(b + over, 12.925 - (i % 2) * 0.006, y1), o = { roll: (r() - 0.5) * 0.07, bev: 0.2, up: [0, 1, 0] };
      if (broke && k === 2) { const h = ring(m - 0.02, 12.9, y - 0.16); K.bar('wood', WOODS[(i + k) % 5], p, h, 0.045, w, o).bar('wood', '#c8a677', h, ring(m + 0.004, 12.9, y - 0.2), 0.03, w * 0.55, { taper: 0.2 }); return; }
      K.bar(k === 4 ? 'paint' : 'wood', k === 4 ? top : WOODS[(i * 3 + k * 2) % 5], p, q, 0.05, w, { ...o, seg: k === 4 || k === 2 ? 3 : 1, sag: k === 4 ? 0.012 + r() * 0.016 : r() * 0.02 });
      const N = [-Math.cos(a), 0, -Math.sin(a)], M = [-Math.cos(b), 0, -Math.sin(b)]; { const f = ring(a + 0.004, 12.897, y0 + 0.03), g = ring(b - 0.004, 12.897, y1 - 0.03); K.bolt(...f, ...N).bolt(...g, ...M); }
    });
    if (ADS[i]) { const c = ring(m, 12.855, 0.86 + (r() - 0.5) * 0.05), t = turn(c[0], c[1], c[2], 0, Math.atan2(-c[0], -c[2]), (r() - 0.5) * 0.05); K.on(t, () => { K.box('wood', '#7a5a3c', 0, 0, 0, 1.7, 0.6, 0.03, { bev: 0.3 }); for (const s of [-1, 1]) K.box('wood', '#8a6a4a', s * 0.62, 0, -0.025, 0.09, 0.66, 0.025); }); S.put(ADS[i], t.clone().multiply(M4().makeTranslation(0, 0, 0.018)), 1.68, 0.58); }
  }
  // left behind by people: a hat on a post, a coiled rope, a rope tied off, a bucket, a jacket nobody claimed
  const top = (i, y = 1.62) => ring(A(i), 13.06, y);
  K.on(turn(...top(37, 1.71), 0.12, 0.6, 0.1), () => cowhat(K, '#d8bf92', '#7a3b2a')); K.on(turn(...top(13, 1.7), -0.1, 2, 0.14), () => cowhat(K, '#4a352a', '#c79a4a'));
  const coil = (i, y, c) => { const p = V(...ring(A(i), 12.9, y)), n = V(-Math.cos(A(i)), 0, -Math.sin(A(i))), s = V(-n.z, 0, n.x); K.tube('rope_', c, Array.from({ length: 46 }, (_, k) => { const t = (k / 45) * PI * 6, q = 0.16 + 0.012 * Math.sin(k * 1.7); return p.clone().addScaledVector(s, Math.sin(t) * q).addScaledVector(n, 0.05 + (k / 45) * 0.09).add(V(0, Math.cos(t) * q * 1.35 - 0.22, 0)); }), 0.014, 5); };
  coil(5, 1.42, '#d9bf8b'); coil(33, 1.42, '#c9a35f'); coil(22, 1.4, '#e2cfa4');
  { const p = V(...ring(A(30), 12.88, 1.5)); K.tube('rope_', '#cfae74', [p.clone().add(V(0, 0.03, 0.06)), p.clone().add(V(0.05, 0, -0.05)), p.clone().add(V(0.02, -0.4, 0)), p.clone().add(V(0.04, -0.85, 0.03)), p.clone().add(V(0.02, -1.2, 0))], (t) => (t > 0.9 ? 0.026 : 0.014), 5); }
  K.on(turn(...ring(A(17) + 0.05, 13.3, 0.17), 0, 1, 0), () => K.lathe('steel', '#9aa3a0', [[0.11, -0.17], [0.15, 0.16], [0.16, 0.17], [0.14, 0.165], [0.1, -0.12], [0, -0.12]], 9));
  { const m = turn(...ring(A(24) + 0.06, 12.93, 1.5), 0, Math.atan2(-Math.cos(A(24)), -Math.sin(A(24))), 0); K.on(m, () => K.grid('cloth', 4, 5, (u, v) => { const t = v * 0.95 - 0.2, w = 0.3 + 0.05 * Math.sin(v * 5); return V((u - 0.5) * w * 2, t < 0 ? 0.03 : 0.03 - t, t < 0 ? -0.08 : 0.05 + Math.sin(u * 9 + v * 2) * 0.02 + v * 0.03); }, () => PAL.denim, (u, v) => [u, v], { W: (u, v) => v * 0.12 })); }
  return mounds;
}
function cowhat(K, c, band) { K.lathe('misc', c, [[0.155, 0], [0.185, 0.004], [0.2, 0.018]], 12).lathe('misc', c, [[0.1, 0.01], [0.155, 0.006]].reverse(), 12); K.lathe('misc', (i, j) => (j < 1 ? band : c), [[0.105, 0.005], [0.102, 0.04], [0.095, 0.11], [0.07, 0.135], [0.0, 0.118]], 10); }

// ---------- stands: six rows on a steel frame. Local +z climbs away from the ring ----------
const R0 = 15.1, ROW = 0.75, RISE = 0.38, F0 = 0.42;
const BLUE = '#4d7393'; // the bleachers' own paint: nothing that grows or bakes out here is blue
function stand(K, S, a0, letter, seats, r) {
  const m = at(Math.cos(a0) * R0, 0, Math.sin(a0) * R0, PI / 2 - a0), n = 6, W = 4.8, steel = '#6f8494', S_ = letter === 'E' ? 'steel' : 'steel_', // only stand E throws its shadow into the ring
    fy = (i) => F0 + i * RISE, sz = (i) => 0.62 + i * ROW, back = sz(5) + 0.24;
  K.on(m, () => {
    for (let i = 0; i < n; i++) {
      for (const z of [-0.41, -0.18]) K.bar('wood', WOODS[(i * 2 + (z < -0.3 ? 1 : 0)) % 5], [-W - 0.04, fy(i) + (r() - 0.5) * 0.008, sz(i) + z], [W + 0.04, fy(i), sz(i) + z], 0.215, 0.045, { bev: 0.25, seg: 2, sag: 0.008 });
      for (const s of [-1, 1]) K.bar('paint', BLUE, [s * 0.6, fy(i) + 0.43, sz(i) + 0.03], [s * (W + 0.05), fy(i) + 0.43 + (r() - 0.5) * 0.012, sz(i) + 0.03], 0.29, 0.05, { bev: 0.3, vary: 0.16 });
      K.box('wood', '#9a7d5c', 0, fy(i) + 0.19, sz(i) + 0.12, 1.02, 0.045, 0.3, { bev: 0.2 }); // aisle step up to the next foot board
      for (const s of [-1, 1]) K.box(S_, steel, s * 0.45, fy(i) + 0.08, sz(i) + 0.12, 0.05, 0.19, 0.22, { bev: 0 });
    }
    K.box('wood', '#9a7d5c', 0, 0.2, -0.1, 1.02, 0.05, 0.32, { bev: 0.2 }); for (const s of [-1, 1]) K.box('wood', '#6f5238', s * 0.44, 0.08, -0.1, 0.06, 0.2, 0.28, { bev: 0 });
    for (const x of [-W + 0.08, -2.65, -0.62, 0.62, 2.65, W - 0.08]) {
      const b = (p, q, w = 0.06, h = 0.06) => K.bar(S_, steel, p, q, w, h, { bev: 0 });
      b([x, fy(0) - 0.07, 0.08], [x, fy(5) - 0.07 + 0.12, back], 0.06, 0.1); b([x, 0.05, 0.05], [x, 0.05, back + 0.1], 0.09, 0.06);
      for (const z of [0.16, 1.62, 3.12, back - 0.04]) { b([x, -0.08, z], [x, fy((z - 0.4) / ROW) - 0.02, z]); K.box('wood', '#6a5038', x, 0.015, z, 0.3, 0.07, 0.24); }
      for (let i = 0; i < n; i++) { b([x, fy(i) - 0.02, sz(i) + 0.03], [x, fy(i) + 0.41, sz(i) + 0.03], 0.045, 0.07); b([x, fy(i) - 0.045, sz(i) - 0.52], [x, fy(i) - 0.045, sz(i) + 0.08], 0.05, 0.05); }
      b([x, 0.1, back - 0.04], [x, fy(3) - 0.1, 1.62 + 1.4], 0.035, 0.035); b([x, fy(5) - 0.2, back - 0.06], [x, 0.1, 1.64], 0.035, 0.035);
      b([x, fy(5) - 0.1, back], [x, fy(5) + 1.12, back + 0.03], 0.05, 0.05); // back guard post
    }
    for (const [x0, x1] of [[-W + 0.08, -2.65], [-0.62, 0.62], [2.65, W - 0.08]]) for (const [y0, y1] of [[0.12, fy(5) - 0.15], [fy(5) - 0.15, 0.12]]) K.bar(S_, steel, [x0, y0, back + 0.03], [x1, y1, back + 0.03], 0.02, 0.06, { bev: 0 });
    for (const y of [0.5, 0.95]) K.bar(S_, steel, [-W, fy(5) + y, back + 0.05], [W, fy(5) + y, back + 0.05], 0.04, 0.05, { bev: 0 });
    for (let i = 0; i < 9; i++) K.box('paint', i % 2 ? BLUE : '#5a7f9d', -W + 0.55 + i * 1.09, fy(5) + 0.73, back + 0.09, 1.02, 0.3 + (i % 2) * 0.02, 0.025, { bev: 0, vary: 0.12 }); // wind boards along the top
    for (const s of [-1, 1]) { // side rails follow the rake; front rail either side of the aisle
      const x = s * W; for (const y of [0.55, 0.98]) K.pole(S_, PAL.cream, [x, fy(0) + y, 0.02], [x, fy(5) + y, back], 0.024, 0.024, { n: 5, cap: 0 }); for (let i = 0; i < 6; i++) K.pole(S_, PAL.cream, [x, fy(i) - 0.05, sz(i) - 0.38], [x, fy(i) + 0.98 + 0.02, sz(i) - 0.38], 0.02, 0.02, { n: 5, cap: 0 });
      for (const y of [0.5, 0.92]) K.pole(S_, PAL.cream, [s * 0.6, y + 0.36, 0.0], [s * W, y + 0.36, 0.0], 0.024, 0.024, { n: 5, cap: 0 }); for (const q of [0.6, 1.65, 2.7, 3.75, 4.8]) K.pole(S_, PAL.cream, [s * q, 0.02, 0], [s * q, 1.3, 0], 0.024, 0.024, { n: 5, cap: 2 });
    }
    // section board, up over everybody's heads
    for (const x of [-0.62, 0.62]) K.bar(S_, steel, [x, fy(5) + 0.5, back + 0.12], [x, fy(5) + 2.06, back + 0.12], 0.05, 0.05, { bev: 0 }); K.box('wood', '#7a5a3c', 0, fy(5) + 1.78, back + 0.07, 1.74, 0.6, 0.04);
  });
  S.put('sec' + letter, m.clone().multiply(turn(0, fy(5) + 1.78, back + 0.045, 0, PI, 0)), 1.68, 0.553);
  const yaw = PI / 2 - a0 + PI, p = V(); for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const x = s * (0.93 + k * 0.585); p.set(x, fy(i) + 0.455, sz(i) + 0.02).applyMatrix4(m); seats.push({ x: p.x, y: p.y, z: p.z, yaw, row: i, q: i * 0.42 + Math.abs(x) * 0.16 + r() * 1.7 }); }
  // litter under and in front of the stand
  for (let i = 0; i < 11; i++) { p.set((r() - 0.5) * 9.4, 0.03, -0.5 + r() * 4.6).applyMatrix4(m); const y = land(p.x, p.z); K.on(turn(p.x, y + 0.03, p.z, PI / 2, r() * 6, r() * 6), () => (i % 3 ? K.pole('misc', i % 2 ? '#f3e2c0' : PAL.red, [0, -0.05, 0], [0, 0.05, 0], 0.028, 0.04, { n: 6, cap: 1 }) : K.box('misc', '#efe0bd', 0, 0, 0, 0.13, 0.17, 0.006, { bev: 0 }))); }
  return m;
}

// ---------- announcer's booth on stilts ----------
function booth(K, S, far, r) {
  const a = -0.53, m = at(Math.cos(a) * 17.6, 0, Math.sin(a) * 17.6, Math.atan2(-Math.cos(a), -Math.sin(a))), Y = 2.9, w = 1.55, d = 1.15;
  K.on(m, () => {
    for (const x of [-w, w]) for (const z of [-d, d]) { K.pole('wood', '#7f6044', [x * 1.08, -0.15, z * 1.08], [x, Y + 2.35, z], 0.095, 0.08, { n: 7, cap: 2 }); K.box('wood', '#6f5238', x * 1.08, 0.03, z * 1.08, 0.34, 0.1, 0.34); }
    for (const z of [-d, d]) { K.bar('wood', '#93704f', [-w * 1.07, 0.35, z * 1.08], [w * 1.01, Y - 0.35, z * 1.02], 0.05, 0.13).bar('wood', '#93704f', [w * 1.07, 0.35, z * 1.03], [-w * 1.01, Y - 0.35, z * 1.0], 0.05, 0.13); } for (const x of [-w, w]) { K.bar('wood', '#93704f', [x * 1.09, 0.35, -d], [x * 1.03, Y - 0.35, d], 0.05, 0.13); K.box('wood', '#8a6a4a', x, Y - 0.12, 0, 0.1, 0.2, 2 * d + 0.3); }
    for (const z of [-d, 0, d]) K.box('wood', '#8a6a4a', 0, Y - 0.12, z, 2 * w + 0.4, 0.2, 0.09); for (let i = 0; i < 12; i++) K.box('wood', WOODS[i % 5], -w - 0.1 + (i + 0.5) * 0.275, Y, 0, 0.265, 0.045, 2 * d + 0.5, { bev: 0.25 });
    for (let i = 0; i < 4; i++) { K.box('paint', i === 3 ? PAL.cream : PAL.red, 0, Y + 0.14 + i * 0.235, d + 0.02, 2 * w + 0.12, 0.225, 0.04, { bev: 0.25 }); for (const x of [-w, w]) K.box('paint', i === 3 ? PAL.cream : PAL.red, x, Y + 0.14 + i * 0.235, 0, 0.04, 0.225, 2 * d, { bev: 0.25 }); }
    for (let i = 0; i < 10; i++) K.box('paint', PAL.red, 0, Y + 0.14 + i * 0.235, -d, 2 * w, 0.225, 0.04, { bev: 0.25 });
    K.box('wood', '#a5825b', 0, Y + 1.0, d - 0.08, 2 * w + 0.1, 0.05, 0.42, { bev: 0.3 }); for (const z of [-d, d]) K.box('paint', PAL.cream, 0, Y + 2.3, z, 2 * w + 0.3, 0.16, 0.08); for (const x of [-w, w]) K.box('paint', PAL.cream, x, Y + 2.3, 0, 0.08, 0.16, 2 * d + 0.2);
    for (let i = 0; i < 4; i++) K.bar('iron', ['#a9aca5', '#9c9f98', '#b0aa9c', '#a39c8f'][i], [-w - 0.45 + i * 1.0, Y + 2.62 + (i % 2) * 0.012, 0.05], [-w - 0.45 + (i + 1) * 1.0 + 0.05, Y + 2.62 + (i % 2) * 0.012, 0.05], 2 * d + 1.1, 0.03, { up: [0, 1, -0.17], bev: 0 }); for (const x of [-w, w]) K.box('wood', '#8a6a4a', x, Y + 2.44, d, 0.08, 0.24, 0.08);
    // microphone, chair back, thermos, desk lamp
    K.pole('steel', '#5b5f5d', [0.2, Y + 1.02, d - 0.08], [0.16, Y + 1.32, d - 0.2], 0.012, 0.012, { n: 5 }).pole('misc', '#26211e', [0.16, Y + 1.32, d - 0.2], [0.14, Y + 1.42, d - 0.25], 0.035, 0.04, { n: 7 }); K.pole('steel', '#7c8b5a', [-0.7, Y + 1.02, d - 0.06], [-0.7, Y + 1.28, d - 0.06], 0.045, 0.04, { n: 7 }); K.box('wood', '#7f6044', 0.1, Y + 0.9, -0.35, 0.42, 0.5, 0.04); K.box('wood', '#7f6044', 0.1, Y + 0.5, -0.12, 0.44, 0.04, 0.42);
    K.on(at(0.9, Y + 2.05, 0.2), () => K.lathe('steel', PAL.sage, [[0.13, 0], [0.05, 0.1], [0.012, 0.13], [0.01, 0.3]], 8)); K.box('glow', '#ffd98c', 0.9, Y + 2.02, 0.2, 0.09, 0.07, 0.09);
    // loudspeakers: grey horns on brackets
    for (const s of [-1, 1]) { K.pole('steel', '#6d706c', [s * 1.45, Y + 2.6, d + 0.1], [s * 1.6, Y + 3.0, d + 0.2], 0.022, 0.022, { n: 5 }); K.on(turn(s * 1.62, Y + 3.05, d + 0.2, PI / 2 + 0.16, s * 0.5, 0), () => K.lathe('steel', '#b9b7a8', [[0.07, -0.18], [0.075, 0.0], [0.1, 0.12], [0.19, 0.3], [0.27, 0.36], [0.24, 0.34], [0.08, 0.1], [0, 0.08]], 10)); }
    // ladder and a hanging flag on its own pole
    for (const x of [-0.24, 0.24]) K.bar('wood', '#93704f', [x + 0.9, 0, -d - 0.75], [x + 0.9, Y + 0.95, -d - 0.12], 0.05, 0.08); for (let i = 1; i < 10; i++) K.box('wood', '#a5825b', 0.9, i * 0.31, -d - 0.75 + i * 0.31 * 0.164, 0.46, 0.035, 0.07, { bev: 0 });
    K.pole('steel', '#d8d2c2', [-w - 0.1, Y + 2.2, d], [-w - 0.1, Y + 4.6, d], 0.028, 0.02, { n: 6 }); K.on(at(-w - 0.1, Y + 4.62, d), () => K.geo('steel', PAL.mustard, new THREE.IcosahedronGeometry(0.06, 1)));
    K.grid('cloth', 6, 6, (u, v) => V(-w - 0.1 + u * 0.95 * (1 - v * 0.12), Y + 4.5 - v * 0.62 - u * u * 0.16, d + Math.sin(u * 7 + v * 1.4) * 0.07 * u), (i, j) => (i < 2 ? PAL.denim : j % 2 ? PAL.cream : PAL.red), (u, v) => [u, v], { W: (u) => u * 0.7, flip: true });
  });
  S.put('booth', m.clone().multiply(turn(0, Y + 0.5, d + 0.05)), 2.2, 0.62); return m;
}

// ---------- bucking chute. Inside width 1.6 m, open to the sky up to 3.15 m where the bull leaves ----------
function chute(K, S) {
  const red = PAL.red, zc = 0.86, pipe = (a, b, r = 0.036, c = red) => K.pole('steel', c, a, b, r, r, { n: 7, cap: 3 });
  for (const s of [-1, 1]) {
    const z = s * zc; K.box('steel', red, -7.5, 2.12, s * 0.97, 0.17, 4.3, 0.17, { bev: 0.18 }); K.box('steel', '#6d706c', -7.5, 0.03, s * 0.97, 0.34, 0.06, 0.34); for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) K.bolt(-7.5 + dx * 0.13, 0.06, s * 0.97 + dz * 0.13, 0, 1, 0, 0.03);
    for (const x of [-8.75, -10.0, -11.3]) { K.box('steel', red, x, 0.98, s * 0.93, 0.12, 2.02, 0.12, { bev: 0.18 }); K.box('steel', '#6d706c', x, 0.025, s * 0.93, 0.26, 0.05, 0.26); }
    for (const y of [0.68, 1.0, 1.32]) pipe([-11.36, y, z], [-7.44, y, z]); pipe([-11.36, 1.68, z], [-7.44, 1.68, z], 0.046);
    K.bar('steel', '#8b8f88', [-11.3, 0.32, z + s * 0.01], [-7.5, 0.32, z + s * 0.01], 0.025, 0.5, { bev: 0, seg: 3 }); for (const x of [-11, -10.4, -9.6, -9.2, -8.4, -7.9]) K.bolt(x, 0.5, z + s * 0.024, 0, 0, s); // kick plate
    // rope-lashed padding along the top rail
    K.pole('misc', '#4a3a30', [-10.9, 1.7, z], [-9.55, 1.7, z], 0.088, 0.084, { n: 9 }).pole('misc', '#5a4436', [-9.5, 1.7, z], [-8.05, 1.7, z], 0.084, 0.088, { n: 9 }); for (let i = 0; i < 12; i++) K.pole('rope', '#d8c08c', [-10.8 + i * 0.24, 1.7, z], [-10.77 + i * 0.24, 1.7, z], 0.093, 0.093, { n: 8, cap: 0 });
    for (const y of [2.42, 3.24]) if (y > 3) K.bar('steel', red, [-7.62, y, s * 1.72], [-7.62, y, 0], 0.06, 0.12);
    K.bar('steel', red, [-7.5, 2.9, s * 0.99], [-7.6, 3.22, s * 1.5], 0.05, 0.06);
  }
  // header, painted board with battens behind, two shaded lamps, a longhorn skull
  K.bar('steel', red, [-7.62, 4.05, -1.72], [-7.62, 4.05, 1.72], 0.06, 0.12); K.bar('steel', red, [-7.5, 3.2, -1.06], [-7.5, 3.2, 1.06], 0.14, 0.1);
  for (let i = 0; i < 3; i++) K.box('wood', WOODS[i], -7.385, 3.36 + i * 0.29, 0, 0.045, 0.285, 3.3, { bev: 0.15 }); for (const z of [-1.4, 0, 1.4]) K.box('wood', '#6f5238', -7.43, 3.65, z, 0.05, 0.9, 0.12); for (const s of [-1, 1]) for (const y of [3.4, 3.9]) K.bolt(-7.36, y, s * 0.97, 1, 0, 0, 0.03);
  for (const z of [-0.95, 0.95]) { K.tube('steel', '#3f4a48', [V(-7.6, 4.08, z), V(-7.55, 4.38, z), V(-7.35, 4.48, z), V(-7.15, 4.4, z)], 0.016, 5); K.on(turn(-7.13, 4.26, z, 0, 0, 0.35), () => K.lathe('steel', PAL.sage, [[0.15, 0], [0.06, 0.09], [0.03, 0.15]], 9)); K.box('glow', '#ffe2a0', -7.14, 4.27, z, 0.07, 0.06, 0.07); }
  K.on(turn(-7.5, 4.32, 0, 0, PI / 2, 0, 1), () => { const b = '#efe3c8'; K.prism('misc', b, [[-0.13, 0.12], [-0.09, 0.2], [0.09, 0.2], [0.13, 0.12], [0.07, -0.06], [0.055, -0.22], [-0.055, -0.22], [-0.07, -0.06]], -0.05, 0.05); for (const s of [-1, 1]) { K.box('misc', '#3b2a20', s * 0.07, 0.07, 0.045, 0.05, 0.045, 0.02); K.tube('misc', '#d9c49a', [V(s * 0.1, 0.15, 0), V(s * 0.32, 0.12, 0.02), V(s * 0.55, 0.2, 0.05), V(s * 0.68, 0.4, 0.04)], (t) => 0.045 * (1 - t * 0.85), 6); } });
  // sliding tail gate on its rail, one wheel a bit off
  K.bar('steel', '#6d706c', [-11.36, 2.12, -1.0], [-11.36, 2.12, 2.75], 0.07, 0.1); K.box('steel', red, -11.36, 1.03, 2.7, 0.1, 2.1, 0.1); for (const y of [0.18, 0.62, 1.06, 1.5, 1.88]) K.box('wood', WOODS[Math.round(y * 5) % 5], -11.42, y, 0, 0.05, 0.3, 1.72, { bev: 0.2 }); for (const z of [-0.72, 0.72]) { K.box('steel', '#6d706c', -11.46, 1.05, z, 0.035, 2.0, 0.09); K.pole('steel', '#4a4e4c', [-11.4, 2.13, z], [-11.31, 2.13, z], 0.075, 0.075, { n: 9 }); } K.tube('rope', '#d9bf8b', [V(-11.47, 1.3, 0.5), V(-11.52, 1.0, 0.52), V(-11.49, 0.7, 0.5)], 0.016, 5);
  // riders' platform, steps down to the arena, hand rail
  for (let i = 0; i < 11; i++) K.box('wood', WOODS[(i * 3) % 5], -11.2 + i * 0.3, 0.93, 1.62, 0.285, 0.05, 1.24, { bev: 0.25 }); for (const z of [1.06, 2.18]) { K.box('wood', '#7a5a3c', -9.7, 0.83, z, 3.3, 0.16, 0.08); for (const x of [-11.25, -9.7, -8.12]) K.box('wood', '#7f6044', x, 0.4, z, 0.12, 0.9, 0.12); }
  K.bar('wood', '#7a5a3c', [-11.2, 0.12, 2.2], [-9.75, 0.74, 2.2], 0.04, 0.11, { bev: 0 }); K.bar('wood', '#7a5a3c', [-9.65, 0.74, 2.2], [-8.15, 0.12, 2.2], 0.04, 0.11, { bev: 0 });
  for (const x of [-11.25, -9.7, -8.12]) K.box('wood', '#8f7355', x, 1.45, 2.24, 0.1, 1.05, 0.1); for (const y of [1.45, 1.94]) K.bar(y > 1.6 ? 'paint' : 'wood', y > 1.6 ? PAL.cream : '#9a7a58', [-11.32, y, 2.19], [-8.05, y, 2.19], 0.05, 0.13, { bev: 0.25, seg: 2, sag: 0.012 });
  for (let i = 0; i < 4; i++) K.box('wood', WOODS[i], -7.88 + i * 0.27, 0.76 - i * 0.2, 1.62, 0.3, 0.05, 0.86, { bev: 0.25 }); for (const z of [1.22, 2.02]) K.bar('wood', '#7a5a3c', [-8.06, 0.84, z], [-6.92, 0.0, z], 0.05, 0.2, { bev: 0 });
  // wing fences tie the chute to the ring
  const e = 13 * Math.sin(GAP), x0 = -13 * Math.cos(GAP); panel(K, [x0 + 0.05, e], [-10.25, 3.2], '#7f9a92'); panel(K, [-10.2, 3.18], [-8.1, 2.36], '#8f9691'); panel(K, [x0 + 0.05, -e], [-9.85, -2.42], '#8f9691'); panel(K, [-9.8, -2.4], [-7.62, -1.1], '#7f9a92');
  // back pen and alley
  const c = '#8f9691', z1 = 1.05; panel(K, [-11.5, -z1], [-14.2, -z1], c); panel(K, [-11.5, z1], [-14.2, z1], c); panel(K, [-14.25, z1], [-14.6, 3.7], '#7f9a92'); panel(K, [-14.6, 3.75], [-17.4, 3.9], c); panel(K, [-17.45, 3.9], [-17.6, 0.9], c); panel(K, [-17.6, 0.85], [-17.5, -2.3], '#7f9a92'); panel(K, [-17.45, -2.35], [-14.5, -2.5], c); panel(K, [-14.45, -2.45], [-14.25, -z1], c);
  // clutter: barrel, bucket, saddle on a rail, broom, first aid box
  const drum = (x, z, col) => K.on(at(x, 0, z, x), () => K.lathe('steel', col, [[0.29, 0], [0.29, 0.27], [0.305, 0.29], [0.29, 0.31], [0.29, 0.57], [0.305, 0.59], [0.29, 0.61], [0.29, 0.88], [0.27, 0.885], [0.26, 0.86], [0, 0.86]], 12)); drum(-9.0, -1.75, PAL.denim); drum(-9.7, -1.7, '#8d4a30');
  K.on(at(-8.95, 2.03, 2.19), () => { // a saddle on its blanket, astride the rail: seat, cantle, horn, fenders, stirrups
    const over = (g, len, drop) => (u, v) => { const t = v * 2 - 1, q = Math.abs(t), sd = Math.sign(t), x = (u - 0.5) * 2 * len, down = clamp((q - 0.42) / 0.58), a = Math.min(q / 0.42, 1) * PI / 2; return V(x * (1 - drop * ss(0, 0.8, down)), g + 0.075 * Math.cos(a) - down * 0.44 + (drop ? (0.15 * ss(0.12, 0.3, -x) + 0.07 * ss(0.12, 0.28, x)) * (1 - ss(0.1, 0.5, q)) : 0), sd * ((0.135 + g) * Math.sin(a) + 0.045 * down)); };
    K.grid('cloth', 9, 14, over(0.004, 0.36, 0), (i) => [PAL.red, PAL.cream, PAL.denim][[0, 0, 1, 2, 2, 2, 1, 0, 0][i]], (u, v) => [u, v], { flip: true }); K.grid('misc', 12, 16, over(0.028, 0.29, 0.42), (i, j) => (j > 4 && j < 11 ? '#8a5230' : '#6e3f22'), (u, v) => [u * 0.6, v], { flip: true, shade: (u, v) => 1 - 0.25 * Math.abs(v - 0.5) });
    const lump = (c, x, y, a, b, d) => K.geo('misc', c, new THREE.SphereGeometry(1, 9, 6).scale(a, b, d).translate(x, y, 0)); lump('#6e3f22', 0.235, 0.075, 0.075, 0.1, 0.135); lump('#6e3f22', -0.275, 0.12, 0.05, 0.13, 0.15); K.pole('misc', '#5e331b', [0.24, 0.13, 0], [0.29, 0.25, 0], 0.032, 0.02, { n: 7 }).pole('misc', '#7a4526', [0.275, 0.25, 0], [0.3, 0.28, 0], 0.05, 0.042, { n: 9 });
    for (const s of [-1, 1]) { K.bar('misc', '#5e331b', [0.01, -0.3, s * 0.215], [0.02, -0.56, s * 0.22], 0.055, 0.012); K.tube('wood', '#a5825b', Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * PI * 2; return V(0.02 + Math.sin(a) * 0.065, -0.64 + Math.cos(a) * 0.078, s * 0.22); }), 0.014, 5); }
  });
  K.bar('wood', '#c8a677', [-10.7, 0.98, 2.12], [-11.0, 2.3, 2.16], 0.03, 0.03, { n: 6 }); K.box('straw', '#c9a24a', -10.68, 1.05, 2.12, 0.1, 0.24, 0.26); K.box('paint', '#f3e2c0', -10.3, 1.12, 1.98, 0.36, 0.26, 0.2); K.box('paint', PAL.red, -10.3, 1.12, 1.875, 0.16, 0.05, 0.01).box('paint', PAL.red, -10.3, 1.12, 1.874, 0.05, 0.16, 0.01);
}
function gateParts(K, S) { // hinge line at the origin, gate runs along +z for 1.74 m
  const c = PAL.red, p = (a, b, r = 0.036, col = c) => K.pole('steel', col, a, b, r, r, { n: 7, cap: 3 }), L = 1.74;
  p([0, 0.14, 0.06], [0, 1.52, 0.06], 0.046); p([0, 0.14, L], [0, 1.52, L], 0.046); for (const y of [0.18, 0.72, 0.98, 1.24]) p([0, y, 0.06], [0, y, L]); p([0, 1.49, 0.06], [0, 1.49, L], 0.046, PAL.cream); p([0.02, 0.72, 0.1], [0.02, 1.47, L - 0.06], 0.024);
  K.bar('steel', '#8b8f88', [0, 0.45, 0.08], [0, 0.45, L - 0.02], 0.022, 0.5, { bev: 0 }); for (const z of [0.2, 0.62, 1.05, 1.5]) for (const y of [0.25, 0.66]) K.bolt(0.012, y, z, 1, 0, 0);
  for (const y of [0.34, 1.34]) { K.pole('steel', '#5b5f5d', [0, y - 0.08, -0.03], [0, y + 0.08, -0.03], 0.05, 0.05, { n: 8 }); K.box('steel', '#6d706c', 0.05, y, 0.16, 0.014, 0.07, 0.34, { bev: 0 }); }
  K.pole('steel', '#a7aaa3', [0.07, 1.1, L - 0.34], [0.07, 1.1, L + 0.1], 0.02, 0.02, { n: 6 }); K.box('steel', '#5b5f5d', 0.05, 1.1, L - 0.1, 0.06, 0.1, 0.12); K.pole('steel', '#a7aaa3', [0.07, 1.1, L - 0.3], [0.16, 1.2, L - 0.3], 0.014, 0.014, { n: 5 }); // slide latch
  for (let i = 0; i < 9; i++) { const t = i / 8, z = L - 0.03 + t * 0.12, y = 1.36 - Math.sin(t * PI) * 0.16; K.on(turn(0.05, y, z, 0, i % 2 ? 0.9 : -0.7, 0), () => K.geo('steel', '#8d8f88', new THREE.TorusGeometry(0.02, 0.006, 4, 7).scale(1, 1.4, 1))); } // chain
}

// ---------- lamp poles, bunting, string lights ----------
const POLES = [-0.4, 0.49, 1.466, 2.36, -1.466, -2.36].map((a) => [a, ...ring(a, 14.15)]);
function strings(K, r, glows) {
  const tip = {}; for (const [a, x, , z] of POLES) {
    const l = 7.3 + r() * 0.3; K.pole('wood', '#7d6147', [x, -0.2, z], [x + (r() - 0.5) * 0.12, l, z + (r() - 0.5) * 0.12], 0.115, 0.075, { n: 8, cap: 2 }); const t = turn(x, l - 0.45, z, 0, Math.atan2(-x, -z), 0); tip[a] = V(x, 0, z);
    K.on(t, () => { K.box('steel', '#59605d', 0, 0, 0.1, 1.5, 0.08, 0.08); for (const s of [-0.58, -0.2, 0.2, 0.58]) K.on(turn(s, -0.02, 0.2, 0.62, s * 0.35, 0), () => { K.lathe('steel', '#7e8683', [[0, -0.12], [0.07, -0.1], [0.09, 0], [0.16, 0.14], [0.165, 0.17]].map(([q, y]) => [q, y]), 9); }); });
    for (const s of [-0.58, -0.2, 0.2, 0.58]) { const g = V(s, 0.1, 0.32).applyMatrix4(t); K.on(turn(g.x, g.y, g.z, 0, Math.atan2(-x, -z) + s * 0.35, 0), () => K.box('glow', '#fff0c8', 0, -0.02, 0, 0.2, 0.18, 0.03, { bev: 0.8 })); glows.push([g.x, g.y, g.z, 0.8]); }
    for (const s of [-1, 1]) { const o = V(x, 0, z).normalize(), q = V(x, 0, z).addScaledVector(o, 0.75).add(V(-o.z * s * 1.5, 0, o.x * s * 1.5)); K.tube('rope_', '#cbb283', wire(V(x, 5.0, z), q.clone().setY(0.16), 0.1, 6), 0.011, 4); K.pole('wood', '#6d5138', [q.x + o.x * 0.1, 0.24, q.z + o.z * 0.1], [q.x - o.x * 0.05, -0.12, q.z - o.z * 0.05], 0.03, 0.02, { n: 5 }); }
    for (const y of [4.9, 5.75]) K.pole('steel', '#5b5f5d', [x, y - 0.03, z], [x, y + 0.03, z], 0.125, 0.125, { n: 8, cap: 0 });
  }
  const P = POLES.map(([, x, , z]) => (y) => V(x, y, z)), post = (s, y) => V(-7.5, y, s * 1.66), cols = [PAL.red, PAL.cream, PAL.mustard, PAL.denim, PAL.cream, PAL.sage];
  const bunting = (a, b, sag) => { const L = a.distanceTo(b) * 1.02, n = Math.round(L / 0.44), pts = wire(a, b, sag, 40), cu = new THREE.CatmullRomCurve3(pts); K.tube('rope_', '#efe0bd', pts, 0.012, 4); for (let i = 1; i < n; i++) { const t = i / n, p = cu.getPoint(t), T = cu.getTangent(t), w = 0.15, lean = (r() - 0.5) * 0.3, side = V(-T.z, 0, T.x).normalize(); // hem folded over the string, then a tapering flag that hangs from it
      K.grid('cloth', 1, 3, (u, v) => { const j = Math.round(v * 3), y = [0.016, -0.012, -0.17, -0.36][j], hw = [w, w, w * 0.56, 0.012][j]; return p.clone().addScaledVector(T, (u - 0.5) * 2 * hw + lean * -y * 0.4).add(V(0, y, 0)).addScaledVector(side, [0, 0.016, 0.02 + lean * 0.1, lean * 0.2][j]); }, (a2, j) => (j ? cols[i % 6] : '#d9c7a0'), (u, v) => [u * 0.3, v * 0.4], { W: (u, v) => Math.max(0, v - 0.33) * 0.9, vary: 0.12 }); } };
  const bulbs = (a, b, sag) => { const n = Math.round(a.distanceTo(b) / 1.05), pts = wire(a, b, sag, 24); K.tube('misc_', '#2f2a26', pts, 0.011, 4); for (let i = 1; i < n; i++) { const t = i / n, p = a.clone().lerp(b, t).setY(lerp(a.y, b.y, t) - 4 * sag * t * (1 - t)); K.pole('misc_', '#3a332d', [p.x, p.y + 0.01, p.z], [p.x, p.y - 0.07, p.z], 0.02, 0.026, { n: 5, cap: 0 }); K.on(M4().makeTranslation(p.x, p.y - 0.115, p.z).scale(V(0.045, 0.06, 0.045)), () => K.geo('glow', ['#ffe0a0', '#ffd58a', '#ffeabf'][i % 3], new THREE.OctahedronGeometry(1, 0))); glows.push([p.x, p.y - 0.115, p.z, 0.3]); } };
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5]]) { bunting(P[i](4.9), P[j](4.9), 0.75); bulbs(P[i](5.75), P[j](5.75), 0.7); }
  bunting(P[3](4.9), post(1, 4.0), 0.35); bunting(P[5](4.9), post(-1, 4.0), 0.35); bulbs(post(1, 4.12), P[1](5.9), 1.05); bulbs(post(-1, 4.12), P[0](5.9), 1.05);
}

// ---------- buildings and the rest of the county ----------
function barn(K, S, q) { // front gable faces +z, 10 wide, 13 deep
  const W = 5, D = 13, eave = 4.3, roof = [[0, 8.9], [3.3, 7.2], [W + 0.45, 3.95]], top = (x) => { x = Math.abs(x); return x < 3.3 ? lerp(8.75, 7.05, x / 3.3) : lerp(7.05, 4.2, (x - 3.3) / 1.7); }, red = ['#9c3a2c', '#a8432f', '#8f3527', '#a13d2e'];
  for (let i = 0; i < 26; i++) { const x = -W + (i + 0.5) * (10 / 26), y0 = Math.abs(x) < 1.75 ? 3.7 : -0.4, h = top(x), hay = Math.abs(x) < 0.95; const seg = (a, b) => K.box('paint', red[i % 4], x, (a + b) / 2, 0, 0.375, b - a, 0.06, { bev: 0.3 }); if (hay) { seg(y0, 5.2); seg(6.95, h); } else seg(y0, h); }
  for (const s of [-1, 1]) for (let i = 0; i < 34; i++) K.box('paint', red[(i * 3) % 4], s * W, 1.95, -(i + 0.5) * (D / 34), 0.06, 4.7, 0.37, { bev: 0.3 }); K.prism('paint', red[2], [[-W, -0.4], [W, -0.4], [W, 4.2], [3.3, 7.05], [0, 8.75], [-3.3, 7.05], [-W, 4.2]], -D, -D + 0.08);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x0, y0] = roof[k], [x1, y1] = roof[k + 1], q = 0.7 - i * 2.32 - 1.17, L = Math.hypot(x1 - x0, y1 - y0) + 0.12, up = [s * (y0 - y1), x1 - x0, 0], j = ((i * 7 + k * 3 + s) % 3) * 0.012; K.bar('iron', ['#9b8f7f', '#a89a86', '#8d857a', '#a07f68'][(i * 5 + k + s + 1) % 4], [s * (x0 + x1) / 2, (y0 + y1) / 2 + 0.06 + j, q - 1.19], [s * (x0 + x1) / 2, (y0 + y1) / 2 + 0.06 + j, q + 1.19], L, 0.05, { up, bev: 0 }); }
  K.box('iron', '#8d857a', 0, 9.0, -D / 2 + 0.1, 0.5, 0.1, D + 1.3);
  const trim = (a, b, w = 0.24) => K.bar('paint', PAL.cream, [a[0], a[1], 0.07], [b[0], b[1], 0.07], 0.07, w, { bev: 0.2 }), plate = (x, y, z, w, h) => { for (const s of [-1, 1]) { K.box('paint', PAL.cream, x + (s * w) / 2, y, z, 0.14, h + 0.14, 0.07); K.box('paint', PAL.cream, x, y + (s * h) / 2, z, w + 0.14, 0.14, 0.07); } };
  for (const s of [-1, 1]) { trim([s * 0.02, 8.72], [s * 3.3, 7.02]); trim([s * 3.25, 7.08], [s * 5.4, 4.0]); trim([s * 4.9, -0.4], [s * 4.9, 4.2]); K.box('paint', PAL.cream, s * 5.04, 4.02, -D / 2, 0.06, 0.24, D); K.box('paint', PAL.cream, s * 5.04, 2, -0.12, 0.06, 4.5, 0.24); }
  // sliding doors on a track, one nearly open, warm light and hay inside
  K.box('misc', '#2a1a14', 0, 1.7, -2.6, 9.6, 4.6, 0.1); K.box('misc', '#3b261b', 0, 0.02, -1.3, 4, 0.06, 2.6); K.box('glow', '#c9792f', 0, 2.1, -2.5, 3.1, 2.9, 0.05); K.box('glow', '#ffc873', 0.2, 2.9, -1.4, 0.24, 0.3, 0.24); 
  for (const [x, y, z] of [[-1.0, 0.4, -1.4], [-0.9, 0.85, -1.5], [0.9, 0.4, -1.8], [1.2, 0.4, -0.9]]) K.box('straw', '#d2a94f', x, y - 0.1, z, 1.0, 0.46, 0.5);
  K.box('steel', '#5b5f5d', -0.6, 3.82, 0.16, 7.2, 0.09, 0.08); for (const x of [-2.75, 1.05]) { for (let i = 0; i < 5; i++) K.box('paint', red[(i + 1) % 4], x - 0.72 + i * 0.36, 1.72, 0.16, 0.35, 3.75, 0.05, { bev: 0.3 }); const f = (a, b, w = 0.17) => K.bar('paint', PAL.cream, [x + a[0], a[1], 0.21], [x + b[0], b[1], 0.21], 0.05, w); f([-0.9, 0], [0.9, 0]); f([-0.9, 3.5], [0.9, 3.5]); f([-0.82, 0], [-0.82, 3.5]); f([0.82, 0], [0.82, 3.5]); f([-0.8, 0.05], [0.8, 3.45]); f([0.8, 0.05], [-0.8, 3.45]); }
  plate(0, 3.72 - 1.98, 0.08, 3.5, 3.96);
  // loft: open shutters, hay, hoist beam with a rope
  K.box('misc', '#2a1a14', 0, 6.07, -0.5, 1.9, 1.75, 0.1); plate(0, 6.07, 0.08, 1.9, 1.75); for (const x of [-0.5, 0.45]) K.box('straw', '#d2a94f', x, 5.45, -0.15, 0.85, 0.46, 0.5); for (const s of [-1, 1]) K.on(turn(s * 0.98, 6.07, 0.1, 0, s * -0.45, 0), () => { K.box('paint', red[0], s * 0.48, 0, 0, 0.92, 1.7, 0.05); K.bar('paint', PAL.cream, [s * 0.06, -0.8, 0.04], [s * 0.9, 0.8, 0.04], 0.03, 0.13); });
  K.box('wood', '#6f5238', 0, 8.3, 0.7, 0.16, 0.2, 1.7); K.tube('rope', '#cfae74', [V(0, 8.2, 1.35), V(0.02, 6.6, 1.36), V(0, 5.3, 1.34)], 0.022, 4); K.tube('steel', '#5b5f5d', [V(0, 5.3, 1.34), V(0.06, 5.18, 1.34), V(0, 5.1, 1.34), V(-0.06, 5.16, 1.34)], 0.02, 4);
  // side windows, cupola, weathervane
  for (const s of [-1, 1]) for (const z of [-3, -6.5, -10]) { K.box('misc', '#3a3f45', s * 5.05, 2.3, z, 0.04, 1.0, 0.9); for (const q of [-0.5, 0.5]) { K.box('paint', PAL.cream, s * 5.08, 2.3 + q, z, 0.06, 0.12, 1.12); K.box('paint', PAL.cream, s * 5.08, 2.3, z + q * 0.98, 0.06, 1.1, 0.12); } K.box('paint', PAL.cream, s * 5.08, 2.3, z, 0.05, 1, 0.06); }
  K.box('paint', PAL.cream, 0, 9.4, -6, 1.3, 1.0, 1.3); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) K.box('wood', '#6f5238', 0, 9.2 + i * 0.17, -6 + s * 0.66, 0.8, 0.05, 0.05); K.on(at(0, 9.88, -6, PI / 4), () => K.lathe('iron', '#8d6f5e', [[1.12, 0], [0.5, 0.42], [0, 0.95]], 4)); K.pole('steel', '#3f3a36', [0, 10.7, -6], [0, 11.8, -6], 0.03, 0.02, { n: 5 }); K.prism('steel', '#3f3a36', [[-0.5, 11.3], [0.35, 11.3], [0.35, 11.2], [0.6, 11.36], [0.35, 11.5], [0.35, 11.4], [-0.5, 11.4]], -6.02, -5.98); K.prism('steel', '#3f3a36', [[-0.25, 11.75], [-0.4, 12.15], [-0.15, 11.98], [0.08, 11.98], [0.14, 12.25], [0.26, 12.2], [0.34, 12.08], [0.24, 12.04], [0.16, 11.78], [0, 11.7]], -6.02, -5.98);
  S.put('barn', K.m.clone().multiply(turn(0, 4.52, 0.13)), 4.7, 0.95, 0, q);
}
function waterTower(K, S, q) {
  const L = [[-1, -1], [1, -1], [1, 1], [-1, 1]], leg = (k, y) => { const s = lerp(2.3, 1.45, y / 7); return [L[k % 4][0] * s, y, L[k % 4][1] * s]; };
  for (let k = 0; k < 4; k++) { K.bar('wood', '#80624a', [L[k][0] * 2.36, -0.5, L[k][1] * 2.36], leg(k, 7), 0.28, 0.28); K.box('rock', '#a39a8c', L[k][0] * 2.33, 0, L[k][1] * 2.33, 0.7, 0.5, 0.7); for (const [a, b] of [[0.7, 3.4], [3.7, 6.5]]) { K.bar('wood', '#94745a', leg(k, a), leg(k + 1, b), 0.09, 0.16, { bev: 0 }); K.bar('wood', '#94745a', leg(k + 1, a), leg(k, b), 0.09, 0.16, { bev: 0 }); } for (const y of [3.55, 6.7]) K.bar('wood', '#7a5d44', leg(k, y), leg(k + 1, y), 0.12, 0.2); }
  for (let i = 0; i < 9; i++) K.box('wood', '#7a5d44', -2.2 + i * 0.55, 7.05, 0, 0.16, 0.24, 4.9, { bev: 0 }); for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2; K.on(at(Math.sin(a) * 2.55, 7.2, Math.cos(a) * 2.55, a), () => K.box('wood', WOODS[i % 5], 0, 0, 0, 0.64, 0.05, 0.75, { bev: 0 })); } for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + 0.2; K.pole('wood', '#8a6a4a', [Math.sin(a) * 2.85, 7.2, Math.cos(a) * 2.85], [Math.sin(a) * 2.85, 8.05, Math.cos(a) * 2.85], 0.035, 0.035, { n: 4, cap: 0 }); } K.tube('wood', '#8a6a4a', Array.from({ length: 25 }, (_, i) => V(Math.sin((i / 24) * PI * 2) * 2.85, 8.05, Math.cos((i / 24) * PI * 2) * 2.85)), 0.04, 4);
  const st = ['#b79a76', '#a68a68', '#c2a682', '#ae8f6b', '#9d8262']; K.on(at(0, 7.2, 0), () => { K.lathe('wood', (i) => st[(i * 7) % 5], [[2.2, 0.03], [2.24, 1.6], [2.18, 3.3]], 30, { jag: 0.012, vary: 0.2, grain: 1 }); for (const y of [0.3, 0.95, 1.7, 2.45, 3.05]) K.tube('steel', '#6b625a', Array.from({ length: 31 }, (_, i) => V(Math.sin((i / 30) * PI * 2) * 2.265, y, Math.cos((i / 30) * PI * 2) * 2.265)), 0.032, 4);
    for (let q = 0; q < 6; q++) { const y = 3.2 + q * 0.28, R = 2.62 * (1 - q / 6.3); K.lathe('wood', (i) => ['#7a4a36', '#8a5540', '#6d4030', '#94634a'][(i * 5 + q * 3) % 4], [[R, y - 0.07], [R + 0.02, y], [Math.max(0.06, R - 0.5), y + 0.36]], 26 - q * 3, { jag: 0.03, vary: 0.3, grain: 1, skew: q * 0.3 }); } K.pole('steel', '#6b625a', [0, 4.85, 0], [0, 5.5, 0], 0.05, 0.02, { n: 5 }); K.geo('steel', PAL.mustard, new THREE.IcosahedronGeometry(0.11, 1).translate(0, 5.1, 0)); });
  K.pole('steel', '#7e8683', [0, 0, 0], [0, 7.1, 0], 0.13, 0.13, { n: 8, cap: 0 }); for (const x of [-0.24, 0.24]) K.bar('wood', '#8a6a4a', [x + 1.1, 0, 2.6], [x + 1.1, 10.3, 2.42], 0.06, 0.08, { bev: 0 }); for (let i = 1; i < 25; i++) K.box('wood', '#a5825b', 1.1, i * 0.41, 2.6 - i * 0.0072, 0.46, 0.04, 0.05, { bev: 0 }); // ladder
  S.put('town', K.m.clone().multiply(turn(0, 8.9, 2.265)), 3.1, 1.12, 2.265, q);
}
function truck(K, col, load) { // nose along +x, 4.9 m
  K.box('steel', '#3b3a38', -0.05, 0.5, 0, 4.5, 0.16, 1.2, { bev: 0 }); K.prism('steel', col, [[-2.4, 0.55], [2.05, 0.55], [2.25, 0.7], [2.28, 1.0], [2.05, 1.16], [0.8, 1.26], [-2.4, 1.0]], -0.8, 0.8); K.prism('steel', col, [[-0.82, 1.0], [0.86, 1.22], [0.5, 1.84], [0.32, 1.93], [-0.6, 1.95], [-0.8, 1.86]], -0.74, 0.74); const gl = '#33424a';
  for (const s of [-1, 1]) { K.on(at(0, 0, s * 0.745), () => { K.prism('misc', gl, [[-0.62, 1.32], [0.62, 1.32], [0.4, 1.78], [-0.62, 1.8]], -0.012, 0.012); K.box('steel', col, 0.0, 1.55, 0, 0.06, 0.5, 0.04); }); K.box('steel', '#c9c4b4', 0.05, 1.14, s * 0.8, 0.14, 0.03, 0.03); K.pole('steel', '#c9c4b4', [0.72, 1.32, s * 0.76], [0.78, 1.42, s * 0.98], 0.012, 0.012, { n: 4 }); K.box('steel', '#c9c4b4', 0.78, 1.45, s * 1.0, 0.03, 0.17, 0.13);
    for (const x of [-1.45, 1.4]) { const arc = (R, a) => [x + Math.cos(a) * R, 0.42 + Math.sin(a) * R]; K.prism('steel', col, [...Array.from({ length: 8 }, (_, i) => arc(0.56, (i / 7) * PI)), ...Array.from({ length: 8 }, (_, i) => arc(0.43, PI - (i / 7) * PI))], s > 0 ? 0.72 : -1.0, s > 0 ? 1.0 : -0.72); K.pole('misc', '#2b2725', [x, 0.36, s * 0.7], [x, 0.36, s * 0.95], 0.37, 0.37, { n: 14 }); K.pole('steel', '#cfc7b0', [x, 0.36, s * 0.9], [x, 0.36, s * 0.97], 0.2, 0.14, { n: 9 }); }
    K.box('steel', col, -1.6, 1.2, s * 0.77, 1.58, 0.42, 0.06); K.box('steel', '#c9c4b4', -1.6, 1.42, s * 0.77, 1.6, 0.04, 0.08); K.pole('steel', '#c9c4b4', [2.2, 0.98, s * 0.56], [2.33, 0.98, s * 0.56], 0.15, 0.15, { n: 9 }); K.pole('misc', '#fff0cf', [2.33, 0.98, s * 0.56], [2.35, 0.98, s * 0.56], 0.115, 0.1, { n: 9 }); K.box('misc', '#a8322a', -2.42, 1.0, s * 0.66, 0.03, 0.18, 0.1); }
  K.bar('misc', gl, [0.7, 1.34, 0], [0.47, 1.76, 0], 1.28, 0.03, { up: [0.88, 0.48, 0], bev: 0 }); K.box('steel', col, -2.38, 1.2, 0, 0.06, 0.42, 1.5); for (let i = 0; i < 5; i++) K.box('steel', '#c9c4b4', 2.29, 0.76 + i * 0.075, 0, 0.03, 0.03, 0.78, { bev: 0 }); for (const x of [2.36, -2.5]) K.box('steel', '#b9b4a6', x, 0.56, 0, 0.12, 0.17, 1.86);
  if (load) for (const [x, y, z, q] of [[-1.3, 1.25, -0.3, 0], [-1.95, 1.25, 0.2, 1], [-1.35, 1.25, 0.35, 0], [-1.55, 1.7, 0, 0.3]]) K.on(at(x, y, z, q), () => bale(K)); else { K.pole('misc', '#2b2725', [-1.9, 1.12, 0.1], [-1.9, 1.34, 0.12], 0.36, 0.36, { n: 12 }); K.box('wood', '#8a6a4a', -1.2, 1.2, -0.3, 0.5, 0.3, 0.4); }
}
function bale(K, s = 1) { K.box('straw', ['#e2b066', '#d9a254', '#e8bc7c'][Math.floor(K.r() * 3)], 0, 0, 0, 1.02 * s, 0.46 * s, 0.5 * s, { bev: 0.2 }); for (const x of [-0.25, 0.25]) K.box('rope', '#8a5a34', x * s, 0, 0, 0.022, 0.475 * s, 0.515 * s, { bev: 0.6 }); }
function trailer(K) {
  K.box('steel', '#5a5f5c', 0, 0.62, 0, 5.4, 0.14, 1.9); K.box('steel', '#b8b4a6', 0, 0.95, 0.95, 5.3, 0.5, 0.05).box('steel', '#b8b4a6', 0, 0.95, -0.95, 5.3, 0.5, 0.05); for (const s of [-1, 1]) { for (const y of [1.36, 1.66, 1.98, 2.34]) K.box('steel', y > 2.2 ? PAL.red : '#c5c0b0', 0, y, s * 0.96, 5.3, y > 2.2 ? 0.3 : 0.17, 0.05); for (let i = 0; i < 7; i++) K.box('steel', '#8f8f86', -2.62 + i * 0.873, 1.6, s * 0.97, 0.07, 1.85, 0.08); for (const x of [-0.95, -0.1]) { K.pole('misc', '#2b2725', [x, 0.36, s * 0.86], [x, 0.36, s * 1.1], 0.37, 0.37, { n: 12 }); K.pole('steel', '#cfc7b0', [x, 0.36, s * 1.05], [x, 0.36, s * 1.12], 0.19, 0.13, { n: 8 }); } K.prism('steel', PAL.red, [[-1.5, 0.75], [0.45, 0.75], [0.4, 0.95], [-1.45, 0.95]], s > 0 ? 0.9 : -1.16, s > 0 ? 1.16 : -0.9); }
  K.box('iron', '#c5c0b0', 0, 2.52, 0, 5.5, 0.05, 2.04); K.box('steel', '#a9a598', 2.68, 1.6, 0, 0.06, 1.8, 1.86); for (let i = 0; i < 5; i++) K.box('steel', '#a9a598', -2.68, 0.85 + i * 0.36, 0, 0.05, 0.16, 1.86); for (const s of [-1, 1]) K.bar('steel', '#5a5f5c', [2.6, 0.6, s * 0.7], [3.9, 0.55, 0], 0.1, 0.12); K.pole('steel', '#5a5f5c', [3.7, 0, 0], [3.7, 0.7, 0], 0.04, 0.04, { n: 6 }); K.box('straw', '#d2a94f', -0.5, 0.75, 0, 4, 0.12, 1.6);
}
function tent(K, w, h, c1, c2, n = 16) { // ring tent: striped wall, swept roof, scalloped edge, poles, guys, pennant
  const f = (i) => (i % 2 ? c1 : c2); K.lathe('cloth', f, [[w * 0.95, -0.2], [w * 0.94, h * 0.42]], n, { grain: 1 }).lathe('cloth', f, [[w * 1.06, h * 0.41], [w * 0.72, h * 0.53], [w * 0.4, h * 0.7], [w * 0.16, h * 0.89], [w * 0.04, h]], n, { grain: 1 });
  for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, b = ((i + 1) / n) * PI * 2, R = w * 1.065, P = (t, y) => { const q = lerp(a, b, t); return V(Math.sin(q) * R, y, Math.cos(q) * R); }; K.grid('cloth', 4, 1, (u, v) => P(u, h * 0.412 - v * h * 0.075 * Math.sqrt(Math.max(0.02, 1 - (2 * u - 1) ** 2))), () => f(i + 1), (u, v) => [v, u], { flip: true, W: (u, v) => v * 0.25 }); if (i % 2 === 0) { const e = P(0, h * 0.41), q = V(Math.sin(a) * w * 1.5, 0, Math.cos(a) * w * 1.5); K.tube('rope', '#cbb283', [e, q], 0.025, 3); K.pole('wood', '#6d5138', [q.x, -0.2, q.z], [q.x * 1.02, 0.35, q.z * 1.02], 0.05, 0.05, { n: 4 }); } }
  K.pole('wood', '#7f6044', [0, h * 0.95, 0], [0, h * 1.22, 0], 0.05, 0.03, { n: 5 }); K.grid('cloth', 4, 1, (u, v) => V(u * w * 0.34, h * 1.2 - (v - 0.5) * (1 - u) * w * 0.16 - w * 0.08, Math.sin(u * 5) * 0.08), () => PAL.red, (u, v) => [u, v], { W: (u) => u });
}
function stall(K, c, r) { K.box('wood', '#8a6a4a', 0, 0.5, 1, 3.4, 1, 0.1); for (let i = 0; i < 9; i++) K.box('paint', i % 2 ? c : PAL.cream, -1.5 + i * 0.375, 0.52, 1.07, 0.36, 1.02, 0.04); K.box('wood', '#a5825b', 0, 1.05, 1.05, 3.6, 0.07, 0.5); for (const x of [-1.65, 1.65]) for (const z of [-0.9, 1]) K.box('wood', '#7f6044', x, 1.3, z, 0.12, 2.6, 0.12); K.box('wood', '#6f4a36', 0, 1.3, -0.95, 3.3, 2.6, 0.06); for (let i = 0; i < 9; i++) K.grid('cloth', 1, 3, (u, v) => V(-1.95 + (i + u) * 0.433, 2.95 - Math.max(0, v - 0.0) * 0.55 - (v > 0.9 ? 0.16 * Math.sin(u * PI) + 0.1 : 0), -1 + Math.min(v, 0.72) * 3.6), () => (i % 2 ? c : PAL.cream), (u, v) => [v * 2.6, u * 0.4], { flip: true }); for (let i = 0; i < 6; i++) K.geo('cloth', ['#e79aa4', PAL.mustard, PAL.sage, PAL.denim][i % 4], new THREE.IcosahedronGeometry(0.2 + r() * 0.08, 0).translate(-1.3 + i * 0.52, 1.7 + (i % 2) * 0.4, -0.7)); }
function mesa(K, x, z, R, H, seed, haze = 0, n = 26) { // talus skirt, banded cliffs, a flat broken top
  const r = rng(seed), o = seed * 3.7, band = ['#c7895a', '#a9553a', '#c98e5f', '#b5623f', '#d9a878', '#9d4c36', '#bf7a50', '#d3a071', '#a5583d'], tint = new THREE.Color('#c79a92'), rad = (u, v) => { const a = u * PI * 2, f = 0.72 + 0.36 * n1(Math.cos(a) * 1.4 + o, Math.sin(a) * 1.4 + o) + 0.2 * n2(Math.cos(a) * 4 + o, Math.sin(a) * 4), g = 0.13 * (n3(u * n * 0.75 + o, v * 1.1) - 0.5) * 2 * ss(0.2, 0.45, v) + 0.03 * (n2(u * n * 2 + o, 1) - 0.5); return R * (f + g); };
  const prof = [[1.7, -0.1], [1.36, 0.1], [1.14, 0.27]], y0 = land(x, z) - 2, sq = 0.65 + r() * 0.5, tw = r() * 3; { let y = 0.36, q = 1.04; prof.push([q, y]); while (y < 0.9) { const h = 0.09 + r() * 0.2, big = r() < 0.4; y = Math.min(1, y + h); q -= 0.015 + r() * 0.02; prof.push([q, y]); if (y < 1) { q -= big ? 0.05 + r() * 0.05 : 0.012; prof.push([q, y + 0.012]); } } prof.push([q * 0.55, 1.03], [0, 1.02]); }
  K.on(at(x, y0, z, tw, 1, 1, sq), () => K.grid('rock', n, prof.length - 1, (u, v) => { const [q, y] = prof[Math.round(v * (prof.length - 1))], a = u * PI * 2, k = rad(u % 1, y) * q, top = y > 0.95 ? (n2(Math.cos(a) * 2 + o, Math.sin(a) * 2) - 0.4) * 0.12 : 0; return V(Math.sin(a) * k, H * (y + top), Math.cos(a) * k); }, (i, j) => '#' + new THREE.Color(j < 3 ? ['#b98a5c', '#bd8058', '#b87450'][j] : j > prof.length - 4 ? '#c49a66' : band[(j + seed) % 9]).lerp(tint, haze).getHexString(), (u, v) => [u * PI * 2 * R, v * H * 1.2], { vary: 0.1 }));
}

const EARTH = {}; // the painted ground is the same every time, so every arena shares it
export function buildArena(scene, { quality = 'high' } = {}) {
  const low = quality === 'low', r = rng(11), time = { value: 0 }, hype = { value: 0.2 }, near = { value: 0 }, root = new THREE.Group(), junk = [], glows = [], put = (o) => (root.add(o), o); scene.add(root); root.name = 'arena';
  scene.background = null; scene.fog = new THREE.Fog(HAZE, 34, 250); put(sky(scene)); const sun = lights(scene, SUN.toArray(), 0, { map: low ? 2048 : 4096, area: 22.5 });
  const S = new Signs(), mats = kitMats(time), chuteMats = kitMats(time, near), h = 214;
  for (const [k, l, o] of [['dewey', [["DEWEY'S DISCOUNT DENTISTRY", 150, PAL.red], ["You'll be back.", 120, PAL.ink, 1]], {}], ['chili', [["AUNT CAROL'S CHILI", 160, PAL.cream], ['Hotter than it needs to be.', 104, '#f0c869', 1]], { bg: '#a63d2f', border: PAL.cream }], ['colt', [["COLT'S USED TRUCKS", 158, PAL.cream], ['One careful owner. Not him.', 108, '#f0c869', 1]], { bg: '#3e5c76', border: PAL.cream }], ['ropes', [["EARL'S USED ROPES", 160, PAL.ink], ['Some knots included.', 112, PAL.red, 1]], { bg: '#e0b659', border: PAL.ink }], ['bank', [['FIRST BANK OF DRY SPIT', 150, PAL.denim], ['Please stop asking.', 120, PAL.ink, 1]], { border: PAL.denim }], ['boots', [["BIG DON'S BOOTS", 170, PAL.cream], ['Left ones only.', 118, PAL.cream, 1]], { bg: '#6f7f4f', border: PAL.cream }], ['motel', [['DRY SPIT MOTEL', 170, PAL.red], ['Now with a door!', 122, PAL.denim, 1]], { border: PAL.mustard }], ['hats', [["HANK'S LOST HATS", 165, PAL.mustard], ['We found yours. $40.', 114, PAL.cream, 1]], { bg: '#3a2a22', border: PAL.mustard }], ['pie', [["MAMA JO'S MEAT PIE", 160, PAL.red], ['Do not ask.', 130, PAL.ink, 1]], { bg: '#efd9a8' }], ['bones', [['DR. PELL, BONES', 170, PAL.denim], ['Tenth cast is free.', 120, PAL.red, 1]], { border: PAL.denim }]]) S.add(k, 620, h, l, { boards: 2, ...o });
  for (const [k, l] of [['biscuit', [['BISCUIT IS FRIENDLY', 170, PAL.red], ['to other bulls', 84, PAL.ink, 1]]], ['taxseason', [['TAX SEASON', 180, PAL.red], ['he will find you.', 88, PAL.ink, 1]]], ['regret', [["GRANDPA'S REGRET", 172, PAL.red], ['ask Grandpa.', 88, PAL.ink, 1]]]]) S.add(k, 1010, 286, l, { boards: 2 });
  S.add('town', 1000, 361, [['DRY SPIT', 250, '#8f2f24'], ['pop. 412', 110, PAL.ink]], { bare: true }); S.add('barn', 1010, 204, [['DRY SPIT COUNTY FAIR', 122, PAL.red], ['nobody has complained in writing', 60, PAL.ink, 1]], { boards: 2 }); S.add('booth', 700, 197, [['ANNOUNCER', 170, PAL.red], ['He can hear you too.', 96, PAL.ink, 1]], { boards: 2 });
  for (const [k, t] of [['A', 'Shade by noon'], ['B', 'Bring a cushion'], ['C', 'Splash zone'], ['D', 'Dental plan required'], ['E', 'Exes of riders']]) S.add('sec' + k, 480, 158, [[`SECTION ${k}`, 190, PAL.cream], [t, 100, '#f0c869', 1]], { bg: { A: '#a63d2f', B: '#3e5c76', C: '#6f7f4f', D: '#a8742a', E: '#7a3b2a' }[k], border: null, boards: 2 });
  const signMat = new THREE.MeshStandardMaterial({ map: tex(S.c), roughness: 0.85, alphaTest: 0.45 });

  // close things: merged, casting live shadows
  const K = new Kit(3), mounds = fence(K, S, r), seats = [], C = new Kit(7), G = new Kit(9);
  [[0, 'C'], [-0.98, 'B'], [0.98, 'D'], [-1.95, 'A'], [1.95, 'E']].forEach(([a, l]) => stand(K, S, a, l, seats, r));
  booth(K, S, 0, r); strings(K, r, glows); for (const [x, z, y, q] of [[-10.4, -5.9, 0.23, 0.6], [-10.9, -5.2, 0.23, 1.1], [-10.6, -5.6, 0.69, 0.8], [13.9, -4.9, 0.23, 1.5], [-9.6, 11.3, 0.23, 0.3], [-18.5, 7.2, 0.23, 0.4], [-19.5, 7.6, 0.23, 1.4]]) K.on(at(x, y, z, q), () => bale(K)); K.build(mats, root);
  const chuteG = put(new THREE.Group()); chute(C, S); C.build(chuteMats, chuteG);
  const gateG = new THREE.Group(); gateG.position.set(-7.5, 0, -0.86); gateParts(G, S); G.build(chuteMats, gateG); chuteG.add(gateG);
  const signs = {}; for (const k of ['biscuit', 'taxseason', 'regret']) { const q = { p: [], n: [], t: [], i: [], k: 0 }; S.put(k, turn(-7.352, 3.65, 0, 0, PI / 2, 0), 3.1, 0.84, 0, q); signs[k] = S.mesh(signMat, q); signs[k].visible = k === 'biscuit'; chuteG.add(signs[k]); }

  // far things: seen once by backdrop(), their shadows are painted into the land
  const mid = put(new THREE.Group()), far = put(new THREE.Group());
  const up = (x, z) => land(x, z), barnAt = [-25, -39, 0.06], spots = [], casters = [], distant = { p: [], n: [], t: [], i: [], k: 0 }, key = 'ring' + (low ? 'low' : ''); { const p = V(0.2, 2.9, -1.2).applyMatrix4(at(barnAt[0], up(barnAt[0], barnAt[1]), barnAt[1], barnAt[2])); glows.push([p.x, p.y, p.z, 3.4]); }
  const okay = (x, z) => { const q = Math.hypot(x, z); return q > 26 && !(x < -14 && x > -40 && Math.abs(z - 3) < 18) && Math.hypot(x - barnAt[0], z - barnAt[1] - 3) > 10 && Math.hypot(x - 5, z + 45) > 4 && Math.hypot(x - 40, z - 5) > 17; };
  if (!painted(key)) {
    const F = new Kit(5), place = (x, z, ry, fn, sink = 0.06) => { const y = up(x, z) - sink, o = F.base; F.base = y; F.on(at(x, y, z, ry), fn); F.base = o; };
    place(...barnAt, () => barn(F, S, distant), 0.12);
    place(5, -45, -0.1, () => waterTower(F, S, distant), 0.1); place(-31, -8.5, 0.35, () => trailer(F)); place(-37.5, -11, 0.36, () => truck(F, '#6f8f8a', 1)); place(-29.5, 11, -0.5, () => truck(F, '#a8503a')); place(-33, 16, -0.62, () => truck(F, '#d8c39a', 1)); place(-27, 19.5, -0.4, () => truck(F, '#5d7285'));
    for (const [x, z, q] of [[-16, -30, 0.2], [-15.3, -31.2, 0.5], [-17.2, -30.6, 1.2], [-16.3, -30.5, 0.4, 1], [-34, -25, 0.2], [-35, -24, 1.0], [34, 2, 0.4], [35.2, 2.6, 1.2]]) place(x, z, q, () => F.on(at(0, 0.28 + (x === -16.3 ? 0.46 : 0), 0), () => bale(F)));
    for (const [x, z, w, hh, a, b] of [[42, 17, 5.2, 6.6, PAL.red, PAL.cream], [37, -16, 4, 5.4, PAL.mustard, PAL.cream], [56, 4, 6.4, 8, PAL.denim, PAL.cream], [30, 33, 3.6, 5, PAL.sage, PAL.cream]]) place(x, z, w, () => tent(F, w, hh, a, b)); for (const [x, z, q, c] of [[33, 8.5, -1.7, PAL.red], [33.5, 13.5, -1.9, PAL.sage], [31.5, -9, -1.3, PAL.denim], [47, -9, -1.2, PAL.mustard]]) place(x, z, q, () => stall(F, c, r));
    // field fences, round bales, telegraph line along the road
    const run = (a, b, col) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 4.4); let q; for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n), y = up(x, z), p = V(x, y, z); F.base = y; F.pole('wood', col, [x, y - 0.2, z], [x + (r() - 0.5) * 0.14, y + 1.35, z + (r() - 0.5) * 0.14], 0.09, 0.07, { n: 5, cap: 2 }); if (q) for (const k of [0.55, 1.1]) F.bar('wood', col, [q.x, q.y + k + (r() - 0.5) * 0.12, q.z], [p.x, p.y + k + (r() - 0.5) * 0.12, p.z], 0.05, 0.14, { bev: 0, cap: 0 }); q = p; } };
    run([-46, -30], [-34, -58], '#8b7355'); run([-34, -58], [2, -66], '#94795a'); run([14, -58], [52, -36], '#8b7355'); run([52, -36], [72, -20], '#94795a'); run([-52, 18], [-60, -24], '#8b7355'); run([-20, 38], [26, 44], '#94795a'); run([26, 44], [64, 52], '#8b7355'); run([-20, 38], [-58, 46], '#94795a');
    for (let i = 0; i < 13; i++) { const x = 36 + (i % 5) * 11 + r() * 5, z = -78 + Math.floor(i / 5) * 12 + r() * 5; place(x, z, r() * 3, () => F.on(turn(0, 0.72, 0, PI / 2, 0, 0), () => F.lathe('straw', '#cda24e', [[0, -0.62], [0.72, -0.62], [0.78, -0.5], [0.78, 0.5], [0.72, 0.62], [0, 0.62]], 12))); }
    { let q; const path = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => V(x, 0, z + 5))); for (let i = 0; i < 11; i++) { const p = path.getPoint(0.12 + i * 0.075); p.y = up(p.x, p.z); F.base = p.y; const T = path.getTangent(0.12 + i * 0.075), a = Math.atan2(T.x, T.z), H = 7.2, lean = (r() - 0.5) * 0.3, tip = V(p.x + lean, p.y + H, p.z), arm = V(Math.cos(a), 0, -Math.sin(a)); F.pole('wood', '#6f553f', [p.x, p.y - 0.3, p.z], tip.toArray(), 0.15, 0.1, { n: 6, cap: 2 }); const e = [-0.95, 0, 0.95].map((k) => tip.clone().addScaledVector(arm, k).add(V(0, -0.5, 0))); F.bar('wood', '#6f553f', e[0].toArray(), e[2].toArray(), 0.12, 0.14); e.forEach((v) => { F.pole('misc', '#8fb0a4', [v.x, v.y + 0.05, v.z], [v.x, v.y + 0.22, v.z], 0.05, 0.035, { n: 5 }); v.y += 0.2; }); if (q) e.forEach((v, k) => F.tube('misc', '#3a322c', wire(q[k], v, 0.75, 8), 0.02, 3)); q = e; } }
    // buttes in three ranges, each paler than the last, and long low ridges behind
    const FF = new Kit(6, false); for (const [x, z, R, H, s, k, n] of [[-46, -108, 17, 21, 1, 0.12], [-86, -86, 13, 15, 2, 0.1], [34, -124, 21, 25, 3, 0.14], [70, -110, 11, 17, 4, 0.14], [122, -52, 19, 23, 5, 0.12], [128, 20, 15, 16, 6, 0.12], [-124, -22, 20, 22, 7, 0.14], [-112, 34, 12, 14, 8, 0.12], [-66, 118, 17, 17, 9, 0.12], [48, 122, 22, 18, 10, 0.14], [4, -168, 34, 33, 11, 0.34, 22], [-104, -146, 30, 30, 12, 0.36, 22], [128, -132, 32, 34, 13, 0.36, 22], [184, -24, 30, 32, 14, 0.36, 22], [-178, 12, 32, 34, 15, 0.36, 22], [-138, 112, 30, 26, 16, 0.36, 22], [118, 122, 34, 26, 17, 0.36, 22], [-6, 176, 38, 24, 18, 0.36, 22]]) mesa(FF, x, z, R, H, s, k, n || 28);
    const ridge = (R, y, hh, col, seed) => FF.on(at(0, 0, 0), () => FF.grid('rock', 72, 2, (u, v) => { const a = u * PI * 2, q = R * (1 - v * 0.04 + (v < 0.4 ? -0.1 : 0)), t = n1(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + seed) * 0.65 + n2(Math.cos(a) * 13 + seed, Math.sin(a) * 13) * 0.35; return V(Math.cos(a) * q, y + v * hh * (0.25 + t * 0.9), Math.sin(a) * q); }, () => col, (u, v) => [u * R * 6.28, v * hh], { flip: false, vary: 0.05 })); ridge(212, 0, 24, '#b98f7f', 3); ridge(236, 4, 40, '#c39c94', 8);
    // trees: cottonwoods near, a broken line of them far off
    const tree = (x, z, s) => { spots.push([x, z, s * 2, s * 5]); place(x, z, r() * 6, () => { const H = s * 2.4; F.pole('wood', '#6f5a48', [0, -0.3, 0], [s * 0.2, H, 0], s * 0.2, s * 0.13, { n: 6, cap: 0 }); F.pole('wood', '#6f5a48', [s * 0.12, H * 0.62, 0], [s * 0.95, H * 1.15, s * 0.4], s * 0.1, s * 0.05, { n: 5, cap: 0 }); F.pole('wood', '#6f5a48', [s * 0.12, H * 0.7, 0], [-s * 0.8, H * 1.2, -s * 0.2], s * 0.09, s * 0.05, { n: 5, cap: 0 }); leaves(F, ['#8b8a45', '#76803f', '#a08a3f', '#6f7a44'][Math.floor(r() * 4)], 0, H * 1.45, 0, s * 1.75, s * 1.5, 8, r); }); };
    for (const [x, z, s] of [[-37, -33, 1.7], [-12, -47, 1.5], [-33, 21, 1.35], [22, -44, 1.6], [27, 40, 1.5], [-3, 45, 1.7], [-44, 6, 1.6], [46, -24, 1.4], [-16.5, -52, 1.2], [62, 22, 1.6]]) tree(x, z, s);
    casters.push(...F.build(mats, mid, false)); FF.build(mats, far, false);
    const B = new Kit(15, false); leaves(B, '#ffffff', 0, 0.42, 0, 0.7, 0.72, 5, rng(4), 0); const bush = B.geometry('leaf'), BM = mats.leaf, scrub = [], line = [];
    for (let i = 0; i < 150; ) { const a = r() * 6.283, q = 26 + r() ** 1.5 * 46, x = Math.cos(a) * q, z = Math.sin(a) * q; i++; if (!okay(x, z)) continue; const s = 0.6 + r() * 0.9; scrub.push([turn(x, up(x, z) - 0.05, z, 0, r() * 6, 0).scale(V(s * (0.9 + r() * 0.5), s * (0.7 + r() * 0.5), s)), ['#8a8a5a', '#9c9156', '#77805a', '#a8935c'][i % 4]]); spots.push([x, z, s * 0.7, s * 1]); }
    for (let i = 0; i < 120; i++) { const k = Math.floor(i / 10), a = k * 0.53 + (i % 10) * 0.028 + r() * 0.02, q = 84 + ((k * 37) % 34) + r() * 5, x = Math.cos(a) * q, z = Math.sin(a) * q, s = 3.4 + r() * 3; line.push([at(x, up(x, z) - s * 0.1, z, r() * 6, s * 1.1, s * (1 + r() * 0.4), s), ['#7f7d47', '#6f7444', '#8d8147'][i % 3]]); spots.push([x, z, s * 0.8, s * 1.3]); }
    mid.add(instanced(bush, BM, scrub)); far.add(instanced(bush, BM, line));

    // the big wheel and the wind pump, caught mid turn
    const wheelAt = [60, 22], ferris = new THREE.Group(), W = new Kit(17, false), WR = 8.5; ferris.position.set(wheelAt[0], up(...wheelAt) + WR + 2, wheelAt[1]); ferris.rotation.y = -1.2; const legs = new Kit(18, false);
    for (const z of [-0.95, 0.95]) { for (const q of [WR, WR * 0.62]) W.tube('steel', PAL.cream, Array.from({ length: 33 }, (_, i) => V(Math.cos((i / 32) * 2 * PI) * q, Math.sin((i / 32) * 2 * PI) * q, z)), q === WR ? 0.13 : 0.08, 4); for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, c = Math.cos(a), s = Math.sin(a), b = a + 0.26; W.bar('steel', i % 2 ? PAL.red : PAL.cream, [0, 0, z], [c * WR, s * WR, z], 0.1, 0.16, { bev: 0, cap: 0 }).bar('steel', PAL.cream, [c * WR * 0.62, s * WR * 0.62, z], [Math.cos(b) * WR, Math.sin(b) * WR, z], 0.05, 0.08, { bev: 0, cap: 0 }); W.on(M4().makeTranslation(c * WR, s * WR, z * 1.1).scale(V(0.13, 0.13, 0.13)), () => W.geo('glow', '#ffe2a0', new THREE.OctahedronGeometry(1, 0))); } legs.bar('steel', PAL.red, [-4.6, -WR - 2.4, z * 1.9], [0, 0, z * 1.25], 0.3, 0.3).bar('steel', PAL.red, [4.6, -WR - 2.4, z * 1.9], [0, 0, z * 1.25], 0.3, 0.3).bar('steel', PAL.cream, [-2.8, -WR * 0.72, z * 1.6], [2.8, -WR * 0.72, z * 1.6], 0.14, 0.18); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI; W.pole('steel', PAL.cream, [Math.cos(a) * WR, Math.sin(a) * WR, -1], [Math.cos(a) * WR, Math.sin(a) * WR, 1], 0.07, 0.07, { n: 5, cap: 0 }); } W.pole('steel', PAL.mustard, [0, 0, -1.4], [0, 0, 1.4], 0.55, 0.55, { n: 10 }); legs.box('wood', '#8a6a4a', 0, -WR - 1.75, 0, 8, 0.5, 5);
    mid.add(ferris); W.build(mats, ferris, false); legs.build(mats, ferris, false);
    const car = new Kit(19, false); car.lathe('steel', '#ffffff', [[0.3, -1.75], [0.72, -1.6], [0.8, -1.05], [0.76, -1.02]], 8).lathe('steel', '#f3e2c0', [[0.95, -0.35], [0.5, -0.12], [0.05, 0.02]], 8); for (const [x, z] of [[-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.6]]) car.pole('steel', '#e8dcc0', [x, -1.05, z], [x * 1.1, -0.3, z * 1.1], 0.03, 0.03, { n: 4, cap: 0 });
    const cars = instanced(car.geometry('steel'), mats.steel, Array.from({ length: 12 }, (_, i) => [M4().makeTranslation(Math.cos((i / 6) * PI) * WR, Math.sin((i / 6) * PI) * WR, 0), [PAL.red, PAL.mustard, PAL.sage, PAL.denim][i % 4]])); ferris.add(cars);
    const mill = new THREE.Group(), MK = new Kit(21), my = up(9, 40), MW = new Kit(22, false); mid.add(mill); mill.position.set(9, my, 40); mill.rotation.y = 2.75; MK.base = my; const mL = (k, y) => { const s = lerp(1.35, 0.22, y / 9); return [[-1, -1], [1, -1], [1, 1], [-1, 1]][k % 4].map((q) => q * s); };
    for (let k = 0; k < 4; k++) { const p = (j, y) => { const [x, z] = mL(j, y); return [x, y, z]; }; MK.bar('steel', '#8a8f8a', p(k, -0.3), p(k, 9), 0.09, 0.09, { bev: 0 }); for (let i = 0; i < 4; i++) { const y = i * 2.2 + 0.2; MK.bar('steel', '#8a8f8a', p(k, y), p(k + 1, y + 2.1), 0.03, 0.05, { bev: 0, cap: 0 }).bar('steel', '#8a8f8a', p(k + 1, y), p(k, y + 2.1), 0.03, 0.05, { bev: 0, cap: 0 }).bar('steel', '#8a8f8a', p(k, y + 2.15), p(k + 1, y + 2.15), 0.05, 0.05, { bev: 0, cap: 0 }); } }
    MK.box('steel', '#6d706c', 0, 9.15, 0.1, 0.34, 0.4, 0.9); MK.bar('steel', '#6d706c', [0, 9.15, -0.3], [0, 9.2, -2.2], 0.05, 0.08); MK.prism('steel', PAL.red, [[0, 0], [0, 0.01]], 0, 0.01); MK.on(turn(0, 9.2, -2.2, 0, PI / 2, 0), () => MK.prism('steel', PAL.red, [[0, -0.12], [0, 0.12], [1.1, 0.5], [1.1, -0.5]], -0.015, 0.015)); MK.lathe('wood', (i) => WOODS[i % 5], [[1.6, -0.2], [1.62, 0.55], [1.5, 0.55], [1.5, 0.35], [0, 0.35]], 14);
    for (let i = 0; i < 16; i++) MW.on(turn(0, 0, 0, 0, 0, (i / 16) * 2 * PI), () => { MW.on(turn(0, 1.02, 0, 0, 0.5, 0), () => MW.prism('steel', i % 5 ? '#c9c4b4' : '#a9886f', [[-0.09, -0.5], [0.09, -0.5], [0.2, 0.46], [-0.2, 0.46]], -0.01, 0.01)); }); for (const q of [0.62, 1.3]) MW.tube('steel', '#8a8f8a', Array.from({ length: 17 }, (_, i) => V(Math.cos((i / 16) * 2 * PI) * q, Math.sin((i / 16) * 2 * PI) * q, 0)), 0.02, 4); MW.pole('steel', '#6d706c', [0, 0, -0.2], [0, 0, 0.12], 0.13, 0.1, { n: 8 });
    MK.build(mats, mill, false); const vane = new THREE.Group(); vane.position.set(0, 9.15, 0.62); vane.rotation.z = 0.2; MW.build(mats, vane, false); mill.add(vane);
    root.updateMatrixWorld(true); [ferris, mill].forEach((g) => g.traverse((o) => o.isMesh && !o.isInstancedMesh && casters.push(o))); mid.add(S.mesh(signMat, distant));
  }

  // the ground wears the shadows of all of that
  const [farT, nearT] = (EARTH[key] ??= [tex(landMap(low ? 1024 : 2048, casters.filter((o) => o.name !== 'rope'), spots), { flipY: false }), arenaMap(low ? 1024 : 2048)]); junk.push(signMat.map); put(ground(farT, nearT, low, 0, 24)); const outer = put(ground(farT, nearT, low, 24, 80)); far.add(ground(farT, nearT, low, 80, 215)); far.children.at(-1).material.depthWrite = true;
  const signMesh = put(S.mesh(signMat)); signMesh.name = 'signs';

  // scatter: soil at the posts, clods, stones, straw, grass
  const soil = surface('dirt', '#ffffff', { size: 1.4 }); put(instanced(new THREE.IcosahedronGeometry(1, 0), soil, mounds)); const bits = [], stalks = [];
  for (let i = 0; i < (low ? 260 : 560); i++) { const a = r() * 6.283, q = i % 3 ? Math.sqrt(r()) * 12.7 : 12.4 + r() * 11, s = i % 3 ? 0.012 + r() ** 3 * 0.034 : 0.02 + r() ** 2 * 0.1, x = Math.cos(a) * q, z = Math.sin(a) * q; bits.push([turn(x, up(x, z) + s * 0.1, z, r() * 6, r() * 6, 0).scale(V(s * (1 + r() * 0.6), s * 0.8, s)), i % 3 ? ['#a5784c', '#936a42', '#b98b5e'][i % 9 % 3] : ['#a39079', '#b59a7c', '#8f7b66'][(i / 3) % 3 | 0]]); }
  for (let i = 0; i < (low ? 260 : 620); i++) { const c = [[-12.6, 0, 5, 3], [-9.5, -5, 3, 2], [0, 0, 24, 24], [-9, 8, 3, 3]][i % 4], x = c[0] + (r() + r() - 1) * c[2], z = c[1] + (r() + r() - 1) * c[3]; stalks.push([turn(x, up(x, z) + 0.012, z, 0, r() * 6, (r() - 0.5) * 0.3).scale(V(0.07 + r() * 0.16, 1, 1)), ['#dcbc74', '#c9a257', '#e8cf94'][i % 3]]); }
  put(instanced(new THREE.OctahedronGeometry(1, 0), soil, bits)); put(instanced(new THREE.PlaneGeometry(1, 0.011).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), stalks));
  const grass = [], G1 = ['#b99f55', '#a8964c', '#c9ae66', '#8f8a47', '#7f8344'], tuftAt = (x, z, s, k) => grass.push([turn(x, up(x, z) - 0.02, z, (r() - 0.5) * 0.2, r() * 6, 0, s), G1[k % 5]]);
  for (let i = 0; i < (low ? 160 : 380); i++) { const a = r() * 6.283; if (chuteSide(a) < 0.34) continue; const q = i % 7 ? 13.0 + r() * r() * 1.6 : 12.72 + r() * 0.15; tuftAt(Math.cos(a) * q, Math.sin(a) * q, 0.14 + r() * 0.34, i); } // weeds on the rail
  const blades = tuft(low ? 5 : 6, 5), GM = GRASS(time); put(instanced(blades, GM, grass)); grass.length = 0;
  if (!painted(key)) for (let i = 0; i < 900; i++) { const a = r() * 6.283, q = 26 + r() ** 1.5 * 40, x = Math.cos(a) * q, z = Math.sin(a) * q; if (okay(x, z)) tuftAt(x, z, 0.4 + r() * 0.7, i); } if (grass.length) mid.add(instanced(blades, GM, grass));

  // soft dark patches under what stands on the ground
  const soft = contact(1, 1, 0.42), pads = []; for (const [a, x, , z] of POLES) pads.push([at(x, 0.02, z, a, 0.45, 1, 0.45)]); for (let i = 0; i <= BAYS; i++) { const [x, , z] = ring(PI + GAP + (i / BAYS) * (2 * PI - 2 * GAP), 13); pads.push([at(x, 0.05, z, 0, 0.42, 1, 0.42)]); }
  for (const [x, z, w, d] of [[-9.7, 1.62, 2.1, 0.95], [-9.4, 0, 2.3, 1.0], [-9.0, -1.75, 0.5, 0.5], [-9.7, -1.7, 0.5, 0.5], [-10.6, -5.6, 0.95, 0.8], [15.5, -8.3, 2.1, 1.8], [-7.5, -0.97, 0.36, 0.36], [-7.5, 0.97, 0.36, 0.36], [13.9, -4.9, 0.8, 0.5], [-9.6, 11.3, 0.8, 0.5]]) pads.push([at(x, 0.014, z, 0, w, 1, d)]); const padM = put(instanced(soft.geometry, soft.material, pads)); padM.renderOrder = 1; padM.receiveShadow = false;

  // lamps and bulbs glow a little
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glows.flatMap((q) => q.slice(0, 3)), 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(glows.map((q) => q[3]), 1)); const p = put(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: soft.material.map }, uT: time, h: { value: 800 } }, vertexShader: 'attribute float aS;varying float a;uniform float uT,h;void main(){vec4 p=modelViewMatrix*vec4(position,1.);a=.9+.1*sin(uT*3.+position.x*7.);gl_PointSize=min(h*.2,aS*h*1.05/-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform sampler2D t;varying float a;void main(){float k=texture2D(t,gl_PointCoord).a;gl_FragColor=vec4(vec3(1.,.72,.36)*k*k*.1*a,1.);\n#include <colorspace_fragment>\n}' }))); p.frustumCulled = false; p.renderOrder = 7; p.onBeforeRender = (R) => { p.material.uniforms.h.value = R.getDrawingBufferSize(new THREE.Vector2()).y; }; }
  // dust hanging in the low sun: a warm haze behind the stands, and specks that light up when you look towards it
  { const sunU = { value: SUN }, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { s: sunU }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 s;void main(){float g=max(dot(normalize(p-vec3(0.,1.6,0.)),s),0.),y=clamp(p.y/9.,0.,1.);gl_FragColor=vec4(1.,.8+.06*g,.58,(1.-y)*(1.-y)*(.1+.3*g*g));}' }), h = put(new THREE.Mesh(new THREE.CylinderGeometry(23.5, 23.5, 9, 40, 1, true).translate(0, 4.5, 0), m)); h.renderOrder = -5; h.frustumCulled = false;
    const n = low ? 90 : 220, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [(r() - 0.5) * 25, 0.1 + r() ** 1.6 * 4.5, (r() - 0.5) * 25]).flat(), 3)); const q = put(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: time, s: sunU, h: { value: 800 } }, vertexShader: 'uniform float uT,h;uniform vec3 s;varying float a;void main(){vec3 q=position;float k=fract(position.x*7.3+position.z*3.1);q.x=mod(q.x+uT*(.14+k*.16)+12.5,25.)-12.5;q.z+=sin(uT*.3+k*40.)*.5;q.y+=sin(uT*.43+k*70.)*.22;vec4 w=modelMatrix*vec4(q,1.),p=viewMatrix*w;float g=max(dot(normalize(w.xyz-cameraPosition),s),0.);a=(.1+.75*pow(g,3.))*smoothstep(.6,2.,-p.z)*(.45+.55*sin(uT*(.8+k)+k*50.));gl_PointSize=clamp((.013+.016*k)*h/-p.z,1.2,h*.012);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float a;void main(){float d=1.-length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.8,.5)*max(0.,d)*max(0.,a),1.);}' }))); q.frustumCulled = false; q.renderOrder = 7; q.onBeforeRender = (R) => { q.material.uniforms.h.value = R.getDrawingBufferSize(new THREE.Vector2()).y; }; }
  // birds circling over the far field
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.22, 0, 0, -0.26, 0.55, 0.0, 0.04, 0.55, 0, 0.04, 0, 0, -0.26, 1.15, 0, -0.16, 0, 0, 0.22, -0.55, 0, 0.04, 0, 0, -0.26, -0.55, 0, 0.04, -1.15, 0, -0.16, 0, 0, -0.26], 3)); const m = new THREE.MeshBasicMaterial({ color: '#4a3a3a', side: THREE.DoubleSide, fog: true }); m.onBeforeCompile = (s) => { s.uniforms.uT = time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{float ph=instanceMatrix[3].x;float w=abs(position.x);transformed.y+=w*sin(uT*(5.+fract(ph)*2.)+ph)*.5*step(0.,sin(uT*.4+ph))+w*.18;float a=uT*(.05+.02*fract(ph*3.))+ph;float c=cos(a),s2=sin(a);transformed.xz=mat2(c,s2,-s2,c)*(transformed.xz+vec2(22.+8.*fract(ph*5.),0.));}'); }; put(instanced(g, m, Array.from({ length: low ? 5 : 11 }, (_, i) => [at(-30 + (i % 3) * 38 + r() * 8, 24 + r() * 14, -58 + (i % 4) * 9 + r() * 8)]))); }

  // the gate man's rope: tied to the latch end, slack across the dirt, up to his hand
  const gateSpot = { x: -5.5, z: -3.25, yaw: Math.atan2(-1.6, 3.9) }, hand = V(gateSpot.x - 0.12, 1.05, gateSpot.z + 0.28), RN = 30, RS = 5, rg = new THREE.BufferGeometry(), rp = new Float32Array(RN * RS * 3), ri = []; for (let i = 0; i < RN - 1; i++) for (let j = 0; j < RS; j++) { const q = (j + 1) % RS, m = i * RS; ri.push(m + j, m + q, m + RS + j, m + q, m + RS + q, m + RS + j); } rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setIndex(ri);
  const ropeM = surface('rope', '#dcc490', {}), rope = new THREE.Mesh(rg, ropeM); rope.castShadow = rope.receiveShadow = true; rope.frustumCulled = false; put(rope);
  const latch = V(), q0 = V(), q1 = V(), side = V(), layRope = () => {
    latch.set(0.06, 1.1, 1.66).applyAxisAngle(V(0, 1, 0), gateG.rotation.y).add(gateG.position); const d = latch.distanceTo(hand), slack = Math.max(0, 5.2 - d), P = (t, o) => { const y = lerp(latch.y, hand.y, t) - (0.55 + slack * 0.75) * 4 * t * (1 - t) * 1.6, w = Math.sin(t * PI) * Math.sin(t * 13) * (0.1 + slack * 0.16); return o.set(lerp(latch.x, hand.x, t) + side.x * w, 0.018 + (y + Math.sqrt(y * y + 0.03)) / 2, lerp(latch.z, hand.z, t) + side.z * w); };
    side.set(-(hand.z - latch.z), 0, hand.x - latch.x).normalize(); for (let i = 0; i < RN; i++) { const t = i / (RN - 1); P(t, q0); P(Math.min(1, t + 0.01), q1); q1.sub(P(Math.max(0, t - 0.01), _p)).normalize(); _x.set(-q1.z, 0, q1.x).normalize(); _y.crossVectors(_x, q1).negate(); for (let j = 0; j < RS; j++) { const a = (j / RS) * PI * 2, k = (i * RS + j) * 3, c = Math.cos(a) * 0.016, s = Math.sin(a) * 0.016; rp[k] = q0.x + _x.x * c + _y.x * s; rp[k + 1] = q0.y + _x.y * c + _y.y * s; rp[k + 2] = q0.z + _x.z * c + _y.z * s; } } rg.attributes.position.needsUpdate = true; rg.computeVertexNormals();
  };
  let gk = -1; const WIDE = 1.98, gate = {
    set(k) { k = clamp(k); if (k === gk) return; gk = k; const hit = 0.7, a = k < hit ? (k / hit) ** 1.7 : 1 - 0.075 * Math.abs(Math.sin(((k - hit) / 0.15) * PI)) * (1 - (k - hit) / 0.3); gateG.rotation.y = WIDE * a; layRope(); },
    hand, layRope, get k() { return gk; }, group: gateG, // hand: where the gate man holds the rope (world); move it, then layRope()
    rotation: { v: 0, get y() { return this.v; }, set y(v) { this.v = v; gate.set(v / -2.05); } }, // old main.js turns this one
  }; gate.set(0);

  backdrop(scene, root, [{ g: far, R: 76, blur: 0.42, lo: -0.06, foot: (a) => land(Math.cos(a) * 76, Math.sin(a) * 76), show: [outer] }, { g: mid, R: 40, blur: 0.26, cut: [outer] }], { low, key });
  seats.sort((a, b) => a.q - b.q); seats.length = 310; seats.forEach((s) => delete s.q);
  let lastT = 0, fade = 0;
  return {
    gate, seats, gateSpot, railSpot: (() => { const [x, , z] = ring(-2.45, 13.5); return { x, z, yaw: Math.atan2(-x, -z) }; })(), deckSpots: [{ x: -10.3, y: 0.955, z: 1.45, yaw: 2.6 }, { x: -9.1, y: 0.955, z: 1.4, yaw: 2.9 }], boothSpot: { x: 15.1, y: 2.93, z: -8.85, yaw: Math.atan2(-15.1, 8.85) },
    sun, time, hype, FENCE, group: root, mats,
    setSign(k) { for (const q in signs) signs[q].visible = q === (signs[k] ? k : 'biscuit'); },
    tick(dt) { if (time.value === lastT) time.value += dt; lastT = time.value; }, // leaves the clock alone if the caller already moves it
    clear(c, look, dt) { const inside = c.x > -11.9 && c.x < -6.6 && Math.abs(c.z) < 2.7 && c.y < 4.8; fade += ((inside ? 1 : 0) - fade) * (1 - Math.exp(-dt * 9)); near.value = fade < 0.02 ? 0 : fade * 1.15; }, // only what touches the lens dissolves
    dispose() { root.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material !== soft.material) [].concat(o.material).forEach((m) => m.dispose()); }); soft.material.dispose(); junk.forEach((t) => t.dispose()); Object.values(mats).forEach((m) => m.dispose()); sun.shadow.map?.dispose(); root.removeFromParent(); scene.children.filter((o) => o.isLight || o === sun.target).forEach((o) => scene.remove(o)); },
  };
}

// ---------- dust, clods, hoof prints ----------
export class Dust {
  constructor(scene, n = 240) {
    const [c, g] = canvas(256), r = rng(3); // four different puffs, lit from above and a little from the left
    for (let q = 0; q < 4; q++) { const cx = 64 + (q % 2) * 128, cy = 64 + (q >> 1) * 128; for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 15; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 30, s = (pass ? 12 : 20) + r() * 14, x = cx + Math.cos(a) * d - pass * 5, y = cy + Math.sin(a) * d * 0.9 - pass * 8, k = g.createRadialGradient(x, y, 0, x, y, s), col = ['176,176,176', '222,222,222', '255,255,255'][pass]; k.addColorStop(0, `rgba(${col},${pass ? 0.24 : 0.34})`); k.addColorStop(1, `rgba(${col},0)`); g.fillStyle = k; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); } }
    this.n = n; this.i = 0; this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.size = new Float32Array(n); this.den = new Float32Array(n);
    const geo = (this.g = new THREE.BufferGeometry()), A = (k, s) => geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); A('position', 3); A('aS', 1); A('aA', 1); A('aR', 1); for (let i = 0; i < n; i++) geo.attributes.aR.array[i] = Math.random();
    this.pts = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tex(c) }, a: { value: new THREE.Color('#f3cf9c') }, b: { value: new THREE.Color('#a67c5a') }, h: { value: 700 } },
      vertexShader: 'attribute float aS,aA,aR;uniform float h;varying float a,y,r,s;void main(){a=aA;r=aR;s=aS;y=position.y;vec4 p=modelViewMatrix*vec4(position,1.);a*=smoothstep(.5,1.6,-p.z);gl_PointSize=aS*h/-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `uniform sampler2D t;uniform vec3 a,b;varying float a_,y,r,s;void main(){vec2 q=gl_PointCoord-.5;float w=(r-.5)*2.4,c=cos(w),d=sin(w);vec2 p=mat2(c,d,-d,c)*q*(r>.5?1.:-1.);p.x*=r>.5?1.:-1.;vec4 k=texture2D(t,(clamp(p,-.49,.49)+.5+vec2(floor(r*8.)-2.*floor(r*4.),floor(fract(r*7.)*2.)))*.5);
      float g=y-q.y*s;float f=k.a*a_*smoothstep(-.02,.16,g);if(f<.004)discard;vec3 l=mix(b,a,clamp(k.r*.85-q.y*.7,0.,1.));gl_FragColor=vec4(l,f);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`.replaceAll('a_', 'al') }));
    this.pts.material.vertexShader = this.pts.material.vertexShader.replace('varying float a,y', 'varying float al,y').replace('a=aA', 'al=aA').replace('a*=', 'al*='); this.pts.frustumCulled = false; this.pts.renderOrder = 8; scene.add(this.pts);
    this.nc = 110; this.clods = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.022, 0), surface('dirt', '#8a6240', { size: 0.8 }), this.nc); this.clods.castShadow = this.clods.receiveShadow = true; this.clods.frustumCulled = false; this.cp = Array.from({ length: this.nc }, () => ({ p: V(0, -5, 0), v: V(), s: V(1, 1, 1), q: new THREE.Quaternion(), w: V(), rest: 1 })); this.ci = 0; this.cp.forEach((k, i) => this.clods.setMatrixAt(i, M4().setPosition(k.p))); scene.add(this.clods);
    // prints and scuffs: a ring of flat decals, left half a hoof, right half a scrape
    const [d, e] = canvas(256, 128); for (const [col, k] of [['255,226,178', 1.16], ['58,34,18', 1]]) for (const s of [-1, 1]) { const y = 64 + s * 21, gr = e.createRadialGradient(62, y, 4, 62, y, 46); gr.addColorStop(0, `rgba(${col},.95)`); gr.addColorStop(1, `rgba(${col},${k > 1 ? 0 : 0.35})`); e.fillStyle = gr; e.beginPath(); e.ellipse(62 + (k > 1 ? 5 : 0), y + (k > 1 ? 4 : 0), 44 * k, 17 * k, -s * 0.16, 0, 7); e.fill(); } for (let i = 0; i < 26; i++) { const y = 26 + r() * 76, a = 140 + r() * 22, w = 50 + r() * 56, gr = e.createLinearGradient(a, 0, a + w, 0), col = i % 3 ? '64,38,20' : '250,220,170'; gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.3, `rgba(${col},.42)`); gr.addColorStop(1, `rgba(${col},0)`); e.fillStyle = gr; e.fillRect(a, y, w, 3 + r() * 7); }
    const q = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2); this.np = 150; this.pi = 0; const m = new THREE.MeshStandardMaterial({ map: tex(d), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec2 aK;varying vec2 vK;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x+aK.x)*.5,uv.y);vK=aK;'); s.fragmentShader = 'varying vec2 vK;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=vK.y;'); };
    this.ka = new THREE.InstancedBufferAttribute(new Float32Array(this.np * 2), 2); q.setAttribute('aK', this.ka); this.marks = new THREE.InstancedMesh(q, m, this.np); this.marks.receiveShadow = true; this.marks.frustumCulled = false; this.marks.renderOrder = 1; for (let i = 0; i < this.np; i++) this.marks.setMatrixAt(i, M4().makeScale(0, 0, 0)); scene.add(this.marks); this.scene = scene; this.last = V(1e9, 0, 0);
  }
  spawn(x, y, z, vx, vy, vz, size, life, den) { const P = this.g.attributes.position.array, i = this.i++ % this.n; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz; this.life[i] = this.max[i] = life; this.size[i] = size; this.den[i] = den; }
  puff(p, n, power = 1) {
    const R = Math.random; for (let k = 0; k < n; k++) { const a = R() * 6.283, s = (0.3 + R() * 1.5) * power, low = k % 3; this.spawn(p.x + Math.cos(a) * 0.12, 0.05 + R() * 0.06, p.z + Math.sin(a) * 0.12, Math.cos(a) * s, (low ? 0.15 + R() * 0.4 : 0.6 + R() * 1.0) * power, Math.sin(a) * s, 0.26 + R() * 0.4 * power, 0.7 + R() * 0.9, 0.62); }
    if (n > 5) this.spawn(p.x, 0.25, p.z, (R() - 0.5) * 0.4 + 0.18, 0.12, (R() - 0.5) * 0.4 - 0.12, 0.9 + power * 0.7, 2.6 + R() * 1.6, 0.17); // haze that hangs about and drifts off with the wind
    for (let k = 0; k < n * 0.7; k++) { const c = this.cp[this.ci++ % this.nc], a = R() * 6.283, s = (0.5 + R() * 1.9) * power; c.p.set(p.x, 0.05, p.z); c.v.set(Math.cos(a) * s, 1.2 + R() * 2.3 * power, Math.sin(a) * s); const q = 0.35 + R() ** 2 * 1.35; c.s.set(q * (1 + R() * 0.5), q * (0.6 + R() * 0.4), q); c.w.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(22); c.rest = 0; }
  }
  mark(x, z, yaw, w, l, kind, a) { const i = this.pi++ % this.np; this.marks.setMatrixAt(i, _m.compose(_p.set(x, 0.008 + (i % 7) * 0.0006, z), _r.setFromAxisAngle(_y.set(0, 1, 0), yaw), _x.set(l, 1, w))); this.ka.setXY(i, kind, a); this.marks.instanceMatrix.needsUpdate = this.ka.needsUpdate = true; }
  print(x, z, yaw = 0) { this.mark(x, z, yaw, 0.17, 0.2, 0, 0.8); } // yaw is a world heading like psi: forward = (cos, 0, -sin)
  trail(p) { const d = Math.hypot(p.x - this.last.x, p.z - this.last.z), R = Math.random; if (d > 0.16) { if (d < 1.5) this.mark((p.x + this.last.x) / 2, (p.z + this.last.z) / 2, Math.atan2(-(p.z - this.last.z), p.x - this.last.x), 0.3, d * 2.2 + 0.1, 1, 0.75); this.last.copy(p); this.spawn(p.x, 0.06, p.z, (R() - 0.5) * 0.7, 0.2 + R() * 0.45, (R() - 0.5) * 0.7, 0.3 + R() * 0.3, 0.8 + R() * 0.7, 0.55); } }
  update(dt) {
    const { position: P, aS: S, aA: A } = this.g.attributes, f = Math.exp(-2.7 * dt);
    for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { A.array[i] = 0; continue; } this.life[i] -= dt; const k = Math.max(0, this.life[i] / this.max[i]), j = i * 3; this.v[j] = this.v[j] * f + 0.1 * dt; this.v[j + 1] = this.v[j + 1] * f - 0.03 * dt; this.v[j + 2] = this.v[j + 2] * f - 0.07 * dt; for (let c = 0; c < 3; c++) P.array[j + c] += this.v[j + c] * dt; S.array[i] = this.size[i] * (0.7 + 2.1 * Math.sqrt(1 - k)); A.array[i] = this.den[i] * k * Math.sqrt(k) * Math.min(1, (1 - k) * 9); }
    P.needsUpdate = S.needsUpdate = A.needsUpdate = true;
    let moved = false; for (let i = 0; i < this.nc; i++) { const c = this.cp[i]; if (c.rest) continue; moved = true; c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); c.q.multiply(_r.setFromEuler(_e.set(c.w.x * dt, c.w.y * dt, c.w.z * dt))); if (c.p.y < 0.014) { c.p.y = 0.014; if (Math.abs(c.v.y) > 0.9) { c.v.multiplyScalar(0.4); c.v.y = Math.abs(c.v.y) * 0.55; c.w.multiplyScalar(0.5); } else c.rest = 1; } this.clods.setMatrixAt(i, _m.compose(c.p, c.q, c.s)); } if (moved) this.clods.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const o of [this.pts, this.clods, this.marks]) { o.removeFromParent(); o.geometry.dispose(); o.material.map?.dispose(); o.material.uniforms?.t?.value.dispose(); o.material.dispose(); o.dispose?.(); } }
}
const _m = M4(), _r = new THREE.Quaternion(), _e = new THREE.Euler();
