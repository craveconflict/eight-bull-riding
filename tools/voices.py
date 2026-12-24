# Makes spoken lines for the game with the free Kokoro-82M model, in the same voices as the rest.
#   python3 tools/voices.py <model folder> "Wade|calm|That's my hat." "June|happy|Woo!"
# The model folder needs model_quantized.onnx and the voice .bin files from huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX (Apache 2.0).
# Needs numpy, onnxruntime, soundfile and piper-tts (only for its pronunciation data), and ffmpeg. Then run: node test/voices.test.mjs
import sys, re, json, os, subprocess, tempfile
CAST = { # voice mix, speed, pitch, british
 'Wade': ({'am_michael': .75, 'am_onyx': .25}, .96, .97, 0), 'June': ({'af_heart': .65, 'af_bella': .35}, .93, 1, 0), 'Colt': ({'am_onyx': .8, 'am_fenrir': .2}, .92, .94, 0),
 'Announcer': ({'am_puck': .75, 'am_fenrir': .25}, .9, 1, 0), 'Clown': ({'am_echo': .7, 'am_eric': .3}, .92, .95, 0), 'Doctor': ({'bm_george': 1}, .98, 1, 1), 'Medic': ({'am_eric': 1}, 1, .98, 0),
 'Helper': ({'am_puck': 1}, .98, 1.05, 0), 'Gate': ({'am_onyx': .55, 'am_santa': .45}, .92, .92, 0)}
MOOD = {'flat': .95, 'calm': .97, 'happy': 1.04, 'awe': .95, 'grit': 1.06, 'shock': 1.08, 'sad': .9, 'fond': .96, 'worry': 1.02, 'smug': .96, 'wry': .98}
VOC = dict(zip(';:,.!?', range(1, 7))) | dict(zip('—…"()“” \u0303ʣʥʦʨᵝꭧAI', range(9, 26))) | {'O': 31, 'Q': 33, 'S': 35, 'T': 36, 'W': 39, 'Y': 41, 'ᵊ': 42} | dict(zip('abcdef', range(43, 49))) | dict(zip('hijklmnopqrstuvwxyzɑɐɒæ', range(50, 73)))
VOC |= {'β': 75, 'ɔ': 76, 'ç': 78, 'ð': 81, 'ʤ': 82, 'ə': 83, 'ɚ': 85, 'ɛ': 86, 'ɜ': 87, 'ɡ': 92, 'ɪ': 102, 'ŋ': 112, 'θ': 119, 'ɹ': 123, 'ɾ': 125, 'ʃ': 131, 'ʧ': 133, 'ʊ': 135, 'ʌ': 138, 'ʒ': 147, 'ʔ': 148, 'ˈ': 156, 'ˌ': 157, 'ː': 158, 'ᵻ': 177}
SAME = [('ʔˌn̩', 'tn'), ('ʔn̩', 'tn'), ('n̩', 'ᵊn'), ('l̩', 'ᵊl'), ('aɪ', 'I'), ('aʊ', 'W'), ('dʒ', 'ʤ'), ('tʃ', 'ʧ'), ('eɪ', 'A'), ('ɔɪ', 'Y'), ('əl', 'ᵊl'), ('ɚ', 'əɹ'), ('r', 'ɹ'), ('x', 'k'), ('ç', 'k'), ('ɐ', 'ə'), ('\u0303', '')]
US, GB = [('oʊ', 'O'), ('ɜːɹ', 'ɜɹ'), ('ɜː', 'ɜɹ'), ('ɪə', 'iə'), ('ː', ''), ('ɾ', 'T')], [('eə', 'ɛː'), ('iə', 'ɪə'), ('əʊ', 'Q'), ('oʊ', 'Q')]
def main(folder, lines):
    import numpy as np, onnxruntime as ort, soundfile as sf
    from piper.phonemize_espeak import EspeakPhonemizer
    ph, run, out = EspeakPhonemizer(), ort.InferenceSession(os.path.join(folder, 'model_quantized.onnx'), providers=['CPUExecutionProvider']), os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'voices')
    ix = json.load(open(os.path.join(out, 'index.json')))
    for line in lines:
        who, mood, text = line.split('|', 2); mix, speed, pitch, gb = CAST[who]
        p = re.sub(r'\([a-z\-]+\)', '', ' '.join(''.join(x) for x in ph.phonemize('en-gb-x-rp' if gb else 'en-us', text)))
        for a, b in SAME + (GB if gb else US): p = p.replace(a, b)
        ids = [VOC[c] for c in p if c in VOC]; style = sum(np.fromfile(os.path.join(folder, n + '.bin'), dtype=np.float32).reshape(-1, 1, 256) * w for n, w in mix.items())[min(len(ids), 509)]
        a = run.run(None, {'input_ids': np.array([[0] + ids + [0]], dtype=np.int64), 'style': style.astype(np.float32), 'speed': np.array([speed * MOOD.get(mood, 1)], dtype=np.float32)})[0].squeeze()
        on = np.where(np.convolve(np.abs(a), np.ones(480) / 480, 'same') > .012)[0]; a = a[max(0, on[0] - 700):on[-1] + 2200]; loud = a[np.abs(a) > .02]
        a = np.tanh(a * .0945 / np.sqrt((loud ** 2).mean())) * .95; g = 288; a[:g] *= np.linspace(0, 1, g); a[-g * 3:] *= np.linspace(1, 0, g * 3)
        key = f'{who}|{text}'; name = ix[key][0] if key in ix else f'{who.lower()}{max(int(re.sub(chr(92) + "D", "", v[0][:-4])) for v in ix.values()) + 1:03d}.mp3'
        with tempfile.NamedTemporaryFile(suffix='.wav') as t: sf.write(t.name, a, int(24000 * pitch)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-ac', '1', '-ar', '24000', '-b:a', '48k', os.path.join(out, name)], check=True)
        ix[key] = [name, round(len(a) / 24000 / pitch, 2)]; print(name, ix[key][1], 's', p)
    json.dump(ix, open(os.path.join(out, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
if __name__ == '__main__': main(sys.argv[1], sys.argv[2:]) if len(sys.argv) > 2 else print(__doc__ or open(__file__).read().split('import')[0])
