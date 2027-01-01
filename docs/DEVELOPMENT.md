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
  somewhere else. Everybody in it is a guest, so a game that runs already needs `LOGIN_REQUIRED=false`
- `bun run textures`, `bun run figures`, `bun run footprints`, `bun run light`, `bun run ink`,
  `bun run sounds`: build what the game shows and plays, see below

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

## Login

Everybody logs in with Google or Discord before they play, and has the same player on every computer. There are no
passwords, and the game sends no mail. [Better Auth](https://www.better-auth.com) does the login inside the api.

| Variable | |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Google, see below. Without both the button of Google is not there |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | The same for Discord |
| `BETTER_AUTH_SECRET` | Signs the cookies, at least 32 characters. `bun run dev` makes one up. Another one logs everybody out and, for whoever logs in at a second company later, no longer notices that it is the same person |
| `LOGIN_REQUIRED` | `false` lets everybody play as a guest as well. Empty, nobody plays without a login |

Unless it is `false`, the api lets nobody into a room who has not logged in, and makes no new guests. Who was a guest before keeps
everything when they log in, and can look at it before that. Whoever comes with the link of a room logs in and is back in front of that
room. If nobody can log in because keys are missing, everybody is a guest, so that the game does not stand still.

Without any of them everything starts, and nobody sees that there is a login. The api says at its start who can log in, and what is
missing. It needs a new start to notice another `.env`.

What happens to the player of a browser (`apps/api/src/modules/accounts.ts`):

- **The first login** binds the guest to the account. They keep their id, and with it their name, history and place in the
  leaderboard. The old cookie of the guest is worth nothing from then on, so nobody is still that player after they have logged out.
- **An account that has a player already** keeps it. The page asks once whether the guest of this browser shall be joined. A match in
  which both were counts only for the player of the account. The rooms of the guest move as well.
- **A match that is still running** comes to the api with the ids from its beginning. `joined_players` tells who a guest has become,
  and whoever has deleted their account meanwhile is left out. Nobody else in the match loses anything.
- **A deleted account** takes the player and their history along. Their rooms stay open for everybody else.
- Nobody can log in, log out or join while they are in a room, because only the launch page and the binder know about accounts.

What is kept about somebody is the id that the company has for them, and a code worked out from their address with
`BETTER_AUTH_SECRET`. Neither the address nor a name, a picture or a token is stored or written into a log. Whoever changes that also
changes the page `/privacy`, which tells everybody.

The tests answer instead of both companies (`apps/api/test/companies.ts`) and need no keys.

### Keys from Google

1. Open <https://console.cloud.google.com>, and choose or create a project for the game.
2. Search for **Google Auth Platform** and press **Get started**. Give the name that people see when they log in and an address for
   their questions, and choose **External** as the audience.
3. **Data access** stays empty. The game only asks for `openid` and `email`, which Google does not have to check.
4. **Clients** → **Create client** → **Web application**. "Authorized JavaScript origins" stays empty. Add both of these under
   **Authorized redirect URIs**, exactly as they are:
   - `http://localhost:3001/api/auth/callback/google`
   - `https://ns.peeranat.in.th/api/auth/callback/google`
5. Copy the client ID and the client secret at once: Google shows the secret only this time.
6. For the live game: **Audience** → **Publish app**.

### Keys from Discord

1. Open <https://discord.com/developers/applications> and press **New Application**. Its name is what people see when they log in.
2. **OAuth2** → **Redirects**: add both, exactly as they are, and save:
   - `http://localhost:3001/api/auth/callback/discord`
   - `https://ns.peeranat.in.th/api/auth/callback/discord`
3. On the same page copy the client ID, and the secret with **Reset Secret**. The game needs no bot.

Put them into `.env` and start `bun run dev` again. "redirect_uri_mismatch" at Google and "Invalid OAuth2 redirect_uri" at Discord mean
that an address in step 4 or 2 is not exactly the same. Another domain or another port of the api needs its own line there.

## The building and its pictures

[MAP.md](../MAP.md) describes the building, its rooms and how to change the map.
`packages/shared/src/map/it-building.json` is the only file with walls, floors, rooms, furniture,
lamps, racks, boxes, closets, exits, spawns and the line-up before a match. The game-server collides with it and the browser draws it.

The results of these commands are in git, so nobody needs to run them just to start the game:

| Command | Makes | Run it after changes to |
| --- | --- | --- |
| `bun run textures [name …]` | `apps/web/src/assets/textures` | surfaces, stains and signs in `art/src` |
| `bun run figures [name …] [quick]` | `apps/web/src/assets/figures` | people, boxes and items in `art/src/figure` |
| `bun run footprints` | `packages/shared/src/map/footprints.json` | the models of tables and chairs, which players collide with as they are drawn |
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
