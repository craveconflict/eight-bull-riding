// node test/season.test.mjs   Plays whole seasons with test riders and checks that the money makes sense.
import assert from 'node:assert';
import { ride } from './riders.mjs'; import { settle, treat, TREAT_LOVE, START, HEAL, TOYS, GERALD, toyFor, nextToy } from '../src/season.js'; import { GRIPS } from '../src/sim.js';
const who = process.argv[2] ? [process.argv[2]] : ['first', 'you', 'good'], N = +(process.argv[3] || 14), fresh = () => structuredClone(START);
let r = 77; const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
for (const w of who) {
  const ends = {}, len = [], peak = [], bySec = {}, best = {}; let wr = 0, scenes = {}, lose = 0, lost4 = 0, n4 = 0, all = 0;
  for (let g = 0; g < N; g++) {
    const sv = fresh(); let end = null, top = 0;
    while (!end && sv.rides < 40) {
      if (sv.health < 45 && sv.cash > 20) { const c = Math.min(Math.ceil((100 - sv.health) * HEAL), sv.cash); sv.cash -= c; sv.health = Math.min(100, sv.health + c / HEAL); }
      if (sv.love < 22 && sv.cash > treat(sv) + 40) { sv.cash -= treat(sv); sv.treats++; sv.love += TREAT_LOVE; }
      sv.bull = sv.open.at(-1); const x = ride(w, { bull: sv.bull, seed: Math.floor(rand() * 1e6), grip: sv.grip, max: 45, cast: !!sv.cast });
      const o = settle(sv, { cause: x.cause === 'still on' ? 'dismount' : x.cause, t: x.t, cash: x.cash, qualified: x.t >= 8, wild: x.wild, impact: 4 + rand() * 4.5 }, { rand }); end = o.end; top = Math.max(top, sv.cash); all++; if (o.bad) wr++; if (o.scene) scenes[o.scene] = (scenes[o.scene] || 0) + 1;
      if (o.after < o.before) lose++; if (x.t >= 4 && !o.bad) { n4++; if (o.pay - o.bill - o.damage * HEAL < 0) lost4++; } const k = Math.min(12, Math.floor(x.t)); if (sv.bull === 'biscuit') (bySec[k] ||= []).push([o.pay, o.bill, o.damage]); if (o.toy) best[o.toy.id] = (best[o.toy.id] || 0) + 1;
    }
    ends[end || 'still going'] = (ends[end || 'still going'] || 0) + 1; len.push(sv.rides); peak.push(top);
  }
  const m = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  console.log(`${w}: rides per season ${m(len)}, most money ${m(peak)}, wrecks ${Math.round((wr / all) * 100)}%, scenes ${JSON.stringify(scenes)}, rides that lost money ${Math.round((lose / all) * 100)}%, endings ${JSON.stringify(ends)}, toys ${JSON.stringify(best)}`);
  if (Object.keys(bySec).length) console.log('   Biscuit by second [pay, doctor, health]: ' + Object.entries(bySec).map(([k, v]) => `${k}s ${v[0].map((_, i) => Math.round(v.reduce((a, x) => a + x[i], 0) / v.length)).join('/')}`).join('  '));
  assert.equal(lost4, 0, `${lost4} of ${n4} ordinary falls after 4 s lost money`);
}
// fixed rules
const go = (o, sv = fresh()) => settle(sv, { cause: 'side', t: 5, cash: 55, qualified: false, wild: 3, impact: 6, ...o }, { rand: () => 0.99 });
assert(go({}).after > 100, 'five seconds must pay'); assert(go({ t: 0.7, cash: 6, impact: 8 }).after < 100, 'thrown cold costs money');
assert(go({ cause: 'well', wild: 7, impact: 9.4, t: 3, cash: 31 }).bill > go({ t: 3, cash: 31 }).bill, 'a wreck costs more'); assert.equal(go({ cause: 'dismount' }).bill, 0);
assert.equal(toyFor('regret', GERALD.at).id, 'gerald'); assert.notEqual(toyFor('biscuit', 60).id, 'gerald'); assert.equal(toyFor('biscuit', 0.5), null); assert(nextToy('biscuit', 0).at === 1);
assert.equal(go({ t: 6 }, { ...fresh(), health: 1 }).end, 'died', 'no health means dead'); assert(go({ t: 1, cash: 5 }).bill > 2 * go({ t: 9, cash: 60 }).bill && go({ t: 1, cash: 5 }).damage > 2 * go({ t: 9, cash: 60 }).damage, 'early falls hurt more'); console.log('season checks passed');
