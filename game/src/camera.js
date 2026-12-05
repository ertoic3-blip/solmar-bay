// The third-person follow camera: it trails behind the player or their car,
// lets the mouse orbit it, and shakes on impacts. The title screen slowly
// orbits the city instead.
import * as THREE from 'three';

export function createCameraRig() {
  return {
    yaw: 0,
    pitch: 0.32,
    dist: 8,
    orbitYaw: 0,
    orbitPitch: 0,
    shake: 0,
    titleAngle: 0,
  };
}

function angleLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function updateCamera(game, dt) {
  const rig = game.cameraRig;
  const input = game.input;
  const orbit = input.takeOrbit();
  rig.orbitYaw -= orbit.dx * 0.005;
  rig.orbitPitch += orbit.dy * 0.003;
  rig.orbitPitch = Math.max(-0.25, Math.min(0.5, rig.orbitPitch));
  rig.dist = Math.max(5, Math.min(14, rig.dist + orbit.wheel * 0.005));
  // The orbit offset eases back to centre so the camera settles behind the player.
  rig.orbitYaw *= Math.exp(-0.9 * dt);
  rig.orbitPitch *= Math.exp(-0.9 * dt);

  const p = game.player;
  const focus = p.car ? { x: p.car.x, z: p.car.z, heading: p.car.heading, h: 1.4 } : { x: p.x, z: p.z, heading: p.heading, h: 1.6 };
  const targetYaw = focus.heading;
  rig.yaw = angleLerp(rig.yaw, targetYaw + rig.orbitYaw, 1 - Math.exp(-4.5 * dt));
  const dist = p.car ? rig.dist + 2.5 : rig.dist;
  const height = 2.2 + rig.orbitPitch * 4 + (p.car ? 1.2 : 0);
  const cx = focus.x - Math.sin(rig.yaw) * dist;
  const cz = focus.z - Math.cos(rig.yaw) * dist;
  rig.shake = Math.max(0, rig.shake - dt * 2.2);
  const shx = (Math.random() - 0.5) * rig.shake;
  const shy = (Math.random() - 0.5) * rig.shake * 0.5;
  game.camera.position.set(cx + shx, height + shy, cz);
  game.camera.lookAt(focus.x + Math.sin(rig.yaw) * 3, focus.h, focus.z + Math.cos(rig.yaw) * 3);
}

export function updateTitleCamera(game, dt) {
  const rig = game.cameraRig;
  rig.titleAngle += dt * 0.045;
  const r = 150;
  const x = Math.sin(rig.titleAngle) * r;
  const z = Math.cos(rig.titleAngle) * r;
  game.camera.position.set(x, 62, z);
  game.camera.lookAt(0, 8, 20);
}

export function addShake(game, amount) {
  game.cameraRig.shake = Math.min(1.2, game.cameraRig.shake + amount);
}
