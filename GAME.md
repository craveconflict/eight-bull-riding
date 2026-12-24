# EIGHT (working title)

A light 3D browser game. Open a link, ride a bull with the keyboard, get paid by the second, pay the doctor when you
land badly. Friends open the same link and watch live.

## Core loop

1. Pick a bull and a hold. Rides are free. Harder bulls and riskier holds pay more.
2. Ride. Every second pays more than the last. Seconds also win a toy for June.
3. After 8 seconds, hop off clean, or hang on for more money and a better toy.
4. Thrown? A normal fall is a plaster. A wreck (thrown cold, down in the well, or launched) is an ambulance.
5. Spend it on clothes, healing, or corn dogs that buy June's patience. Then ride again.

**Money rule:** the earlier he is thrown, the harder he lands and the dearer the doctor. The nearer he gets to a full ride (10, 11 and
12 seconds on the three bulls), the softer the fall. From four seconds an ordinary fall is always a profit. A wreck is not.
**Win:** 12 seconds on Grandpa's Regret wins Gerald. **Season over:** health gone, money gone, June gone, or you walk away.
A new game starts from nothing: cash, clothes, bulls and toys all go. Only best times stay.

## Toys (seconds on Biscuit; meaner bulls win them sooner)

Button 1, sock with eyes 2, potato in a hat 3.5, duck with no neck 5, half a frog 6.5, Keith the very small horse 8,
bear that has seen things 11, angry goose 15, long llama 20. Gerald only on Grandpa's Regret.
June's patience drops with every ride that brings nothing better. At zero she leaves with Colt.

## Story

Wade is broke and in love. June wants Gerald, a giant white toy unicorn, the grand prize at the county fair.
Colt is tall, polite and always nearby.

| Ending | When |
|---|---|
| He died | Health at zero, always |
| Colt | June's patience gone: he never got the time, so she leaves with Colt |
| Flat broke | Money gone, the bull is wearing his hat |
| Walked away | He quits. They argue. She leaves with Colt. He finishes the corn dog |
| Gerald is going home | 12 seconds on Grandpa's Regret |

Between rides: June gets the toy, the doctor plasters an arm (three rides, no arm throws), the clown returns a tooth,
the bull keeps the hat, the stretcher leaves without him, a hospital visit after a bad wreck.
Whoever loses, loses his hat to that bull. The same bull wears it in the pen from then on, next season too.

**Wade** is dry and unbothered. He never begs. **June** knows what she wants and leaves on her own feet.

## Outfits

| Outfit | Good | Bad |
|---|---|---|
| Work clothes | Free | Nothing special |
| Date-night shirt | Leans faster | Falls hurt 15% more |
| Lucky suit | Pays 40% more | Slippery, weaker hold |
| Riot gear | 55% less damage | Slow to lean |
| Moon suit | Softens every buck | Very slow to lean, weak arm save |

## Controls (keyboard only, mouse just looks around)

| Key | Does |
|---|---|
| W / S | Weight forward / back |
| A / D | Weight left / right |
| Shift | Hold tight: steadier, throws the free arm the way he leans, stops him showing off. Burns grip |
| Space | Nod to open the gate. After a second, hop off: clean from 8 seconds |
| Esc | Menu: controls, settings, new game |

A held key is a posture, not a shove: he leans there and steadies himself. Let go when the dot is centred.
The lit keys are the ones he needs. Miss them, or hold one and hope, and he comes loose: hands off the keys lasts under a
second, one key held about two.

**Showing off:** after about six seconds he starts waving his arm. Pay doubles, the arm drags him to one side, and it happens
more often the longer he stays on.

## Physics rule

Nothing is a canned "you fell" animation. The bull's back really moves, the rider feels that acceleration, and the body
answers it:

- Front end rises: you are thrown back, so lean forward.
- Front end drops and the hind legs kick: you are thrown forward, so sit back.
- Spin: you are thrown to the outside, so lean to the inside. Too far and you drop "down in the well".
- **Out of the gate** he leaps forward and leaves you behind, so W is lit before it opens.
- **Bracing:** the right key braces him front to back and side to side. Not braced, the bull throws him almost three times as hard.
- The bull's head turns about a quarter of a second before the body. Watching the head is how you read it.

## Grips

| Hold | What it gives | Pay |
|---|---|---|
| Bull rope | Catches you twice when you slip | x1 |
| Mane | You lean faster, catches you once | x1.3 |
| Horns | Lean against a spin to slow it, nothing catches you | x1.8 |

## Difficulty

Greenhorn (softer, one more catch, pays 0.8), Cowboy, Legend (harder, one catch fewer, pays 1.5). Tuned with test riders in
`test/riders.mjs`; the one called "you" was fitted to a real player's first six rides.

## Towns (each one changes a rule, not just the paint)

1. **Dusty county fair**: learn the rhythm.
2. **Neon bar**: mechanical bull, a human operator who cheats.
3. **Pamplona**: the bull runs through streets; duck signs and balconies.
4. **Vegas finals**: spinners, judges, huge crowd.
5. **Spike canyon**, then **lava pit**: where you land matters, armour and healing matter.

## Friends

In the pen, Friends, Open the gates: the game makes a link. Whoever opens it takes a seat (12 at most) and sees the same ride
live, a quarter of a second behind, on a computer or a phone. They need nothing installed and their own season is not touched.

| A friend can | What it does |
|---|---|
| Cheer | The crowd goes up and Wade gets a little grip back. Once a second at most |
| Throw a hat or a rose | Lands in the ring. Love only |
| Throw a boot | One per ride. Hits after a second and makes him wobble |
| Bet play money | $10, 25 or 50 on under 3, 3 to 8, 8 to 12, or 12 seconds and more. Closes with the gate. Meaner bulls pay more for long rides |

The rider's game runs everything and checks whatever comes in (names, stakes, how often). It sends 25 pictures of the ride a second,
straight to each friend; a public PeerJS server only introduces them. `test/friends.html` plays both sides next to each other,
`?real=1` over the internet.

## Art direction: "Late sun, toy leather"

- **Look:** real proportions and real movement, faceted low-poly people and animals on proper
  rigs, with expressive faces. No over-smooth AI look. Elbows and knees can only bend the way real ones do.
- **Palette:** dirt #B98B5E, cream #F3E2C0, barn red #A63D2F, denim #3E5C76, sage #7C8B5A, mustard #E0A93B, ink #2B1D16.
- **Light:** one low, warm sun from the left. Cool sky fill. Dust in the air.
- **Shapes:** heavy front, narrow hips on the bull; long lean triangle on the rider.
- **Interface:** rodeo objects, not app cards: brass belt buckle for balance, a fraying rope for grip, paper stubs.
- **References:** the rodeo photo (pose, gear, dirt), the animated bull still (big readable silhouette, bold lean), the
  bar photo (town 2 colour), Extreme Pamplona (instant readable stakes, one-screen simplicity).

## Built so far

One arena with a working chute and gate, real crowd, gate man, two men on the deck, clown and June at the rail; three bulls
that walk, trot and run; three holds, five outfits, ten toys, twelve story scenes, recorded voices, a string band, Esc menu,
debug menu. Arms and hands are our own shapes on the rigs' bones (src/arms.js, src/hands.js); `test/arms-wall.html` shows them all
close up and `test/arms-check.html` measures them. The distance is painted once and blurred, so a ride draws about 220 thousand triangles.

Voices: `voices/` holds one file per line, `node test/voices.test.mjs` checks that no line is without one. Change a line in
src/scenes.js and it stays silent (subtitle only) until it is made again with
`tools/voices.py`.

**Online:** GitHub Pages serves the `main` branch of the public project as it is. Commit and push to update it.

**Not in it yet:** other towns, spikes and lava.
