# Map

The game plays in the KMITL School of Information Technology building: floor 1, the mezzanine
(floor M) and floor 2. This file says what was seen in the real building, what was guessed, and
what the game made of it.

- Source: the public tour at https://vtour.it.kmitl.ac.th/v6.0.2/, viewed in December 2026.
- Nothing was copied from it. Tour pictures were only used to compare shapes, sizes and colours.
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

The corridors of floor M and of floor 2 each form a loop: the tour can be walked all the way
round without turning back.

### 1.2 Stairs, ramps and lifts

- Two lifts beside each other, reached from the lobby and from the lift hall of floor 2. The
  plans number them 1 and 2.
- Seven white stone steps and a separate paved ramp lead from the lobby up to the mezzanine.
- Wide white stairs in the atrium lead from the mezzanine to floor 2.
- Stairs beside the void of the atrium go on to floor 3.
- Wooden stairs in the common room lead up to the Inter Zone.
- The plans show fire exits to the north and to the south-west on both floors.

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

## 2. Inferred

None of this can be read from the tour, so it may be wrong for the real building.

- **Sizes.** The tour has no scale. Counting floor tiles, taken as 0.6 m, and comparing with
  doors gives a main part of about 34 by 75 m. The game uses 34 by 63 m, and the auditorium
  stands out 14 m to the west.
- **Heights.** 4.8 m from floor 1 to floor 2, and 1.2 m from floor 1 to the mezzanine, from the
  number of steps.
- **North.** Taken from the plans, where the common room is at the top.
- **Rooms that were never entered**: their furniture, colours and second doors.
- **What the centre block of the mezzanine holds.**
- **Where the fire stairs run**, because the tour stops at their doors.

## 3. The map of the game

Units are metres. x goes to the east, z to the south and y upwards. The north-west corner of the
common room is the origin. Floors lie at y 0 (floor 1), 1.2 (mezzanine) and 4.8 (floor 2). The
foyer stands 0.6 above floor 1, and the seats of the auditorium go down to -0.4.

### 3.1 Rooms

| Id | Name | Size | Ways out |
| --- | --- | --- | --- |
| `common` | Common Room | 9 × 14 | Two doors to `north-corridor`, stairs to `inter` |
| `north-corridor` | ทางเดินทิศเหนือ | 3 × 14 | `common`, open to `lobby` |
| `toilet-1` | ห้องน้ำชั้น 1 | 5 × 3 | Two doorways to `passage` |
| `passage` | หน้าห้องน้ำ | 9 × 4 | `toilet-1`, `111`, open to `foyer` and `lobby` |
| `foyer` | หน้าหอประชุม | 14 × 4 | Two doors to `auditorium`, steps to `passage` |
| `auditorium` | หอประชุม | 14 × 16 | Two doors to `foyer`, side door to `111` |
| `111` | ห้องออกกำลังกาย 111 | 9 × 12 | `passage`, `lobby`, `auditorium` |
| `lobby` | โถงกระจก | 25 × 18.5 | `111`, open to `north-corridor` and `passage`, ramp and steps to `atrium`, lift, exit |
| `atrium` | ลานชั้นลอย | 16 × 13 | Ramp and steps to `lobby`, stairs to floor 2, open to `m-corridors`, `m05`, `m04`, `m22`, `m23` |
| `m-corridors` | ทางเดินชั้นลอย | 16 × 15 | `atrium`, all rooms around it, `fire-stairs-m` |
| `m05` | งานบริการ M05 | 9 × 9 | Two doors to `atrium` |
| `m04`, `m22` | ห้องบรรยาย M04, M22 | 9 × 9.5 | `atrium` and `m-corridors` |
| `m03`, `m21` | ห้องบรรยาย M03, M21 | 9 × 9.5 | Two doors to `m-corridors` |
| `m23` | ห้องบรรยาย M23 | 9 × 9 | Two doors to `atrium` |
| `m15`, `m19` | ห้องประชุมย่อย, ห้องพยาบาล | 5 × 3.5 | One to each corridor, and one between them |
| `m13`, `m17` | ห้องเก็บของ, ห้องซ่อมคอม | 5 × 3.5 | One to each corridor, and one between them |
| `toilet-m` | ห้องน้ำชั้นลอย | 10 × 5.5 | Two doorways to `m-corridors` |
| `fire-stairs-m`, `fire-stairs-2` | บันไดหนีไฟ | 13 × 5 | One door on each floor, exit on the mezzanine |
| `inter` | Inter Zone | 9 × 14 | Two doors to `corridors-2`, stairs to `common` |
| `209` | ห้องสัมมนา 209 | 9 × 6 | Two doors to `corridors-2` |
| `207` | แล็บ 207 | 9 × 9 | Two doors to `corridors-2` |
| `205` | แล็บ 205 | 9 × 14 | Two doors to `corridors-2` |
| `203` | แล็บ 203 | 9 × 15 | Two doors to `corridors-2` |
| `creative` | Creative and Ideation | 10 × 7.5 | Doors to the north, west and east, three pods |
| `peer-1` to `peer-3` | ห้องติว 1 to 3 | 3.3 × 2.8 | One door to `creative` |
| `227` | ห้องประชุม 227 | 9 × 6 | Two doors to `corridors-2` |
| `pb1`, `pb2` | Project Based 1, 2 | 9 × 11 | Two doors each to `corridors-2`, and one between them |
| `toilet-2` | ห้องน้ำชั้น 2 | 10 × 4.8 | Two doorways to `corridors-2` |
| `lift-hall` | หน้าลิฟต์ชั้น 2 | 5 × 8 | Open to `corridors-2`, lift |
| `balcony` | ระเบียงเหนือโถงกระจก | 5 × 6.5 | Open to `corridors-2` |
| `corridors-2` | ทางเดินชั้น 2 | 16 × 58 | All rooms of floor 2, `fire-stairs-2`, stairs to the mezzanine |

### 3.2 Ways between the floors

| Way | From | To |
| --- | --- | --- |
| `common-stairs` | Common Room | Inter Zone |
| Lift | Lobby | Lift hall |
| `lobby-ramp`, `lobby-steps` | Lobby | Atrium |
| `atrium-stairs` | Atrium | Corridors of floor 2 |
| `fire-stairs` | South end of the mezzanine | South end of floor 2 |
| `third-floor-stairs` | Lift hall | Closed |

So floor 2 can be reached in four places: in the north, at the lifts, in the middle and in the
south.

### 3.3 Places of the game

- **Server racks**, 4 of which 3 have to be restored. The map has 12 places for them, 4 on every
  floor, and every match draws four: at least one on each floor, and those on the same floor at least
  12 m apart. Nothing is in the way where none stands.

  | Floor | Places |
  | --- | --- |
  | 1 | Stage of the auditorium, common room, lobby, fitness room 111 |
  | M | M21, M03, service office M05, atrium |
  | 2 | Inter Zone, lab 203, seminar room 209, Project Based 2 |

  Up to three people can work on one at the same time: in the auditorium, the lobby, M03, the atrium
  and room 209. Something beside each of the others leaves room for two. The tests of
  `packages/shared` say which places are free.
- **Exits**, 2: the front door in the lobby and the fire exit at the south end of the mezzanine. They
  open once three servers run. The doors do not swing: whoever has pushed one for three seconds is out.
- **Boxes to search**, 20: 12 ordinary ones with an item each, and 8 with server equipment, which is
  exactly one drive and one cable for each of the four racks. Their places are under `boxes` in the
  map file.
- **Start**, 12 places in 12 rooms, under `spawns` in the map file. In every match, chance puts everybody
  into another one: first the ghost, and then the survivors more than 20 metres away from it.

  | Storey | Rooms |
  | --- | --- |
  | 1 | Lobby, common room, auditorium |
  | M | Atrium, M04, M21, M23 |
  | 2 | Inter Zone, labs 207 and 203, Project Based 1, balcony |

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
- Left out: the upper gym level, G25, M12, M20, M24, 212 to 214, a sunken stair beside the ramp, and
  everything above floor 2.
- Creative and Ideation is one room instead of two.
- The faculty's logo, murals, posters and faces are not in the game. All signs, posters and
  drawings are our own.
- The building looks abandoned and haunted. The real one does not.

## 4. Changing the map

1. Edit `packages/shared/src/map/it-building.json`. `types.ts` beside it explains every field.
2. Run `bun run --filter @night-shift/shared test`. It walks through the whole building with the
   physics of the game and fails if a room, rack, box or exit cannot be reached, or if a large room
   has fewer than two ways out.
3. Run `bun run light`. The light is worked out in advance, and the app refuses to show a building
   that its light was not made for.
