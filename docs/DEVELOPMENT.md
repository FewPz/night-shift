# Development

Requires Bun 1.4+, Node.js 22.12+ and Docker.

[WORKFLOW.md](WORKFLOW.md) is the plan for how design, models and the game server stay together.
[TODO.md](TODO.md) lists what is left in each phase.

```sh
bun install
bun run dev
```

`bun run dev` creates `.env` from `.env.example` if needed, starts PostgreSQL, applies
migrations and runs all three apps. Ctrl+C stops the apps; PostgreSQL keeps running until
`docker compose down`.

| App | URL | Runtime |
| --- | --- | --- |
| web | http://localhost:3000 | Vite dev server |
| api | http://localhost:3001 | Bun |
| game-server | http://localhost:2567 | Node.js |
| PostgreSQL | localhost:5433 | Docker |

Each app answers `GET /health`.

## Commands

- `bun run typecheck`: type-checks every workspace
- `bun run test`: runs every workspace's tests
- `bun run build`: builds the web app
- `bun run db:generate`: creates a migration after `apps/api/src/db/schema.ts` changes
- `bun run e2e`: plays the game with five browsers. Starts `bun run dev` if it is not running,
  and uses the installed Edge (`E2E_BROWSER=chrome` for Chrome). `E2E_URL` tests a game that runs
  somewhere else
- `bun run textures`, `bun run figures`, `bun run light`, `bun run ink`, `bun run sounds`: build
  what the game shows and plays, see below

## Playing with anybody

"เล่นเลย" on the launch page calls `POST /quick-match` of the api, which asks the game-server at `POST /internal/quick-match`,
with `SERVER_TO_SERVER_SECRET` as below. The answer is the code of a room, and from there on everything is as with a friend's link.

- Only the game-server knows which rooms are public and who is in them (`rooms/matchmaking.ts`). It picks the one with the most
  people whose match has not begun, or opens another one. There is no queue and no table for it, so nothing is left after a restart.
- A place is kept for 15 s for whoever is on their way. Somebody who comes with only the code does not get it.
- The api keeps the first code of every room, and gives it to everybody who is sent there.
- When a match begins is decided in `rooms/gathering.ts`. The page says when it shows the line-up, and only then somebody counts:
  a first start can take longer than the 15 s that a full room has.
- If a room was filled before the page got there, the page looks for another one, three times at most.
- Rooms that somebody has made with "สร้างห้อง" are never chosen, and begin as they always did.

All numbers are in `packages/shared/src/public-room.ts`. To try it on one computer, open three private windows or browsers.

## Results of matches

When a match is over, the game-server sends how it was to `POST /internal/matches` of the api, which keeps it.
It finds the api at `API_INTERNAL_URL`, just as the api finds the game-server at `GAME_SERVER_INTERNAL_URL`.
Both sides show `SERVER_TO_SERVER_SECRET`, so no page can send a score. `bun run dev` adds the variable to an
`.env` that does not have it yet.

- Every match has a `matchId`, and the api keeps it once, however often it comes.
- If the api is away, the game-server tries again for about five minutes, and the players notice nothing. What
  the api refuses is not sent again. Whatever is lost in the end is in the log of the game-server.
- The api only keeps what became of everybody. Statistics and the leaderboard are worked out from that every
  time, in `apps/api/src/modules/matches.ts`, so another decision there also changes what is long over.
- Cancelled matches (`ghost-left`) are in the history of a player, and count nowhere.

## The building and its pictures

[MAP.md](../MAP.md) describes the building, its rooms and how to change the map.
`packages/shared/src/map/it-building.json` is the only file with walls, floors, rooms, furniture,
lamps, racks, boxes, closets, exits, spawns and the line-up before a match. The game-server collides with it and the browser draws it.

The results of these commands are in git, so nobody needs to run them just to start the game:

| Command | Makes | Run it after changes to |
| --- | --- | --- |
| `bun run textures [name …]` | `apps/web/src/assets/textures` | surfaces, stains and signs in `art/src` |
| `bun run figures [name …] [quick]` | `apps/web/src/assets/figures` | people, boxes and items in `art/src/figure` |
| `bun run light [quick]` | `apps/web/src/assets/light` | the map, or anything in `apps/web/src/game/building` that moves, adds or removes geometry or lamps |
| `bun run ink [name …]` | `apps/web/src/assets/hud` and `intro` | the drawings of the HUD and of the comic before a match in `art/src/ink`, or the figures that they show |
| `bun run sounds [name …]` | `apps/web/src/assets/sounds` | the cuts of the recordings in `art/src/sounds.ts` |

- They draw and calculate in the installed Edge without a window. `light` needs a graphics card
  with WebGPU.
- `quick` is for trying things out. Commit only results that were made without it.
- `textures` downloads its scans once into `art/.cache`, which is not in git, and checks them
  against `art/sources.lock.json`. New sources need a line in [CREDITS.md](../CREDITS.md).
- `sounds` needs ffmpeg instead, and the recordings that CREDITS.md names, unpacked by hand into
  `art/.cache/nox-sound` and, for single ones from other places, `art/.cache/free-sound`. All other sounds and the music are made in the browser, by
  `apps/web/src/game/sound/made`. How loud everything is, and how far it reaches, is in `sound/table.ts`.
- If the light does not belong to the building any more, the game stops with
  "the light is out of date", and `bun run test` fails.
- Colours, stains, how strong the lamps and the moon are (`mood.ts`), the haze (`air.ts`), the mist over
  the floor (`mist.ts`) and everything that floats or falls (`apps/web/src/game/particles`) can change
  without new light.

## Rules

- `packages/shared` is bundled into browser code. Never put secrets there.
- Only `VITE_` variables reach the browser. Name server secrets `*_SECRET`: the dev script
  withholds those, and `DATABASE_URL`, from the web process.
- The game-server must run on Node.js, not Bun.
- `apps/web/src/routeTree.gen.ts` is generated by Vite. Do not edit it.
- The number of lamps in the scene must not change during a match: three.js would compile every
  shader again. Lamps that are off stay in the scene with intensity 0.
- Red light belongs to the last part of a match, when three servers run again. Nothing else in the
  building is lit red. The eyes of the ghost and the edges of its screen may be red, because they
  light nothing.
- Nothing flashes more than three times a second, because of players with epilepsy.
- Pictures, sounds, fonts and names are our own or free to use, and listed in `CREDITS.md`.
  No logo of the faculty and no faces of real people.
