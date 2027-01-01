# Map

The game plays in the KMITL School of Information Technology building: floor 1, the mezzanine
(floor M), floor 2 and floor 3. This file says what was seen in the real building, what was
guessed, and what the game made of it.

- Source: the public tour at https://vtour.it.kmitl.ac.th/v6.0.2/ with its escape plans, viewed in
  December 2026, and for floor 3 also other 360° photos of the same places.
- Nothing was copied from them. The pictures were only used to compare shapes, sizes and colours.
- The map itself is one file, `packages/shared/src/map/it-building.json`. The web app draws it and
  the game-server collides with it.

## 1. Observed

### 1.1 Rooms and ways

"Entered" means that the tour has a picture taken inside. The other rooms were seen from their
door, through glass, or only as a label on the escape plans.

| Floor | Place | Seen | What it connects to |
| --- | --- | --- | --- |
| 1 | Lobby with glass front | entered | Outside through an automatic door, common room, fitness room, auditorium foyer, ramp and steps to floor M, two lifts |
| 1 | Common Room 107 | entered | Lobby side at its south end, own stairs on its east side, toilets south of it |
| 1 | Auditorium with raised foyer | entered | Foyer, which leads to the lobby |
| 1 | Fitness Room 111 | entered | Lobby; it has an upper level inside |
| 1 | Toilets | door only | Between common room and foyer |
| 1 | G25 | plan only | South-east corner of the lobby |
| M | Lecture rooms M04 and M22 | entered | Corridors on their inner side |
| M | Service office M05 | through glass | West corridor |
| M | M03, M21, M23 | plan only | Corridors |
| M | Centre block M12 to M20 and M24 | from outside | Stands between the two corridors, with a cross corridor south of it |
| M | Atrium | entered | Ramp and steps from the lobby, wide stairs to floor 2 |
| M | Toilets | door only | South end of the cross corridor |
| 2 | Labs 203, 205 and 207 | entered | West corridor |
| 2 | Creative and Ideation 1 and 2 | entered | Corridor, each other |
| 2 | Peer Tutor 1 to 3 | entered | Creative and Ideation 1 |
| 2 | Project Base 2 | entered | East corridor, at two places |
| 2 | Inter Zone with void and stairs | from the corridor | Common room below it |
| 2 | 209, 212 to 214, 227 and a second project room | plan only | Corridors |
| 2 | Lift hall | entered | Corridors, atrium stairs, stairs to floor 3 |
| 3 | Lift hall between two glass fronts | entered | Both corridors, stairs down to floor 2 and up to floor 4 |
| 3 | Computer labs 304, 306 and 308 | entered | West corridor. Small lobbies with doors lie between one lab and the next |
| 3 | Yard 322, full of old furniture and boxes | entered | Open to the west corridor, doors to the east corridor |
| 3 | Project Base 4, room 335 | entered | East corridor, at two places |
| 3 | North corridor with tall windows | entered | Fire exit behind a red door |
| 3 | 310, 313 to 317, 323 to 325, 327 to 334 | door or plan only | Corridors |
| 3 | Toilets | door only | Between the south ends of the two corridors |

The corridors of floor M, of floor 2 and of floor 3 each form a loop: the tour can be walked all the
way round without turning back.

### 1.2 Stairs, ramps and lifts

- Two lifts beside each other, reached from the lobby and from the lift halls of floors 2 and 3. The
  plans number them 1 and 2.
- Seven white stone steps and a separate paved ramp lead from the lobby up to the mezzanine.
- Wide white stairs in the atrium lead from the mezzanine to floor 2.
- Stairs beside the void of the atrium go on to floor 3.
- Wooden stairs in the common room lead up to the Inter Zone.
- Every plan shows a fire exit in the north and one in the south-west.
- The plan of floor 1 has one more way out in the east of the lobby, with steps beside the pond.

### 1.3 Materials and colours

| Place | Floor | Walls and ceiling | Things that make it recognisable |
| --- | --- | --- | --- |
| Lobby | Polished grey-brown speckled granite in 0.6 m tiles, black granite strips, a curved dark band | Curved glass front with white mullions, round raw concrete columns with a metal band, white ceiling with a curved light cove | Lift core in grey granite with a turquoise board of doodles, black frame around the front door, white reception counter, digital board on a blue base, black linked chairs, black sofas, orange stools |
| Lifts | Granite; upstairs a mosaic of cream, teal and brown tiles | Black granite around two steel doors with red-brown headers; red doors upstairs | Blue screen between the doors |
| Ramp | Beige paving in a herringbone pattern | Light blue side wall, rails on white posts | Traffic cone |
| Common Room | Pale grey planks with warm wooden zones | White walls, marble columns, timber slats under a dark void, two-storey windows | Navy booths and cabinets, white round tables, red, yellow and green stools, partitioned desks, faceted wall with blue niches |
| Fitness Room | Cream tiles, black skirting | Pale mint, double height, navy steel rails | Dark green table-tennis tables, spin bikes, power rack, black mats |
| Foyer | Granite with black strips | Yellow walls, tall windows, concrete columns | Orange wooden double doors with beige panels, white desks for two |
| Auditorium | Sloped beige tiles with shallow steps | Vertical wooden panels, angled black ceiling coffers | Red seats with black shells, stage with dark red curtains, dark window of the control room |
| Mezzanine | Cream tiles, black strips, blue-grey patches | White, centre block slate blue, dark ceiling grilles, windows with blue blinds | Orange columns, blue-grey parapets with steel rails, red hose cabinets, glass display cases |
| Lecture rooms | Cream tiles | White with a dark blue back wall, ceiling grid with light panels | White desks for three, blue mesh chairs, whiteboard, screen, podium |
| Floor 2 corridors | Teal tiles, dark centre line, pairs of cream tiles | White, black grid light panels, slate wall in the north | Orange columns, wooden lockers, grey steel shaft doors, red and green extinguishers |
| Computer labs | Cream tiles, dark cable covers | White, wall air conditioners | Rows of white desks with black monitors, letters C to H above the rows |
| Creative 1 | Pale planks, platform of dark red wood | White ceiling with black lines and blue light panels, glass front with a blue band | Three glass pods, blue, orange-red and blue |
| Creative 2 | Pale planks | Blue recessed ceiling with a ring lamp, dark wall with a network pattern | Wooden conference table |
| Project rooms | Grey vinyl planks | Plywood columns, folding partitions | Light wooden trapezoid tables, black and blue office chairs |
| Lift hall of floor 3 | Light blue tiles with fields of cream and brown ones | Black stone around two red doors, one bright blue wall, glass fronts in steel frames, black grid light panels | A blue "3" over the buttons, blue boards with the numbers of the rooms |
| Floor 3 corridors | Light blue tiles, brown lines | White, grey-blue in the north, tall windows with a rail | Red fire door with small notices, red hose cabinets |
| Void over the atrium | None | High white wall with two rows of small windows in red, yellow and blue frames | Grey parapets with steel rails, orange columns further down |
| Labs of floor 3 | Cream tiles, gratings over the channels for cables, a low platform in front | White with a bright blue wall in front, blue blinds | Rows of white desks with black monitors, green and navy chairs, open network racks at the back of 306 |
| Yard 322 | Light blue tiles | White and grey | Piles of boxes, old printers and chairs behind red and white tape |
| Project Base 4 | Brown planks | Wooden slats on both sides of a white screen, black panel over it | Long wooden tables, blue office chairs |

## 2. Inferred

None of this can be read from the tour, so it may be wrong for the real building.

- **Sizes.** The tour has no scale. Counting floor tiles, taken as 0.6 m, and comparing with
  doors gives a main part of about 34 by 75 m. The game uses 34 by 63 m, and the auditorium
  stands out 14 m to the west.
- **Heights.** 4.8 m from floor 1 to floor 2, and 1.2 m from floor 1 to the mezzanine, from the
  number of steps. The 3.9 m from floor 2 to floor 3 follow from the height of its rooms.
- **North.** Taken from the plans, where the common room is at the top.
- **Rooms that were never entered**: their furniture, colours and second doors.
- **What the centre block of the mezzanine holds.**
- **Where the fire stairs run**, because the tour stops at their doors.

## 3. The map of the game

Units are metres. x goes to the east, z to the south and y upwards. The north-west corner of the
common room is the origin. Floors lie at y 0 (floor 1), 1.2 (mezzanine), 4.8 (floor 2) and 8.7
(floor 3). The foyer stands 0.6 above floor 1, and the seats of the auditorium go down to -0.4.

People can walk on about 2,770 m²: 580 on floor 1, 580 on the mezzanine, 740 on floor 2 and 860 on
floor 3. Less than 4 % of that is a dead end, from which only one way leads back.

### 3.1 Rooms

| Id | Name | Size | Ways out |
| --- | --- | --- | --- |
| `common` | Common Room | 9 × 14 | Two doors to `north-corridor`, stairs to `inter` |
| `north-corridor` | ทางเดินทิศเหนือ | 3 × 14 | `common`, open to `lobby`, exit |
| `toilet-1` | ห้องน้ำชั้น 1 | 5 × 3 | Two doorways to `passage` |
| `passage` | หน้าห้องน้ำ | 9 × 4 | `toilet-1`, `111`, open to `foyer` and `lobby` |
| `foyer` | หน้าหอประชุม | 14 × 4 | Two doors to `auditorium`, steps to `passage`, exit |
| `auditorium` | หอประชุม | 14 × 16 | Two doors to `foyer`, side door to `111` |
| `111` | ห้องออกกำลังกาย 111 | 9 × 12 | `passage`, `lobby`, `auditorium` |
| `lobby` | โถงกระจก | 25 × 18.5 | `111`, open to `north-corridor` and `passage`, ramp and steps to `atrium`, right lift, two exits |
| `atrium` | ลานชั้นลอย | 16 × 13 | Ramp and steps to `lobby`, stairs to floor 2, open to `m-corridors`, `m05`, `m04`, `m22`, `m23` |
| `m-corridors` | ทางเดินชั้นลอย | 16 × 15 | `atrium`, all rooms around it, `fire-stairs-m` |
| `m05` | งานบริการ M05 | 9 × 9 | Two doors to `atrium`, a hole to crawl through to `m04` |
| `m04`, `m22` | ห้องบรรยาย M04, M22 | 9 × 9.5 | `atrium` and `m-corridors` |
| `m03`, `m21` | ห้องบรรยาย M03, M21 | 9 × 9.5 | Two doors to `m-corridors` |
| `m23` | ห้องบรรยาย M23 | 9 × 9 | Two doors to `atrium` |
| `m15`, `m19` | ห้องประชุมย่อย, ห้องพยาบาล | 5 × 3.5 | One to each corridor, and one between them |
| `m13`, `m17` | ห้องเก็บของ, ห้องซ่อมคอม | 5 × 3.5 | One to each corridor, and one between them |
| `toilet-m` | ห้องน้ำชั้นลอย | 10 × 5.5 | Four doorways to `m-corridors` |
| `fire-stairs-m`, `fire-stairs-2`, `fire-stairs-3` | บันไดหนีไฟ | 13 × 5 | One door on each floor, exit on the mezzanine, a hole to crawl through to `304` |
| `inter` | Inter Zone | 9 × 14 | Two doors to `corridors-2`, stairs to `common` |
| `209` | ห้องสัมมนา 209 | 9 × 6 | Two doors to `corridors-2` |
| `207` | แล็บ 207 | 9 × 9 | Two doors to `corridors-2`, through a lobby to `205` |
| `205` | แล็บ 205 | 9 × 14 | Two doors to `corridors-2`, through lobbies to `207` and `203` |
| `203` | แล็บ 203 | 9 × 15 | Two doors to `corridors-2`, through a lobby to `205` |
| `creative` | Creative and Ideation | 10 × 7.5 | Doors to the north, west and east, three pods |
| `peer-1` to `peer-3` | ห้องติว 1 to 3 | 3.3 × 2.8 | One door to `creative` |
| `227` | ห้องประชุม 227 | 9 × 6 | Two doors to `corridors-2` |
| `pb1`, `pb2` | Project Based 1, 2 | 9 × 11 | Two doors each to `corridors-2`, and one between them |
| `toilet-2` | ห้องน้ำชั้น 2 | 10 × 4.8 | Four doorways to `corridors-2` |
| `lift-hall` | หน้าลิฟต์ชั้น 2 | 5 × 8 | Open to `corridors-2`, both lifts |
| `balcony` | ระเบียงเหนือโถงกระจก | 5 × 6.5 | Open to `corridors-2` |
| `corridors-2` | ทางเดินชั้น 2 | 16 × 58 | All rooms of floor 2, `fire-stairs-2`, stairs to the mezzanine and to floor 3, exit |
| `317` | ห้องเรียน 317 | 9 × 5.2 | `corridors-3`, `316` |
| `316` | ห้องเรียน 316 | 9 × 5.2 | Two doors to `corridors-3`, `317`, `313` |
| `313` | ห้องพักอาจารย์ 313-315 | 9 × 3.6 | `corridors-3`, `316`, `310` |
| `310` | ห้องเก็บของ 310 | 9 × 6 | `corridors-3`, `313`, `308` |
| `308` | แล็บ 308 | 9 × 11 | Two doors to `corridors-3`, `310`, through a lobby to `306` |
| `306` | แล็บ 306 | 9 × 12 | Two doors to `corridors-3`, through lobbies to `308` and `304` |
| `304` | แล็บ 304 | 9 × 15 | Two doors to `corridors-3`, through a lobby to `306`, a hole to crawl through to `fire-stairs-3` |
| `328` | ห้องเรียน 328 | 5 × 8.4 | Two doors to `corridors-3` |
| `325` | ห้องเรียน 324-325 | 5 × 5 | `corridors-3`, `323` |
| `323` | ห้องเรียน 323 | 4.6 × 8 | `corridors-3`, `325`, `322` |
| `322` | ลานของเก่า | 10 × 6.4 | Open to `corridors-3` in the west, a door in the east, `323`, `foyer-3`, stairs to floor 2 |
| `foyer-3` | มุมนั่งพักชั้น 3 | 10 × 3.6 | Two doors to `corridors-3`, two doorways to `322` |
| `toilet-3` | ห้องน้ำชั้น 3 | 10 × 4.8 | Four doorways to `corridors-3` |
| `pb4` | Project Based 4 | 9 × 11 | Two doors to `corridors-3` |
| `332` | ห้องเรียน 332-333 | 9 × 11 | Two doors to `corridors-3` |
| `lift-hall-3` | หน้าลิฟต์ชั้น 3 | 5 × 8 | Glass doors to both sides of `corridors-3`, left lift |
| `corridors-3` | ทางเดินชั้น 3 | 16 × 58 | All rooms of floor 3, `fire-stairs-3`, exit |

### 3.2 Ways between the floors

| Way | From | To |
| --- | --- | --- |
| `common-stairs` | Common Room | Inter Zone |
| Right lift | Lobby | Lift hall of floor 2 |
| Left lift | Lift hall of floor 2 | Lift hall of floor 3 |
| `lobby-ramp`, `lobby-steps` | Lobby | Atrium |
| `atrium-stairs` | Atrium | Corridors of floor 2 |
| `fire-stairs` | South end of the mezzanine | South end of floor 2 |
| `third-floor-stairs` | Lift hall of floor 2 | Yard 322 on floor 3 |
| `upper-fire-stairs` | South end of floor 2 | South end of floor 3 |

So floor 2 can be reached in four places: in the north, at the lifts, in the middle and in the
south. Floor 3 can be reached in three: at the lifts, in the middle and in the south.

Each lift only goes between two floors, so that whoever wants to get from the lobby to floor 3 has to change
on floor 2, where both doors are side by side. A number and an arrow over a door say where it goes. The left
door of the lobby and the right one of floor 3 never open: they are dark, and tied shut with thread.

### 3.3 Places of the game

- **Server racks**, 4 of which 3 have to be restored. The map has 16 places for them, 4 on every
  floor, and every match draws one on each floor. Nothing is in the way where none stands.

  | Floor | Places |
  | --- | --- |
  | 1 | Stage of the auditorium, common room, lobby, fitness room 111 |
  | M | M21, M03, service office M05, atrium |
  | 2 | Inter Zone, lab 203, seminar room 209, Project Based 2 |
  | 3 | Labs 306 and 304, yard 322, Project Based 4 |

  Up to three people can work on one at the same time: in the auditorium, the lobby, M03, the atrium,
  room 209, labs 306 and 304, yard 322 and Project Based 4. Something beside each of the others leaves
  room for two. The tests of `packages/shared` say which places are free.
- **Exits**, 7. All of them are chained up. Once three servers run, the chains of three fall to the
  floor, and chance says which ones. So nobody knows the way out before. The three in the north lie
  above each other at the same stairs, and no more than one of them opens. The doors do not swing:
  whoever has pushed one for three seconds is out.

  | Id | Name | Where |
  | --- | --- | --- |
  | `exit-main` | ประตูหน้า | Front of the lobby |
  | `exit-pond` | ประตูริมสระน้ำ | Curved glass in the east of the lobby |
  | `exit-west` | ประตูข้างหอประชุม | West end of the foyer |
  | `exit-fire` | ทางหนีไฟทิศใต้ | Fire stairs at the south end of the mezzanine |
  | `exit-north`, `exit-north-2`, `exit-north-3` | ประตูหลังทิศเหนือ, ทางหนีไฟชั้น 2, ทางหนีไฟชั้น 3 | North end of the corridor on floors 1, 2 and 3 |

- **Boxes to search**, 34: 22 ordinary ones with an item each, and 12 with server equipment, which is
  six drives and six cables, so two more of each than the four racks need. Their places are under
  `boxes` in the map file.
- **Closets to hide in**, 12, three on every floor, under `closets` in the map file. One person fits
  into each. The ghost does not see anybody inside, but it can open a closet and pull them out, and a
  closet creaks when somebody stays in it for more than 40 seconds.

  | Floor | Places |
  | --- | --- |
  | 1 | North corridor, lobby, auditorium |
  | M | M04, M21, corridors |
  | 2 | Inter Zone, lab 205, corridors |
  | 3 | Rooms 310 and 328, lab 304 |

- **Holes to crawl through**, 2: between M04 and M05, and between lab 304 and the fire stairs of
  floor 3. Only survivors who crouch fit through them, so the ghost has to go around.
- **Start**, 16 places in 16 rooms, under `spawns` in the map file. In every match, chance puts everybody
  into another one: first the ghost, and then the survivors more than 20 metres away from it.

  | Storey | Rooms |
  | --- | --- |
  | 1 | Lobby, common room, auditorium |
  | M | Atrium, M04, M21, M23 |
  | 2 | Inter Zone, labs 207 and 203, Project Based 1, balcony |
  | 3 | Labs 304 and 308, room 332, seats in the south |

  `turn` is where they look, and they need a free way ahead. After the comic the camera goes once around
  everybody, so two metres around each place have to be free as well.
- **Line-up**: before a match everybody stands in the lobby and gets ready, and the map is behind them.
  Every map has its own, under `lineUp` in the map file: five places for survivors with the one in front
  first, one for the ghost, the camera, and a lamp for each side. Survivors do not see the ghost there,
  only a cloud with two eyes. The tests of `packages/shared` say if somebody stands in a wall, cannot be
  seen, or has no room around them at the start.

### 3.4 What differs from the real building, and why

- Every large room has at least two ways out, whether or not the real one has, so that nobody is
  trapped in a dead end.
- The centre block of the mezzanine is four small rooms with doors through it. That makes a short
  way between the two corridors for whoever is chased. What the rooms are used for is made up.
- Left out: the upper gym level, G25, M12, M20, M24, 212 to 214, a sunken stair beside the ramp, the
  small toilets beside room 313, and everything above floor 3.
- Rooms 327, 329 to 331 and 334 are locked doors with their numbers. Nobody can go in.
- Rooms 310 to 317 have doors from one to the next, and so do 323 to 325. The small lobbies behind the
  doors of the labs are real, but that one can walk through them into the next lab is not.
- The front door, the one beside the pond, the back door and the fire exits are where the plans have
  them. The door at the west end of the foyer is made up.
- The stairs from floor 2 to floor 3 are one straight flight that ends at yard 322, so that the three ways
  up lie apart. The real ones turn back halfway and end in front of the lifts.
- Yard 322 has walls to the south and to the east corridor. The real one is open on that side as well.
- Creative and Ideation is one room instead of two.
- The faculty's logo, murals, posters and faces are not in the game. All signs, posters and
  drawings are our own.
- The building looks abandoned and haunted. The real one does not.

## 4. Changing the map

1. Edit `packages/shared/src/map/it-building.json`. `types.ts` beside it explains every field.
2. Run `bun run --filter @night-shift/shared test`. It walks through the whole building with the
   physics of the game and fails if a room, rack, box or exit cannot be reached, or if a large room
   has fewer than two ways out.
   Tables with chairs, and a few other things, are in the way only where something of them stands.
   `footprints.json` has their outlines, and `bun run footprints` makes it from their models.
3. Run `bun run light`. The light is worked out in advance, and the app refuses to show a building
   that its light was not made for.
