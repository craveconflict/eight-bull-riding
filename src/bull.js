// The bull. One skinned hide (nose, hooves and horns included), eyes, gear, the traced buck, four gaits, idle life, and roam(),
// which walks him about when nobody is on him.
import * as THREE from 'three';
import { buildModel, Driver, reach } from './glb.js';
import { bump, clamp, lerp, SEAT } from './sim.js';
import { files, SIDES } from './human.js';
import { surface, contact } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), TAU = Math.PI * 2;
const smooth = (t) => t * t * (3 - 2 * t), ss = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1)), gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
const rot = (axis, a) => Q().setFromAxisAngle(axis, a), ease = (dt, tau) => 1 - Math.exp(-dt / tau), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const BULL = 0.35, COM = 0.95;
const POLL = V(0, 1.34, 1.25); // where the skull hinges on the neck, at rest

// ---------- three bulls ----------
// tone: Main and Main_Light are the hide, point = legs, ears, face; body shape numbers are metres of push at rest
export const COATS = {
  biscuit: { Main: '#c49d74', Main_Light: '#efdfc3', Muzzle: '#96685f', Hooves: '#5a4231', Horns: '#efe2c0' },
  taxseason: { Main: '#80391f', Main_Light: '#a85f38', Muzzle: '#38211c', Hooves: '#33251d', Horns: '#e6d3a5' },
  regret: { Main: '#39302b', Main_Light: '#54443a', Muzzle: '#141011', Hooves: '#1f1814', Horns: '#d3c096' },
};
export const BULL_LOOK = {
  biscuit: { point: '#7a5434', stripe: '#a87d52', belly: '#ead8b8', pts: [0.7, 0.45, 0.75, 1], mud: 0.5, scars: 0, hump: 0.05, neck: 0.06, round: 0.055, dewlap: 0.1, head: 1.02, horn: -0.12, fluff: 1, lid: 0.42, frown: -0.18, iris: '#6b3d1c', tag: ['14', '#e9b93a'], daisy: true },
  taxseason: { point: '#33160d', stripe: '#4a1d10', belly: '#96502e', pts: [0.85, 0.6, 0.3, 0], mud: 0.65, scars: 0.25, hump: 0.06, neck: 0.02, round: -0.035, dewlap: 0.05, head: 0.98, horn: 0.62, fluff: 0.25, lid: 0.16, frown: 0.12, iris: '#8a5a1e', tag: ['1099', '#d8dfe0'], torn: true, paper: true },
  regret: { point: '#120e0d', stripe: '#171211', belly: '#332a26', pts: [0.8, 0.5, 0.35, 0], mud: 0.8, scars: 1, hump: 0.12, neck: 0.16, round: 0.03, dewlap: 0.13, head: 1.09, horn: 0.14, fluff: 0.45, lid: 0.3, frown: 0.5, iris: '#a5561a', tag: ['11', '#c9502f'], chip: true, ring: true, brow: 0.028 },
};

// ---------- the hide ----------
const EXTRA = { 'Ear.L': [0.222, 1.41, 1.34], 'Ear.R': [-0.222, 1.41, 1.34], Jaw: [0, 1.12, 1.42], Dewlap: [0, 0.98, 1.05], Belly: [0, 0.85, -0.05], Ribs: [0, 1.12, -0.05] };
const KIND = { Main: 0, Main_Light: 0, Horns: 1, Hooves: 2, Muzzle: 3, Eye_Black: 4 };
const under = (z) => (z < 0.92 ? lerp(0.66, 0.75, ss(0.7, 0.92, z)) : z < 1.12 ? lerp(0.75, 0.92, (z - 0.92) / 0.2) : lerp(0.92, 1.04, ss(1.12, 1.34, z))); // underside of the neck

const COAT_FRAG = `#include <color_fragment>
  float kd=floor(vK+.001),kt=fract(vK+.001),wet=0.,muck=0.;
  { vec3 R=vec3(vDP.x,vDP.z,-vDP.y); float ax=abs(R.x),n=det.r-.5,sh=mix(1.,max(0.,det.r*2.),uDet.z);
    float bn=textureGrad(tDet,dUV*.23+.37,dX*.23,dY*.23).r-.5; vec3 c=diffuseColor.rgb;
    if(kd<.5){
      float head=smoothstep(1.3,1.42,R.z);
      float leg=(1.-smoothstep(.34,.86,R.y+bn*.35))*(1.-head), back=smoothstep(.1,.02,ax+n*.05)*smoothstep(1.32,1.46,R.y)*(1.-head);
      float bel=smoothstep(.98,.78,R.y+bn*.2)*smoothstep(-.62,-.45,R.z)*smoothstep(.62,.45,R.z)*uPts.w;
      float shade=1.-.24*smoothstep(1.05,.74,R.y)*step(.5,R.y)*(1.-head);                                    // dark underneath
      shade*=1.-.2*exp(-pow((R.z-.36-.1*(R.y-1.))/.055,2.))*smoothstep(.72,.95,R.y)*smoothstep(1.5,1.3,R.y); // crease behind the shoulder
      shade*=1.-.24*exp(-pow((R.z+.36+.22*(R.y-1.))/.05,2.))*smoothstep(1.42,1.2,R.y)*step(.6,R.y);          // in front of the thigh
      shade*=1.+.13*exp(-pow((R.z-.62)/.13,2.)-pow((R.y-1.18)/.2,2.))+.13*exp(-pow((R.z+.68)/.16,2.)-pow((R.y-1.2)/.2,2.)); // big muscles catch the light
      shade*=1.-uPts.y*.13*smoothstep(-.4,-.25,R.z)*smoothstep(.34,.2,R.z)*smoothstep(.85,1.,R.y)*smoothstep(1.4,1.25,R.y)*(.5+.5*sin(R.z*62.+R.y*7.)); // ribs
      c=mix(c,uStripe*sh,back*.8); c=mix(c,uBelly*sh,bel*.75); c=mix(c,uPoint*sh,leg*uPts.x);
      float face=head*smoothstep(1.52,1.72,R.z-(R.y-1.1)*.15+n*.1); c=mix(c,mix(uPoint*sh,uBelly*1.12*sh,uPts.w),face*.8);           // muzzle ring
      float ear=smoothstep(.3,.42,ax)*step(1.3,R.y)*head*step(R.z,1.42); c=mix(c,uPoint*sh,ear*.55*step(.35,1.-uPts.w));
      float bl=uPts.z>.7?smoothstep(.062,.045,ax+n*.05+.02*sin(R.y*21.)-.03*smoothstep(1.3,1.5,R.y))*smoothstep(1.44,1.5,R.z)*smoothstep(1.13,1.18,R.y):0.; c=mix(c,vec3(.93,.88,.78)*sh,bl); // white blaze
      c*=1.-.6*smoothstep(.007,.002,abs(R.y-1.045-.09*(1.68-R.z)))*step(1.5,R.z)*step(R.z,1.735);          // mouth
      c*=shade*(1.+bn*.22);
      vec2 h=vec2(R.z+.63,R.y-1.24); float e8=min(abs(length(h-vec2(0.,.036))-.031),abs(length(h+vec2(0.,.036))-.036)); // brand on the left hip
      if(R.x>.1){ float b=smoothstep(.0115,.0075,e8+n*.006),ed=smoothstep(.021,.012,e8); c=mix(c*(1.-.4*ed),vec3(.62,.44,.35)*(.8+n),b*.85); }
      if(uPts2.x>0.){ float s=9.; vec2 q=vec2(R.z,R.y);
        #define CUT(a,b) { vec2 pa=q-a,ba=b-a; float t=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); s=min(s,length(pa-ba*t)-.0075*sin(3.1*t+.02)); }
        if(R.x>0.){ CUT(vec2(.52,1.32),vec2(.66,1.1)) CUT(vec2(.6,1.35),vec2(.72,1.16)) CUT(vec2(-.2,1.2),vec2(-.02,1.27)) CUT(vec2(1.49,1.2),vec2(1.6,1.26)) }
        else { CUT(vec2(-.72,1.3),vec2(-.55,1.02)) CUT(vec2(.75,1.25),vec2(.58,1.02)) CUT(vec2(.05,1.05),vec2(.2,1.2)) CUT(vec2(1.42,1.22),vec2(1.56,1.13)) }
        c=mix(c,vec3(.42,.27,.23)*(.85+n),smoothstep(.004,-.001,s)*uPts2.x); }
      float sp=textureGrad(tDet,dUV.yx*1.7+.61,dX.yx*1.7,dY.yx*1.7).r; muck=smoothstep(.02,.1,sp-.62+.3*(1.-smoothstep(.05,.85,R.y))+bn*.25)*smoothstep(1.1,.55,R.y)*uPts2.y*(1.-head);
      muck=max(muck,uPts2.y*smoothstep(.2,.03,R.y+n*.12)*.8);
    } else if(kd<1.5){ c=mix(c*(.8+.2*smoothstep(0.,.25,kt)),uTip*sh,smoothstep(.62,1.,kt+n*.2)); c*=1.-.2*smoothstep(.35,.9,sin(kt*78.+n*3.))*smoothstep(.62,.2,kt)-.15*smoothstep(.08,0.,kt); }
    else if(kd<2.5){ c*=.82+.2*sin(R.y*210.+n*4.)+n*.5; c*=1.-.75*smoothstep(.1,.03,abs(kt-.5)); muck=uPts2.y*smoothstep(.09,.0,R.y+n*.09)*.8; }
    else if(kd<3.5){ wet=1.; c*=.95+n*.35; c*=1.-.5*smoothstep(.012,.0,ax)*step(R.y,1.09); }
    else c=vec3(.012,.008,.007);
    c=mix(c,vec3(.15,.082,.04)*(.8+n),muck); diffuseColor.rgb=c; }`;

function coatMaterial(look) {
  const m = surface('hide', '#ffffff', { grain: 'y', size: 0.5, bump: 0.55, strength: 0.6, rough: 0.86, mat: { vertexColors: true } }), base = m.onBeforeCompile, col = (c) => ({ value: new THREE.Color(c) });
  const U = { uPoint: col(look.point), uStripe: col(look.stripe), uBelly: col(look.belly), uTip: col('#4a3a2c'), uPts: { value: new THREE.Vector4(look.pts[0], look.round < 0 ? 1 : 0.25, look.pts[2], look.pts[3]) }, uPts2: { value: new THREE.Vector2(look.scars, look.mud) } };
  m.customProgramCacheKey = () => 'bull-hide';
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute float aK;varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK;');
    s.fragmentShader = s.fragmentShader.replace('vec3 p=vDP,n=abs(vDN);', 'vec3 p=vDP,n=abs(vDN);if(vDP.z<.7||(vDP.y>.93&&abs(vDP.x)<.2)){p=p.xzy;n=n.xzy;}');
    s.fragmentShader = 'varying float vK;uniform vec3 uPoint,uStripe,uBelly,uTip;uniform vec4 uPts;uniform vec2 uPts2;\n' + s.fragmentShader.replace('#include <color_fragment>', COAT_FRAG)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(kd>.5&&kd<1.5?.42:kd>3.5?.5:roughnessFactor,.98,muck); roughnessFactor=mix(roughnessFactor,.4,wet);');
  };
  return m;
}

// Push the rest shape about: bull-shaped front, round or lean barrel, longer or broken horns, heavy brow.
function sculpt(p, kind, look, skull) {
  const { x, y, z } = p, ax = Math.abs(x), k = Math.sign(x) || 1;
  if (kind === 0) {
    p.y += look.hump * gauss(z, 0.86, 0.2) * ss(1.25, 1.5, y); p.x += k * look.neck * ax * 1.6 * gauss(z, 1.02, 0.22) * ss(0.95, 1.15, y);
    const mid = gauss(z, -0.05, 0.36); p.y -= look.round * mid * ss(0.98, 0.8, y); if (y < 1.35 && y > 0.7) p.x += k * look.round * 0.45 * gauss(z, -0.14, 0.24) * ss(0.1, 0.25, ax);
    if (z < -0.35 && y > 0.8) p.x += k * look.hump * 0.22 * ss(0.15, 0.3, ax); // hams
    if (z > 0.45 && z < 0.85 && y < 0.9 && y > 0.5) p.x += k * look.hump * 0.12;
    if (look.brow && ax > 0.13 && z > 1.4) { const b = gauss(y, 1.4, 0.03) * gauss(z, 1.5, 0.07); p.x += k * look.brow * b; p.z += look.brow * 0.8 * b; p.y -= look.brow * 0.5 * b; }
    if (look.torn && x < -0.345 && z > 1.27 && z < 1.42 && y > 1.37) { p.x = -0.345 - (ax - 0.345) * (y > 1.45 ? 0.1 : 0.45); p.y -= y > 1.45 ? 0.012 : 0; }
  }
  if (kind === 1) {
    const t = clamp((ax - 0.16) / 0.24, 0, 1), broke = look.chip && x < 0; let u = broke ? Math.min(t, 0.6 + 0.05 * Math.sin(z * 170)) : t;
    if (broke && t > u) { p.x = -(0.16 + u * 0.24); p.y -= (t - u) * 0.19; p.z -= (t - u) * 0.12; }
    p.x += Math.sign(x) * u * look.horn * 0.24; p.y += u * u * Math.max(0, look.horn) * 0.14; p.z += u * Math.max(0, look.horn) * 0.03;
    if (look.head > 1.05) { p.y += (y - 1.487) * 0.16; p.z += (z - 1.42 - u * 0.1) * 0.16; }
  }
  if (skull > 0) p.sub(POLL).multiplyScalar(lerp(1, look.head, skull)).add(POLL);
}

function buildHide(m, look, coat) {
  const bones = m.skeleton.bones, id = {}, col = {}; bones.forEach((b, i) => (id[b.name] = i));
  for (const n in EXTRA) { const b = new THREE.Bone(); b.name = n; id[n] = bones.length; bones.push(b); m.root.add(b); m.rest[n] = { p: V(...EXTRA[n]), q: Q(), s: V(1, 1, 1) }; m.bones[n] = b; }
  for (const k in coat) col[k] = new THREE.Color(coat[k]);
  const pos = [], nor = [], cl = [], ak = [], si = [], sw = [], idx = [], rest = [], white = new THREE.Color(1, 1, 1);
  const add = (p, n, c, k, w) => { // rest metres in, model units out
    pos.push(p.x / 35, -p.z / 35, p.y / 35); nor.push(n.x, -n.z, n.y); cl.push(c.r, c.g, c.b); ak.push(k); rest.push(p);
    const l = Object.entries(w).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, e) => a + e[1], 0);
    for (let i = 0; i < 4; i++) { si.push(l[i] ? +l[i][0] : 0); sw.push(l[i] ? l[i][1] / t : 0); } return pos.length / 3 - 1;
  };
  const share = (w, bone, k) => { if (k <= 0.004) return; for (const b in w) w[b] *= 1 - k; w[id[bone]] = (w[id[bone]] || 0) + k; };
  const sole = { F: [9, -9, 9, -9], H: [9, -9, 9, -9] }; // y0, z1, x0, x1 of the left hooves
  const hv = m.meshes.filter((q) => q.material.name === 'Hooves')[0].geometry.attributes.position;
  for (let i = 0; i < hv.count; i++) { const x = hv.getX(i) * 35, y = hv.getZ(i) * 35, z = -hv.getY(i) * 35, S = sole[z > 0 ? 'F' : 'H']; if (x < 0 || y > 0.09) continue; S[0] = Math.min(S[0], y); S[1] = Math.max(S[1], z); S[2] = Math.min(S[2], x); S[3] = Math.max(S[3], x); }
  const tailC = col.Main.clone().lerp(new THREE.Color(look.point), 0.75), eyes = { L: { c: V(), n: V(), k: 0 }, R: { c: V(), n: V(), k: 0 } };
  for (const me of m.meshes) {
    const name = me.material.name, kind = KIND[name], g = me.geometry; if (kind === undefined) continue; // eye whites go: the eyes are made below
    const P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, at = rest.length;
    for (let i = 0; i < P.count; i++) {
      const p = V(P.getX(i) * 35, P.getZ(i) * 35, -P.getY(i) * 35), { x, y, z } = p, ax = Math.abs(x), s = x > 0 ? 'L' : 'R', w = {}; let k = kind, skull = 0;
      for (let j = 0; j < 4; j++) { const q = W.getComponent(i, j); if (q > 0) w[I.getComponent(i, j)] = (w[I.getComponent(i, j)] || 0) + q; }
      let legW = 0; for (const b in w) if (/Leg|FF|Lower/.test(bones[b].name)) legW += w[b];
      if (z > 1.12 && y > 0.95) { // the skull is one bone, the neck takes the rest
        const zc = lerp(1.38, 1.26, clamp((y - 1.04) / 0.46, 0, 1)); skull = kind || (ax > 0.2 && y > 1.34 && z > 1.27) ? 1 : ss(zc - 0.08, zc + 0.06, z);
        delete w[id.Head]; const t = Object.values(w).reduce((a, b) => a + b, 0); if (t < 0.01) w[id.Neck3] = 1; else for (const b in w) w[b] /= t; share(w, 'Head', skull);
        if (!kind && z > 1.42 && z < 1.7) share(w, 'Jaw', ss(1.068, 1.035, y) * ss(1.42, 1.53, z));
        if (!kind && y > 1.34 && z > 1.26 && z < 1.4) share(w, 'Ear.' + s, ss(0.232, 0.275, ax));
      }
      if (y < 0.34) { // foot: hoof, pastern, cannon. No smearing, so nothing twists
        const e = z > 0 ? 'Front' : 'Back', yy = y - 0.4 * (z - m.rest[`IK${e}Leg.L`].p.z - 0.04), hoof = 1 - ss(0.052, 0.09, yy), low = ss(0.18, 0.29, yy);
        if (Math.abs(z - m.rest[`IK${e}Leg.L`].p.z) < 0.3 && ax > 0.05) { for (const b in w) delete w[b]; w[id[(e === 'Front' ? 'FF.' : 'FFB.') + s]] = hoof; w[id[`IK${e}Leg.${s}`]] = (1 - hoof) * (1 - low); w[id[`${e}LowerLeg.${s}`]] = low; }
      } else if (!kind && z < 1.4) {
        share(w, 'Dewlap', 0.75 * ss(under(z) + 0.16, under(z) + 0.01, y) * ss(0.7, 0.85, z) * ss(1.38, 1.22, z) * ss(0.24, 0.1, ax));
        share(w, 'Belly', 0.6 * ss(0.98, 0.8, y) * ss(-0.52, -0.34, z) * ss(0.46, 0.28, z) * (1 - legW)); share(w, 'Ribs', 0.8 * ss(0.12, 0.26, ax) * ss(-0.56, -0.36, z) * ss(0.5, 0.3, z) * ss(1.5, 1.38, y) * (1 - legW));
      }
      if (kind === 1) k += 0.99 * clamp((ax - 0.16) / 0.24, 0, look.chip && x < 0 ? 0.6 : 1);
      if (kind === 2) { const S = sole[z > 0 ? 'F' : 'H']; k += y < 0.09 ? clamp((ax - S[2]) / (S[3] - S[2]), 0, 0.99) : 0; }
      sculpt(p, kind === 4 ? 0 : kind, look, skull);
      if (kind === 4) { const E = eyes[s]; E.lo ||= p.clone(); E.hi ||= p.clone(); E.lo.min(p); E.hi.max(p); continue; }
      add(p, V(N.getX(i), N.getZ(i), -N.getY(i)), name === 'Main_Light' && z < -0.8 ? tailC : col[name] || white, k, w);
    }
    if (kind !== 4) for (const i of g.index.array) idx.push(at + i);
  }
  for (const s in eyes) { const E = eyes[s], k = s === 'L' ? 1 : -1; E.c.addVectors(E.lo, E.hi).multiplyScalar(0.5); E.n.set(k * (E.hi.z - E.lo.z), 0.012, E.hi.x - E.lo.x).normalize(); /* square to the slanting side of the face */ }
  const weightsAt = (p) => { let b = 0, d = 9; for (let i = 0; i < own; i++) { if (ak[i] >= 1) continue; const q = rest[i].distanceToSquared(p); if (q < d) { d = q; b = i; } } const w = {}; for (let j = 0; j < 4; j++) if (sw[b * 4 + j]) w[si[b * 4 + j]] = sw[b * 4 + j]; return w; };
  const own = rest.length;
  const tri = (a, b, c, color, k, w) => { const n = V().copy(b).sub(a).cross(V().copy(c).sub(a)).normalize(); const i = add(a, n, color, k, w[0] || w); add(b, n, color, k, w[1] || w); add(c, n, color, k, w[2] || w); idx.push(i, i + 1, i + 2); };

  // dewlap: a wavy fold of skin from the jaw to the brisket
  const D = []; for (let i = 0; i <= 11; i++) { const u = i / 11, z = lerp(1.36, 0.8, u), top = under(z) + 0.06, d = (look.dewlap * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.16))) + 0.05) * (1 + 0.13 * Math.sin(i * 2.4)), wob = 0.012 * Math.sin(i * 1.9), wd = lerp(0.075, 0.13, u) * (i === 0 || i === 11 ? 0.4 : 1);
    const nk = weightsAt(V(0, under(z), z)), half = { ...nk }, low = { ...nk }; share(half, 'Dewlap', 0.5); share(low, 'Dewlap', 0.92);
    D.push([[V(wd * 0.55, top + 0.1, z), V(0.034 + wob, top - 0.05 - d * 0.45, z), V(wob * 1.6, top - 0.05 - d, z), V(-0.034 + wob, top - 0.05 - d * 0.45, z), V(-wd * 0.55, top + 0.1, z)], [nk, half, low, half, nk]]); }
  for (let i = 0; i < 11; i++) for (let j = 0; j < 4; j++) { const [a, wa] = D[i], [b, wb] = D[i + 1]; tri(a[j], a[j + 1], b[j], col.Main, 0, [wa[j], wa[j + 1], wb[j]]); tri(b[j], a[j + 1], b[j + 1], col.Main, 0, [wb[j], wa[j + 1], wb[j + 1]]); }

  // hair in clumps: forelock, poll, tail switch, and wherever this one is fluffy
  let sd = 5; const rnd = (a = 0, b = 1) => { sd = (Math.imul(sd, 1103515245) + 12345) | 0; return a + ((sd >>> 9) & 0x3fff) / 16384 * (b - a); };
  const tuft = (p, d, len, r, color, w = weightsAt(p)) => { d.normalize(); const s = V().crossVectors(d, Math.abs(d.y) > 0.8 ? Z : Y).normalize(), t = V().crossVectors(d, s), ring = (o, q, tw) => [0, 1, 2].map((i) => V().copy(o).addScaledVector(s, Math.cos(tw + i * 2.094) * q).addScaledVector(t, Math.sin(tw + i * 2.094) * q)), g = V(0, -len * 0.16, 0), tw = rnd(0, 6), c = V().copy(color); const cc = color.clone().multiplyScalar(rnd(0.82, 1.14));
    const a = ring(p, r, tw), b = ring(V().copy(p).addScaledVector(d, len * 0.5).addScaledVector(g, 0.3), r * 0.72, tw + 0.4), e = V().copy(p).addScaledVector(d, len).add(g); void c;
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; tri(a[i], a[j], b[i], cc, 0, w); tri(b[i], a[j], b[j], cc, 0, w); tri(b[i], b[j], e, cc, 0, w); } };
  const hd = { [id.Head]: 1 }, H = (x, y, z) => V(x, y, z).sub(POLL).multiplyScalar(look.head).add(POLL), hair = col.Main.clone().lerp(new THREE.Color(look.point), 0.35), f = look.fluff;
  for (let i = 0, n = 15 + Math.round(16 * f); i < n; i++) { const x = rnd(-0.105, 0.105), z = rnd(1.33, 1.49); tuft(H(x, 1.545 - Math.max(0, z - 1.45) * 0.8 - x * x * 1.2, z), V(x * 2.5 + rnd(-0.3, 0.3), rnd(0.02, 0.35) - (z - 1.33), 1 + rnd(-0.2, 0.3)), rnd(0.07, 0.12) * (0.85 + 0.4 * f), rnd(0.014, 0.024), hair, hd); }
  for (let i = 0; i < 40 * f + 8; i++) { const u = rnd(0.2, 0.98), [a] = D[Math.floor(u * 11)], z = lerp(1.36, 0.8, u); tuft(V(a[2].x + rnd(-0.012, 0.012), a[2].y + 0.02, z), V(rnd(-0.15, 0.15), -1, rnd(-0.35, 0)), rnd(0.03, 0.06) * (0.6 + 0.6 * f), 0.009, hair, D[Math.floor(u * 11)][1][2]); }
  for (let i = 0; i < 30 * f; i++) { const k = i % 2 ? 1 : -1, F = i % 4 < 2; tuft(V(k * (F ? 0.27 : 0.25), rnd(0.58, 0.72), F ? rnd(0.575, 0.6) : rnd(-0.86, -0.82)), V(k * 0.05, -1, -0.3), rnd(0.05, 0.085), 0.011, hair); }
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) tuft(H(s * rnd(0.24, 0.29), rnd(1.4, 1.42), rnd(1.33, 1.345)), V(s * 1, rnd(-0.1, 0.25), 0.3), rnd(0.035, 0.06), 0.008, col.Main_Light, { [id['Ear.' + (s > 0 ? 'L' : 'R')]]: 1 });
  const t7 = m.rest.Tail7.p, sw7 = { [id.Tail7]: 1 }, tc = tailC;
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = rnd(0.008, 0.028); tuft(V(t7.x + Math.cos(a) * r, t7.y + rnd(-0.1, 0.03), t7.z + Math.sin(a) * r), V(Math.cos(a) * 0.22, -1, Math.sin(a) * 0.22), rnd(0.16, 0.26), rnd(0.014, 0.022), tc, sw7); }
  // nostrils
  for (const k of [1, -1]) { const c = H(k * 0.052, 1.083, 1.768), a = [0, 1, 2, 3, 4, 5].map((i) => V(c.x + Math.cos(i * 1.047) * 0.02, c.y + Math.sin(i * 1.047) * 0.014, c.z - k * Math.cos(i * 1.047) * 0.008 + 0.002)); for (let i = 0; i < 6; i++) tri(V(c.x, c.y, c.z + 0.007), a[i], a[(i + 1) % 6], white, 4, hd); }

  const g = new THREE.BufferGeometry(), F32 = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
  F32('position', pos, 3); F32('normal', nor, 3); F32('color', cl, 3); F32('aK', ak, 1); F32('skinWeight', sw, 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4)); g.setIndex(idx);
  const parent = m.meshes[0].parent, arm = parent.matrixWorld, inv = m.skeleton.boneInverses; m.meshes.forEach((q) => { q.removeFromParent(); q.geometry.dispose(); });
  for (const n in EXTRA) inv.push(new THREE.Matrix4().makeTranslation(...EXTRA[n].map((v) => -v)).multiply(arm));
  const skel = new THREE.Skeleton(bones, inv), skin = (geo, mat) => { const q = new THREE.SkinnedMesh(geo, mat); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; parent.add(q); q.updateMatrixWorld(true); q.bind(skel, new THREE.Matrix4()); return q; };
  return { mesh: skin(g, coatMaterial(look)), skin, rest, idx, si, sw, own, id, sole, eyes, bones };
}

// ---------- the buck ----------
// Hoof paths against buck phase, from the traced footage. [phase, forward, up] from the shoulder or hip,
// as a share of leg length, in the direction the bull faces.
const FRONT = [[0, 0.02, -0.98], [0.1, 0.2, -0.66], [0.3, 0.26, -0.6], [0.47, 0.42, -0.88], [0.57, 0.34, -0.94], [1, 0.02, -0.98]];
const HIND = [[0, 0.3, -0.86], [0.16, 0, -0.95], [0.3, -0.42, -0.9], [0.45, -0.22, -0.62], [0.62, -0.26, -0.5], [0.75, -1.02, 0.14], [0.85, -0.5, -0.62], [0.95, 0.27, -0.88], [1, 0.3, -0.86]];
function key(keys, p) {
  let i = 1; while (i < keys.length - 1 && keys[i][0] < p) i++;
  const a = keys[i - 1], b = keys[i], t = smooth(clamp((p - a[0]) / (b[0] - a[0]), 0, 1));
  return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// ---------- the gaits ----------
// on: stride phase at which each hoof lands. duty: share of the stride it stays down. lift: hoof height, front and hind.
// body(p): [up m, nose up, roll (left side up), sway left m, hip yaw, shoulder yaw, rump up, neck down]. All angles in radians.
const C = (p, n = 1) => Math.cos(TAU * n * p);
export const GAITS = {
  stand: { on: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, duty: 0.65, lift: [0.07, 0.06], narrow: 0.94, heel: 0, step: () => 1, body: () => [-0.012, 0, 0, 0, 0, 0, 0, 0.05] },
  walk: { on: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, duty: 0.65, lift: [0.105, 0.075], narrow: 0.8, heel: 0.62, step: (v) => clamp(0.52 + 0.6 * v, 0.55, 1.18),
    body: (p) => [-0.035 + 0.006 * C(p - 0.08, 2), 0.013 * C(p - 0.075, 2), -0.024 * C(p - 0.45), 0.021 * C(p - 0.45), -0.055 * C(p), -0.045 * C(p - 0.25), 0, 0.1 + 0.05 * C(p - 0.12, 2)] },
  trot: { on: { HL: 0, FR: 0, HR: 0.5, FL: 0.5 }, duty: 0.42, lift: [0.17, 0.12], narrow: 0.74, heel: 0.6, step: (v) => clamp(0.85 + 0.38 * v, 1, 1.95),
    body: (p) => [-0.045 - 0.03 * C(p - 0.2, 2), 0.01 * C(p - 0.1, 2), 0.02 * C(p - 0.2), -0.008 * C(p - 0.2), -0.04 * C(p), 0.04 * C(p), 0.015 * C(p - 0.2, 2), 0.06 + 0.035 * C(p - 0.32, 2)] },
  run: { on: { HL: 0, HR: 0.11, FL: 0.43, FR: 0.56 }, duty: 0.27, lift: [0.23, 0.17], narrow: 0.68, heel: 0.75, step: (v) => 1.35 + 0.29 * v,
    body: (p) => [-0.045 + 0.055 * C(p - 0.93) - 0.012 * C(p - 0.2, 2), 0.095 * C(p - 0.27), 0.02 * C(p - 0.3), 0, -0.04 * C(p - 0.05), -0.03 * C(p - 0.5), -0.2 * C(p - 0.95), 0.14 + 0.15 * C(p - 0.66)] },
};
export const cadence = (gait, v) => (gait === 'stand' ? 0 : v / GAITS[gait].step(v)); // strides a second
const NAMES = ['buck', 'stand', 'walk', 'trot', 'run'], ZERO = [0, 0, 0, 0, 0, 0, 0, 0];

export class Bull {
  constructor(coat = 'biscuit') {
    const look = (this.look = BULL_LOOK[coat] || BULL_LOOK.biscuit); this.name = coat;
    this.m = buildModel(files.bull, { scale: BULL }); this.root = this.m.root;
    const h = (this.hide = buildHide(this.m, look, COATS[coat] || COATS.biscuit)), d = (this.d = new Driver(this.m)), r = this.m.rest;
    for (const [s] of SIDES) {
      const dir = (a, b) => V().copy(r[b].p).sub(r[a].p);
      d.define(`FrontUpperLeg.${s}`, dir(`FrontUpperLeg.${s}`, `FrontLowerLeg.${s}`), Z); d.define(`FrontLowerLeg.${s}`, dir(`FrontLowerLeg.${s}`, `IKFrontLeg.${s}`), Z);
      d.define(`BackLeg.${s}`, dir(`BackLeg.${s}`, `BackUpperLeg.${s}`), Z); d.define(`BackUpperLeg.${s}`, dir(`BackUpperLeg.${s}`, `BackLowerLeg.${s}`), Z);
      d.define(`BackLowerLeg.${s}`, dir(`BackLowerLeg.${s}`, `IKBackLeg.${s}`), Z);
    }
    const len = (a, b) => r[a].p.distanceTo(r[b].p), L = (this.len = { fu: len('FrontUpperLeg.L', 'FrontLowerLeg.L'), fl: len('FrontLowerLeg.L', 'IKFrontLeg.L'), h1: len('BackLeg.L', 'BackUpperLeg.L'), h2: len('BackUpperLeg.L', 'BackLowerLeg.L'), h3: len('BackLowerLeg.L', 'IKBackLeg.L') });
    // how a hind leg folds: stifle and hock always close together, so one number (reach) sets the whole leg
    this.fold = []; for (let i = 0; i <= 48; i++) { const a = 0.06 + i * 0.042, x = L.h2 * Math.sin(-a) + L.h3 * Math.sin(-a * 0.14), y = L.h1 + L.h2 * Math.cos(a) + L.h3 * Math.cos(a * 0.14); this.fold.push([Math.hypot(x, y), Math.atan2(x, y) + a * 0.14]); }
    this.legs = {}; this.fet = {};
    for (const e of ['F', 'H']) {
      const ik = r[e === 'F' ? 'IKFrontLeg.L' : 'IKBackLeg.L'].p, ff = r[e === 'F' ? 'FF.L' : 'FFB.L'].p, S = h.sole[e]; this.fet[e] = ik.y - S[0];
      this[`pastern${e}`] = V(0, ff.y - ik.y, ff.z - ik.z); this[`hoof${e}`] = V(0, S[0] - ff.y, S[1] - ff.z);
      for (const [s, k] of SIDES) this.legs[e + s] = { n: e + s, e, s, k, mode: null, plant: V(), pos: V(), at: V(), from: V(), off: V(), t: 0, w: 1, th: 0, tp: 0, yaw: 0, off2: k * (e === 'F' ? 0.016 : 0.02), xo: k * ((S[2] + S[3]) / 2 - ik.x) };
    }
    this.tail = []; this.pivot = V(0, 1.1, -0.05); this.F = { chest: { p: V(), q: Q() }, hind: { p: V(), q: Q() } }; this.head = { p: V(), q: Q() }; this.horn = V(); this.nose = V();
    this.wt = null; this.ph = 0; this.v = V(); this.om = 0; this.look2 = { hy: 0, hyV: 0, ny: 0, nyV: 0, hp: 0, hpV: 0, np: 0, npV: 0, roll: 0 };
    this.jig = { Dewlap: { o: V(), v: V(), b: null, bv: V() }, Belly: { o: V(), v: V(), b: null, bv: V() } }; this.bellA = V(); this.bellV = V();
    this.life = { t: Math.random() * 50, breath: Math.random() * 6, blow: 0, blink: 1, blinkT: 0, ear: { L: 9, R: 9 }, next: { blink: 1, ear: 0.6, fly: 1.5, snort: 4, shift: 3 }, tail: 9, tailA: 0, snort: 9, shift: 0, shiftTo: 0, earS: 0, lid: 0 }; this.onSnort = null;
    this.dress(); this.seatTop = this.surface(SEAT[0], Math.PI / 2, 1.0);
  }
  // ---- things he wears ----
  hit(z, ang, cy, lean = 0) { // from an axis inside the body out to the hide: { far, w } at rest, legs ignored
    if (!this.tris) { const { rest, idx, own, si, sw, bones } = this.hide, leg = bones.map((b) => /LowerLeg|IK|FF|FrontUpper|BackUpper|Tail/.test(b.name)), T = (this.tris = []);
      for (let i = 0; i < idx.length; i += 3) { if (idx[i] >= own) break; const v = [idx[i], idx[i + 1], idx[i + 2]], a = v.map((q) => rest[q]); if (Math.min(a[0].z, a[1].z, a[2].z) > 0.75 || Math.max(a[0].y, a[1].y, a[2].y) < 0.6) continue; let l = 0; for (const q of v) for (let j = 0; j < 4; j++) if (leg[si[q * 4 + j]]) l += sw[q * 4 + j]; if (l < 1.4) T.push([a, v]); } }
    const ray = new THREE.Ray(V(0, cy, z), V(Math.cos(ang), Math.sin(ang), Math.sin(ang) * lean).normalize()), hit = V(); let far = 0, best = null;
    for (const t of this.tris) if (ray.intersectTriangle(...t[0], false, hit)) { const q = hit.distanceTo(ray.origin); if (q > far && q < 0.75) { far = q; best = [t, hit.clone()]; } }
    if (!best) return { far: 0.3, p: ray.at(0.3, V()), w: { [this.hide.id.Torso2]: 1 }, d: ray.direction };
    const b = THREE.Triangle.getBarycoord(best[1], ...best[0][0], V()) || V(1, 0, 0), w = {}, { si, sw } = this.hide; best[0][1].forEach((q, i) => { for (let j = 0; j < 4; j++) if (sw[q * 4 + j]) w[si[q * 4 + j]] = (w[si[q * 4 + j]] || 0) + sw[q * 4 + j] * b.getComponent(i); });
    return { far, p: best[1], w, d: ray.direction };
  }
  surface(z, ang, cy) { return cy + this.hit(z, ang, cy).far * Math.sin(ang); }
  skinned(rows, mat, colors) { // rows of { p, w }: a strip of quads that moves with the hide
    const pos = [], nor = [], si = [], sw = [], cl = [], idx = [], nr = rows.length, nc = rows[0].length;
    rows.forEach((row, i) => row.forEach(({ p, w }, j) => { pos.push(p.x / 35, -p.z / 35, p.y / 35); const c = colors(i, j); cl.push(c.r, c.g, c.b); const l = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, e) => a + e[1], 0); for (let q = 0; q < 4; q++) { si.push(l[q] ? +l[q][0] : 0); sw.push(l[q] ? l[q][1] / t : 0); } }));
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + nc; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cl), 3)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(sw), 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4)); g.setIndex(idx); g.computeVertexNormals(); void nor;
    return this.hide.skin(g, mat);
  }
  // a braided strap pulled tight right round the body. Its points carry the weights of the hide under them, so it can never float
  strap(z, cy, lean, width, thick, mat, light, dark) {
    const N = 80, M = 9, hits = []; for (let i = 0; i < N; i++) hits.push(this.hit(z, (i / N) * TAU, cy, lean));
    const r = hits.map((h) => h.far), taut = r.map((v, i) => { let m = v; for (let k = 1; k < 7; k++) { const a = r[(i - k + N) % N], b = r[(i + k) % N], t = (k / N) * TAU; m = Math.max(m, (a * b * Math.sin(2 * t)) / (Math.max(0.05, a + b) * Math.sin(t))); } return Math.min(m, v + 0.02); });
    const rows = []; for (let i = 0; i <= N; i++) { const h = hits[i % N], out = V(h.d.x, h.d.y, 0).normalize(), c = V(0, cy, z).addScaledVector(h.d, taut[i % N] + thick * 0.55), row = [];
      for (let j = 0; j < M; j++) { const a = (j / (M - 1)) * TAU, bra = 1 + 0.32 * Math.sin((i * 0.8 + Math.abs(((j + 2) % (M - 1)) - 4) * 0.8) * 1.57); row.push({ p: V().copy(c).addScaledVector(Z, Math.sin(a) * width * 0.5).addScaledVector(out, Math.cos(a) * thick * 0.5 * bra), w: h.w }); } rows.push(row); }
    return this.skinned(rows, mat, (i, j) => ((i + Math.abs(j - 4)) % 3 === 0 ? dark : light));
  }
  pin(o, bone, p, scale = 1) { o.position.copy(p); o.scale.setScalar(scale); this.pins.push([o, bone]); return o; }
  dress() {
    const look = this.look, { sole } = this.hide, col = (c) => new THREE.Color(c), r = this.m.rest, rope = surface('rope', '#ffffff', { size: 0.05, bump: 0.7, strength: 0.75, rough: 0.95, mat: { vertexColors: true } }), leather = surface('leather', '#7a4a2a', { rough: 0.62 }); void sole;
    this.rig = new THREE.Group(); this.pins = []; const zr = SEAT[0] + 0.17;
    this.rope = this.strap(zr, 1.0, 0.05, 0.05, 0.026, rope, col('#d9c08c'), col('#8f7443')); this.flank = this.strap(-0.45, 1.08, -0.2, 0.034, 0.03, rope, col(this.name === 'biscuit' ? '#c9553d' : '#b23f2f'), col('#6d2219'));
    const pad = []; for (let i = 0; i <= 5; i++) { const row = [], z = zr + 0.02 + (i / 5 - 0.5) * 0.2; for (let j = 0; j <= 30; j++) { const e = Math.min(1, Math.min(j, 30 - j) / 3) * Math.min(1, Math.min(i, 5 - i)), h = this.hit(z, Math.PI / 2 + (j / 30 - 0.5) * 1.6, 1.0); row.push({ p: V().copy(h.p).addScaledVector(h.d, 0.004 + 0.016 * e), w: h.w }); } pad.push(row); }
    this.pad = this.skinned(pad, surface('leather', '#ffffff', { rough: 0.7, mat: { vertexColors: true, side: THREE.DoubleSide } }), (i, j) => col(i === 0 || i === 5 || j === 0 || j === 30 ? '#3f2516' : '#6d4225'));
    // the hold itself is stiff: it must not move against the chest
    const top = this.surface(zr, Math.PI / 2, 1.0); this.handle = V(0, top + 0.055, SEAT[0] + 0.2);
    const hold = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.017, 7, 14, Math.PI), leather); hold.position.set(0, top + 0.012, SEAT[0] + 0.2); hold.castShadow = true; this.rig.add(hold);
    for (const k of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.03, 7), leather); w.position.set(k * 0.062, top + 0.014, SEAT[0] + 0.2); this.rig.add(w); }
    // bell on a short strap under the chest
    const low = this.surface(zr, -Math.PI / 2, 1.0), bell = (this.bell = new THREE.Group()), brass = surface('metal', '#c9973a', { metal: 0.75, rough: 0.42, under: '#6b4a22' });
    const prof = [[0.012, 0], [0.034, -0.008], [0.042, -0.03], [0.045, -0.08], [0.06, -0.115], [0.064, -0.13], [0.056, -0.132], [0.05, -0.115]].map(([x, y]) => new THREE.Vector2(x, y - 0.045));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(prof, 9), brass), str = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.008).translate(0, -0.022, 0), leather), tongue = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5).translate(0, -0.18, 0), leather); brass.side = THREE.DoubleSide; cup.scale.z = 0.72; cup.castShadow = true;
    bell.add(cup, str, tongue); bell.position.set(0, low - 0.012, zr - 0.05); this.rig.add(bell);
    // contact: one soft patch under the body and one under each hoof
    const c = contact(1, 1, 0.42); this.shade = new THREE.InstancedMesh(c.geometry, c.material, 5); this.shade.renderOrder = 1; this.shade.frustumCulled = false;
    this.eyes = {}; for (const [s, k] of SIDES) this.eyes[s] = this.eye(s, k);
    this.trinkets();
    // pinned things sit where they belong on the resting bull, then ride their bone
    this.crown = this.pin(new THREE.Group(), 'Head', this.head0(0, 1.545, 1.385)); const M = new THREE.Matrix4();
    for (const [o, b] of this.pins) { const q = r[b]; o.updateMatrix(); M.compose(q.p, q.q, q.s).invert().multiply(o.matrix).decompose(o.position, o.quaternion, o.scale); this.m.bones[b].add(o); } // the file's own pose is not the rest pose, so work from rest
  }
  head0(x, y, z) { return V(x, y, z).sub(POLL).multiplyScalar(this.look.head).add(POLL); }
  eye(s, k) {
    const L = this.look, E = this.hide.eyes[s], g = new THREE.Group(), R = 0.051 * L.head; if (!Bull.eyeTex) Bull.eyeTex = {};
    const tex = (Bull.eyeTex[L.iris] ||= (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d8c3b0'; x.fillRect(0, 0, 256, 128); x.fillStyle = 'rgba(150,60,45,.35)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 256, Math.random() * 128, 14, 1);
      const el = (a, b, f) => { x.fillStyle = f; x.beginPath(); x.ellipse(64, 64, a, b, 0, 0, TAU); x.fill(); }; el(39, 39, '#1a0d07'); el(35, 35, L.iris); for (let i = 0; i < 46; i++) { x.strokeStyle = i % 2 ? 'rgba(20,8,2,.45)' : 'rgba(255,190,110,.16)'; x.lineWidth = 1.5; x.beginPath(); const a = (i / 46) * TAU; x.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 12); x.lineTo(64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34); x.stroke(); } el(25, 16, '#070403'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })());
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.12 })), skin = (this.lidMat ||= surface('leather', '#' + new THREE.Color(L.point).lerp(new THREE.Color(COATS[this.name].Main), 0.35).getHexString(), { rough: 0.7, size: 0.12, mat: { side: THREE.DoubleSide } }));
    const dome = new THREE.SphereGeometry(R * 1.13, 9, 4, 0, TAU, 0, Math.PI / 2), up = new THREE.Mesh(dome, skin), lo = new THREE.Mesh(dome, skin), glint = new THREE.Mesh(new THREE.CircleGeometry(R * 0.16, 7), new THREE.MeshBasicMaterial({ color: '#fff6e4' })), tilt = new THREE.Group();
    glint.position.set(-k * R * 0.26, R * 0.36, R * 0.93); glint.position.setLength(R * 1.03); glint.lookAt(V().copy(glint.position).multiplyScalar(2)); up.castShadow = false; tilt.add(up); const hole = new THREE.Mesh(new THREE.SphereGeometry(R * 1.1, 10, 8), new THREE.MeshBasicMaterial({ color: '#0d0705', side: THREE.BackSide })); g.add(ball, tilt, lo, glint, hole);
    if (L.frown < 0) { const lash = new THREE.InstancedMesh(new THREE.ConeGeometry(R * 0.055, R * 0.62, 3), new THREE.MeshBasicMaterial({ color: '#2a1a10' }), 5); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.3 + k * 0.4; lash.setMatrixAt(i, new THREE.Matrix4().compose(V(Math.sin(a) * R * 1.12, R * 0.02, Math.cos(a) * R * 1.12).multiplyScalar(1.1), Q().setFromUnitVectors(Y, V(Math.sin(a), 0.55, Math.cos(a)).normalize()), V(1, 1, 1))); } up.add(lash); }
    const x = V().crossVectors(Y, E.n).normalize(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(E.n, x), E.n));
    this.pin(g, 'Head', V().copy(E.c).addScaledVector(E.n, -0.028 * L.head)); return { up, lo, tilt, ball, k };
  }
  trinkets() {
    const L = this.look, ink = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const plate = (w, h, tex, p, bone, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.005).translate(0, -h / 2, 0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); m.rotation.set(0.12, ry, 0); return this.pin(m, bone, p); };
    const [num, c] = L.tag; this.tag = plate(0.062, 0.078, ink(64, 80, (x) => { x.fillStyle = c; x.fillRect(0, 0, 64, 80); x.fillStyle = 'rgba(60,30,10,.25)'; x.fillRect(0, 66, 64, 14); x.fillStyle = '#2b1d16'; x.beginPath(); x.arc(32, 11, 6, 0, TAU); x.fill(); x.font = `bold ${num.length > 2 ? 27 : 46}px Georgia`; x.textAlign = 'center'; x.fillText(num, 32, num.length > 2 ? 52 : 60); }), this.head0(0.325, 1.4, 1.372), 'Ear.L', 0.15);
    if (L.paper) this.paper = plate(0.1, 0.135, ink(96, 128, (x) => { x.fillStyle = '#efe6cf'; x.fillRect(0, 0, 96, 128); x.fillStyle = '#8b8574'; for (let i = 0; i < 6; i++) x.fillRect(10, 58 + i * 9, 40 + ((i * 37) % 36), 2.5); x.fillStyle = '#777'; x.fillRect(38, 7, 22, 4); x.strokeStyle = x.fillStyle = '#b0281c'; x.lineWidth = 3; x.save(); x.translate(48, 36); x.rotate(-0.2); x.strokeRect(-40, -13, 80, 25); x.font = 'bold 18px Georgia'; x.textAlign = 'center'; x.fillText('LATE', 0, 6); x.restore(); }), this.head0(-0.29, 1.41, 1.375), 'Ear.R', -0.2);
    if (L.ring) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 7, 16), new THREE.MeshStandardMaterial({ color: '#c8a24a', roughness: 0.28, metalness: 0.85 })); m.rotation.x = 0.25; this.noseRing = this.pin(m, 'Head', this.head0(0, 1.052, 1.782)); }
    if (L.daisy) { const g = new THREE.Group(), pet = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 5, 3).scale(0.55, 0.22, 1).translate(0, 0, 0.03), new THREE.MeshStandardMaterial({ color: '#fbf6e8', roughness: 0.8, flatShading: true }), 9), M = new THREE.Matrix4(); for (let i = 0; i < 9; i++) pet.setMatrixAt(i, M.makeRotationFromEuler(new THREE.Euler(-0.2, (i / 9) * TAU, 0, 'YXZ')));
      const mid = new THREE.Mesh(new THREE.IcosahedronGeometry(0.017, 0).scale(1, 0.6, 1), new THREE.MeshStandardMaterial({ color: '#e0a33b', roughness: 0.9, flatShading: true })); g.add(pet, mid); g.quaternion.setFromUnitVectors(Y, V(-0.35, 0.55, 0.75).normalize()); this.pin(g, 'Head', this.head0(-0.213, 1.475, 1.405), 1.35); }
  }
  // Put a hat on him: sits on the poll between the horns, a little crooked and a size up, whatever its own origin is. wear(null) takes it off.
  wear(o) {
    const old = this.crown.children[0]; if (old) this.crown.remove(old); this.hat = o || null; if (!o) return old || null;
    o.removeFromParent(); o.position.set(0, 0, 0); o.quaternion.identity(); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), g = new THREE.Group(), c = b.getCenter(V());
    o.position.set(-c.x, -b.min.y, -c.z); g.add(o); g.rotation.set(-0.03, 0.18, -0.2, 'YXZ'); g.position.set(0.012, -0.04, -0.008); g.scale.setScalar(1.3); this.crown.add(g); return old || null;
  }
  at(frame, v) { return V().copy(v).sub(this.pivot).applyQuaternion(frame.q).add(frame.p); }
  put2(n, p, q, s) { const b = this.m.bones[n]; b.position.copy(p).divideScalar(BULL); b.quaternion.copy(q); b.scale.set(1 / BULL, 1 / BULL, 1 / BULL); if (s) b.scale.multiply(s); b.updateMatrix(); b.updateWorldMatrix(false, true); } // extra bones hang off the unmoving root

  // ---- one frame ----
  // s: the ride state from sim.js, or anything with x z psi gait stride speed (see roam). dt in seconds.
  update(s, dt) {
    dt = clamp(dt, 1e-4, 0.1); const { m, d, F, life } = this, r = m.rest, kick = s.move?.kick ?? 0, gait = s.gait || (kick < 0.06 ? 'stand' : 'buck'), G = GAITS[gait] || GAITS.stand, p = s.phase || 0, kq = kick / 0.72;
    const f = V(Math.cos(s.psi), 0, -Math.sin(s.psi)), right = V(Math.sin(s.psi), 0, Math.cos(s.psi)), here = V(s.x, 0, s.z);
    // how fast he is really going, from where he was, so hooves are right whoever moves him
    const jump = !this.last || this.last.p.distanceTo(here) > 0.3 + 14 * dt; if (jump) { this.v.copy(f).multiplyScalar(gait === 'buck' || gait === 'stand' ? 0 : s.speed || 0); this.om = 0; }
    else { this.v.lerp(V().copy(here).sub(this.last.p).divideScalar(dt), ease(dt, 0.05)); this.om += (clamp(wrap(s.psi - this.last.psi) / dt, -8, 8) - this.om) * ease(dt, 0.07); }
    const spd = this.v.length(), own = cadence(gait === 'buck' ? 'walk' : gait, spd); let rate = own;
    if (gait !== 'buck' && gait !== 'stand') { if (typeof s.stride === 'number' && this.last && s.stride !== this.last.stride) { const q = (s.stride - (this.last.stride ?? 0) + 1) % 1; if (q < 0.4) rate = lerp(this.rate || own, q / dt, 0.3); this.ph = s.stride % 1; } else this.ph = (this.ph + own * dt) % 1; } this.rate = rate;
    this.last = { p: here, psi: s.psi, stride: s.stride }; const ph = this.ph;
    // cross-fade between gaits
    if (!this.wt || jump) { this.wt = {}; for (const n of NAMES) this.wt[n] = n === gait ? 1 : 0; } const fade = dt / (gait === 'buck' ? 0.2 : this.wt.buck > 0 ? 0.24 : 0.34); let sum = 0;
    const w = {}; for (const n of NAMES) { this.wt[n] = clamp(this.wt[n] + (n === gait ? fade : -fade), 0, 1); w[n] = smooth(this.wt[n]); sum += w[n]; } for (const n of NAMES) w[n] /= sum || 1; const wb = w.buck, wg = 1 - wb;
    const B = ZERO.slice(); for (const n of NAMES) if (n !== 'buck' && w[n] > 0) { const b = GAITS[n].body(ph), a = n === 'stand' ? 1 : clamp(spd / { walk: 0.7, trot: 1.8, run: 3 }[n], 0.25, 1); b.forEach((v, i) => (B[i] += v * w[n] * (i === 0 || i === 7 ? 1 : a))); }
    this.live(s, dt, gait, spd, wb); const sniff = clamp(s.sniff || 0, 0, 1) * wg, paw = gait === 'stand' ? clamp(s.paw || 0, 0, 1) : 0;
    const lean = clamp(-this.om * spd * 0.022, -0.16, 0.16) * wg, turn = clamp(this.om * (spd > 0.5 ? 0.2 : 0.12), -0.24, 0.24) * wg, breath = life.breathS;
    const pitch = (s.pitch || 0) * wb + B[1] - 0.03 * sniff - 0.025 * paw, roll = (s.roll || 0) * wb + B[2] + lean + life.shift * 0.022 * w.stand, y = (s.y ?? COM) * wb + (COM + B[0] + breath * 0.004 - 0.022 * sniff - 0.02 * paw) * wg;
    const q = rot(Y, s.psi + Math.PI / 2).multiply(rot(X, -pitch)).multiply(rot(Z, roll)), com = V(s.x, y, s.z).addScaledVector(f, 0.42 * Math.sin(pitch)).addScaledVector(right, -B[3] - life.shift * 0.03 * w.stand);
    const piv = V().copy(this.pivot).sub(V(0, COM, 0)).applyQuaternion(q).add(com);
    // the spine bends: rump tucks under to load, snaps up in the kick, and curves into a spin
    const tuck = 0.32 * bump((p + 0.2) % 1, 0, 0.42) * wb, snap = 0.3 * kq * bump(p, 0.42, 0.92) * wb, bend = clamp((s.headYaw || 0) * 0.4, -0.3, 0.3) * wb;
    F.chest.p.copy(piv); F.chest.q.copy(q).multiply(rot(Y, bend * 0.5 + turn * 0.55 + B[5]));
    F.hind.p.copy(piv); F.hind.q.copy(q).multiply(rot(Y, -bend - turn + B[4])).multiply(rot(X, snap - tuck + B[6])).multiply(rot(Z, clamp(-this.om * 0.03, -0.12, 0.12) * wb));
    const mid = { p: piv, q: Q().slerpQuaternions(F.hind.q, F.chest.q, 0.5) }, loin = { p: piv, q: Q().slerpQuaternions(F.hind.q, F.chest.q, 0.16) }, rigid = (n, fr) => d.put(n, this.at(fr, r[n].p), Q().copy(fr.q).multiply(r[n].q));
    rigid('Body', mid); rigid('Back', F.hind); rigid('Torso', loin); rigid('Torso2', mid); rigid('Torso3', F.chest);
    this.put2('Ribs', this.at(mid, r.Ribs.p), mid.q, V(1 + breath * 0.034 * (1 + life.blow), 1 + breath * 0.014 * (1 + life.blow), 1));

    this.neck(s, dt, B[7] + turn * 0, wb, wg, sniff, turn, p, kq);
    for (const n in this.legs) this.leg(this.legs[n], { s, dt, p, kq, gait, G, ph, rate, f, right, wb, wg, paw, jump, spd });
    this.wobble(dt, mid); this.swish(s, dt, wb);
    this.rig.position.copy(piv).sub(V().copy(this.pivot).applyQuaternion(F.chest.q)); this.rig.quaternion.copy(F.chest.q);
    const M = new THREE.Matrix4(); let i = 0; for (const n in this.legs) { const L = this.legs[n], h = clamp(1 - (L.pos.y - this.fet[L.e]) * 3.2, 0.001, 1); this.shade.setMatrixAt(i++, M.makeRotationY(s.psi + Math.PI / 2).scale(V(0.16 * h, 1, 0.19 * h)).setPosition(L.pos.x + right.x * -L.xo, 0.011, L.pos.z + right.z * -L.xo)); }
    const k = clamp(1.5 - piv.y * 0.5, 0.3, 1); this.shade.setMatrixAt(4, M.makeRotationY(s.psi + Math.PI / 2).scale(V(0.62 * k, 1, 1.3 * k)).setPosition(s.x, 0.01, s.z)); this.shade.instanceMatrix.needsUpdate = true;
  }
  // breath, blinks, ears, flies, snorts: everything he does without being told
  live(s, dt, gait, spd, wb) {
    const L = this.life, N = L.next, rnd = (a, b) => a + Math.random() * (b - a), look = this.look, busy = gait === 'buck' || gait === 'run'; L.t += dt;
    L.blow = clamp(L.blow + (busy ? dt * 0.16 : -dt * 0.045), 0, 1); L.breath += dt * TAU * (0.33 + L.blow * 1.0); L.breathS = Math.sin(L.breath);
    for (const k in N) N[k] -= dt; for (const k of ['L', 'R']) L.ear[k] += dt; L.tail += dt; L.snort += dt; L.blinkT += dt;
    if (N.blink < 0) { N.blink = rnd(1.6, look.lid > 0.4 ? 4 : 6); L.blinkT = 0; } if (N.ear < 0) { N.ear = rnd(0.7, 3.6); L.ear[Math.random() < 0.5 ? 'L' : 'R'] = 0; } if (N.fly < 0) { N.fly = rnd(1.2, 4.5); L.tail = 0; L.tailA = rnd(0.7, 1.3) * (Math.random() < 0.5 ? -1 : 1); }
    if (N.shift < 0) { N.shift = rnd(3, 8); L.shiftTo = rnd(-1, 1); } L.shift += (L.shiftTo - L.shift) * ease(dt, 0.9);
    if (N.snort < 0 || (s.snort && !L.told)) { N.snort = rnd(6, 14) / (1 + L.blow); L.snort = 0; this.onSnort?.(this.nose.clone(), V(0, -0.35, 1).applyQuaternion(this.head.q)); } L.told = !!s.snort;
    // eyes: lids drop for a blink, sleepy or cross by nature, wide when bucking
    const shut = L.blinkT < 0.24 ? Math.sin((Math.PI * L.blinkT) / 0.24) : 0, wide = Math.max(wb, s.ears < -0.3 ? 0.6 : 0); L.lid += (look.lid * (1 - 0.75 * wide * (look.frown > 0.3 ? 0.4 : 1)) - L.lid) * ease(dt, 0.15); const c = Math.max(shut, L.lid), gz = clamp((this.gaze || 0) * 0.5, -0.45, 0.45);
    for (const k in this.eyes) { const e = this.eyes[k]; e.up.rotation.x = lerp(-0.95, 0.32, c); e.lo.rotation.x = Math.PI + lerp(0.72, -0.24, shut + (look.frown > 0.3 ? 0.35 : 0.12) * (1 - shut)); e.tilt.rotation.z = e.k * look.frown * (0.55 + 0.45 * wide); e.ball.rotation.y = gz; }
    // ears: -1 pinned back, 0 easy, 1 pricked
    L.earS += ((s.ears ?? (wb > 0.5 ? -0.8 : gait === 'run' ? -0.45 : 0.1)) - L.earS) * ease(dt, 0.12);
    const chew = s.chew ? Math.min(1, s.chew) : 0, ch = L.t * TAU * 1.05; this.jaw = { x: (0.035 + 0.05 * Math.sin(ch * 1)) * chew + (L.snort < 0.35 ? 0.05 : 0) + 0.1 * wb * (0.6 + 0.4 * Math.sin(L.t * 9)), y: 0.075 * Math.cos(ch) * chew };
  }
  neck(s, dt, nod, wb, wg, sniff, turn, p, kq) {
    const { m, d, F, life } = this, r = m.rest, K = this.look2, rnd = life.t; let hy = s.headYaw || 0, hp = s.headPitch || 0; this.gaze = 0;
    if (s.lookAt && wb < 0.99) { const t = V().copy(s.lookAt).sub(this.at(F.chest, POLL)).applyQuaternion(Q().copy(F.chest.q).invert()); let a = Math.atan2(t.x, t.z); if (Math.abs(a) > 2.5 && this.side) a = Math.abs(a) * this.side; this.side = Math.sign(a) || 1; hy = clamp(a, -1.65, 1.65); hp += clamp(-Math.atan2(t.y, Math.hypot(t.x, t.z)) * 0.8, -0.35, 0.5); this.gaze = a - hy; }
    hy += wg * (0.03 * Math.sin(rnd * 0.7) + 0.02 * Math.sin(rnd * 1.9)) + sniff * 0.16 * Math.sin(rnd * 1.3);
    // the head goes first and the neck comes after it
    const spring = (k, to, om) => { const v = k + 'V'; K[v] += ((to - K[k]) * om * om - K[v] * 1.8 * om) * dt; K[k] += K[v] * dt; }, n = Math.ceil(dt / 0.02), h0 = dt; dt /= n; for (let i = 0; i < n; i++) { spring('hy', hy, 8); spring('ny', clamp(hy, -1.2, 1.2), 4.2); spring('hp', hp, 8); spring('np', hp, 4.5); } dt = h0;
    this.gaze += hy - K.hy; const ang = [];
    const drop = 0.12 + 0.62 * kq * bump(p, 0.22, 0.95) - 0.3 * bump(p, 0, 0.32), sling = kq * wb * (0.16 * Math.sin(TAU * (p - 0.12)) + 0.1 * Math.sin(TAU * 2 * p + 1)) + clamp(-this.om * 0.035, -0.16, 0.16) * wb;
    for (let i = 0; i < 4; i++) { const head = i === 3, buckP = drop * (head ? 0.42 + 0.5 * bump(p, 0.5, 0.86) * kq - 0.35 * bump(p, 0.05, 0.4) : 0.24), gP = head ? K.hp - K.np * 0.6 - 0.62 * sniff - nod * 0.35 : (nod + K.np * 0.6 + sniff * [1.4, 1.1, 0.8][i]) / (i ? 3 : 2.6);
      ang.push([(s.headYaw || 0) * 0.3 * wb + (head ? clamp(K.hy - K.ny, -0.6, 0.6) : (K.ny + turn * 0.8) * [0.3, 0.36, 0.34][i]) * wg, buckP * wb + gP * wg, -(s.headYaw || 0) * 0.08 * wb + sling * (head ? 0.5 : 0.3) + wg * (head ? 0.06 * Math.sin(rnd * 0.43) - 0.1 * K.ny : -0.05 * K.ny)]); }
    const chain = [['Neck1', r.Neck1.p], ['Neck2', r.Neck2.p], ['Neck3', r.Neck3.p], ['Head', POLL]], chin = V(0, 0.97, 1.7).sub(POLL); let hq, pt;
    for (let pass = 0; pass < 3; pass++) { // keep the nose out of the dirt
      hq = Q().copy(F.chest.q); pt = this.at(F.chest, r.Neck1.p); chain.forEach(([, p0], i) => { hq.multiply(rot(Y, ang[i][0])).multiply(rot(X, ang[i][1])).multiply(rot(Z, ang[i][2])); if (chain[i + 1]) pt.add(V().copy(chain[i + 1][1]).sub(p0).applyQuaternion(hq)); });
      const low = 0.035 - V().copy(chin).multiplyScalar(this.look.head).applyQuaternion(hq).add(pt).y; if (low <= 0) break; for (let i = 0; i < 4; i++) ang[i][1] -= low * [0.3, 0.3, 0.35, 0.55][i]; }
    hq = Q().copy(F.chest.q); pt = this.at(F.chest, r.Neck1.p);
    chain.forEach(([n2, p0], i) => { hq = Q().copy(hq).multiply(rot(Y, ang[i][0])).multiply(rot(X, ang[i][1])).multiply(rot(Z, ang[i][2])); d.put(n2, i === 3 ? V().copy(r.Head.p).sub(POLL).applyQuaternion(hq).add(pt) : pt, Q().copy(hq).multiply(r[n2].q)); if (i === 1) this.throat = { p: pt, q: hq }; if (chain[i + 1]) pt = V().copy(chain[i + 1][1]).sub(p0).applyQuaternion(hq).add(pt); });
    const on = (v) => V().copy(v).sub(POLL).applyQuaternion(hq).add(pt); this.head = { p: on(r.Head.p), q: hq }; this.horn.copy(on(V(0.17, 1.468, 1.414))); this.nose.copy(on(V(0, 1.05, 1.8)));
    this.put2('Jaw', on(r.Jaw.p), Q().copy(hq).multiply(rot(X, this.jaw.x)).multiply(rot(Y, this.jaw.y)));
    for (const [k, sg] of SIDES) { const t = life.ear[k], fl = t < 0.42 ? Math.sin(t * 30) * Math.exp(-t * 6) : 0, e = life.earS, lag = clamp(K.hyV * 0.05, -0.2, 0.2);
      this.put2('Ear.' + k, on(this.head0(...r['Ear.' + k].p.toArray())), Q().copy(hq).multiply(rot(Y, sg * (-0.42 * e - 0.55 * fl) + lag)).multiply(rot(Z, sg * (e < 0 ? 0.2 * e : 0.16 * e) - sg * 0.08 + 0.35 * fl * sg)).multiply(rot(X, 0.5 * fl))); }
  }

  // ---- legs ----
  // Each hoof is down (locked to the ground), stepping (a swing to where it will be needed) or in the air (on the traced buck path).
  home(L, t, st) { // where this hoof should land if it lands in t seconds and then stands for st
    const s = this.last, a = this.om * (t + st / 2), c = s.psi + clamp(a, -1.2, 1.2), n = lerp(1, this.nar, 1), r = this.m.rest[L.e === 'F' ? 'FrontUpperLeg.L' : 'BackLeg.L'].p, z = L.e === 'F' ? 0.672 : -0.8, lx = L.k * (r.x * n), mv = Math.min(this.v.length() * (t + st / 2), this.v.length() * t + 0.4), dir = V().copy(this.v).applyAxisAngle(Y, a / 2);
    if (dir.lengthSq() > 1e-9) dir.setLength(mv); return V(s.p.x + dir.x + Math.cos(c) * z - Math.sin(c) * lx, this.fet[L.e], s.p.z + dir.z - Math.sin(c) * z - Math.cos(c) * lx);
  }
  leg(L, o) {
    const { s, dt, p, kq, gait, G, ph, rate, f, right, wb, wg, paw, jump, spd } = o, { m, d, F } = this, r = m.rest, front = L.e === 'F', fr = front ? F.chest : F.hind, S = L.s, buck = gait === 'buck', fy = this.fet[L.e];
    const sh = `${front ? 'Front' : 'Back'}Shoulder.${S}`, up = front ? `FrontUpperLeg.${S}` : `BackLeg.${S}`, hip = this.at(fr, r[up].p), total = front ? this.len.fu + this.len.fl : this.len.h1 + this.len.h2 + this.len.h3, reach0 = front ? total : total * 0.93;
    this.nar = G.narrow; const bph = (p + L.off2 + 1) % 1, gph = (ph - G.on[L.n] + 1) % 1, was = L.mode; let down, air = null, heel = 0, load = 0;
    const calm = clamp(1 - kq * 1.4, 0, 1);
    if (jump) { L.mode = 'plant'; L.plant.copy(this.home(L, 0, 0)); L.at.copy(L.plant); L.yaw = s.psi; L.off.set(0, 0, 0); }
    if (buck) {
      down = calm > 0.5 || (front ? bph > 0.57 || bph < 0.05 : bph > 0.945 || bph < 0.29);
      let [kf, ku] = key(front ? FRONT : HIND, bph); kf = lerp(kf, front ? 0.03 : -0.02, calm); ku = lerp(ku, -0.97, calm); const drive = clamp(spd * 0.05, 0, 0.16) * (bph > 0.4 || !front ? 1 : 0);
      air = V().copy(hip).addScaledVector(f, (kf + (down ? 0 : drive)) * reach0).addScaledVector(Y, ku * reach0).addScaledVector(right, -L.k * 0.02); air.y = Math.max(fy, air.y);
      if (!down) L.mode = 'air'; else if (L.mode === 'air') { L.mode = 'plant'; L.plant.set(L.at.x, fy, L.at.z); L.yaw = s.psi; }
    } else {
      down = gait === 'stand' || gph < G.duty; if (down) L.done = false;
      if (L.mode === 'air' || (L.mode === 'plant' && !down && !L.done)) this.lift(L, down ? 0.26 : Math.max(0.12, (1 - gph) / Math.max(0.2, rate)), G.lift[front ? 0 : 1]);
    }
    const st = buck ? 0.22 : gait === 'stand' ? 0 : G.duty / Math.max(0.25, rate);
    if (L.mode === 'plant') { // a leg that has run out of reach, or a stander with a foot in the wrong place, takes a step
      const hx = hip.x - L.plant.x, hz = hip.z - L.plant.z, ran = Math.hypot(hx, hz), want = this.home(L, 0, 0), off = Math.hypot(want.x - L.plant.x, want.z - L.plant.z), others = Object.values(this.legs).filter((q) => q !== L && q.mode === 'step').length;
      if (gait === 'stand' && !paw && ((off > (L.settled ? 0.17 : 0.1) && !others) || off > 0.42)) { this.lift(L, off > 0.42 ? 0.22 : 0.42, G.lift[front ? 0 : 1]); L.settled = true; }
      else if (gait !== 'stand' && ran > (buck ? 0.4 : 0.56) && hx * this.v.x + hz * this.v.z > 0) this.lift(L, clamp(0.3 / Math.max(1, spd), 0.09, 0.17), buck ? 0.12 : 0.1);
      if (gait !== 'stand') L.settled = false;
    }
    let to;
    if (L.mode === 'step') {
      const rem = Math.max(dt, (1 - L.t) * 0.12, down || buck || gait === 'stand' ? L.left : (1 - gph) / Math.max(0.2, rate)); L.left = rem - dt; L.t = Math.min(1, L.t + ((1 - L.t) * dt) / rem);
      const land = this.home(L, L.left, st), t = L.t, e = smooth(t), hz = V(hip.x, 0, hip.z).addScaledVector(this.v, L.left), dx = land.x - hz.x, dz = land.z - hz.z, dd = Math.hypot(dx, dz); if (dd > 0.5) { land.x = hz.x + (dx * 0.5) / dd; land.z = hz.z + (dz * 0.5) / dd; } if (L.aim) land.copy(L.aim.lerp(land, ease(dt, 0.05) * (1 - e))); else L.aim = land.clone(); // plans may change, but not at the last moment
      to = V(lerp(L.from.x, land.x, e), lerp(L.from.y, fy, smooth(t)) + L.high * (front ? Math.sin(Math.PI * t ** 0.85) : 0.75 * Math.sin(Math.PI * t) + 0.25 * Math.sin(Math.PI * Math.min(1, t * 1.6))), lerp(L.from.z, land.z, e)); L.yaw += wrap(s.psi + this.om * L.left - L.yaw) * ease(dt, 0.08);
      heel = front ? lerp(L.th0, 0, ss(0.6, 1, t)) + 0.75 * Math.sin(Math.PI * clamp(t * 1.25, 0, 1)) - 0.16 * bump(t, 0.72, 1) : lerp(L.th0, 0, ss(0.45, 0.95, t)) + 0.5 * Math.sin(Math.PI * clamp(t * 1.3, 0, 1)) - 0.12 * bump(t, 0.7, 1);
      if (t >= 1) { L.mode = 'plant'; L.done = true; L.plant.set(land.x, fy, land.z); to = L.plant.clone(); heel = 0; this.onStep?.(L); }
    } else if (L.mode === 'plant') { to = L.plant.clone(); if (!buck && gait !== 'stand') { const u = gph / G.duty; heel = u < 1.02 ? G.heel * ss(0.72, 1, u) * clamp(spd, 0, 1) : 0; load = Math.sin(Math.PI * clamp(u, 0, 1)) * clamp(spd * 0.4, 0.3, 1); } else load = buck ? 0.7 : 0.3; }
    else to = air;
    if (paw && front && L.k === (s.pawSide || -1)) { // rake the dirt: up and forward, then drag it back
      const t = (this.life.t * 0.95) % 1, u = t < 0.42 ? smooth(t / 0.42) : 1 - ss(0.42, 0.86, t), g = V().copy(this.home(L, 0, 0)).addScaledVector(f, lerp(-0.34, 0.2, u)); g.y = fy + (t < 0.42 ? 0.15 * Math.sin((Math.PI * t) / 0.42) : t > 0.86 ? 0.05 * Math.sin((Math.PI * (t - 0.86)) / 0.14) : 0);
      const k = smooth(paw); to = V().copy(L.plant).lerp(g, k); heel = k * (t < 0.42 ? 0.9 * Math.sin((Math.PI * t) / 0.42) : 0.35 * (1 - u)); if (t > 0.5 && this.pawT <= 0.5) this.onPaw?.(to.clone().setY(0)); this.pawT = t; L.settled = false; L.raking = true;
    } else if (L.raking) { L.raking = false; L.plant.set(L.at.x, fy, L.at.z); L.mode = 'plant'; if (L.at.y > fy + 0.01 || true) this.lift(L, 0.3, 0.05); to = L.at.clone(); }
    // any change of plan starts from where the hoof is: the difference fades instead of popping
    if (L.mode !== was && !jump && L.mode !== 'step') { L.off.copy(L.at).sub(to); if (L.mode === 'plant') { L.off.x = L.off.z = 0; } }
    L.off.multiplyScalar(Math.exp(-dt / (L.mode === 'air' ? lerp(0.035, 0.16, wg) : 0.022))); L.at.copy(to).add(L.off); L.at.y = Math.max(fy, L.at.y);
    L.w += ((L.mode === 'plant' ? 1 : 0) - L.w) * ease(dt, 0.025);
    if (L.mode === 'air') heel = (front ? 0.9 : bph > 0.6 && bph < 0.85 ? 1.9 : 1.0); L.th += (heel - L.th) * ease(dt, 0.022); L.tp += ((L.mode === 'plant' ? 0.3 * heel - 0.22 * load : 0.7 * heel) - L.tp) * ease(dt, 0.03);
    // hoof rolls over its toe while it is down, and hangs from the fetlock in the air
    const yaw = rot(Y, (L.mode === 'air' ? s.psi : L.yaw) + Math.PI / 2), qp = Q().copy(yaw).multiply(rot(X, L.tp)), qh = Q().copy(yaw).multiply(rot(X, L.th)), pas = this[`pastern${L.e}`], hoof = this[`hoof${L.e}`], hang = V().copy(pas).applyQuaternion(qp).add(V().copy(hoof).applyQuaternion(qh));
    const flat = V().copy(pas).add(hoof).applyQuaternion(yaw), fet = V().copy(L.at).addScaledVector(V().copy(flat).sub(hang), L.mode === 'air' ? 0 : 1 - (1 - L.w) * 0.3); fet.y = Math.max(fet.y, -hang.y, -V().copy(pas).applyQuaternion(qp).add(V(0, hoof.y, hoof.z - 0.14).applyQuaternion(qh)).y);
    // shoulder and hip give a little, so a standing leg stays straight and never lets go of the ground
    const bodyFwd = V().copy(Z).applyQuaternion(fr.q), out = V(), max = total * 0.992, sg = V().copy(fet).sub(hip).dot(bodyFwd); if (front) hip.addScaledVector(bodyFwd, clamp(sg, -0.42, 0.42) * 0.26 * wg); else hip.addScaledVector(bodyFwd, clamp(sg + 0.12, -0.42, 0.42) * 0.1 * wg);
    out.copy(hip).sub(fet); const D = out.length(); out.divideScalar(D || 1); const give = front ? clamp(max * 0.992 - D, -0.075, 0.07) * lerp(0, wb > 0.5 ? 0.6 : 1, L.w) : Math.min(0, Math.max(max - D, -0.075)) * L.w; L.give = lerp(L.give ?? give, give, give < (L.give ?? 0) ? 1 : ease(dt, 0.045)); hip.addScaledVector(out, L.give);
    d.put(sh, V().copy(r[sh].p).sub(r[up].p).applyQuaternion(fr.q).add(hip), Q().copy(fr.q).multiply(r[sh].q));
    const k1 = V(), end = V(), left = V().copy(X).applyQuaternion(fr.q), pole = (a, b) => V().copy(b).sub(a).cross(left); // the way a joint points turns with the limb, so nothing can fold backwards
    if (front) { reach(hip, fet, this.len.fu, this.len.fl, pole(hip, fet), k1, end); d.aim(up, hip, V().copy(k1).sub(hip), pole(hip, k1)); d.aim(`FrontLowerLeg.${S}`, k1, V().copy(end).sub(k1), pole(k1, end)); L.knee = V().copy(k1); }
    else {
      const down1 = V().copy(fet).sub(hip), D2 = clamp(down1.length(), this.fold[48][0], this.fold[0][0]); down1.normalize(); let i = 1; while (i < 48 && this.fold[i][0] > D2) i++; const [a0, b0] = this.fold[i - 1], [a1, b1] = this.fold[i], swing = lerp(b0, b1, clamp((a0 - D2) / (a0 - a1), 0, 1));
      const cd = V().copy(down1).applyAxisAngle(left, swing), hock = V().copy(fet).addScaledVector(cd, -this.len.h3), hk = V(); reach(hip, hock, this.len.h1, this.len.h2, pole(hip, hock), k1, hk); end.copy(fet).sub(hk).setLength(this.len.h3).add(hk); // cannon bone from the fold table
      d.aim(up, hip, V().copy(k1).sub(hip), pole(hip, k1)); d.aim(`BackUpperLeg.${S}`, k1, V().copy(hk).sub(k1), pole(k1, hk)); d.aim(`BackLowerLeg.${S}`, hk, V().copy(end).sub(hk), pole(hk, end)); L.knee = V().copy(k1); L.hock = hk;
    }
    L.hip = hip; L.end = end; L.pos.copy(end); const ik = `IK${front ? 'Front' : 'Back'}Leg.${S}`, ff = `${front ? 'FF' : 'FFB'}.${S}`;
    d.put(ik, end, Q().copy(qp).multiply(r[ik].q)); d.put(ff, V().copy(pas).applyQuaternion(qp).add(end), Q().copy(qh).multiply(r[ff].q));
  }
  lift(L, dur, high) { L.mode = 'step'; L.aim = null; L.from.copy(L.at); L.t = 0; L.left = dur; L.high = high; L.th0 = L.th; }

  // ---- loose bits ----
  wobble(dt, mid) { // dewlap, belly and bell lag behind the body
    const go = (J, base, k, c, max, g) => { if (!J.b) { J.b = base.clone(); return; } const h = Math.min(dt, 1 / 30), v = V().copy(base).sub(J.b).divideScalar(dt), a = V().copy(v).sub(J.bv).divideScalar(dt).clampLength(0, 60); J.b.copy(base); J.bv.copy(v); J.v.addScaledVector(J.o, -k * h).addScaledVector(a, -g * h).multiplyScalar(Math.exp(-c * h)); J.o.addScaledVector(J.v, h); if (J.o.length() > max) { J.o.setLength(max); J.v.multiplyScalar(0.6); } };
    const r = this.m.rest, t = this.throat, d = V().copy(r.Dewlap.p).sub(r.Neck2.p).applyQuaternion(t.q).add(t.p), b = this.at(mid, r.Belly.p); go(this.jig.Dewlap, d, 130, 5, 0.075, 0.55); go(this.jig.Belly, b, 240, 9, 0.03, 0.3);
    this.put2('Dewlap', V().copy(d).add(this.jig.Dewlap.o), Q().copy(t.q).multiply(rot(Z, clamp(V().copy(this.jig.Dewlap.o).applyQuaternion(Q().copy(t.q).invert()).x * 5, -0.5, 0.5)))); this.put2('Belly', V().copy(b).add(this.jig.Belly.o), mid.q);
    const q = Q().copy(this.F.chest.q).invert(), g = V(0, -9.8, 0).sub(V().copy(this.jig.Belly.v).multiplyScalar(6)).applyQuaternion(q), A = this.bellA, W = this.bellV, h = Math.min(dt, 1 / 30); // pendulum
    W.x += ((clamp(g.z, -20, 20) * -5 - A.x * 60) - W.x * 3) * h; W.z += ((clamp(g.x, -20, 20) * 5 - A.z * 60) - W.z * 3) * h; A.addScaledVector(W, h); this.bell.rotation.set(clamp(A.x, -1.1, 1.1), 0, clamp(A.z, -1.1, 1.1));
    const sw = clamp(this.look2.hyV * 0.2 + this.jig.Dewlap.o.x * 3, -0.5, 0.5); if (this.tag) this.tag.rotation.z = this.tag.userData.z0 === undefined ? (this.tag.userData.z0 = this.tag.rotation.z) : this.tag.userData.z0 + sw; if (this.paper) this.paper.rotation.z = this.paper.userData.z0 === undefined ? (this.paper.userData.z0 = this.paper.rotation.z) : this.paper.userData.z0 + sw * 1.4;
  }
  swish(s, dt, wb) {
    const r = this.m.rest, n = 7, F = this.F.hind, base = this.at(F, r.Tail1.p), h = Math.min(dt, 1 / 30), L = this.life, T = this.tail, k60 = (k) => 1 - (1 - k) ** (h * 60), inv = Q().copy(F.q).invert();
    const lash = L.tail < 1.1 && wb < 0.5 ? L.tailA * Math.sin((L.tail / 1.1) * TAU) * Math.sin((Math.PI * L.tail) / 1.1) : 0, up = (s.gait === 'run' ? 0.55 : s.gait === 'trot' ? 0.3 : 0.05) * (1 - wb) + 0.5 * wb, Tq = Q().copy(F.q).multiply(rot(Y, -lash * 0.5)).multiply(rot(Z, lash * 1.0)).multiply(rot(X, up * 0.8));
    const want = (i) => V().copy(r[`Tail${i + 1}`].p).sub(r.Tail2.p).applyQuaternion(Tq).add(this.at(F, r.Tail2.p));
    if (!T.length || T[0].p.distanceTo(base) > 1.5) { T.length = 0; for (let i = 1; i <= n; i++) { const p = this.at(F, r[`Tail${i}`].p); T.push({ p, o: p.clone(), l: i < 2 ? 0 : r[`Tail${i}`].p.distanceTo(r[`Tail${i - 1}`].p) }); } }
    T[0].p.copy(base);
    for (let i = 1; i < n; i++) {
      const t = T[i], v = V().copy(t.p).sub(t.o).multiplyScalar(0.965); t.o.copy(t.p); t.p.add(v); t.p.y -= 6 * h * h;
      t.p.lerp(i < 2 ? this.at(F, r[`Tail${i + 1}`].p) : want(i), k60(i < 2 ? 0.9 : i < 3 ? 0.4 : lash ? 0.16 - i * 0.012 : 0.035));
    }
    for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) { T[i].p.sub(T[i - 1].p).setLength(T[i].l).add(T[i - 1].p); if (i > 2) { const q = V().copy(T[i].p).sub(F.p).applyQuaternion(inv).add(this.pivot), lim = q.y < 0.75 ? -0.93 : -1.0; if (q.z > lim && Math.abs(q.x) < 0.36) { q.z = lim; T[i].p.copy(q.sub(this.pivot).applyQuaternion(F.q).add(F.p)); } } if (T[i].p.y < 0.1) T[i].p.y = 0.1; }
    const back = V(0, 0, -1).applyQuaternion(F.q);
    for (let i = 1; i <= n; i++) {
      const nm = `Tail${i}`, a = r[nm].p, b = i < n ? r[`Tail${i + 1}`].p : V().copy(a).add(V(0, -0.1, 0));
      if (!this.d.ref[nm]) this.d.define(nm, V().copy(b).sub(a), V(0, 0, -1));
      this.d.aim(nm, T[i - 1].p, i < n ? V().copy(T[i].p).sub(T[i - 1].p) : V().copy(T[i - 1].p).sub(T[i - 2].p), back);
    }
  }
  addTo(scene) { scene.add(this.root, this.rig, this.shade); return this; }
  dispose() { for (const o of [this.root, this.rig, this.shade]) { o.removeFromParent(); o.traverse((q) => { q.geometry?.dispose(); }); } this.shade.dispose(); }
}

// ---------- nobody on him ----------
// roam(state, dt, opts) moves state.x z psi gait stride speed, and gives him something to do: trot off, circle, slow down, stop and look
// back, then stroll, sniff, paw, chew. opts: { man: Vector3 (who he looks back at), radius = 11, avoid: [{x,z,r}], allowChute, target: {x,z},
// charge, box: {x0,x1,z0,z1}, calm: skip the trotting off }. Everything it remembers is in state.ai: delete that to start again.
const CHUTE = [-11.6, -7.4, -1.2, 1.2], PACE = { stand: 0, walk: 1.05, trot: 2.6, run: 5.4 }, MAXTURN = { walk: 0.95, trot: 1.05, run: 1.15 }; // rad/s
function trouble(x, z, psi, o) { // how far into something he would be, 0 when clear
  const c = Math.cos(psi), sn = -Math.sin(psi); let bad = 0; if (!o.box) bad += Math.max(0, Math.hypot(x, z) - (o.radius ?? 11) + 0.13);
  for (const b of [1.45, 0.7, 0, -0.65, -1.15]) { const px = x + c * b, pz = z + sn * b;
    if (o.box) bad += Math.max(0, o.box.x0 + 0.3 - px, px - o.box.x1 + 0.3) + Math.max(0, o.box.z0 + 0.3 - pz, pz - o.box.z1 + 0.3);
    else if (!o.allowChute) { const ox = Math.min(px - CHUTE[0] + 0.45, CHUTE[1] + 0.45 - px), oz = Math.min(pz - CHUTE[2] + 0.45, CHUTE[3] + 0.45 - pz); if (ox > 0 && oz > 0) bad += Math.min(ox, oz); }
    for (const a of o.avoid || []) bad += Math.max(0, a.r + 0.45 - Math.hypot(px - a.x, pz - a.z)); }
  return bad;
}
export function roam(s, dt, o = {}) {
  dt = Math.min(dt, 0.1); const rnd = (a, b) => a + Math.random() * (b - a), A = (s.ai ||= { act: o.calm ? 'stand' : 'leave', t: o.calm ? 1 : rnd(2.2, 3), v: Math.max(0, s.speed ?? 0), k: 0, turn: Math.random() < 0.5 ? 1 : -1, think: 0, goal: null });
  s.speed ??= 0; s.stride ??= 0; s.headYaw = 0; s.move ??= { kick: 0.02 }; A.t -= dt; A.think -= dt; const R = o.radius ?? 11, box = o.box, go = (act, t) => { A.act = act; A.t = t; };
  const spot = () => { for (let i = 0; i < 12; i++) { const a = rnd(0, TAU), q = Math.sqrt(Math.random()) * (R - 3), x = box ? rnd(box.x0 + 1.3, box.x1 - 1.3) : Math.cos(a) * q, z = box ? rnd(box.z0 + 0.9, box.z1 - 0.9) : Math.sin(a) * q; if (Math.hypot(x - s.x, z - s.z) > (box ? 1 : 4) && !trouble(x, z, s.psi, o)) return { x, z }; } return { x: 0, z: 0 }; };
  // what next
  if (o.target) { A.act = 'chase'; A.goal = o.target; } else if (A.act === 'chase') go('leave', 1);
  if (A.t <= 0) switch (A.act) {
    case 'leave': go('circle', rnd(3, 4.5)); break; case 'circle': go('slow', rnd(1.8, 2.8)); break; case 'slow': go('back', rnd(2.6, 4)); break;
    case 'stroll': go(['sniff', 'gaze', 'chew', 'paw', 'sniff', 'gaze'][Math.floor(Math.random() * 6)], rnd(2.5, 5.5)); break;
    default: if (Math.random() < 0.3 && A.act !== 'chew') go(Math.random() < 0.5 ? 'chew' : 'gaze', rnd(2, 4)); else { go('stroll', rnd(4, 9)); A.goal = spot(); } }
  const act = A.act, pace = act === 'chase' ? (o.charge ? 'run' : 'walk') : act === 'leave' || act === 'circle' ? 'trot' : act === 'slow' || act === 'stroll' ? 'walk' : 'stand';
  let want = act === 'chase' && !o.charge && Math.hypot(o.target.x - s.x, o.target.z - s.z) < 1.9 ? 0 : PACE[pace] * (box ? 0.75 : 1), aim = s.psi; if (act === 'stroll' && Math.hypot(A.goal.x - s.x, A.goal.z - s.z) < 1) A.t = 0;
  if (act === 'leave') { const m = o.man || { x: s.x - Math.cos(s.psi), z: s.z + Math.sin(s.psi) }; aim = Math.atan2(-(s.z - m.z), s.x - m.x); } else if (act === 'circle' || act === 'slow') { const a = Math.atan2(s.z, s.x) - 0.45 * A.turn, q = Math.min(R - 2.5, Math.max(4, Math.hypot(s.x, s.z))); aim = Math.atan2(-(Math.sin(a) * q - s.z), Math.cos(a) * q - s.x); } else if (A.goal && (act === 'stroll' || act === 'chase')) aim = Math.atan2(-(A.goal.z - s.z), A.goal.x - s.x);
  // pick a curve: roll a few turning circles forward and take the best one that stays out of trouble
  const now = trouble(s.x, s.z, s.psi, o); if (A.think <= 0 && want > 0) {
    A.think = 0.12; const v = Math.max(A.v, 0.6), mt = Math.min(MAXTURN[pace], v / (box ? 0.7 : 1.25)); let best = 1e9;
    for (let i = -4; i <= 4; i++) { const k = (i / 4) * mt; let x = s.x, z = s.z, a = s.psi, bad = 0; const n = 14, h = Math.max(2.6, 5.2 / v) / n; for (let j = 1; j <= n; j++) { a += k * h; x += Math.cos(a) * v * h; z -= Math.sin(a) * v * h; bad += Math.max(0, trouble(x, z, a, o) - (j < 4 ? now * 0.98 : 0)) * (n + 4 - j); if (j === 5) A.a5 = a; }
      const cost = bad * 14 + Math.abs(wrap(aim - A.a5)) * 1.1 + Math.abs(k - A.k) * 0.35 + Math.abs(k) * 0.1; if (cost < best) { best = cost; A.want = k; A.bad = bad; } } }
  if (want > 0 && A.bad > 6) want = Math.min(want, 0.7); // tight spot: slow down and turn harder
  A.v += clamp(want - A.v, -2.2 * dt * (A.v > 3 ? 1.6 : 1), 1.9 * dt * (pace === 'run' ? 1.8 : 1)); if (want === 0 && A.v < 0.12) A.v = 0; A.k += clamp((want > 0 ? A.want || 0 : 0) - A.k, -2.6 * dt, 2.6 * dt);
  const k = A.k * clamp(A.v / 0.5, 0, 1), a = s.psi + k * dt, nx = s.x + Math.cos(a) * A.v * dt, nz = s.z - Math.sin(a) * A.v * dt, then = trouble(nx, nz, a, o);
  if (then > now + 1e-9 && then > 0.12) { A.v = Math.max(0, A.v - 6 * dt); A.think = 0; if (A.v < 0.15 && want > 0) { const g = wrap(Math.atan2(s.z, -s.x) - s.psi), t = s.psi + Math.sign(g) * 0.55 * dt; if (box || Math.abs(g) > 0.2) s.psi = t; } } // boxed in: shuffle round until there is room
  else { s.x = nx; s.z = nz; s.psi = a; } s.omega = k;
  const v = (s.speed = A.v), g0 = s.gait, up = (n, lim) => v > lim * (g0 === n ? 0.86 : 1); s.gait = v < 0.06 ? 'stand' : up('run', 3.7) || (g0 === 'run' && v > 3.1) ? 'run' : v > (g0 === 'trot' || g0 === 'run' ? 1.45 : 1.7) ? 'trot' : 'walk'; s.stride = (s.stride + cadence(s.gait, v) * dt) % 1;
  // what his front end is up to
  const E = (q, to, tau = 0.35) => { s[q] = (s[q] || 0) + (to - (s[q] || 0)) * ease(dt, tau); if (Math.abs(s[q]) < 0.002) s[q] = 0; }, still = v < 0.06, sniffing = act === 'sniff' || (act === 'stroll' && A.goal && Math.sin(A.t * 1.1) > 0.55);
  E('sniff', sniffing ? (still ? 1 : 0.72) : 0, 0.45); E('paw', act === 'paw' && still ? 1 : 0, 0.18); E('chew', act === 'chew' || (act === 'gaze' && A.t < 2) ? 1 : 0, 0.25); E('ears', act === 'back' || act === 'gaze' ? 0.9 : act === 'chase' && o.charge ? -0.9 : act === 'leave' ? -0.4 : 0.15, 0.3); E('headPitch', act === 'chase' && o.charge ? 0.35 : act === 'paw' ? 0.25 : 0, 0.3);
  if (act === 'gaze' && !((A.gazeT = (A.gazeT || 0) - dt) > 0)) { A.gazeT = rnd(1, 2.2); const b = s.psi + rnd(-1.1, 1.1); A.gaze = V(s.x + Math.cos(b) * 8, rnd(0.6, 2.2), s.z - Math.sin(b) * 8); }
  s.lookAt = act === 'back' || act === 'chase' ? (o.man ? V(o.man.x, Math.max(0.4, o.man.y || 0), o.man.z) : o.target ? V(o.target.x, 1, o.target.z) : null) : act === 'paw' && o.man ? V(o.man.x, 0.6, o.man.z) : act === 'gaze' && still ? A.gaze : null; return s;
}
