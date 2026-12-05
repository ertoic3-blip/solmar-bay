// Cars: procedural models (body, cabin, wheels, lights), arcade physics with a
// velocity vector and grip so handbrake turns slide, and car-to-car collisions.
import * as THREE from 'three';
import { CAR_TYPES } from './config.js';
import { collideCircle } from './city.js';

const glassMat = new THREE.MeshLambertMaterial({ color: 0x1a2028 });
const tyreMat = new THREE.MeshLambertMaterial({ color: 0x141414 });
const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xc02020 });
const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);

export function makeCarMesh(type, color) {
  const spec = CAR_TYPES[type];
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color });
  const len = spec.len;
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, len), bodyMat);
  body.position.y = 0.62;
  body.castShadow = true;
  g.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, len * 0.48), glassMat);
  cabin.position.set(0, 1.18, -len * 0.06);
  cabin.castShadow = true;
  g.add(cabin);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.5), bodyMat);
  nose.position.set(0, 0.5, len / 2 - 0.1);
  g.add(nose);
  for (const s of [-0.6, 0.6]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), lightMat);
    head.position.set(s, 0.66, len / 2 + 0.16);
    g.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), tailMat);
    tail.position.set(s, 0.66, -len / 2 - 0.16);
    g.add(tail);
  }
  const wheels = [];
  for (const [wx, wz] of [[-0.95, len / 2 - 0.8], [0.95, len / 2 - 0.8], [-0.95, -len / 2 + 0.8], [0.95, -len / 2 + 0.8]]) {
    const wheel = new THREE.Mesh(wheelGeo, tyreMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.36, wz);
    wheel.castShadow = true;
    g.add(wheel);
    wheels.push(wheel);
  }
  if (type === 'sports') {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.4), bodyMat);
    spoiler.position.set(0, 1.05, -len / 2 + 0.2);
    g.add(spoiler);
  }
  if (type === 'taxi') {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.4), new THREE.MeshBasicMaterial({ color: 0xf0b800 }));
    sign.position.set(0, 1.55, 0);
    g.add(sign);
  }
  let lightBar = null;
  if (type === 'police') {
    lightBar = new THREE.Group();
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
    red.position.x = -0.3;
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: 0x2040ff }));
    blue.position.x = 0.3;
    lightBar.add(red);
    lightBar.add(blue);
    lightBar.position.set(0, 1.52, 0);
    g.add(lightBar);
  }
  return { group: g, wheels, lightBar };
}

// A car in the world. x/z are the centre, heading 0 faces +z, speed is signed
// forward speed; vx/vz is the full velocity (with slide).
export function createCar(game, type, x, z, heading, opts = {}) {
  const spec = CAR_TYPES[type];
  const { group, wheels, lightBar } = makeCarMesh(type, opts.color ?? spec.color);
  group.position.set(x, 0, z);
  group.rotation.y = heading;
  game.scene.add(group);
  const car = {
    type, group, wheels, lightBar,
    x, z, heading,
    vx: 0, vz: 0, speed: 0,
    maxSpeed: spec.top,
    accel: spec.accel,
    grip: spec.grip,
    len: spec.len,
    radius: 1.5,
    damage: 0,
    isPlayer: false,
    ai: null, // traffic driver, when set
    police: type === 'police',
    stolen: false,
    owner: opts.owner ?? 'street',
    flash: 0,
  };
  game.cars.push(car);
  return car;
}

export function removeCar(game, car) {
  game.scene.remove(car.group);
  const i = game.cars.indexOf(car);
  if (i >= 0) game.cars.splice(i, 1);
}

// Arcade driving: engine force along the nose, steering that bites with speed,
// lateral grip that falls away under the handbrake so the car slides.
export function updatePlayerCar(game, car, dt, input) {
  const { forward, steer } = input.drive();
  const handbrake = input.handbrake();
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  // Split velocity into forward and lateral parts.
  let vf = car.vx * fx + car.vz * fz;
  let vl = car.vx * -fz + car.vz * fx;
  if (forward > 0) vf += car.accel * dt;
  else if (forward < 0) {
    if (vf > 0.5) vf -= car.accel * 1.6 * dt; // brake
    else vf -= car.accel * 0.55 * dt; // reverse
  }
  vf = Math.max(-8, Math.min(car.maxSpeed, vf));
  const turnRate = (2.1 / (1 + Math.abs(vf) * 0.07)) * Math.sign(vf || 1);
  car.heading += steer * turnRate * dt * Math.min(1, Math.abs(vf) / 6 + 0.25);
  const grip = handbrake ? 1.4 : car.grip;
  vl *= Math.exp(-grip * dt);
  vf *= Math.exp(-(forward === 0 ? 0.9 : 0.12) * dt);
  if (handbrake) vf *= Math.exp(-1.4 * dt);
  const nfx = Math.sin(car.heading);
  const nfz = Math.cos(car.heading);
  car.vx = nfx * vf + -nfz * vl;
  car.vz = nfz * vf + nfx * vl;
  car.speed = vf;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  const res = collideCircle(game.city, car.x, car.z, car.radius);
  if (res.hit) {
    const impact = Math.hypot(car.vx, car.vz);
    car.x = res.x;
    car.z = res.z;
    car.vx *= 0.4;
    car.vz *= 0.4;
    if (impact > 9) {
      game.audio.crash();
      game.effects.spawnSparks(car.x, car.z, 8);
      damageCar(game, car, impact * 0.6);
    }
  }
  if (handbrake && Math.abs(vf) > 8 && Math.random() < dt * 20) {
    game.effects.spawnSmoke(car.x - nfx * 1.5, car.z - nfz * 1.5, 1);
  }
  syncCarMesh(game, car, dt);
}

// A car nobody drives rolls to a stop.
export function updateIdleCar(game, car, dt) {
  car.vx *= Math.exp(-2.2 * dt);
  car.vz *= Math.exp(-2.2 * dt);
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  const res = collideCircle(game.city, car.x, car.z, car.radius);
  if (res.hit) {
    car.x = res.x;
    car.z = res.z;
    car.vx = 0;
    car.vz = 0;
  }
  car.speed = Math.hypot(car.vx, car.vz);
  syncCarMesh(game, car, dt);
}

export function syncCarMesh(game, car, dt) {
  car.group.position.set(car.x, 0, car.z);
  car.group.rotation.y = car.heading;
  const spin = car.speed * dt * 2.4;
  for (const w of car.wheels) w.rotation.x += spin;
  if (car.lightBar) {
    car.flash += dt * 6;
    const on = Math.sin(car.flash) > 0;
    car.lightBar.children[0].material.color.setHex(on ? 0xff2020 : 0x881010);
    car.lightBar.children[1].material.color.setHex(on ? 0x102080 : 0x2040ff);
  }
  if (car.damage > 55 && Math.random() < dt * 6) {
    game.effects.spawnSmoke(car.x, car.z, 1);
  }
}

export function damageCar(game, car, amount) {
  car.damage = Math.min(100, car.damage + amount);
  if (car.damage >= 100 && car.isPlayer) {
    // The player's car gives up: it stalls and smokes.
    car.maxSpeed = 6;
  }
}

// Circle-vs-circle between every pair of cars; pushes them apart and trades speed.
export function collideCars(game) {
  const cars = game.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const rr = a.radius + b.radius - 0.4;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (rr - d) / 2;
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
        const rel = Math.abs((b.vx - a.vx) * nx + (b.vz - a.vz) * nz);
        if (rel > 6) {
          game.audio.crash();
          game.effects.spawnSparks((a.x + b.x) / 2, (a.z + b.z) / 2, 6);
          damageCar(game, a, rel * 0.5);
          damageCar(game, b, rel * 0.5);
        }
        a.vx *= 0.85;
        a.vz *= 0.85;
        b.vx *= 0.85;
        b.vz *= 0.85;
      }
    }
  }
}
