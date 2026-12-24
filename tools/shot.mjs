// Headless screenshots and checks with the installed Chrome. No packages.
//   node tools/shot.mjs <url> <out.png> [--size 1280x800] [--wait 2500] [--eval "js"] [--after 300] [--n 4 --every 500]
// --wait runs before --eval, --after runs between --eval and the picture. --n takes several pictures (out-0.png ...).
// Prints the value of --eval, then every console error the page raised.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [url, out, ...rest] = process.argv.slice(2), opt = {}; for (let i = 0; i < rest.length; i += 2) opt[rest[i].slice(2)] = rest[i + 1];
const [w, h] = (opt.size || '1280x800').split('x').map(Number), dir = mkdtempSync(path.join(tmpdir(), 'shot-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${w},${h}`, '--hide-scrollbars', '--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const end = (c) => { p.kill(); setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(c); }, 200); };
setTimeout(() => { console.error('timed out'); end(1); }, +(opt.timeout || 90000)).unref();
const port = await new Promise((r) => { let s = ''; p.stderr.on('data', (d) => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); });
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = {}, errs = []; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) return wait[m.id]?.(m); if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' ')); };
const cdp = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await cdp('Page.navigate', { url });
await sleep(+(opt.wait || 2500));
if (opt.eval) { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${/\breturn\b/.test(opt.eval) ? opt.eval : 'return (' + opt.eval + ')'}})()`, awaitPromise: true, returnByValue: true }); console.log(r.result.exceptionDetails ? 'EVAL FAILED ' + r.result.exceptionDetails.exception?.description : JSON.stringify(r.result.result.value)); await sleep(+(opt.after || 300)); }
for (let i = 0; i < +(opt.n || 1); i++) { if (i) await sleep(+(opt.every || 500)); const r = await cdp('Page.captureScreenshot', { format: out.endsWith('.jpg') ? 'jpeg' : 'png', ...(out.endsWith('.jpg') ? { quality: 88 } : {}) }); writeFileSync(opt.n ? out.replace(/(\.\w+)$/, `-${i}$1`) : out, Buffer.from(r.result.data, 'base64')); }
if (errs.length) console.log('PAGE ERRORS\n' + [...new Set(errs)].slice(0, 12).join('\n')); end(0);
