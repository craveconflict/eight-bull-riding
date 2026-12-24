// Every sound in the game. The voices are recordings (voices/), almost everything else is computed here, with a few real recordings folded in.
//
// Each sound is worked out once, sample by sample, into a buffer (in a background worker, which is this same file),
// then played through a handful of WebAudio nodes. That keeps the ride cheap and lets a recording replace any sound:
// drop a file in sounds/ and name it below. It is trimmed and brought to the loudness of the sound it replaces.
//   name: 'sounds/a.mp3' | ['sounds/a.mp3', 'sounds/b.mp3'] | { src: (either), mix: 0.8 }   mix = lay it over the built in sound
//   endless beds are called 'loop:crowd', 'loop:wind' and so on. If a file fails to load the built in sound plays.
export const SAMPLES = {
  cheer: { src: ['sounds/cheer1.mp3', 'sounds/cheer2.mp3'], mix: 0.7 }, roar: { src: 'sounds/applause.mp3', mix: 0.7 }, applause: 'sounds/applause.mp3', 'loop:roarbed': { src: 'sounds/clap-loop.mp3', mix: 0.6 },
  hoof: { src: [1, 2, 3, 4, 5, 6].map((i) => `sounds/hoof${i}.mp3`), mix: 0.75 }, clank: ['sounds/bell1.mp3', 'sounds/bell2.mp3', 'sounds/bell3.mp3', 'sounds/bell4.mp3'], cowbell: ['sounds/bell1.mp3', 'sounds/bell3.mp3'], gallop: 'sounds/gallop.mp3',
};

const SR = 44100, TAU = Math.PI * 2, HOP = 64;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const mul32 = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
let R = mul32(1); // reseeded for every render, so a sound comes out the same on every machine
const rr = (a, b, r = R) => a + (b - a) * r(), pick = (a) => a[(R() * a.length) | 0];
const memo = (fn, m = {}) => (k = '') => (m[k] ??= fn(k));

// ------------------------------------------------------------------ signal toolbox: plain arrays, seconds, Hz
const len = (sec) => Math.max(1, Math.ceil(sec * SR)), buf = (sec) => new Float32Array(len(sec));
const gen = (sec, f) => { const o = buf(sec); for (let i = 0; i < o.length; i++) o[i] = f(i / SR); return o; };
const noise = (sec, env = () => 1) => { const o = buf(sec); for (let i = 0; i < o.length; i++) o[i] = (R() * 2 - 1) * env(i / SR); return o; };
const tone = (sec, f, env, shape = Math.sin) => { const o = buf(sec), fn = typeof f === 'function'; let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += (TAU * (fn ? f(t) : f)) / SR; o[i] = shape(p) * env(t); } return o; };
const ad = (a, t60) => (t) => (t < a ? t / a : Math.exp((-6.9 * (t - a)) / t60)); // attack, then a natural decay
const hump = (d, k = 2) => (t) => (t <= 0 || t >= d ? 0 : Math.sin((Math.PI * t) / d) ** k);
const pts = (...p) => (t) => { if (t <= p[0]) return p[1]; for (let i = 2; i < p.length; i += 2) if (t < p[i]) { const u = (t - p[i - 2]) / (p[i] - p[i - 2]); return lerp(p[i - 1], p[i + 1], u * u * (3 - 2 * u)); } return p[p.length - 1]; };
const add = (out, x, at = 0, g = 1) => { const o = Math.round(at * SR), n = Math.min(x.length, out.length - o); for (let i = Math.max(0, -o); i < n; i++) out[o + i] += x[i] * g; return out; };
const mix = (sec, ...parts) => { const o = buf(sec); for (const [x, at, g] of parts) add(o, x, at, g); return o; };
const gain = (x, g) => { const fn = typeof g === 'function'; for (let i = 0; i < x.length; i++) x[i] *= fn ? g(i / SR) : g; return x; };
const drive = (x, k) => { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; };
const peak = (x) => { let m = 1e-9; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return m; };
// state variable filter, safe to sweep: f is a number or a function of time
function filt(x, mode, f, q = 0.7) {
  const fn = typeof f === 'function', k = 1 / q; let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0;
  for (let i = 0; i < x.length; i++) {
    if (fn ? !(i & 31) : !i) { const g = Math.tan((Math.PI * clamp(fn ? f(i / SR) : f, 10, SR * 0.45)) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
    const v3 = x[i] - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b;
    x[i] = mode === 'lp' ? v2 : mode === 'bp' ? k * v1 : x[i] - k * v1 - v2;
  }
  return x;
}
const lp = (x, f, q) => filt(x, 'lp', f, q), hp = (x, f, q) => filt(x, 'hp', f, q), bp = (x, f, q) => filt(x, 'bp', f, q);
const ring = (x, list) => { const dry = x.slice(); for (const [f, q, g] of list) add(x, bp(dry.slice(), f, q), 0, g); return x; }; // boosts, like a wooden body
// struck object: every mode is [Hz, loudness, seconds to fade 60 dB]
function modes(sec, list, soft = 0.0006) {
  const o = buf(sec);
  for (const [f, g, t60] of list) { const r = Math.exp(-6.9 / (t60 * SR)), w = (TAU * f) / SR, c = 2 * r * Math.cos(w), q = r * r, z = Math.min(o.length, len(t60 * 1.4)); let y1 = 0, y2 = -Math.sin(w) / r; for (let i = 0; i < z; i++) { const y = c * y1 - q * y2; y2 = y1; y1 = y; o[i] += y * g; } }
  const n = len(soft); for (let i = 0; i < n && i < o.length; i++) o[i] *= i / n; return o;
}
// loose dirt, gravel, crackle: many tiny bursts, thick at the start
function grit(sec, count, lo, hi, bias = 2.2) {
  const o = buf(sec);
  for (let k = 0; k < count; k++) { const d = rr(0.0015, 0.008), at = (sec - 0.03) * R() ** bias; add(o, bp(noise(d * 3, ad(0.0004, d * 2.4)), rr(lo, hi), rr(0.8, 2.5)), at, rr(0.2, 1) * (1 - at / sec)); }
  return o;
}
// stick and slip: what makes leather, rope and rusty hinges creak. f = slips per second
function creaky(sec, f, body, jitter = 0.25, env = () => 1) {
  const o = buf(sec); let p = 0, step = 1;
  for (let i = 0; i < o.length; i++) { const t = i / SR; p += (f(t) * step) / SR; if (p >= 1) { p -= 1; step = 1 + (R() - 0.5) * 2 * jitter; o[i] += rr(0.5, 1); } o[i] = (o[i] + (R() - 0.5) * 0.015) * env(t); }
  const s = buf(sec); for (const [fr, q, g] of body) add(s, bp(o.slice(), fr, q), 0, g * Math.sqrt(q)); return s;
}
const stereo = (sec) => [buf(sec), buf(sec)], both = (s, f) => { s.forEach(f); return s; };
const place = (s, x, at, g, pan = 0, rate = 1, wrap = false) => { // into a stereo pair; wrap makes a loop with no seam at all
  const N = s[0].length, o = Math.round(at * SR), n = Math.floor((x.length - 2) / rate), a = ((pan + 1) * Math.PI) / 4, gl = g * Math.cos(a) * 1.414, gr = g * Math.sin(a) * 1.414;
  for (let i = 0; i < n; i++) { let j = o + i; if (j >= N) { if (!wrap) break; j %= N; } const p = i * rate, k = p | 0, v = x[k] + (x[k + 1] - x[k]) * (p - k); s[0][j] += v * gl; s[1][j] += v * gr; }
};
const seam = (x, fade) => { const f = len(fade), n = x.length - f, o = x.slice(0, n); for (let i = 0; i < f; i++) { const a = (i / f) * Math.PI * 0.5; o[i] = x[i] * Math.sin(a) + x[n + i] * Math.cos(a); } return o; }; // the end melts into the start

// loudness as people hear it (ITU-R BS.1770), so every sound lands where the mix wants it
function loudness(chs, whole) {
  const n = chs[0].length, hop = len(0.05), pow = new Float64Array(Math.ceil(n / hop) + 5);
  const K = Math.tan((Math.PI * 1681.97) / SR), Vh = 1.58486, Vb = Vh ** 0.49967, Q = 0.70718, a0 = 1 + K / Q + K * K, b0 = (Vh + (Vb * K) / Q + K * K) / a0, b1 = (2 * (K * K - Vh)) / a0, b2 = (Vh - (Vb * K) / Q + K * K) / a0, a1 = (2 * (K * K - 1)) / a0, a2 = (1 - K / Q + K * K) / a0;
  const J = Math.tan((Math.PI * 38.135) / SR), q = 0.50033, d0 = 1 + J / q + J * J, c1 = (2 * (J * J - 1)) / d0, c2 = (1 - J / q + J * J) / d0;
  for (const x of chs) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0; for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2, z = y - 2 * y1 + y2 - c1 * z1 - c2 * z2; x2 = x1; x1 = v; y2 = y1; y1 = y; z2 = z1; z1 = z; pow[(i / hop) | 0] += z * z; } }
  let best = 0; if (whole) { for (const p of pow) best += p / n; } else for (let i = 0; i < pow.length; i++) best = Math.max(best, (pow[i] + (pow[i + 1] || 0) + (pow[i + 2] || 0)) / (hop * 3)); // the ear adds up about 150 ms, so a click is not boosted as if it were a note
  return -0.691 + 10 * Math.log10(best + 1e-12);
}
function finish(chs, lufs, loop = false) {
  if (!Array.isArray(chs)) chs = [chs];
  if (!loop) { let top = 0, end = chs[0].length; for (const x of chs) { hp(x, 28, 0.6); top = Math.max(top, peak(x)); } while (end > 400 && chs.every((x) => Math.abs(x[end - 1]) < top * 0.0012)) end--; chs = chs.map((x) => x.slice(0, end)); }
  const g = 10 ** ((lufs - loudness(chs, loop)) / 20), n = chs[0].length, a = len(0.0006), z = Math.min(len(0.012), n >> 2);
  for (const x of chs) for (let i = 0; i < n; i++) { let v = x[i] * g; const m = Math.abs(v); if (m > 0.5) v = Math.sign(v) * (0.5 + 0.3 * Math.tanh((m - 0.5) / 0.3)); if (!loop) v *= Math.min(1, i / a, (n - 1 - i) / z); x[i] = v; }
  return chs;
}

// ------------------------------------------------------------------ throats: the bull, the people, the crowd
// Vocal folds (KLGLOTT88 pulse) and breath through a row of moving formants. ctl(t, c) fills c every 1.5 ms.
function throat(sec, ctl, { bw = [80, 100, 140, 220, 300], open = 0.62, rough = 0, jit = 0.008, tilt = 2600 } = {}) {
  const o = buf(sec), n = bw.length, A = new Float64Array(n), B = new Float64Array(n), D = new Float64Array(n), y1 = new Float64Array(n), y2 = new Float64Array(n), kt = 1 - Math.exp((-TAU * tilt) / SR);
  const c = { f0: 120, F: [500, 1500, 2500, 3500, 4400, 5200, 6000, 7000], av: 0, ah: 0, af: 0, ff: 4000 }; let p = 0, cyc = 0, per = 1, g = 1, l = 0, av = 0, ah = 0, af = 0, da = 0, dh = 0, df = 0, n1 = 0, n2 = 0, fa = 0, fb = 0, fc = 0;
  for (let i = 0; i < o.length; i++) {
    if (!(i % HOP)) {
      ctl(i / SR, c); da = (c.av - av) / HOP; dh = (c.ah - ah) / HOP; df = (c.af - af) / HOP;
      for (let j = 0; j < n; j++) { const r = Math.exp((-Math.PI * bw[j]) / SR); D[j] = -r * r; B[j] = 2 * r * Math.cos((TAU * Math.min(c.F[j], 15000)) / SR); A[j] = 1 - B[j] - D[j]; }
      const r = Math.exp((-Math.PI * c.ff * 0.45) / SR); fc = -r * r; fb = 2 * r * Math.cos((TAU * c.ff) / SR); fa = 1 - r;
    }
    av += da; ah += dh; af += df; p += (c.f0 * per) / SR;
    if (p >= 1) { p -= 1; cyc++; per = 1 + (R() - 0.5) * 2 * (jit + rough * 0.05); g = 1 - (cyc & 1 ? rough * 0.5 : 0) - R() * (0.05 + rough * 0.35); }
    let s = 0, flow = 0; if (p < open) { const u = p / open; s = 2 * u - 3 * u * u; flow = u * (1 - u) * 4; }
    l += (s * g * av - l) * kt; const w = R() * 2 - 1; let x = l + w * ah * (0.4 + 0.6 * flow);
    for (let j = 0; j < n; j++) { const y = A[j] * x + B[j] * y1[j] + D[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; x = y; }
    const fr = fa * w * af + fb * n1 + fc * n2; n2 = n1; n1 = fr; o[i] = x + fr;
  }
  return o;
}
// a bull is a person with a throat more than twice as long. shut 1 = mouth closed, 0 = wide open
const beast = (sec, f0, shut, amp, breath, o = {}) => throat(sec, (t, c) => {
  c.f0 = f0(t); const k = shut(t); [[190, 330], [520, 730], [980, 1230], [1450, 1700], [1950, 2200], [2500, 2750], [3250, 3450], [4100, 4300]].forEach(([a, b], i) => (c.F[i] = lerp(b, a, k))); c.av = amp(t) * (1 - 0.45 * k); c.ah = breath(t);
}, { bw: [75, 110, 160, 230, 300, 380, 460, 560], tilt: 2600, open: 0.7, jit: 0.015, ...o });

const rasp = (x, g) => { const y = hp(drive(gain(x.slice(), 1 / peak(x)), 4), 900); return add(gain(x, 1 / peak(x)), y, 0, g); }; // a hoarse edge on top
const V = { IY: [285, 2250, 2950], IH: [400, 1950, 2550], EH: [540, 1800, 2480], AE: [680, 1680, 2420], AA: [740, 1120, 2450], AO: [580, 880, 2420], UH: [450, 1050, 2250], UW: [320, 900, 2250], AH: [630, 1220, 2400], W: [300, 680, 2200], Y: [280, 2150, 2900] };
// ---- a townful of people. A few dozen different throats are made once, then scattered hundreds deep.
const folk = (i) => { const r = mul32(i * 77 + 5), girl = i % 2; return { hz: girl ? rr(185, 260, r) : rr(98, 150, r), size: girl ? rr(1.1, 1.22, r) : rr(0.92, 1.05, r), rough: r() * 0.25 }; };
function cry(i, sec, pitch, shapes, amp, o = {}) { const p = folk(i), path = shapes.map((s) => V[s]); return throat(sec, (t, c) => { const u = clamp((t / sec) * (path.length - 1), 0, path.length - 1.001), k = u | 0; c.f0 = p.hz * pitch(t) * (1 + 0.012 * Math.sin(t * 36 + i)); for (let j = 0; j < 3; j++) c.F[j] = lerp(path[k][j], path[k + 1][j], u - k) * p.size; c.F[3] = 3500 * p.size; c.av = amp(t); c.ah = (o.breath ?? 0.08) * amp(t); }, { bw: [90, 120, 170, 260], rough: Math.max(p.rough, o.rough || 0), tilt: o.tilt || 4200, open: o.open || 0.62 }); }
const POOL = memo((kind) => Array.from({ length: kind === 'talk' ? 14 : 12 }, (_, i) => {
  const d = rr(0.9, 1.7), a = rr(0.03, 0.1), e = (t) => clamp(t / a) * clamp((d - t) / (d * 0.45)); let x;
  if (kind === 'yeah') x = cry(i, d, pts(0, 1.3, d * 0.3, rr(1.7, 2), d, 1.15), ['Y', 'EH', 'AE', 'AH'], e, { rough: 0.2, tilt: 9000, open: 0.48 });
  if (kind === 'woo') x = cry(i, d, pts(0, 1.5, d * 0.35, rr(2.1, 2.7), d, 1.6), ['W', 'UW', 'UW'], e, { tilt: 8000, open: 0.52 });
  if (kind === 'aah') x = cry(i, d, pts(0, 1.5, d * 0.25, rr(1.7, 2.2), d, 1.3), ['AH', 'AA', 'AA'], e, { rough: 0.25, tilt: 9000, open: 0.48 });
  if (kind === 'ooh') x = cry(i, 0.95, pts(0, 1.25, 0.14, rr(1.5, 1.75), 0.95, 1), ['UH', 'AO', 'UW'], (t) => clamp(t / 0.05) * clamp((0.95 - t) / 0.6), { breath: 0.25 });
  if (kind === 'aww') x = cry(i, 1.5, pts(0, 1.35, 0.3, rr(1.45, 1.6), 1.5, 0.85), ['AH', 'AO', 'AO', 'UH'], (t) => clamp(t / 0.12) * clamp((1.5 - t) / 0.7), { breath: 0.15 });
  if (kind === 'ha') { const n = 3 + ((R() * 5) | 0), g = rr(0.145, 0.24), f = rr(1.3, 1.5); x = cry(i, n * g + 0.1, (t) => f - (t / g) * 0.06 + 0.25 * Math.exp(-(t % g) * 14), ['AH', 'AE', 'AH'], (t) => (t < n * g ? Math.max(0, Math.sin(((t % g) / g) * Math.PI * 1.4 - 0.3)) ** 1.4 * (1 - (0.7 * t) / (n * g)) : 0), { breath: 0.3 }); }
  if (kind === 'talk') { const n = 22, g = rr(0.17, 0.23), loud = Array.from({ length: n + 1 }, () => (R() < 0.16 ? 0 : rr(0.4, 1))), up = loud.map(() => rr(0.86, 1.22)); x = cry(i, n * g, (t) => { const k = (t / g) | 0; return lerp(up[k], up[k + 1] ?? 1, (t / g) % 1) * (1.08 - (0.16 * ((k % 7) + 1)) / 7); }, Array.from({ length: n + 1 }, () => pick(['AH', 'EH', 'IH', 'AA', 'UH', 'Y', 'W', 'AE', 'AO'])), (t) => { const k = Math.min(n - 1, (t / g) | 0); return loud[k] * Math.sin(Math.PI * ((t / g) % 1)) ** 0.7; }, { breath: 0.12, tilt: 3600 }); } // chatter too far off to make out any words
  if (kind !== 'talk') add(x, hp(x.slice(), 1500, 0.6), 0, 1.2); return gain(x, 0.5 / peak(x));
}));
const CLAPS = memo(() => Array.from({ length: 20 }, () => { const x = mix(0.06, [bp(noise(0.05, ad(0.0008, rr(0.02, 0.045))), rr(900, 2300), rr(0.8, 1.8)), 0, 1], [bp(noise(0.05, ad(0.001, 0.05)), rr(420, 800), 2), 0, 0.5]); return gain(x, 0.5 / peak(x)); }));
function clapping(s, people, sec, level, from = 0) { const c = CLAPS(); for (let p = 0; p < people; p++) { const pan = rr(-0.9, 0.9), far = rr(0.25, 1), rate = rr(3.3, 5.2), mine = pick(c), stop = sec * rr(0.55, 1); for (let t = from + R() * 0.7; t < stop; t += (1 / rate) * rr(0.88, 1.12)) place(s, mine, t, level * far * rr(0.6, 1) * clamp((stop - t) / 0.9, 0.2, 1), pan, rr(0.95, 1.05)); } }
const throng = (s, kinds, n, spread, level) => { for (let i = 0; i < n; i++) place(s, pick(POOL(pick(kinds))), spread(R()), level * rr(0.15, 1) ** 1.3, rr(-0.95, 0.95), rr(0.88, 1.18)); return s; };

// ------------------------------------------------------------------ effects
const LEATHER = [[430, 5, 1], [820, 6, 0.8], [1350, 7, 0.5], [2100, 6, 0.25]], RUST = [[640, 9, 0.8], [1180, 12, 1], [1950, 12, 0.7], [2900, 10, 0.35]];
const boom = (sec, hi, lo, fall, t60) => drive(tone(sec, (t) => lo + (hi - lo) * Math.exp(-t * fall), ad(0.0025, t60)), 1.8); // soft clipping adds overtones, so small speakers still show the thump
const cow = (k = 1) => modes(0.5, [[562 * k, 1, 0.24], [845 * k, 0.9, 0.2], [1318 * k, 0.5, 0.13], [1845 * k, 0.32, 0.1], [2690 * k, 0.22, 0.07], [3580 * k, 0.12, 0.05]]);
const ding = (f, t = 1.6) => modes(t, [[f, 1, t], [f * 2.004, 0.45, t * 0.7], [f * 2.76, 0.3, t * 0.45], [f * 5.4, 0.14, t * 0.2], [f * 1.003, 0.6, t * 0.9]]);
const wood = (f, d = 0.05) => modes(0.12, [[f, 1, d], [f * 1.72, 0.5, d * 0.7], [f * 2.63, 0.25, d * 0.5]], 0.001);
const snap = (d, f, q) => bp(noise(d * 1.6, ad(0.0008, d)), f, q); // short bright knock
const knock = (d, f, q) => bp(noise(d * 1.4, ad(0.0025, d)), f, q); // a dull one, flesh or earth
const swish = (d, lo, hi, q = 1.1) => bp(noise(d, hump(d, 1.7)), (t) => lo + (hi - lo) * Math.sin((Math.PI * t) / d) ** 2, q);
const blow = (d, flap, top) => { const x = noise(d, (t) => (t < top ? t / top : Math.exp((-3.6 * (t - top)) / (d - top)) * clamp((d - t) / 0.05))), o = buf(d); for (const [f, q, g] of [[260, 2, 1], [640, 2.5, 0.8], [1250, 2.5, 0.55], [2300, 2, 0.3]]) add(o, bp(x.slice(), f, q), 0, g); return gain(o, (t) => 1 - flap * (0.5 + 0.5 * Math.sin(TAU * 27 * t + 4 * Math.sin(t * 9)))); }; // air through a big wet nose
const chirp = (f) => { const x = buf(0.085); for (let k = 0; k < 4; k++) add(x, tone(0.016, f * (1 - k * 0.004), hump(0.016, 1)), k * 0.02, 0.5 + k * 0.17); return x; };
const saw = (p) => ((p / TAU) % 1) * 2 - 1;
const flute = (d, f, env) => add(tone(d, f, (t) => env(t) * (1 + 0.1 * Math.sin(t * 38)), (p) => Math.sin(p) + 0.14 * Math.sin(2 * p) + 0.05 * Math.sin(3 * p)), bp(noise(d, env), f, 6), 0, 0.35);
const wolf = () => { const k = rr(0.92, 1.08); return mix(1.25, [flute(0.42, pts(0, 1050 * k, 0.32, 2250 * k, 0.42, 2320 * k), hump(0.42, 0.6)), 0, 1], [flute(0.62, pts(0, 1250 * k, 0.2, 2050 * k, 0.6, 850 * k), hump(0.62, 0.6)), 0.55, 1]); };
const jingle = () => add(gain(hp(noise(0.3, ad(0.002, 0.12)), 4200), 0.5), modes(0.3, [[5200, 0.2, 0.16], [6850, 0.2, 0.13], [8100, 0.15, 0.1]]));
const tune = (sec, list) => { const o = buf(sec); for (const [inst, m, at, d, g = 1] of list) { const x = sound(inst, midi(m), d, 0.8), n = len(d); for (let i = 0, a = g; i < x.length && at * SR + i < o.length; i++) { if (i > n) a *= 0.9995; o[Math.round(at * SR) + i] += x[i] * a; } } return o; };

// n = different takes, lufs = how loud, wet = share sent to the arena echo, cool = shortest gap between two, vary = random pitch
const FX = {
  // the bull
  hoof: { n: 6, lufs: -21, wet: 0.08, cool: 0.02, vary: 0.07, make: () => { const k = rr(0.85, 1.2); return mix(0.4, [boom(0.22, 126 * k, 54, 34, 0.15), 0, 0.62], [knock(0.1, 210 * k, 0.6), 0, 2.4], [knock(0.06, 560 * k, 0.7), 0, 1.6], [knock(0.035, 1500, 0.6), 0.001, 0.6], [grit(0.34, 46, 900, 4600), 0.006, 1.3]); } },
  land: { n: 4, lufs: -16, wet: 0.14, cool: 0.06, vary: 0.05, make: () => { const gap = rr(0.016, 0.034); return drive(mix(0.75, [boom(0.4, 100, 44, 17, 0.3), 0, 0.6], [boom(0.3, 118, 50, 26, 0.2), gap, 0.45], [knock(0.2, 170, 0.6), 0, 2.6], [knock(0.12, 380, 0.7), gap, 2], [knock(0.05, 1200, 0.6), gap, 0.6], [grit(0.65, 130, 700, 4200, 1.7), 0.01, 1.25]), 1.2); } },
  kick: { n: 4, lufs: -21, wet: 0.08, cool: 0.08, make: () => mix(0.42, [swish(0.26, 170, 780, 0.9), 0, 1.6], [creaky(0.12, () => 70, LEATHER, 0.4, hump(0.12)), 0.04, 0.5], [snap(0.03, 1300, 1), 0.13, 0.7], [boom(0.16, 95, 52, 30, 0.12), 0.13, 0.35]) },
  gallop: { n: 1, lufs: -20, wet: 0.08, cool: 1, make: () => { const x = buf(4); for (let t = 0.05, i = 0; t < 3.6; t += 0.42, i++) [0, 0.1, 0.2].forEach((k) => add(x, FX.hoof.make(), t + k, hump(4, 1)(t))); return x; } },
  snort: { n: 4, lufs: -20, wet: 0.1, cool: 0.35, vary: 0.05, make: () => { const d = rr(0.5, 0.75); return mix(d + 0.35, [blow(d, 0.55, 0.05), 0, 1], [lp(noise(d, ad(0.03, d * 0.7)), 180, 0.8), 0, 1.4], [blow(0.3, 0.7, 0.09), d + 0.02, 0.3]); } },
  breath: { n: 4, lufs: -31, wet: 0.05, cool: 0.2, make: () => blow(rr(0.3, 0.45), 0.15, 0.1) },
  grunt: { n: 5, lufs: -20, wet: 0.1, cool: 0.4, vary: 0.06, make: () => { const d = rr(0.24, 0.4), f = rr(92, 112); return add(beast(d + 0.1, pts(0, f * 0.9, 0.05, f * 1.15, d, f * 0.72), pts(0, 0.8, 0.06, 0.25, d, 0.9), pts(0, 0, 0.025, 1, d * 0.6, 0.7, d, 0), pts(0, 0.05, 0.03, 0.4, d, 0.1), { rough: 0.45 }), blow(d, 0.3, 0.03), 0, 0.12); } },
  moo: { n: 3, lufs: -18, wet: 0.25, cool: 1.2, vary: 0.04, make: () => { const d = rr(1.5, 2.1), f = rr(100, 116); return add(rasp(beast(d + 0.3, pts(0, f * 0.86, 0.22, f, d * 0.55, f * 1.34, d * 0.8, f * 1.12, d, f * 0.78), pts(0, 1, 0.3, 0.9, 0.55, 0.1, d * 0.75, 0.15, d, 0.95), pts(0, 0, 0.14, 0.75, 0.5, 1, d * 0.8, 0.8, d, 0), pts(0, 0.02, 0.5, 0.1, d * 0.8, 0.2, d, 0.05, d + 0.1, 0), { rough: 0.18 }), 0.12), blow(0.35, 0.2, 0.12), d - 0.1, 0.05); } },
  bellow: { n: 2, lufs: -16, wet: 0.3, cool: 1.2, vary: 0.04, make: () => { const d = rr(1.3, 1.7), f = rr(112, 128); return rasp(beast(d + 0.15, pts(0, f * 0.8, 0.12, f * 1.1, d * 0.45, f * 1.85, d * 0.7, f * 1.5, d, f * 0.7), pts(0, 0.7, 0.15, 0, d * 0.7, 0, d, 0.8), pts(0, 0, 0.05, 1, d * 0.75, 0.9, d, 0), pts(0, 0.05, 0.3, 0.35, d, 0.15, d + 0.1, 0), { rough: 0.5, tilt: 3000 }), 0.3); } },
  clank: { n: 5, lufs: -26, wet: 0.12, cool: 0.05, vary: 0.05, make: () => { const k = rr(0.97, 1.03); return lp(mix(0.6, [cow(k), 0, 0.5], [cow(k * 1.004), rr(0.05, 0.09), 0.2], [snap(0.012, 2600, 1), 0, 0.4]), 5200); } },
  // the rider and his gear
  creak: { n: 5, lufs: -26, wet: 0.05, cool: 0.12, vary: 0.1, make: () => { const d = rr(0.3, 0.6), f = rr(38, 60); return creaky(d, pts(0, f, d * 0.5, f * rr(1.3, 2.1), d, f * 0.8), LEATHER, 0.3, hump(d, 0.9)); } },
  whoosh: { n: 5, lufs: -23, wet: 0.08, cool: 0.08, vary: 0.08, make: () => { const d = rr(0.28, 0.38); return mix(d + 0.05, [swish(d, 260, 1500, 1), 0, 1], [gain(hp(noise(d, hump(d, 3)), 1800), (t) => Math.max(0, Math.sin(TAU * 24 * t)) ** 2), 0.02, 0.22]); } },
  whip: { n: 3, lufs: -23, wet: 0.08, cool: 0.1, make: () => mix(0.3, [swish(0.2, 420, 2200, 1.4), 0, 1], [snap(0.02, 1900, 1.2), 0.13, 0.6]) },
  regrip: { n: 3, lufs: -22, wet: 0.05, make: () => mix(0.4, [snap(0.04, 900, 0.9), 0, 1.2], [boom(0.1, 180, 95, 40, 0.08), 0, 0.5], [creaky(0.24, pts(0, 90, 0.24, 160), LEATHER, 0.2, hump(0.24)), 0.07, 1.1]) },
  save: { n: 1, lufs: -21, wet: 0.12, vary: 0.02, make: () => mix(1, [swish(0.26, 400, 2100, 1), 0, 0.5], [snap(0.03, 1500, 1), 0.1, 0.5], [tune(0.9, [['banjo', 'E4', 0, 0.8], ['banjo', 'B4', 0.06, 0.8], ['banjo', 'E5', 0.12, 0.8]]), 0.09, 1.4]) },
  heartbeat: { n: 2, lufs: -22, wet: 0, cool: 0.2, vary: 0.02, make: () => { const b = (f, d) => drive(tone(d, (t) => f + 45 * Math.exp(-t * 40), ad(0.008, d * 0.9)), 2.6); return lp(mix(0.42, [b(58, 0.16), 0, 1], [b(66, 0.13), 0.17, 0.7]), 420); } },
  riser: { n: 1, lufs: -24, wet: 0.1, vary: 0, make: () => { const d = 2.6, s = (f, k) => tone(d, (t) => f * 2 ** (((t / d) ** 1.5 * 7) / 12), (t) => (t / d) ** 1.6 * (0.55 + 0.45 * Math.sin(TAU * (9 + 2.5 * (t / d)) * t + k)), saw); return gain(ring(lp(mix(d, [s(146.8, 0), 0, 0.5], [s(147.6, 1), 0, 0.5], [s(220, 2), 0, 0.4], [s(293.7, 3), 0, 0.3]), (t) => 700 + 1900 * (t / d)), [[460, 3, 0.6], [1100, 3, 0.4]]), (t) => clamp((d - t) / 0.08)); } },
  thud: { n: 4, lufs: -17, wet: 0.12, cool: 0.05, vary: 0.06, make: () => { const g = rr(0.07, 0.12); return drive(mix(0.7, [boom(0.3, 135, 56, 26, 0.2), 0, 0.6], [knock(0.14, 240, 0.6), 0, 2.6], [knock(0.07, 700, 0.7), 0, 1.5], [boom(0.2, 110, 52, 30, 0.13), g, 0.35], [knock(0.1, 300, 0.6), g, 1.5], [grit(0.55, 90, 900, 4200, 1.8), 0.015, 1.1]), 1.2); } },
  slide: { n: 2, lufs: -24, wet: 0.08, make: () => mix(0.8, [bp(noise(0.75, pts(0, 0, 0.05, 1, 0.75, 0)), pts(0, 900, 0.75, 420), 0.7), 0, 0.7], [grit(0.75, 120, 900, 3800, 1.4), 0, 0.5]) },
  crack: { n: 4, lufs: -19, wet: 0.08, vary: 0.08, make: () => { const x = buf(0.42); add(x, boom(0.12, 190, 80, 40, 0.08), 0.01, 0.6); for (let i = 0, t = 0; i < 9; i++, t += rr(0.004, 0.034)) { const f = rr(620, 1900); add(x, modes(0.05, [[f, 1, rr(0.012, 0.03)], [f * 1.63, 0.6, 0.014], [f * 2.4, 0.3, 0.01]], 0.0004), t, rr(0.35, 1) * (i ? 0.7 : 1)); add(x, snap(0.007, rr(1500, 3600), 1), t, 0.8); } return x; } },
  slap: { n: 2, lufs: -17, wet: 0.22, vary: 0.05, make: () => mix(0.25, [snap(0.035, 1500, 0.7), 0, 1.4], [snap(0.05, 620, 1.6), 0, 1], [boom(0.08, 260, 130, 40, 0.06), 0, 0.4]) },
  // the ring
  latch: { n: 3, lufs: -20, wet: 0.14, make: () => { const k = rr(0.94, 1.06), hit = (g) => mix(0.35, [modes(0.35, [[410 * k, 0.7, 0.09], [930 * k, 0.8, 0.16], [1540 * k, 0.6, 0.13], [2480 * k, 0.35, 0.09], [3700 * k, 0.2, 0.06]]), 0, 0.5 * g], [lp(noise(0.05, ad(0.0006, 0.03)), 2400), 0, 0.9 * g], [boom(0.1, 170, 85, 40, 0.07), 0, 0.5 * g]); return mix(0.5, [hit(0.6), 0, 1], [hit(1), rr(0.075, 0.1), 1]); } },
  gate: { n: 2, lufs: -17, wet: 0.2, vary: 0.02, make: () => { const rust = lp(creaky(0.72, pts(0, 210, 0.25, 330, 0.5, 285, 0.72, 420), RUST, 0.05, pts(0, 0, 0.06, 1, 0.5, 0.7, 0.72, 0)), 4200), slam = mix(0.8, [boom(0.35, 150, 58, 22, 0.28), 0, 1], [lp(noise(0.2, ad(0.0015, 0.12)), 850), 0, 1.6], [modes(0.6, [[186, 0.6, 0.16], [322, 0.5, 0.12], [1190, 0.18, 0.3], [1930, 0.14, 0.34], [2870, 0.08, 0.25]]), 0, 0.8], [FX.latch.make(), 0.05, 0.3]); return mix(1.6, [FX.latch.make(), 0, 0.8], [gain(rust, 0.5 / peak(rust)), 0.13, 1], [slam, 0.78, 1]); } },
  buzzer: { n: 1, lufs: -15, wet: 0.35, vary: 0, make: () => { const d = 1.15, s = (f) => gen(d, (t) => Math.tanh(3 * Math.sin(TAU * f * t)) * 0.6 + (((t * f) % 1) - 0.5) * 0.8), x = mix(d, [s(233), 0, 0.5], [s(294.5), 0, 0.42], [s(116.3), 0, 0.5]); gain(x, (t) => (1 - 0.3 * (0.5 + 0.5 * Math.tanh(4 * Math.sin(TAU * 60 * t)))) * clamp(t / 0.012) * clamp((d - t) / 0.09)); return lp(ring(hp(x, 190), [[720, 2.5, 1.2], [1500, 3, 0.8]]), 3300); } },
  horn: { n: 1, lufs: -15, wet: 0.35, vary: 0, make: () => { const d = 1.4, s = (f) => tone(d, (t) => f * (1 - 0.06 * Math.exp(-t * 30) - 0.05 * clamp((t - 1.15) * 5)), (t) => clamp(t / 0.02) * clamp((d - t) / 0.2), (p) => Math.tanh(4 * Math.sin(p) + 1.4 * Math.sin(2 * p))); return lp(ring(mix(d, [s(311), 0, 0.4], [s(370), 0, 0.4], [s(466), 0, 0.35]), [[950, 2, 1]]), 3000); } },
  cheer: { n: 2, lufs: -16, wet: 0.2, cool: 0.7, vary: 0.02, make: () => { const s = stereo(3.8); throng(s, ['yeah', 'woo', 'aah', 'yeah'], 90, (u) => 0.02 + u ** 1.6 * 2, 0.3); clapping(s, 46, 3.6, 0.42, 0.25); for (const t of [0.7, 1.5]) place(s, wolf(), t + R() * 0.4, 0.05, rr(-0.8, 0.8)); return both(s, (x) => gain(lp(x, 6200), (t) => clamp(t / 0.12) * clamp((3.8 - t) / 1.6))); } },
  roar: { n: 1, lufs: -14, wet: 0.2, cool: 1, vary: 0.02, make: () => { const s = stereo(5.6); throng(s, ['yeah', 'woo', 'aah', 'aah'], 190, (u) => u ** 1.3 * 3.8, 0.3); clapping(s, 70, 5.4, 0.42, 0.2); for (let i = 0; i < 4; i++) place(s, wolf(), 0.5 + i * 0.9 + R() * 0.4, 0.05, rr(-0.9, 0.9)); return both(s, (x) => gain(lp(x, 6400), (t) => clamp(t / 0.15) * clamp((5.6 - t) / 2.2))); } },
  gasp: { n: 2, lufs: -19, wet: 0.2, cool: 0.6, make: () => { const s = stereo(1.35); place(s, bp(noise(0.3, hump(0.3, 1.5)), pts(0, 900, 0.3, 1900), 1.2), 0, 0.12); throng(s, ['ooh'], 44, (u) => 0.1 + u * 0.16, 0.3); return both(s, (x) => lp(x, 4600)); } },
  aww: { n: 2, lufs: -20, wet: 0.2, cool: 0.8, make: () => both(throng(stereo(2.2), ['aww'], 40, (u) => u * 0.32, 0.3), (x) => lp(x, 4200)) },
  laugh: { n: 3, lufs: -20, wet: 0.18, cool: 0.8, make: () => both(throng(stereo(2.8), ['ha'], 26, (u) => u ** 1.4, 0.4), (x) => lp(x, 4800)) },
  applause: { n: 1, lufs: -19, wet: 0.2, cool: 0.8, vary: 0.02, make: () => { const s = stereo(3.8); clapping(s, 80, 3.8, 0.4); return both(s, (x) => gain(lp(x, 6500), (t) => clamp(t / 0.3))); } },
  whistle: { n: 2, lufs: -25, wet: 0.3, vary: 0.05, make: wolf },
  gust: { n: 2, lufs: -27, wet: 0, make: () => bp(noise(2.4, hump(2.4, 1.6)), (t) => 300 + 260 * Math.sin((Math.PI * t) / 2.4) ** 2, 0.9) },
  crickets: { n: 1, lufs: -31, wet: 0.05, vary: 0.02, make: () => { const s = stereo(2.8); for (const [f, pan, off, g] of [[4150, -0.5, 0, 1], [4480, 0.6, 0.23, 0.55], [3890, 0.1, 0.41, 0.35]]) for (let t = 0.05 + off; t < 2.5; t += 0.47) place(s, chirp(f), t + R() * 0.01, g * 0.4, pan); return s; } },
  bell: { n: 1, lufs: -23, wet: 0.12, vary: 0.01, make: () => add(ding(1480), snap(0.01, 3000, 1), 0, 0.3) },
  cowbell: { n: 3, lufs: -22, wet: 0.12, vary: 0.03, make: () => lp(add(cow(rr(0.97, 1.03)), snap(0.012, 2400, 1), 0, 0.5), 5600) },
  // silly ones
  boing: { n: 3, lufs: -21, wet: 0.12, vary: 0.06, make: () => { const f = rr(120, 150), w = (t) => Math.sin(TAU * (10.5 + 5 * t) * t), x = tone(1, (t) => f * (1 + 0.75 * Math.exp(-t * 16) + 0.24 * Math.exp(-t * 3) * w(t)), ad(0.002, 1), (p) => Math.sin(p) + 0.55 * Math.sin(2.02 * p) + 0.35 * Math.sin(3.05 * p) + 0.2 * Math.sin(5.1 * p)); return add(x, bp(x.slice(), (t) => 700 + 500 * w(t), 2.5), 0, 1.2); } },
  slideup: { n: 1, lufs: -24, wet: 0.12, make: () => flute(0.62, pts(0, 520, 0.5, 1450), hump(0.62, 0.5)) }, slidedown: { n: 1, lufs: -24, wet: 0.12, make: () => flute(0.95, pts(0, 1400, 0.12, 1450, 0.95, 380), (t) => clamp(t / 0.03) * clamp((0.95 - t) / 0.12)) },
  pop: { n: 3, lufs: -23, wet: 0.05, vary: 0.12, make: () => mix(0.12, [tone(0.09, (t) => 330 + 900 * clamp(t / 0.045), ad(0.003, 0.09)), 0, 1], [snap(0.006, 1400, 1), 0.001, 0.5]) },
  squeak: { n: 3, lufs: -23, wet: 0.08, vary: 0.08, make: () => { const k = rr(0.9, 1.1), reed = (d, f) => lp(tone(d, f, hump(d, 0.6), (p) => Math.tanh(2.2 * Math.sin(p) + 0.6 * Math.sin(2 * p))), 3400); return mix(0.36, [reed(0.13, pts(0, 640 * k, 0.06, 1080 * k, 0.13, 900 * k)), 0, 1], [reed(0.17, pts(0, 820 * k, 0.05, 760 * k, 0.17, 480 * k)), 0.165, 0.6], [bp(noise(0.36, (t) => (t < 0.13 ? 1 : t > 0.165 ? 0.8 : 0.1) * clamp((0.35 - t) / 0.03)), 2300, 1), 0, 0.12]); } },
  kiss: { n: 2, lufs: -26, wet: 0.05, make: () => mix(0.2, [tone(0.07, pts(0, 900, 0.07, 1700), hump(0.07)), 0, 0.5], [snap(0.03, 2400, 1.5), 0.05, 1]) },
  // things
  camera: { n: 2, lufs: -23, wet: 0.05, vary: 0.02, make: () => { const c = (f) => mix(0.08, [snap(0.018, f, 1.2), 0, 1], [modes(0.06, [[f * 0.7, 0.4, 0.03], [f * 1.9, 0.2, 0.02]]), 0, 0.5]); return mix(0.5, [c(2100), 0, 1], [c(1500), 0.035, 0.7], [c(1800), 0.115, 0.9], [creaky(0.2, () => 95, [[1500, 3, 1], [2500, 3, 0.5]], 0.05, hump(0.2)), 0.17, 0.35]); } },
  coin: { n: 3, lufs: -25, wet: 0.08, vary: 0.05, make: () => { const c = (k) => modes(0.4, [[2650 * k, 1, 0.3], [4210 * k, 0.5, 0.2], [5630 * k, 0.28, 0.12]]); return mix(0.6, [c(1), 0, 0.6], [c(1.01), 0.085, 0.4], [c(0.995), 0.14, 0.22]); } },
  cash: { n: 1, lufs: -20, wet: 0.08, vary: 0.01, make: () => mix(1.5, [wood(330, 0.05), 0, 0.8], [snap(0.03, 1700, 1), 0.01, 0.9], [wood(420, 0.05), 0.07, 0.7], [bp(noise(0.16, hump(0.16)), pts(0, 700, 0.16, 1500), 1), 0.1, 0.5], [ding(2093, 1.2), 0.19, 0.42], [boom(0.12, 150, 80, 30, 0.1), 0.24, 0.6], [grit(0.25, 14, 2600, 5200, 1), 0.24, 0.4]) },
  stamp: { n: 2, lufs: -21, wet: 0.05, make: () => mix(0.3, [boom(0.16, 175, 82, 34, 0.12), 0, 1], [lp(noise(0.05, ad(0.001, 0.035)), 1600), 0, 1.1], [snap(0.04, 2600, 0.8), 0.075, 0.18]) },
  page: { n: 3, lufs: -28, wet: 0.03, vary: 0.08, make: () => mix(0.36, [bp(noise(0.3, (t) => hump(0.3, 1.2)(t) * (0.55 + 0.45 * Math.sin(t * 90 + Math.sin(t * 41) * 3))), pts(0, 1700, 0.15, 3200, 0.3, 2100), 0.8), 0, 1], [grit(0.3, 24, 2200, 4800, 0.9), 0, 0.5]) },
  tape: { n: 2, lufs: -23, wet: 0.05, make: () => { const d = 0.55; return lp(creaky(d, pts(0, 220, d, 520), [[1500, 1.2, 1], [2900, 1.4, 0.9]], 0.6, pts(0, 0.3, d * 0.8, 1, d, 0)), 5200); } },
  beep: { n: 1, lufs: -28, wet: 0.08, vary: 0, make: () => tone(0.16, 960, (t) => clamp(t / 0.006) * clamp((0.16 - t) / 0.03), (p) => Math.sin(p) + 0.12 * Math.sin(3 * p)) },
  flatline: { n: 1, lufs: -28, wet: 0.08, vary: 0, make: () => tone(2.6, 960, (t) => clamp(t / 0.006) * clamp((2.6 - t) / 0.4), (p) => Math.sin(p) + 0.12 * Math.sin(3 * p)) },
  // menus: wood and paper, very soft
  move: { n: 4, lufs: -38, wet: 0, vary: 0.05, cool: 0.02, make: () => add(wood(rr(640, 760), 0.028), lp(noise(0.012, ad(0.001, 0.008)), 2500), 0, 0.3) },
  press: { n: 3, lufs: -31, wet: 0.02, vary: 0.04, make: () => mix(0.2, [wood(395, 0.05), 0, 1], [boom(0.07, 190, 110, 40, 0.05), 0, 0.5], [lp(noise(0.03, ad(0.001, 0.02)), 2200), 0, 0.4]) },
  back: { n: 2, lufs: -33, wet: 0.02, vary: 0.04, make: () => mix(0.2, [wood(330, 0.04), 0, 0.8], [wood(248, 0.05), 0.055, 1]) },
  unlock: { n: 1, lufs: -20, wet: 0.14, vary: 0, make: () => mix(2.2, [FX.latch.make(), 0, 0.35], [tune(2, [['banjo', 'G4', 0, 1], ['banjo', 'B4', 0.1, 1], ['banjo', 'D5', 0.2, 1], ['banjo', 'G5', 0.3, 1.2], ['gtr', 'G3', 0.42, 1.5], ['gtr', 'D4', 0.435, 1.5], ['gtr', 'G4', 0.45, 1.5], ['gtr', 'B4', 0.465, 1.5]]), 0.1, 1.5], [ding(2349, 1), 0.52, 0.12]) },
  win: { n: 1, lufs: -17, wet: 0.16, vary: 0, make: () => mix(3.4, [tune(3.3, [...['G3', 'D4', 'B4'].flatMap((n, i) => [['gtr', n, i * 0.012, 0.18], ['gtr', n, 0.2 + i * 0.012, 0.18]]), ...['C4', 'E4', 'C5'].map((n, i) => ['gtr', n, 0.4 + i * 0.012, 0.36]), ...['G3', 'D4', 'G4', 'B4', 'G5'].map((n, i) => ['gtr', n, 0.8 + i * 0.014, 2.2]), ['bass', 'G2', 0, 0.3], ['bass', 'C2', 0.4, 0.3], ['bass', 'G1', 0.8, 1.2], ['fiddle', 'B4', 0, 0.18, 0.6], ['fiddle', 'B4', 0.2, 0.18, 0.6], ['fiddle', 'E5', 0.4, 0.36, 0.6], ['fiddle', 'D5', 0.8, 1.5, 0.6], ['fiddle', 'G5', 0.8, 1.5, 0.5]]), 0, 1], [jingle(), 0.8, 0.12], [jingle(), 1, 0.08]) },
  lose: { n: 1, lufs: -19, wet: 0.14, vary: 0, make: () => tune(3.2, [['tuba', 'D3', 0, 0.36], ['tuba', 'C#3', 0.42, 0.36], ['tuba', 'C3', 0.84, 0.36], ['tuba', 'B2', 1.26, 1.3], ['harp', 'F4', 0, 0.36, 0.5], ['harp', 'E4', 0.42, 0.36, 0.5], ['harp', 'D#4', 0.84, 0.36, 0.5], ['harp', 'D4', 1.26, 1.3, 0.5], ['block', 'C4', 2.75, 0.1, 0.5]]) },
};

// ------------------------------------------------------------------ endless beds
const breeze = (k) => seam(add(bp(noise(9), (t) => 380 + 170 * Math.sin(t * 0.7 + k) + 90 * Math.sin(t * 1.9 + k * 2), 0.8), lp(noise(9), 160), 0, 0.6), 1.5);
const hum = (s, f, g, parts) => { const N = s[0].length, w = (TAU * Math.round((f * N) / SR)) / N; for (let i = 0; i < N; i++) { let v = 0; for (let k = 0; k < parts.length; k++) v += parts[k] * Math.sin(w * i * (k + 1)); s[0][i] += v * g; s[1][i] += v * g * 0.6; } }; // whole turns only, so the loop closes
const soften = (x, f) => { const n = len(0.25), y = new Float32Array(n + x.length); y.set(x.subarray(x.length - n)); y.set(x, n); return lp(y, f, 0.6).slice(n); }; // the filter starts warm from the end of the loop, so the join cannot click
const LOOPS = {
  crowd: { lufs: -27, make: () => { const s = stereo(12); for (let i = 0; i < 74; i++) place(s, POOL('talk')[i % 14], R() * 12, rr(0.12, 0.6), rr(-1, 1), rr(0.9, 1.12), true); for (let i = 0; i < 5; i++) place(s, pick(POOL('ha')), R() * 12, 0.25, rr(-1, 1), 1, true); return s.map((x) => soften(x, 3400)); } },
  roarbed: { lufs: -23, make: () => { const s = stereo(9), c = CLAPS(); for (let i = 0; i < 300; i++) place(s, pick(POOL(pick(['yeah', 'woo', 'aah', 'aah', 'ooh']))), R() * 9, 0.3 * rr(0.15, 1) ** 1.3, rr(-1, 1), rr(0.86, 1.16), true); for (let i = 0; i < 1100; i++) place(s, pick(c), R() * 9, rr(0.04, 0.2), rr(-1, 1), 1, true); return s.map((x) => soften(x, 4200)); } },
  strain: { lufs: -27, make: () => { const s = buf(6); let t = 0.05; for (const k of [0.5, 0.75, 0.4, 0.9, 0.6, 0.7, 0.45, 0.8]) { const f = rr(24, 46); add(s, creaky(k, pts(0, f, k * 0.6, f * rr(1.2, 2), k, f), LEATHER, 0.35, hump(k, 0.8)), t, rr(0.6, 1)); t += k + rr(0.02, 0.12); } add(s, bp(noise(6, () => (R() < 0.0012 ? 14 : 0.02)), 1700, 1.2), 0, 0.5); return seam(s, 0.4); } },
  wind: { lufs: -26, make: () => [breeze(0), breeze(2)] },
  fair: { lufs: -29, make: () => { // chatter, a generator, somebody winning something. The steam organ is in the song
    const sec = 20, s = stereo(sec);
    for (let i = 0; i < 60; i++) place(s, POOL('talk')[i % 14], R() * sec, rr(0.05, 0.28), rr(-1, 1), rr(0.92, 1.12), true); for (let i = 0; i < 5; i++) place(s, pick(POOL(pick(['ha', 'woo', 'yeah']))), R() * sec, 0.1, rr(-1, 1), 1.1, true);
    hum(s, 58, 0.02, [1, 0.6, 0.5, 0, 0.25]); for (const t of [3.1, 11.7]) place(s, ding(1760, 0.8), t, 0.05, -0.6, 1, true); return s.map((x) => soften(x, 3800)); } },
  arena: { lufs: -34, make: () => { const s = [breeze(1), breeze(4)], N = s[0].length / SR; both(s, (x) => gain(x, 0.5)); hum(s, 59, 0.006, [1, 0.5, 0.4, 0, 0.2]); for (let i = 0; i < 9; i++) { const d = rr(0.12, 0.3); place(s, gain(bp(noise(d, hump(d, 1.4)), rr(500, 1100), 0.8), (t) => 0.4 + 0.6 * Math.sin(TAU * 17 * t) ** 2), R() * N, rr(0.03, 0.09), rr(-1, 1), 1, true); } for (let i = 0; i < 14; i++) place(s, POOL('talk')[i % 14], R() * N, rr(0.02, 0.06), rr(-1, 1), 1, true); return s.map((x) => soften(x, 4200)); } }, // air, bunting, people finding their seats
  pen: { lufs: -33, make: () => { const s = [breeze(0), breeze(2)].map((x) => gain(x, 0.35)), N = s[0].length / SR, bird = (f) => mix(0.5, ...[0, 0.13, 0.24].map((t, i) => [flute(0.09, pts(0, f * (1 + i * 0.06), 0.09, f * 1.25), hump(0.09)), t, 1])); for (const [t, f, p] of [[0.9, 2700, -0.7], [3.6, 3050, 0.6], [5.2, 2500, 0.2]]) place(s, bird(f), t, 0.035, p, 1, true); for (const t of [1.8, 2.5, 6.1]) place(s, creaky(0.2, () => 14, [[700, 2, 1], [1500, 2, 0.6]], 0.6, hump(0.2)), t, 0.12, -0.2, 1, true); for (let i = 0; i < 16; i++) place(s, POOL('talk')[i % 14], R() * N, 0.03, rr(-1, 1), 1, true); return s; } },
  night: { lufs: -34, make: () => { const s = stereo(0.47 * 18); for (const [f, p, off, g] of [[4150, -0.7, 0, 1], [4480, 0.7, 0.2, 0.6], [3890, 0.1, 0.33, 0.4], [4620, -0.2, 0.11, 0.25]]) for (let k = 0; k < 18; k++) if (R() > 0.08) place(s, chirp(f), k * 0.47 + off + R() * 0.012, g * 0.3, p, 1, true); return both(s, (x) => add(x, seam(lp(noise(x.length / SR + 1), 260), 1), 0, 0.4)); } },
  hospital: { lufs: -35, make: () => { const s = stereo(1.12 * 8); for (let i = 0; i < 8; i++) place(s, FX.beep.make(), 0.3 + i * 1.12, 0.16, 0.35, 1, true); hum(s, 100, 0.02, [1, 0.4, 0, 0.3]); return both(s, (x) => add(x, seam(lp(noise(x.length / SR + 1), 500), 1), 0, 0.12)); } },
};

// ------------------------------------------------------------------ instruments
const midi = (n) => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); }, hz = (m) => 440 * 2 ** ((m - 69) / 12);
const loud = (x, lufs = -18) => gain(x, 10 ** ((lufs - loudness([x])) / 20));
// What the strings are fastened to. A knock on it is a crowd of little rings: [Hz, height over the plain knock, seconds], then a random forest of them: from Hz, gap, slope, fade
const BOXES = {
  gtr: [[[99, 5, 0.28], [198, 6, 0.2], [232, 3, 0.18], [385, 3, 0.13], [540, 2, 0.1], [690, 2, 0.09]], 800, 120, 0.5, 0.05], banjo: [[[290, 2, 0.07], [430, 2, 0.06], [640, 3, 0.055], [850, 4, 0.05]], 1050, 170, 0.45, 0.035],
  mando: [[[195, 3, 0.12], [340, 4, 0.1], [480, 4, 0.09]], 700, 140, 0.25, 0.04], bass: [[[62, 5, 0.26], [104, 7, 0.24], [168, 4, 0.18], [224, 3, 0.14], [310, 3, 0.11]], 420, 95, 0.7, 0.06], viol: [[[277, 4, 0.12], [458, 5, 0.1], [548, 5, 0.1]], 720, 150, 0.4, 0.035],
};
const box = memo((kind) => { const r = mul32(hash(kind)), [low, from, gap, slope, fade] = BOXES[kind], one = (f, h, t) => [f, ((r() < 0.5 ? -1 : 1) * h * 13.8) / (t * SR), t], list = low.map((l) => one(...l)); for (let f = from; f < 8500; f += gap * rr(0.6, 1.4, r)) list.push(one(f, rr(0.5, 2, r) * (from / f) ** slope, fade * (from / f) ** 0.5)); const x = modes(0.25, list, 0); x[0] = 1; return x; });
// A plucked string. The knock goes in, the bend in the string runs round and round and loses its top. t60 = how long the note rings, top = how long the brightness does, at = where it is plucked, pick = how hard the finger
function string(f, sec, { box: kind, t60, top, at, pick: hard, nick = 0.1 }, vel, bend) {
  const P = SR / f, m = 4095, d = new Float32Array(4096), o = buf(sec), knockIt = box(kind), n = Math.min(knockIt.length, o.length), exc = new Float32Array(n), comb = Math.max(1, Math.round(P * at * rr(0.9, 1.1))), k = 1 - Math.exp((-TAU * hard * (0.35 + vel)) / SR), scrape = len(0.003), lose = (T) => 10 ** ((-3 * P) / (T * SR));
  for (let i = 0, z = 0; i < n; i++) { z += (knockIt[i] + (i < scrape ? (R() * 2 - 1) * nick * vel : 0) - z) * k; exc[i] = z; }
  const g = lose(t60), G = Math.min(0.9999, (lose(top) / g) ** 2), b = 1 - G * Math.cos((TAU * 5000) / SR), pole = (b - Math.sqrt(Math.max(0, b * b - (1 - G) ** 2))) / (1 - G), lag = pole / (1 - pole); let w = 0, z = 0;
  for (let i = 0; i < o.length; i++) {
    const r = w - Math.max(3, (bend ? P / bend(i / SR) : P) - lag) + 4096, q = Math.floor(r), u = r - q, A = d[(q - 1) & m], B = d[q & m], D = d[(q + 1) & m], E = d[(q + 2) & m];
    z += (1 - pole) * (B + 0.5 * u * (D - A + u * (2 * A - 5 * B + 4 * D - E + u * (3 * (B - D) + E - A))) - z); // cubic read keeps the top end even across pitches
    o[i] = d[w] = (i < n ? exc[i] - (i >= comb ? exc[i - comb] : 0) : 0) + z * g; w = (w + 1) & m;
  }
  return o;
}
// One bowed, blown or whistled line. The pitch never jumps, it travels, and the bow never stops dead. notes = { t, d, m, v, from (slide in from), slur }
function line(sec, notes, I) {
  const H = 64, o = buf(sec), n = o.length, K = (n / H | 0) + 2, P = new Float32Array(K), A = new Float32Array(K), B = new Float32Array(K); let last = notes[0]?.m ?? 60, done = 0;
  notes.forEach((q, i) => {
    const was = notes[i - 1], next = notes[i + 1], tied = was && q.t - was.t - was.d < 0.035, held = next && next.t - q.t - q.d < 0.035, end = held ? next.t : q.t + q.d, off = rr(-1, 1) * I.sour, long = q.d > 0.24, start = q.from ?? (tied && I.glide > 0.02 ? was.m : long && R() < I.scoop ? q.m - rr(0.4, 1.1) : tied ? was.m : q.m), travel = q.from !== undefined ? 0.045 : tied ? I.glide : 0.028, slur = tied && q.slur, rate = I.vib[0] * rr(0.93, 1.07), deep = long ? I.vib[1] * rr(0.8, 1.2) : 0, ph = R() * 6, rel = held ? 0.012 : I.rel;
    const a0 = Math.max(0, Math.round((q.t * SR) / H)), a1 = Math.min(K, Math.ceil(((end + (held ? 0 : rel)) * SR) / H)); for (let k = done; k < a0; k++) P[k] = last;
    for (let k = a0; k < a1; k++) {
      const t = (k * H) / SR - q.t, z = end - q.t - t, grow = clamp((t - I.vib[2]) / 0.22); P[k] = q.m + off + (start - q.m) * Math.exp(-Math.max(0, t - (q.from !== undefined ? 0.03 : 0)) / travel) + deep * grow * Math.sin(TAU * rate * t + ph);
      let a = slur ? 1 : clamp(t / I.atk) ** 0.7; if (tied && !slur) a = Math.max(a, 0.3); a *= I.shape(t, end - q.t, grow) * (z < 0 ? Math.max(0, 1 + z / rel) : held && !next.slur && z < 0.014 ? lerp(0.4, 1, z / 0.014) : 1) * (1 + deep * grow * 0.35 * Math.sin(TAU * rate * t + ph + 0.8)); A[k] = a * q.v; B[k] = slur ? 0 : Math.exp(-t / 0.028);
    }
    last = q.m; done = Math.max(done, a1);
  });
  for (let k = done; k < K; k++) P[k] = last;
  const osc = I.osc(); let p = 0; for (let k = 0; k < K - 1; k++) { let f = hz(P[k]) / SR, a = A[k], b = B[k]; const i0 = k * H, m = Math.min(n, i0 + H); if (!a && !A[k + 1]) continue; const df = (hz(P[k + 1]) / SR - f) / H, da = (A[k + 1] - a) / H, db = (B[k + 1] - b) / H; for (let i = i0; i < m; i++) { p += f; if (p >= 1) p -= 1; o[i] = osc(p, f, a, b); f += df; a += da; b += db; } }
  return I.after ? I.after(o) : o;
}
const blep = (p, f) => (p < f ? ((p /= f), p + p - p * p - 1) : p > 1 - f ? ((p = (p - 1) / f), p * p + p + p + 1) : 0); // takes the digital edge off a saw tooth
const bank = (x, dry, list) => { const src = x.slice(); gain(x, dry); for (const [f, q, g] of list) add(x, bp(src.slice(), f, q), 0, g); return x; };
const steady = () => 1, bows = (t, d, g) => 0.72 + 0.28 * Math.exp(-t / 0.07) + 0.2 * g * Math.sin(Math.PI * clamp(t / d));
const FID = [[277, 11, 1.1], [458, 14, -1.3], [548, 14, 1.3], [720, 10, -0.6], [905, 11, 0.8], [1080, 11, -0.7], [1320, 10, 0.7], [1690, 9, -0.7], [2120, 7, 0.9], [2600, 5, 1.2], [3150, 5, -1], [3900, 6, 0.5], [4900, 6, -0.3]];
const bowed = (noisy) => () => { let g = 1, was = 0, y = 0; return (p, f, a, b) => { if (p < was) g = rr(0.94, 1.06); was = p; const s = (2 * p - 1 - blep(p, f)) * g, x = (s + (R() * 2 - 1) * (p < 0.18 ? 1 : 0.3) * (noisy + 0.55 * b)) * a; y += (x - y) * (0.2 + 0.22 * a + 0.3 * b); return y; }; }; // slip noise comes in time with the string, and every bow stroke starts with a bite
const flue = (parts, air, chiff) => () => { let y = 0; return (p, f, a, b) => { const w = TAU * p; y += (R() * 2 - 1 - y) * 0.07; let s = Math.sin(w); for (let k = 0; k < parts.length; k++) s += parts[k] * Math.sin(w * (k + 2)); return a * (s + y * Math.sin(w + 1) * (air * 6) + (R() * 2 - 1) * (air * 0.25 + chiff * b)); }; };
const hit = (sec, ...parts) => mix(sec, ...parts);
// line: one long breath. string: plucked. make: struck, m is ignored if drum
const INST = {
  banjo: { box: 'banjo', sec: 1, ring: 0.16, t60: (m) => 1.3 - (m - 50) * 0.015, top: 0.16, at: 0.1, pick: 1500, nick: 0.3 }, gtr: { box: 'gtr', sec: 2.2, ring: 0.05, t60: (m) => 4.2 - (m - 40) * 0.055, top: 0.4, at: 0.16, pick: 950, nick: 0.15, twin: [1.0007, 0.45, 1.7] },
  mando: { box: 'mando', sec: 0.9, ring: 0.03, t60: () => 1.3, top: 0.24, at: 0.12, pick: 1900, nick: 0.25, twin: [1.0025, 0.9, 1] }, pizz: { box: 'viol', sec: 0.7, ring: 0.08, t60: (m) => (m < 60 ? 0.75 : 0.5), top: 0.07, at: 0.2, pick: 1050, nick: 0.08 },
  bass: { box: 'bass', sec: 1.5, ring: 0.05, t60: () => 1.7, top: 0.08, at: 0.18, pick: 330, nick: 0.08 }, slap: { box: 'bass', sec: 1.3, ring: 0.05, t60: () => 1.5, top: 0.2, at: 0.09, pick: 900, nick: 0.3, plus: () => hit(0.06, [bp(noise(0.03, ad(0.0006, 0.018)), 2500, 0.7), 0, 0.8], [wood(240, 0.03), 0, 0.12]) },
  fiddle: { line: 1, atk: 0.014, rel: 0.07, glide: 0.006, scoop: 0.45, sour: 0.045, vib: [5.7, 0.2, 0.16], shape: bows, osc: bowed(0.05), after: (x) => lp(bank(hp(x, 170), 0.3, FID), 6500) },
  sob: { line: 1, atk: 0.07, rel: 0.16, glide: 0.075, scoop: 0.9, sour: 0.05, vib: [5.5, 0.42, 0.12], shape: (t, d, g) => 0.6 + 0.4 * Math.sin(Math.PI * clamp(t / d) ** 0.8), osc: bowed(0.035), after: (x) => lp(bank(hp(x, 170), 0.3, FID), 5200) }, // the same fiddle, very sorry for itself
  sawblade: { line: 1, atk: 0.11, rel: 0.35, glide: 0.1, scoop: 1, sour: 0.06, vib: [5.9, 0.62, 0.05], shape: (t, d) => 0.55 + 0.45 * Math.sin(Math.PI * clamp(t / d) ** 0.7), osc: flue([0.05, 0.03], 0.02, 0.02) },
  whistle: { line: 1, atk: 0.035, rel: 0.07, glide: 0.022, scoop: 0.6, sour: 0.05, vib: [5.2, 0.24, 0.14], shape: (t, d, g) => 0.85 + 0.15 * g, osc: flue([0.05, 0.02], 0.12, 0.12) },
  pipe: { line: 1, poly: 1, atk: 0.012, rel: 0.05, glide: 0.004, scoop: 0, sour: 0.1, vib: [6.4, 0.07, 0.02], shape: steady, osc: flue([0.42, 0.22, 0.1, 0.05], 0.09, 0.5), after: (x) => hp(lp(x, 5200), 260) }, // a steam organ, never quite in tune
  harp: { line: 1, poly: 1, atk: 0.028, rel: 0.06, glide: 0.018, scoop: 0.8, sour: 0.04, vib: [5.1, 0.09, 0.2], shape: (t, d, g) => (0.8 + 0.2 * Math.exp(-t / 0.1)) * (1 - 0.2 * g * (0.5 + 0.5 * Math.sin(TAU * 5.1 * t))), osc: () => { let y = 0; return (p, f, a, b) => { const x = a * ((p < 0.32 ? Math.sin((Math.PI * p) / 0.32) * 1.7 - 0.5 : -0.15) + (R() * 2 - 1) * (0.04 + 0.25 * b)); y += (x - y) * (0.16 + 0.35 * a); return y; }; }, after: (x) => bank(hp(x, 240), 0.5, [[560, 3, 0.6], [1050, 3, 0.7], [1900, 2.5, 0.9], [3100, 3, 0.5]]) },
  tuba: { line: 1, atk: 0.02, rel: 0.05, glide: 0.012, scoop: 0.2, sour: 0.03, vib: [5, 0.06, 0.3], shape: (t) => 0.62 + 0.38 * Math.exp(-t / 0.09), osc: () => { let y = 0; return (p, f, a, b) => { const w = TAU * p, x = Math.tanh((0.7 + 4.5 * a) * (Math.sin(w) + 0.8 * Math.sin(2 * w + 0.4) + 0.5 * Math.sin(3 * w + 0.9))) * Math.min(1, a * 1.4) + (R() * 2 - 1) * 0.12 * b * a; y += (x - y) * (0.08 + 0.2 * a); return y; }; }, after: (x) => bank(hp(x, 60), 0.6, [[240, 3, 0.5], [430, 3, 0.7], [760, 3, 0.8], [1250, 3, 0.6]]) },
  piano: { sec: 1.5, ring: 0.08, make: (m, v) => { const f = hz(m), list = []; for (const c of [-9, 6]) for (let n = 1; n < 32 && n * f < 5500; n++) list.push([f * 2 ** (c / 1200) * n * Math.sqrt(1 + 0.0005 * n * n), (Math.abs(Math.sin((Math.PI * n) / 7.3)) + 0.05) / n ** (1.3 - 0.45 * v + Math.max(0, m - 60) * 0.03), 2.4 / (1 + 0.3 * Math.min(n, 9)) / (1 + Math.max(0, m - 60) * 0.03)]); return add(modes(1.4, list, 0.0015), mix(0.05, [snap(0.02, 1900, 1), 0, 0.3], [wood(310, 0.03), 0, 0.5]), 0, 0.35 * v); } }, // a saloon upright with tacks in the hammers
  bells: { sec: 1.2, ring: 0.4, make: (m) => modes(1.1, [[hz(m), 1, 1], [hz(m) * 2.76, 0.35, 0.4], [hz(m) * 5.4, 0.16, 0.15]], 0.001) }, block: { make: (m) => wood(hz(m) * 2.6, 0.07) },
  jaw: { sec: 1.1, ring: 0.06, make: (m, v, o) => { const f = hz(m), [a, b, c] = o.mouth || [500, 2100, 700], x = tone(1.1, f, ad(0.0015, 1.15), (p) => { const u = (p / TAU) % 1; return u < 0.12 ? 1 - u / 0.06 : -0.02; }), y = buf(1.1), go = pts(0, a, 0.13, b, 0.42, c, 1.1, c * 0.8); add(y, bp(x.slice(), go, 9), 0, 4); add(y, bp(x.slice(), (t) => go(t) * 2.3 + 400, 7), 0, 1.6); add(y, x, 0, 0.16); return add(y, bp(noise(0.02, ad(0.0006, 0.012)), 3200, 2), 0, 0.5); } },
  // drums ignore the pitch
  kick: { drum: 1, make: (m, v) => mix(0.3, [boom(0.28, 98 + 22 * v, 48, 30, 0.2), 0, 1], [lp(noise(0.02, ad(0.001, 0.012)), 900 + 1500 * v), 0, 0.5 * v]) }, stomp: { drum: 1, make: () => mix(0.3, [boom(0.2, rr(125, 150), 66, 30, 0.15), 0, 1], [lp(noise(0.06, ad(0.001, 0.04)), 900), 0, 1.2], [wood(rr(190, 230), 0.05), 0, 0.35], [grit(0.12, 9, 900, 3000), 0.005, 0.5]) }, tom: { drum: 1, make: () => mix(0.4, [tone(0.4, (t) => 92 + 40 * Math.exp(-t * 25), ad(0.002, 0.34)), 0, 1], [bp(noise(0.05, ad(0.001, 0.03)), 700, 1), 0, 0.7]) },
  snare: { drum: 1, make: (m, v) => { const d = 0.07 + 0.09 * v; return mix(0.25, [bp(noise(d * 1.3, ad(0.0015, d)), 2100 + 1700 * v, 0.5), 0, 1], [hp(noise(d, ad(0.004, d * 0.8)), 5200), 0, 0.35], [modes(0.12, [[188, 0.8, 0.07], [331, 0.4, 0.05]]), 0, 0.8 * v]); } }, // brushes on a newspaper
  shake: { drum: 1, make: (m, v) => hp(noise(0.075, hump(0.075, 1.3)), 3800 + 1200 * v) }, rattle: { drum: 1, make: () => { const d = 1.4, x = hp(noise(d, (t) => hump(d, 1.5)(t) * (0.25 + 0.75 * Math.max(0, Math.sin(TAU * (34 + 10 * t) * t)))), 4200); return x; } }, tamb: { drum: 1, make: jingle }, crash: { drum: 1, make: () => mix(1.6, [hp(noise(1.6, ad(0.002, 1.3)), 3600), 0, 0.7], [modes(1.4, [421, 688, 1123, 1874, 2790, 3920, 5230].map((f) => [f * rr(0.98, 1.02), 0.12, rr(0.6, 1.3)])), 0, 1]) },
  clap: { drum: 1, make: () => { const s = buf(0.18); for (let i = 0; i < 8; i++) add(s, pick(CLAPS()), Math.abs(rr(-0.018, 0.022)) + 0.001, rr(0.4, 1)); return s; } }, tick: { drum: 1, make: () => mix(0.08, [modes(0.08, [[2350, 1, 0.02], [3720, 0.7, 0.014], [1240, 0.6, 0.02]], 0.0003), 0, 1], [snap(0.003, 4200, 1), 0, 0.7]) }, tock: { drum: 1, make: () => mix(0.08, [modes(0.08, [[1720, 1, 0.025], [2840, 0.6, 0.016], [910, 0.7, 0.024]], 0.0003), 0, 1], [snap(0.003, 3200, 1), 0, 0.6]) },
  spoon: { drum: 1, make: () => { const k = rr(0.94, 1.06), c = () => modes(0.05, [[1900 * k, 1, 0.02], [3150 * k, 0.8, 0.016], [4600 * k, 0.4, 0.01]], 0.0003); return mix(0.09, [c(), 0, 1], [c(), 0.007, 0.8]); } }, pop: { drum: 1, make: () => FX.pop.make() }, cow: { drum: 1, make: () => lp(cow(0.98), 4200) },
  hey: { drum: 1, make: () => { const s = buf(0.7); for (let i = 0; i < 9; i++) add(s, cry(i, 0.4, pts(0, 1.35, 0.08, 1.8, 0.4, 1.1), ['EH', 'EH', 'IY'], (t) => clamp(t / 0.02) * clamp((0.4 - t) / 0.28), { rough: 0.3, tilt: 5200, breath: 0.15 }), R() * 0.06, rr(0.25, 0.5)); return lp(s, 5200); } },
};
const NOTES = new Map(); // struck and plucked notes are kept while the part is being written, in three strengths and three takes
function sound(inst, m, d = 0.5, v = 0.8, o = {}) {
  const I = INST[inst]; if (I.line) return loud(line(d + I.rel + 0.02, [{ t: 0, d, m, v, from: o.from }], I)); const hard = Math.max(1, Math.min(3, Math.round(v * 3))), key = [inst, I.drum ? 0 : m, hard, (R() * (I.drum ? 5 : 3)) | 0, o.from ?? '', o.mouth ?? ''].join();
  let x = NOTES.get(key); if (x) return x; if (I.make) x = I.make(m, hard / 3, o); else { const S = { ...I, t60: I.t60(m) }, k = o.from === undefined ? 0 : o.from - m, bend = k ? (t) => 2 ** ((k * (o.ham ? 1 - clamp((t - 0.07) / 0.006) : 1 - clamp((t - 0.03) / 0.075))) / 12) : undefined, f = hz(m); x = string(f, I.sec, S, hard / 3, bend); if (I.twin) add(x, string(f * I.twin[0], I.sec, { ...S, t60: S.t60 * I.twin[2] }, hard / 3, bend), 0, I.twin[1]); loud(x); if (I.plus) add(x, I.plus()); }
  NOTES.set(key, loud(x)); return x;
}
// eight echoes chasing each other round a wooden hall, left and right kept apart
function room(s, t60, dark = 0.4) {
  const D = [1031, 1327, 1523, 1871, 2053, 2293, 2539, 2803], g = D.map((d) => 10 ** ((-3 * d) / (t60 * SR))), Z = D.map((d) => new Float32Array(d)), at = new Int32Array(8), y = new Float64Array(8), n = s[0].length, o = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < 8; k++) { const v = Z[k][at[k]]; y[k] += (v - y[k]) * (1 - dark); sum += y[k]; } sum *= 0.25; for (let k = 0; k < 8; k++) { Z[k][at[k]] = (y[k] - sum) * g[k] + s[k & 1][i]; if (++at[k] === D[k]) at[k] = 0; } o[0][i] = y[0] - y[2] + y[4] - y[6]; o[1][i] = y[1] - y[3] + y[5] - y[7]; }
  return o;
}

// ------------------------------------------------------------------ songs
// Old tunes, all printed before 1911, played by a band that is worked out note by note. Every pass through a song is played afresh, so no two are the same.
const SIG = { C: '', G: 'F', D: 'FC', A: 'FCG' }, STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// tunes are in ABC notation: C is middle C, c the one above, 2 = twice as long, ^ sharp, _ flat, = plain, z rest, ~ slide into it
function abc(key, unit, s) { let at = 0; const out = []; for (const [, sl, acc, l, oct, n, half] of s.matchAll(/(~?)([\^_=]?)([A-Ga-gz])([,']*)(\d*)(\/?)/g)) { const d = ((+n || 1) * unit) / (half ? 2 : 1), U = l.toUpperCase(); if (l !== 'z') { let m = 60 + STEP[U] + (l === U ? 0 : 12) + (acc === '^' ? 1 : acc === '_' ? -1 : acc === '=' ? 0 : SIG[key].includes(U) ? 1 : 0); for (const c of oct) m += c === ',' ? -12 : 12; out.push({ at, m, d, sl: !!sl }); } at += d; } out.beats = at; return out; }
// a jig has three notes to the beat: written here at 0, 1/4 and 1/2, and the swing of the song (1/6) stretches them to thirds
const jig = (key, s) => { const N = abc(key, 1 / 3, s); for (const q of N) { const n = Math.round(q.at * 3); q.at = Math.floor(n / 3) + (n % 3) / 4; } return N; };
export const TUNES = {
  maggieA: abc('D', 0.25, 'E2BE dEBE | E2BE AFDF | E2BE dEBE | BABc dAFD | E2BE dEBE | E2BE AFDF | E2BE dEBE | BABc dAFD'), maggieB: abc('D', 0.25, 'd2fd c2ec | defg afge | d2fd c2ec | BABc dAFA | d2fd c2ec | defg afge | afge fdec | BABc dAFD'),
  soldier: abc('D', 0.25, 'AFDF AFDF | A2d2 d2cB | AFDF AFDF | G2E2 E2dB | AFDF AFDF | A2d2 d2de | fafd gece | d2d2 d2dB'),
  cabbage: abc('A', 0.5, '~c2cc c2c2 | ~d3d d4 | c2cc c2c2 | ~B3B B4 | ~c2cc c2c2 | d2dd d2d2 | c2c2 B2B2 | A6z2'), porch: abc('A', 0.5, 'zea2 ge=cA | ~c3A z4 | zdf2 afd=c | ~d4 z4 | e2cA e2cA | ^c2^AF c2z2 | ^d2BA G2B2 | A2z2 zAce'),
  daisy1: abc('C', 1, 'g3 | e3 | c3 | G3 | A B c | A2 c | G3 | z3 | d3 | g3 | e3 | c3 | A B c | d2 e | d3 | z2 e'), daisy2: abc('C', 1, 'f e d | g2 e | d c2 | z2 d | e2 c | A2 c | A G2 | z2 G | c2 e | d2 G | c2 e | d e f | g e c | d2 G | c3 | z3'),
  washerA: jig('G', 'BGG DGG | BGB dcB | cAA EAA | cBc edc | BGG DGG | BGB dcB | cBc Adc | BGG Gdc'), washerB: jig('G', 'gdg gdg | gdg bag | fdf fdf | fdf agf | egg dgg | cgg Bgg | cBc Adc | BGG Gdc'),
  weasel: jig('C', "C2C D2D | EGE C2G, | C2C D2D | E3 C2G, | C2C D2D | EGE C3 | A3 D2F | E3 C2G,"),
  rag: abc('C', 0.25, 'Ec2E c2Ec- | c5 cd^d | ecde eBd2 | c6 D^D | Ec2E c2Ec- | c6 AG | ^FAce edcA | d6 D^D | Ec2E c2Ec- | c5 cd^d | ecde eBd2 | c6 cd | ecde ecdc | ecde ecdc | ecde eBd2 | c6 z2'),
  river1: abc('G', 1, 'B2BA | G2AG | EG2z | z2DG | B2GB | d2cB | A3z | z2dc'), river2: abc('G', 1, 'B2BA | G2AB | dc2z | z2EE | D2FG | A2BA | G3z | z2DG'),
  king: abc('D', 0.5, 'B,CDE FDF2 | =FC=F2 E=CE2 | B,CDE FDFB | AFDF A4'), queen: abc('D', 0.5, 'F^G^ABc^Ac2 | d^Ad2 c^Ac2 | F^G^ABc^Ac2 | d^Ad2 c4'),
  range1: abc('G', 1, 'D G A | B G F | E c c | c c c | D G G | G F G | A3 | A2 D'), range2: abc('G', 1, 'D G A | B G F | E c c | c c c | B A G | F G A | G3 | G2 D'), home: abc('G', 1, 'd3 | c B A | B3 | z D D | G G G | G F G | A3 | A2 D'),
};
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6, 9] };
const chord = memo((c) => { const [, a, b, q] = /^([A-G])([#b]?)(.*)$/.exec(c); return { pc: (STEP[a] + (b === '#' ? 1 : b === 'b' ? 11 : 0)) % 12, set: QUAL[q] }; }), tones = (c, lo, hi) => { const { pc, set } = chord(c), o = []; for (let m = lo; m <= hi; m++) if (set.includes((m - pc + 120) % 12)) o.push(m); return o; };
const deep = (c, fifth, lo = 36) => { const m = lo + ((chord(c).pc - lo + 120) % 12); return fifth ? (m >= 43 ? m - 5 : m + 7) : m; }; // the bass player's note
const under = (c, m) => tones(c, m - 9, m - 3).pop(); // what a fiddler adds on the string below
// the players. e(instrument, beat, pitch, beats, strength, { as: part name, ... }), C(beat) = the chord there
const duet = (e, N, C, at, { inst = 'fiddle', v = 0.8, up = 0, as, stops = 1, cut = 0.96, over = 0 } = {}) => N.forEach((q, i) => { const b = at + q.at, strong = q.at % 1 === 0, m = q.m + up; e(inst, b, m, q.d * cut, v * (strong ? 1 : q.at % 0.5 ? 0.72 : 0.84), { as, slur: q.d < 0.4 && !!(i & 1), from: q.sl || (strong && q.d >= 1 && R() < 0.3) ? m - 2 : undefined }); if (stops && (q.d >= 0.5 || strong)) { const u = over ? tones(C(b), m + 3, m + 9)[0] : under(C(b), m); if (u) e(inst, b, u, q.d * cut, v * 0.7, { as: (as || inst) + ' low' }); } });
const roll = (e, N, C, at, beats, { v = 0.75, up = 0, as, drone = 67, three } = {}) => { const on = new Map(N.map((q) => [Math.round(q.at * 4), q])); for (let i = 0; i < beats * 4; i++) { if (three && i % 4 === 3) continue; const q = on.get(i), T = tones(C(at + i / 4), 55, 67), m = q ? q.m + up : i % 4 === 3 ? drone : T[[0, 2, 1, 2, 1, 0, 2, 1][i % 8] % T.length]; e('banjo', at + i / 4, m, 0.9, v * (q ? (i % 4 ? 0.85 : 1) : 0.5), { as, ...(q && q.d >= 0.5 && R() < 0.3 ? { from: m - (R() < 0.5 ? 2 : 1), ham: R() < 0.5 } : {}) }); } }; // the tune inside a three finger roll
const chop = (e, at, c, v = 0.7, d = 0.16) => { tones(c, 55, 72).slice(-4).forEach((m, i) => e('mando', at, m, d, v, { late: i * 0.004 })); tones(c, 48, 64).slice(-4).forEach((m, i) => e('gtr', at, m, d * 1.3, v * 0.8, { late: i * 0.007 })); };
const strum = (e, at, c, d, v, down = true) => { const T = tones(c, 43, 67).slice(0, 6); (down ? T : T.reverse().slice(0, 4)).forEach((m, i) => e('gtr', at, m, d, v * (1 - i * 0.04), { late: i * 0.013 })); };
const train = (e, from, to, v = 1) => { for (let i = from * 4; i < to * 4; i++) { const fill = to - i / 4 <= 1; e('snare', i / 4, 0, 0.2, v * (fill ? [0.55, 0.6, 0.8, 0.95][i % 4] : [0.34, 0.22, 0.85, 0.3][i % 4]) * rr(0.85, 1.1)); } }; // chicka chicka, like a freight train
const walk = (e, at, c, next, v = 0.8, inst = 'bass') => { const a = deep(c), T = chord(c).set, to = deep(next), line = R() < 0.5 ? [a, a + T[1], a + 7, to + (to > a + 7 ? -1 : 1)] : [a, a + 7, a + (T[3] ?? 9), to + (R() < 0.5 ? 1 : -1)]; line.forEach((m, i) => e(inst, at + i, m, 0.92, v * (i ? 0.85 : 1), i === 3 && R() < 0.35 ? { from: m + 2 } : {})); if (R() < 0.4) e(inst, at + 2.5, line[2], 0.3, v * 0.5); };
const list = (s, per) => { const a = s.split(' '); return (b) => a[Math.floor(b / per + 1e-6) % a.length]; };
let key = 7; const scale = (m, n) => { while (n) { m += Math.sign(n); if ([0, 2, 4, 5, 7, 9, 11].includes((m - key + 120) % 12)) n -= Math.sign(n); } return m; };
function showOff(e, C, beats) { // the lick when he waves his hat about: slides, hokum bowing, a run, and a cheeky whistle to finish
  for (let b = 0; b < beats; b += 8) {
    const top = (at) => tones(C(at), 74, 86).pop(), F = (at, m, d, v = 0.9, o = {}) => e('fiddle', b + at, m, d, v, { as: 'lick', ...o }); let m = top(b); F(0, m, 1.4, 1, { from: m - 5 }); F(1.5, scale(m, -1), 0.22); F(1.75, m, 0.22);
    for (let i = 0; i < 8; i++) { const T = tones(C(b + 2 + i / 4), 62, 84); F(2 + i / 4, i % 3 ? T[T.length - 4] : T[T.length - 1], 0.23, i % 3 ? 0.6 : 1); }
    m = top(b + 4); for (let i = 0; i < 6; i++) F(4 + i / 6, scale(m, -5 + i), 0.16, 0.75, { slur: i > 0 }); F(5, m, 0.9, 1, { from: m - 2 }); const w = top(b + 6); [[6, w, 0.45], [6.5, scale(w, -2), 0.22], [6.75, scale(w, -1), 0.22], [7, w, 0.7]].forEach(([at, n, d]) => e('whistle', b + at, n, d, 0.9, { as: 'lick 2', from: at === 7 ? n - 4 : undefined })); for (const k of [7, 7.5]) e('clap', b + k, 0, 0.3, 1, { as: 'lick 3' });
  }
}
const pad = (e, at, c, v = 0.5) => { for (const m of tones(c, 60, 72).slice(-3)) e('pipe', at, m, 0.32, v, { as: 'steam' }); };
const hoedown = (e, C, beats, v = 1, claps = 1) => { for (let b = 0; b < beats; b++) { const c = C(b), stop = b % 16 - 14; if (stop >= 0) { if (!stop) { e('slap', b, deep(c), 0.5, v); e('kick', b, 0, 0.3, v); strum(e, b, c, 0.5, 0.9 * v); } else [0, 0.5, 0.75].forEach((i) => e('stomp', b + i, 0, 0.3, v)); e('clap', b + 0.5, 0, 0.3, v); continue; } e('slap', b, deep(c, b % 2 && C(b - 1) === c), 0.62, 0.95 * v); e('kick', b, 0, 0.3, 0.7 * v); chop(e, b + 0.5, c, 0.7 * v); if (claps) { e('clap', b + 0.5, 0, 0.3, (b % 2 ? 0.85 : 0.6) * v); e('tamb', b + 0.5, 0, 0.3, 0.5 * v); } if (b % 8 === 7) e('slap', b + 0.5, deep(c) + 2, 0.4, 0.7 * v); } for (let b = 0; b < beats; b += 16) { train(e, b, b + 14, 0.9 * v); train(e, b + 15, b + 16, 0.9 * v); } }; // every sixteen beats the band stops dead for a bar and leaves the tune hanging in the air
// parts are played in order, then round again (from part `again`). beats, bpm, up = semitones, C = chords, one name every `per` beats
const T = TUNES, SONGS = {
  ride: { again: 1, keep: 1, vol: 0.9, bar: 2, stems: { banjo: 'banjo', fiddle: 'lead', 'fiddle low': 'lead', descant: 'lead', lick: 'cocky', 'lick 2': 'cocky', 'lick 3': 'cocky', trem: 'tension', roll: 'tension', tom: 'tension' }, layers: { banjo: 0.8, lead: 0, cocky: 0, tension: 0, bed: 0.7 }, parts: [
    { bpm: 150, beats: 32, C: list('Em Em/D Em Em/D Em Em/D Em Em/D D/A D/A D/A Bm/D D/A D/A D/A Bm/D', 2), tune: [T.maggieA, T.maggieB] }, { bpm: 154, beats: 32, up: 2, C: list('D/A D/A D/A Bm/D D/A D/A D/A Bm/D Em Em/D Em Em/D Em Em/D Em Em/D', 2), tune: [T.maggieB, T.maggieA] }, { bpm: 157, beats: 32, up: 4, C: list('Em Em/D Em Em/D Em Em/D Em Em/D D/A D/A D/A Bm/D D/A D/A D/A Bm/D', 2), tune: [T.maggieA, T.maggieB], high: 1 }, { bpm: 160, beats: 32, C: list('D D D A D D D/A D', 2), tune: [T.soldier, T.soldier], high: 1 }].map((p) => ({ ...p, C: (b) => { const c = p.C(b).split('/'); return c[b % 2 >= 1 && c[1] ? 1 : 0]; } })),
    play(e, { C, beats, tune, high }, k) {
      key = 2; hoedown(e, C, beats, 1, k); tune.forEach((N, i) => { roll(e, N, C, i * 16, 16, { v: 0.8, drone: N === T.soldier ? 69 : 71 }); duet(e, N, C, i * 16, { v: 0.85, over: high }); if (high && i) duet(e, N, C, 16, { inst: 'whistle', as: 'descant', up: N === T.maggieB ? 0 : 12, v: 0.8, stops: 0 }); }); showOff(e, C, beats);
      if (!k) { for (let i = 0; i < beats * 4; i++) { e('fiddle', i / 4, i % 32 < 28 ? 64 : 65, 0.24, i % 2 ? 0.5 : 0.8, { as: 'trem' }); e('snare', i / 4, 0, 0.1, i % 4 ? 0.4 : 0.8, { as: 'roll' }); if (!(i % 2)) e('tom', i / 4, 0, 0.3, i % 8 ? 0.6 : 0.95); } }
      else { e('crash', 0, 0, 3, 0.8); for (const b of [15, 31]) e('hey', b, 0, 1, 0.8); for (let b = 0; b < beats; b += 4) if (R() < 0.6) e('spoon', b + 3.25, 0, 0.1, 0.6), e('spoon', b + 3.5, 0, 0.1, 0.9), e('spoon', b + 3.75, 0, 0.1, 0.6); }
    } },
  pen: { roam: 1, swing: 0.12, vol: 0.6, parts: [{ bpm: 104, beats: 32, C: list('A D A E A D A/E A', 4), lead: 0 }, { bpm: 104, beats: 32, C: list('A D A E A D A/E A', 4), lead: 1 }, { bpm: 104, beats: 32, C: list('A7 A7 D7 D7 A F#7 B7/E7 A', 4), lead: 2 }, { bpm: 104, beats: 32, C: list('A D A E A D A/E A', 4), lead: 3 }].map((p) => ({ ...p, C: (b) => { const c = p.C(b).split('/'); return c[b % 4 >= 2 && c[1] ? 1 : 0]; } })),
    play(e, { C, lead }, k, pass) {
      const N = lead === 2 ? T.porch : T.cabbage, sparse = lead === 2; for (let b = 0; b < 32; b += 4) { const c = C(b), n = C((b + 4) % 32), c2 = C(b + 2); if (sparse && b < 16) { e('bass', b, deep(c), 0.8, 0.95); e('bass', b + 2.5, deep(c) + 10, 0.4, 0.6); e('bass', b + 3, deep(c) + 12, 0.8, 0.75, { from: deep(c) + 10 }); } else if (c2 !== c) { [deep(c), deep(c) + 4, deep(c2), deep(c2) + 4].forEach((m, i) => e('bass', b + i, m, 0.9, 0.8)); } else walk(e, b, c, n, 0.85);
        for (const i of [1, 3]) { e('clap', b + i, 0, 0.3, i === 1 ? 0.6 : 0.8); chop(e, b + i, C(b + i), sparse ? 0.35 : 0.5, 0.24); } e('stomp', b, 0, 0.4, 0.7); if (!sparse) e('stomp', b + 2, 0, 0.4, 0.5); for (let i = 0; i < 4; i++) { e('snare', b + i, 0, 0.2, i % 2 ? 0.5 : 0.28); e('snare', b + i + 0.5, 0, 0.2, 0.22 + R() * 0.1); } if (b % 16 === 12) [2.5, 3, 3.25, 3.5].forEach((i) => e('spoon', b + i, 0, 0.1, rr(0.5, 0.9))); }
      if (lead === 0) { N.forEach((q) => { const o = q.sl ? { from: q.m - 2 } : {}; e('banjo', q.at, q.m, q.d, 0.95, o); const u = under(C(q.at), q.m); if (u) e('banjo', q.at, u, q.d, 0.6); if (q.d > 1) for (let i = 1; i < q.d * 2 - 0.5; i++) e('banjo', q.at + i / 2, i % 2 ? 69 : tones(C(q.at), 57, 66)[i % 3], 0.5, 0.45); }); if (pass % 2) for (const b of [6, 14, 22]) [[0, 76], [0.5, 73], [1, 69]].forEach(([i, m]) => e('gtr', b + i, m, 0.8, 0.6, { as: 'slide', from: m - 2 })); }
      if (lead === 1) { duet(e, N, C, 0, { inst: pass % 2 ? 'whistle' : 'harp', up: pass % 2 ? 12 : 0, v: 0.8, stops: pass % 2 ? 0 : 1, over: 1 }); roll(e, [], C, 0, 32, { v: 0.62, drone: 69 }); for (const b of [6, 14, 30]) [[0, 81], [0.5, 78], [1, 76]].forEach(([i, m]) => e('gtr', b + i, m, 0.9, 0.7, { as: 'slide', from: m - 2 })); }
      if (lead === 2) { duet(e, N, C, 0, { inst: pass % 2 ? 'harp' : 'whistle', v: 0.8, up: pass % 2 ? 0 : 12, stops: 0 }); for (const b of [5.5, 13.5]) [[0, 64], [0.5, 67], [1, 69]].forEach(([i, m]) => e('banjo', b + i, m + (b > 8 ? 5 : 0), 0.7, 0.8, i === 0.5 ? { from: m - 2 + (b > 8 ? 5 : 0), ham: 1 } : {})); for (const b of [7, 15]) for (const i of [0, 0.5]) e('clap', b + i, 0, 0.3, 0.9); }
      if (lead === 3) { duet(e, N, C, 0, { v: 0.8, stops: 1 }); roll(e, N, C, 0, 32, { v: 0.6, drone: 69 }); duet(e, N.filter((q) => q.d >= 1), C, 0, { inst: 'harp', v: 0.5, stops: 0 }); e('hey', 31, 0, 1, 0.5); }
    } },
  'ride-wait': { roam: 1, vol: 0.68, parts: [0, 1, 2, 3].map((k) => ({ bpm: 100 + k * 2, beats: 32, C: k % 2 ? list('Em Em Em D', 2) : list('Em Em Em Em Am Am B7 Em', 4) })), play(e, { C, beats }, k) { // a stare down with a clock in it
    for (let i = 0; i < beats * 2; i++) e(i % 2 ? 'tock' : 'tick', i / 2, 0, 0.1, i % 4 ? 0.6 : 0.8, { stiff: 1 }); for (let b = 0; b < beats; b += 4) { const c = C(b), r = deep(c); e('stomp', b, 0, 0.5, 1); e('stomp', b + 1.75, 0, 0.5, 0.55); e('stomp', b + 2, 0, 0.5, 0.85); if (k > 1) e('clap', b + 3, 0, 0.3, 0.7); if (k === 3) for (let i = 0; i < 8; i++) e('tom', b + i / 2, 0, 0.3, 0.3 + i * 0.07); e('bass', b, r, 1.4, 0.9); e('bass', b + 1.75, r, 0.3, 0.6); e('bass', b + 2.5, r + (b % 8 ? 10 : 7), 0.5, 0.65); e('bass', b + 3.5, r + (k % 2 ? 10 : 11), 0.4, 0.55);
      for (const [i, mouth, v] of [[0, [450, 2300, 600], 0.95], [1, [900, 900, 900], 0.5], [1.5, [500, 1500, 500], 0.75], [2.5, [1900, 700, 1500], 0.85], [3, [600, 600, 1900], 0.6], [3.5, [800, 2400, 1200], 0.7]]) if (i !== 1 || R() < 0.6) e('jaw', b + i, 40 + (c === 'Am' ? 5 : c === 'B7' ? 7 : 0), 0.8, v, { mouth }); }
    if (k % 2) T.maggieA.forEach((q) => e('banjo', q.at * 2, q.m - 12, q.d * 2.4, 0.75, q.d >= 0.5 && R() < 0.4 ? { from: q.m - 13 } : {})); // the tune of the ride, frightened: half speed, down on the low strings
    else for (const b of [6, 14, 22, 30]) [[0, 64], [0.5, 67], [0.75, 64], [1, 59]].forEach(([i, m]) => e('banjo', b + i, m, 0.9, 0.8, i === 0.5 ? { from: 66 } : {}));
    if (k === 2) [[0, 76, 3.4], [4, 79, 1.4], [5.5, 78, 0.4], [6, 76, 1.8], [8, 71, 5], [16, 76, 1.8], [18, 81, 3.5], [22, 79, 1], [23, 76, 1], [24, 75, 3.5], [28, 76, 3.5]].forEach(([b, m, d]) => e('whistle', b, m, d, 0.8, b % 8 ? {} : { from: m - 5 })); if (k === 3) for (let i = 0; i < beats * 4; i++) e('fiddle', i / 4, tones(C(i / 4), 64, 72)[0], 0.24, 0.3 + (0.6 * i) / beats / 4, { as: 'trem' }); e('rattle', 7, 0, 2, 0.7); e('rattle', 23, 0, 2, 0.9);
  } },
  intro: { vol: 0.62, parts: [0, 1, 0, 1].map((h, k) => ({ bpm: 166, beats: 48, h, up: k > 1 ? 2 : 0, C: h ? list('G7 C C G7 C F C C C G C G C G7 C C', 3) : list('C C C C F F C C G G C Am D7 D7 G G7', 3) })), play(e, { C, h, beats }, k, pass) { // Daisy Bell on a steam organ, with a tuba that is enjoying itself
    const N = h ? T.daisy2 : T.daisy1; for (let b = 0; b < beats; b += 3) { const c = C(b); e('tuba', b, deep(c, (b / 3) % 2 && C(b - 3) === c), 0.85, 0.95); if (b % 12 === 9) { const to = deep(C((b + 3) % beats)); e('tuba', b + 1, to - 3, 0.7, 0.6); e('tuba', b + 2, to - 1, 0.7, 0.7); } for (const i of [1, 2]) { pad(e, b + i, c, 0.6); e('snare', b + i, 0, 0.2, i === 1 ? 0.35 : 0.5); } e('kick', b, 0, 0.4, 0.8); if (b % 6 === 0) e('tamb', b, 0, 0.5, 0.7); }
    N.forEach((q) => { for (const o of [0, 12]) e('pipe', q.at, q.m + o, Math.min(q.d * 0.94, 2.9), o ? 0.5 : 0.95, { as: 'organ' }); if (k > 1 || pass) e('bells', q.at, q.m + 12, 1.5, 0.6); }); for (const q of N) if (q.d >= 3 && R() < 0.75) tones(C(q.at), 72, 91).slice(0, 5).forEach((m, i) => e('pipe', q.at + 1 + i / 3, m, 0.28, 0.55, { as: 'twiddle' })); // it cannot hold a long note without showing off
    if (k > 1) for (let b = 0; b < beats; b += 6) { const T3 = tones(C(b), 67, 79); [[0, 0, 1.9], [2, 1, 0.9], [3, 2, 2.7]].forEach(([i, n, d]) => e('fiddle', b + i, T3[n % T3.length], d, 0.65)); } e('crash', 0, 0, 2, 0.5); if (h) [[45, 60], [46, 64], [46.5, 67], [47, 72]].forEach(([b, m]) => e('tuba', b, m - 24, 0.4, 0.8, { as: 'tuba 2' })); } },
  tender: { vol: 0.9, parts: ['range1', 'range2', 'home', 'range2'].map((t, k) => ({ bpm: 100, beats: 24, tune: T[t], C: list(['G G C C G G D D', 'G G C Cm G D G G', 'G D G G G A7 D D7', 'G G C Cm G D7 G G'][k], 3) })), play(e, { C, tune }, k) { // Home on the Range, for a man with twelve seconds
    for (let b = 0; b < 24; b += 3) { const c = C(b), G = tones(c, 48, 71); [0, 2, 3, 4, 3, 2].forEach((n, i) => e('gtr', b + i / 2, G[Math.min(n, G.length - 1)], i ? 1.6 : 2.8, i ? 0.42 : 0.65)); e('bass', b, deep(c), 2.6, 0.7); if (k > 1) e('snare', b + 1, 0, 0.3, 0.22), e('snare', b + 2, 0, 0.3, 0.26); } duet(e, tune, C, 0, { inst: k === 1 ? 'sob' : 'harp', v: 0.8, stops: k > 1, over: 0 }); if (k > 1) for (let b = 0; b < 24; b += 3) e('sob', b, tones(C(b), 72, 83)[0], 2.8, 0.45, { as: 'air' }); } },
  sad: { vol: 0.7, parts: [0, 1, 0, 1].map((h, k) => ({ bpm: 80, beats: 32, h, up: k > 1 ? 2 : 0, C: h ? list('G G7 C C D7 D7 G D7', 4) : list('G C Em G G G D7 D7', 4) })), play(e, { C, h }, k) { // Red River Valley, by a fiddle and a carpenter's saw who have both been left
    const N = h ? T.river2 : T.river1; for (let b = 0; b < 32; b += 4) { const G = tones(C(b), 43, 69); [0, 2, 3, 4, 5, 4, 3, 2].forEach((n, i) => e('gtr', b + i / 2, G[Math.min(n, G.length - 1)], i ? 1.6 : 3.4, i ? 0.4 : 0.62)); e('bass', b, deep(C(b)), 3.2, 0.7); if (k > 1) e('bass', b + 2, deep(C(b), 1), 1.8, 0.5); }
    const cryer = k % 2 ? 'sawblade' : 'sob'; N.forEach((q, i) => { const m = q.m + (k % 2 ? 12 : 0), prev = N[i - 1]; e(cryer, q.at, m, q.d * 1.0, 0.95, { from: prev && q.d >= 2 ? prev.m + (k % 2 ? 12 : 0) + (m > prev.m ? -1 : 2) : undefined }); if (q.d >= 2) { const u = under(C(q.at), q.m); if (u) e('sob', q.at + 0.15, u, q.d + 0.6, 0.6, { as: 'second' }); } });
    for (const b of [11, 27]) [[0, 3], [0.5, 2], [1, 1], [1.5, 0]].forEach(([i, n]) => { const G = tones(C(b), 74, 90), m = G[Math.min(n, G.length - 1)]; e('sob', b + i, m, 0.42, 0.7, { as: 'sniff', from: m + 1.5 }); }); if (k > 1) for (let i = 0; i < 64; i++) e('fiddle', i / 2, tones(C(i / 2), 55, 66)[1], 0.48, 0.5, { as: 'trem' }); // sniffing between the lines
    if (k === 3) { e('tuba', 30, 43, 0.4, 0.6); e('tuba', 30.5, 41, 0.4, 0.5); e('tuba', 31, 38, 0.8, 0.6); } } },
  funny: { roam: 1, vol: 0.62, parts: [{ bpm: 86, beats: 32, a: 1 }, { bpm: 100, beats: 32, swing: 1 / 6 }, { bpm: 90, beats: 32, a: 1, up: 0 }, { bpm: 106, beats: 32, up: 2, swing: 1 / 6 }].map((p) => ({ ...p, C: p.a ? list('C C7 F C C G7 C C C C7 F C D7 D7 G G C C7 F C C G7 C C C C7 F Fm C G7 C C', 1) : list('C G C C C G C C C G C C Dm G7 C C', 1) })), play(e, { C, beats, a }, k) { // The Entertainer and Pop Goes the Weasel, by people in big shoes
    for (let b = 0; b < beats; b++) { const c = C(b); if (!a && b % 16 === 11) continue; e('tuba', b, deep(c, b % 2 && C(b - 1) === c), 0.42, 0.9); for (const m of tones(c, 60, 72).slice(-3)) e(a ? 'piano' : 'pizz', b + 0.5, m, 0.25, 0.5, { as: 'pah' }); e('block', b + 0.5, 64, 0.2, 0.6); if (b % 4 === 3) { e('block', b + 0.75, 71, 0.2, 0.5); e('block', b + 0.25, 59, 0.2, 0.4); } e('snare', b + 0.5, 0, 0.1, 0.4); }
    if (a) { T.rag.forEach((q) => { e('piano', q.at, q.m, q.d, 0.9, { as: 'piano' }); if (k || q.at >= 16) e('piano', q.at, q.m + 12, q.d, 0.6, { as: 'piano' }); if (k) e('whistle', q.at, q.m + 12, q.d * 0.92, 0.8); else e('pizz', q.at, q.m, q.d, 0.7); }); e('cow', 31.5, 0, 0.3, 0.8); }
    else { T.weasel.forEach((q) => { if (q.at < 12) e('tuba', q.at, q.m - 12, q.d * 0.85, 0.95, { as: 'tuba solo' }); else { e('whistle', q.at, q.m + 12, q.d * 0.92, 0.85, q.at === 12 ? { from: q.m + 5 } : {}); e('pizz', q.at, q.m + 12, q.d, 0.9); } e('banjo', q.at + 16, q.m, q.d, 0.9); e('fiddle', q.at + 16, q.m + 12, q.d * 0.9, 0.7); e('piano', q.at + 16, q.m + 12, q.d, 0.6, { as: 'piano' }); }); // everybody holds their breath for a beat, and then
      for (const b of [12, 28]) { e('pop', b, 0, 0.2, 1); e('cow', b, 0, 0.3, 0.7); } for (let i = 0; i < 8; i++) e('spoon', 24 + i, 0, 0.1, 0.7), e('spoon', 24.75 + i, 0, 0.1, 0.45); }
  } },
  argue: { vol: 0.58, parts: [{ bpm: 116, beats: 32, t: 'king' }, { bpm: 130, beats: 32, t: 'queen' }, { bpm: 146, beats: 32, t: 'king' }, { bpm: 166, beats: 32, t: 'king' }].map((p) => ({ ...p, C: p.t === 'king' ? list('Bm Bm C#7 C7 Bm Bm D D', 2) : list('F#', 2) })), play(e, { C, beats, t }, k) { // In the Hall of the Mountain King, on tiptoe. It gets faster, as arguments do
    const lift = [-12, 0, 0, 12][k]; for (const s of [0, 16]) { T[t].forEach((q) => { e('pizz', s + q.at, q.m + lift, 0.4, q.at % 2 ? 0.7 : 0.95, { as: 'tiptoe' }); if (k) e('pizz', s + q.at, q.m + lift - 12, 0.4, 0.7, { as: 'tiptoe 2' }); if (k > 1) e('fiddle', s + q.at, q.m + lift, 0.2, 0.75); if (k > 2) e('banjo', s + q.at, q.m, 0.5, 0.9); }); }
    for (let b = 0; b < beats; b++) { const c = C(b), r = deep(c, b % 2, 35); e(k > 1 ? 'tuba' : 'bass', b, r, 0.45, 0.8); if (k) e('block', b + 0.5, b % 2 ? 59 : 64, 0.2, 0.6); if (k > 1) { chop(e, b + 0.5, c, 0.55); e('kick', b, 0, 0.3, 0.6); } if (k > 2) { e('snare', b + 0.5, 0, 0.2, 0.8); e('tamb', b + 0.5, 0, 0.2, 0.6); } e(b % 2 ? 'tock' : 'tick', b, 0, 0.1, 0.5); } for (const b of [7, 15, 23, 31]) e('jaw', b, 35 + (k === 1 ? 7 : 0), 1, 0.8, { mouth: [500, 2200, 600] }); if (k > 2) for (const b of [28, 29, 30, 31]) { e('stomp', b, 0, 0.4, 1); e('crash', b, 0, 0.6, 0.45); } } },
  win: { vol: 0.68, cheer: 1, swing: 1 / 6, parts: [{ bpm: 128, beats: 32, tune: [T.washerA, T.washerA], C: list('G G Am D7 G G C/D7 G', 2) }, { bpm: 131, beats: 32, tune: [T.washerB, T.washerA], C: list('G G D D C/G C/G C/D7 G G G Am D7 G G C/D7 G', 2) }, { bpm: 135, beats: 32, up: 2, tune: [T.washerA, T.washerB], C: list('G G Am D7 G G C/D7 G G G D D C/G C/G C/D7 G', 2) }, { bpm: 138, beats: 32, up: 5, tune: [T.washerA, T.washerB], C: list('G G Am D7 G G C/D7 G G G D D C/G C/G C/D7 G', 2) }].map((p) => ({ ...p, C: (b) => { const c = p.C(b).split('/'); return c[b % 2 >= 1 && c[1] ? 1 : 0]; } })), play(e, { C, beats, tune }, k) { // The Irish Washerwoman with the whole town in the yard
    hoedown(e, C, beats, 1, 1); tune.forEach((N, i) => { const solo = k === 1 && i, A = N === T.washerA; duet(e, N, C, i * 16, { v: solo ? 0.4 : 0.9, up: A && (k === 2 || (!k && i)) ? 12 : 0, over: A && k > 1 }); roll(e, N, C, i * 16, 16, { v: solo ? 1 : 0.65, three: 1 }); if (!solo) duet(e, N, C, i * 16, { inst: 'harp', v: 0.6 }); if (k > 1) N.forEach((q) => { e('piano', q.at + i * 16, q.m + (A ? 12 : 0), q.d, 0.7); }); });
    for (let b = 0; b < beats; b++) for (const m of tones(C(b), 60, 71).slice(-3)) e('piano', b + 0.5, m, 0.25, 0.45, { as: 'pah' }); e('crash', 0, 0, 3, 0.7); for (const b of [7, 23]) e('hey', b, 0, 1, 0.9), e('hey', b + 0.5, 0, 1, 0.6); for (let b = 28; b < 32; b++) e('stomp', b, 0, 0.3, 0.9), e('stomp', b + 0.5, 0, 0.3, 0.7); for (let b = 2; b < beats; b += 8) [0, 0.25, 0.5, 1, 1.25, 1.5].forEach((i) => e('spoon', b + i, 0, 0.1, rr(0.5, 0.9))); } },
};
SONGS.menu = SONGS.pen;
// where everybody stands: left or right, loudness, share of the room, seconds late
const SEAT = { slap: [0, 0.85, 0.05], bass: [0, 1.25, 0.06], kick: [0, 0.7, 0.05], stomp: [0.05, 0.9, 0.25], tom: [0.1, 0.6, 0.25], snare: [0.15, 0.29, 0.16], clap: [0, 0.42, 0.35, 0.004], tamb: [0.45, 0.13, 0.2], shake: [-0.3, 0.2, 0.1], spoon: [-0.45, 0.24, 0.25], tick: [-0.25, 0.3, 0.3], tock: [0.25, 0.3, 0.3], rattle: [0.6, 0.25, 0.3], crash: [0.3, 0.3, 0.2], cow: [0.3, 0.3, 0.2], pop: [0, 0.55, 0.2], block: [0.35, 0.36, 0.25], hey: [0, 0.4, 0.4],
  banjo: [-0.35, 0.62, 0.16, -0.003], gtr: [0.4, 0.42, 0.18], mando: [-0.5, 0.3, 0.16], slide: [0.35, 0.6, 0.3], fiddle: [0.22, 1.2, 0.28, -0.012], 'fiddle low': [0.3, 0.68, 0.28, -0.01], trem: [-0.3, 0.4, 0.3], harp: [-0.15, 0.7, 0.28, -0.015], 'harp low': [-0.1, 0.42, 0.28, -0.015], whistle: [-0.1, 0.55, 0.4, -0.015], descant: [-0.1, 0.4, 0.4, -0.015], tuba: [0.12, 0.95, 0.14], 'tuba solo': [-0.05, 1, 0.16], piano: [-0.2, 0.62, 0.18], pah: [0.3, 0.32, 0.18], pizz: [0.25, 0.75, 0.25], tiptoe: [-0.2, 0.95, 0.3], 'tiptoe 2': [0.3, 0.8, 0.25], jaw: [0.1, 0.62, 0.2], organ: [-0.05, 0.75, 0.35, -0.01], steam: [0.35, 0.3, 0.35], twiddle: [-0.35, 0.3, 0.45], bells: [0.4, 0.3, 0.35], sob: [0.1, 0.9, 0.42, -0.02], second: [-0.4, 0.45, 0.45], sniff: [0.45, 0.4, 0.5], air: [-0.3, 0.32, 0.5], sawblade: [-0.15, 0.8, 0.55, -0.02] }, TAIL = 1.2;
const partOf = (S, n) => (n < S.parts.length ? n : (S.again || 0) + ((n - S.parts.length) % (S.parts.length - (S.again || 0)))), partSec = (S, n) => { const p = S.parts[partOf(S, n)]; return (p.beats * 60) / p.bpm; };
// One part of a song, whole and mixed: left, right, then a channel for every layer the ride turns up and down by itself
function playPart(name, n, only) {
  const S = SONGS[name], k = partOf(S, n), Q = S.parts[k], beat = 60 / Q.bpm, sec = Q.beats * beat + TAIL, bars = {}, h = 0.5 + (Q.swing ?? S.swing ?? 0), names = S.stems ? Object.keys(S.layers).slice(0, k ? 3 : 4) : [], chs = Array.from({ length: 2 + names.length }, () => buf(sec)), wet = stereo(sec);
  S.play((inst, at, m, d, v = 0.7, o = {}) => { if (!(m >= 0)) return; const b = Math.floor(at + 1e-6), u = at - b, as = o.as || inst, P = (bars[as] ??= { inst, notes: [] }); P.notes.push({ ...o, t: Math.max(0, (b + (u < 0.5 ? u * 2 * h : h + (u - 0.5) * 2 * (1 - h))) * beat + (o.late || 0) + (SEAT[as]?.[3] || 0) + (o.stiff ? 0 : rr(-0.006, 0.007))), d: d * beat, m: INST[inst].drum ? 0 : m + (Q.up || 0), from: o.from === undefined ? undefined : o.from + (Q.up || 0), v: v * (o.stiff ? 1 : rr(0.88, 1.08)) }); }, Q, k, n >= S.parts.length ? 1 + ((n / S.parts.length) | 0) : 0);
  for (const as in bars) {
    const { inst, notes } = bars[as], I = INST[inst], [pan, g, far] = SEAT[as] || SEAT[inst] || [0, 0.5, 0.2], stem = names.indexOf(S.stems?.[as]); if (only && as !== only) continue; notes.sort((a, b) => a.t - b.t); let x = buf(sec);
    if (I.line) { const voices = []; for (const q of notes) { let i = I.poly ? voices.findIndex((V) => { const z = V[V.length - 1]; return z.t + z.d <= q.t + 0.02; }) : 0; if (i < 0 || !voices[i]) i = voices.push([]) - 1; voices[i].push(q); } for (const V of voices) add(x, line(sec, V, I)); gain(loud(x), Math.max(...notes.map((q) => q.v))); }
    else for (const q of notes) { const s = sound(inst, q.m, q.d, Math.min(1, q.v), q), o = Math.round(q.t * SR), hold = I.drum || I.make && !I.ring ? s.length : Math.round(q.d * SR), z = Math.min(s.length, x.length - o, hold + len((I.ring || 0.05) * 7)), r = Math.exp(-1 / ((I.ring || 0.05) * SR)); let a = q.v; for (let i = 0; i < z; i++) { if (i > hold) a *= r; x[o + i] += s[i] * a; } }
    if (stem >= 0) { add(chs[2 + stem], x, 0, g); continue; } place(chs, x, 0, g, pan); place(wet, x, 0, g * far, pan);
  }
  const R2 = room(wet, 0.75); for (const c of [0, 1]) { add(chs[c], R2[c], 0, 0.5); hp(chs[c], 34, 0.7); } for (const x of chs) for (let i = 0; i < x.length; i++) { const v = x[i] * S.vol, m = Math.abs(v), q = Math.min(1, (x.length - i) / 2000); x[i] = q * (m > 0.5 ? Math.sign(v) * (0.5 + 0.35 * Math.tanh((m - 0.5) / 0.35)) : v); }
  if (NOTES.size > 500) NOTES.clear(); return chs;
}

const hallway = () => both(stereo(0.85), (x) => { for (const [t, g] of [[0.021, 0.5], [0.043, 0.4], [0.071, 0.34], [0.118, 0.2]]) add(x, lp(noise(0.012, ad(0.001, 0.008)), 3000), t + rr(-0.003, 0.003), g); add(x, lp(noise(0.8, ad(0.02, 0.6)), (t) => 3200 - 2600 * t), 0.02, 0.09); }); // a small open arena: a few planks answer, then dust

// ------------------------------------------------------------------ the workshop: a job name in, finished samples out
const JOBS = {
  fx: (name, take) => finish(FX[name].make(+take), FX[name].lufs), loop: (name) => finish(LOOPS[name].make(), LOOPS[name].lufs, true),
  hall: () => hallway(), note: (inst, m, d, from) => finish(sound(inst, +m, +d, 0.8, from ? { from: +from } : {}).slice(), -18), song: (name, n) => playPart(name, +n), only: (name, n, as) => playPart(name, +n, as),
};
export function render(key, rec, blend) { // rec = samples of a real recording, on its own or laid over the built in sound
  const [job, ...a] = key.split('|'); R = mul32(hash(key)); if (!rec) return JOBS[job](...a);
  const loop = job === 'loop', { lufs } = (loop ? LOOPS : FX)[a[0]], top = peak(rec) * 0.02; let i = 0, z = rec.length; while (Math.abs(rec[i]) < top) i++; while (loop && Math.abs(rec[z - 1]) < top) z--; let x = rec.slice(Math.max(0, i - 40), z); // mp3 files start and end with a little silence
  if (!blend) return finish(loop ? seam(x, 0.5) : x, lufs, loop);
  const s = JOBS[job](...a), n = s[0].length, g = 10 ** ((lufs - loudness([x], loop)) / 20) * blend, spare = Math.min(x.length - n, SR); if (loop) x = spare > 4410 ? seam(x.slice(0, n + spare), spare / SR).subarray(0, n) : seam(x, 0.5);
  return finish(s.map((c) => { const o = new Float32Array(Math.max(n, loop ? 0 : x.length)); o.set(c); return add(o, x, 0, g); }), lufs, loop);
}
const inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
if (inWorker) self.onmessage = ({ data }) => { let chs; try { chs = render(...data); } catch (e) { console.error('sound', data[0], e); chs = [buf(0.05)]; } self.postMessage([data[0], chs], [...new Set(chs.map((c) => c.buffer))]); };

const cache = new Map(), waiting = new Map(), queue = []; let crew = null, lazy = false;
const toBuffer = (chs) => { const b = new AudioBuffer({ length: chs[0].length, numberOfChannels: chs.length, sampleRate: SR }); chs.forEach((c, i) => b.copyToChannel(c, i)); return b; };
function done(key, chs) { const b = toBuffer(chs); cache.set(key, b); waiting.get(key)?.forEach((f) => f(b)); waiting.delete(key); }
async function recorded(key, entry, take, urgent) {
  const files = [].concat(entry.src ?? entry), file = files[take % files.length]; let job = [key, urgent];
  try { const got = await fetch(new URL('../' + file, import.meta.url)); if (!got.ok) throw new Error(got.status); const b = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await got.arrayBuffer()); job = [key, urgent, b.getChannelData(0), entry.mix]; }
  catch (e) { console.warn('sound file failed, using the built in sound:', file, e.message); }
  urgent ? queue.unshift(job) : queue.push(job); pump();
}
function pump() {
  crew ??= [0, 1].map((i) => { // two hands: one for the long backlog, one kept free for what is needed right now
    const h = { i, busy: null }; try { h.w = new Worker(import.meta.url, { type: 'module' }); h.w.onmessage = ({ data: [key, chs] }) => { h.busy = null; done(key, chs); pump(); }; h.w.onerror = (e) => { e.preventDefault?.(); if (h.busy) queue.unshift(h.busy); h.busy = h.w = null; pump(); }; } catch { h.w = null; } return h;
  });
  for (const h of crew) { if (!h.w || h.busy) continue; const k = h.i ? queue.findIndex((q) => q[1]) : 0; if (k < 0 || !queue[k]) continue; const q = (h.busy = queue.splice(k, 1)[0]); h.w.postMessage([q[0], q[2], q[3]]); }
  if (!crew.some((h) => h.w) && queue.length && !lazy) { lazy = true; setTimeout(() => { lazy = false; const q = queue.shift(); if (q) done(q[0], render(q[0], q[2], q[3])); pump(); }, 12); } // no workers here: one sound at a time between frames
}
function push(key, urgent) { // 1 = now, 0.5 = next in line, nothing = whenever
  if (cache.has(key)) return cache.get(key); const [job, name, take] = key.split('|'), file = job === 'fx' ? SAMPLES[name] : job === 'loop' && SAMPLES['loop:' + name];
  if (waiting.has(key)) { const q = urgent && queue.findIndex((j) => j[0] === key); if (q >= 0 && q !== false) { const [j] = queue.splice(q, 1); if (urgent === 1) j[1] = 1; queue.unshift(j); pump(); } return null; }
  waiting.set(key, []); if (file) recorded(key, file, +take || 0, urgent ? 1 : 0); else { urgent ? queue.unshift([key, urgent === 1 ? 1 : 0]) : queue.push([key, 0]); pump(); } return null;
}
export const prepare = (key) => new Promise((r) => when(key, r)); // make a sound ahead of time
const when = (key, f, urgent = 1) => { const b = push(key, urgent); if (b) f(b); else waiting.get(key).push(f); };

// ------------------------------------------------------------------ recorded voices
// voices/index.json: { "Wade|Ow.": ["w012.mp3", 0.42], ... } speaker and exact words, then the file and its seconds. A line without a file stays silent.
const CLIPS = { list: {}, bytes: new Map(), ready: new Map() }, lineKey = (who, text) => `${who === 'Doc' ? 'Doctor' : who}|${String(text).replace(/[‘’]/g, "'").trim()}`, reading = (text) => 0.6 + String(text).length * 0.045;
const fetched = (file) => { let p = CLIPS.bytes.get(file); if (!p) CLIPS.bytes.set(file, (p = fetch(new URL('../voices/' + file, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.arrayBuffer(); }))), p.catch(() => CLIPS.bytes.delete(file)); return p; };
async function clip(key) { // decoded on first use, about 10 ms, and brought to one loudness for everybody
  const [file] = CLIPS.list[key], m = CLIPS.ready; let b = m.get(key); if (b) { m.delete(key); m.set(key, b); return b; } // keeps the last used at the end
  b = await new OfflineAudioContext(1, 1, SR).decodeAudioData((await fetched(file)).slice(0)); const x = b.getChannelData(0); b.g = Math.min(10 ** ((-17 - loudness([x])) / 20), 0.95 / peak(x)); m.set(key, b); if (m.size > 80) m.delete(m.keys().next().value); return b;
}
const preload = async (who, text) => { await voiceList; const keys = text === undefined ? Object.keys(CLIPS.list).filter((k) => k.startsWith(lineKey(who, ''))) : [lineKey(who, text)].filter((k) => CLIPS.list[k]); for (const k of keys) try { await (text === undefined ? fetched(CLIPS.list[k][0]) : clip(k)); } catch (e) { console.warn('voice', k, e.message); } }; // a whole speaker is only fetched, a single line is made ready to play
const voiceList = typeof document === 'undefined' ? null : fetch(new URL('../voices/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).then((j) => (CLIPS.list = j), () => {});

// ------------------------------------------------------------------ the mixing desk
const DUCK = 0.42, CROWD = new Set(['cheer', 'roar', 'applause', 'laugh', 'gasp', 'aww', 'whistle']),  MAKEUP = { music: 1.6, voice: 1.25 }, // balance measured at the game's starting volumes: music about 8 dB under the effects, voices on top
  UI = new Set(['move', 'press', 'back', 'page', 'stamp', 'coin', 'cash']), ALIAS = { tick: 'move', open: 'page', close: 'back', sum: 'stamp' };
export function engine(ctx, { offline = false } = {}) {
  const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; }, to = (a, ...b) => b.reduce((x, y) => (x.connect(y), y), a), glide = (p, v, tau, at = ctx.currentTime) => p.setTargetAtTime(v, at, tau), chance = offline ? mul32(4) : Math.random;
  const master = G(), limit = ctx.createDynamicsCompressor(), trim = G(10 ** (-4.53 / 20)), safe = ctx.createWaveShaper(), warm = ctx.createBiquadFilter(), hall = ctx.createConvolver(), ear = ctx.createAnalyser(), heard = new Float32Array(1024), bus = { music: G(), fx: G(), voice: G(), amb: G(), talk: G(), pa: G() }, send = { music: G(), fx: G(), voice: G() }, duck = { music: G(), amb: G() };
  limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.16; // the browser adds make up gain to a compressor; trim takes it off again, so quiet sounds pass untouched
  safe.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, m = Math.abs(x); return Math.sign(x) * (m < 0.6 ? m : 0.6 + 0.24 * Math.tanh((m - 0.6) / 0.24)); }); warm.type = 'lowpass'; warm.frequency.value = 7800; warm.Q.value = -3;
  to(bus.music, duck.music, warm, master); to(bus.fx, master); to(bus.voice, master); to(bus.amb, duck.amb, master); for (const k in send) send[k].connect(hall); to(hall, master, limit, trim, safe, ctx.destination);
  ear.fftSize = 1024; to(bus.talk, bus.voice); bus.talk.connect(ear); // the ear listens before the volume knobs, so mouths move even when it is turned down
  { // the announcer: a tin horn on a pole, a little overdriven, and the far fence answering
    const F = (type, f, Q, g = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; b.gain.value = g; return b; }, tin = ctx.createWaveShaper(), slap = ctx.createDelay(0.5), back = G(0.25), out = G(0.8);
    tin.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.4) / Math.tanh(2.4)); slap.delayTime.value = 0.135; to(bus.pa, F('highpass', 400, 0.8), F('peaking', 1700, 1, 5), tin, F('lowpass', 3900, 0.9), out, bus.voice); to(out, slap, F('lowpass', 1900, 0.5), G(0.26), bus.voice); to(slap, back, slap);
  }
  const level = { master: 1, music: 1, fx: 1, voice: 1 }, voices = new Map(), last = {}, takes = {}; const spot = {}; let song = null, amb = null, want = null, crowdNow = 0, crowdAt = -9, lift = 0, duckEnd = 0, beds = null, saddle = null, rideAt = -9, snuffle = 0;
  const get = (key, f, urgent) => { if (!offline) return when(key, f, urgent); if (!cache.has(key)) cache.set(key, toBuffer(render(key))); f(cache.get(key)); };
  function source(b, out, { gain: g = 1, rate = 1, pan = 0, at = ctx.currentTime, loop = false, offset = 0, wet = 0, room } = {}) {
    const s = ctx.createBufferSource(), v = G(g), all = [s, v]; s.buffer = b; s.loop = loop; s.playbackRate.value = rate; let tail = to(s, v); if (pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); tail = to(tail, p); all.push(p); } tail.connect(out); if (wet && room) { const w = G(wet); to(tail, w, room); all.push(w); }
    s.onended = () => all.forEach((n) => n.disconnect()); s.start(at, offset); return { s, v, stop(fade = 0.04, t = ctx.currentTime) { try { v.gain.cancelScheduledValues(t); v.gain.setTargetAtTime(0, t, fade / 3); s.stop(t + fade * 2); } catch {} } };
  }
  const looped = (name, out) => { const h = { name, v: G(0) }; h.v.connect(out); get('loop|' + name, (b) => { if (!h.dead) h.src = source(b, h.v, { loop: true, offset: chance() * b.duration }); }); return h; }, drop = (h, fade = 0.5) => { h.dead = true; glide(h.v.gain, 0, fade / 3); h.src?.s.stop(ctx.currentTime + fade * 2); if (!offline) setTimeout(() => h.v.disconnect(), fade * 2000 + 200); };
  const setDuck = (low, t, until) => { for (const d of [duck.music.gain, duck.amb.gain]) { d.cancelScheduledValues(t); if (low) d.setTargetAtTime(DUCK, t, 0.05); d.setTargetAtTime(1, until, 0.22); } };

  get('hall', (b) => (hall.buffer = b));
  // ---- songs: whole parts, 10 to 25 seconds each, laid end to end. One plays, one waits; the ride keeps all of its own
  function start(name) {
    const S = SONGS[name], me = { name, S, out: G(), room: G(0.12), n: S.roam ? (spot[name] ??= 0) : 0, at: 0, layers: {}, srcs: [] }; me.out.connect(bus.music); me.room.connect(send.music);
    if (S.stems) { me.bed = me.layers.bed = G(S.layers.bed); me.bed.connect(me.out); me.split = Object.entries(S.layers).slice(0, 4).map(([k, v], i) => { const g = (me.layers[k] = G(v)), p = ctx.createStereoPanner(); p.pan.value = [-0.3, 0.2, -0.1, 0.1][i]; to(g, p, me.out); to(p, me.room); return g; }); }
    write(me); return me;
  }
  const songKey = (me, n) => `song|${me.name}|${me.S.keep ? partOf(me.S, n) : n}`;
  const tidy = (me) => me.S.roam || me.S.keep || cache.delete(songKey(me, me.n)); // songs that are heard again and again keep the next part in hand, and go on where they stopped
  function write(me) {
    if (me.dead) return; const now = ctx.currentTime; if (!me.asked) { me.asked = true; const n = me.n; get(songKey(me, n), (b) => { if (me.dead) tidy(me); else if (me.n === n) me.next = b; }, me.at ? 0.5 : 1); } if (!me.next || (me.at && me.at > now + 0.5)) return;
    const at = Math.max(me.at, now + (me.at ? 0.03 : 0.06)), s = ctx.createBufferSource(), v = G(); s.buffer = me.next; s.connect(v); let ends = [v]; v.connect(me.S.stems ? (ends[1] = ctx.createChannelSplitter(me.next.numberOfChannels)) : me.out);
    if (me.S.stems) { const both = ctx.createChannelMerger(2); ends[1].connect(both, 0, 0); ends[1].connect(both, 1, 1); both.connect(me.bed); ends.push(both); me.split.forEach((g, i) => i + 2 < s.buffer.numberOfChannels && ends[1].connect(g, i + 2)); }
    s.onended = () => ends.forEach((x) => x.disconnect()); s.start(at); me.srcs = me.srcs.slice(-1).concat({ s, v, at, n: me.n }); if (!me.S.keep) cache.delete(songKey(me, me.n)); if (me.S.roam) spot[me.name] = me.n + 1; if (me.S.cheer) E.play('cheer', { delay: at - now, gain: 0.6 }); me.at = at + partSec(me.S, me.n); me.n++; me.next = null; me.asked = false;
  }
  function leap(me, n) { // cut to another part on the next bar line, with nothing missed
    const cur = me.srcs.at(-1); if (!cur || cur.n >= n) return; const p = me.S.parts[partOf(me.S, cur.n)], bar = (60 / p.bpm) * me.S.bar, now = ctx.currentTime, t = cur.at + Math.ceil((now + 0.06 - cur.at) / bar) * bar; if (t > me.at) return;
    cur.v.gain.setTargetAtTime(0, t, 0.02); cur.s.stop(t + 0.2); me.at = t; me.n = n; me.next = null; me.asked = false; write(me);
  }
  const dismount = () => { drop(saddle.strain, 0.25); drop(saddle.wind, 0.4); saddle.rise?.stop(0.1); saddle = null; lift = 0; };
  const E = {
    ctx, level, master,
    set(o) { for (const k in o) if (k in level) { level[k] = clamp(+o[k] || 0); const v = level[k] ** 2 * (MAKEUP[k] || 1); for (const p of k === 'master' ? [master] : k === 'fx' ? [bus.fx, bus.amb, send.fx] : [bus[k], send[k]]) glide(p.gain, v, 0.03); } },
    play(name, { gain: g = 1, rate = 1, pan = 0, delay = 0 } = {}) {
      name = ALIAS[name] || name; const f = FX[name], at = ctx.currentTime + (delay || 0); if (!f) return void (last[name] ??= (console.warn('no sound called', name), 1)); if (Math.abs(at - (last[name] ?? -9)) < (f.cool ?? 0.03)) return; last[name] = at;
      const n = f.n, was = takes[name] ?? -1, k = n < 2 ? 0 : (was + 1 + ((chance() * (n - 1)) | 0)) % n, out0 = CROWD.has(name) ? bus.amb : bus.fx, opt = { gain: Math.max(0, g) * (1 - chance() * 0.12), rate: rate * (1 + (chance() - 0.5) * 2 * (f.vary ?? 0.03)), pan, at, wet: f.wet, room: send.fx }; takes[name] = k; let out; // never the same take twice in a row
      get(`fx|${name}|${k}`, (b) => { if (ctx.currentTime - at < 0.12) out = source(b, out0, { ...opt, at: Math.max(at, ctx.currentTime) }); }); return out; // too late to matter? then stay quiet
    },
    music(name) {
      if (want === name) return; want = name; if (song) { const old = song; old.dead = true; const f = name === 'ride' ? 0.06 : 0.25; glide(old.out.gain, 0, f); glide(old.room.gain, 0, f); tidy(old); old.srcs.forEach((q) => q.s.stop(Math.max(ctx.currentTime, 0) + 1.5)); if (!offline) setTimeout(() => { old.out.disconnect(); old.room.disconnect(); }, 2500); } song = null; if (name === 'lose') return void E.play('lose'); if (SONGS[name]) song = start(name); else if (name) console.warn('no song called', name);
    },
    layers(o, tau = 0.3) { if (song?.S.layers) for (const k in o) if (song.layers[k].want !== o[k]) glide(song.layers[k].gain, (song.layers[k].want = o[k]), tau); },
    ambience(name) { if (name !== 'arena') E.crowd(0); if ((amb?.name || null) === (name || null)) return; if (amb) drop(amb, 1.2); amb = LOOPS[name] ? looped(name, bus.amb) : null; if (amb) glide(amb.v.gain, 1, 0.5); else if (name) console.warn('no ambience called', name); },
    crowd(v) { v = +v || 0; v = v && clamp(v + lift); const now = ctx.currentTime; if (v === crowdNow || (v && (Math.abs(v - crowdNow) < 0.012 || now - crowdAt < 0.08))) return; crowdNow = v; crowdAt = now; if (!v && !beds) return; beds ??= { talk: looped('crowd', bus.amb), roar: looped('roarbed', bus.amb) }; glide(beds.talk.v.gain, v ? 0.35 + 0.65 * Math.min(1, v * 1.6) : 0, 0.5); glide(beds.roar.v.gain, clamp((v - 0.3) / 0.7) ** 1.4 * 1.15, v > 0.5 ? 0.25 : 0.8); },
    speak(who, text, wait = 0) {
      voices.get(who)?.stop(0.05); const key = lineKey(who, text), c = CLIPS.list[key]; if (!c) return reading(text); const pa = who === 'Announcer', t0 = ctx.currentTime + wait, h = { from: t0, end: t0 + c[1], stop(f) { h.gone = true; h.src?.stop(f); } }; voices.set(who, h);
      const go = (b) => { const at = Math.max(t0, ctx.currentTime + 0.01); if (h.gone || at - t0 > 0.7) return; h.end = at + b.duration; h.src = source(b, pa ? bus.pa : bus.talk, { gain: b.g, at, wet: pa ? 0.3 : 0.1, room: send.voice }); }, b = CLIPS.ready.get(key); if (b) go(b); else clip(key).then(go, (e) => console.warn('voice', key, e.message));
      duckEnd = Math.max(duckEnd, t0 + c[1]); setDuck(1, ctx.currentTime, duckEnd); return wait + c[1];
    },
    left(who) { return clamp((voices.get(who)?.end || 0) - ctx.currentTime, 0, 4); }, // seconds until they stop talking
    level(who) { const h = who && voices.get(who); if (who && !(h?.end > ctx.currentTime && h.from <= ctx.currentTime + 0.02)) return 0; ear.getFloatTimeDomainData(heard); let p = 0; for (const v of heard) p += v * v; return clamp(Math.sqrt(p / heard.length) * 3) ** 0.7; },
    hush() { voices.forEach((h) => h.stop(0.05)); voices.clear(); duckEnd = 0; setDuck(0, ctx.currentTime, ctx.currentTime); },
    // ---- the ride: everything that never stops while he is up there
    ride(s, dt, info = {}) {
      const now = ctx.currentTime; if (!s) { if (saddle) dismount(); lift = 0; if (now > snuffle) { if (snuffle) E.play(chance() < 0.3 ? 'snort' : 'breath', { gain: 0.6 }); snuffle = now + 5 + chance() * 7; } return; } // nobody on him: he just breathes
      const q = (saddle ??= { strain: looped('strain', bus.fx), wind: looped('wind', bus.fx), phase: s.phase, beat: now, puff: now, tick: 0 }), up = s.t > 0 && !s.over, was = q.phase, cross = (p) => (s.phase < was ? was < p || s.phase >= p : was < p && s.phase >= p), force = Math.min(1.3, Math.hypot(...(s.felt || [0])) / 22); rideAt = now;
      if (s.t > 0) { if (cross(0.6)) E.play('clank', { gain: 0.5 + force * 0.6, pan: 0.12 }); if (cross(0.86)) E.play('clank', { gain: 0.35 + force * 0.4, rate: 1.03, pan: 0.12 }); } if (up && cross(0.3)) E.play('creak', { gain: 0.35 + 0.6 * s.loose });
      if (s.t > 0 ? cross(0.04) : now > q.puff) { E.play('breath', { delay: 0.03 }); q.puff = now + 1.7 + chance(); }
      if (up && (s.hold < 0.25 || s.balance < 0.28) && now >= q.beat) { const fear = 1 - Math.min(s.hold / 0.25, s.balance / 0.28, 1); E.play('heartbeat', { gain: 0.65 + fear * 0.45 }); q.beat = now + lerp(0.62, 0.42, fear); }
      if (up && !q.rise && s.t >= 5.4 && s.t < 5.7) q.rise = E.play('riser'); if (!up && q.rise) { q.rise.stop(0.08); q.rise = null; } q.phase = s.phase; if (now - q.tick < 0.05) return; q.tick = now;
      const t = s.t, hype = info.hype ?? 0.4, speed = Math.hypot(...(s.seatVel || [0])), strain = up ? clamp(0.12 + 0.75 * s.loose + 0.7 * (1 - s.hold) ** 2) * (0.45 + 0.55 * force) : 0; glide(q.strain.v.gain, strain * 1.3, 0.08); glide(q.wind.v.gain, clamp(speed / 7) ** 1.3 * 0.8, 0.12); if (q.strain.src) glide(q.strain.src.s.playbackRate, 0.8 + 0.6 * strain, 0.1); if (q.wind.src) glide(q.wind.src.s.playbackRate, 0.8 + 0.07 * speed, 0.15);
      lift = up ? (s.qualified ? 0.2 : 0.25 * clamp((t - 4) / 4)) : 0;
      if (up && s.qualified && song?.S.keep) leap(song, 1); // eight seconds: up a key on the next bar, everybody in
      q.show = up && (s.cocky || 0) > (q.show ? 0.3 : 0.5); E.layers({ banjo: q.show ? 0.35 : s.qualified ? 0.85 : 1, lead: q.show ? 0 : up ? 0.5 + 0.8 * Math.round(clamp((t - 0.5) / 2.5) * 4) / 4 : 0.5, tension: up && !s.qualified ? Math.round(clamp((t - 4.5) / 3) * 5) / 5 : 0, cocky: q.show ? 1.35 : 0, bed: s.qualified ? 1 : up ? 0.65 + 0.2 * Math.round(clamp(t / 4) * 4) / 4 : 0.65 }, q.show ? 0.05 : 0.2);
    },
    tick() { if (song) write(song); if (saddle && ctx.currentTime - rideAt > 0.3) dismount(); },
    get busy() { return { song: song?.name, playing: !!song?.at, part: song?.srcs.at(-1)?.n, saddle: !!saddle }; },
  };
  return E;
}

// ------------------------------------------------------------------ what the game talks to
const LINES = {
  ready: ['Next up, Wade, on {bull}. Medics, finish your lunch.', '{bull} is awake. That is a shame.', 'This was his own idea, folks.', "If you're eating, look away."],
  gate: ['Let him out!', 'Gate!', 'There he goes!'],
  four: ['Four seconds! Halfway to the hospital!', 'Four! He looks surprised too!'],
  eight: ['Eight! He is still up there!', 'Eight seconds! Somebody wake the judge!'],
  cocky: ["Oh, now he's showing off.", 'Look at this guy.', 'One hand, no brains!', "He's waving. Why is he waving?"],
  thrown: ["And he's down.", 'The ground wins again.', 'Nice hat, though.', 'He has met the dirt. They get on well.', 'Clap, he might hear you.'],
  long: ['He is still on. Has anyone checked for glue?', 'This is overtime, folks. I had plans.'],
  record: ["That's a new best! Write it down!", 'New record! Nobody is more surprised than him.'],
  dead: ["Folks, he's not getting up.", "Well. That's him done."],
}, BULL = ['Biscuit', 'Tax Season', "Grandpa's Regret"];
const BARKS = {
  cocky: ['Easy.', 'Look at me go.', 'Nothing to it.', 'Hi, June.'], save: ['Whoa!', 'Not yet.', 'Nope, nope, nope.'], fall: ['Oh, here we go.', 'Aaah!'], land: ['Ow.', "Ground's still there."], eight: ['Ha!', 'Told you.'], nod: ['Alright.', "Let's go."],
  gate: ['You sure, son?', 'Your funeral.', 'Hold on to something.'],
  'june-yay': ['Go on, Wade!', 'Woo!', 'Yes! Yes!'], 'june-gasp': ['Oh no.'], 'june-fall': ['Get up, Wade.', "He's fine."],
}, REPLY = new Set(['cocky', 'eight']), SAYS = (kind) => (kind === 'gate' ? 'Gate' : kind.startsWith('june') ? 'June' : 'Wade'), MOUTHS = { yelp: 'fall', 'grunt-wade': 'fall', oof: 'land', 'june-yay': 'june-yay', 'june-gasp': 'june-gasp' }; // old sound names, now real words
const another = (key, all) => { const from = all.length > 1 ? all.filter((l) => l !== said[key]) : all; return (said[key] = from[(Math.random() * from.length) | 0]); }; // never the same twice running
const state = { music: null, ambience: null, crowd: 0, set: {} }, said = {}; let E = null, desk = null, ui = null, held = false, hidden = false, timer = 0;
const AC = !inWorker && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
const build = () => (desk ??= engine(new AC({ sampleRate: SR, latencyHint: 'interactive' }))), live = () => E && !held && !hidden, guard = (f, other) => (...a) => { try { return f(...a) ?? other; } catch (e) { console.warn('audio', e); return other; } };
function sleep(off) { if (!E) return; clearTimeout(timer); if (off) { E.master.gain.setTargetAtTime(0, E.ctx.currentTime, 0.012); timer = setTimeout(() => E.ctx.suspend(), 70); } else E.ctx.resume().then(() => E.set(E.level)); }
export const audio = {
  // call from any key press or click. It also runs by itself on the first one.
  unlock: guard(() => {
    if (!AC) return false; if (!E) { E = build(); E.set(state.set); setInterval(() => live() && E.tick(), 90); E.music(state.music); E.ambience(state.ambience); E.crowd(state.crowd); if (held) E.ctx.suspend(); }
    if (live() && E.ctx.state !== 'running') E.ctx.resume(); return true;
  }, false),
  set: guard((o = {}) => { Object.assign(state.set, o); if (live()) E.set(o); else if (E) for (const k in o) if (k in E.level) E.level[k] = clamp(+o[k] || 0); if (E && !live()) { const m = E.level.master; E.set({ ...o, master: 0 }); E.level.master = m; } }),
  ride: guard((s, dt, info) => { if (live()) E.ride(s, dt, info); }),
  play: guard((name, o) => { if (MOUTHS[name]) return void audio.bark(MOUTHS[name]); if (live()) return void E.play(name, o); name = ALIAS[name] || name; if (held && E && UI.has(name)) { const b = push(`fx|${name}|0`, 1), L = state.set; if (b && ui) { ui.resume(); const s = ui.createBufferSource(), g = ui.createGain(); s.buffer = b; g.gain.value = (o?.gain ?? 1) * ((L.master ?? 1) * (L.fx ?? 1)) ** 2; s.connect(g).connect(ui.destination); s.start(); } } }), // menu ticks still work while the game is paused
  music: guard((name = null) => { state.music = name; if (E) E.music(name); else if (AC && SONGS[name]) push(`song|${name}|0`, 0.5); }), ambience: guard((name = null) => { state.ambience = name; E?.ambience(name); }), crowd: guard((v = 0) => { state.crowd = v; E?.crowd(v); }),
  // plays the recording and says how long it lasts. Without one it stays silent and gives the time it takes to read the line.
  speak: guard((who, text) => (live() ? E.speak(who, text) : CLIPS.list[lineKey(who, text)]?.[1] ?? reading(text)), 1.5), hush: guard(() => E?.hush()),
  bark: guard((kind) => { const l = BARKS[kind] && another('bark ' + kind, BARKS[kind]), who = SAYS(kind); if (!l || !CLIPS.list[lineKey(who, l)] || !live()) return 0; const left = REPLY.has(kind) && E.left('Announcer'); return E.speak(who, l, left ? left + 0.12 : 0); }, 0), // a short word from Wade, June or the gate man, in seconds. When he answers the announcer he lets him finish
  level: guard((who) => (live() ? E.level(who) : 0), 0), // 0..1, how loud the person talking is right now. With a name: 0 unless it is them
  preload,
  pause: guard((on = true) => { if (held === !!on) return; held = !!on; if (!hidden) sleep(held); if (!held) ui?.suspend(); }),
  // picks a short line, says it over the loudspeaker and hands the words back for the subtitle
  announce: guard((kind, facts = {}) => { const l = LINES[kind] && another(kind, LINES[kind].filter((l) => facts.bull || !l.includes('{'))); if (!l) return ''; const text = l.replace('{bull}', facts.bull); audio.speak('Announcer', text); return text; }, ''),
  get debug() { return { megabytes: Math.round([...cache.values()].reduce((s, b) => s + b.length * b.numberOfChannels * 4, 0) / 1e6), state: E?.ctx.state || 'locked', clock: E?.ctx.currentTime || 0, held, hidden, ready: cache.size, queue: queue.length, waiting: waiting.size, ...E?.busy }; },
};
export const NAMES = { fx: Object.keys(FX), songs: Object.keys(SONGS).filter((n) => n !== 'menu'), loops: Object.keys(LOOPS), inst: Object.keys(INST), announce: LINES, barks: BARKS, takes: (n) => FX[n].n, parts: (n) => SONGS[n].parts.length };
// make everything before anyone needs it, the common sounds first. Nothing here waits for a key press, it all happens in the workers.
function warmUp() {
  const all = (n) => { for (let i = 0; i < FX[n].n; i++) push(`fx|${n}|${i}`); }, song = (n, k = 1) => { for (let i = 0; i < k; i++) push(`song|${n}|${i}`); }, steps = [() => { push('hall'); ['move', 'press', 'back', 'page', 'stamp', 'hoof', 'land', 'kick', 'snort', 'grunt', 'breath', 'clank', 'creak', 'whoosh', 'latch', 'gate', 'heartbeat'].forEach(all); }, () => song('pen'), () => song('ride-wait'), () => song('ride', 4), () => song('intro'), () => song('funny'),
    () => { for (const l of ['strain', 'wind', 'arena', 'fair', 'crowd', 'roarbed']) push('loop|' + l); ['thud', 'crack', 'buzzer', 'cheer', 'gasp', 'regrip', 'save', 'riser', 'cash', 'coin', 'tape'].forEach(all); }, () => NAMES.fx.forEach(all)];
  steps.splice(1, 0, () => { build(); ui = new AC({ sampleRate: SR }); }); // opening the sound card can take a while, so do it behind the loading screen; it stays asleep until a key is pressed
  const speakUp = async () => { // the opening scene first (the list starts with it), then the short shouts, ready to play; then every other file, one at a time
    await voiceList; for (const k of Object.keys(CLIPS.list).slice(0, 16)) await clip(k).catch(() => {}); for (const k in BARKS) for (const l of BARKS[k]) await preload(SAYS(k), l); for (const k in LINES) for (const l of LINES[k]) for (const b of l.includes('{') ? BULL : ['']) await preload('Announcer', l.replace('{bull}', b)); for (const k in CLIPS.list) await fetched(CLIPS.list[k][0]).catch(() => {});
  };
  speakUp(); const next = () => { const f = steps.shift(); if (!f) return; f(); setTimeout(next, 60); }; next(); // spread out, so loading the models is not held up
}
if (AC) {
  const on = ['pointerdown', 'keydown', 'touchend'], wake = () => { audio.unlock(); if (E?.ctx.state === 'running') on.forEach((k) => removeEventListener(k, wake, true)); }; on.forEach((k) => addEventListener(k, wake, true));
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!held) sleep(hidden); }); setTimeout(warmUp, 250);
}
