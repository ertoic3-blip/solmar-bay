// The screenshot scenes behind ?shot=chase|foot|mission|waterfront. Each one
// builds the same world from a fixed seed, arranges the scene, then plays the
// real rules forward for a fixed number of steps with a scripted input, so the
// frame is what a short game really looks like and the same seed always gives
// the same frame.
import { STEP, stepWorld } from './world.js';
import { SPOTS } from './config.js';
import { setDusk } from './city.js';
import { createCar } from './vehicles.js';
import { enterCar } from './player.js';

function scriptedInput(forward, steer) {
  return {
    held() { return false; },
    drive() { return { forward, steer }; },
    sprint() { return false; },
    handbrake() { return false; },
    mouseDown() { return false; },
    takeOrbit() { return { dx: 0, dy: 0, wheel: 0 }; },
    takeActions() { return 0; },
  };
}

function runSteps(game, seconds, forward, steer) {
  const realInput = game.input;
  game.input = scriptedInput(forward, steer);
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(game, STEP, 0);
  }
  game.input = realInput;
}

function setObjective(game, text, markerSpot) {
  game.hud.setObjective(text);
  if (markerSpot) {
    const spot = SPOTS[markerSpot];
    game.missions.marker.position.set(spot.x, 0, spot.z);
    game.missions.marker.visible = true;
  }
}

// Place a police cruiser at a fixed offset from the player's car, already moving
// with it, for a staged chase frame (no chase AI runs after this).
function placeChaseCar(game, dx, dz, speed) {
  const p = game.player.car;
  const car = createCar(game, 'police', p.x + dx, p.z + dz, p.heading, { owner: 'police' });
  car.ai = { chase: true, ramCooldown: 0, offset: 0 };
  car.vx = Math.sin(p.heading) * speed;
  car.vz = Math.cos(p.heading) * speed;
  car.speed = speed;
  car.group.position.set(car.x, 0, car.z);
  car.group.rotation.y = car.heading;
  game.policeCars.push(car);
  return car;
}

function putPlayerInCar(game, type, x, z, heading, speed, color) {
  // The shot's car is the player's own, so getting in raises no heat.
  const car = createCar(game, type, x, z, heading, { owner: 'player', color });
  enterCar(game, car);
  car.vx = Math.sin(heading) * speed;
  car.vz = Math.cos(heading) * speed;
  car.speed = speed;
  return car;
}

// Clear the street for a shot: move every car that is not the player's and not
// a police cruiser out of a circle around a point, so the staged car has a
// clear road. (The traffic system itself is untouched.)
function clearCorridor(game, cx, cz, radius) {
  for (const car of [...game.cars]) {
    if (car.ai?.chase || car.isPlayer) continue;
    if (Math.hypot(car.x - cx, car.z - cz) < radius) {
      game.scene.remove(car.group);
      game.cars.splice(game.cars.indexOf(car), 1);
    }
  }
}

/**
 * Stage the named scene on a fresh world and return when it is ready to render.
 * The game is expected to be in 'play' mode with the title overlay hidden.
 */
export function stageShot(name, game) {
  game.mode = 'play';
  game.hud.hideOverlays();
  if (name === 'chase') {
    // A chase down the central avenue: the player in a Comet GT at speed, two
    // cruisers flanking it just behind, three stars, the Heat objective on the
    // HUD. The street is cleared of traffic, the player drives, and the
    // cruisers are placed beside the car once it is up to speed.
    clearCorridor(game, 0, -80, 85);
    putPlayerInCar(game, 'sports', 0, -80, 0, 24);
    setObjective(game, 'Lose the police — get your wanted level to zero', null);
    runSteps(game, 1.0, 1, 0);
    game.setWanted(3, null);
    const speed = game.player.car.speed;
    placeChaseCar(game, -2.8, -5, speed);
    placeChaseCar(game, 2.8, -7, speed);
  } else if (name === 'foot') {
    // On foot on the east sidewalk of the central avenue, traffic passing and
    // pedestrians on the pavement.
    const p = game.player;
    p.x = 8.5;
    p.z = -40;
    p.heading = 0;
    p.mesh.position.set(p.x, 0, p.z);
    setObjective(game, 'Pick up the package at the Harbor Courier depot', 'depot');
    runSteps(game, 2.0, 1, 0);
  } else if (name === 'mission') {
    // Driving north up the west avenue toward the depot beacon, Job 1 in progress.
    putPlayerInCar(game, 'sedan', -52, 100, Math.PI, 16);
    setObjective(game, 'Pick up the package at the Harbor Courier depot', 'depot');
    runSteps(game, 1.5, 1, 0);
  } else if (name === 'waterfront') {
    // Dusk at the marina: Milo on foot by the water, the getaway car beside him,
    // boats on the pier and the sun low over the sea.
    setDusk(game.scene, game.city, true);
    const car = createCar(game, 'sports', 120, 196, Math.PI / 2, { owner: 'shot', color: 0xc83828 });
    car.vx = 0;
    car.vz = 0;
    const p = game.player;
    p.x = 128;
    p.z = 186;
    p.heading = 0.15;
    p.mesh.position.set(p.x, 0, p.z);
    game.cameraRig.yaw = 0.15;
    setObjective(game, 'Drive the getaway car to the boat at Solmar Marina', 'marina');
    runSteps(game, 1.0, 0, 0);
  } else {
    // Unknown name: a plain drive.
    setObjective(game, 'Pick up the package at the Harbor Courier depot', 'depot');
    runSteps(game, 1.0, 0, 0);
  }
}
