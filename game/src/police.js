// The wanted level and the Solmar PD response: police cruisers that chase and
// ram, foot officers who run the player down, and the heat dying off when the
// player breaks away and stays quiet.
import { WANTED_MAX, WANTED_DECAY_SECONDS, WANTED_QUIET_SECONDS, HIDE_DISTANCE, HIDE_SECONDS, TUNE, POLICE_FOOT_SPEED } from './config.js';
import { randomRoadPoint } from './city.js';
import { createCar, removeCar } from './vehicles.js';
import { driveToward } from './traffic.js';
import { makePersonMesh } from './player.js';
import { collideCircle } from './city.js';

export function updateWanted(game, dt) {
  if (game.wanted <= 0) return;
  const quiet = game.time - game.lastCrimeTime > WANTED_QUIET_SECONDS;
  const nearestPolice = nearestPoliceDistance(game);
  if (quiet && nearestPolice > 45) {
    game.decayTimer += dt;
    if (game.decayTimer >= WANTED_DECAY_SECONDS) {
      game.decayTimer = 0;
      game.wanted -= 1;
      game.showMessage(game.wanted === 0 ? 'Heat gone. You are clean.' : 'Heat dying down…');
    }
  } else {
    game.decayTimer = 0;
  }
  if (nearestPolice > HIDE_DISTANCE) {
    game.hideTimer += dt;
    if (game.hideTimer >= HIDE_SECONDS) {
      game.wanted = 0;
      game.hideTimer = 0;
      game.showMessage('You lost them.');
      clearPolice(game);
    }
  } else {
    game.hideTimer = 0;
  }
}

function nearestPoliceDistance(game) {
  const p = game.player;
  let best = Infinity;
  for (const c of game.policeCars) best = Math.min(best, Math.hypot(c.x - p.x, c.z - p.z));
  for (const o of game.policeFoot) best = Math.min(best, Math.hypot(o.x - p.x, o.z - p.z));
  return best;
}

function clearPolice(game) {
  for (const c of [...game.policeCars]) removeCar(game, c);
  game.policeCars.length = 0;
  for (const o of [...game.policeFoot]) {
    game.scene.remove(o.mesh);
    game.policeFoot.splice(game.policeFoot.indexOf(o), 1);
  }
}

function spawnPoliceCar(game) {
  const p = game.player;
  for (let tries = 0; tries < 8; tries += 1) {
    const spot = randomRoadPoint(game.rng);
    const d = Math.hypot(spot.x - p.x, spot.z - p.z);
    if (d > 55 && d < 110) {
      const car = createCar(game, 'police', spot.x, spot.z, Math.atan2(p.x - spot.x, p.z - spot.z), { owner: 'police' });
      car.ai = { chase: true, ramCooldown: 0, offset: game.rng.range(-6, 6) };
      game.policeCars.push(car);
      return;
    }
  }
}

function spawnFootOfficer(game) {
  const p = game.player;
  const a = game.rng.range(0, Math.PI * 2);
  const x = p.x + Math.sin(a) * game.rng.range(14, 22);
  const z = p.z + Math.cos(a) * game.rng.range(14, 22);
  const mesh = makePersonMesh(0x1a2a4a, 0x1a2a4a, 0xd8a077, true);
  mesh.position.set(x, 0, z);
  game.scene.add(mesh);
  game.policeFoot.push({ mesh, x, z, heading: 0, health: 50, punchCooldown: 0, down: 0 });
}

export function updatePolice(game, dt) {
  const p = game.player;
  const wantCars = game.wanted > 0 ? Math.min(game.wanted, TUNE.policeCarMax) : 0;
  while (game.policeCars.length < wantCars) spawnPoliceCar(game);
  if (game.wanted === 0) {
    // The heat is off: cruisers peel away once they are far from the player.
    for (const c of [...game.policeCars]) {
      if (Math.hypot(c.x - p.x, c.z - p.z) > 130) {
        removeCar(game, c);
        game.policeCars.splice(game.policeCars.indexOf(c), 1);
      }
    }
  }
  // Foot officers only matter when the player is on foot and the heat is up.
  const wantFoot = game.wanted >= 2 && p.onFoot ? Math.min(game.wanted - 1, TUNE.policeFootMax) : 0;
  while (game.policeFoot.length < wantFoot) spawnFootOfficer(game);
  if (!p.onFoot || game.wanted < 2) {
    for (const o of [...game.policeFoot]) {
      if (Math.hypot(o.x - p.x, o.z - p.z) > 90 || !p.onFoot) {
        game.scene.remove(o.mesh);
        game.policeFoot.splice(game.policeFoot.indexOf(o), 1);
      }
    }
  }

  // Cruisers chase the player and ram.
  for (const car of game.policeCars) {
    const targetSpeed = Math.min(30, Math.abs(p.car ? p.car.speed : 0) + 5);
    const tx = p.x + Math.sin(car.ai.offset) * 2;
    const tz = p.z + Math.cos(car.ai.offset) * 2;
    driveToward(game, car, dt, tx, tz, targetSpeed);
    car.ai.ramCooldown -= dt;
    const d = Math.hypot(car.x - p.x, car.z - p.z);
    if (d < 3.4 && car.ai.ramCooldown <= 0) {
      car.ai.ramCooldown = 1.2;
      game.audio.crash();
      game.effects.spawnSparks(p.x, p.z, 6);
      if (p.car) {
        // Shunt the player's car and damage it.
        p.car.vx += (p.x - car.x) * 1.2;
        p.car.vz += (p.z - car.z) * 1.2;
        game.damageCar(p.car, 8);
      } else {
        game.damagePlayer(TUNE.ramDamage, 'rammed by a cruiser');
      }
    }
  }

  // Foot officers run the player down and try to bust them.
  for (const o of [...game.policeFoot]) {
    if (o.down > 0) {
      o.down -= dt;
      if (o.down <= 0) {
        o.mesh.rotation.x = 0;
        o.mesh.position.y = 0;
      }
      continue;
    }
    o.punchCooldown -= dt;
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const d = Math.hypot(dx, dz);
    o.heading = Math.atan2(dx, dz);
    if (d > 2.2) {
      o.x += Math.sin(o.heading) * POLICE_FOOT_SPEED * dt;
      o.z += Math.cos(o.heading) * POLICE_FOOT_SPEED * dt;
      const res = collideCircle(game.city, o.x, o.z, 0.5);
      o.x = res.x;
      o.z = res.z;
      game.bustTimer = 0;
    } else {
      game.bustTimer += dt;
      if (o.punchCooldown <= 0) {
        o.punchCooldown = 1.1;
        game.damagePlayer(8, 'officer');
      }
      if (game.bustTimer >= TUNE.bustSeconds) {
        game.gameOver('busted');
        return;
      }
    }
    o.mesh.position.set(o.x, 0, o.z);
    o.mesh.rotation.y = o.heading;
  }
  if (game.policeFoot.length === 0) game.bustTimer = 0;
}
