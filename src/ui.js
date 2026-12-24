// Everything that is not 3D: boards, HUD, menu, subtitles. The markup lives here, the look in the stylesheet.
// makeUI(root, settings, on) -> ui. The game calls the methods, the interface answers through on.act(name, value).
import { LEVELS } from './sim.js';
import { ladder } from './season.js';
import { BETS } from './friends.js';

const INK = '#2b1d16', CREAM = '#f3e2c0', RED = '#a63d2f', MUST = '#e0a93b', DENIM = '#3e5c76', SAGE = '#7c8b5a', TAN = '#b98b5e', BROWN = '#8a5a34', DARK = '#5b3a24', WHITE = '#fbf3e1', BEAK = '#d97b34';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const secs = (n) => (+n).toFixed(1).replace(/\.0$/, '');
const many = (n, w, s = 's') => `${n} ${w}${n === 1 ? '' : s}`;
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const once = (fn) => { let v; return (x) => { if (x !== v) fn((v = x)); }; }; // write to the page only when the value changed

// ---- drawings of the ten prizes. Names and seconds always come from season.js ----
const eye = (x, y, r = 5, px = 0, py = 0, p = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${WHITE}" stroke-width="2"/><circle cx="${x + px}" cy="${y + py}" r="${p}" fill="${INK}" stroke="none"/>`;
const limbs = (d, c, w) => `<path d="${d}" stroke-width="${w}"/><path d="${d}" stroke="${c}" stroke-width="${w - 5}"/>`;
const TOYS = {
  button: `<circle cx="32" cy="33" r="23" fill="${RED}"/><circle cx="32" cy="33" r="15.5" stroke-width="2"/><g fill="${INK}" stroke="none"><circle cx="26" cy="27" r="3.4"/><circle cx="38" cy="27" r="3.4"/><circle cx="26" cy="39" r="3.4"/><circle cx="38" cy="39" r="3.4"/></g><path d="M26 27l12 12M38 27L26 39M26 39c-1 4-4 6-3 9" stroke="${CREAM}" stroke-width="2.6"/>`,
  sock: `<path d="M17 13h21v20l13 8c8 5 6 17-4 17H31c-11 0-14-7-14-16z" fill="${CREAM}"/><path d="M44 37l7 4c8 5 6 17-4 17h-4c4-6 4-14 1-21z" fill="${RED}"/><path d="M17 40c6 0 10 6 9 17-7-2-9-8-9-15z" fill="${RED}" stroke-width="2"/><path d="M15 5h25v10H15z" fill="${DENIM}"/><path d="M22 5v10M28 5v10M34 5v10" stroke-width="1.6"/>${eye(22, 25, 5.5, 1.6, 2)}${eye(34, 24, 6.5, -2, -2, 2.4)}`,
  potato: `<path d="M12 41l-7-6M50 41l8-7M26 57v5h-5M40 57v5h5" stroke-width="2.6"/><path d="M15 40c-2-13 7-20 17-20 12 0 19 9 17 21-1 11-9 17-18 17S16 51 15 40z" fill="${TAN}"/><path d="M20 47l2 1M42 50l2-1M44 31l1 2M31 53h2" stroke-width="2"/><path d="M11 22c6 4 36 4 42 0-3-3-6-2-10-2-1-9-3-15-7-15-2 0-3 2-5 2s-3-2-5-2c-4 0-6 6-7 15-3 0-6 0-8 2z" fill="${MUST}"/><path d="M20.5 17c5 2 17 2 22 0" stroke="${RED}" stroke-width="4"/>${eye(26, 35, 3.6, 0.8, 0, 1.5)}${eye(38, 34, 3.6, 0.8, 0, 1.5)}<path d="M27 45c4-2 7-2 11 0" stroke-width="2.4"/>`,
  duck: `<path d="M24 56v5h-6M38 56v5h6" stroke="${BEAK}"/><path d="M5 34c5 3 8 1 12-4 0-12 7-19 17-19 11 0 17 8 17 18 4 5 6 10 4 16-3 9-12 13-24 13C15 58 4 48 5 34z" fill="${MUST}"/><path d="M14 40c7-6 17-4 20 2-4 9-15 10-20-2z" fill="#edc266" stroke-width="2.4"/><path d="M48 24c5-2 11-1 14 3-3 4-9 6-14 4z" fill="${BEAK}"/><path d="M49 28l11-1" stroke-width="1.8"/>${eye(41, 23, 4, 1.4, 0, 1.8)}`,
  frog: `<path d="M12 48c-5 1-8 4-8 9h18M52 48c5 1 8 4 8 9H42" fill="${SAGE}"/><path d="M10 42c0-12 9-18 22-18s22 6 22 18c0 10-9 15-22 15S10 52 10 42z" fill="${SAGE}"/><circle cx="19" cy="20" r="10" fill="${SAGE}"/><circle cx="45" cy="21" r="8.5" fill="${SAGE}"/>${eye(19, 19, 6.6, 1.6, 1, 3)}<path d="M41 17l8 8M49 17l-8 8" stroke-width="2.8"/><path d="M34 46c-1 9 9 9 8-1z" fill="${RED}" stroke-width="2.2"/><path d="M15 40c10 8 24 8 34 0"/>`,
  bear: `<circle cx="14" cy="17" r="8.5" fill="${BROWN}"/><path d="M42 20c0-8 3-12 8-12l2 6 5-3c3 9-2 14-8 14z" fill="${BROWN}"/><path d="M51 8c3-3 5-1 5 1 3 0 4 2 2 4" stroke="${CREAM}" stroke-width="2.6"/><path d="M9 36c0-14 10-22 23-22s23 8 23 22-10 22-23 22S9 50 9 36z" fill="${BROWN}"/><ellipse cx="32" cy="46" rx="11" ry="8.5" fill="${TAN}" stroke-width="2.4"/>${eye(21, 31, 7.6, 0, 0, 1.6)}${eye(43, 31, 7.6, 0, 0, 1.6)}<path d="M14 41c4 3 8 3 12-1M38 40c4 4 8 4 12 1" stroke-width="2"/><path d="M28.5 42h7l-3.5 4z" fill="${INK}"/><path d="M27 50h10" stroke-width="2.2"/>`,
  pony: `<path d="M4 3h9v58H4z" fill="${MUST}"/><path d="M13 10H9M13 18H7M13 26H9M13 34H7M13 42H9M13 50H7M13 57H9" stroke-width="1.8"/><path d="M23 41c-6 1-6 8-3 13" stroke="${DARK}" stroke-width="5"/>${limbs("M28 50v10M43 50v10", BROWN, 7)}${limbs("M34 50v10M49 50v10", TAN, 7)}<path d="M23 44c0-5 5-6 10-5 5 1 8 0 10-7 1-5 5-6 9-4l8 7c3 3 1 7-3 7h-5c0 10-3 13-9 13H29c-4 0-6-4-6-11z" fill="${TAN}"/><path d="M41 38c-1-8 3-14 11-13l1 6c-5-1-7 2-7 8z" fill="${DARK}" stroke-width="2"/><circle cx="53" cy="35" r="1.8" fill="${INK}" stroke="none"/><path d="M56 40h3" stroke-width="1.8"/>`,
  goose: `<path d="M24 54v7h-6M36 54v7h-6" stroke="${BEAK}"/><path d="M21 38C8 36 3 24 6 10c5 4 6 4 8 0 3 5 5 6 8 2 2 8 8 14 16 20z" fill="${WHITE}"/><path d="M47 5c6-1 11-3 16-1-2 5-7 7-12 8 5 1 8 3 10 7-6 1-11 0-15-3z" fill="${BEAK}" stroke-width="2.6"/><path d="M8 46c4-10 14-13 23-12 4 0 6-3 6-9 0-7-2-9-2-13 0-6 4-9 9-9s8 4 8 9-3 7-4 12c-1 6 2 12 0 18-3 10-10 15-22 15C16 57 10 52 8 46z" fill="${WHITE}"/><path d="M39 5l10 4" stroke-width="3.6"/><circle cx="45" cy="11" r="2" fill="${INK}" stroke="none"/><path d="M18 46c5 4 12 4 17-1" stroke-width="2"/>`,
  llama: `${limbs("M7 47v12M14 47v12M44 47v12M51 47v12", CREAM, 7)}<path d="M4 44c-3-3-3-6 0-8"/><path d="M3 44c0-5 3-8 8-8h30c2 0 3-1 3-4V18c0-5 3-7 7-7 6 0 12 3 12 7s-4 5-9 5v18c0 6-3 9-8 9H11c-5 0-8-2-8-6z" fill="${CREAM}"/><path d="M47 12l-2-7M52 11l1-6"/><path d="M44 19c0-8 10-9 12-3-3-1-4 2-7 1-2 2-3 2-5 2z" fill="${DARK}" stroke-width="2"/><path d="M17 36h17v13H17z" fill="${RED}" stroke-width="2.4"/><path d="M21.5 37v11M25.5 37v11M29.5 37v11" stroke="${MUST}" stroke-width="2.2"/><circle cx="56" cy="17.3" r="1.7" fill="${INK}" stroke="none"/><path d="M58 20h4" stroke-width="1.6"/>`,
  gerald: `<path d="M37 19L51 1l-5 21z" fill="${MUST}"/><path d="M41 14l7 3M44.5 9l4 2" stroke-width="1.8"/><path d="M17 62c-3-16-1-32 11-39 9-6 18-3 22 6l8 11c4 5 0 12-7 11l-10-2c-3 4-3 8-1 13z" fill="${WHITE}"/><path d="M28 23l-1-12 9 8z" fill="${WHITE}"/><path d="M36 18c-6-2-11 0-16 5C9 27 5 42 7 61l11 1c-3-13 0-20 4-24 1-7 5-12 13-14 3-1 3-5 1-6z" fill="${RED}"/><path d="M27 23C16 30 12 42 13 61" stroke="${MUST}" stroke-width="3.4"/><path d="M38 34c2-4 7-4 8 0" stroke-width="2.6"/><path d="M38 34l-3-1M40 31.5l-2-3" stroke-width="1.8"/><circle cx="42" cy="35" r="2.8" fill="${INK}" stroke="none"/><circle cx="43" cy="42" r="3.2" fill="#e39a86" stroke="none"/><circle cx="54" cy="43" r="1.5" fill="${INK}" stroke="none"/><path d="M50 47c2 1 4 0 5-1" stroke-width="1.8"/>`,
  // no prize: a tumbleweed
  none: `<path d="M12 36c0-13 9-22 21-21s20 10 19 21-9 20-20 20-20-8-20-20zM18 27c10-6 24 2 27 22M46 24c-14-4-28 8-24 26M14 40c10 6 28 4 37-6M28 16c-4 14 2 30 14 36M20 48c2-12 12-22 26-24" stroke="${BROWN}" stroke-width="2.4"/><path d="M4 59h12M48 60h13M22 62h18" stroke-width="2.4"/>`,
};
const SHELF = ['button', 'sock', 'potato', 'duck', 'frog', 'pony', 'bear', 'goose', 'llama', 'gerald'];
const svg = (body, box = '0 0 64 64', cls = '') => `<svg class="pic ${cls}" viewBox="${box}" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
export const toyIcon = (id) => svg(TOYS[id] || TOYS.none, undefined, 'toy');
const bullHead = (id) => { const [c, m, h] = { biscuit: [TAN, DARK, CREAM], taxseason: ['#7a3b22', '#2f1b14', '#e6d3a5'], regret: ['#2b2523', '#57483f', '#d9c69a'] }[id] || [BROWN, DARK, CREAM];
  return svg(`<path d="M20 20C10 20 4 14 5 4c4 6 9 8 17 8zM44 20c10 0 16-6 15-16-4 6-9 8-17 8z" fill="${h}"/><path d="M18 22L5 27c3 6 9 7 14 4zM46 22l13 5c-3 6-9 7-14 4z" fill="${c}"/><path d="M18 14c8-5 20-5 28 0 3 10 1 20-3 29l-2 14c-4 6-14 6-18 0l-2-14c-4-9-6-19-3-29z" fill="${c}"/><path d="M22 45c6-3 14-3 20 0l-1 12c-4 6-14 6-18 0z" fill="${m}"/><circle cx="25" cy="29" r="2.4" fill="${id === 'regret' ? RED : INK}" stroke="none"/><circle cx="39" cy="29" r="2.4" fill="${id === 'regret' ? RED : INK}" stroke="none"/><path d="M28 51v2M36 51v2" stroke="${CREAM}"/>`); };
const SHOE = svg(`<path d="M16 58C4 40 6 8 32 8s28 32 16 50l-10-5c8-14 7-33-6-33s-14 19-6 33z" fill="${MUST}"/>`, undefined, 'shoe');
const PLASTER = svg(`<path d="M6 40l26-18c6-5 14-10 20-6 7 5 8 14 1 20L30 54c-7 5-15 6-21 1s-8-10-3-15z" fill="${WHITE}"/><path d="M14 35l12 20M23 28l12 21M33 21l12 20" stroke-width="2"/>`);

// ---- cut paper: an uneven polygon that works at any size ----
function cut(seed, across, down, amp) {
  let s = seed; const r = () => (((s = (s * 16807) % 2147483647) / 2147483647) * amp).toFixed(1), p = [], pc = (i, n) => `${((i / n) * 100).toFixed(2)}%`;
  for (let i = 0; i <= across; i++) p.push(`${pc(i, across)} ${r()}px`); for (let i = 1; i < down; i++) p.push(`calc(100% - ${r()}px) ${pc(i, down)}`);
  for (let i = across; i >= 0; i--) p.push(`${pc(i, across)} calc(100% - ${r()}px)`); for (let i = down - 1; i > 0; i--) p.push(`${r()}px ${pc(i, down)}`);
  return `polygon(${p})`;
}
const PAPER = '<i class="shade"></i><i class="sheet"></i>', TAPE = '<i class="tape a"></i><i class="tape b"></i>';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // names and links come from other people

// ---- the balance buckle, used on the HUD and in the controls page. Returns set(m) ----
function buckle(host) {
  const X = 120, Y = 102, RX = 75, RY = 55;
  host.innerHTML = `<svg viewBox="0 0 240 206" aria-hidden="true"><defs><pattern id="hz" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="9" height="9" fill="#6b2a20"/><rect width="4" height="9" fill="${RED}"/></pattern></defs>
   <g class="turn"><path d="M74 15A112 92 0 0 0 28 52" fill="none" stroke="${INK}" stroke-width="15"/><path d="M74 15A112 92 0 0 0 32 46" fill="none" stroke="${MUST}" stroke-width="8"/><path d="M14 44l22 14-20 13z" fill="${MUST}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></g>
   <ellipse cx="${X}" cy="${Y + 6}" rx="101" ry="80" fill="${INK}"/><ellipse cx="${X}" cy="${Y}" rx="99" ry="78" fill="#c58d33" stroke="${INK}" stroke-width="4"/>
   <path d="M29 82C41 47 77 29 116 28" fill="none" stroke="#f4dc97" stroke-width="5" stroke-linecap="round"/><path d="M211 122C199 157 163 175 124 176" fill="none" stroke="#8b5d1f" stroke-width="5" stroke-linecap="round"/>
   <ellipse cx="${X}" cy="${Y}" rx="86" ry="65" fill="none" stroke="#8b5d1f" stroke-width="6" stroke-dasharray="3 6"/><ellipse cx="${X}" cy="${Y}" rx="78" ry="58" fill="url(#hz)" stroke="${INK}" stroke-width="4"/>
   <ellipse class="mid" cx="${X}" cy="${Y}" fill="#3a2517"/><ellipse class="safe" cx="${X}" cy="${Y}" stroke="${CREAM}" stroke-width="3"/><path d="M${X} ${Y - 54}v108M${X - 74} ${Y}h148" stroke="${INK}" stroke-opacity=".45" stroke-width="2"/>
   <path class="lead" stroke="${CREAM}" stroke-width="5" stroke-linecap="round"/><circle class="dot" r="12" stroke="${INK}" stroke-width="4"/>
   ${[['W', X, 19], ['S', X, 187], ['A', 19, Y], ['D', 221, Y]].map(([k, x, y]) => `<g transform="translate(${x} ${y})"><g class="k" id="k${k}"><rect x="-16" y="-12" width="32" height="31" fill="${INK}"/><rect class="cap" x="-16" y="-16" width="32" height="31" stroke="${INK}" stroke-width="3.5"/><text y="6.5" text-anchor="middle">${k}</text></g></g>`).join('')}<g transform="translate(34 188)"><g class="k" id="kShift"><rect x="-29" y="-10" width="58" height="27" fill="${INK}"/><rect class="cap" x="-29" y="-14" width="58" height="27" stroke="${INK}" stroke-width="3.5"/><text y="5" text-anchor="middle" style="font-size:15px">Shift</text></g></g></svg>`;
  const q = (s) => host.querySelector(s), dot = q('.dot'), lead = q('.lead'), turn = q('.turn'), keys = {};
  const put = { pos: once((v) => { const [x, y] = v.split(' '); dot.setAttribute('cx', x); dot.setAttribute('cy', y); lead.setAttribute('d', `M${X} ${Y}L${x} ${y}`); }), tone: once((v) => (host.dataset.tone = v)), safe: once((v) => { q('.safe').setAttribute('rx', RX * v); q('.safe').setAttribute('ry', RY * v); const m = Math.min(0.86, v + 0.28); q('.mid').setAttribute('rx', RX * m); q('.mid').setAttribute('ry', RY * m); }),
    turn: once((v) => { turn.classList.toggle('on', !!v); if (v) turn.setAttribute('transform', v > 0 ? 'translate(240 0) scale(-1 1)' : ''); }) };
  for (const k of [...'WASD', 'Shift']) keys[k] = once((v) => q(`#k${k}`).setAttribute('class', v));
  return (m) => {
    let x = m.lean[0] / m.fall, y = m.lean[1] / m.fall; const l = Math.hypot(x, y), safe = m.safe / m.fall; if (l > 1.02) { x *= 1.02 / l; y *= 1.02 / l; }
    put.pos(`${(X + x * RX).toFixed(1)} ${(Y - y * RY).toFixed(1)}`); put.safe(+safe.toFixed(3)); put.tone(l <= safe ? 'ok' : l < safe + (1 - safe) * 0.5 ? 'warn' : 'bad'); put.turn(m.turn || 0);
    for (const k in keys) keys[k](`k${m.hints !== false && m.want[k] ? ' on' : ''}${m.down[k] ? ' down' : ''}`);
  };
}

// ---- words for the gauges ----
const word = (v, list) => list.find(([k]) => v >= k)[1];
const FIT = [[95, 'fit as a fiddle'], [75, 'a bit sore'], [50, 'limping'], [25, 'held together with tape'], [-1, 'one fall from the end']];
const LOVE = [[80, 'smitten'], [60, 'patient, for now'], [40, 'checking the time'], [20, 'looking at Colt'], [-1, 'nearly gone']];

// ---- settings page: what each row is ----
const pct = (v) => `${Math.round(v * 100)}%`;
const SETTINGS = [
  ['Sound', [['master', 'Everything', 0, 1, pct], ['music', 'Music', 0, 1, pct], ['fx', 'Effects', 0, 1, pct], ['voice', 'Voices', 0, 1, pct]]],
  ['How hard', [['difficulty', '', Object.fromEntries(Object.entries(LEVELS).map(([k, l]) => [k, [l.name, l.note]]))], ['hints', 'Light up the key to press'], ['slowmo', 'Slow motion when you fall']]],
  ['Picture', [['quality', 'Quality', { auto: ['Auto', 'Drops the detail by itself if the game stutters.'], high: ['High', 'Everything on.'], low: ['Low', 'For tired laptops.'] }], ['shake', 'Camera shake']]],
  ['Mouse', [['look', 'Look speed', 0.2, 2, (v) => `x${v.toFixed(1)}`], ['invert', 'Invert up and down']]],
];
const row = ([key, name, a, b]) => typeof a === 'object'
  ? `<div class="set pick" data-nav data-key="${key}">${name ? `<b>${name}</b>` : ''}<span class="opts" style="--n:${Object.keys(a).length}">${Object.entries(a).map(([v, [t]]) => `<button tabindex="-1" data-set="${v}"><span>${t}</span></button>`).join('')}</span><em></em></div>`
  : a === undefined ? `<div class="set flip" data-nav data-key="${key}"><b>${name}</b><em></em><i class="box">${svg('<path d="M10 34c6 4 10 10 13 17C30 32 42 17 58 6" stroke-width="10"/>')}</i></div>`
    : `<label class="set range" data-nav data-key="${key}"><b>${name}</b><input type="range" tabindex="-1" min="${a}" max="${b}" step="0.05"><em></em></label>`;

// ---- controls page ----
const HELP = [['lean', ['W', 'A', 'S', 'D'], 'Lean. The arrow keys work too.'], ['squeeze', ['Shift'], 'Hold tight. Steadier, throws your free arm the way you lean, stops him showing off. Uses up grip.'], ['hop', ['Space'], 'Nod to open the gate. Later, hop off before he throws you.'], ['menu', ['Esc'], 'This menu.'], ['menu', ['Mouse'], 'Drag to look around.'], ['menu', ['`'], 'Workshop panel, for tinkering.']];
function keyboard() {
  const U = 44, C = { lean: MUST, arm: DENIM, squeeze: RED, hand: SAGE, spur: DARK, hop: BROWN, menu: WHITE }, dark = 'squeeze hop'; let o = '';
  const key = (x, y, w, t, g) => (o += `<rect x="${x * U + 2}" y="${y * U + 2}" width="${w * U - 5}" height="${U - 5}" ${g ? `fill="${C[g]}" stroke-width="3"` : 'stroke-width="1.5" stroke-opacity=".35"'}/>${g ? `<path d="M${x * U + 3} ${y * U + U - 1}h${w * U - 6}" stroke-width="4"/><text x="${(x + w / 2) * U}" y="${y * U + 28}" font-size="${t.length > 1 ? 15 : 20}" fill="${dark.includes(g) ? CREAM : INK}">${t}</text>` : ''}`);
  [[['Esc', 1, 'menu'], [0, 0.5], 0, 0, 0, 0, [0, 0.5]], [['`', 1, 'menu'], 0, 0, 0, 0, 0, 0], [[0, 1.5], 0, ['W', 1, 'lean'], 0, 0, 0, [0, 0.5]], [[0, 1.75], ['A', 1, 'lean'], ['S', 1, 'lean'], ['D', 1, 'lean'], 0, 0, [0, 0.25]], [['Shift', 2.25, 'squeeze'], 0, 0, 0, 0, [0, 0.75]], [[0, 1.25], 0, ['Space', 4.75, 'hop']]]
    .forEach((r, y) => { let x = 0; r.forEach((k) => { const [t, w, g] = k || [0, 1]; if (t || w >= 0.6) key(x, y, w, t || '', g); x += w; }); });
  key(8.5, 4, 1, '↑', 'lean'); key(7.5, 5, 1, '←', 'lean'); key(8.5, 5, 1, '↓', 'lean'); key(9.5, 5, 1, '→', 'lean');
  o += `<path d="M396 0v22" stroke-width="3"/><path d="M360 70c0-32 12-46 36-46s36 14 36 46v34c0 26-12 42-36 42s-36-16-36-42z" fill="${WHITE}"/><path d="M361 76c22 6 48 6 70 0M396 25v54" stroke-width="2.4"/><path d="M390 42h12v20h-12z" fill="${RED}" stroke-width="2.4"/><path d="M348 112l-10 8 10 8M444 112l10 8-10 8" stroke-width="4"/>`;
  return svg(o, '0 0 464 266', 'board-keys');
}
const TIPS = ['Watch his head. It turns before the rest of him does.', 'Front end up, lean forward. Back end up, sit back.', 'Bones do not mend by themselves. Patch up in the pen.'];

export function makeUI(root, settings, on) {
  root.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".055" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".3" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 15 -3.6" result="s"/><feComposite in="d" in2="s" operator="in"/></filter></svg><div class="bar t"></div><div class="bar b"></div><div id="fade"></div>
  <div id="hud"><div id="top"><div id="cash">${PAPER}<b></b><span></span></div><div id="clock">0.0</div><div id="who"><b></b><span></span></div>
    <div id="next">${PAPER}<i class="now"></i><i class="track"><u></u></i><i class="then"></i><span></span></div></div>
   <div id="low"><div id="lowsay"></div><div id="slip">${PAPER}${TAPE}${HELP.slice(0, 3).map(([g, k, t]) => `<p>${k.map((x) => `<kbd class="${g}">${x}</kbd>`).join('')}<span>${{ lean: 'lean', squeeze: 'hold tight', hop: 'hop off' }[g]}</span></p>`).join('')}</div>
    <div id="dial"><div class="side l"><div id="saves"></div><div class="gauge" id="health"><b>Health <em></em></b><i><s></s><u></u></i></div></div><div id="buckle"></div>
     <div class="side r"><div id="cast">${PLASTER}<span>Arm in plaster</span></div><div class="gauge" id="grip"><b></b><i><u></u></i></div></div></div></div></div>
  <div id="title"><h1></h1><p></p></div><div id="line" aria-live="polite">${PAPER}<b></b><p></p></div><div id="skip"></div><div id="endbtns"></div>
  <div id="feed" role="log" aria-live="polite"></div><div id="watch"></div>
  <div id="say" role="status"></div><div id="toast" role="status">${PAPER}<span></span></div>
  <section class="board" id="pen" aria-label="The pen">${PAPER}${TAPE}<div class="in"><header><div class="purse"><b></b><span>in your pocket</span></div>${[['mh', 'Health'], ['ml', 'June']].map(([i, t]) => `<div class="meter" id="${i}"><b>${t}</b><i><s></s><u></u></i><em></em></div>`).join('')}<div class="fixes"></div></header><nav></nav><div class="page"></div><footer></footer></div></section>
  <section class="board" id="card" aria-label="How that went">${PAPER}${TAPE}<div class="in"></div></section>
  <div id="dim"></div>
  <section class="board" id="pause" role="dialog" aria-modal="true" aria-label="Menu">${PAPER}${TAPE}<div class="in"><div class="rail"><h1>Hold your horses</h1><div class="list"></div></div>
   <div class="pane" data-pane="controls"><button class="back" data-nav data-act="tab" data-val="menu" tabindex="-1">Back to the menu</button><h1>Controls</h1><div class="cols"><div>${keyboard()}<ul>${TIPS.map((t) => `<li>${t}</li>`).join('')}</ul></div><div><h2>The buckle is your balance</h2><div class="demo"></div><ol><li>Keep the dot inside the green ring.</li><li>When a key lights up, press it.</li><li>Let go when the dot is back in the middle. Hold too long and you tip the other way.</li></ol></div></div>
    <dl>${HELP.map(([g, k, t]) => `<dt>${k.map((x) => `<kbd class="${g}">${x}</kbd>`).join('')}</dt><dd>${t}</dd>`).join('')}</dl></div>
   <div class="pane" data-pane="settings"><button class="back" data-nav data-act="tab" data-val="menu" tabindex="-1">Back to the menu</button><h1>Settings</h1><div class="sets">${SETTINGS.map(([h, rows]) => `<div class="group"><h2>${h}</h2>${rows.map(row).join('')}</div>`).join('')}<div class="group"><h2>Start again</h2><button class="go alt" data-nav data-act="intro" tabindex="-1"><span>Watch the intro again</span></button><button class="go alt" data-nav data-act="ask" tabindex="-1"><span>New game</span></button></div></div></div></div>
   <div id="ask">${PAPER}<h2>Start over?</h2><p>You lose the cash, the clothes, the bulls and the toys. Your best times stay.</p><button class="go" data-nav data-act="keep" tabindex="-1"><span>Keep my game</span></button><button class="go alt" data-nav data-act="newgame" tabindex="-1"><span>Start over</span></button></div></section>
  <button id="menu" data-act="menu" tabindex="-1" aria-label="Menu, controls and settings"><span>Esc</span></button>
  <div id="load"><div class="chase"><svg viewBox="0 0 230 74" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><g stroke="${CREAM}" stroke-width="2.4" class="puff"><path d="M4 66c3-5 8-5 10 0M18 68c2-4 6-4 8 0M0 56c2-3 5-3 7 0"/></g><path d="M72 58c20 4 40-8 62-16" stroke="${TAN}" stroke-width="3"/><g class="drag"><path d="M30 60l-14 6M34 62l-15 9" stroke="${DENIM}" stroke-width="7"/><path d="M28 56h22c4 0 6 3 6 6s-3 5-6 5H30z" fill="${RED}"/><path d="M52 60l20-2" stroke="${RED}" stroke-width="6"/><circle cx="60" cy="64" r="6.5" fill="#e2a878"/><g class="hat"><path d="M44 45c6 4 22 3 27-1-3-2-5-1-7-1-1-6-3-8-6-8s-7 2-6 9c-3 0-6-1-8 1z" fill="${MUST}"/></g></g>
    <g class="leg a"><path d="M146 48v20M196 48v20" stroke-width="8"/></g><g class="leg b"><path d="M156 48v20M206 48v20" stroke-width="8"/></g><path d="M136 34c-9-4-10-14-6-20" /><path d="M134 40c0-14 12-16 28-14 12 1 20-8 34-8 10 0 16 8 16 18 0 12-8 18-22 18h-40c-10 0-16-4-16-14z" fill="${BROWN}"/><path d="M200 24c4-6 12-8 18-4l8 12c2 6-2 10-8 10h-8c-8 0-12-10-10-18z" fill="${BROWN}"/><path d="M206 20c-4-6-2-12 4-15 0 6 4 8 8 12z" fill="${CREAM}"/><circle cx="215" cy="28" r="2" fill="${INK}" stroke="none"/></svg></div><i class="rope"><u></u></i><p>Saddling up</p></div>`;
  for (const [k, ...a] of [['a', 7, 34, 42, 3.4], ['b', 91, 46, 60, 4.6], ['c', 333, 22, 7, 2.4], ['d', 77, 16, 4, 2]]) root.style.setProperty(`--cut-${k}`, cut(...a));
  const $ = (s, el = root) => el.querySelector(s), html = (el, h) => { el.innerHTML = h; return el; }, turnOn = (el, k, v) => el.classList.toggle(k, !!v), snd = (n) => on.sound?.(n);
  const bump = (el, k = 1.16) => { if (!calm()) el.animate([{ transform: `scale(${k})` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' }); };
  const pen = $('#pen'), card = $('#card'), pause = $('#pause'), ask = $('#ask'), endbtns = $('#endbtns'), wide = () => $('.rail', pause).offsetParent && $('.pane.on', pause)?.offsetParent;

  // ---- which board is up. The menu lies on top of whatever was there ----
  let base = null, tab = null, asking = false, cur = null, penTab = 'ride', penM = null, openedAt = 0; const kept = {};
  const id = (e) => e && `${e.dataset.act || e.dataset.key}:${e.dataset.val || ''}`;
  const scope = () => (asking ? ask : tab ? pause : base ? (base === 'pen' ? pen : card) : endbtns.classList.contains('on') ? endbtns : null);
  const items = () => { const s = scope(); return s ? [...s.querySelectorAll('[data-nav]')].filter((e) => !e.disabled && e.offsetParent && (asking || !ask.contains(e))) : []; };
  const mark = (el, scroll = true) => { cur?.classList.remove('cur'); cur = el || null; if (!cur) return; cur.classList.add('cur'); kept[asking ? 'ask' : tab || base] = id(cur); if (scroll) cur.scrollIntoView({ block: 'nearest' }); };
  const focus = (want) => { const it = items(); mark(it.find((e) => id(e) === want) || it.find((e) => e.matches('.go:not(.alt)')) || it[0]); };
  const draw = () => { turnOn(pen, 'on', base === 'pen' && !tab); turnOn(card, 'on', base === 'card' && !tab); turnOn(pause, 'on', tab); turnOn($('#dim'), 'on', tab); turnOn(ask, 'on', asking); turnOn(root, 'paused', tab); demo(!!tab); };

  function show(name) {
    if (name === 'pause') return ui.pause(); const was = base; tab = null; asking = false; base = name || null; if (base !== was) { openedAt = performance.now(); if (base) snd('open'); if (base === 'pen') { penTab = 'ride'; drawPen(); } }
    draw(); focus(base === 'pen' && was === 'pen' ? kept.pen : base === 'pen' ? 'ride:' : undefined);
  }
  function openPause(to = 'menu') {
    asking = false; if (!tab) snd('open'); const riding = $('#hud').classList.contains('on') && !base, story = root.classList.contains('cine'); tab = to;
    html($('.list', pause), [['resume', '', root.classList.contains('watching') ? 'Back to the show' : base === 'pen' ? 'Back to the pen' : 'Resume', ''], ['tab', 'controls', 'Controls', 'alt'], ['tab', 'settings', 'Settings', 'alt'], ...(root.classList.contains('watching') ? [['leave', '', 'Leave the stands', 'alt']] : [riding && ['restart', '', 'Start this ride again', 'alt'], base !== 'pen' && ['pen', '', story ? 'Skip this scene' : 'Back to the pen', 'alt'], ['ask', '', 'New game', 'alt']])].filter(Boolean).map(([a, v, t, c]) => `<button class="go ${c}${v && v === (to === 'menu' ? 'controls' : to) ? ' here' : ''}" data-nav data-act="${a}" data-val="${v}" tabindex="-1"><span>${t}</span></button>`).join(''));
    pause.dataset.tab = to; pause.querySelectorAll('.pane').forEach((p) => { const y = p.dataset.pane === (to === 'menu' ? 'controls' : to); turnOn(p, 'on', y); if (y) p.scrollTop = 0; }); sync(); draw();
    focus(to === 'menu' ? 'resume:' : wide() ? (to === 'settings' ? 'master:' : 'tab:controls') : to === 'settings' ? 'master:' : 'tab:menu');
  }
  const closePause = () => { tab = null; asking = false; snd('close'); draw(); focus(kept[base]); };

  // ---- presses, from keys and mouse alike ----
  const local = {
    menu: () => openPause(), tab: (v) => (tab ? openPause(v) : ((penTab = v), drawPen(), focus(`tab:${v}`))), controls: () => openPause('controls'),
    resume: () => { closePause(); on.act('resume'); }, pen: () => { closePause(); on.act('pen'); }, restart: () => { closePause(); on.act('restart'); }, intro: () => { closePause(); on.act('intro'); },
    ask: () => { asking = true; draw(); focus('keep:'); }, keep: () => { const back = tab === 'menu' ? 'ask:' : kept[tab]; asking = false; draw(); focus(back); }, newgame: () => { closePause(); on.act('newgame'); },
    card: () => { if (count) return finishCount(); on.act('card'); }, end: (v) => on.act('end', +v),
  };
  const press = (el) => { if (!el || el.disabled) return; if (el.dataset.key) return change(el, 1, true); snd('press'); const { act, val } = el.dataset; local[act] ? local[act](val) : on.act(act, val); };
  function change(el, d, wrap) {
    const k = el.dataset.key, input = $('input', el), opts = [...el.querySelectorAll('[data-set]')].map((b) => b.dataset.set);
    if (input) { if (wrap) return; settings[k] = clamp(+((settings[k] ?? 1) + d * (+input.max > 1 ? 0.1 : 0.05)).toFixed(2), +input.min, +input.max); } else if (opts.length) { const i = opts.indexOf(settings[k]) + d; settings[k] = opts[wrap ? (i + opts.length) % opts.length : clamp(i, 0, opts.length - 1)]; } else settings[k] = !settings[k];
    changed(k);
  }
  const changed = (k) => { sync(); snd('tick'); on.settings?.(k); };
  function sync() { // paint the settings page from the live object
    for (const [, rows] of SETTINGS) for (const [k, , a, , say] of rows) { const el = $(`[data-key="${k}"]`, pause), v = settings[k], input = $('input', el); if (input) { input.value = v; input.style.setProperty('--at', (v - input.min) / (input.max - input.min)); $('em', el).textContent = say(+v); } else if (a) { el.querySelectorAll('[data-set]').forEach((b) => turnOn(b, 'sel', b.dataset.set === v)); $('em', el).textContent = a[v]?.[1] || ''; } else { turnOn(el, 'yes', v); $('em', el).textContent = v ? 'On' : 'Off'; } }
  }
  root.addEventListener('mousedown', (e) => e.target.closest('button') && e.preventDefault()); // clicks never leave a focused button behind for Space to press twice
  root.addEventListener('click', (e) => { const o = e.target.closest('[data-set]'), b = e.target.closest('[data-act],.flip'); if (o) { const k = o.closest('[data-key]'); mark(k, false); settings[k.dataset.key] = o.dataset.set; return changed(k.dataset.key); } if (b && !b.disabled) { if (b.dataset.nav !== undefined) mark(b, false); press(b); } });
  root.addEventListener('pointermove', (e) => { const b = e.target.closest?.('[data-nav]'); if (b && b !== cur && !b.disabled && scope()?.contains(b)) mark(b, false); });
  root.addEventListener('input', (e) => { const k = e.target.closest('[data-key]')?.dataset.key; if (k) { settings[k] = +e.target.value; changed(k); } });
  root.addEventListener('change', (e) => e.target.blur?.());

  function move(dx, dy) { // nearest thing on screen in that direction
    const it = items(); if (!it.length) return; if (!it.includes(cur)) return focus(); const c = cur.getBoundingClientRect(); let best = null, score = 1e9;
    for (const e of it) { if (e === cur) continue; const r = e.getBoundingClientRect(), gap = dy ? (dy > 0 ? r.top - c.bottom : c.top - r.bottom) : dx > 0 ? r.left - c.right : c.left - r.right; if (gap < -6) continue; const off = dy ? Math.max(0, r.left - c.right, c.left - r.right) + Math.abs(r.left - c.left) * 0.15 : Math.max(0, r.top - c.bottom, c.top - r.bottom) * 3 + Math.abs(r.top - c.top) * 0.4; if (gap + off * 1.5 < score) { score = gap + off * 1.5; best = e; } }
    const box = cur.closest('.page,.in') === $('.in', card) ? $('.in', card) : cur.closest('.page') || (tab && $('.pane.on', pause)); // reading on by keyboard: scroll what is left before leaving the page
    if (dy && box && !box.contains(best) && (cur.closest('.rail') ? false : dy > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 4 : box.scrollTop > 4)) return box.scrollBy({ top: dy * box.clientHeight * 0.5, behavior: calm() ? 'auto' : 'smooth' });
    if (!best && dy) best = dy > 0 ? it[0] : it[it.length - 1]; if (best && best !== cur) { mark(best); snd('move'); }
  }
  function key(code) {
    if (!scope()) return false;
    if (code === 'Escape') { if (asking) local.keep(); else if (tab && tab !== 'menu' && !wide() && !$('.list', pause).offsetParent) openPause('menu'); else if (tab) local.resume(); else if (base) openPause(); else return false; return true; }
    const d = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }[code];
    if (d) { if (d[0] && cur?.dataset.key && !cur.matches('.flip')) change(cur, d[0]); else move(...d); return true; }
    if (code === 'Tab') { const it = items(); mark(it[(it.indexOf(cur) + 1) % it.length]); return true; }
    if (code === 'Space' || code === 'Enter') { if (base === 'card' && !tab && performance.now() - openedAt < 350) return true; press(items().includes(cur) ? cur : (focus(), cur)); return true; } // a panicked squeeze must not close the card
    return false;
  }

  // ---- the pen ----
  const meter = (el, v, w) => { $('u', el).style.transform = $('s', el).style.transform = `scaleX(${clamp(v / 100)})`; $('em', el).textContent = w; turnOn(el, 'low', v < 30); };
  function drawPen() {
    const m = penM; if (!m) return; const page = $('.page', pen), at = page.scrollTop, was = page.dataset.tab, shelf = m.shelf || [], got = new Map(shelf.map((s) => [s.id, s.name]));
    $('.purse b').textContent = money(m.cash); turnOn($('.purse'), 'low', m.cash < 20); meter($('#mh'), m.health, `${Math.round(m.health)}, ${word(m.health, FIT)}`); if (m.love != null) meter($('#ml'), m.love, word(m.love, LOVE)); $('#ml').hidden = m.love == null;
    html($('nav', pen), [['ride', 'Ride'], ['wear', 'Clothes'], ['toys', `Toys ${got.size}/${SHELF.length}`], ['friends', m.friends?.list.length ? `Friends ${m.friends.list.length}` : 'Friends']].map(([k, t]) => `<button class="${k === penTab ? 'here' : ''}" data-nav data-act="tab" data-val="${k}" tabindex="-1"><span>${t}</span></button>`).join('') + `<button class="link" data-nav data-act="controls" tabindex="-1">Controls<span> and settings</span> <kbd>Esc</kbd></button>`);
    const a = 'tabindex="-1" data-nav data-act', rate = (p) => (typeof p === 'number' ? `${money(p)} a second` : p), times = (p) => (typeof p === 'number' ? `pays x${p}` : p), sel = m.bulls.find((b) => b.sel) || m.bulls[0], rungs = m.ladder || ladder(sel.id), fix = Math.min(m.healCost || 0, m.cash);
    html($('.fixes', pen), `${m.health < 100 && m.healCost ? `<button class="go alt" ${a}="heal" ${fix >= 1 ? '' : 'disabled'}><span>Patch up, ${money(Math.max(1, fix))}</span><small>Bones do not mend by themselves.</small></button>` : ''}${m.treat ? `<button class="go alt" ${a}="treat" ${m.treat.afford ? '' : 'disabled'}><span>Buy June a corn dog, ${money(m.treat.cost)}</span><small>Buys patience. Dearer every time.</small></button>` : ''}`);
    html(page, { ride: () => `${m.goal || m.next ? `<div class="goal">${toyIcon('gerald')}<p><b>${m.goal || ''}</b>${m.next ? `<span>${m.next}</span>` : ''}</p></div>` : ''}${m.cast ? `<div class="plaster">${PLASTER}<p>Arm in plaster for ${many(m.cast, 'more ride')}. No throwing it.</p></div>` : ''}
      <div class="bulls">${m.bulls.map((b) => `<button class="row${b.sel ? ' sel' : ''}" ${a}="bull" data-val="${b.id}" ${b.open ? '' : 'disabled'}>${bullHead(b.id)}<b>${b.name}</b><em>${b.open ? rate(b.pay) : 'Locked'}</em><small>${b.open ? b.blurb : b.lock}</small>${b.open && b.best ? `<small class="best">Best ${secs(b.best)} s</small>` : ''}</button>`).join('')}</div>
      <h2>Hold on by</h2>${m.grips.map((g) => `<button class="row hold${g.sel ? ' sel' : ''}" ${a}="grip" data-val="${g.id}"><b>${g.name}</b><small>${g.perk || ''}</small><em>${times(g.pay)}</em></button>`).join('')}
      <ul class="how"><li><b>Seconds pay,</b> more on mean bulls and risky holds. Past four, a normal fall still leaves you ahead.</li><li><b>Falls cost.</b> Thrown early, you land hard and the doctor charges for it.</li><li><b>June wants a better toy each time.</b> Every ride without one wears her patience.</li></ul>`,
    wear: () => `<h2>What Wade wears</h2>${m.outfits.map((o) => `<button class="row wear${o.sel ? ' sel' : ''}" ${a}="outfit" data-val="${o.id}" ${o.owned || o.afford ? '' : 'disabled'}><b>${o.name}</b><em>${o.sel ? 'Wearing it' : o.owned ? 'Yours' : money(o.price)}</em><small>${o.note}</small>${!o.owned && !o.afford ? '<small class="best">Too dear</small>' : ''}</button>`).join('')}`,
    toys: () => `<h2>What June has so far</h2><div class="shelf">${SHELF.map((id) => { const t = rungs.find((x) => x.id === id), name = got.get(id); return `<div class="${name ? 'got' : ''}">${toyIcon(id)}<b>${name || (t ? `${secs(t.at)} s` : 'Not on this bull')}</b></div>`; }).join('')}</div><p class="note">The seconds are for ${sel.name}. Meaner bulls hand toys out sooner. Gerald only comes with Grandpa's Regret.</p><p class="note">A better toy cheers June up. The same old button does not. A corn dog buys time and costs double the next time. When her patience is gone, Colt is right there.</p>`,
    friends: () => { const f = m.friends || {}; return f.on ? `<h2>Send them this link</h2><p id="link" class="link-out">${esc(f.link)}</p><button class="go alt" ${a}="copy"><span>Copy the link</span></button>${f.home ? '<p class="note"><b>This link only works on this computer.</b> To invite friends, play the game at its web address.</p>' : ''}
      <h2>In the stands, ${f.list.length} of ${f.seats}</h2>${f.list.length ? f.list.map((p) => `<div class="row fan"><b>${esc(p.name)}</b><em>${money(p.cash)}</em><small>${p.bet ? `bets ${money(p.bet.a)} on ${BETS[p.bet.b][1]}` : 'has not bet yet'}</small></div>`).join('') : '<p class="note">Nobody yet. They get a seat as soon as they open the link.</p>'}<button class="go alt" ${a}="shut"><span>Close the gates</span><small>Everybody goes home.</small></button>`
      : `<h2>Ride in front of your friends</h2><ul class="how"><li><b>They watch live</b> in their own browser, on a computer or a phone. Nothing to install.</li><li><b>A cheer</b> gives you a little grip back.</li><li><b>Hats and roses</b> are love. A boot makes you wobble, and each of them has one a ride.</li><li><b>They bet play money</b> on how long you last.</li></ul><button class="go" ${a}="host" ${f.busy ? 'disabled' : ''}><span>${f.busy ? 'Opening the gates' : 'Open the gates'}</span></button>${f.error ? `<p class="note bad">${esc(f.error)}</p>` : ''}<p class="note">Your game and theirs talk to each other directly, so anyone with the link can see your internet address. Only send it to people you know.</p>`; } }[penTab]()); page.dataset.tab = penTab; page.scrollTop = was === penTab ? at : 0;
    html($('footer', pen), `<button class="go" ${a}="ride"><span>Get on ${sel.name}</span><i>Free</i></button><div class="two"><button class="go alt" ${a}="walk"><span>Walk away with ${money(m.cash)}</span><small>It is only a toy.</small></button><button class="go alt" ${a}="gift"><span>Buy her something else with it</span><small>She did say unicorn.</small></button></div>`);
  }

  // ---- after a ride ----
  let count = null; const finishCount = () => { const f = count; count = null; f?.(); };
  function drawCard(m) {
    const L = m.ladder, at = (s) => { const i = L.filter((t) => t.at <= s).length, a = i ? L[i - 1].at : 0; return ((i + (L[i] ? (s - a) / (L[i].at - a) : 0.8 * (1 - Math.exp((a - s) / a)))) / (L.length + 0.8)) * 100; }, next = L.find((t) => t.at > m.seconds), sum = [['You had', m.cashBefore, ''], [`${secs(m.seconds)} s on the bull`, m.pay, 'plus'], [m.bill ? 'The doctor' : 'No doctor needed', -m.bill, m.bill ? 'minus' : ''], [m.cash < 0 ? 'You owe' : 'You have', m.cash < 0 ? -m.cash : m.cash, 'tot' + (m.cash < 0 ? ' minus' : '')]];
    const text = (n, c) => (c === 'plus' ? '+' : c === 'minus' ? '-' : '') + money(Math.abs(n)), before = clamp((m.health + (m.damage || 0)) / 100), now = clamp(m.health / 100);
    html($('.in', card), `<div class="won"><div class="prize${m.toy ? '' : ' nix'}">${toyIcon(m.toy?.id)}</div><div><h1>${m.title}</h1><p>${m.sub || ''}</p>${m.best ? '<i class="stamp">Best ride yet</i>' : ''}</div></div>
     <div class="ruler"><div class="mark" style="--x:${at(m.seconds)}%"><i><b>${m.seconds.toFixed(1)} s</b></i></div><div class="tape-m"><u style="transform:scaleX(${at(m.seconds) / 100})"></u></div>${L.map((t) => `<span class="${t.id === m.toy?.id ? 'won-it' : t.at <= m.seconds ? 'past' : ''}" style="left:${at(t.at)}%">${toyIcon(t.id)}<em>${secs(t.at)}</em></span>`).join('')}</div>
     <p class="got">${m.toy ? `You won <b>${m.toy.name}</b>.${m.toyBetter ? ' Best one so far.' : ''}` : 'No prize.'}${next ? ` ${m.toy ? 'Next' : 'First'}, at ${secs(next.at)} s: ${next.name}.` : ' That was the last one on the shelf.'}</p>
     <table>${sum.map(([t, n, c]) => `<tr class="${c}"><td>${t}</td><td>${text(n, c)}</td></tr>`).join('')}</table>
     <div class="meter${m.health < 30 ? ' low' : ''}"><b>Health</b><i><s style="transform:scaleX(${before})"></s><u style="transform:scaleX(${now})"></u></i><em>${m.damage ? `${Math.round(m.health)}, down ${Math.round(m.damage)}` : `${Math.round(m.health)}, not a scratch`}</em></div>
     ${m.injury ? `<div class="plaster">${PLASTER}<p>${m.injury}</p></div>` : ''}${(m.lines || []).length ? `<dl class="lines">${m.lines.map(([l, v, c]) => `<dt>${l}</dt><dd class="${c || ''}">${v}</dd>`).join('')}</dl>` : ''}${m.news ? `<p class="news">${m.news}</p>` : ''}<button class="go" data-nav data-act="card" tabindex="-1"><span>${m.button || 'Back to the pen'}</span></button>`);
    // the sum adds itself up, one line after the other, half a second in all
    const cells = [...card.querySelectorAll('table td:last-child')], rows = [...card.querySelectorAll('tr')], t0 = performance.now(), mk = $('.mark', card); if (calm()) return; const end = (count = () => { rows.forEach((r) => (r.style.opacity = '')); cells.forEach((c, i) => (c.textContent = text(sum[i][1], sum[i][2]))); });
    mk.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${at(m.seconds)}%)` }], { duration: 280, easing: 'cubic-bezier(.23,1,.32,1)' });
    (function step() { if (count !== end) return; const t = performance.now() - t0 - 60; sum.forEach(([, n, c], i) => { const k = clamp((t - i * 130) / 160); rows[i].style.opacity = k ? 1 : 0.15; cells[i].textContent = text(n * k, c); }); if (t > 550) { finishCount(); bump(cells[3]); snd('sum'); } else requestAnimationFrame(step); })();
  }

  // ---- HUD: every writer remembers its last value, nothing is read back from the page ----
  const setDial = buckle($('#buckle')), grip = $('#grip'), health = $('#health'), track = $('#next'), T = (s) => { const n = $(s); return once((v) => (n.textContent = v)); }, S = (s, f) => { const n = $(s); return once((v) => (n.style.transform = f(v))); }, C = (el, c) => once((v) => turnOn(el, c, v));
  // a catch was used: one horseshoe drops off and the buckle jumps
  let had = 0, from = 0, goalAt = 0; const caught = (e) => { if (calm()) return; const g = html(document.createElement('i'), SHOE); e.prepend(g); const a = g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-1.2rem,-2.2rem) rotate(-140deg) scale(1.7)', opacity: 0 }], { duration: 290, easing: 'cubic-bezier(.23,1,.32,1)' }); a.onfinish = () => g.remove(); bump($('#buckle'), 1.12); };
  const put = { t: T('#clock'), riding: T('#cash b'), cash: T('#cash span'), bull: T('#who b'), outfit: T('#who span'), hp: S('#health u', (v) => `scaleX(${v})`), ghost: S('#health s', (v) => `scaleX(${v})`), hpn: T('#health em'), hplow: C(health, 'warn'), hold: S('#grip u', (v) => `translateX(${(v - 1) * 100}%)`), holdlow: C(grip, 'warn'), prog: S('#next u', (v) => `scaleX(${v})`), cast: C($('#cast'), 'on'), paid: C($('#clock'), 'q'), slip: C($('#hud'), 'waiting'), hints: C($('#hud'), 'hints'),
    grip: once((v) => ($('#grip b').textContent = v)), next: T('#next span'), saves: once((n) => { const e = html($('#saves'), `${SHOE.repeat(Math.min(n, 4))}<span>${n ? many(n, 'catch', 'es') : 'no catches'} left</span>`); turnOn(e, 'warn', !n); if (n < had) caught(e); had = n; }), then: once((v) => { html($('#next .then'), v ? toyIcon(v) : ''); }), now: once((v) => { const n = html($('#next .now'), v ? toyIcon(v) : ''); if (v) bump(n, 1.6); }) };
  function hudUpdate(m) {
    put.t(m.t.toFixed(1)); put.paid(!!m.qualified); put.slip(m.t <= 0.05); put.hints(m.hints !== false); put.riding(`+${money(m.riding)}`); put.cash(`${money(m.cash)} in pocket`); put.bull(m.bull || ''); put.outfit(m.outfit || '');
    const hp = Math.round(m.health) / 100; put.hp(hp); put.ghost(hp); put.hpn(Math.round(m.health)); put.hplow(hp < 0.3); put.hold(Math.round(m.hold * 100) / 100); put.holdlow(m.hold < 0.3 || m.loose > 0.65); put.grip(m.cocky > 0.5 ? 'Showing off! Pays double' : m.loose > 0.65 ? 'Seat is loose' : m.hold < 0.3 ? 'Grip is going' : `${m.grip.name}, x${m.grip.pay}`); put.cast(!!m.cast); put.saves(m.saves || 0);
    const n = m.nextToy; put.now(m.toyNow?.id || ''); put.then(n?.id || ''); put.next(n ? `next at ${secs(n.at)} s: ${n.name}` : 'nothing left to win, show off'); if (n?.at !== goalAt) { from = n && goalAt && n.at > goalAt && m.t > 0.2 ? goalAt : 0; goalAt = n?.at; } put.prog(n ? Math.round(clamp((m.t - from) / (n.at - from)) * 100) / 100 : 1);
    setDial(m);
  }

  // ---- the buckle on the controls page rides a small loop: tip, key lights, press, level ----
  const setDemo = buckle($('.demo')); let demoOn = false;
  function demo(run) {
    const f = { lean: [0, 0], safe: 0.4, fall: 1.05, turn: 0, want: {}, down: {} }, ease = (k) => k * k * (3 - 2 * k), go = run && !calm(); if (!go) { demoOn = false; setDemo({ ...f, lean: [0.1, 0.62], want: { S: 1 } }); return; } if (demoOn) return; demoOn = true; const t0 = performance.now();
    (function step() { if (!demoOn) return; const t = ((performance.now() - t0) / 1000) % 9, i = Math.floor(t / 2.25), u = (t % 2.25) / 2.25, [x, y, k] = [[0, 0.68, 'S'], [0.68, 0.05, 'A'], [-0.05, -0.68, 'W'], [-0.68, 0, 'D']][i], h = u < 0.4 ? ease(u / 0.4) : u < 0.55 ? 1 : u < 0.85 ? 1 - ease((u - 0.55) / 0.3) : 0; f.lean[0] = x * h; f.lean[1] = y * h; f.want = { [k]: h > 0.55 && u < 0.72 }; f.down = { [k]: u > 0.52 && u < 0.8 }; setDemo(f); requestAnimationFrame(step); })();
  }

  // ---- words over the picture ----
  const fit = (el, max, high) => { let s = max; el.style.fontSize = `${s}rem`; for (let i = 0; i < 24 && (el.scrollWidth > el.clientWidth + 1 || el.offsetHeight > innerHeight * high); i++) el.style.fontSize = `${(s *= 0.9)}rem`; };
  let sayT, toastT; const say = $('#say'), title = $('#title'), h1 = $('#title h1'); const refit = () => { if (say.textContent) fit(say, 2.9, 0.16); if (h1.textContent) fit(h1, 9, innerHeight > innerWidth ? 0.3 : 0.4); }; addEventListener('resize', refit);

  const ui = {
    get open() { return tab ? 'pause' : base; }, show, key, hudUpdate, toyIcon,
    pause: (to) => openPause(to), hud: (v) => turnOn($('#hud'), 'on', v), fade: (dark) => turnOn($('#fade'), 'off', !dark),
    pen(m) { penM = m; const over = tab, had = kept.pen; if (base === 'pen') { drawPen(); if (!over) focus(had); } else show('pen'); },
    card(m) { drawCard(m); show('card'); },
    say(t, ms = 900, where) { clearTimeout(sayT); if (!t) return say.classList.remove('on'); (where === 'low' ? $('#lowsay') : root).append(say); turnOn(say, 'low', where === 'low'); say.textContent = t; fit(say, 2.9, 0.16); void say.offsetWidth; say.classList.add('on'); if (ms) sayT = setTimeout(() => say.classList.remove('on'), ms); },
    toast(t, ms = 2200) { clearTimeout(toastT); const e = $('#toast'); if (t) $('span', e).textContent = t; turnOn(e, 'on', t); if (t) toastT = setTimeout(() => e.classList.remove('on'), ms); },
    feed(t) { const f = $('#feed'), e = document.createElement('p'); e.textContent = t; f.append(e); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => e.classList.add('off'), 3200); setTimeout(() => e.remove(), 3600); },
    // the friend's end of the link: a ticket to fill in, then a seat with things to throw
    watch(m) {
      turnOn(root, 'watching', true); const el = $('#watch'), at = el.dataset.stage === m.stage, b = 'tabindex="-1" data-act', others = (m.people || []).filter((p) => p.name !== m.name); el.dataset.stage = m.stage;
      const ticket = (h, p, more = '') => { if (!at || !more) html(el, `<div class="ticket">${PAPER}${TAPE}<div class="in"><h1>${h}</h1><p>${p}</p>${more}</div></div>`); };
      if (m.stage === 'join') return ticket('Admit one', 'Wade is about to ride a bull. You are here to watch.', `<label>Your name <input maxlength="14" value="${esc(m.name)}" placeholder="Friend" autocomplete="off" spellcheck="false"></label><button class="go" ${b}="sit"><span>Take a seat</span></button>`);
      if (m.stage === 'busy') return ticket('Finding your seat', 'Mind the popcorn.'); if (m.stage === 'full') return ticket('Standing room only', 'All the seats are taken. Try again later.', `<button class="go" ${b}="leave"><span>Ride my own bull</span></button>`);
      if (m.stage !== 'seat') return ticket(m.stage === 'shut' ? 'The gates are closed' : 'Nobody here', m.stage === 'shut' ? 'The rider has gone home. Ask for a new link.' : 'Nobody is riding behind this link. It works while your friend has the gates open.', `<button class="go" ${b}="leave"><span>Ride my own bull</span></button>`);
      html(el, `<div class="stand">${m.note ? `<p class="told">${esc(m.note)}</p>` : ''}
        <div class="bets${m.open ? '' : ' shut'}"><p><b>${esc(m.name)}</b> <em>${money(m.cash ?? 0)}</em><span>${m.open ? `How long will he last on ${m.bull}?` : m.bet ? `You have ${money(m.bet.a)} on ${BETS[m.bet.b][1]}` : 'Bets are closed'}</span></p>${m.open ? `<div class="opts4">${m.bets.map((x, i) => `<button class="bet${m.bet?.b === i ? ' sel' : ''}" ${b}="bet" data-val="${i}" ${m.stake > m.cash ? 'disabled' : ''}><b>${x.name}</b><small>pays x${x.odds}</small></button>`).join('')}<button class="bet stake" ${b}="stake"><b>${money(m.stake)}</b><small>change the bet</small></button></div>` : ''}</div>
        <div class="throws"><button class="go" ${b}="cheer"><span><kbd>C</kbd>Cheer</span></button>${[['hat', 'Hat'], ['rose', 'Rose']].map(([k, t], i) => `<button class="go alt" ${b}="throw" data-val="${k}"><span><kbd>${i + 1}</kbd>${t}</span></button>`).join('')}<button class="go alt" ${b}="throw" data-val="boot" ${m.riding && m.boots ? '' : 'disabled'}><span><kbd>3</kbd>Boot</span></button></div>
        <p class="with">${others.length ? `Next to you: ${others.map((p) => `${esc(p.name)}${p.bet ? ` (${money(p.bet.a)} on ${BETS[p.bet.b][1]})` : ''}`).join(', ')}` : 'You have the stand to yourself'}</p></div>`);
    },
    line(who, t) { const e = $('#line'); turnOn(e, 'on', t); if (t) { $('b', e).textContent = who || ''; $('b', e).className = (who || 'none').toLowerCase().split(' ')[0]; $('p', e).textContent = t; } },
    title(big, small) { turnOn(title, 'on', big); if (big) { h1.textContent = big; $('p', title).textContent = small || ''; refit(); } },
    cine(v, hint = '<kbd>Space</kbd> next <kbd>X</kbd> skip <kbd>Esc</kbd> menu') { turnOn(root, 'cine', v); html($('#skip'), hint); },
    endButtons(list) { const l = list || []; html(endbtns, l.map((b, i) => `<button class="go${b.alt ? ' alt' : ''}" data-nav data-act="end" data-val="${i}" tabindex="-1"><span>${b.label}</span></button>`).join('')); turnOn(endbtns, 'on', l.length); if (l.length) { $('#line').classList.remove('on'); if (!base && !tab) focus(); } },
    loading(p = 0, t) { const l = $('#load'); if (t) $('p', l).textContent = t; $('.rope u').style.transform = `scaleX(${clamp(p)})`; $('.chase').style.transform = `translateX(${clamp(p) * 100 - 100}%)`; turnOn(l, 'off', p >= 1); },
  };
  ui.loading(0); sync(); demo(false); return ui;
}
