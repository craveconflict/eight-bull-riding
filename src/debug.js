// Backtick opens it. Sliders edit the numbers the running game reads.
import { TUNE, BULLS, MOVES } from './sim.js';
import { TOYS } from './season.js';
const DEFAULT = { ...TUNE };
export function makeDebug(game) {
  const el = document.createElement('div'); el.id = 'debug'; el.hidden = true; document.body.append(el);
  const saved = JSON.parse(localStorage.getItem('eight.tune3') || '{}'); for (const k in saved) if (k in TUNE) TUNE[k] = saved[k];
  const save = () => { const d = {}; for (const k in TUNE) if (TUNE[k] !== DEFAULT[k]) d[k] = TUNE[k]; localStorage.setItem('eight.tune3', JSON.stringify(d)); return d; };
  const btn = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { f(); b.blur(); }; return b; };
  const head = (t) => { const h = document.createElement('h3'); h.textContent = t; el.append(h); };
  const stat = document.createElement('pre'), graph = document.createElement('canvas'); graph.width = 290; graph.height = 44; el.append(stat, graph);
  head('Time'); el.append(btn('Pause', () => (game.dbg.pause = !game.dbg.pause)), btn('Step', () => (game.dbg.step = 1)), ...[0.15, 0.4, 1, 2].map((k) => btn(`${k}x`, () => (game.dbg.speed = k))));
  head('Ride'); const sel = document.createElement('select'); for (const b in BULLS) sel.append(new Option(BULLS[b].name, b)); const seed = Object.assign(document.createElement('input'), { type: 'number', value: 1, style: 'width:64px' });
  el.append(sel, seed, btn('Start', () => game.startRide({ bull: sel.value, seed: +seed.value })), btn('Never fall', () => (game.dbg.god = !game.dbg.god)), btn('Bot rides', () => (game.dbg.bot = !game.dbg.bot)), btn('Show off', () => game.ride && (game.ride.s.cockyT = 3, game.ride.s.shows++)), btn('Throw me', () => game.ride?.finish('front')), btn('Jump to 7.5s', () => game.dbg.skipTo = 7.5), btn('Refill grip', () => game.ride && (game.ride.s.hold = 1, game.ride.s.bf = game.ride.s.bs = 1)));
  head('Next move'); el.append(...Object.keys(MOVES).map((m) => btn(m, () => { if (!game.ride) return; const s = game.ride.s, k = game.ride.def.power; s.next = { ...s.next, name: m, up: MOVES[m].up * k, kick: MOVES[m].kick * k, hop: MOVES[m].hop * k, spin: MOVES[m].spin * k * (Math.random() < 0.5 ? -1 : 1), roll: MOVES[m].roll * k, surge: MOVES[m].surge * k, fwd: MOVES[m].fwd * k }; })));
  head('Scenes'); const toy = document.createElement('select'); for (const t of TOYS) toy.append(new Option(t.name, t.id));
  el.append(...['intro', 'pen', 'arm', 'tooth', 'hat', 'stretcher', 'rival', 'hospital', 'died', 'broke', 'win'].map((n) => btn(n, () => (n === 'pen' ? game.pen() : game.scene(n, { toy: toy.value, toyName: toy.selectedOptions[0].text })))), btn('quit, keep', () => game.scene('quit', { choice: 'keep' })), btn('quit, gift', () => game.scene('quit', { choice: 'gift' })), toy, btn('prize', () => game.scene('prize', { toy: toy.value, toyName: toy.selectedOptions[0].text })));
  head('Money and saves'); el.append(btn('+$500', () => game.give(500)), btn('Full health', () => game.heal(true)), btn('Unlock all', () => game.unlockAll()), btn('Arm in plaster', () => { game.save.cast = game.save.cast ? 0 : 3; if (game.mode === 'pen') game.pen(); }), btn('Nearly dead', () => { game.save.health = 1; if (game.mode === 'pen') game.pen(); }), btn('June bored', () => { game.save.love = 5; if (game.mode === 'pen') game.pen(); }), btn('Clear save', () => { localStorage.removeItem('eight.season'); location.reload(); }));
  head('Views'); el.append(btn('Forces', () => (game.dbg.forces = !game.dbg.forces)), btn('Skeleton', () => (game.dbg.bones = !game.dbg.bones)), btn('Free camera', () => (game.dbg.freeCam = !game.dbg.freeCam)), btn('Benchmark', () => { stat.textContent = JSON.stringify(game.bench()); game.dbg.pause = true; }), btn('Hide HUD', () => document.querySelector('#ui').classList.toggle('nohud')));
  head('Feel'); const rows = {};
  for (const k in TUNE) { const d = DEFAULT[k], l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: d * 2.5, step: d / 100, value: TUNE[k], title: `default ${d}` }), n = document.createElement('span'), b = document.createElement('b'); b.textContent = k; b.style.fontWeight = 400; const show = () => { n.textContent = (+TUNE[k]).toFixed(3); l.classList.toggle('ch', TUNE[k] !== d); }; i.oninput = () => { TUNE[k] = +i.value; show(); save(); }; l.ondblclick = () => { TUNE[k] = d; i.value = d; show(); save(); }; show(); l.append(b, i, n); el.append(l); rows[k] = [i, show]; }
  el.append(btn('Reset all', () => { Object.assign(TUNE, DEFAULT); for (const k in rows) { rows[k][0].value = TUNE[k]; rows[k][1](); } save(); }), btn('Copy changes', () => navigator.clipboard.writeText(JSON.stringify(save(), null, 1))));
  addEventListener('keydown', (e) => { if (e.code === 'Backquote' || e.key === 'F1') { e.preventDefault(); el.hidden = !el.hidden; } });
  const times = []; let last = performance.now(), tick = 0;
  return { el, frame(info) {
    const n = performance.now(); times.push(n - last); last = n; if (times.length > 290) times.shift(); if (el.hidden || tick++ % 8) return;
    const g = graph.getContext('2d'); g.clearRect(0, 0, 290, 44); g.fillStyle = '#e0a93b'; times.forEach((t, i) => g.fillRect(i, 44 - Math.min(44, t), 1, t)); g.fillStyle = '#a63d2f'; g.fillRect(0, 44 - 16.7, 290, 1);
    const avg = times.slice(-60).reduce((a, b) => a + b, 0) / Math.min(60, times.length), s = game.ride?.s;
    stat.textContent = `${(1000 / avg).toFixed(0)} fps   worst ${Math.max(...times.slice(-180)).toFixed(0)} ms\n${info.render.calls} draws   ${(info.render.triangles / 1000).toFixed(0)}k tris` + (s ? `\n${s.move.name} > ${s.next.name}  phase ${s.phase.toFixed(2)}\nlean f ${s.A.toFixed(2)}  r ${s.B.toFixed(2)}  slide ${s.slide.toFixed(2)}\nloose ${s.loose.toFixed(2)}  grip ${s.hold.toFixed(2)}  catches ${s.saves}  wild ${s.wild.toFixed(1)}\nfelt g ${s.felt.map((v) => (v / 9.81).toFixed(1)).join(' ')}` : '') + `\ngod ${!!game.dbg.god}  bot ${!!game.dbg.bot}  x${game.dbg.speed}`;
  } };
}
