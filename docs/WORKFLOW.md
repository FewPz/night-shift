# Design, models and game server in one direction

Three kinds of work meet in this game. **Design** decides what a player does, sees and hears.
**Models** give it a body. The **game server** makes sure that it is true for all five players.
This page is the plan for how they stay together, step by step.

## The idea: one contract in the middle

Nobody copies a number, a name or a size from somebody else. All of them stand once in
`packages/shared`, and everything else reads them from there.

```mermaid
flowchart LR
  design["Design<br/>rules, places, look"] --> shared["packages/shared<br/>the contract"]
  shared --> server["apps/game-server<br/>decides"]
  shared --> art["art<br/>builds models, pictures, light"]
  shared --> web["apps/web<br/>shows"]
  art -- "files in apps/web/src/assets" --> web
  web -- "input only" --> server
  server -- "state" --> web
```

| Part of the contract | Where | Who reads it |
| --- | --- | --- |
| Rules, times and chances | `packages/shared/src/*.ts`, such as `search.ts` | Server to judge, page to show at once what the server is going to say |
| Places and sizes | `packages/shared/src/map` | Server to collide, page to draw, `art` for light and signs |
| Movement | `packages/shared/src/movement` | Server to move everybody, page to move the own player without waiting |
| State and messages | `packages/shared/src/net` | Server to send, page to receive |
| Bones, materials and file format of models | `apps/web/src/game/figure/format.ts`, and `plan.ts` of each model in `art/src/figure` | `art` to write, page to animate |

## Who decides what

| | Decides | Never does |
| --- | --- | --- |
| Design | What happens, how long it takes, who may know about it, what it looks like | Leave a number only in a text or a picture: it goes into `packages/shared` |
| Models | Shape, material and motion inside the size that the contract gives | Change how far, how fast or how long something is |
| Game server | Positions, hits, items, checks and results | Trust anything from a page except wishes and keys |
| Page | How the state is shown, and motions between two states | Decide a result |

## The steps for everything new

1. **Design it in a few sentences.** What does the player do? What do the others notice? What does
   the ghost learn? Write down every number, even if it is a guess.
2. **Put it into the contract.** Numbers and rules as plain functions that get the time and the
   chance handed in, places in the map file, new state and messages in `net`. Write the tests here
   first. From now on the next three steps can run side by side.
3. **Game server.** One class for each topic beside `match-room.ts`, like `searches.ts`. Check
   everything that comes from a client, and believe only a small delay. Test with a clock and
   chances that the test controls.
4. **Model.** Start with a plain body in the size of the contract. Then `plan.ts` with bones and
   modules, `bun run figures <name> quick` to try it out, and without `quick` when it is right.
   Names of bones are part of the contract, because the code moves them by name.
5. **Page.** Follow the state of the server, and use the same rule from `packages/shared` to show
   the own player's action at once. No values that change in every frame in React state.
6. **Put it together and play it.** Two browsers, a survivor and the ghost, once with 100 ms of
   delay. Whatever feels wrong goes back to step 1 as a changed number, not as a special case in
   one of the parts.
7. **Commit in the same order**, one topic each: contract, game server, model, page, documents.

### Example: opening a box

| Step | What was made |
| --- | --- |
| Design | Kneel down, 5 s for a red box and 14 s for a blue one. The blue lid jams three times: press E and Q on their marks. Whoever misses gets up, and the ghost learns where |
| Contract | `search.ts` with times, marks and the judge; `boxes` and `BOX_SIZES` in the map; `searching`, `boxes` and `box-slammed` in `net` |
| Game server | `rooms/searches.ts` draws the moments and marks, judges every press and tells the ghost |
| Models | `general-box` and `equipment-box` in `art/src/figure`, with a bone for the lid and for everything that holds it shut |
| Page | `boxes/` with prompt, bar and ring, `boxes/course.ts` for what the hands do when, `figure/at-work.ts` for the body, `match/own-search.ts` for the own player |

## How we notice that something drifts apart

| If | then |
| --- | --- |
| a wall, a box or a rack blocks a way | the tests of `packages/shared` fail: they walk through the whole building |
| the building changes and its light does not | the tests fail, and the game stops with "the light is out of date" |
| a message or a part of the state changes on one side only | `bun run typecheck` fails |
| page and server judge the same press or step differently | it cannot be a different rule, because both call the same function |
| the own player jumps back, or reacts late | `bun run e2e` fails: it measures both at 100 ms of delay |
| a model does not fit its size | nothing fails yet: compare its `size.ts` with the size in the map before committing |

A change is finished when all of this passes and somebody has played it.

## The plan for the next phases

Joining and moving (phases 0 and 1) are done, and so are the ghost and the survivors (phase 3).
Servers can be brought back (phase 4), a match can be won and lost with items, escapes and fights
(phase 5), and its result stays (phase 6). Of phase 7 the sounds and the second student stand. All of it
still has to be played and approved. Of phase 2 only the frame rate on an average laptop is open.
The rest follows the same steps.
The columns can be worked on at the same time, as soon as the contract of the phase stands.

| Phase | Design and contract | Models | Game server |
| --- | --- | --- | --- |
| 4 Servers | Order of a rescue: USB drive, then LAN cable, then repair by typing, up to three people at once; three levels | Drive and cable, racks that show how far they are | Both items, commands drawn and judged on the server, noise that the ghost hears |
| 5 Items, escape and fight | Eight items with damage, stuns and traps; share of the damage for 0 to 3 servers; what an escape and a win are worth | All eight on the back, in use and over the floor; the mark of the exits | Damage formula, stuns with a pause of 8 s, exits, how a match ends |
| 6 Results | What players see of their matches | Nothing new | Sends every result to the api once, under its `matchId` |
| 7 Mood and balance | Red light and sounds for the finale; new numbers after playing | Second student, last details | Only numbers in `packages/shared` change |
| 8 Release | Texts and README | Nothing new, and the download stays below 30 MB | Health checks, secrets and limits for real use |
