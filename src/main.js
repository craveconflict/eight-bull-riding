// The game: input, the ride, the camera, and what happens between rides. Rules live in sim.js and season.js, looks everywhere else.
import * as THREE from 'three';
import { createRide, advise, HINT, BULLS, GRIPS, LEVELS, TUNE, DT, clamp, lerp } from './sim.js';
import { settle, START, HEAL, TREAT_LOVE, treat, toyFor, nextToy, ladder, TOYS } from './season.js';
import { loadAll, Human, Bull, Rider, Ragdoll, OUTFITS, roam } from './actors.js';
import { buildArena, Dust } from './world.js';
import { Crowd, warmCrowd } from './crowd.js';
import { GateMan, Clown, Rail } from './staff.js';
import { playScene, bullHat } from './scenes.js';
import { audio } from './audio.js';
import { makeUI } from './ui.js';
import { makeDebug } from './debug.js';
import { makeFriends, betOf, BETS, ODDS, STAKES, FLIGHT } from './friends.js';
import { ready } from './materials.js';

const $ = (s) => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const SET = { master: 1, music: 0.6, fx: 1, voice: 1, difficulty: 'cowboy', shake: true, hints: true, slowmo: true, quality: 'auto', look: 1, invert: false, ...read('eight.settings') };
const game = { dbg: { speed: 1 }, save: { ...structuredClone(START), best: {}, hats: {}, seen: false, slow: false, ...read('eight.season') }, set: SET, mode: 'load', ride: null, paused: false };
const store = () => { if (!friends.watching) localStorage.setItem('eight.season', JSON.stringify(game.save)); // a watcher's own season is not touched
  localStorage.setItem('eight.settings', JSON.stringify(SET)); };
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'), calmMotion = matchMedia('(prefers-reduced-motion:reduce)');
const low = () => SET.quality === 'low' || (SET.quality === 'auto' && game.save.slow);

const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.NeutralToneMapping;
const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 600);
$('#view').addEventListener('webglcontextrestored', () => location.reload()); // the painted background is lost with the graphics card's memory
function size() { renderer.setPixelRatio(Math.min(devicePixelRatio, low() ? 1 : 1.5)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

// ---- input ----
const keys = {}, hit = {}; let orbit = 0, tilt = 0, dragged = -1e9;
const flush = () => { for (const k in hit) hit[k] = 0; };
const pressed = (c, within = 150) => { if (hit[c] && performance.now() - hit[c] < within) { hit[c] = 0; return true; } return false; };
addEventListener('keydown', (e) => {
  audio.unlock(); if (e.target.matches?.('#debug input,#debug select,#watch input')) { if (e.code === 'Enter') act.sit(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape') { if (!e.repeat) escape(); return; }
  if (ui.open || endUp) { if (ui.key(e.code)) return; } if (e.repeat) return;
  if (friends.watching) { const k = { KeyC: ['cheer'], Digit1: ['throw', 'hat'], Digit2: ['throw', 'rose'], Digit3: ['throw', 'boot'] }[e.code]; if (k) act[k[0]](k[1]); return; }
  keys[e.code] = true; hit[e.code] = performance.now();
});
addEventListener('keyup', (e) => (keys[e.code] = false)); addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (game.mode === 'ride' && !game.dbg.bot && !friends.watching) pause(true); });
addEventListener('pointerdown', () => audio.unlock());
addEventListener('pointermove', (e) => { if (e.buttons && !e.target.closest?.('button,input,.board')) { orbit -= e.movementX * 0.006 * SET.look; tilt = clamp(tilt + e.movementY * 0.004 * SET.look * (SET.invert ? -1 : 1), -0.35, 0.7); dragged = performance.now(); } });
function escape() { if (game.mode === 'load') return; if (ui.open === 'pause') { if (!ui.key('Escape')) pause(false); } else pause(true); }
let under = null; // the board that was open when the menu came up
function pause(on, tab) {
  if (friends.watching) { if (on) { under = ui.open; ui.pause(tab || 'menu', { mode: game.mode }); } else { ui.show(under); under = null; } return; } // a watcher's menu stops nothing
  if (on === game.paused) return; game.paused = on; audio.pause(on); friends.tell({ k: 'pause', on }); for (const k in keys) keys[k] = false; flush();
  if (on) { under = ui.open; ui.pause(tab || 'menu', { mode: game.mode, story: !!game.story }); } else { ui.show(under); under = null; }
}

// ---- interface ----
let endUp = null;
const act = {
  resume: () => pause(false), restart: () => { close(); game.startRide(); }, pen: () => { close(); if (game.story) hit.KeyX = performance.now(); else game.pen(); }, controls: () => pause(true, 'controls'), menu: () => (game.paused ? pause(false) : pause(true)),
  ride: () => game.startRide(), intro: () => { close(); game.scene('intro'); }, newgame: () => { close(); fresh(); game.pen(); }, card: () => next(), end: (i) => { const e = endUp; endUp = null; ui.endButtons([]); e?.[+i]?.(); },
  bull: (id) => { game.save.bull = id; penBull(); board(); }, grip: (id) => { game.save.grip = id; board(); },
  outfit: (id) => { const sv = game.save, o = OUTFITS[id]; if (!sv.owned.includes(id)) { if (sv.cash < o.price) return audio.play('back'); sv.cash -= o.price; sv.owned.push(id); audio.play('cash'); } sv.outfit = id; dress(); penMan(); man.play('Wave', { once: true }); setTimeout(() => game.mode === 'pen' && man.play('Idle_Neutral'), 1500); board(); },
  heal: () => game.heal(), treat: () => { const sv = game.save, c = treat(sv); if (sv.cash < c) return; sv.cash -= c; sv.treats++; sv.love = Math.min(100, sv.love + TREAT_LOVE); audio.play('cash'); june?.cheer?.(); board(); },
  host: () => friends.host(), shut: () => friends.shut(), copy: () => copyLink(), leave: () => { location.href = location.pathname; },
  sit: () => sitDown(), cheer: () => friends.send({ k: 'cheer' }), throw: (w) => friends.send({ k: 'throw', w }), stake: () => { seat.stake = STAKES[(STAKES.indexOf(seat.stake) + 1) % STAKES.length]; stands(); }, bet: (b) => friends.send({ k: 'bet', b: +b, a: seat.stake }),
  walk: () => game.scene('quit', { choice: 'keep' }), gift: () => game.scene('quit', { choice: 'gift' }),
};
const close = () => { game.paused = false; audio.pause(false); under = null; ui.show(null); };
const ui = makeUI($('#ui'), SET, { sound: (n) => audio.play(n), act: (n, v) => { audio.unlock(); act[n]?.(v); store(); }, settings: (k) => { audio.set(SET); if (k === 'quality') { game.save.slow = false; size(); stale = true; if (game.mode === 'pen') rebuild(); } store(); } });
game.ui = ui; game.act = act; game.audio = audio; Object.defineProperty(game, 'now', { get: () => ({ scene, arena, crowd, gateman, clown, june, bull, man, rag, cam, camera, renderer }) });
const say = (t, ms = 900, where) => ui.say(t, ms, where);

// ---- friends: this game rides and others watch it, or it watches somebody else's ----
const watchCode = (new URLSearchParams(location.search).get('watch') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), seat = { stage: 'join', stake: STAKES[0], name: read('eight.name').v || '', note: '' };
const season = () => { const { bull, outfit, grip, cast, cash, health, love, rides, hats, shelf, best, treats } = game.save; return { bull, outfit, grip, cast, cash, health, love, rides, hats, shelf, best, treats }; };
const friends = (game.friends = makeFriends({
  state: () => ({ k: game.mode === 'story' && game.tale ? 'story' : game.ride ? 'chute' : 'pen', sv: season(), level: SET.difficulty, on: !!game.ride && game.mode !== 'chute', ...game.tale }), ride: () => (game.mode === 'ride' || game.mode === 'fall' ? game.ride?.s : null), riding: () => game.mode === 'ride',
  cheer: () => { heat = Math.min(1, heat + 0.14); if (game.mode === 'ride') { const s = game.ride.s; s.hold = Math.min(1, s.hold + 0.035); } }, boot: (way) => setTimeout(() => { if (game.mode === 'ride') { game.ride.s.Bv += way * 0.45; bump(0.3); } }, FLIGHT * 1000), // a cheer is a little grip, a boot is a wobble
  changed: () => { if (ui.open === 'pen' || ui.open === 'pause') board(); }, play: heard, fx,
}));
const them = { cheer: 'cheers', hat: 'throws a hat', rose: 'throws a rose', boot: 'throws a boot', sit: 'takes a seat', left: 'has left' };
function fx(m) {
  const who = String(m.who || 'Somebody'); ui.feed(m.f === 'bet' ? `${who} bets ${money(m.a)} on ${BETS[m.b]?.[1]}` : `${who} ${them[m.f] || 'is here'}`);
  if (m.f === 'cheer') { heat = Math.min(1, heat + 0.14); audio.play('cheer', { gain: 0.45 }); } if (!['hat', 'rose', 'boot'].includes(m.f) || !scene || game.story || game.mode === 'load') return;
  const s = game.ride?.s, at = s ? [s.x, s.y, s.z] : [idle.x, 1, idle.z], r = (n) => ((m.seed * 9301 + n * 49297) % 233280) / 233280, near = arena.seats.filter((c) => Math.hypot(c.x - at[0], c.z - at[2]) < 24), from = (near.length ? near : arena.seats)[Math.floor(r(1) * (near.length || arena.seats.length))], hit = m.f === 'boot' && s;
  friends.fling(scene, m.f, [from.x, from.y + 0.9, from.z], hit ? [at[0] + (s.seatVel[0] || 0) * FLIGHT, 1.7, at[2] + (s.seatVel[2] || 0) * FLIGHT] : [at[0] + (r(2) - 0.5) * 4, 0.1, at[2] + (r(3) - 0.5) * 4]); audio.play('whoosh', { gain: 0.35 }); if (hit) audio.play('thud', { gain: 0.5, delay: FLIGHT });
}
const stands = () => friends.watching && ui.watch({ ...seat, bets: BETS.map(([, name], i) => ({ name, odds: ODDS[game.save.bull][i] })), riding: game.mode === 'ride', bull: BULLS[game.save.bull].name });
function heard(m) { // the rider's news, on a watcher's screen
  if (m.sv) Object.assign(game.save, structuredClone(START), { best: {}, hats: {} }, m.sv);
  if (m.k === 'pen') { seat.note = 'Wade is choosing a bull.'; game.pen(); }
  else if (m.k === 'chute') { seat.note = ''; game.startRide({ level: m.level }); if (m.on) { game.mode = 'ride'; game.tick = 99; gateman.open(); audio.music('ride'); cam.snap = true; } }
  else if (m.k === 'gate') openGate(); else if (m.k === 'ev') game.ride?.s.events.push(...m.l);
  else if (m.k === 'card' && game.over) { game.over.settled = true; result = { bad: m.bad }; game.save.health = m.health; if (m.dead && rag) rag.dead = true; const mine = m.pays.filter(([n]) => n === seat.name), won = mine.reduce((a, [, v]) => a + v, 0); seat.note = `${m.dead ? 'He is dead.' : `${m.t.toFixed(1)} seconds.`} ${mine.length ? (won > 0 ? `You won ${money(won)}!` : `You lost ${money(-won)}.${mine.length > 1 ? ' The clown lends you some.' : ''}`) : m.toy ? `He won ${m.toy}.` : ''}`; audio.play(won > 0 ? 'cash' : 'stamp'); if (m.dead) tell('dead'); }
  else if (m.k === 'story') { seat.note = ''; game.scene(m.name, m.extra); } else if (m.k === 'fx') return fx(m); else if (m.k === 'pause') { if (m.on) say('Wade needs a minute', 0); else say(''); return; }
  else if (m.k === 'you') Object.assign(seat, { name: m.name, cash: m.cash, bet: m.bet, boots: m.boots, open: m.open }); else if (m.k === 'people') seat.people = m.l; else if (m.k === 'shut' || m.k === 'full') { seat.stage = m.k; game.stop?.(); ui.hud(false); }
  stands();
}
async function sitDown() { // the first click also wakes the sound up
  const name = (document.querySelector('#watch input')?.value || '').trim().slice(0, 14); audio.unlock(); if (seat.stage === 'busy') return; seat.stage = 'busy'; seat.name = name; localStorage.setItem('eight.name', JSON.stringify({ v: name })); ui.watch(seat);
  try { await friends.watch(watchCode); seat.stage = 'seat'; friends.send({ k: 'name', v: name || 'Friend' }); stands(); } catch (e) { seat.stage = 'nobody'; ui.watch(seat); }
}
async function copyLink() { const { link } = friends.view; try { await navigator.clipboard.writeText(link); ui.feed('Link copied'); } catch { getSelection().selectAllChildren(document.querySelector('#link')); ui.feed('Press Cmd or Ctrl and C'); } }

function board() {
  if (friends.watching) return; const sv = game.save, lv = LEVELS[SET.difficulty], b = BULLS[sv.bull], g = GRIPS[sv.grip], missing = 100 - sv.health, top = TOYS[Math.max(-1, ...sv.shelf.map((id) => TOYS.findIndex((x) => x.id === id))) + 1];
  store();
  ui.pen({ cash: sv.cash, health: sv.health, rides: sv.rides, love: sv.love, cast: sv.cast,
    bulls: Object.entries(BULLS).map(([id, x], i, all) => ({ id, name: x.name, blurb: x.blurb, pay: `from ${money(x.rate * lv.pay)} a second`, open: sv.open.includes(id), sel: sv.bull === id, best: sv.best[id] || 0, lock: i ? `Stay on ${all[i - 1][1].name} for ${all[i - 1][1].goal} seconds first.` : '' })),
    grips: Object.entries(GRIPS).map(([id, x]) => ({ id, name: x.name, pay: x.pay, perk: x.perk, sel: sv.grip === id })),
    outfits: Object.entries(OUTFITS).map(([id, x]) => ({ id, name: x.name, price: x.price, note: x.note, owned: sv.owned.includes(id), sel: sv.outfit === id, afford: sv.cash >= x.price })),
    shelf: TOYS.filter((x) => sv.shelf.includes(x.id)).map(({ id, name }) => ({ id, name })), ladder: ladder(sv.bull),
    next: top ? `Next toy she has not got: ${top.name}, about ${Math.ceil(top.at / b.tier)} second${top.at / b.tier > 1 ? 's' : ''} on ${b.name}.` : 'She has every toy but one.',
    goal: "Gerald: 12 seconds on Grandpa's Regret.", healCost: missing ? Math.min(Math.ceil(missing * HEAL), sv.cash) : 0, treat: { cost: treat(sv), afford: sv.cash >= treat(sv) }, earn: b.rate * g.pay * lv.pay * (OUTFITS[sv.outfit].mod.pay || 1), friends: friends.view });
}

// ---- the arena, built once and reused for every ride ----
let scene, arena, dust, crowd, gateman, clown, june, bull, man, rider, rag, stale = false, acc = 0, slow = 1, hits = 0, cash = 0, forces, wince = 0, heat = 0;
const cam = { side: 0, room: 0, yaw: 0, pos: V(), look: V(), shake: 0, kick: V(), fov: 44, off: 0, snap: true };
function buildRideScene() {
  const quality = low() ? 'low' : 'high'; scene = new THREE.Scene(); arena = buildArena(scene, { quality }); dust = new Dust(scene);
  crowd = new Crowd(scene, arena.seats, { quality, spots: [arena.boothSpot].filter(Boolean) }); gateman = new GateMan(scene, arena); clown = new Clown(scene, arena); june = new Rail(scene, arena);
  forces = [0, 1].map((i) => { const a = new THREE.ArrowHelper(V(1, 0, 0), V(), 1, i ? '#3e5c76' : '#a63d2f', 0.18, 0.12); a.visible = false; scene.add(a); return a; }); stale = false;
}
function rebuild() { const old = scene; bull?.dispose(); man?.dispose(); bull = man = null; [crowd, gateman, clown, june].forEach((x) => x?.dispose?.()); arena?.dispose?.(); old?.clear(); buildRideScene(); if (game.mode === 'pen') { penBull(); dress(); penMan(); } }
function dress() { if (man) man.dispose(); man = new Human(game.save.outfit, { cast: !!game.save.cast }); scene.add(man.root); rider = new Rider(man); }
const penMan = () => { man.stand(MAN.x, MAN.z, 0.05); man.play('Idle_Neutral'); };
let idle; const PEN = { x0: -4.7, x1: -1.7, z0: -4.6, z1: 0.3 }, MAN = { x: -1.6, z: 2.9, r: 1.6 };
function penBull() { if (bull) bull.dispose(); bull = new Bull(game.save.bull).addTo(scene); listen(bull); crown(); idle = { x: -3.1, y: 0.95, z: -2.2, psi: -1.95, pitch: 0, roll: 0, phase: 0, headYaw: 0, gait: 'stand', stride: 0, speed: 0, move: { kick: 0.02, name: 'stall' }, save: 0 }; arena.setSign?.(game.save.bull); }
const listen = (b) => { b.onSnort = () => audio.play('snort', { gain: 0.5 }); };

game.startRide = (o = {}) => {
  const sv = game.save, watching = friends.watching; if (o.bull) sv.bull = o.bull; if (stale) rebuild(); game.stop?.(); ui.show(null); ui.cine(false); ui.title(''); ui.line(''); ui.fade(false);
  if (bull) bull.dispose(); bull = new Bull(sv.bull).addTo(scene); listen(bull); crown(); dress(); rag = null; slow = 1; acc = hits = cash = 0; orbit = tilt = 0; heat = 0.2;
  game.ride = createRide({ bull: sv.bull, seed: o.seed || (Math.random() * 1e9) | 0, grip: sv.grip, level: o.level in LEVELS ? o.level : SET.difficulty, mods: OUTFITS[sv.outfit].mod, cast: !!sv.cast });
  arena.setSign?.(sv.bull); arena.gate.set(0); gateman.reset(); clown.reset(); june.reset(); Object.assign(cam, { yaw: 0, off: Math.PI - 0.5, snap: true }); game.mode = 'chute'; game.over = null; ui.hud(true); say(watching ? '' : sv.rides ? 'Space to nod' : 'Press Space to nod at the gate man', 0, 'low'); friends.tell({ k: 'chute', sv: season(), level: SET.difficulty }); if (!watching) friends.round(sv.bull, true); audio.bark('gate'); audio.music('ride-wait'); audio.ambience('arena'); tell('ready'); flush();
};
function openGate() { game.botWait = 0; game.mode = 'gate'; gateT = 0; cam.snap = true; gateman.open(); say(friends.watching ? '' : 'Lean in! Hold W', 900); audio.bark('nod'); audio.play('latch'); audio.play('gate', { delay: 0.12 }); audio.play('snort'); friends.tell({ k: 'gate' }); if (!friends.watching) friends.round(game.save.bull, false); else stands(); }
const tell = (kind) => { const t = audio.announce?.(kind, { bull: BULLS[game.save.bull].name, t: game.ride?.s.t || 0, score: game.ride?.score() }); if (t) ui.toast(t); };

function input() {
  const s = game.ride.s;
  if (game.dbg.bot) { const a = advise(s), k = (v) => (Math.abs(v) < 0.1 ? 0 : Math.sign(v)); return { f: k(a.f), s: k(a.r), hop: s.t > 1 && pressed('Space') }; }
  const K = (a, b) => (keys[a] || keys[b] ? 1 : 0);
  const sd = K('KeyD', 'ArrowRight') - K('KeyA', 'ArrowLeft'), hold = keys.ShiftLeft || keys.ShiftRight; // Shift clamps down, and throws the free arm the way he is leaning
  return { f: K('KeyW', 'ArrowUp') - K('KeyS', 'ArrowDown'), s: sd, arm: hold ? sd : 0, squeeze: hold, hop: s.t > 1 && pressed('Space') };
}
const side = (x, z) => clamp(V(x, 0, z).sub(camera.position).normalize().dot(V(1, 0, 0).applyQuaternion(camera.quaternion)), -1, 1) * 0.7;
function events(s) {
  if (friends.hosting && s.events.length) { friends.now(s); friends.tell({ k: 'ev', l: s.events.map((e) => ({ ...e })) }); }
  for (const e of s.events.splice(0)) {
    if (e.type === 'land') { const front = e.who === 'front', pw = clamp(s.move.kick / 0.6, 0.25, 1.4); for (const k of ['L', 'R']) { const p = bull.legs[(front ? 'F' : 'H') + k].pos; dust.puff(p, Math.round(4 + pw * 6), pw); dust.print?.(p.x, p.z, s.psi); } audio.play('hoof', { gain: 0.35 + pw * 0.5, rate: front ? 1 : 0.85, pan: side(s.x, s.z) }); if (front) { bump(0.12 * pw); if (pw > 0.5) audio.play('land', { gain: pw * 0.5, pan: side(s.x, s.z) }); if (pw > 0.8 && Math.random() < 0.5) audio.play('grunt', { gain: 0.6, pan: side(s.x, s.z) }); } }
    if (e.type === 'kick') { cam.kick.y += 0.05 * e.power; if (e.power > 0.5) audio.play('kick', { gain: 0.4 }); }
    if (e.type === 'arm') audio.play('whoosh', { gain: 0.5 });
    if (e.type === 'cocky') { say(s.shows > 1 ? 'Double pay!' : 'Showing off! Double pay', 1300); tell('cocky'); audio.bark('cocky'); heat = Math.max(heat, 0.85); }
    if (e.type === 'save') { say(e.left ? 'Caught it!' : 'Caught it! Last one', 900); audio.play('save'); audio.bark('save'); audio.play('gasp', { gain: 0.7 }); wince = 0.7; bump(0.3); }
    if (e.type === 'buzzer') { say('8 seconds! Stay on for more, or Space to hop off', 2200); audio.play('buzzer'); audio.play('roar'); heat = 1; bump(0.45); tell('eight'); audio.bark('eight'); setTimeout(() => game.mode === 'ride' && audio.bark('june-yay'), 2600); }
    if (e.type === 'over') thrown(e.cause);
  }
  const n = Math.floor(s.t); if (n !== game.tick) { game.tick = n; if (n === 4) tell('four'); if (n === 15) tell('long'); }
}
const bump = (v) => { if (SET.shake && !calmMotion.matches) cam.shake = Math.max(cam.shake, v); };
const CAUSE = { front: 'Over the front', back: 'Left behind', well: 'Down in the well', outside: 'Flung off the outside', side: 'Off the side', hand: 'Your hand opened', dismount: 'Clean hop off', bailed: 'Bailed out early' };
function thrown(cause) {
  const s = game.ride.s, f = V(Math.cos(s.psi), 0, -Math.sin(s.psi)), r = V(Math.sin(s.psi), 0, Math.cos(s.psi)), v = V(...s.seatVel).clampLength(0, 5.5), sd = Math.sign(s.B || s.slide || 1), jump = cause === 'dismount' || cause === 'bailed'; let w;
  // he leaves with the speed he really had, plus the last shove of the back under him
  if (cause === 'front') { v.addScaledVector(f, 2.2).y += 2.4; w = r.clone().multiplyScalar(-2.6); }
  else if (cause === 'back') { v.addScaledVector(f, -2).y += 2.3; w = r.clone().multiplyScalar(2.2); }
  else if (jump) { v.multiplyScalar(0.35).addScaledVector(r, 2.3).y = 2.7; w = f.clone().multiplyScalar(0.3); }
  else { v.addScaledVector(r, sd * 2.4).y += cause === 'well' ? 0.8 : 1.8; w = f.clone().multiplyScalar(sd * 1.8); }
  rag = new Ragdoll(man, v, w, rider.j, { cause }); game.mode = 'fall'; game.over = { cause, t: s.t, cash: s.cash, wild: s.wild, score: game.ride.score(), qualified: s.qualified, wait: 0, cycle: s.cycle };
  slow = jump || !SET.slowmo ? 1 : 0.4; bump(0.35); say(CAUSE[cause], 1500); heat = s.qualified ? 1 : jump ? 0.7 : 0.5; wince = jump ? 0 : 1; audio.music(null); audio.play(jump && s.qualified ? 'cheer' : 'gasp'); if (!jump) audio.bark('fall'); tell(s.t > (game.save.best[game.save.bull] || 1e9) ? 'record' : 'thrown');
}
// the falling body cannot pass through the bull or the fence
function solids(p, r) {
  const R0 = Math.hypot(p.x, p.z); if (R0 > 12.6 && p.y < 1.7) { p.x *= 12.6 / R0; p.z *= 12.6 / R0; }
  if (!bull) return; const F = bull.F.chest, q = V().copy(p).sub(F.p).applyQuaternion(F.q.clone().invert()), z = clamp(q.z, -0.75, 0.75), d = Math.hypot(q.x, q.y, q.z - z), R = 0.36 + r * 0.5;
  if (d < R && d > 1e-4) { q.x *= R / d; q.y *= R / d; q.z = z + (q.z - z) * R / d; p.copy(q.applyQuaternion(F.q).add(F.p)); }
}
let result;
function finishRide() {
  if (friends.watching) return; const o = game.over, sv = game.save, def = BULLS[sv.bull], was = sv.best[sv.bull] || 0, outfit = OUTFITS[sv.outfit].mod.armour || 0; o.settled = true; o.impact = rag.impact;
  result = settle(sv, o, { armour: outfit }); const x = result, record = o.t > was, dead = x.end === 'died'; if (dead) { rag.dead = true; heat = 0; tell('dead'); } else { audio.bark('land'); if (o.cause !== 'dismount') setTimeout(() => game.mode === 'fall' && audio.bark('june-fall'), 1600); } if (record) sv.best[sv.bull] = +o.t.toFixed(1); store();
  const pays = friends.hosting ? friends.pay(o.t) : []; friends.tell({ k: 'card', t: o.t, bad: x.bad, dead, health: sv.health, toy: x.toy?.name, pays }); pays.forEach(([n, v]) => v && ui.feed(`${n} ${v > 0 ? 'wins' : 'loses'} ${money(Math.abs(v))}`));
  audio.play('stamp'); setTimeout(() => audio.play(x.after > x.before ? 'cash' : 'coin'), 450); ui.hud(false); ui.show('card');
  ui.card({ title: dead ? 'He is dead' : o.qualified ? o.score.toFixed(1) + ' points' : CAUSE[o.cause], sub: dead ? `${def.name} did not mean it. ${def.name} meant it.` : o.qualified ? `on ${def.name}. ${CAUSE[o.cause]}.` : x.bad ? `${def.name} did not mean it. ${def.name} meant it.` : `${def.name} says better luck next time.`, seconds: o.t, ladder: ladder(sv.bull), pay: x.pay, bill: x.bill, damage: x.damage, health: sv.health, cash: x.after, cashBefore: x.before, love: sv.love, toy: x.toy && { id: x.toy.id, name: x.toy.name }, toyBetter: x.better || x.toy?.id === 'gerald', news: x.news, injury: x.injury, best: record, bad: x.bad, clean: o.cause === 'dismount', button: x.end || x.scene ? 'Continue' : 'Back to the pen' }); flush();
  const left = document.querySelector('#card')?.getBoundingClientRect().left / innerWidth || 0; cam.room = left > 0.25 ? 0.5 - left / 2 : 0; // how far to slide the picture so he lies in the middle of what is left
}
function next() { const x = result; result = null; ui.show(null); if (!x) return game.pen(); const toy = x.toy; if (x.end) return game.scene(x.end, { toy: toy?.id, toyName: toy?.name }); if (x.scene) return game.scene(x.scene, { toy: toy?.id, toyName: toy?.name }); game.pen(); }

game.pen = () => {
  cam.side = 0; camera.clearViewOffset();
  game.stop?.(); if (stale) rebuild(); endUp = null; ui.endButtons([]); ui.fade(false); ui.cine(false); ui.title(''); ui.line(''); ui.hud(false); say(''); game.mode = 'pen'; game.ride = null; rag = null; heat = 0.15;
  penBull(); dress(); penMan(); arena.gate.set(0); gateman.reset(); clown.reset(); june.reset(); audio.music('menu'); audio.ambience('arena'); game.tale = null; if (friends.watching) { ui.show(null); return stands(); } friends.tell({ k: 'pen', sv: season() }); friends.round(game.save.bull, true); ui.show('pen'); board(); flush();
};
game.heal = (free) => { const sv = game.save; if (free) sv.health = 100; else { const c = Math.min(Math.ceil((100 - sv.health) * HEAL), sv.cash); if (!c) return; sv.cash -= c; sv.health = Math.min(100, Math.round(sv.health + c / HEAL)); audio.play('tape'); } store(); if (game.mode === 'pen') board(); };
game.give = (n) => { game.save.cash += n; if (game.mode === 'pen') board(); }; game.unlockAll = () => { game.save.open = Object.keys(BULLS); game.save.owned = Object.keys(OUTFITS); if (game.mode === 'pen') board(); };
// a new season is a new man: cash, clothes, bulls and toys all go. Only the best times stay.
const fresh = () => { Object.assign(game.save, structuredClone(START)); store(); };
// whoever loses, loses his hat to the bull that did it. That bull wears it from then on, next season too.
const crown = () => { const h = game.save.hats[game.save.bull]; if (h && bull.wear) bull.wear(bullHat(h)); };
const ENDINGS = ['died', 'rival', 'broke', 'quit', 'win'];

// ---- story ----
const MUSIC = { intro: 'intro', win: 'win' };
game.scene = async (name, extra = {}) => {
  game.tale = { name, extra }; friends.tell({ k: 'story', name, extra, sv: season() });
  cam.side = 0; camera.clearViewOffset(); game.stop?.(); ui.show(null); ui.hud(false); say(''); ui.endButtons([]); endUp = null; ui.fade(true); game.mode = 'story'; audio.music(MUSIC[name] || null); audio.ambience(null); await new Promise((r) => setTimeout(r, 330)); if (game.mode !== 'story') return;
  ui.cine(true); flush(); const sv = game.save, lastToy = [...TOYS].reverse().find((x) => sv.shelf.includes(x.id)) || null;
  const facts = { cash: sv.cash, rides: sv.rides, outfit: sv.outfit, best: Math.max(0, ...Object.values(sv.best)), bull: BULLS[sv.bull].name, bullId: sv.bull, cast: !!sv.cast, love: sv.love, treats: sv.treats, lastToy: lastToy?.id || null, lastToyName: lastToy?.name || null, seconds: game.over?.t || 0, ...extra };
  const run = playScene(name, { camera, renderer, facts, money, audio, ui: { fade: ui.fade, line: ui.line, title: ui.title }, pressed: (c, w) => !friends.watching && pressed(c === 'Escape' ? 'KeyX' : c, w), peek, reduced: calmMotion.matches, quality: low() ? 'low' : 'high' });
  game.story = run; game.stop = () => { run.dispose(); game.story = null; game.stop = null; audio.hush(); ui.line(''); ui.title(''); ui.endButtons([]); endUp = null; ui.cine(false); };
  await run.done; if (game.story !== run || friends.watching) return; // a watcher waits for what the rider does next
  if (name === 'intro') { sv.seen = true; return game.pen(); } if (!ENDINGS.includes(name)) { if (name === 'hat') sv.hats[sv.bull] = sv.outfit; return game.pen(); }
  if (name !== 'win') sv.hats[sv.bull] = sv.outfit; store(); const again = () => { fresh(); game.pen(); }; ui.line('');
  if (name === 'win') { ui.endButtons([{ label: 'Keep riding' }, { label: 'New game', alt: true }]); endUp = [() => game.pen(), again]; } else { ui.endButtons([{ label: 'New game' }]); endUp = [again]; }
};

// ---- camera: over the left shoulder, turning with the bull ----
function rideCam(dt, s) {
  const falling = !!rag, narrow = innerWidth < innerHeight, focus = falling ? man.points.pelvis.clone().lerp(V(s.x, 1, s.z), 0.25 * clamp(1.4 - rag.t, 0, 1)) : V(s.x, 1.25 + (s.y - 0.95) * 0.35, s.z);
  if (!falling) { const d = Math.atan2(Math.sin(s.psi - cam.yaw), Math.cos(s.psi - cam.yaw)); cam.yaw += d * (1 - Math.exp(-dt / (calmMotion.matches ? 0.6 : 0.24))); }
  if (performance.now() - dragged > 2500 && !game.dbg.freeCam && !falling) { orbit *= Math.exp(-dt * 1.4); tilt *= Math.exp(-dt * 1.4); }
  // a fall is watched from the side, square to the line between him and the bull, so the bull is never in the way
  if (falling && !game.over.settled) { const p = man.points.pelvis, dx = p.x - s.x, dz = p.z - s.z, now = cam.yaw + cam.off; if (Math.hypot(dx, dz) > 0.5) { const sq = Math.atan2(-dz, dx), d = [1, -1].map((k) => { const t = sq + k * 1.25; return Math.atan2(Math.sin(t - now), Math.cos(t - now)); }); cam.pick ??= Math.abs(d[0]) < Math.abs(d[1]) ? 0 : 1; cam.yaw += d[cam.pick] * (1 - Math.exp(-dt * 5)); } } else if (!falling) cam.pick = undefined;
  const a = cam.yaw + cam.off + orbit, dist = (falling ? 5.4 : 6.1) * (narrow ? 1.35 : 1), h = (falling ? 1.7 : 2.35) + tilt * 4, want = V(focus.x + Math.cos(a) * dist, Math.max(0.5, focus.y - 1.25 + h), focus.z - Math.sin(a) * dist);
  const R = Math.hypot(want.x, want.z); if (R > 12) { want.x *= 12 / R; want.z *= 12 / R; want.y += Math.min(1.2, (R - 12) * 0.25); }
  if (want.x < -6.2) { want.x = -6.2; if (Math.abs(want.z) < 2) want.z = 2 * (Math.sign(want.z) || 1); }
  if (game.mode === 'chute') { want.set(narrow ? -3.9 : -4.7, 2.1 + tilt, 1.45 + Math.sin(orbit)); focus.set(-9.3, 1.6, -0.05); } // his face while he waits
  if (falling && focus.x < -4.4 && Math.abs(focus.z) < 5) want.set(focus.x + 4.6, 2.1 + tilt, focus.z + (focus.z < 0 ? -2.4 : 2.4)); // thrown by the gate: look back at it from the arena
  // the nod cuts to behind his shoulder, so left on the keys is left on the screen from the first jump, then the camera follows him out of the gate
  if (game.mode === 'gate' || (game.mode === 'ride' && s.t < 1.7)) { const k = game.mode === 'gate' ? 0 : clamp(s.t / 1.7, 0, 1) ** 2 * (3 - 2 * clamp(s.t / 1.7, 0, 1)); want.lerpVectors(V(-11.85, 2.8, -1.65), want, k); focus.lerpVectors(V(-7.2, 1.3, 0), focus, Math.min(1, k + s.t * 0.6)); }
  const k = cam.snap ? 1 : 1 - Math.exp(-dt * (game.mode === 'ride' && s.t < 1.4 ? 3.2 : 8)); cam.pos.lerp(want, k); cam.look.lerp(focus, cam.snap ? 1 : 1 - Math.exp(-dt * 11)); cam.snap = false;
  cam.shake = Math.max(0, cam.shake - dt * 1.5); cam.kick.multiplyScalar(Math.exp(-9 * dt)); const q = cam.shake * cam.shake, t = performance.now() / 1000;
  camera.position.copy(cam.pos).add(cam.kick).add(V(Math.sin(t * 47) * q * 0.3, Math.sin(t * 53 + 1) * q * 0.3, Math.sin(t * 41 + 2) * q * 0.3)); camera.lookAt(cam.look);
  // the score card covers the right side, so slide the picture over and keep him in view
  cam.side += ((ui.open === 'card' ? cam.room : 0) - cam.side) * (1 - Math.exp(-dt * 5)); if (cam.side > 0.002) camera.setViewOffset(innerWidth, innerHeight, innerWidth * cam.side, 0, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
  const f = narrow ? 56 : 44 + (falling ? -4 : clamp(Math.abs(s.omega) * 1.2, 0, 5)); cam.fov += (f - cam.fov) * (1 - Math.exp(-dt * 4)); if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}
const HUD = { want: {}, down: {} };
function hud(s) {
  const on = game.mode === 'ride', a = advise(s), lunge = game.mode === 'gate' || (on && s.t < 0.3), // the first leap always throws him back, so W is lit before it comes
     sv = game.save, g = GRIPS[s.grip], w = HUD.want, d = HUD.down; cash += (s.cash - cash) * 0.2;
  w.W = lunge || (on && a.f > HINT); w.S = !lunge && on && a.f < -HINT; w.D = !lunge && on && a.r > HINT; w.A = !lunge && on && a.r < -HINT; w.Shift = on && s.hold > 0.35 && (s.cocky > 0.5 || s.balance < 0.4); d.Shift = keys.ShiftLeft || keys.ShiftRight; d.W = keys.KeyW || keys.ArrowUp; d.S = keys.KeyS || keys.ArrowDown; d.A = keys.KeyA || keys.ArrowLeft; d.D = keys.KeyD || keys.ArrowRight;
  const soon = (1 - s.phase) * s.move.T < 0.34 ? s.next.spin : 0, turning = on && Math.abs(soon) > 1.2 && Math.abs(soon - s.move.spin) > 1.2;
  ui.hudUpdate(Object.assign(HUD, { t: s.t, qualified: s.qualified, cash: sv.cash, riding: cash, grip: { name: g.name, pay: g.pay }, hold: s.hold, loose: s.loose, health: sv.health, lean: [s.B, s.A], balance: s.balance, safe: 0.55, fall: TUNE.fallAngle, turn: turning ? -Math.sign(soon) : 0, nextToy: nextToy(s.bull, s.t), toyNow: toyFor(s.bull, s.t), bull: BULLS[s.bull].name, outfit: OUTFITS[sv.outfit].name, saves: s.saves, cocky: s.cocky, shift: s.squeeze, hints: SET.hints, cast: !!sv.cast }));
}

// ---- loop: physics always runs at 120 steps a second, drawing at whatever the screen does ----
game.peek = null; // [x,y,z, lookX,lookY,lookZ, fov] parks the camera for a close look
export const peek = (c) => { const k = game.peek; if (!k) return; c.position.set(k[0], k[1], k[2]); c.lookAt(k[3], k[4], k[5]); c.fov = k[6] || 30; c.updateProjectionMatrix(); };
let last = performance.now(), slowFrames = 0, gateT = 0; const STILL = { bull: { x: 0, z: 0 }, fallen: null, riding: false }, RAILV = { balance: 1, qualified: false, fallen: false, look: V() }, MOODV = { hype: 0, eye: V(), wince: 0 };
function people(dt, x, z) { // everyone who is not on the bull
  STILL.bull.x = x; STILL.bull.z = z; STILL.riding = game.mode === 'ride'; STILL.fallen = rag && !(game.over.up > 2) ? man.points.pelvis : null; const s = game.ride?.s;
  RAILV.balance = s && !rag ? s.balance : 1; RAILV.qualified = !!s?.qualified && !(rag && game.over.cause !== 'dismount'); RAILV.fallen = !!rag && game.over.cause !== 'dismount'; RAILV.look.set(x, 1.4, z); MOODV.eye.set(x, 1.2, z);
  const calm = game.mode === 'pen' ? 0.15 : 0.28; heat = Math.max(calm, heat + dt * (s && !rag && s.t > 5.5 && s.t < 8 ? 0.16 : -0.09)); wince = Math.max(0, wince - dt * 0.8); MOODV.hype = heat; MOODV.cocky = s && !rag ? s.cocky : 0; MOODV.wince = wince; arena.hype.value = heat; audio.crowd(heat);
  crowd.update(dt, MOODV); gateman.tick(dt, MOODV.eye); clown.tick(dt, STILL); june.tick(dt, RAILV);
}
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(0.05, (now - last) / 1000); last = now; const real = dt;
  if (game.dbg.pause) { if (!game.dbg.step) dt = 0; else { dt = 1 / 60; game.dbg.step = 0; } } if (game.paused) dt = 0; dt *= game.dbg.speed;
  if (friends.watching) friends.play(real); friends.fly(dt);
  if (game.story) { if (dt > 0) game.story.frame(dt); }
  else if (scene && game.mode !== 'load' && game.mode !== 'story') {
    slow += (1 - slow) * (1 - Math.exp(-real * 1.7)); const d = dt * (rag ? slow : 1); arena.time.value += dt; if (dt > 0) dust.update(d);
    if (game.mode === 'pen') {
      if (dt > 0) { roam(idle, dt, { box: PEN, avoid: [MAN] }); bull.update(idle, dt); man.tick(dt); man.lookAt(bull.head.p, 0.6); people(dt, idle.x, idle.z); audio.ride(null, dt, { hype: heat }); }
      const w = innerWidth < 900 ? 0 : 1.15, t = now / 4000; arena.sun.follow(V(-4, 0, 0)); camera.fov = innerWidth < innerHeight ? 52 : 40; camera.updateProjectionMatrix(); camera.position.set(-1.2 + Math.sin(t) * 0.12, 1.75, 7.4); camera.lookAt(-4.2 - w * 1.2, 1.15, 0);
    } else if (game.ride) {
      const s = game.ride.s;
      if (game.mode === 'chute' || game.mode === 'gate') {
        s.headYaw = Math.sin(now / 500) * 0.2; if (dt > 0) { bull.update({ ...s, gait: 'stand', speed: 0, phase: 0, move: { ...s.move, kick: 0.02 }, y: 0.95 + Math.abs(Math.sin(now / 260)) * 0.015 }, dt); rider.update(s, bull, dt); people(dt, s.x, s.z); audio.ride(s, dt, { hype: heat, wait: true }); }
        if (game.mode === 'chute' && dt > 0 && !friends.watching && (pressed('Space', 2000) || (game.dbg.bot && (game.botWait = (game.botWait || 0) + real) > 1.2))) openGate();
        if (game.mode === 'gate' && (gateT += dt) > 0.75) { game.mode = 'ride'; heat = 0.65; s.headYaw = 0; game.tick = 0; audio.music('ride'); tell('gate'); }
      } else {
        if (friends.watching) acc = 0; acc += friends.watching ? 0 : d; while (acc >= DT) { acc -= DT;
          if (game.mode === 'ride') { const god = game.dbg.god; if (game.dbg.skipTo && s.t < game.dbg.skipTo) s.t = game.dbg.skipTo; game.dbg.skipTo = 0; if (god) { s.hold = Math.max(s.hold, 0.5); s.A = clamp(s.A, -0.8, 0.8); s.B = clamp(s.B, -0.8, 0.8); s.slide = clamp(s.slide, -0.3, 0.3); } game.ride.step(input()); }
          else if (s.cycle < game.over.cycle + 3) game.ride.after(DT, man.points.pelvis.x, man.points.pelvis.z); }
        friends.tick(s); if (rag && !friends.watching && s.cycle >= game.over.cycle + 3 && d > 0) roam(s, d, { avoid: [{ x: man.points.pelvis.x, z: man.points.pelvis.z, r: 2.2 }], target: STILL.fallen && rag.t < 7 ? clown.pos : null }); // the clown draws him away
        if (d > 0) bull.update(s, d);
        if (rag) { if (d > 0 && !game.over.up) { rag.update(d, solids); for (; hits < rag.hits.length; hits++) { const [n, p, v] = rag.hits[hits]; if (v > 2) { dust.puff(p, 8, clamp(v / 6, 0.3, 1.2)); bump(clamp(v / 13, 0, 0.5)); if (/pelvis|neck|head|shoulder/.test(n)) { audio.play('thud', { gain: clamp(v / 8, 0.2, 1), pan: side(p.x, p.z) }); if (v > 7.5) audio.play('crack', { gain: 0.5 }); } } } }
          if (!game.over.settled && (rag.still > 0.35 || rag.t > 4)) finishRide(); if (game.over.settled) getUp(d); }
        else if (d > 0) rider.update(s, bull, d);
        events(s); if (dt > 0) { people(d, s.x, s.z); audio.ride(rag ? null : s, dt, { hype: heat }); }
      }
      if (dt > 0 || dragged > now - 200) rideCam(real, s); arena.clear(camera.position, cam.look, real); hud(s); arena.sun.follow(V(s.x, 0, s.z).lerp(rag ? man.points.pelvis : V(s.x, 0, s.z), 0.6).setY(0)); debugViews(s);
    }
    arena.tick?.(dt, camera.position); peek(camera); renderer.render(scene, camera);
  }
  // weak machine: drop to the light version once, quietly
  if (!document.hidden && real > 0.04 && game.mode === 'ride' && SET.quality === 'auto' && !game.save.slow && ++slowFrames > 90) { game.save.slow = true; store(); size(); stale = true; }
  dbg.frame(renderer.info);
}
// stand up from however he lies
function getUp(dt) {
  const o = game.over; if (game.save.health <= 0 || result?.bad) return; o.wait += dt;
  if (!o.up && o.wait > 0.5) o.up = 1;
  if (o.up === 1 && dt > 0 && rag.rise(dt)) { const at = rag.stood; o.up = 3; man.root.updateMatrixWorld(true); man.hold(0.35); man.play(o.qualified ? 'Wave' : 'Idle_Neutral', { fade: 0 }); man.stand(at.x, at.z, at.yaw); }
  else if (o.up === 3 && dt > 0) { man.tick(dt); man.lookAt(bull.head.p, 0.5); }
}
// real cost of a frame, waiting for the graphics card, whatever the browser's frame cap is
game.bench = (n = 90) => {
  const s = game.ride?.s; if (!s) return 'start a ride first'; const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); renderer.render(scene, camera); sync();
  let t = performance.now(); for (let i = 0; i < n; i++) { bull.update(s, 1 / 60); if (!rag) rider.update(s, bull, 1 / 60); dust.update(1 / 60); people(1 / 60, s.x, s.z); } const cpu = (performance.now() - t) / n; t = performance.now(); for (let i = 0; i < n; i++) { renderer.render(scene, camera); sync(); } const draw = (performance.now() - t) / n;
  return { poseMs: +cpu.toFixed(2), drawMs: +draw.toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pixels: renderer.domElement.width + 'x' + renderer.domElement.height };
};
let helper;
function debugViews(s) {
  forces.forEach((a, i) => { a.visible = !!game.dbg.forces; if (!a.visible) return; const f = V(Math.cos(s.psi), 0, -Math.sin(s.psi)), r = V(Math.sin(s.psi), 0, Math.cos(s.psi)), d = i ? V(0, 1, 0).addScaledVector(f, Math.tan(s.A)).addScaledVector(r, Math.tan(s.B)) : V().addScaledVector(f, -s.felt[0]).addScaledVector(r, -s.felt[2]).add(V(0, -s.felt[1], 0)).multiplyScalar(0.06); a.position.set(...s.seat); a.setLength(Math.max(0.05, d.length()), 0.15, 0.1); a.setDirection(d.normalize()); });
  if (game.dbg.bones && helper?.root !== man.root) { helper?.removeFromParent(); helper = new THREE.SkeletonHelper(man.root); helper.material.depthTest = false; scene.add(helper); } if (helper) helper.visible = !!game.dbg.bones;
}

const dbg = makeDebug(game); window.game = game; window.THREE_ = THREE; addEventListener('resize', size); size(); audio.set(SET);
Promise.all([loadAll((p) => ui.loading(p * 0.6)), ready]).then(async () => {
  await warmCrowd(low() ? 'low' : 'high', (p) => ui.loading(0.6 + p * 0.35)); buildRideScene(); ui.loading(1); game.mode = 'pen'; const want = new URLSearchParams(location.search).get('scene'); requestAnimationFrame(frame);
  if (watchCode) { game.pen(); ui.show(null); ui.watch(seat); } // somebody's link: straight to the stands
  else if (want && want !== 'pen' && want !== 'ride') game.scene(want, { toy: new URLSearchParams(location.search).get('toy') || 'frog', toyName: 'a toy', choice: 'keep' }); else if (want || game.save.seen) { game.pen(); if (want === 'ride') game.startRide(); } else game.scene('intro');
}).catch((e) => { ui.loading(0, `Could not load the game: ${e.message}`); console.error(e); });
