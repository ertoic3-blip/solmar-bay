// Traffic: AI cars that follow the road graph in their own lane, and pedestrians
// who walk the sidewalks and run from fast cars.
import { CAR_TYPES, PED_SPEED, TUNE } from './config.js';
import { collideCircle, randomRoadPoint, randomSidewalkPoint } from './city.js';
import { createCar, syncCarMesh } from './vehicles.js';
import { makePersonMesh } from './player.js';

const TRAFFIC_TYPES = ['sedan', 'sedan', 'taxi', 'van', 'sports'];

// A heading that runs along a road: 0 or PI for a north-south road, +/-PI/2
// for an east-west road. Parked cars face along the road so a stolen car
// drives down the street instead of into a building.
function roadHeading(rng, alongX) {
  if (alongX) return rng.chance(0.5) ? Math.PI / 2 : -Math.PI / 2;
  return rng.chance(0.5) ? 0 : Math.PI;
}

// Steer a car toward a point at a cruise speed, using the same velocity model
// as the player's car (forward speed plus lateral grip).
export function driveToward(game, car, dt, tx, tz, cruise) {
  const dx = tx - car.x;
  const dz = tz - car.z;
  const dist = Math.hypot(dx, dz);
  const desired = Math.atan2(dx, dz);
  let diff = desired - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = 1.7 * dt;
  car.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  let vf = car.vx * fx + car.vz * fz;
  let vl = car.vx * -fz + car.vz * fx;
  const target = cruise * Math.max(0.25, Math.cos(diff));
  vf += Math.max(-16 * dt, Math.min(9 * dt, target - vf));
  vl *= Math.exp(-car.grip * dt);
  vf *= Math.exp(-0.08 * dt);
  const nfx = Math.sin(car.heading);
  const nfz = Math.cos(car.heading);
  car.vx = nfx * vf + -nfz * vl;
  car.vz = nfz * vf + nfx * vl;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  const res = collideCircle(game.city, car.x, car.z, car.radius);
  if (res.hit) {
    car.x = res.x;
    car.z = res.z;
    car.vx *= 0.3;
    car.vz *= 0.3;
  }
  car.speed = vf;
  syncCarMesh(game, car, dt);
  return dist;
}

function laneOffset(from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: (dz / d) * 3, z: (-dx / d) * 3 };
}

function pickNextNode(game, from, to) {
  const node = game.city.nodes[to];
  const options = node.neighbors.filter((n) => n !== from);
  return options.length ? game.rng.pick(options) : from;
}

// Is there a car right ahead of `car`? Traffic slows for it.
function carAhead(game, car) {
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  for (const other of game.cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dz = other.z - car.z;
    const d = Math.hypot(dx, dz);
    if (d < 11 && d > 0.1) {
      const along = (dx * fx + dz * fz) / d;
      if (along > 0.86) return true;
    }
  }
  return false;
}

export function spawnTraffic(game) {
  for (let i = 0; i < TUNE.trafficCars; i += 1) {
    const p = randomRoadPoint(game.rng);
    const type = game.rng.pick(TRAFFIC_TYPES);
    const node = game.rng.int(0, game.city.nodes.length - 1);
    const car = createCar(game, type, p.x, p.z, roadHeading(game.rng, p.alongX), { owner: 'traffic' });
    const to = pickNextNode(game, node, node);
    car.ai = { from: node, to, cruise: game.rng.range(8, 12) };
  }
  for (let i = 0; i < TUNE.parkedCars; i += 1) {
    const p = randomRoadPoint(game.rng);
    const type = game.rng.pick(TRAFFIC_TYPES);
    createCar(game, type, p.x, p.z, roadHeading(game.rng, p.alongX), { owner: 'parked' });
  }
  for (let i = 0; i < TUNE.pedestrians; i += 1) {
    spawnPedestrian(game);
  }
}

export function spawnPedestrian(game, x = null, z = null) {
  const p = x === null ? randomSidewalkPoint(game.rng) : { x, z };
  const shirt = game.rng.pick([0xc86f5a, 0x7fb3a8, 0xd8c98f, 0x8fa8b8, 0xe8e4da, 0x9a6a8a]);
  const mesh = makePersonMesh(shirt, 0x2a2a30);
  mesh.position.set(p.x, 0, p.z);
  game.scene.add(mesh);
  const node = game.rng.int(0, game.city.nodes.length - 1);
  const ped = {
    mesh, x: p.x, z: p.z, heading: 0,
    speed: PED_SPEED * game.rng.range(0.8, 1.3),
    from: node, to: pickNextNode(game, node, node),
    state: 'walk', timer: 0, phase: game.rng.range(0, 6),
    crimeCooldown: 0,
  };
  game.peds.push(ped);
  return ped;
}

export function knockPed(game, ped, byPlayer) {
  if (ped.state === 'down') return;
  ped.state = 'down';
  ped.timer = 3;
  ped.mesh.rotation.x = -Math.PI / 2;
  ped.mesh.position.y = 0.25;
  if (byPlayer && ped.crimeCooldown <= 0) {
    ped.crimeCooldown = 5;
    game.addWanted(1, 'Pedestrian hurt');
  }
}

export function updateTraffic(game, dt) {
  // AI cars (police cruisers have ai.chase and are driven by updatePolice).
  for (const car of game.cars) {
    if (!car.ai || car.ai.chase) continue;
    const from = game.city.nodes[car.ai.from];
    const to = game.city.nodes[car.ai.to];
    const off = laneOffset(from, to);
    const cruise = carAhead(game, car) ? 0 : car.ai.cruise;
    const dist = driveToward(game, car, dt, to.x + off.x, to.z + off.z, cruise);
    if (dist < 5) {
      car.ai.from = car.ai.to;
      car.ai.to = pickNextNode(game, car.ai.from, car.ai.to);
    }
  }
  // Pedestrians.
  const playerCar = game.player.car;
  for (const ped of game.peds) {
    if (ped.crimeCooldown > 0) ped.crimeCooldown -= dt;
    if (ped.state === 'down') {
      ped.timer -= dt;
      if (ped.timer <= 0) {
        ped.state = 'flee';
        ped.timer = 2;
        ped.mesh.rotation.x = 0;
        ped.mesh.position.y = 0;
      }
      continue;
    }
    if (ped.state === 'flee') {
      ped.timer -= dt;
      ped.x += Math.sin(ped.heading) * 4.5 * dt;
      ped.z += Math.cos(ped.heading) * 4.5 * dt;
      const res = collideCircle(game.city, ped.x, ped.z, 0.5);
      ped.x = res.x;
      ped.z = res.z;
      if (ped.timer <= 0) ped.state = 'walk';
    } else {
      // Run from a fast car that is close.
      let threat = null;
      for (const car of game.cars) {
        const d = Math.hypot(car.x - ped.x, car.z - ped.z);
        if (d < 7 && Math.hypot(car.vx, car.vz) > 6) { threat = car; break; }
      }
      if (threat) {
        ped.heading = Math.atan2(ped.x - threat.x, ped.z - threat.z);
        ped.state = 'flee';
        ped.timer = 1.4;
        continue;
      }
      const from = game.city.nodes[ped.from];
      const to = game.city.nodes[ped.to];
      const off = laneOffset(from, to);
      const side = 8.5;
      const tx = to.x + off.x * (side / 3);
      const tz = to.z + off.z * (side / 3);
      const dx = tx - ped.x;
      const dz = tz - ped.z;
      const dist = Math.hypot(dx, dz);
      ped.heading = Math.atan2(dx, dz);
      ped.x += Math.sin(ped.heading) * ped.speed * dt;
      ped.z += Math.cos(ped.heading) * ped.speed * dt;
      if (dist < 3.5) {
        ped.from = ped.to;
        ped.to = pickNextNode(game, ped.from, ped.to);
      }
    }
    ped.phase += dt * ped.speed * 2.2;
    ped.mesh.position.set(ped.x, Math.abs(Math.sin(ped.phase)) * 0.05, ped.z);
    ped.mesh.rotation.y = ped.heading;
    // Hit by the player's car?
    if (playerCar && ped.state !== 'down') {
      const d = Math.hypot(playerCar.x - ped.x, playerCar.z - ped.z);
      if (d < 1.9 && Math.abs(playerCar.speed) > 4) {
        knockPed(game, ped, true);
        game.audio.crash();
        game.effects.spawnSparks(ped.x, ped.z, 5);
      }
    }
  }
}
