# Credits

Everything in this project is either our own work or free to use. A new source needs a line here before it is used.

## Our own work

- All models: the student, the ghost, both kinds of boxes, the items, the server racks, the building and its furniture. The code in `art/src/figure` and `apps/web/src/game` shapes them.
- All signs, notices, posters, screens, blood stains and drawings (`art/src/signs`, `art/src/blood.ts`, `art/src/decay.ts`). People, notices and events on them are made up.
- The drawings of the HUD in `apps/web/src/assets/hud`: faces, skills, parts, items, servers, frames and paint, and the comic before a match in `apps/web/src/assets/intro`. `art/src/ink` draws them, most of them after our own models.
- The music, and all sounds that are not listed below: the heart, blows, the ghost and its cables, items, racks, closets, chains, drops of water, the wind, the alarm. The code in `apps/web/src/game/sound/made` makes them in the browser, and `apps/web/src/game/sound/pieces.ts` composes the music while it plays.
- The stored light in `apps/web/src/assets/light` and the still pictures in `apps/web/src/assets/menu`, both calculated from our own building and models.

The layout of the building follows a public virtual tour and its escape plans, see [MAP.md](MAP.md). No picture, logo or face from the tour is used.

## Inspired by

- The building of the School of Information Technology at King Mongkut's Institute of Technology Ladkrabang (KMITL).
- 4v1 horror games, above all Home Sweet Home : Online and Dead by Daylight.

Night Shift is an independent work. It is not made, sponsored or endorsed by the school or by the owners of these games. All names and trademarks belong to their owners.

## Textures

The files in `apps/web/src/assets/textures` and on the figures are made by our own tools from these scans. They are changed and mixed, and the scans themselves are not in this repository. `art/poly-haven.json` and `art/src/sources.ts` hold the addresses, `art/sources.lock.json` the checksums.

### Poly Haven, CC0 1.0

Licence: <https://polyhaven.com/license>. Each one is found at `https://polyhaven.com/a/<name>`.

asphalt_02, bark_brown_02, blue_metal_plate, brushed_concrete, concrete_wall_003, concrete_wall_008, damaged_plaster, denim_fabric_05, granite_tile, granite_tile_03, interior_tiles, laminate_floor_03, leafy_grass, leather_white, marble_01, oak_veneer_01, painted_plaster_wall, peeling_painted_wall, plywood, rosewood_veneer1, rough_linen, rubber_tiles, rubble, stretch_poplin, velour_velvet, walnut_veneer_02, white_plaster_02, worn_mossy_plasterwall

### ambientCG, CC0 1.0

Licence: <https://docs.ambientcg.com/license/>. Each one is found at `https://ambientcg.com/a/<name>`.

SurfaceImperfections004, SurfaceImperfections005, SurfaceImperfections009, SurfaceImperfections012, SurfaceImperfections013, SurfaceImperfections017, Smear001, Smear002, Paper003, Paper005, Tape005, LeafSet024

## Sounds

`art/src/sounds.ts` cuts the files in `apps/web/src/assets/sounds` from these recordings, cleans them and brings them to the same loudness. Some of them are slower, or sound as if they came out of a broken screen or from the other end of the building. The recordings themselves are not in this repository.

### Nox Sound, CC0 1.0

"Essentials Series" by Nox Sound, <https://nox-sound-design.itch.io/essentials-series-sfx-nox-sound>. Licence: <https://creativecommons.org/publicdomain/zero/1.0/>.

- Steps: Footsteps_Tile_Walk 03 to 08, Footsteps_Tile_Run 01 to 06, Footsteps_Rock_Walk 03 to 05 and 07 to 09, Footsteps_Rock_Run 02, 04, 05 and 08 to 10, Footsteps_Wood_Walk 01, 02, 04, 06, 08 and 10, Footsteps_Wood_Run 01 and 03 to 07
- Voices: Voice_Male_V1_Hit_Short 04, 06, 07, 10 and 11, Voice_Male_V1_Pain 14, 16 and 17, Voice_Male_V1_Effort 03, 06 and 08, Voice_Male_V1_Breath_Mouth_Fast_Sequence 03, Voice_Male_V2_Sigh 01 and 04, Voice_Female_V1_Hit_Short 01, 02, 05, 07 and 10, Voice_Female_V1_Pain 03, 07 and 08, Voice_Female_V1_Effort 05 and 07, Voice_Female_V1_Breath_Strong_Sequence 01, Voice_Female_V1_Sigh 10 and 11
- The ghost: Voice_Male_V2_Attack_Short 02, 03 and 08, Voice_Male_V2_Breath_Frozen 01, Voice_Male_V2_Breath_Mouth_Moderate_Sequence 02
- Boxes, servers, doors and the lifts: Vehicle_Car_Button 01 and 02, Vehicle_Car_Button_Movement 01 and 02, Vehicle_Car_Glove_Box_Interior 01 to 03, Vehicle_Car_Keys 01 and 03, Vehicle_Car_Seat_Belt 01, Vehicle_Car_Trunk_Open_Button, Vehicle_Truck_Back_Door_Closing_Exterior 01 and 03, Vehicle_Truck_Body_Movement_Interior 01 to 03, Vehicle_Truck_Buttons_Interior 01, 03, 05, 06, 09 to 11, 13 and 15, Vehicle_Truck_Door_Closing_Exterior 04 and 05, Vehicle_Truck_Door_Opening_Interior 01 and 02, Vehicle_Truck_Keys_Interior 02 and 04, Vehicle_Truck_Seat_Belt 01, Vehicle_Truck_Sliding_Door_Closing 02, Vehicle_Truck_Sliding_Door_Opening 02, Vehicle_Truck_Trunk_Closing 03 and 08, Vehicle_Truck_Trunk_Opening 01 and 04
- Cloth: Backpack_Medium_Polyester_Drop, Backpack_Small_Polyester_PickUp, Cloth_Coat_PickUp, Cloth_Winter_Coat_Throw_Moderate

### OpenGameArt, CC0 1.0

Each one is found at `https://opengameart.org/content/<name>`. Licence: <https://creativecommons.org/publicdomain/zero/1.0/>.

- The ghost: ghostly-humming, ghostly-cackle-laugh-1 and female-scream-1 by Nocturnal_Vanguard, ghost-monster-voice-moaning-growling by qubodup, female-high-pitched-scream-sfx by WuxiaScrub
- The scenes after a match: jumpscare-sound by Orcblood Finegold, horror-hit-soundpack-1 by psychhead_, flare-ignition by qubodup, catching-fire by themightyglider
- The building at night: 100-cc0-sfx-2 by rubberduck, tree-creaking by AntumDeluge, weird-chanting-sound by primbal, lost-in-a-bad-place-horror-ambience-loop by congusbongus

### Wikimedia Commons

- "Mating call of a male Tokay gecko (Gekko gecko)" by Richard Ling, public domain
- "Demonic Woman Scream" by nick121087 and "ahhh" by UncleSigmund, CC0 1.0

## Logos of other companies

The logos on the buttons of the login, in `apps/web/src/components/logos.tsx`, are trademarks of Google and Discord. They are not free
to use: both companies give them out for such buttons, unchanged and under their rules. They do not mean that the game belongs to them.

- Google: <https://developers.google.com/identity/branding-guidelines>
- Discord: <https://discord.com/branding>

## Typefaces, SIL Open Font License 1.1

- Sarabun Regular and Bold, Copyright 2018 The Sarabun Project Authors, <https://github.com/cadsondemak/Sarabun>
- Mali Regular, Copyright 2018 The Mali Project Authors, <https://github.com/cadsondemak/Mali>

The web app serves them as smaller WOFF2 files, together with their licence in `apps/web/public/licenses/fonts.txt`.
