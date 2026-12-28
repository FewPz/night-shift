# To do

What is done and what is left, phase by phase. [WORKFLOW.md](WORKFLOW.md) says how to work on each
item: contract, game server, model, page. A phase ends with all tests passing and somebody having
played it. Then it is looked at and approved before the next one begins.

**Next:** finish phase 2, then start phase 3 with health and attacks.

## Start on another computer

1. Install Bun 1.4+, Node.js 22.12+ and Docker, and clone the repository.
2. `bun install`, then `bun run dev`. It creates `.env` with new secrets by itself.
3. `bun run typecheck` and `bun run test` have to pass before anything is changed.

More in [DEVELOPMENT.md](DEVELOPMENT.md).

## Phase 0: Project · done

- [x] Workspaces, types, database, and one command that starts everything

## Phase 1: Five players move · done

- [x] Guests, rooms with codes, join tokens for one player and one room
- [x] Movement decided by the server, predicted on the page, smooth for the others
- [x] Coming back within 30 seconds
- [x] Test with five browsers, and with 100 ms of delay

## Phase 2: The building · almost done

- [x] `MAP.md`, and the map with 4 racks, 20 boxes and 2 exits
- [x] Building with textures, light, haze, signs and decay
- [x] Models: student, ghost, both kinds of boxes
- [x] Main menu, third-person view, torch
- [x] Searching boxes with bar, checks and the alarm for the ghost (brought forward from phase 4)
- [ ] Merge the improved building details: drawn whiteboards and floor plan, finer decay, trees and
      grass outside. They are not in this repository yet
- [ ] Run `bun run light` after that, because the light has to fit the building
- [ ] Bring the download below 30 MB. The files in `apps/web/src/assets` are about 36 MB: textures
      21.5, light 8.3, figures 5.5
- [ ] Remove the first figures and map view that nothing uses any more, in `apps/web/src/game/scene`
- [ ] Measure the frame rate on an average laptop. The goal is 60 FPS
- [ ] Play it once more and approve the phase

## Phase 3: Ghost and survivors

- [ ] Health: survivors 100, ghost 300
- [ ] Crouch with C, and stamina for running. No action on Ctrl
- [ ] The ghost is slightly faster than survivors
- [ ] Attack of the ghost: reach, pause, hits judged by the server with allowance for delay
- [ ] Survivors go down at 0 health, and teammates can revive them
- [ ] The ghost hacks the building: cuts lights, locks doors, calls lifts
- [ ] The ghost comes out of a monitor of its choice. The monitor flickers first as a warning
- [ ] After a stun, the ghost cannot be stunned for 8 seconds
- [ ] Ghost gone for more than 30 s: the match is cancelled. Survivor gone as long: counts as dead
- [ ] Nobody took the ghost: it is drawn by chance when the match starts
- [ ] Motions for attack, hit, down and revive
- [ ] Tests: hits, being down, reviving, pause between stuns

## Phase 4: Restoring the servers

- [ ] USB drives and LAN cables come out of the blue boxes and are carried, apart from the item slot
- [ ] Order at a rack: plug in the USB drive, connect the LAN cable, then repair by holding a key
- [ ] While repairing, a command appears every 6 to 10 s and has to be typed within 3 s
- [ ] Very fast: +5 %. Wrong or too late: −10 %, a loud noise, and the ghost sees the place
- [ ] First rack: short commands. Second: longer ones. Third: some letters are hidden
- [ ] No walking while typing, Tab stops, and it works with a Thai keyboard (`event.code`)
- [ ] Easy mode with 4 arrow keys instead of typing
- [ ] The server draws the commands and judges them
- [ ] Racks show how far they are
- [ ] Tests: order, timing, levels, cheating pages

## Phase 5: Items, escape and fight

- [ ] One item for each survivor, from the red boxes:
  - [ ] Keyboard: 10 damage, stun of 1.5 s
  - [ ] Swinging mouse: 40 damage
  - [ ] LAN cable trap: 100 damage, stun of 2 s, shows the ghost for 8 s
  - [ ] Firewall: blocks the ghost for 2 s
- [ ] Share of the damage with 0, 1, 2 or 3 racks running: 1, 10, 50, 100 %
- [ ] Finale at 3 racks: red light, ghost 10 % faster, exits open
- [ ] Escaping: small but certain score. Defeating the ghost: large score
- [ ] End when the ghost is dead, when every survivor has escaped or died, or after 15 minutes
- [ ] Results screen
- [ ] Tests: damage formula and every way to end a match

## Phase 6: Results that stay

- [ ] The game server sends results to the api with the server-to-server secret
- [ ] `matchId` keeps a match from being counted twice. Pages can never send a score
- [ ] Statistics, match history and leaderboard in the api
- [ ] Pages for profile and leaderboard

## Phase 7: Mood and balance

- [ ] Sounds and music, our own or free to use, listed in `CREDITS.md`
- [ ] Light for the finale
- [ ] Second look for the student model
- [ ] Balance after real matches: speeds, times, damage, places of boxes

## Phase 8: Release

- [ ] Host web, api, game server and database
- [ ] Secrets, limits against abuse and health checks for real use
- [ ] Choose a licence for the repository
- [ ] Update the README: [first version](../README.md) is written
- [ ] Play with five people over the internet

## Still to decide

- [ ] Are the times for opening boxes right? Red 5 s, blue 14 s, 1.3 s pause after a miss
- [ ] Does the ghost keep the blade of the paper cutter as its weapon?
- [ ] Exact numbers for phase 3: damage and pause of an attack, time to revive, length of stamina
