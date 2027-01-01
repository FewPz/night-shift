# To do

What is done and what is left, phase by phase. [WORKFLOW.md](WORKFLOW.md) says how to work on each
item: contract, game server, model, page. A phase ends with all tests passing and somebody having
played it. Then it is looked at and approved before the next one begins.

**Next:** phases 4 to 6 are built, and so are floor 3, the closets, the sounds and the second student.
All of it has to be played, listened to and approved. What is left of phase 2 can be done beside it.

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

- [x] `MAP.md`, and the map with racks, 34 boxes and 7 exits
- [x] Floor 3 after the plan of the real one, with stairs, fire stairs and lifts, and corrections after the
      plans on the other storeys. People can walk on about 2,770 m², and less than 4 % of that is a dead end
- [x] Building with textures, light, haze, signs and decay
- [x] Models: student, ghost, both kinds of boxes
- [x] Main menu, third-person view, torch
- [x] One scene behind the launch page and the binder, which goes on while somebody turns the pages
- [x] A form in the binder to choose clothes and what somebody is good at, before they are in a room. As the
      ghost it lists what the ghost can do
- [x] The same paper on the way into the map: a list of who is there tonight, on which they get ready, beside
      the line-up, and a sign of the building with the name of the map
- [x] Searching boxes with bar, checks and the alarm for the ghost (brought forward from phase 4)
- [x] Drawn whiteboards and floor plan, finer decay, trees and grass outside
- [x] What floats and falls: dust that only light shows, mist over the floor, drops of water and blood,
      flies, sheets of paper, sparks of broken lamps, leaves outside, and ash in the finale
- [x] Keep the download below 30 MB. The files in `apps/web/src/assets` are 29.5 MB: textures 12.8,
      light 8.0, figures 5.7, pictures 2.2, sounds 0.9
- [x] Remove the first figures and map view that nothing used any more, in `apps/web/src/game/scene`
- [ ] Measure the frame rate on an average laptop. The goal is 60 FPS. A desktop computer with a graphics
      card of 2019 shows 75 at 1920 × 1080, the limit of its display
- [ ] Shorten the very first start. It takes 15 to 24 s there, about 8 of them for the shaders, and 7 s from
      the second one on
- [ ] Play it once more and approve the phase

## Phase 3: Ghost and survivors · done

- [x] Health: survivors 100, ghost 300
- [x] Survivors jog at their normal speed, leaning ahead with bent elbows, run with Shift, and walk only
      when they crouch
- [x] Crouch with C, and stamina for running: 8 s of it, back in 5.3 s, and three times slower while the
      ghost sees them. No action on Ctrl
- [x] The camera is close behind the shoulder, closer for the ghost than for survivors, and V changes the
      shoulder. It looks 30° down and 40° up at most, and comes closer to whoever crouches or works
- [x] Survivors who crouch fit through two holes in walls, and the ghost has to go around
- [x] Twelve closets to hide in. Nobody sees whoever is in one, and they look out through the slits. The ghost
      opens one after the other: whoever it finds is pulled out, loses 25 health and cannot move for a moment.
      A closet creaks after 40 s, and the ghost gets to know where
- [x] The ghost always runs, without a key for it. It is slower than survivors who run, and slightly faster
      with all of its blood seek. After an attack or a skill it is 1 m/s slower for a moment
- [x] Attack of the ghost: reach, pause, hits judged by the server with allowance for delay
- [x] Whoever is struck and lives runs 25 % faster for 2 s, as after a coffee, gets 40 % of their breath back, and
      is not out of breath any more. Neither a blow nor a coffee costs breath for as long as that lasts
- [x] After a blow that hits the ghost wipes its blade for 2.5 s. It can run meanwhile, but neither strike nor
      use a skill
- [x] The fourth blow kills at once. Nobody lies on the floor first, and nobody can be helped up. The ghost pulls
      them in front of it and kills them while the camera goes close. Nothing stops that, not even a stun,
      and the ghost has its hands free after 3.8 s. Their card lies there from the last stab on
- [x] Whoever is hurt bends over and holds their belly. From the third blow on they bleed, and the
      drops stay on the floor for a while, so the ghost can follow them
- [x] A match lasts 12 minutes and two more for each of the three servers that run again, so 18 at most, and everybody
      sees how much is left (brought forward from phase 5)
- [x] During a match, neither side sees the names of the other one. Three lamps next to every
      picture show how well somebody is connected
- [x] Skills that belong to this ghost: blood seek makes it faster in five steps while it sees
      somebody, its cables catch somebody or close a door, and it cuts the power of a room and of
      both lifts
- [x] The ghost dives through the floor to a monitor of its choice. The monitor flickers first
      as a warning
- [x] HUD drawn with ink, with a face for every player (`bun run ink`)
- [x] A comic at the start of a match shows each side what to do, and covers how everybody is taken
      to their places. Then the camera goes once around everybody, and the name of the map comes in
- [x] Everybody starts in another room, drawn by chance for every match, and the survivors too far away
      from the ghost for it to see them
- [x] After a stun, the ghost cannot be stunned for 8 seconds
- [x] Ghost gone for more than 30 s: the match is cancelled. Survivor gone as long: counts as dead
- [x] Nobody took the ghost: it is drawn by chance when the match starts
- [x] Motions for attack, hit and death
- [x] The ghost falls when it is beaten, and the match ends 2.6 s after the last hit. Nobody escapes meanwhile
- [x] Tests: hits, the last blow, pause between stuns

It was played and approved. All numbers are first guesses until enough matches were played: attacks,
how far the ghost sees, the last blow and stuns in `packages/shared/src/fight.ts`, tricks,
cables and the lifts in `tricks.ts`, speeds, stamina and blood seek in `movement/movement-world.ts`.

The lifts can be used by everybody since then: each takes along whoever stands in front of its door. The
right one goes between floors 1 and 2, and the left one between floors 2 and 3, so that E is all it takes.
Everybody can be seen getting in and out. Until 1.2 s before a lift leaves they can still walk away, and
after that a key to walk, a blow or a power cut keeps them out of it. Whoever is busy stays behind.

## Phase 4: Restoring the servers · built, not approved yet

- [x] USB drives and LAN cables come out of the blue boxes and are carried, apart from the item
      slot. There are six of each, nobody can carry two of a kind, and whoever dies or leaves drops
      them
- [x] Order at a rack: plug in the USB drive, connect the LAN cable, then repair. E is pressed once
      for each of them and not held, because nobody can hold a key and type
- [x] Up to three people repair one rack together: one at the keys, and one at the drives on each
      side. What stands beside a rack takes a place away, so there is room for three at nine of the
      sixteen places, and for two at the others. Their work adds up, everybody gets commands of their
      own, and only whoever misses one has to let go
- [x] Every match has four racks at other places, one on every storey. The map has sixteen places for
      them, four on each. The twelve blue boxes have two drives and two cables more than the racks need
- [x] While repairing, a command appears every 6 to 10 s and has to be typed within 3 s
- [x] Very fast: +5 %. Wrong or too late: −10 %, sparks, a noise, and the ghost sees the place
- [x] The ghost can undo some of it with E: 2 s at a rack whose repair has begun and where nobody is cost 15 % of the
      whole repair. That works once until somebody goes on there. What is plugged in stays. Sparks fly, and its
      picture on the HUD of survivors blinks
- [x] First rack: short commands. Second: longer ones. Third: two letters are covered after 0.9 s
- [x] No walking while typing, W A S D stops at any other time, and it works with a Thai keyboard
      (`event.code`)
- [x] Easy mode with 4 arrow keys instead of typing, in the menu
- [x] The server draws the commands and judges them
- [x] Racks show how far they are. The HUD has a picture for each of them, the same for both sides: red
      at first, a LAN cable once the drive is in, amber while only the repair is missing, and green when
      it runs
- [x] Tests: order, timing, levels, three people at one rack, cheating pages
- [ ] Play it and approve the phase

All numbers are first guesses, in `packages/shared/src/repair.ts`. The parts that somebody carries are
seen in the HUD and on their back, and in their hand only while they plug them in.

## Phase 5: Items, escape and fight · built, not approved yet

Items come first. Every red box has one of these, and everybody can carry one at a time, apart from the
parts for the servers:

| Item | Name in the game | What it does |
| --- | --- | --- |
| Air duster | สเปรย์ลมเป่าฝุ่น | 15 damage, and the screen of the ghost is blurred for 3 s. Rest of 10 s |
| Handful of keycaps | กำปุ่มคีย์บอร์ด | 5 damage, and the ghost cannot use its skills for 5 s. Rest of 12 s |
| Keyboard | คีย์บอร์ด | 10 damage, stun of 1.5 s. Rest of 8 s |
| Swinging mouse | เมาส์เหวี่ยงสาย | 20 damage, no stun. Rest of 6 s |
| Cable with holy thread | สายสิญจน์ | Tied across a gate in 3 s, and waits there for 120 s. The ghost that walks into it takes 100 damage and a stun of 2 s, and it can be seen where it is for 8 s |
| Firewall | Firewall | Set up in a gate in 1 s. A wall of fire that the ghost cannot pass for 3 s |
| Cup noodles | มาม่าคัพ | 50 health back, after standing and eating for 3 s |
| Iced coffee | กาแฟเย็น | 80 stamina back, and running faster for 2 s without getting tired |

The four weapons are good for three uses, and everything else for one. Duster and keycaps wear with every
use, keyboard and mouse only when they hit the ghost. What is left belongs to the weapon, wherever it is
laid down. The rest after a blow belongs to whoever has struck, and laying down or swapping does not end it.

The cable and the firewall only go up at one of the 14 gates: doorways with a post on each side, three on
the first floor, three on the mezzanine and four on each of the others. Only one thing fits into each of
them, and survivors walk through both. The ghost has a way around every one of them.

- [x] Rules in `packages/shared`: the items, their numbers, and who can take, drop and use one
- [x] Server: what is in which red box, carrying, using, and what each of them does to the ghost. Every
      kind of item comes once before one comes again, and a red box has something new 60 s after it was
      emptied
- [x] Models of all eight, on the back, in use and over the floor
- [x] Everybody sees what somebody carries: it is in their right hand, and on their back only while they
      need both hands for something else
- [x] G drops the item. Its model floats over the floor and turns, large and with a thin beam of light
      over it, and anybody can pick it up with E. What is in an open box floats over that in the same
      way. The beam is white and blue over what hits the ghost, purple over what is laid down, and green
      over what somebody eats or drinks. What E would take has a white line around it, and a label says
      what it is and does. Whoever dies or leaves drops theirs as well
- [x] The item in the HUD, with a picture drawn with ink
- [x] What the ghost sees of it: a blurred screen, skills that are blocked, and a picture that breaks up
      while it is stunned
- [x] What survivors see of it: the ghost through walls for 8 s after it walked into a cable
- [x] Tests: every item, dropping and picking up, cheating pages

After the items:

- [x] Share of the damage with 0, 1, 2 or 3 racks running: 1, 10, 50, 100 %
- [x] Finale at 3 racks: red light, ghost 10 % faster, and three of the seven exits open. Chance says
      which ones, and their chains fall. Survivors see them through walls, and everybody sees how much is
      left of the ghost. Whoever pushes an exit for 3 s is out
- [x] The last survivor still has a chance: if a match began with at least two of them, only one is alive, no card
      is left that could bring somebody back, and fewer than three racks run, two exits open by chance. The
      last one sees them through walls. The ghost only gets to know that some are open, and its page is never told which. There is no red
      light, and the ghost is not faster. If the third rack runs after that, one more opens
- [x] Whoever has died can be brought back once in a match. Their body falls apart into pixels, and a glowing
      student card stays for 120 s. Survivors see through walls where it is, and the ghost only while nobody
      carries it. Whoever takes it with E has it in their hand, so that they cannot strike, lays it down
      with G, and loses it when they die. At one of the nine screens that the ghost comes out of they stand
      for 8 s, and the ghost gets to know where. A blow or a step away ends that, and it begins again from
      nothing. The 120 s stand still meanwhile. The friend crawls out of the screen with 50 health and without
      anything. A card does not keep a match going in which nobody is left, and whoever leaves the room
      leaves none. All numbers are in `packages/shared/src/recovery.ts` and `DOING_MS`
- [x] Scores in four kinds for each side, at most 100 each: what somebody has done for the way out, how long
      the ghost was after them, what they did with items and what they did for the others, and for the ghost
      chasing, killing, tricks that find somebody and repairs that it has undone. Whoever loses keeps what
      they have earned. `packages/shared/src/score.ts` has every number and what counts for it
- [x] End when the ghost is dead, or when every survivor has escaped or died
- [x] Results screen
- [x] Tests: damage formula and every way to end a match
- [ ] Play it and approve the phase

All numbers are first guesses, in `packages/shared/src/items.ts` and `score.ts`. The chains of an exit
fall, but its doors do not swing open.

## Phase 6: Results that stay · built, not approved yet

- [x] The game server sends results to the api with the server-to-server secret, and tries again for
      about five minutes if the api is away
- [x] `matchId` keeps a match from being counted twice. Pages can never send a score
- [x] Statistics, match history and leaderboard in the api
- [x] Pages for profile and leaderboard
- [x] The four kinds of score and the kills are kept with every match. Matches from before have another
      scale: they stay in the history and count as nights, but total, best night and leaderboard only know
      matches with the four kinds
- [x] Tests: counting once, cancelled matches, an api that is away, every number of the statistics
- [ ] Look at it and approve the phase

A guest who deletes the cookie of the page, or comes with another computer, begins again as somebody new. Phase 11
has the login against that. A result only waits in the memory of the game server, so it is lost if that stops
while the api is away.

## Phase 7: Mood and balance · begun

- [x] Sounds and music, our own or free to use, listed in `CREDITS.md`, with a volume for each in the menus
- [x] Second look for the student model
- [x] Hands that take hold of what they open, use, eat and drink, with dust, steam and warmth to see
- [x] Line-up before a match with the map behind it. Everybody has a pose while they wait, and another one
      once they are ready. The match begins five seconds after the last one is. Survivors only see a
      cloud with two eyes where the ghost stands
- [x] Every survivor is good at one thing, which they choose in the line-up. Several can choose the same, the
      ghost sees it, the page remembers it, and nobody can change it during a match. All numbers are in
      `packages/shared/src/perks.ts`:

      | Perk | On the page | What it does |
      | --- | --- | --- |
      | Quick hands | มือไว | Opens boxes 20 % faster. The checks of a blue box stay as they are |
      | Lungs of iron | ปอดเหล็ก | Runs for 10 s instead of 8 |
      | First aid | ปฐมพยาบาล | Brings a friend back at a screen in 6 s instead of 8, who then has 65 health instead of 50 |
      | Administrator | แอดมินระบบ | Repairs 15 % faster, and a missed command costs 5 % instead of 10 |
- [x] Survivors pin what they look at for their friends, with X or the middle mouse button: the ghost, an item, a
      box, a server, a closet, a card, a screen, an exit or a place on the floor. Everybody has one pin, which is
      seen through walls for 6 s, at the edge of the screen too. A pin on a server says what it needs
      next. The game server works out what was pinned, and sends pins to survivors only. The ghost is pinned
      only while it can be seen, and its pin stays where it was. All numbers are in `packages/shared/src/pins.ts`
- [x] An icon for everything that can be pinned. An item, a USB drive and a LAN cable look like they do in the hand.
      Whether a way out opens can be told from its picture alone: closed leaves as long as nobody knows, somebody who
      walks out through open ones, and chains with a lock across those that stay shut
- [ ] Listen to all of it. So far nobody has: the levels were only measured. They are in
      `apps/web/src/game/sound/table.ts`
- [ ] Look at it and approve it
- [ ] Balance after real matches: speeds, times, damage, places of boxes and closets

## Phase 8: Release

- [ ] Host web, api, game server and database
- [ ] Secrets, limits against abuse and health checks for real use
- [ ] Choose a licence for the repository
- [ ] Update the README: [first version](../README.md) is written
- [ ] Play with five people over the internet

## Phase 9: Playing with anybody · built, not approved yet

- [x] "เล่นเลย" on the launch page sends everybody to the public room with the most people, or opens another one.
      Rooms that were made for friends stay private
- [x] A place is kept for 15 s, so that two people never get the last one
- [x] The match begins at once when everybody is ready and three are there. From three people on there are 45 s to
      get ready, and 15 s once the room is full. Whoever is not ready then is back on the launch page. With fewer
      than three left the room waits on
- [x] Whoever comes late has 15 s at least, from when their page shows the line-up. For a page that still loads the
      clock stops at 15 s, and for no longer than 60 s
- [x] Three new tries by itself if a room was filled meanwhile, and no more than 12 requests in a minute
- [x] Tests: ten at once, places that nobody takes, somebody who is not ready, private rooms, a lost connection
- [ ] Play it with strangers, and approve the phase. All numbers are in `packages/shared/src/public-room.ts`
- [ ] Let a room of friends take in strangers as well, if they want to

## Phase 11: Accounts · built, not approved yet

- [x] Login with Google and Discord. It is optional, and without keys nobody sees it
- [x] A guest who logs in for the first time stays the same player. On a second computer the page asks whether both shall be joined
- [x] A match that runs meanwhile is saved for everybody, and for whoever was joined as well
- [x] `LOGIN_REQUIRED=true` lets nobody play without a login. It is off until somebody decides that
- [x] Logging out, deleting everything, and a page that tells what is kept
- [x] Tests: all of that with stand-ins for both companies, missing keys, and other pages that try to log somebody in or out
- [ ] Log in once with a real account of each company, on the development computer and on the live page
- [ ] Look at it and approve the phase

## Still to decide

- [ ] Who wins when the time is up? For now the match ends without a winner
- [ ] Should statistics count somebody who leaves as dead, and as a victim of the ghost? For now they do
- [ ] Are the times for opening boxes right? Red 7 s, blue 15 s, 1.3 s pause after a miss
- [ ] Is a repair too fast with three people? It takes 60 s alone, and 20 s with three
- [ ] Does the ghost keep the blade of the paper cutter as its weapon?
- [x] Is an item gone once it was used? A weapon is good for three uses, with a rest after each that stays with whoever has struck. Duster and keycaps wear with every use, keyboard and mouse only when they hit. Everything else is gone after one use
- [ ] Is a closet safe for long enough? It creaks after 40 s, and again every 8 s. All of it is in
      `packages/shared/src/closet.ts`
- [ ] Should the front door always be one of the exits that open? For now chance can leave it shut
- [ ] Should a match of friends also begin if one person does not get ready? For now everybody in the room has to. In a
      public room it does
- [ ] Exact numbers for phase 3: damage and pause of an attack, length of stamina
