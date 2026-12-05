// The player on foot: a simple person who walks, runs, punches, and gets in and
// out of cars. The same person mesh is reused for pedestrians and foot police.
import * as THREE from 'three';
import { PLAYER } from './config.js';
import { collideCircle } from './city.js';

export function makePersonMesh(shirt, pants, skin = 0xd8a077, police = false) {
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshLambertMaterial({ color: shirt });
  const pantsMat = new THREE.MeshLambertMaterial({ color: pants });
  const skinMat = new THREE.MeshLambertMaterial({ color: skin });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), pantsMat);
  legL.position.set(-0.14, 0.35, 0);
  const legR = legL.clone();
  legR.position.x = 0.14;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.34), shirtMat);
  torso.position.y = 1.05;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.16), shirtMat);
  armL.position.set(-0.4, 1.05, 0);
  const armR = armL.clone();
  armR.position.x = 0.4;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
  head.position.y = 1.62;
  g.add(legL, legR, torso, armL, armR, head);
  if (police) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshLambertMaterial({ color: 0x1a2a4a }));
    cap.position.y = 1.82;
    g.add(cap);
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}

export function createPlayer(game) {
  const mesh = makePersonMesh(0x3a6a9a, 0x2a2a30);
  mesh.position.set(game.city.spots.playerStart.x, 0, game.city.spots.playerStart.z);
  game.scene.add(mesh);
  return {
    mesh,
    x: game.city.spots.playerStart.x,
    z: game.city.spots.playerStart.z,
    heading: 0,
    onFoot: true,
    health: PLAYER.health,
    money: 0,
    car: null,
    walkPhase: 0,
    punchTimer: 0,
  };
}

export function updatePlayer(game, dt) {
  const p = game.player;
  if (!p.onFoot) return;
  const input = game.input;
  const { forward, steer } = input.drive();
  const camYaw = game.cameraRig.yaw;
  // Movement is relative to where the camera looks.
  const mx = Math.sin(camYaw) * forward + Math.cos(camYaw) * steer;
  const mz = Math.cos(camYaw) * forward - Math.sin(camYaw) * steer;
  const len = Math.hypot(mx, mz);
  const speed = input.sprint() ? PLAYER.runSpeed : PLAYER.walkSpeed;
  if (len > 0.01) {
    const nx = mx / len;
    const nz = mz / len;
    p.x += nx * speed * dt;
    p.z += nz * speed * dt;
    p.heading = Math.atan2(nx, nz);
    p.walkPhase += dt * speed * 1.6;
    p.mesh.position.y = Math.abs(Math.sin(p.walkPhase)) * 0.06;
  } else {
    p.mesh.position.y = 0;
  }
  const res = collideCircle(game.city, p.x, p.z, PLAYER.radius);
  p.x = res.x;
  p.z = res.z;
  p.mesh.position.set(p.x, p.mesh.position.y, p.z);
  p.mesh.rotation.y = p.heading;
  if (p.punchTimer > 0) p.punchTimer -= dt;
}

// The closest car the player could get into.
export function nearestCar(game, maxDist = 3.4) {
  const p = game.player;
  let best = null;
  let bestD = maxDist;
  for (const car of game.cars) {
    if (car.ai && car.ai.driver) continue; // a driven traffic car is not free
    const d = Math.hypot(car.x - p.x, car.z - p.z);
    if (d < bestD) {
      bestD = d;
      best = car;
    }
  }
  return best;
}

export function enterCar(game, car) {
  const p = game.player;
  if (!car) return false;
  if (car.ai) {
    // Stealing a car someone drives: the driver is out, the car is yours.
    car.ai = null;
  }
  if (!car.stolen && car.owner !== 'player') {
    car.stolen = true;
    car.owner = 'player';
    game.stats.carsStolen += 1;
    game.addWanted(1, 'Car stolen');
  }
  p.onFoot = false;
  p.car = car;
  car.isPlayer = true;
  p.mesh.visible = false;
  game.audio.setEngine(0, 0);
  game.hud.showHint('');
  return true;
}

export function exitCar(game) {
  const p = game.player;
  const car = p.car;
  if (!car) return;
  car.isPlayer = false;
  p.car = null;
  p.onFoot = true;
  // Step out to the car's left side.
  const lx = -Math.cos(car.heading);
  const lz = Math.sin(car.heading);
  p.x = car.x + lx * 2.2;
  p.z = car.z + lz * 2.2;
  const res = collideCircle(game.city, p.x, p.z, PLAYER.radius);
  p.x = res.x;
  p.z = res.z;
  p.heading = car.heading;
  p.mesh.visible = true;
  p.mesh.position.set(p.x, 0, p.z);
  game.audio.stopEngine();
}
