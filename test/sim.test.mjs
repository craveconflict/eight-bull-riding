// node test/sim.test.mjs   Rides every bull with realistic test riders, so difficulty is measured, not guessed.
import assert from 'node:assert';
import { ride, table } from './riders.mjs'; import { createRide, wreck, BULLS } from '../src/sim.js';
const n = Math.max(30, +(process.argv[2] || 40)), T = table({ n, max: 32 }), H = table({ n, max: 32, bulls: ['biscuit'], who: ['idle', 'first', 'good'], grip: 'horns' }); console.table(T); console.table(H);
const med = (k) => T[k].median, a = ride('you', { bull: 'taxseason', seed: 5 }), b = ride('you', { bull: 'taxseason', seed: 5 });
assert.equal(a.t, b.t, 'same seed and keys must give the same ride');
const hold = (keys, bull) => { const t = Array.from({ length: n }, (_, i) => { const R = createRide({ bull, seed: i + 1 }); while (!R.s.over && R.s.t < 20) R.step(keys); return R.s.t; }).sort((x, y) => x - y); return t[Math.floor(t.length * 0.9)]; };
for (const b in BULLS) { assert(hold({}, b) < 1, `${b}: hands off the keys must be thrown within a second`); for (const [k, v] of Object.entries({ W: { f: 1 }, A: { s: -1 }, S: { f: -1 }, D: { s: 1 }, WA: { f: 1, s: -1 }, SD: { f: -1, s: 1 }, Shift: { squeeze: 1 } })) assert(hold(v, b) < 3.8, `${b}: holding ${k} and nothing else lasted ${hold(v, b).toFixed(1)} s`); }
assert(med('biscuit masher') < 2.5 && med('biscuit masher') < med('biscuit first'), 'mashing keys must be worse than trying');
assert(med('biscuit first') >= 2 && med('biscuit you') >= 7 && med('biscuit good') >= 14, 'following the lit keys must work'); assert(med('taxseason you') < med('biscuit you') && med('regret you') < med('taxseason you'), 'bulls get harder');
assert(med('regret good') >= 6.5 && med('regret good') < 12 && T['regret good'].high > 9, 'Gerald is reachable but not free');
{ const R = createRide({ bull: 'biscuit', seed: 4 }), s = R.s; let paid = 0, base = 0; for (let i = 0; i < 120 * 30; i++) { s.A = s.B = s.Av = s.Bv = s.slide = 0; s.hold = s.bf = s.bs = 1; const c = s.cash; R.step({}); if (s.cocky > 0.95) paid = (s.cash - c) * 120; else if (s.cocky < 0.02 && !paid) base = (s.cash - c) * 120; } assert(s.shows >= 3 && paid > base * 1.7, 'showing off happens and pays double'); }
for (const b in BULLS) { const r = createRide({ bull: b, seed: 9 }); let far = 0; r.s.hold = 1; for (let i = 0; i < 120 * 40; i++) { r.s.A = r.s.B = r.s.slide = r.s.Av = r.s.Bv = 0; r.s.hold = 1; r.step({}); const s = r.s; far = Math.max(far, Math.hypot(s.x, s.z)); assert(!(s.t > 2 && s.x < -6.4 && Math.abs(s.z) < 1.5), b + ' ran back into the chute at ' + s.t.toFixed(1)); } assert(far < 11.4, `${b} went ${far.toFixed(1)} m out, fence is at 13`); }
const w = (o, i, m = 0) => wreck({ t: 5, wild: 2, cause: 'side', ...o }, i, 1, m); assert(w({}, 6) < 0.5 && w({ cause: 'well', wild: 6 }, 9) > 0.5 && w({ t: 0.8 }, 9) > 0.5 && w({}, 8, 0.55) < w({}, 8)); assert.equal(w({ cause: 'dismount' }, 9), 0);
console.log('ride checks passed');
