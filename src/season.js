// Everything between two rides: pay, doctor, toys, injuries, June's patience, and how a season ends. Pure rules, no drawing.
import { BULLS, clamp, lerp, wreck } from './sim.js';

// at = toy seconds needed (seconds on the bull x how mean he is). love = what June thinks of a first one.
export const TOYS = [
  { id: 'button', at: 1, name: 'a button', love: -4 },
  { id: 'sock', at: 2, name: 'a sock with eyes', love: -3 },
  { id: 'potato', at: 3.5, name: 'a potato in a hat', love: -1 },
  { id: 'duck', at: 5, name: 'a duck with no neck', love: 3 },
  { id: 'frog', at: 6.5, name: 'half a frog, eyewise', love: 5 },
  { id: 'pony', at: 8, name: 'Keith, a very small horse', love: 10 },
  { id: 'bear', at: 11, name: 'a bear that has seen things', love: 12 },
  { id: 'goose', at: 15, name: 'an angry goose', love: 14 },
  { id: 'llama', at: 20, name: 'a long llama', love: 18 },
];
export const GERALD = { id: 'gerald', at: 12, bull: 'regret', name: 'Gerald' }; // real seconds, on Grandpa's Regret only
export const START = { cash: 100, health: 100, owned: ['farmer'], outfit: 'farmer', bull: 'biscuit', grip: 'rope', open: ['biscuit'], rides: 0, love: 60, cast: 0, shelf: [], since: 9, wrecks: 0, treats: 0 };
export const HEAL = 0.6; // dollars per point of health
export const treat = (sv) => 20 * 2 ** (sv.treats || 0); // a corn dog for June, twice as dear every time
export const TREAT_LOVE = 12;

export const toyFor = (bull, t) => (bull === GERALD.bull && t >= GERALD.at ? GERALD : [...TOYS].reverse().find((x) => t * BULLS[bull].tier >= x.at) || null);
export const nextToy = (bull, t) => { const n = TOYS.find((x) => t * BULLS[bull].tier < x.at), at = n && n.at / BULLS[bull].tier; return bull === GERALD.bull && t < GERALD.at && (!n || at > GERALD.at) ? { name: GERALD.name, id: GERALD.id, at: GERALD.at } : n ? { name: n.name, id: n.id, at } : null; };
export const ladder = (bull) => { const l = TOYS.map((x) => ({ id: x.id, name: x.name, at: +(x.at / BULLS[bull].tier).toFixed(1) })); return bull === GERALD.bull ? [...l.filter((x) => x.at < GERALD.at), { id: GERALD.id, name: GERALD.name, at: GERALD.at }] : l; };

// sv is changed in place. over = { cause, t, cash, qualified, wild, impact }, armour from the outfit.
export function settle(sv, over, { armour = 0, rand = Math.random } = {}) {
  const def = BULLS[sv.bull], hurt = wreck(over, over.impact, def.power, armour), bad = hurt > 0.5, clean = over.cause === 'dismount';
  const pay = Math.round(over.cash), before = sv.cash;
  // thrown early he lands hard and cold. The nearer he got to a full ride, the more tired the bull, the softer the fall.
  const far = clamp(over.t / def.goal, 0, 1), soft = 1.5 - 1.15 * far, hard = lerp(0.7, 1.15, clamp((def.tier - 1) / 0.6, 0, 1));
  const damage = clean ? 0 : Math.round((bad ? 14 + hurt * 42 : 4 + hurt * 42) * soft * hard);
  let bill = clean ? 0 : Math.round((bad ? 20 + hurt * 95 : 8 + hurt * 85) * soft * def.fee);
  // four seconds and an ordinary fall is always a profit, plasters included. Even a wreck cannot eat a full ride.
  if (over.t >= 4 && !bad) bill = Math.min(bill, Math.max(0, Math.floor(pay * 0.75 - damage * HEAL))); else if (over.t >= 8) bill = Math.min(bill, Math.floor(pay * 0.8));
  sv.cash += pay - bill; sv.health = clamp(sv.health - damage, 0, 100); sv.rides++; sv.since++;
  let injury = null;
  if (sv.cast) { if (!--sv.cast) injury = 'The plaster came off.'; }
  else if (bad && sv.health > 0 && rand() < 0.55) { sv.cast = 3; injury = 'Broken arm. Three rides in plaster, no throwing it.'; }

  const toy = toyFor(sv.bull, over.t), rank = (id) => TOYS.findIndex((x) => x.id === id), top = Math.max(-1, ...sv.shelf.map(rank)), better = !!toy && toy.id !== 'gerald' && rank(toy.id) > top;
  if (toy && toy.id !== 'gerald') { sv.love += better ? toy.love : rank(toy.id) >= 5 ? -4 : -6; if (!sv.shelf.includes(toy.id)) sv.shelf.push(toy.id); } else if (!toy) sv.love -= 8;
  sv.love = clamp(sv.love, 0, 100);

  let news = '';
  const open = (id, text) => { if (!sv.open.includes(id)) { sv.open.push(id); news = text; } };
  if (over.t >= def.goal && sv.bull === 'biscuit') open('taxseason', 'Tax Season wants a word with you.');
  if (over.t >= def.goal && sv.bull === 'taxseason') open('regret', "Grandpa's Regret is awake. Gerald is watching.");

  let end = null;
  if (toy?.id === 'gerald') end = 'win';
  else if (sv.health <= 0) end = 'died'; // no health, no Wade
  else if (sv.cash < 0) end = 'broke';
  else if (sv.love <= 0) end = 'rival';

  // a short scene after the ride, never two rides in a row unless something new happened
  let scene = null;
  if (!end) { if (injury && sv.cast) scene = 'arm'; else if (better && (rank(toy.id) >= 3 || top < 0)) scene = 'prize'; else if ((bad && sv.since > 1) || sv.since > 4) scene = hurt > 0.62 && sv.wrecks ? 'hospital' : ['tooth', 'hat', 'stretcher'][sv.wrecks % 3], sv.wrecks++; if (scene) sv.since = 0; }
  return { pay, bill, damage, before, after: sv.cash, toy, better, news, injury, end, scene, bad, hurt };
}
