// Combat: a punch up close and a pistol on foot, plus the player's health.
// Shooting is a hitscan from the camera: the nearest person or car near the
// centre of the screen takes the hit.
import * as THREE from 'three';
import { TUNE } from './config.js';
import { ACTION_PUNCH, ACTION_SHOOT } from './input.js';
import { knockPed } from './traffic.js';
import { damageCar } from './vehicles.js';

export function updateCombat(game, dt, actions) {
  const p = game.player;
  if (game.shotCooldown > 0) game.shotCooldown -= dt;
  if (game.punchCooldown > 0) game.punchCooldown -= dt;
  if (p.health < 100 && game.wanted === 0) {
    p.health = Math.min(100, p.health + TUNE.healthRegen * dt);
  }
  if (!p.onFoot) return;

  if ((actions & ACTION_PUNCH) && game.punchCooldown <= 0) {
    game.punchCooldown = 0.45;
    p.punchTimer = 0.25;
    game.audio.punch();
    const target = nearestInFront(game, TUNE.punchRange, 1.1);
    if (target) hurtTarget(game, target, TUNE.punchDamage, 'punch');
  }
  if ((actions & ACTION_SHOOT) && game.shotCooldown <= 0) {
    game.shotCooldown = TUNE.shotCooldown;
    game.audio.shot();
    const from = game.camera.position.clone();
    const dir = new THREE.Vector3();
    game.camera.getWorldDirection(dir);
    const hit = raycastTargets(game, from, dir);
    // Muzzle flash at the player's hand.
    const fx = p.x + Math.sin(p.heading) * 0.8;
    const fz = p.z + Math.cos(p.heading) * 0.8;
    game.effects.spawnMuzzle(fx, 1.35, fz);
    if (hit) {
      game.effects.spawnSparks(hit.x, hit.z, 5);
      hurtTarget(game, hit.target, TUNE.gunDamage, 'shot');
    }
  }
}

// The nearest person or car in front of the player, within range and a cone.
function nearestInFront(game, range, maxAngle) {
  const p = game.player;
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  let best = null;
  let bestD = range;
  const consider = (t, x, z) => {
    const dx = x - p.x;
    const dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < bestD && d > 0.01) {
      const along = (dx * fx + dz * fz) / d;
      if (along > Math.cos(maxAngle)) {
        bestD = d;
        best = t;
      }
    }
  };
  for (const ped of game.peds) if (ped.state !== 'down') consider({ kind: 'ped', ref: ped }, ped.x, ped.z);
  for (const o of game.policeFoot) if (o.down <= 0) consider({ kind: 'officer', ref: o }, o.x, o.z);
  return best;
}

// Hitscan: the nearest target whose centre is close to the camera ray.
function raycastTargets(game, from, dir) {
  let best = null;
  let bestD = TUNE.gunRange;
  const consider = (target, x, y, z) => {
    const dx = x - from.x;
    const dy = y - from.y;
    const dz = z - from.z;
    const along = dx * dir.x + dy * dir.y + dz * dir.z;
    if (along < 1 || along > bestD) return;
    const px = from.x + dir.x * along;
    const py = from.y + dir.y * along;
    const pz = from.z + dir.z * along;
    const perp = Math.hypot(x - px, y - py, z - pz);
    if (perp < 1.6) {
      bestD = along;
      best = { target, x, y, z };
    }
  };
  for (const ped of game.peds) if (ped.state !== 'down') consider({ kind: 'ped', ref: ped }, ped.x, 1.1, ped.z);
  for (const o of game.policeFoot) if (o.down <= 0) consider({ kind: 'officer', ref: o }, o.x, 1.1, o.z);
  for (const car of game.cars) consider({ kind: 'car', ref: car }, car.x, 0.9, car.z);
  return best;
}

function hurtTarget(game, target, damage, how) {
  if (target.kind === 'ped') {
    knockPed(game, target.ref, true);
    game.addWanted(1, how === 'shot' ? 'Shot a pedestrian' : 'Assault');
  } else if (target.kind === 'officer') {
    const o = target.ref;
    o.health -= damage;
    game.addWanted(1, 'Attacked an officer');
    if (o.health <= 0) {
      o.down = 4;
      o.mesh.rotation.x = -Math.PI / 2;
      o.mesh.position.y = 0.25;
    }
  } else if (target.kind === 'car') {
    damageCar(game, target.ref, damage);
    if (target.ref.owner === 'traffic' || target.ref.owner === 'parked') {
      game.addWanted(1, 'Shot at a car');
    }
  }
}
