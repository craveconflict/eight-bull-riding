# Outside files used

| File | What | Source | Licence |
|---|---|---|---|
| vendor/three.core.js, vendor/three.module.min.js | three.js 0.188.0 | cdn.jsdelivr.net/npm/three | MIT |
| vendor/peerjs.min.js | PeerJS 1.5.5, connects friends who watch | cdn.jsdelivr.net/npm/peerjs | MIT |
| models/bull.glb | Rigged bull | Quaternius, poly.pizza/m/a8PIIYwF7r | CC0 |
| models/farmer.glb | Rigged man, hat head | Quaternius, poly.pizza/m/7pn3R6hPvE | CC0 |
| models/casual.glb | Rigged man | Quaternius, poly.pizza/m/kZ3DmIoGip | CC0 |
| models/suit.glb | Rigged man | Quaternius, poly.pizza/m/JFrLIKqvCH | CC0 |
| models/swat.glb | Rigged man | Quaternius, poly.pizza/m/Btfn3G5Xv4 | CC0 |
| models/astronaut.glb | Rigged man | Quaternius, poly.pizza/m/3hC2i0CTuO | CC0 |
| models/woman.glb | Rigged woman | Quaternius, poly.pizza/m/nIItLV9nxS | CC0 |
| models/worker.glb | Rigged man | Quaternius, poly.pizza/m/Yg2bQZO6Hj | CC0 |
| models/punk.glb | Rigged man | Quaternius, poly.pizza/m/BTALZymknF | CC0 |
| models/king.glb | Rigged man | Quaternius, poly.pizza/m/I1gTjmuK2m | CC0 |
| models/adventurer.glb | Rigged man | Quaternius, poly.pizza/m/5EGWBMpuXq | CC0 |
| models/hoodie.glb | Rigged man | Quaternius, poly.pizza/m/gKLBoRsyKe | CC0 |
| models/beach.glb | Rigged man | Quaternius, poly.pizza/m/DojKLcO34E | CC0 |
| models/lady1.glb | Rigged woman | Quaternius, poly.pizza/m/qJ2gsTUBHL | CC0 |
| textures/planks.jpg | Packed from rough_wood | polyhaven.com/a/rough_wood | CC0 |
| textures/dirt.jpg | Packed from raked_dirt, clods added | polyhaven.com/a/raked_dirt | CC0 |
| textures/sand.jpg | Packed from dry_ground_01 | polyhaven.com/a/dry_ground_01 | CC0 |
| textures/rock.jpg | Packed from cliff_side | polyhaven.com/a/cliff_side | CC0 |
| textures/metal.jpg | Packed from rusty_painted_metal | polyhaven.com/a/rusty_painted_metal | CC0 |
| textures/leather.jpg | Packed from brown_leather | polyhaven.com/a/brown_leather | CC0 |
| sounds/ (crowd) | Cut from "Clapping hurray" and "Applause after a concert" | commons.wikimedia.org | Public domain, CC0 |
| sounds/ (hooves) | Cut from "Six Horses Galloping By" | commons.wikimedia.org | CC0 |
| sounds/ (bell) | Cut from "Cowbell" | commons.wikimedia.org | Public domain |
| voices/ | 203 spoken lines, made on this computer with the Kokoro-82M speech model (voices michael, onyx, fenrir, puck, eric, echo, santa, heart, bella, george, some blended) | huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX, model by hexgrad | Apache 2.0 |

The rigs are shrunk with `node tools/slim.mjs` (21 MB to 6 MB): unused clips and attributes dropped, shapes untouched.
Texture files are not plain photos: red is shade, green is height, blue is where the paint is worn off. src/materials.js reads them.

Made in code here: every arm, hand and sleeve (the rigs' own were too coarse to bend well), the toys, faces and expressions, bull rope and bell, arena, fairground, sky, dust, skirt, all other textures,
music and most sounds, all riding, bull and falling motion. The crowd is baked from the rigs above. Walk, wave, idle and get-up come with the character rigs.

Buck timing was measured by eye, frame by frame, from PBR's "Top Rides of 2024 PBR Teams" video. No footage is used.

The music is played by instruments made in code, in our own arrangements of old tunes whose copyright has run out (the list is `TUNES` in src/audio.js).
The voices are computer voices, not recordings of actors.
