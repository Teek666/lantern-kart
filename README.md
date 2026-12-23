# Lantern Kart — 奶蛙成都夜赛

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Teek666/lantern-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Teek666/lantern-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Competition page: https://make.fun/bounty/best-kart-racer-game-20261222-1600

A complete 3D kart racer set on a neon Chengdu street circuit at night.
The hero — a yellow frog in a brown newsboy cap, white shirt, grey
waistcoat and long herringbone coat — races five animal rivals over
3 laps past lantern strings, glowing shopfronts, a grandstand, a TV
tower, a fountain plaza and a giant panda climbing a tower by the start
straight. Eat a floating lantern to light the boost flame; walls, cones
and rivals all slow you down.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts   # http://localhost:8080
```

- Keyboard: arrow keys or WASD to drive, R to return to the track.
- Touch: on-screen buttons steer, accelerate and brake.
- The game is fully offline: every texture is painted in code and the
  only library is a vendored copy of three.js (`game/vendor/three.min.js`,
  MIT licensed, see `game/vendor/LICENSE-three.txt`).

## Layout

- `game/` — the playable game: `index.html`, `css/`, and `js/` split by
  job (`textures.js` paints every surface, `track.js` sweeps the circuit,
  `scenery.js` builds the city, `kart.js` models karts and drivers,
  `main.js` runs the race).
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `screenshots/` — real renders of the game: cover, grid, race, finish.
- `shots.json` — the staged scenes used to take those screenshots
  (`?shot=cover|grid|race|finish`).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Copyright Teek.
