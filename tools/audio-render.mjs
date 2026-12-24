// Sounds to WAV files, for measuring what cannot be heard here.
//   node tools/audio-render.mjs <outdir> [name part]          every built in effect, bed, instrument note and part of a song, straight from src/audio.js (the ride has a channel per layer after left and right)
//                                                               one player alone: name part 'only|ride|0|fiddle' works too
//   node tools/audio-render.mjs <outdir> --chrome <port>      whole mixes (songs, a ride, talking over music, recordings) through the real mixing desk
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [out, a, b, only] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const wav = (file, chs) => { const n = chs[0].length, c = chs.length, h = Buffer.alloc(44), d = new Float32Array(n * c); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) d[i * c + k] = chs[k][i]; const by = Buffer.from(d.buffer); h.write('RIFF', 0); h.writeUInt32LE(36 + by.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(c, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(44100 * 4 * c, 28); h.writeUInt16LE(4 * c, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(by.length, 40); writeFileSync(path.join(out, file.replace(/[^\w.-]+/g, '_') + '.wav'), Buffer.concat([h, by])); };
if (a !== '--chrome') {
  const m = await import('../src/audio.js'), N = m.NAMES, jobs = [...N.fx.flatMap((n) => Array.from({ length: N.takes(n) }, (_, i) => `fx|${n}|${i}`)), ...N.loops.map((n) => 'loop|' + n), ...N.inst.flatMap((n) => (/bass|slap|tuba|jaw/.test(n) ? [36, 43] : [55, 67, 79]).map((k) => `note|${n}|${k}|1`)), ...N.songs.flatMap((n) => Array.from({ length: N.parts(n) }, (_, i) => `song|${n}|${i}`))];
  for (const j of a?.startsWith('only|') ? [a] : jobs) if (!a || j.includes(a)) wav(j.slice(0, 40), m.render(j)); process.exit(0);
}
const dir = mkdtempSync(path.join(tmpdir(), 'aud-')), p = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const end = (c) => { p.kill(); setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(c); }, 200); }; setTimeout(() => { console.error('timed out'); end(1); }, 170000).unref();
process.on('uncaughtException', (e) => { console.error(e.message); end(1); }); // never leave a hidden Chrome behind
const port = await new Promise((r) => { let s = ''; p.stderr.on('data', (d) => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); });
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = {}; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) return wait[m.id]?.(m); if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description); if (m.method === 'Runtime.consoleAPICalled') console.log('page:', m.params.args.map((x) => x.value ?? x.description).join(' ')); };
const cdp = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), run = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Page.navigate', { url: `http://localhost:${b}/test/audio-board.html` }); await new Promise((r) => setTimeout(r, 900));
const mixes = await run('return Object.keys(window.MIXES)');
for (const name of mixes) { // fetched in slices, big socket messages stall
  if (only && !only.split(',').some((o) => name.includes(o))) continue; const t = Date.now(), n = await run(`window.B = await window.bounce(${JSON.stringify(name)}); return window.B[0].length`), chs = [];
  for (const c of [0, 1]) { const x = new Float32Array(n); for (let i = 0; i < n; i += 2 ** 17) { const s = Buffer.from(await run(`const u = new Uint8Array(window.B[${c}].slice(${i}, ${i + 2 ** 17}).buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);`), 'base64'); x.set(new Float32Array(s.buffer.slice(s.byteOffset, s.byteOffset + s.length)), i); } chs.push(x); }
  wav('mix_' + name, chs); console.log(name, Date.now() - t, 'ms');
}
end(0);
