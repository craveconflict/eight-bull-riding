// The ride. Pure numbers: no drawing, no DOM, same result for the same seed and inputs.
// Axes: +X is the bull's nose, +Y up, +Z the bull's right. Metres, seconds, radians.
//
// Buck timing was traced frame by frame from real PBR footage (10 to 13 frames a second):
// one buck lasts about 0.9 s and a spinner turns about 180 degrees in it.
//   phase 0.00 hind legs loaded under the body     0.12 front end up (10 to 15 deg nose up)
//   phase 0.56 nose down 45 to 50 deg, front lands 0.75 hind legs kicked straight back
//   phase 0.95 hind hooves land again
// The rider's torso stays near upright in the WORLD while the bull rotates under it, so lean is
// simulated in the world frame: an upside-down pendulum whose base is the bull's moving back.

export const DT = 1 / 120;

export const TUNE = {
  force: 0.55,        // how much of the bull's real acceleration reaches the torso
  absorb: 0.06,      // seconds of cushioning in hips and legs
  torso: 0.75,       // pendulum length, m
  posture: 7.2,       // passive core strength pulling upright
  damping: 2.7,
  lean: 20,          // how hard he drives to the posture you are holding
  leanTo: 0.46,      // how far a held key leans him, rad: always inside the safe ring
  brake: 3.7,          // a held key also steadies him
  leanLag: 0.05,     // seconds for the body to answer a key
  armKick: 1.7,      // Shift and a side key: the free arm swings, rad/s
  armCooldown: 0.8,
  fallAngle: 1.05,   // past this lean you are gone
  seatHold: 14.4,    // sideways force the seat resists before sliding, m/s2
  slideRate: 0.064,
  scoot: 0.8,        // how fast you work back to the middle
  slidePull: 13,     // how hard being off centre tips you
  lunge: 11,         // the leap out of the gate, m/s2
  start: 0.28,        // how braced he is when the gate opens
  brace: 4.4,          // how fast the right key braces him, a second
  miss: 0.95,         // how fast he comes undone when a key he needs is not held
  wrong: 3.8,        // and when the opposite one is
  flop: 1.9,         // how much harder the bull throws a rider who is not braced
  cockyAt: 6,        // seconds before he starts showing off
  cockyPull: 2.6,    // how hard the waving arm drags him over
  warm: 0.7,         // share of his strength he starts with, full after six seconds
  tire: 0.08,        // and then he hits harder every second you stay on
  gripDrain: 0.022,
  gripLoad: 0.013,
  gripSqueeze: 0.3,
  gripRest: 0.06,
  cueLead: 0.34,     // seconds the bull's head leads its body
};

// saves: how many times the hold catches you when you are already falling
export const GRIPS = {
  rope: { name: 'Bull rope', hold: 1, pay: 1, bias: 0, whip: 0, saves: 2, lean: 1, perk: 'Catches you twice when you slip.' },
  mane: { name: 'Mane', hold: 0.95, pay: 1.3, bias: 0.03, whip: 0.05, saves: 1, lean: 1.25, perk: 'You lean faster. Catches you once.' },
  horns: { name: 'Horns', hold: 0.9, pay: 1.8, bias: 0.05, whip: 0.12, saves: 0, lean: 1, steer: 0.4, perk: 'Lean against a spin to slow it. Nothing catches you.' },
};
export const LEVELS = {
  greenhorn: { name: 'Greenhorn', force: 0.78, saves: 1, pay: 0.8, note: 'Softer bull, one more catch. Pays 20% less.' },
  cowboy: { name: 'Cowboy', force: 1, saves: 0, pay: 1, note: 'How it is meant to feel.' },
  legend: { name: 'Legend', force: 1.25, saves: -1, pay: 1.5, note: 'Mean bull, one catch fewer. Pays 50% more.' },
};

// up, kick, roll in radians; hop in m; spin in rad/s; surge in m/s; T seconds per buck
export const MOVES = {
  crowhop: { up: 0.10, kick: 0.38, hop: 0.10, spin: 0, roll: 0, surge: 1.4, fwd: 3.0 },
  jump:    { up: 0.22, kick: 0.72, hop: 0.24, spin: 0, roll: 0, surge: 2.0, fwd: 3.4 },
  spin:    { up: 0.18, kick: 0.72, hop: 0.18, spin: 3.4, roll: 0.10, surge: 1.4, fwd: 1.6 },
  belly:   { up: 0.20, kick: 0.60, hop: 0.34, spin: 0.7, roll: 0.55, surge: 1.6, fwd: 2.6 },
  drop:    { up: 0.40, kick: 0.92, hop: 0.30, spin: 0, roll: 0, surge: 2.6, fwd: 2.2 },
  run:     { up: 0.03, kick: 0.06, hop: 0.05, spin: 0.35, roll: 0.02, surge: 0.4, fwd: 9 },
  stall:   { up: 0.05, kick: 0.10, hop: 0.02, spin: 0, roll: 0, surge: 0.2, fwd: 0.3 },
};

// goal = seconds that count as a full ride: the nearer he gets, the softer the fall. fee = how dear his doctor is. easy = how many gentle bucks he opens with, rate = dollars for the first second, tier = how much a second on him counts toward a toy
export const BULLS = {
  biscuit: { name: 'Biscuit', blurb: 'Bucks straight. Mostly thinking about lunch.', power: 0.84, T: 1.12, points: 34, rate: 4.5, goal: 10, fee: 0.5, tier: 1, easy: 3,
    phrases: [['crowhop', 2], ['run', 2], ['jump', 2], ['spin', 2, 0.42], ['stall', 1], ['crowhop', 2], ['jump', 3]] },
  taxseason: { name: 'Tax Season', blurb: 'Spins, then spins the other way. Nobody is ready.', power: 0.98, T: 0.98, points: 41, rate: 7, goal: 11, fee: 0.9, tier: 1.3, easy: 1,
    phrases: [['jump', 2], ['spin', 3, 0.9], ['spin', 2, 0.9], ['run', 1], ['belly', 2], ['jump', 1]] },
  regret: { name: "Grandpa's Regret", blurb: 'Eleven riders. Eleven ambulances.', power: 1.08, T: 0.9, points: 48, rate: 10, goal: 12, fee: 1.4, tier: 1.6, easy: 1,
    phrases: [['drop', 1], ['spin', 3, 1.05], ['belly', 2], ['stall', 1], ['run', 1], ['drop', 2], ['spin', 2, 1.1]] },
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
// Smooth hump, zero with zero slope at both ends.
export const bump = (p, a, b) => (p <= a || p >= b ? 0 : Math.sin((Math.PI * (p - a)) / (b - a)) ** 3);

const COM_Y = 0.95;
export const SEAT = [0.2, 0.6, 0]; // from the bull's centre: just behind the shoulders
const FRONT_X = 0.55, HIND_X = 0.72;
const ARENA = 7.6;

// mods come from the outfit: multipliers on lean, leanLag, force, armKick, hold and pay, plus armour (0 to 1)
export function createRide({ bull = 'biscuit', seed = 1, grip = 'rope', tune = TUNE, level = 'cowboy', mods = {}, cast = false } = {}) {
  const mod = (k) => mods[k] ?? 1;
  const def = BULLS[bull], lv = LEVELS[level];
  const rand = rng(seed);
  const queue = [];
  let calm = 1, made = -1, show = tune.cockyAt + rand() * 2;
  let lastSign = rand() < 0.5 ? -1 : 1;

  function nextMove() {
    if (made++ < (def.easy || 0)) queue.unshift({ name: 'crowhop', k: 0.9 + made * 0.1, sign: 1 });
    if (!queue.length) {
      const [name, n, k = 1] = def.phrases[Math.floor(rand() * def.phrases.length)];
      lastSign = rand() < 0.68 ? -lastSign : lastSign;
      const count = Math.max(1, n + (rand() < 0.35 ? 1 : 0));
      for (let i = 0; i < count; i++) queue.push({ name, k, sign: lastSign });
    }
    const { name, k, sign } = queue.shift();
    const m = MOVES[name], w = def.power * (0.92 + rand() * 0.16) * (name === 'stall' ? 1 : k);
    return { name, sign, T: def.T * (0.95 + rand() * 0.1) * (name === 'stall' ? 0.8 : 1),
      up: m.up * w, kick: m.kick * Math.min(1.12, w), hop: m.hop * w, spin: m.spin * w * sign,
      roll: m.roll * w * sign, surge: m.surge * w, fwd: m.fwd * w };
  }

  const s = {
    bull, grip, t: 0, over: null, qualified: false, anger: 0, gait: 'buck', stride: 0, speed: 0, cast,
    // bull
    x: -9.55, z: 0, psi: 0, // nose just behind the closed gate
    omega: 0, phase: 0, y: COM_Y, pitch: 0, roll: 0, cycle: 0,
    move: { ...nextMove(), name: 'jump', spin: 0, roll: 0, fwd: 6.2 }, next: null, headYaw: 0, headVel: 0,
    seat: [0, 0, 0], seatVel: [0, 0, 0], felt: [0, 0, 0], // felt = forward, up, right
    // rider
    A: 0, Av: 0, B: 0, Bv: 0, cf: 0, cs: 0, slide: 0, lift: 0, liftV: 0,
    hold: 1, bf: tune.start, bs: tune.start, loose: 0, squeeze: 0, arm: 0, armT: 0, cocky: 0, cockySide: 1, cockyT: 0, shows: 0, spur: 0, jolt: 0, // bf, bs = braced front to back, side to side
    balance: 1, balanceSum: 0, save: 0, saves: Math.max(0, GRIPS[grip].saves + lv.saves), caught: 0, wild: 0, style: 0, cash: 0, overtime: 0, toy: 0, events: [],
  };
  s.next = nextMove(); s.next.fwd = 4.2; // blow out of the chute into the open
  let prev = null, prevV = null;

  function seatWorld() {
    const c = Math.cos(s.pitch), sn = Math.sin(s.pitch), cr = Math.cos(s.roll), sr = Math.sin(s.roll);
    // roll about X, then pitch about Z, then yaw about Y
    const lx = SEAT[0], ly = SEAT[1] * cr, lz = SEAT[1] * sr;
    // the body pivots nearer the seat than the belly, so take back part of the pitch swing
    const f = lx * c - ly * sn + 0.42 * sn, u = lx * sn + ly * c;
    const cp = Math.cos(s.psi), sp = Math.sin(s.psi);
    return [s.x + f * cp + lz * sp, s.y + u, s.z - f * sp + lz * cp];
  }

  function stepBull(dt) {
    const m = s.move;
    s.phase += dt / m.T;
    if (s.phase >= 1) {
      s.phase -= 1; s.cycle++;
      s.move = s.next; s.next = nextMove();
      s.events.push({ type: 'land', who: 'hind' });
      // near the rails the bull always turns back to the middle
      const ahead = s.move.T * (s.move.fwd * 0.6 + s.move.surge * 0.5), nx = s.x + Math.cos(s.psi) * ahead, nz = s.z - Math.sin(s.psi) * ahead;
      const r = Math.max(Math.hypot(nx, nz), nx < -4.6 && Math.abs(nz) < 3.2 && s.t > 2 ? ARENA + 1 : 0); // the chute counts as rail
      if (r > ARENA) {
        const inward = Math.atan2(s.z, -s.x); // heading that points at the centre
        const d = Math.atan2(Math.sin(inward - s.psi), Math.cos(inward - s.psi));
        s.move = { ...s.move, sign: Math.sign(d) || 1, spin: clamp(d / s.move.T, -2.7, 2.7), fwd: Math.min(s.move.fwd, 1.6) };
      }
    }
    const p = s.phase, a = 1 + s.anger * 0.35;
    const steer = GRIPS[s.grip].steer && s.over === null ? 1 - GRIPS[s.grip].steer * clamp(-Math.sign(s.move.spin) * s.cs, 0, 1) : 1;
    s.omega += (s.move.spin * a * steer - s.omega) * (1 - Math.exp(-dt / 0.16));
    s.psi += s.omega * dt * (0.6 + 0.72 * bump(p, 0.02, 0.98));
    s.pitch = s.move.up * a * bump(p, 0, 0.3) - Math.min(1.0, s.move.kick * a) * bump(p, 0.2, 0.97);
    s.roll = s.move.roll * bump(p, 0.15, 0.92);
    // pivot on whichever pair of feet is down, plus the hop
    s.y = COM_Y + s.move.hop * a * bump(p, 0.02, 0.64) + FRONT_X * Math.sin(Math.max(0, -s.pitch)) * 0.95
      + HIND_X * Math.sin(Math.max(0, s.pitch)) * 0.8 - 0.05 * bump((p + 0.12) % 1, 0, 0.3);
    const v = s.move.fwd * 0.6 + s.move.surge * a * bump(p, 0.0, 0.72);
    s.gait = s.move.name === 'run' ? 'run' : 'buck'; s.speed = v; s.stride = (s.stride + (v / 2.6) * dt) % 1;
    s.x += Math.cos(s.psi) * v * dt; s.z -= Math.sin(s.psi) * v * dt;
    if (p >= 0.57 && p - dt / m.T < 0.57) s.events.push({ type: 'land', who: 'front' });
    if (p >= 0.74 && p - dt / m.T < 0.74) s.events.push({ type: 'kick', power: s.move.kick });
    // the head leads into the next turn: this is the tell the player reads
    const soon = (1 - p) * s.move.T < tune.cueLead;
    const look = clamp((soon ? s.next.spin : s.move.spin) * 0.2, -0.7, 0.7);
    const hv = (look - s.headYaw) * 90 - s.headVel * 15;
    s.headVel += hv * dt; s.headYaw += s.headVel * dt;
    return hv;
  }

  function step(input = {}, dt = DT) {
    if (s.over) return s;
    s.t += dt;
    const headAcc = stepBull(dt);
    const g = GRIPS[s.grip];

    // what the seat really does, felt in the direction the bull is facing
    const P = seatWorld();
    if (!prev) { prev = P; prevV = [0, 0, 0]; }
    const V = [(P[0] - prev[0]) / dt, (P[1] - prev[1]) / dt, (P[2] - prev[2]) / dt];
    const acc = s.t < 3 * dt ? [0, 0, 0] : [(V[0] - prevV[0]) / dt, (V[1] - prevV[1]) / dt, (V[2] - prevV[2]) / dt];
    prev = P; prevV = V; s.seat = P; s.seatVel = V;
    const cp = Math.cos(s.psi), sp = Math.sin(s.psi);
    const local = [acc[0] * cp - acc[2] * sp, acc[1], acc[0] * sp + acc[2] * cp];
    local[2] += headAcc * g.whip * 0.35;
    const k = 1 - Math.exp(-dt / tune.absorb), ramp = clamp(s.t / 0.9, 0, 1), lunge = tune.lunge * bump(s.t, 0.05, 1); // out of the gate he leaps forward and leaves you behind
    for (let i = 0; i < 3; i++) s.felt[i] += (clamp(local[i], -70, 70) * ramp + (i ? 0 : lunge) - s.felt[i]) * k;
    const [af, au, ar] = s.felt;

    // keys
    const ease = 1 - Math.exp(-dt / (tune.leanLag * mod('leanLag') ** 2));
    s.cf += (clamp(input.f || 0, -1, 1) - s.cf) * ease;
    s.cs += (clamp(input.s || 0, -1, 1) - s.cs) * ease;
    s.squeeze += ((input.squeeze && s.hold > 0.02 ? 1 : 0) - s.squeeze) * (1 - Math.exp(-dt / 0.06));
    s.armT = Math.max(0, s.armT - dt);
    s.arm *= Math.exp(-dt / 0.28);
    if (input.arm && s.armT === 0 && !cast) {
      s.armT = tune.armCooldown; s.arm = input.arm; s.Bv += input.arm * tune.armKick * mod('armKick');
      s.events.push({ type: 'arm', dir: input.arm });
    }
    // after a while he starts showing off: double pay, but the waving arm drags him over. Shift makes him behave.
    if (s.cockyT > 0) { s.cockyT -= dt * (input.squeeze ? 5 : 1); if (s.cockyT <= 0) show = s.t + Math.max(1.6, 4.6 - s.shows * 0.5) + rand() * 1.5; }
    else if (s.t > show && !cast) { s.cockyT = 2.2 + rand(); s.shows++; s.cockySide = rand() < 0.5 ? -1 : 1; s.events.push({ type: 'cocky', side: s.cockySide }); }
    s.cocky += ((s.cockyT > 0 ? 1 : 0) - s.cocky) * (1 - Math.exp(-dt / 0.18));
    if (s.qualified) s.anger = Math.min(1.4, s.anger + 0.06 * dt);

    // torso: upside-down pendulum on a moving base
    const hold = g.hold * mod('hold') * (0.55 + 0.45 * s.hold) * (1 + 0.35 * s.squeeze);
    const F = tune.force * mod('force') * lv.force * (tune.warm + (1 - tune.warm) * clamp(s.t / 6, 0, 1) + tune.tire * Math.max(0, s.t - 6)), L = tune.torso; // kind at first, meaner every second
    // the keys on screen are the ones he needs. Hold them and he is braced. Hold nothing, or the wrong one, and he is luggage.
    const need = advise(s), brace = (b, w, k) => clamp(b + (Math.abs(w) > HINT ? (k * w > 0 ? tune.brace : k ? -tune.wrong : -tune.miss) : Math.abs(k) > 0 && Math.abs(w) < 0.05 ? -0.4 : 0.2) * dt, 0, 1);
    s.bf = brace(s.bf, need.f, input.f || 0); s.bs = brace(s.bs, need.r, input.s || 0); s.loose = 1 - Math.min(s.bf, s.bs);
    const Ff = F * (1 + tune.flop * (1 - s.bf)), Fs = F * (1 + tune.flop * (1 - s.bs)), firm = (b) => 0.1 + 0.9 * b;
    const weight = Math.max(0, 9.81 + au * F);
    const core = tune.posture * hold * (1 - 0.25 * s.cocky), damp = tune.damping * (0.6 + 0.4 * hold);
    // a held key is a posture to hold, not a shove: he drives to that lean and steadies himself there
    const drive = tune.lean * mod('lean') * g.lean * (cast ? 0.92 : 1) * (0.7 + 0.3 * s.hold), wf = Math.abs(s.cf), ws = Math.abs(s.cs);
    const servo = (x, v, want, w) => drive * w * clamp(want - x, -0.75, 0.75) - tune.brake * w * v;
    s.Av += ((weight * Math.sin(s.A) - af * Ff * Math.cos(s.A)) / L - core * firm(s.bf) * (s.A - g.bias) - damp * s.Av + servo(s.A, s.Av, s.cf * tune.leanTo, wf)) * dt;
    s.Bv += ((weight * Math.sin(s.B) - ar * Fs * Math.cos(s.B)) / L - core * firm(s.bs) * s.B + s.cocky * s.cockySide * tune.cockyPull * (1 + s.shows * 0.12) - damp * s.Bv + servo(s.B, s.Bv, s.cs * tune.leanTo, ws) + s.slide * tune.slidePull) * dt;
    s.A += s.Av * dt; s.B += s.Bv * dt;

    // seat: slides when the sideways load beats the hold, and you work your way back
    const side = -ar * F + 9.81 * Math.sin(s.roll) * 0.6 + 5 * s.B;
    const spare = Math.abs(side) - tune.seatHold * hold;
    if (spare > 0) s.slide += Math.sign(side) * spare * tune.slideRate * dt * 3;
    else s.slide -= s.slide * tune.scoot * dt;
    // daylight under the rider when the bull drops away faster than he falls
    s.liftV += (-(9.81 + au) * 0.55 - s.lift * 160 * (1 + s.squeeze * 1.4)) * dt; s.liftV *= Math.exp(-5 * dt);
    s.lift += s.liftV * dt;
    if (s.lift < 0) { if (s.liftV < -0.6) s.jolt = Math.min(1, -s.liftV * 0.5); s.lift = 0; s.liftV = 0; }
    s.jolt *= Math.exp(-dt / 0.12);

    // grip
    const off = Math.hypot(s.A - g.bias, s.B) / tune.fallAngle;
    s.balance = clamp(1 - off, 0, 1);
    const load = Math.hypot(af, ar) * F * (0.35 + off);
    s.hold = clamp(s.hold - (tune.gripDrain / g.hold + load * tune.gripLoad + s.squeeze * tune.gripSqueeze
      - (s.balance > 0.7 && !input.squeeze ? tune.gripRest : 0)) * dt, 0, 1);

    // points and money. Every second is worth more than the one before.
    s.balanceSum += s.balance * dt; s.wild = Math.max(s.wild * Math.exp(-dt / 0.6), Math.hypot(af, au, ar) / 9.81);
    s.style = Math.min(8, s.style + (s.cocky > 0.5 && s.balance > 0.45 ? 0.7 : 0) * dt + (g.pay - 1) * 0.35 * dt);
    s.cash += def.rate * (1 + s.t / 12) * g.pay * mod('pay') * lv.pay * (1 + s.cocky) * dt;
    s.toy = s.t * def.tier;
    if (s.t >= 8) { if (!s.qualified) { s.qualified = true; s.cash += def.rate * 3 * lv.pay; s.events.push({ type: 'buzzer', score: score() }); } s.overtime = s.t - 8; }

    // how it ends
    if (input.hop && s.t > 1) return finish(s.qualified ? 'dismount' : 'bailed');
    const spinSide = Math.sign(-s.omega); // inside of the turn, + is the bull's right
    s.save *= Math.exp(-dt / 0.45);
    const tip = Math.abs(s.B) > tune.fallAngle ? Math.sign(s.B) : Math.abs(s.slide) > 0.42 ? Math.sign(s.slide) : 0;
    const cause = s.hold <= 0 ? 'hand' : s.A > tune.fallAngle ? 'front' : s.A < -tune.fallAngle ? 'back' : tip ? (Math.abs(s.omega) > 1.2 ? (tip === spinSide ? 'well' : 'outside') : 'side') : null;
    if (cause) {
      if (!s.saves || s.loose > 0.75) return finish(cause); // nobody catches luggage
      // the hold catches him: hauled back up, shaken, one catch poorer
      s.saves--; s.caught++; s.save = 1; s.A = clamp(s.A, -0.6, 0.6); s.B = clamp(s.B, -0.6, 0.6); s.Av = -Math.sign(s.A) * 1.6; s.Bv = -Math.sign(s.B) * 1.6;
      s.slide *= 0.35; s.bf = s.bs = 0.6; s.hold = Math.max(s.hold, 0.35); s.events.push({ type: 'save', cause, left: s.saves });
    }
    return s;
  }

  function score() {
    const ride = 30 + 14 * (s.balanceSum / Math.max(0.001, s.t)) + s.style * 0.75;
    return Math.round((Math.min(50, ride) + def.points) * 10) / 10;
  }

  function finish(cause) {
    s.over = cause;
    s.events.push({ type: 'over', cause });
    return s;
  }

  // riderless bull: a few smaller bucks, then it trots off away from (ax, az)
  function after(dt, ax, az) {
    const c = s.cycle; stepBull(dt); s.hold = 0; s.anger = 0;
    if (s.cycle !== c) {
      const away = Math.atan2(-(s.z - az), s.x - ax), out = Math.hypot(s.x, s.z) > ARENA - 1.5;
      const want = out ? Math.atan2(s.z, -s.x) : away, d = Math.atan2(Math.sin(want - s.psi), Math.cos(want - s.psi));
      calm *= 0.6;
      s.move = { ...s.move, name: 'crowhop', T: 0.8, up: 0.1 * calm, kick: 0.12 + 0.4 * calm, hop: 0.12 * calm, roll: 0, surge: 1, fwd: calm > 0.06 ? 2.2 : 0.3, spin: clamp(d / 0.8, -2.2, 2.2) };
      if (calm < 0.06) s.move = { ...s.move, ...MOVES.stall, spin: 0, fwd: 0, surge: 0 };
      s.next = { ...s.move, spin: 0 };
    }
  }

  return { s, step, score, def, finish, after };
}

export const HINT = 0.13; // a key lights up past this
// The right answer this instant, for the key hints and the test riders. + is forward / right.
export const advise = (s) => ({ f: -(s.A - GRIPS[s.grip].bias + s.Av * 0.16 - s.felt[0] * 0.011), r: -(s.B + s.Bv * 0.16 - s.felt[2] * 0.011) });

// How bad a landing was, 0 to 1. Most falls are a bruise. It is a wreck when he is thrown cold in the first second,
// lands in the well under a spin, or is launched by a huge buck.
export function wreck(over, impact, bullPower, armour = 0) {
  if (over.cause === 'dismount') return 0;
  if (over.cause === 'bailed') return 0.08 * (1 - armour);
  const hit = clamp((Math.min(impact, 9.5) - 3) / 6.5, 0, 1), cold = over.t < 1.6 ? 0.22 : 0, well = over.cause === 'well' ? 0.16 : 0, wild = clamp((over.wild - 3) / 4.5, 0, 0.3);
  return clamp((0.08 + hit * 0.42 + cold + well + wild) * (0.62 + bullPower * 0.45) * (1 - armour), 0, 1);
}
