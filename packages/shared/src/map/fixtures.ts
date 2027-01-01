type Size = readonly [width: number, height: number, depth: number];

const standing = (width: number, height: number, depth: number) =>
  ({ size: [width, height, depth] as Size, solid: true }) as const;
/** On a wall or a ceiling, where nobody can walk into it. */
const hanging = (width: number, height: number, depth: number) =>
  ({ size: [width, height, depth] as Size, solid: false }) as const;

/**
 * Everything that furnishes the building, with the space it takes up when its front faces
 * south. Chairs are part of the table they belong to, so that rooms keep clear lanes to run
 * through. The web app has a model for each kind. Where that leaves much of the space free,
 * `footprints.json` tells what of it is in the way.
 */
export const FIXTURES = {
  // Seating
  linkedChairs: standing(2.3, 0.82, 0.6),
  sofa: standing(1.7, 0.75, 0.8),
  ottoman: standing(0.6, 0.42, 0.6),
  booth: standing(2.2, 1.25, 0.75),
  stoolRed: standing(0.42, 0.45, 0.42),
  stoolYellow: standing(0.42, 0.45, 0.42),
  stoolGreen: standing(0.42, 0.45, 0.42),
  theatreSeats: standing(4.64, 0.95, 0.62),

  // Tables, with their chairs
  cafeTable: standing(0.8, 0.76, 1.35),
  redTable: standing(1.7, 0.8, 1.7),
  studyDesk: standing(1.6, 0.8, 1.45),
  meetingTable: standing(2.8, 0.85, 2.1),
  darkTable: standing(2.6, 0.82, 1.95),
  barTable: standing(2.2, 1.06, 1.25),
  lectureDesk: standing(2.55, 0.9, 1.15),
  pcRow: standing(2.86, 1.2, 1.2),
  officeDesk: standing(1.5, 1.2, 1.5),
  creativeTable: standing(3, 0.85, 1.5),
  podTable: standing(1.7, 0.85, 1.7),
  podTableBright: standing(1.7, 0.85, 1.7),
  projectTable: standing(2.3, 0.95, 2.1),
  foldTable: standing(1.8, 0.75, 0.6),
  teacherDesk: standing(1.8, 1.15, 0.75),
  podium: standing(0.65, 1.15, 0.5),
  reception: standing(3, 1.1, 0.75),

  // Storage and displays
  shelf: standing(1.2, 1.8, 0.4),
  /** It leans on what stands in front of it, and nobody fits below it. */
  fallenShelf: standing(1.2, 1.17, 1.78),
  metalShelf: standing(1.6, 2, 0.55),
  /** What a server lab has standing around, without doors. Those that players repair are not among them. */
  openRack: standing(0.62, 2.05, 0.7),
  /** Old tables and chairs, thrown onto each other. */
  heap: standing(2.2, 1.5, 1.6),
  longDesk: standing(2.1, 0.78, 0.75),
  cabinet: standing(0.9, 1.9, 0.45),
  navyCabinet: standing(1.8, 0.85, 0.45),
  lockers: standing(1.8, 1.55, 0.45),
  mailShelf: standing(1.3, 1.15, 0.4),
  displayCounter: standing(1.9, 1, 0.75),
  displayCase: standing(1.7, 0.95, 0.65),
  posterStand: standing(0.9, 1.9, 0.35),
  noticeStand: standing(0.75, 1.5, 0.45),
  digitalBoard: standing(1.7, 2, 0.5),
  tvStand: standing(1.5, 1.75, 0.6),
  rollingBoard: standing(1.7, 1.9, 0.55),
  boxes: standing(0.9, 0.9, 0.7),

  // Gym
  pingPong: standing(1.55, 0.78, 2.76),
  multiGym: standing(1.3, 2.1, 1.7),
  powerRack: standing(1.4, 2.2, 1.4),
  dumbbells: standing(1.9, 1, 0.6),
  spinBike: standing(0.5, 1.15, 1.1),
  gymBench: standing(0.5, 0.5, 1.3),

  // Corridors and toilets
  vending: standing(1, 1.9, 0.82),
  sanitizer: standing(0.3, 1.2, 0.3),
  bin: standing(0.36, 0.7, 0.36),
  plant: standing(0.5, 1.4, 0.5),
  cone: standing(0.36, 0.7, 0.36),
  wetFloor: standing(0.35, 0.62, 0.4),
  cleaningCart: standing(0.55, 1.1, 1),
  clinicBed: standing(0.9, 0.85, 2),
  cubicle: standing(1.05, 2, 1.5),
  basin: standing(0.75, 0.9, 0.5),
  urinal: standing(0.6, 1.3, 0.4),

  /** One side of the portal around the front door. */
  portalPost: standing(0.22, 2.9, 1.4),

  // Doors that stay shut until a later phase opens them
  closedMainDoor: standing(3, 2.4, 0.14),
  closedFireDoor: standing(1.8, 2.3, 0.14),
  closedRedDoor: standing(1.1, 2.3, 0.14),
  stairBarrier: standing(2, 1, 0.1),

  // On walls
  whiteboard: hanging(2.6, 1.25, 0.06),
  projectorScreen: hanging(2.4, 1.9, 0.08),
  stageScreen: hanging(4.2, 2.6, 0.08),
  tvWall: hanging(1.5, 0.88, 0.07),
  wallAc: hanging(1.3, 0.34, 0.26),
  extinguisher: hanging(0.2, 0.6, 0.2),
  hoseCabinet: hanging(0.85, 1.2, 0.24),
  alarm: hanging(0.2, 1.1, 0.1),
  emergencyLight: hanging(0.4, 0.3, 0.14),
  liftPortal: hanging(5, 3.2, 0.12),
  liftPortalRed: hanging(5, 3.2, 0.12),
  steelDoors: hanging(1.7, 2.2, 0.08),
  shaftDoors: hanging(2.4, 2.4, 0.08),
  fireDoor: hanging(1, 2.15, 0.1),
  turquoiseDoor: hanging(0.95, 2.6, 0.08),
  controlWindow: hanging(2.4, 1.1, 0.08),
  facetedWall: hanging(3.4, 4.3, 0.4),
  slatScreen: hanging(2.4, 2.4, 0.14),
  woodSlats: hanging(2.4, 2.6, 0.14),
  curtain: hanging(2.4, 5.2, 0.4),
  speaker: hanging(0.22, 0.36, 0.2),

  // Under ceilings
  projector: hanging(0.36, 0.5, 0.36),
  ceilingAc: hanging(0.9, 0.06, 0.9),
  vent: hanging(1.2, 0.03, 0.4),
  roundSpeaker: hanging(0.3, 0.03, 0.3),
  exitSign: hanging(0.6, 0.3, 0.06),
  spotRow: hanging(8, 0.5, 0.3),
  timberSlats: hanging(3.4, 0.2, 0.09),
  portal: hanging(4.4, 2.9, 1.4),

  // Outdoors
  tree: hanging(5, 7, 5),
  streetLamp: hanging(0.4, 5, 0.4),
} as const satisfies Record<string, { size: Size; solid: boolean }>;

export type FixtureKind = keyof typeof FIXTURES;
