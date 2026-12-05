// Solmar Bay: the city, the cars, the missions and the story.
// Everything here is original: a sun-soaked modern coastal city of its own invention,
// its own people, vehicles and places. Nothing is taken from any commercial game.

// --- City layout ------------------------------------------------------------
export const STREETS_X = [-156, -104, -52, 0, 52, 104, 156];
export const STREETS_Z = [-156, -104, -52, 0, 52, 104, 156];
export const ROAD_WIDTH = 12;
export const BLOCK = 52; // street pitch
export const CITY_HALF = 182; // city edge (buildings stop here)
export const BOUND = 190; // invisible wall for cars and the player
export const BEACH_Z = 182; // sand starts
export const WATER_Z = 208; // sea starts

// Landmark spots (all on or beside a road, so a car can reach them).
export const SPOTS = {
  depot: { x: -52, z: -26, label: 'Harbor Courier depot' },
  drop1: { x: 52, z: 78, label: 'Rooftop drop-off' },
  garage: { x: 104, z: -26, label: 'Solmar Garage' },
  sportsCar: { x: 26, z: -104, label: 'Comet GT' },
  cash1: { x: -130, z: 52, label: 'Cash drop' },
  cash2: { x: 78, z: -130, label: 'Cash drop' },
  cash3: { x: 130, z: 130, label: 'Cash drop' },
  marina: { x: 130, z: 196, label: 'Solmar Marina' },
  playerStart: { x: -26, z: -26, label: 'Start' },
};

// --- Look -------------------------------------------------------------------
export const PALETTE = {
  skyDay: 0x8fc7e8,
  skyDusk: 0xff9a5c,
  fogDay: 0xa8c8dd,
  ground: 0x9a8f7a,
  road: 0x3a3f46,
  roadLine: 0xd8d8d8,
  sidewalk: 0xb8b0a0,
  sand: 0xe0c98f,
  sea: 0x2a7fa8,
  building: [0xe8dcc8, 0xd8a077, 0x7fb3a8, 0xc86f5a, 0xe8e4da, 0xa8b8c8, 0xd8c98f, 0x8fa8b8],
  glass: 0x223344,
  palmTrunk: 0x8a6a4a,
  palmLeaf: 0x3f8f4f,
};

// --- Cars -------------------------------------------------------------------
// name, top speed (m/s), acceleration, turn grip, colour, body length.
export const CAR_TYPES = {
  sedan: { name: 'Marlin S', top: 24, accel: 14, grip: 7, color: 0x4a6a8a, len: 4.2 },
  sports: { name: 'Comet GT', top: 32, accel: 20, grip: 9, color: 0xc83828, len: 4.4 },
  van: { name: 'Hauler', top: 19, accel: 10, grip: 6, color: 0xd8d8d8, len: 4.8 },
  taxi: { name: 'Bay Cab', top: 24, accel: 14, grip: 7, color: 0xf0b800, len: 4.2 },
  police: { name: 'Solmar PD Cruiser', top: 30, accel: 19, grip: 8, color: 0xf0f0f0, len: 4.3 },
};

// --- People -----------------------------------------------------------------
export const PLAYER = {
  name: 'Milo Reyes',
  walkSpeed: 5.2,
  runSpeed: 8.5,
  radius: 0.55,
  health: 100,
};
export const PED_SPEED = 1.6;
export const POLICE_FOOT_SPEED = 5.6;

// --- Wanted -----------------------------------------------------------------
export const WANTED_MAX = 5;
export const WANTED_DECAY_SECONDS = 9; // one star fades after this long quiet
export const WANTED_QUIET_SECONDS = 20; // no crime for this long before decay starts
export const HIDE_DISTANCE = 120; // police this far away count as lost
export const HIDE_SECONDS = 10; // hidden this long clears the wanted level

// --- Story and missions -----------------------------------------------------
export const STORY = {
  city: 'Solmar Bay',
  intro:
    'Solmar Bay. Sun, salt air, and a $2,000 debt hanging over Milo Reyes. ' +
    'Vera Solano, the fixer who runs the harbour jobs, has a deal: run her errands, ' +
    'pay it off, and walk away clean. Five jobs stand between Milo and a boat out.',
  fixer: 'Vera Solano',
  debt: 2000,
};

// A step: go to a spot (reach), steal a marked car (steal), collect drops (collect),
// or lose the wanted level (evade). Each step names its target spot and radius.
export const MISSIONS = [
  {
    id: 'delivery',
    title: 'Job 1 — First Delivery',
    brief:
      'Vera needs a package moved across town. Pick it up at the Harbor Courier depot, ' +
      'then drop it at the rooftop office on the east side. Drive careful — the package is worth more than you are.',
    reward: 300,
    steps: [
      { kind: 'reach', spot: 'depot', radius: 6, text: 'Pick up the package at the Harbor Courier depot' },
      { kind: 'reach', spot: 'drop1', radius: 6, text: 'Deliver the package to the rooftop drop-off' },
    ],
  },
  {
    id: 'wheels',
    title: 'Job 2 — Borrowed Wheels',
    brief:
      'A client wants a Comet GT, and Vera does not want a receipt. Take the red sports car ' +
      'parked on the north road and bring it to Solmar Garage. The owner will notice. The police will too.',
    reward: 500,
    steps: [
      { kind: 'steal', spot: 'sportsCar', radius: 4, text: 'Steal the red Comet GT on the north road' },
      { kind: 'reach', spot: 'garage', radius: 7, text: 'Deliver the Comet GT to Solmar Garage' },
    ],
  },
  {
    id: 'cash',
    title: 'Job 3 — Cash Run',
    brief:
      'Three cash drops are waiting around the city, and Vera wants them all before the lunch rush. ' +
      'Grab every case. You have two and a half minutes.',
    reward: 700,
    timeLimit: 150,
    steps: [
      { kind: 'collect', spot: 'cash1', radius: 5, text: 'Collect the cash drop (1 of 3)' },
      { kind: 'collect', spot: 'cash2', radius: 5, text: 'Collect the cash drop (2 of 3)' },
      { kind: 'collect', spot: 'cash3', radius: 5, text: 'Collect the cash drop (3 of 3)' },
    ],
  },
  {
    id: 'heat',
    title: 'Job 4 — Heat',
    brief:
      'The last job lit the city up. Solmar PD is on you with three stars. ' +
      'Lose them. Break line of sight, stay hidden, and let the heat die down.',
    reward: 900,
    timeLimit: 180,
    wanted: 3,
    steps: [
      { kind: 'evade', spot: null, radius: 0, text: 'Lose the police — get your wanted level to zero' },
    ],
  },
  {
    id: 'marina',
    title: 'Job 5 — The Marina Job',
    brief:
      'Last one. Take the getaway car from the garage and drive it to the boat at Solmar Marina. ' +
      'The whole department is coming. Get there, and the debt is gone — and so are you.',
    reward: 1500,
    wanted: 3,
    steps: [
      { kind: 'reach', spot: 'garage', radius: 7, text: 'Pick up the getaway car at Solmar Garage' },
      { kind: 'reach', spot: 'marina', radius: 8, text: 'Drive the getaway car to the boat at Solmar Marina' },
    ],
  },
];

// --- Tuning -----------------------------------------------------------------
export const TUNE = {
  trafficCars: 14,
  pedestrians: 18,
  parkedCars: 10,
  policeCarMax: 4,
  policeFootMax: 6,
  shotCooldown: 0.35,
  punchRange: 2.2,
  punchDamage: 25,
  gunRange: 42,
  gunDamage: 34,
  healthRegen: 2.5, // per second while not wanted
  ramDamage: 12,
  bustDistance: 2.4,
  bustSeconds: 2.0,
};
