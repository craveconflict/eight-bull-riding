// Test riders. They read the same hints a player sees, but late, coarsely, sometimes wrong and mostly one key at a time.
// "you" was fitted to a real first player on the first build (0.7, 3, 5.4, 5.5, 5.8, 6.1 s).
import { createRide, advise, DT, HINT } from '../src/sim.js';
export const RIDERS = {
  idle: null,
  masher: { random: true },
  first: { react: 0.4, noise: 0.22, dead: 0.16, wrong: 0.1, hold: 0.22, one: 0.7 },
  you: { react: 0.29, noise: 0.15, dead: 0.13, wrong: 0.05, hold: 0.15, one: 0.5 },
  good: { react: 0.21, noise: 0.08, dead: 0.1, wrong: 0.01, hold: 0.1, one: 0.15, squeeze: true },
};
export function ride(name, opts) {
  const o = RIDERS[name], R = createRide(opts), s = R.s, seen = []; let r = (opts.seed * 7919) % 2147483647 || 1, input = {}, hold = 0, ready = false; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), peak = [0, 0, 0]; ready = o && rnd() > (o.wrong || 0) * 1.2;
  while (!s.over && s.t < (opts.max || 60)) {
    if (o?.random) { if ((hold -= DT) < 0) { hold = 0.15 + rnd() * 0.3; input = { f: Math.floor(rnd() * 3) - 1, s: Math.floor(rnd() * 3) - 1 }; } }
    else if (o) {
      const a = advise(s); seen.push([a.f, a.r]); const q = seen[Math.max(0, seen.length - 1 - Math.round(o.react / DT))];
      if ((hold -= DT) < 0) {
        hold = o.hold * (0.6 + rnd() * 0.8); const f = q[0] + (rnd() - 0.5) * 2 * o.noise, b = q[1] + (rnd() - 0.5) * 2 * o.noise, k = (v) => (Math.abs(v) < o.dead ? 0 : Math.sign(v) * (rnd() < o.wrong ? -1 : 1));
        input = { f: k(f), s: k(b), squeeze: o.squeeze && Math.hypot(s.A, s.B) > 0.6 && s.hold > 0.35 }; if (input.f && input.s && rnd() < o.one) { if (Math.abs(f) > Math.abs(b)) input.s = 0; else input.f = 0; } if (s.t < 0.4) input = ready ? { f: 1 } : {}; // W is lit while the gate opens, most people have it down in time
      }
    }
    R.step(input); for (let i = 0; i < 3; i++) peak[i] = Math.max(peak[i], Math.abs(s.felt[i]) / 9.81);
  }
  return { t: s.t, cause: s.over || 'still on', cash: s.cash, wild: s.wild, toy: s.toy, caught: s.caught, peak, s, R };
}
export function table({ n = 60, bulls = ['biscuit', 'taxseason', 'regret'], who = Object.keys(RIDERS), ...o } = {}) {
  const T = {}; for (const bull of bulls) for (const w of who) { const rs = Array.from({ length: n }, (_, i) => ride(w, { bull, seed: i + 1, ...o })), t = rs.map((x) => x.t).sort((a, b) => a - b), pct = (v) => Math.round((t.filter((x) => x >= v).length / n) * 100), c = {}; rs.forEach((x) => (c[x.cause] = (c[x.cause] || 0) + 1));
    T[`${bull} ${w}`] = { low: +t[Math.floor(n * 0.15)].toFixed(1), median: +t[n >> 1].toFixed(1), high: +t[Math.floor(n * 0.85)].toFixed(1), '5s%': pct(5), '8s%': pct(8), '15s%': pct(15), cash: Math.round(rs.reduce((a, x) => a + x.cash, 0) / n), causes: Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + ' ' + v).join(' ') }; }
  return T;
}
if (import.meta.url.endsWith(encodeURI(process.argv[1].split('/').pop()))) console.table(table({ grip: process.argv[2] || 'rope', level: process.argv[3] || 'cowboy' }));
