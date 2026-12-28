# To do

What is done and what is left, phase by phase. [WORKFLOW.md](WORKFLOW.md) says how to work on each
item: contract, game server, model, page. A phase ends with all tests passing and somebody having
played it. Then it is looked at and approved before the next one begins.

**Next:** phase 4 is built, and has to be played and approved. Then phase 5. What is left of phase 2
can be done beside it.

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
- [x] Drawn whiteboards and floor plan, finer decay, trees and grass outside
- [ ] Bring the download below 30 MB. The files in `apps/web/src/assets` are about 37 MB: textures
      21.5, light 8.3, figures 5.5, pictures 2
- [ ] Remove the first figures and map view that nothing uses any more, in `apps/web/src/game/scene`
- [ ] Measure the frame rate on an average laptop. The goal is 60 FPS
- [ ] Play it once more and approve the phase

## Phase 3: Ghost and survivors · done

- [x] Health: survivors 100, ghost 300
- [x] Crouch with C, and stamina for running. No action on Ctrl
- [x] The ghost is slightly faster than survivors
- [x] Attack of the ghost: reach, pause, hits judged by the server with allowance for delay
- [x] Four blows bring a survivor down, and teammates can revive them
- [x] Whoever is hurt bends over and holds their belly. From the third blow on they bleed, and the
      drops stay on the floor for a while, so the ghost can follow them
- [x] A match lasts 15 minutes at most, and everybody sees how much is left (brought forward from
      phase 5)
- [x] During a match, neither side sees the names of the other one. Three lamps next to every
      picture show how well somebody is connected
- [x] Skills that belong to this ghost: blood seek makes it faster while it runs or sees somebody, its
      cables catch somebody or close a door, and it cuts the power of a room and of the lift
- [x] The ghost dives through the floor to a monitor of its choice. The monitor flickers first
      as a warning
- [x] HUD drawn with ink, with a face for every player (`bun run ink`)
- [x] A comic at the start of a match shows each side what to do, and covers how everybody is taken
      to their places. It also has servers, the way out and fighting back, which come with phases 4
      and 5
- [x] After a stun, the ghost cannot be stunned for 8 seconds
- [x] Ghost gone for more than 30 s: the match is cancelled. Survivor gone as long: counts as dead
- [x] Nobody took the ghost: it is drawn by chance when the match starts
- [x] Motions for attack, hit, down and revive
- [x] Tests: hits, being down, reviving, pause between stuns

It was played and approved. All numbers are first guesses until enough matches were played: attacks,
how far the ghost sees, bleeding out, reviving and stuns in `packages/shared/src/fight.ts`, tricks,
cables and the lift in `tricks.ts`, speeds, stamina and blood seek in `movement/movement-world.ts`.

Nothing stuns the ghost yet. The server has the stun and its pause, the items of phase 5 use it. The
lift can be used by everybody since then: it takes along whoever stands in front of it.

## Phase 4: Restoring the servers · built, not approved yet

- [x] USB drives and LAN cables come out of the blue boxes and are carried, apart from the item
      slot. There are four of each, nobody can carry two of a kind, and whoever dies or leaves drops
      them
- [x] Order at a rack: plug in the USB drive, connect the LAN cable, then repair. E is pressed once
      for each of them and not held, because nobody can hold a key and type
- [x] Up to three people repair one rack together: one at the keys, and one at the drives on each
      side. What stands beside a rack takes a place away, so there is room for three in the auditorium
      and for two at the other racks. Their work adds up, everybody gets commands of their own, and
      only whoever misses one has to let go
- [x] While repairing, a command appears every 6 to 10 s and has to be typed within 3 s
- [x] Very fast: +5 %. Wrong or too late: −10 %, sparks, and the ghost sees the place. What it sounds
      like comes with phase 7
- [x] First rack: short commands. Second: longer ones. Third: two letters are covered after 0.9 s
- [x] No walking while typing, Tab stops, and it works with a Thai keyboard (`event.code`)
- [x] Easy mode with 4 arrow keys instead of typing, in the menu
- [x] The server draws the commands and judges them
- [x] Racks show how far they are, and the HUD shows how many of them run
- [x] Tests: order, timing, levels, three people at one rack, cheating pages
- [ ] Play it and approve the phase

All numbers are first guesses, in `packages/shared/src/repair.ts`. Nothing happens yet when three
racks run: the finale comes with phase 5. What somebody carries is seen in the HUD, and in their hand
only while they plug it in.

## Phase 5: Items, escape and fight

- [ ] One item for each survivor, from the red boxes:
  - [ ] Keyboard: 10 damage, stun of 1.5 s
  - [ ] Swinging mouse: 40 damage
  - [ ] LAN cable trap: 100 damage, stun of 2 s, shows the ghost for 8 s
  - [ ] Firewall: blocks the ghost for 2 s
- [ ] Share of the damage with 0, 1, 2 or 3 racks running: 1, 10, 50, 100 %
- [ ] Finale at 3 racks: red light, ghost 10 % faster, exits open
- [ ] Escaping: small but certain score. Defeating the ghost: large score
- [ ] End when the ghost is dead, or when every survivor has escaped or died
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

- [ ] Who wins when the time is up? For now the match ends without a winner
- [ ] Are the times for opening boxes right? Red 5 s, blue 14 s, 1.3 s pause after a miss
- [ ] Is a repair too fast with three people? It takes 60 s alone, and 20 s with three
- [ ] Does the ghost keep the blade of the paper cutter as its weapon?
- [ ] Exact numbers for phase 3: damage and pause of an attack, time to revive, length of stamina
