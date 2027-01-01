# เวรดึก · Night Shift

A 4v1 online horror game that runs in the browser. Four students are locked in a university IT building at night, together with someone who never finished their shift.

> **ภาษาไทย:** เกมผีออนไลน์ 4 ต่อ 1 เล่นบนเบราว์เซอร์ นักศึกษา 4 คนติดอยู่ในตึกไอทีตอนกลางคืน ต้องหา USB กับสาย LAN ไปกู้เซิร์ฟเวอร์ให้กลับมาทำงาน แล้วหนีออกจากตึก หรือหันกลับไปสู้กับ "เวรดึก" ผีที่ยังเข้าเวรไม่เลิก ตอนนี้เกมยังทำไม่เสร็จ ดูหัวข้อ [Where it stands](#where-it-stands)

## The game

One player is the ghost, and the other four are students. A match lasts 12 minutes, and two more for every server that runs again.

1. **Search.** Boxes all over the building hold what the students need. The red ones hold something to fight with, to flee with or to eat. The blue ones hold USB drives and LAN cables, but their lids jam: miss the key, and the ghost learns where you are.
2. **Repair.** Bring a server back with a USB drive, then a LAN cable, then commands typed against the clock, alone or with up to two friends. The ghost can undo some of what was left half done. Four servers stand at other places in every match, and three of them have to run again.
3. **Bring back whoever has died.** Their body falls apart, and their student card is left for two minutes. A friend who takes it to one of the nine large screens can restore them there, once for everybody. The ghost hears that.
4. **Get out, or fight back.** The lights turn red, three of the seven exits open and the ghost gets faster. Which ones they are is chance. If only one student is left and nobody can be brought back, two exits open before that. Escaping is worth a little. Defeating the ghost is worth a lot, and the more servers run, the more it can be hurt.

The ghost, **เวรดึก**, has a screen for a face, network cables growing out of it and the blade of a paper cutter in its hand. It hunts the students and turns the building against them. Whoever is struck runs faster for a moment, and can still get away. The fourth blow kills. They can hide from it in closets, or crawl through a hole that is too low for it.

The building has four storeys, joined by stairs, a ramp and two lifts, and follows the real one of a faculty of information technology.

Every student can carry one item at a time:

| Item | What it does |
| --- | --- |
| Air duster | Hurts the ghost a little and blurs its screen |
| Handful of keycaps | Thrown from afar. The ghost cannot use its skills for a while |
| Keyboard | Stuns the ghost |
| Mouse on its cable | Hurts the ghost a lot |
| Cable with holy thread | Tied across a doorway. It hurts and stuns the ghost, and shows where it is |
| Firewall | A wall of fire in a doorway that the ghost cannot pass for 3 seconds |
| Cup noodles | Heal whoever has the time to eat them |
| Iced coffee | Breath to run again, and faster for a moment without getting tired |

## Where it stands

The game is in development. This is what it can do today:

| | |
| --- | --- |
| Works | One button that finds others to play with, rooms for five players with a code, a line-up in front of the map where everybody chooses a role and what they are good at, and gets ready, a comic that tells each side what to do, a look around the place where the match begins, the whole building in third person, the torch, searching boxes, eight items to fight, flee and heal with, closets to hide in, holes to crawl through, repairing servers alone or together, the alarm that tells the ghost about a miss, attacks and health, a last blow that kills at once, bringing back whoever has died at a screen, a finale with exits that chance opens, every way to end a match, scores, statistics, a match history and a leaderboard, a login with Google or Discord that takes them to every computer, sounds and music, the time limit, the lifts, a ghost with skills of its own: blood seek, cables that catch people and close doors, cutting the power, and diving through the floor to a screen |
| Still to come | Balance after more real matches, and a place on the internet to play it |

[docs/WORKFLOW.md](docs/WORKFLOW.md) has the plan for the next phases.

## Controls

| Key | |
| --- | --- |
| W A S D | Walk, or walk away from what you do: searching, repairing, eating or pushing. The ghost always runs, and gets faster the longer it sees somebody |
| Shift | Run (survivors) |
| Mouse | Look around |
| F | Torch |
| V | Look over the other shoulder |
| C | Crouch, and crawl through the holes in two walls (survivors) |
| E | Open a box, pick something up or swap it for what you carry, repair a server, hide in a closet or come out of it, take the card of a friend who has died and bring them back at a screen, call a lift or ride it, push an exit open. What it would pick up has a white line around it. The ghost opens closets, and undoes some of a repair where nobody is |
| G | Lay down what you carry, a card first and then the item (survivors) |
| X or the middle mouse button | Pin what you look at for the other survivors: the ghost, an item, a box, a server, a closet, the card of a friend, a screen, an exit or a place on the floor. Press it again to take the pin away. The ghost never gets to know about it (survivors) |
| E / Q | When the lid jams, press each key on its mark |
| A to Z | Type the commands of a server. In the menu they can be changed to arrow keys, which is easier |
| Left mouse button | Use the item (survivors), strike (ghost) |
| Right mouse button | Throw the cables: they pull somebody closer, or close the door in view (ghost) |
| Q | Cut the power of the room and of both lifts (ghost) |
| R, then 1 to 9 | Dive through the floor, and come up in front of a screen (ghost) |
| - / = | Slower or faster mouse |
| Esc | Menu |

## Run it

You need [Bun](https://bun.sh) 1.4+, [Node.js](https://nodejs.org) 22.12+ and [Docker](https://www.docker.com).

```sh
git clone https://github.com/FewPz/night-shift.git
cd night-shift
bun install
bun run dev
```

Then open <http://localhost:3000>. The first file there, ปรับแต่ง, is a form for what you wear and what you are good at, and every room uses it. To see several players on one computer, open the room in different browsers or in a private window. A match needs two of them, and begins five seconds after everybody in the room is ready. "เล่นเลย" is for playing with anybody: it needs three, begins at once when all of them are ready, and waits no longer than 45 seconds for the others. Everything else is in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) puts it on a server.

## How it is built

| Folder | What it does | Made with |
| --- | --- | --- |
| `apps/web` | Menu and game in the browser | TanStack Start, React Three Fiber, Rapier, Tailwind |
| `apps/game-server` | Decides everything that happens in a match | Colyseus on Node.js |
| `apps/api` | Guests, the login, rooms, the way to a public room, join tokens and the results of matches | Elysia on Bun, PostgreSQL, Drizzle, Better Auth |
| `packages/shared` | Rules, movement and the map, the same for server and page | TypeScript |
| `art` | Tools that build the models, textures, light and recorded sounds | TypeScript, WebGPU |

Browsers only send what a player wants to do. The game server decides what really happens.

## Credits

The models, signs and stains are our own. The textures are made from CC0 scans by Poly Haven and ambientCG. The music and most sounds are made in code, and the rest is cut from CC0 recordings by Nox Sound. The typefaces are under the Open Font License. [CREDITS.md](CREDITS.md) lists all of them, and [MAP.md](MAP.md) describes the building.

The ghost, the people, the notices and the events in the game are made up.

### Inspired by

The building of the School of Information Technology at KMITL, and 4v1 horror games such as Home Sweet Home : Online and Dead by Daylight. Night Shift is an independent work. It is not made, sponsored or endorsed by the school or by the owners of these games, and all names and trademarks belong to their owners.

> **ภาษาไทย:** เวรดึกได้แรงบันดาลใจจากตึกคณะเทคโนโลยีสารสนเทศ สจล. และเกมแนว 4 ต่อ 1 อย่าง Home Sweet Home : Online และ Dead by Daylight เกมนี้เป็นผลงานอิสระ ไม่ได้จัดทำ สนับสนุน หรือรับรองโดยคณะหรือเจ้าของเกมดังกล่าว ชื่อและเครื่องหมายการค้าเป็นของเจ้าของแต่ละราย
