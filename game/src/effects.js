// Particles: one THREE.Points pool for smoke, sparks and muzzle flashes, with a
// soft round sprite drawn on a canvas.
import * as THREE from 'three';

const MAX = 240;

function makeSprite() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createEffects(scene) {
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.4,
    map: makeSprite(),
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  const pool = [];
  for (let i = 0; i < MAX; i += 1) {
    pool.push({ alive: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, r: 0.5, g: 0.5, b: 0.5 });
    positions[i * 3 + 1] = -100;
  }
  let cursor = 0;

  function spawn(x, y, z, vx, vy, vz, life, r, g, b) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX;
    p.alive = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.max = life;
    p.r = r; p.g = g; p.b = b;
  }

  return {
    spawnSmoke(x, z, n = 1) {
      for (let i = 0; i < n; i += 1) {
        spawn(
          x + (Math.random() - 0.5), 0.6 + Math.random() * 0.4, z + (Math.random() - 0.5),
          (Math.random() - 0.5) * 0.6, 1.2 + Math.random(), (Math.random() - 0.5) * 0.6,
          0.9 + Math.random() * 0.5, 0.55, 0.55, 0.55,
        );
      }
    },
    spawnSparks(x, z, n = 6) {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const s = 3 + Math.random() * 5;
        spawn(
          x, 0.7, z,
          Math.cos(a) * s, 2 + Math.random() * 3, Math.sin(a) * s,
          0.35 + Math.random() * 0.25, 1.0, 0.75, 0.2,
        );
      }
    },
    spawnMuzzle(x, y, z) {
      spawn(x, y, z, 0, 0, 0, 0.09, 1.0, 0.9, 0.3);
    },
    spawnPickup(x, z) {
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        spawn(x, 1, z, Math.cos(a) * 2, 2.5, Math.sin(a) * 2, 0.6, 1.0, 0.85, 0.2);
      }
    },
    update(dt) {
      for (let i = 0; i < MAX; i += 1) {
        const p = pool[i];
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.alive = false;
          positions[i * 3 + 1] = -100;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy += 0.4 * dt; // smoke rises; sparks fall a little slower than they rise
        const f = p.life / p.max;
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        colors[i * 3] = p.r * f;
        colors[i * 3 + 1] = p.g * f;
        colors[i * 3 + 2] = p.b * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
