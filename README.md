# ARUNIKA ISLES: 12 districts to discover, 8-quest island chain, 24 star shards, 6 vista points, Islander levels, jeep + sailboat, ring-road traffic, living townsfolk and animals, day cycle, compass, detailed minimap and full island map

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Arif201501/arunika-isles-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Arif201501/arunika-isles-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A whole island open world in the browser: **12 named districts and
landmarks to discover**, one **8-step quest chain** that carries you to
every corner, **24 star shards** and **6 vista points** hidden off the
roads, an **Islander level** that rises with every quest, shard,
district and vista, an **orange jeep** with dust and momentum for the
ring road and a **sailboat** for the water, **7 traffic cars**, **16
wandering townsfolk** who talk, sheep, ducks and plaza cats, offshore
islets and passing sailboats on the horizon, a turning **day cycle**
with lamps at dusk, a **compass strip**, a detailed live **minimap**
and a **full island map** with your route drawn on it, and an original
procedural island melody. Plain static files, no library, no network
request, works offline.

## The island (12 places, one ring road)

- **Old Town Plaza** — clock tower, fountain, market bunting, Elder Mira.
- **Market Row** — 5 striped stalls, goods crates, festival flags.
- **Harbour** — red-and-white lighthouse with a sweeping beam, pier, boats.
- **Pine Forest** — dense pines, cabins, the forest sign.
- **Castle Hill** — twin towers, banners, battlements, the final bell.
- **Snow Peak** — white summit, red summit flag.
- **Volcano Shrine** — smoking crater, lava flow, shrine gate, brazier.
- **Observatory** — dome and a great brass telescope.
- **Crystal Cave** — purple, blue and pink crystals at a dark mouth.
- **Sunfield Farm** — red barn, silo, hay bales, crop rows.
- **Windmill Point** — turning sails over the south-east fields.
- **Shell Beach** — palm trees and striped beach umbrellas.

## How to play

- **WASD / arrows** walk, **Shift** sprint, **Space** jump.
- **E** take the jeep, board the sailboat, come ashore, or talk.
- **Click** anywhere to set a waypoint and walk or drive there.
- **Wheel** zooms; **M** opens the full island map; **H** shows help.
- Follow the golden beacon and dotted route through **8 chained errands**:
  plaza → harbour parcel → market lamp oil → farm crate → windmill sail →
  volcano brazier → observatory star chart → castle bell.
- Collect **24 star shards** (two near every landmark), **discover all
  12 districts** and stand at **6 vista points** to raise your Islander
  level. Progress saves in the browser; finish all eight errands to
  become an Islander.

## Screenshots

Real renders of staged gameplay states (`shots.json` lists the queries):
Old Town Plaza discovered at quest 3/8 with hero, jeep, clock tower,
Market Row and windmill in frame; driving the harbour coastal road at
quest 2/8 past the lighthouse; the Volcano Shrine at quest 6/8 with
observatory, snow peak and offshore islets; and the full island map
open at quest 5/8 with discovered districts checked, vista points
starred and the route drawn.

## Run it

`node serve.ts`, then open http://localhost:8080 in a desktop browser
(the game uses ES modules, so serve it over HTTP rather than file://). `main.ts` is the make.fun
entry program: it copies `game/` and `screenshots/` to `/output` and
writes the dossier with the vendored kit library.
