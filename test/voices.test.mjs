// node test/voices.test.mjs   Every line somebody says in a scene has a recording, and no recording is left over.
import assert from 'node:assert'; import { readFileSync, existsSync } from 'node:fs';
const at = (p) => new URL(p, import.meta.url), ix = JSON.parse(readFileSync(at('../voices/index.json'))), read = (p) => readFileSync(at(p), 'utf8').replaceAll("\\'", "'"), src = read('../src/scenes.js'), all = src + read('../src/audio.js');
const said = [...src.matchAll(/(?:say\(|\[)\s*'(Wade|June|Colt|Clown|Helper|Medic|Doctor)',\s*(?:"([^"]*)"|'((?:[^']|'(?![,)\]]))*)')/g)].map((m) => `${m[1]}|${m[2] ?? m[3]}`); assert(said.length > 100, 'found the script');
assert.deepEqual(said.filter((k) => !ix[k]), [], 'lines without a voice'); assert.deepEqual(Object.keys(ix).filter((k) => !all.includes(k.split('|')[1]) && !/Biscuit|Tax Season|Regret/.test(k)), [], 'voices nobody uses');
for (const [k, [f, s]] of Object.entries(ix)) assert(existsSync(at('../voices/' + f)) && s > 0.2 && s < 8, k); console.log(`voice checks passed, ${said.length} lines in scenes, ${Object.keys(ix).length} recordings`);
