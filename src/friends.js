// Friends at the rail. One game rides, the others open its link, watch the same ride live, cheer, throw things and bet play money.
// They talk directly to each other (WebRTC). A small public server from PeerJS only introduces them. ?net=local joins tabs on one computer instead.
// The rider's game is the only one that counts: whatever a friend sends is checked here before it touches anything.
import * as THREE from 'three';
import { clamp } from './sim.js';
import { surface } from './materials.js';
import { Kit, cowboy } from './toys.js';

export const BETS = [[3, 'under 3 s'], [8, '3 to 8 s'], [12, '8 to 12 s'], [Infinity, '12 s or more']];
export const ODDS = { biscuit: [3, 2, 2, 2.5], taxseason: [2.5, 2, 3, 5], regret: [2, 2.5, 5, 8] }; // what a dollar turns into
export const STAKES = [10, 25, 50], THROWS = ['hat', 'rose', 'boot'], PURSE = 100, SEATS = 12;
const EVERY = 40, LATE = 160, ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ms between pictures of the ride, ms the watchers run behind so a hiccup never shows
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ABC[b % ABC.length]).join('');
export const clean = (v) => String(v ?? '').replace(/[^\p{L}\p{N} .'!?-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
export const betOf = (t) => BETS.findIndex(([to]) => t < to);

// ---- one moment of a ride as a short list, and a moment in between two of them ----
const NUM = 't x y z psi omega pitch roll phase stride speed headYaw A B cf cs slide lift hold loose squeeze arm cocky jolt balance save cash wild'.split(' '), TRI = ['seat', 'seatVel', 'felt'], FLAT = ['cycle', 'saves', 'shows', 'cockySide'], N3 = NUM.length, NF = N3 + 9, NX = NF + FLAT.length, r3 = (v) => Math.round((v || 0) * 1e3) / 1e3;
export const pack = (s) => [...NUM.map((k) => r3(s[k])), ...TRI.flatMap((k) => s[k].map(r3)), ...FLAT.map((k) => s[k]), s.qualified ? 1 : 0, s.gait, s.move.name, r3(s.move.kick), r3(s.move.T), r3(s.move.spin), r3(s.next.spin)];
export function blend(s, a, b, k) {
  const mix = (i) => a[i] + (b[i] - a[i]) * k; NUM.forEach((n, i) => { const round = n === 'phase' || n === 'stride'; s[n] = round && b[i] < a[i] - 0.5 ? (a[i] + (b[i] + 1 - a[i]) * k) % 1 : mix(i); }); TRI.forEach((n, j) => { for (let i = 0; i < 3; i++) s[n][i] = mix(N3 + j * 3 + i); });
  const c = k < 0.5 ? a : b; FLAT.forEach((n, i) => (s[n] = c[NF + i])); s.qualified = !!c[NX]; s.gait = c[NX + 1]; s.move = { ...s.move, name: c[NX + 2], kick: c[NX + 3], T: c[NX + 4], spin: c[NX + 5] }; s.next = { ...s.next, spin: c[NX + 6] };
}

// ---- the line between two games ----
const here = () => new URLSearchParams(location.search).get('net') === 'local', room = (code) => `eight-bulls-${code}`;
async function peer(id) {
  await import('../vendor/peerjs.min.js'); const p = new window.Peer(id, { debug: 0 });
  await new Promise((ok, no) => { const late = setTimeout(() => no(new Error('No answer from the meeting point.')), 12000); p.on('open', () => { clearTimeout(late); ok(); }); p.on('error', (e) => { clearTimeout(late); no(e); }); }); return p;
}
async function openRoom(code, on) {
  if (here()) { const ch = new BroadcastChannel(room(code)), say = (to, d) => ch.postMessage({ to, d }); ch.onmessage = ({ data: { from, to, d } }) => { if (to === 'rider') d.k === 'in' ? on.join(from) : d.k === 'out' ? on.leave(from) : on.msg(from, d); }; return { to: say, all: (d) => say('*', d), close: () => { say('*', { k: 'shut' }); ch.close(); } }; }
  const p = await peer(room(code)), seats = new Map(), send = (c, d) => { if (c.open && !(d.k === 's' && c.dataChannel?.bufferedAmount > 6e4)) c.send(d); }; // a slow line skips pictures, never news
  p.on('connection', (c) => { c.on('open', () => { if (seats.size >= SEATS) { c.send({ k: 'full' }); return setTimeout(() => c.close(), 500); } seats.set(c.peer, c); on.join(c.peer); }); c.on('data', (d) => seats.has(c.peer) && on.msg(c.peer, d)); const gone = () => seats.delete(c.peer) && on.leave(c.peer); c.on('close', gone); c.on('error', gone); });
  p.on('disconnected', () => !p.destroyed && setTimeout(() => !p.destroyed && p.reconnect(), 1500)); // only the meeting point went away: whoever is in stays in
  return { to: (id, d) => seats.has(id) && send(seats.get(id), d), all: (d) => seats.forEach((c) => send(c, d)), close: () => { seats.forEach((c) => send(c, { k: 'shut' })); setTimeout(() => p.destroy(), 200); } };
}
async function takeSeat(code, on) {
  if (here()) { const me = Math.random().toString(36).slice(2), ch = new BroadcastChannel(room(code)), send = (d) => ch.postMessage({ from: me, to: 'rider', d }); ch.onmessage = ({ data: { to, d } }) => (to === me || to === '*') && on.msg(d); send({ k: 'in' }); addEventListener('pagehide', () => send({ k: 'out' })); return { send }; }
  const p = await peer(undefined), c = p.connect(room(code), { reliable: true, serialization: 'json' });
  await new Promise((ok, no) => { const late = setTimeout(() => no(new Error('Nobody is riding behind this link.')), 15000), bad = (e) => { clearTimeout(late); no(e); }; c.on('open', () => { clearTimeout(late); ok(); }); c.on('error', bad); p.on('error', bad); });
  c.on('data', on.msg); c.on('close', on.lost); addEventListener('pagehide', () => p.destroy()); return { send: (d) => c.open && c.send(d) };
}

// ---- things that fly out of the stands ----
let shapes = null; const mesh = (geo, m, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; return o; };
const made = () => (shapes ??= Object.fromEntries(Object.entries({
  hat: (g) => { const k = new Kit(5); cowboy(k, 0.19, '#8a5a34', '#a63d2f'); k.build(g); },
  rose: (g) => { const red = surface('cotton', '#b3202a'), green = surface('cotton', '#55623a'); g.add(mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.42, 5), green), mesh(new THREE.IcosahedronGeometry(0.05, 0), red, 0, 0.23), mesh(new THREE.IcosahedronGeometry(0.034, 0), red, 0.012, 0.268, 0.01), mesh(new THREE.ConeGeometry(0.035, 0.09, 4), green, 0.03, 0.05, 0, 0, -1.1)); },
  boot: (g) => { const hide = surface('leather', '#5b3a24'), sole = surface('leather', '#2b1d16'); g.add(mesh(new THREE.CylinderGeometry(0.066, 0.055, 0.27, 7), hide, 0, 0.17, -0.05), mesh(new THREE.BoxGeometry(0.1, 0.085, 0.25), hide, 0, 0.055, 0.02), mesh(new THREE.ConeGeometry(0.052, 0.1, 6), hide, 0, 0.05, 0.18, Math.PI / 2), mesh(new THREE.BoxGeometry(0.1, 0.022, 0.29), sole, 0, 0.004, 0.03), mesh(new THREE.BoxGeometry(0.08, 0.04, 0.07), sole, 0, -0.02, -0.08)); },
}).map(([k, f]) => { const g = new THREE.Group(); f(g); return [k, g]; })));
export const FLIGHT = 0.95; // seconds from the stands to the bull
class Sky {
  constructor() { this.list = []; }
  fling(scene, kind, from, to) { const o = made()[kind].clone(); o.scale.setScalar(1.25); scene.add(o); this.list.push({ o, a: new THREE.Vector3(...from), b: new THREE.Vector3(...to), t: 0, w: 5 + Math.random() * 5 }); if (this.list.length > 24) this.list.shift().o.removeFromParent(); }
  tick(dt) { this.list = this.list.filter((f) => { const { o } = f; f.t += dt; const k = Math.min(1, f.t / FLIGHT); o.position.lerpVectors(f.a, f.b, k).y += Math.sin(k * Math.PI) * 2.2; if (k < 1) { o.rotation.x += f.w * dt; o.rotation.z += f.w * 0.4 * dt; } else { const d = f.t - FLIGHT; o.position.y = Math.max(0.05, f.b.y - 5 * d * d); if (o.position.y <= 0.05) o.rotation.x += (Math.round(o.rotation.x / Math.PI) * Math.PI - o.rotation.x) * Math.min(1, dt * 9), (o.rotation.z *= 1 - Math.min(1, dt * 9)); if (d > 7) o.scale.setScalar(Math.max(0.01, 1.25 * (8 - d))); } if (f.t > FLIGHT + 8 || !o.parent) { o.removeFromParent(); return false; } return true; }); }
}

// ---- both ends ----
// hook: state() what a newcomer must know, play(message) act on the rider's news, cheer(), boot(way), fx(message), changed()
export function makeFriends(hook) {
  let net = null, code = '', busy = false, error = '', open = true, bull = 'biscuit', sentAt = 0, count = 0; const seats = new Map(), sky = new Sky();
  let line = null, q = [], head = 0, news = 0, was = null; // the watching end
  const people = () => [...seats.values()].map(({ name, cash, bet }) => ({ name, cash, bet: bet && { b: bet.b, a: bet.a } })), tell = (m) => net && seats.size && net.all({ c: performance.now(), ...m });
  const crowd = () => { seats.forEach((f, id) => net.to(id, { c: performance.now(), k: 'you', name: f.name, cash: f.cash, bet: f.bet, boots: f.boots, open, bull })); tell({ k: 'people', l: people() }); hook.changed(); };
  const fx = (m) => { tell({ k: 'fx', ...m }); hook.fx(m); };
  function heard(id, m) {
    const f = seats.get(id), now = performance.now(); if (!f || !m || typeof m !== 'object') return;
    if (m.k === 'name') { const v = clean(m.v); if (v) { let n = v, i = 2; while ([...seats.values()].some((o) => o !== f && o.name === n)) n = `${v.slice(0, 11)} ${i++}`; const first = !f.named; f.name = n; f.named = true; if (first) fx({ f: 'sit', who: n }); crowd(); } }
    else if (m.k === 'cheer' && now - f.cheerAt > 900) { f.cheerAt = now; hook.cheer(); fx({ f: 'cheer', who: f.name }); }
    else if (m.k === 'throw' && THROWS.includes(m.w) && now - f.throwAt > 1200) { const riding = hook.riding(); if (m.w === 'boot' && (!riding || f.boots < 1)) return; f.throwAt = now; if (m.w === 'boot') { f.boots--; hook.boot(Math.random() < 0.5 ? -1 : 1); crowd(); } fx({ f: m.w, who: f.name, seed: (Math.random() * 1e6) | 0 }); }
    else if (m.k === 'bet' && open && Number.isInteger(m.b) && BETS[m.b] && STAKES.includes(m.a) && m.a <= f.cash) { f.bet = { b: m.b, a: m.a }; fx({ f: 'bet', who: f.name, b: m.b, a: m.a }); crowd(); }
  }
  const api = {
    get hosting() { return !!net; }, get watching() { return !!line; }, get view() { return { on: !!net, busy, error, code, link: net ? `${location.origin}${location.pathname}?${here() ? 'net=local&' : ''}watch=${code}` : '', list: people(), seats: SEATS, home: /^(localhost|127\.|\[::1\])/.test(location.hostname) }; },
    // -- the rider's end
    async host() { if (net || busy) return; busy = true; error = ''; hook.changed(); code = newCode(); try { net = await openRoom(code, { join: (id) => { seats.set(id, { name: `Friend ${++count}`, cash: PURSE, bet: null, boots: 1, cheerAt: 0, throwAt: 0 }); net.to(id, { c: performance.now(), ...hook.state(), late: true }); crowd(); }, leave: (id) => { const f = seats.get(id); if (seats.delete(id)) { if (f.named) fx({ f: 'left', who: f.name }); crowd(); } }, msg: heard }); } catch (e) { error = /network|server|socket|answer/i.test(`${e?.type} ${e?.message}`) ? 'No internet, or the meeting point is down. Try again in a minute.' : `Could not open the gates: ${e?.message || e}`; } busy = false; hook.changed(); },
    shut() { net?.close(); net = null; seats.clear(); hook.changed(); }, tell,
    tick(s) { const now = performance.now(); if (net && seats.size && s && now - sentAt >= EVERY - 4) { sentAt = now; tell({ k: 's', p: pack(s) }); } }, now(s) { sentAt = 0; api.tick(s); },
    round(b, on) { bull = b; open = on; if (on) seats.forEach((f) => (f.boots = 1)); if (net) crowd(); }, // a new ride: bets open until the gate does
    pay(t) { const won = betOf(t), out = []; seats.forEach((f) => { if (!f.bet) return; const { b, a } = f.bet, get = b === won ? Math.round(a * (ODDS[bull][b] - 1)) : -a; f.cash += get; f.bet = null; out.push([f.name, get]); if (f.cash < STAKES[0]) { f.cash = 20; out.push([f.name, 0]); } }); if (net) crowd(); return out; },
    // -- the friend's end. News waits in a queue and is acted out a little late, so everything keeps its real rhythm
    async watch(c) { line = await takeSeat(c, { msg: (m) => { if (!m || typeof m !== 'object') return; if (m.k === 'shut' || m.k === 'full') return hook.play(m); m.at = m.c; q.push(m); news = Math.max(news, m.c); }, lost: () => hook.play({ k: 'shut' }) }); }, send: (m) => line?.send(m),
    play(dt, s) {
      if (!line) return; if (news - head > 700) head = news - LATE; head = Math.min(news, head + dt * 1000 * clamp(1 + (news - head - LATE) / 900, 0.8, 1.4));
      while (q.length && q[0].c <= head) { const m = q.shift(); if (m.k === 's') was = m; else { if (m.k === 'chute' || m.k === 'pen') was = null; hook.play(m); } }
      const next = q.find((m) => m.k === 's'); s = hook.ride() || s; if (s && was) blend(s, was.p, (next || was).p, next ? clamp((head - was.c) / Math.max(1, next.c - was.c), 0, 1) : 0);
    },
    fling: (scene, kind, from, to) => sky.fling(scene, kind, from, to), fly: (dt) => sky.tick(dt),
  };
  return api;
}
