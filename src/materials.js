// Every textured surface in the game. One call: surface('planks', '#8a6442', { ... }).
// A surface is a flat colour plus a tiling detail tile. The tile holds three numbers per pixel:
//   R shade (0.5 = leave the colour alone)   G height (drives the bumps)   B chip mask (paint worn through to `under`)
// The tile is projected from the object's own shape, in metres, so nothing needs UVs and a long board never stretches.
// Works on plain, instanced and skinned meshes. Photo tiles in textures/<kind>.jpg use the same three channels.
import * as THREE from 'three';

const N = 512, tiles = {};
const PHOTO = new Set(['planks', 'dirt', 'sand', 'rock', 'leather', 'metal']); // kinds that have a packed photo in textures/

// ---------- tile painters: all wrap at the edges ----------
function lattice(seed, px, py) {
  const g = new Float32Array(px * py); let a = seed * 7919 + 13;
  for (let i = 0; i < g.length; i++) { a = (Math.imul(a, 1103515245) + 12345) | 0; g[i] = ((a >>> 8) & 0xffff) / 65535; }
  return (x, y) => { // x, y in 0..1
    const u = x * px, v = y * py, i = Math.floor(u), j = Math.floor(v); let f = u - i, h = v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h);
    const q = (m, n) => g[(((n % py) + py) % py) * px + (((m % px) + px) % px)];
    return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - h) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * h;
  };
}
const fbm = (seed, px, py, oct = 4) => { const L = Array.from({ length: oct }, (_, i) => lattice(seed + i * 31, px << i, py << i)); return (x, y) => { let s = 0, w = 0, k = 1; for (const l of L) { s += l(x, y) * k; w += k; k *= 0.5; } return s / w; }; };
const cell = (seed, n) => { const A = lattice(seed, n, n), B = lattice(seed + 9, n, n); return (x, y) => { // distance to the nearest scattered point, and to the second nearest
  const u = x * n, v = y * n, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9; for (let m = -1; m < 2; m++) for (let k = -1; k < 2; k++) { const d = Math.hypot(i + m + 0.15 + 0.7 * A((i + m) / n, (j + k) / n) - u, j + k + 0.15 + 0.7 * B((i + m) / n, (j + k) / n) - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; }; };
const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const T = Math.PI * 2;

// each returns [shade, height, chip] in 0..1 for x (along the grain) and y in 0..1
const PAINT = {
  planks: () => { const g = fbm(3, 3, 48, 4), w = fbm(8, 2, 5, 3), big = fbm(5, 2, 3, 2), crack = fbm(12, 4, 26, 2); return (x, y) => { const y2 = y + (w(x, y) - 0.5) * 0.07, n = g(x, y2 - Math.floor(y2)), c = st(0.7, 0.78, crack(x, y2 - Math.floor(y2))); return [0.5 + (n - 0.5) * 0.75 + (big(x, y) - 0.5) * 0.35 - c * 0.28, 0.55 + (n - 0.5) * 0.7 - c * 0.5, 0]; }; },
  paint: () => { const g = fbm(3, 3, 40, 3), chip = fbm(21, 7, 14, 5), fade = fbm(5, 2, 3, 3); return (x, y) => { const n = g(x, y), c = st(0.64, 0.68, chip(x, y) + (n - 0.5) * 0.3); return [0.5 + (n - 0.5) * 0.16 + (fade(x, y) - 0.5) * 0.36, c ? 0.35 + (n - 0.5) * 0.5 : 0.62 + (n - 0.5) * 0.12, c]; }; },
  dirt: () => { const a = fbm(2, 3, 3, 6), b = fbm(9, 14, 14, 4), c = cell(4, 26), d = cell(6, 60); return (x, y) => { const s = 1 - st(0.12, 0.34, c(x, y)[0]), p = 1 - st(0.1, 0.3, d(x, y)[0]), n = a(x, y), m = b(x, y); return [0.5 + (n - 0.5) * 0.55 + (m - 0.5) * 0.4 + s * 0.09 - p * 0.05, 0.42 + (m - 0.5) * 0.8 + s * 0.24 + p * 0.1, 0]; }; },
  sand: () => { const a = fbm(2, 2, 2, 5), b = fbm(9, 40, 40, 3), r = fbm(14, 3, 3, 2); return (x, y) => { const w = Math.sin((y * 14 + r(x, y) * 1.6) * T) * 0.5 + 0.5, n = a(x, y); return [0.5 + (n - 0.5) * 0.45 + (b(x, y) - 0.5) * 0.3 + (w - 0.5) * 0.06, 0.5 + (b(x, y) - 0.5) * 0.5 + (w - 0.5) * 0.25, 0]; }; },
  rock: () => { const a = fbm(2, 3, 4, 6), c = cell(7, 7), s = fbm(18, 2, 22, 3); return (x, y) => { const [p, q] = c(x, y), e = st(0, 0.12, q - p), n = a(x, y), l = s(x, y); return [0.5 + (n - 0.5) * 0.7 + (l - 0.5) * 0.7 - (1 - e) * 0.06, 0.42 + e * 0.1 + (n - 0.5) * 0.8 + (l - 0.5) * 0.35, 0]; }; },
  straw: () => { const a = fbm(4, 5, 90, 3), b = fbm(11, 60, 6, 3), d = fbm(23, 5, 24, 3), e = fbm(37, 6, 20, 3), c = fbm(6, 4, 4, 3); return (x, y) => { const n = Math.max(a(x, y), d(x, 4 * y + x), e(x, 4 * y - x) * 0.98, b(x + y, y) * 0.86); return [0.5 + (n - 0.62) * 1.5 + (c(x, y) - 0.5) * 0.34, 0.2 + (n - 0.44) * 1.4, 0]; }; }, // stalks lying nearly one way, a few across
  canvas: () => { const f = fbm(5, 3, 3, 5), s = fbm(15, 2, 8, 3); return (x, y) => { const w = Math.sin(x * T * 64) * Math.sin(y * T * 64), n = f(x, y); return [0.5 + w * 0.05 + (n - 0.5) * 0.3 + (s(x, y) - 0.5) * 0.22, 0.5 + w * 0.28 + (n - 0.5) * 0.3, 0]; }; },
  denim: () => { const f = fbm(5, 4, 4, 4), t = fbm(9, 80, 80, 2); return (x, y) => { const w = Math.sin((x * 60 + y * 60) * T) * 0.5 + 0.5, n = f(x, y), k = t(x, y); return [0.46 + (w - 0.5) * 0.18 + (k - 0.5) * 0.4 + (n - 0.5) * 0.35, 0.4 + w * 0.35 + (k - 0.5) * 0.2, 0]; }; },
  cotton: () => { const f = fbm(5, 3, 3, 4), t = fbm(9, 64, 64, 2); return (x, y) => { const w = Math.sin(x * T * 80) * Math.sin(y * T * 80); return [0.5 + w * 0.03 + (t(x, y) - 0.5) * 0.12 + (f(x, y) - 0.5) * 0.2, 0.5 + w * 0.2 + (f(x, y) - 0.5) * 0.45, 0]; }; },
  leather: () => { const c = cell(5, 44), f = fbm(4, 3, 3, 5); return (x, y) => { const [p, q] = c(x, y), e = st(0, 0.22, q - p), n = f(x, y); return [0.5 + (n - 0.5) * 0.5 - (1 - e) * 0.13, 0.35 + e * 0.35 + (n - 0.5) * 0.3, 0]; }; },
  hide: () => { const a = fbm(4, 20, 110, 2), f = fbm(7, 3, 3, 5), w = fbm(9, 5, 5, 2); return (x, y) => { const y2 = y + (w(x, y) - 0.5) * 0.05, n = a(x, y2 - Math.floor(y2)), m = f(x, y); return [0.5 + (n - 0.5) * 0.34 + (m - 0.5) * 0.4, 0.5 + (n - 0.5) * 0.6, 0]; }; },
  plush: () => { const a = fbm(4, 60, 60, 3), c = cell(3, 34), f = fbm(6, 3, 3, 3); return (x, y) => { const p = c(x, y)[0], n = a(x, y); return [0.52 + (n - 0.5) * 0.35 - p * 0.14 + (f(x, y) - 0.5) * 0.14, 0.75 - p * 0.55 + (n - 0.5) * 0.4, 0]; }; },
  metal: () => { const s = fbm(4, 3, 140, 2), f = fbm(8, 3, 3, 5), r = fbm(17, 6, 6, 5); return (x, y) => { const c = st(0.63, 0.7, r(x, y)); return [0.5 + (s(x, y) - 0.5) * 0.16 + (f(x, y) - 0.5) * 0.25, 0.6 + (s(x, y) - 0.5) * 0.08 - c * 0.18, c]; }; },
  iron: () => { const f = fbm(8, 3, 4, 5), r = fbm(17, 4, 7, 5); return (x, y) => { const w = Math.sin(x * T * 12) * 0.5 + 0.5, c = st(0.55, 0.68, r(x, y)); return [0.42 + w * 0.16 + (f(x, y) - 0.5) * 0.3, w, c]; }; }, // corrugated sheet, ridges across x
  rope: () => { const f = fbm(4, 40, 40, 2); return (x, y) => { const w = Math.abs(Math.sin((x * 10 + y * 4) * Math.PI)); return [0.32 + w * 0.3 + (f(x, y) - 0.5) * 0.2, w, 0]; }; },
  plaster: () => { const f = fbm(4, 4, 4, 6), g = fbm(9, 30, 30, 3), c = fbm(20, 5, 5, 5); return (x, y) => { const k = st(0.66, 0.68, c(x, y)); return [0.5 + (f(x, y) - 0.5) * 0.35, 0.6 + (g(x, y) - 0.5) * 0.35 - k * 0.3, k]; }; },
  skin: () => { const f = fbm(4, 5, 5, 4), g = fbm(9, 70, 70, 2); return (x, y) => [0.5 + (f(x, y) - 0.5) * 0.14 + (g(x, y) - 0.5) * 0.05, 0.5 + (g(x, y) - 0.5) * 0.25, 0]; },
};
export const KINDS = Object.keys(PAINT);
// metres covered by one tile, bump depth in metres, how much the shade channel shows
const LOOK = { planks: [1.1, 0.006, 1], paint: [1.2, 0.004, 1], dirt: [2.6, 0.03, 1], sand: [3.2, 0.02, 1], rock: [9, 0.35, 1], straw: [0.55, 0.012, 1], canvas: [0.9, 0.004, 1], denim: [0.22, 0.0012, 1], cotton: [0.3, 0.0012, 1], leather: [0.3, 0.0014, 1], hide: [0.7, 0.003, 1], plush: [0.3, 0.006, 1], metal: [0.9, 0.0015, 1], iron: [1.0, 0.03, 1], rope: [0.09, 0.004, 1], plaster: [1.8, 0.008, 1], skin: [0.35, 0.0006, 1] };

const paint = (kind) => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), f = PAINT[kind](); for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i += 4) { const [a, b, d] = f(k / N, j / N); im.data[i] = a * 255; im.data[i + 1] = b * 255; im.data[i + 2] = d * 255; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); return c; };
export function tile(kind) {
  if (tiles[kind]) return tiles[kind];
  const t = (tiles[kind] = PHOTO.has(kind) ? new THREE.Texture(photos[kind]) : new THREE.CanvasTexture(paint(kind))); t.needsUpdate = !PHOTO.has(kind) || !!photos[kind];
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t;
}
// Wait for this before the first frame: a photo that has not arrived yet draws black. One that never arrives is painted instead.
const photos = {};
export const ready = Promise.all([...PHOTO].map((kind) => new Promise((done) => { const im = new Image(), use = (x) => { photos[kind] = x; if (tiles[kind]) { tiles[kind].image = x; tiles[kind].needsUpdate = true; } done(); }; im.onload = () => use(im); im.onerror = () => use(paint(kind)); im.src = new URL(`../textures/${kind}.jpg`, import.meta.url).href; })));

// opts: size (metres per tile), bump (1 = normal), strength (0..1 of the shade), under (colour below chipped paint),
//       chips (0..1), grime (metres of dust climbing from the ground), grimeColor, grain ('x' | 'y' | 'z': which way the
//       grain runs on the object, default the longest side is not known so 'x'), rough, metal, flat (true), side, and anything
//       MeshStandardMaterial takes in `mat`.
export function surface(kind, color = '#ffffff', { size, bump = 1, strength = 1, under = '#8a6442', chips = 1, grime = 0, grimeColor = '#b98b5e', grain = 'x', rough = 0.9, metal = 0, flat = true, mat = {} } = {}) {
  const L = LOOK[kind], m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: flat, ...mat }); m.userData.kind = kind;
  const U = (m.userData.u = { tDet: { value: tile(kind) }, uDet: { value: new THREE.Vector4(1 / (size || L[0]), L[1] * bump, L[2] * strength, chips) }, uUnder: { value: new THREE.Color(under) }, uGrime: { value: new THREE.Vector4(...new THREE.Color(grimeColor).toArray(), grime) } });
  m.customProgramCacheKey = () => `surf-${grain}-${grime > 0}`;
  const swap = { x: '', y: 'p=p.yxz;n=n.yxz;', z: 'p=p.zyx;n=n.zyx;' }[grain];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vDP,vDN;varying float vDH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 sc=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz)),off=vec3(0.);
      vec4 gp=vec4(position,1.);
      #ifdef USE_INSTANCING
        sc*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); off=fract(instanceMatrix[3].xyz*vec3(3.71,5.13,4.37))*7.; gp=instanceMatrix*gp;
      #endif
      vDP=position*sc+off; vDN=normal/max(sc,vec3(1e-4)); vDH=(modelMatrix*gp).y; }`);
    s.fragmentShader = `uniform sampler2D tDet;uniform vec4 uDet,uGrime;uniform vec3 uUnder;varying vec3 vDP,vDN;varying float vDH;
      vec2 detUV(){vec3 p=vDP,n=abs(vDN);${swap}n=normalize(n);return (n.y>=n.x&&n.y>=n.z?p.xz:n.z>=n.x?p.xy:p.zy)*uDet.x;}
      ` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 dUV=detUV(),dX=dFdx(dUV),dY=dFdy(dUV); if(dot(dX,dX)+dot(dY,dY)>.5){dX=vec2(0.);dY=vec2(0.);} // seams between projected sides
      vec3 det=textureGrad(tDet,dUV,dX,dY).rgb; float chip=det.b*uDet.w;
      diffuseColor.rgb=mix(diffuseColor.rgb,uUnder,chip)*mix(1.,max(0.,det.r*2.),uDet.z);
      ${grime > 0 ? 'diffuseColor.rgb=mix(diffuseColor.rgb,uGrime.rgb*mix(1.,det.r*2.,.6),.75*(1.-smoothstep(0.,uGrime.w,vDH-(det.r-.5)*uGrime.w*.9)));' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(.5-det.g)*.22+chip*.25,.05,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-chip*.8;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float h0=det.g,hx=textureGrad(tDet,dUV+dX,dX,dY).g-h0,hy=textureGrad(tDet,dUV+dY,dX,dY).g-h0;
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float d=dot(sx,r1); vec3 g=sign(d)*(hx*r1+hy*r2)*uDet.y;
      vec3 bn=normalize(abs(d)*normal-g); if(bn==bn) normal=normalize(mix(normal,bn,.85)); }`);
  };
  return m;
}

// A soft dark patch for under feet and furniture, so nothing looks like it floats. Lay it flat at y = 0.012.
let blobT;
export function contact(rx = 0.3, rz = rx, dark = 0.5) {
  if (!blobT) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(0.45, 'rgba(255,255,255,.55)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); blobT = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2b1408', alphaMap: null, map: blobT, transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; return m;
}
