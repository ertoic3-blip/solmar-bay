// Solmar Bay, built from code: a grid of streets, procedural buildings with lit
// windows, sidewalks, palms, a beach and a marina. It also owns the road graph the
// traffic drives on, the building colliders, and the day/dusk lighting.
import * as THREE from 'three';
import {
  STREETS_X, STREETS_Z, ROAD_WIDTH, CITY_HALF, BOUND, BEACH_Z, WATER_Z,
  PALETTE, SPOTS,
} from './config.js';

function makeWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#2a3542';
  for (let y = 12; y < 244; y += 32) {
    for (let x = 10; x < 118; x += 28) {
      g.fillRect(x, y, 18, 20);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f46';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#d8d8d8';
  g.fillRect(30, 8, 4, 44);
  g.fillRect(30, 76, 4, 44);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeSignTexture(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1d2b3a';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#f0b800';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = '#ffffff';
  g.font = 'bold 52px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, sub ? 52 : 64);
  if (sub) {
    g.fillStyle = '#f0b800';
    g.font = '28px system-ui, sans-serif';
    g.fillText(sub, 256, 100);
  }
  return new THREE.CanvasTexture(c);
}

function box(w, h, d, material, x, y, z, parent, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildCity(scene, rng) {
  const windowTex = makeWindowTexture();
  const roadTex = makeRoadTexture();
  const city = {
    colliders: [],
    nodes: [],
    buildings: [],
    spots: SPOTS,
    waterZ: WATER_Z,
    beachZ: BEACH_Z,
    bound: BOUND,
    sun: null,
    hemi: null,
  };

  // --- Ground, sea and beach ------------------------------------------------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY_HALF * 2 + 80, CITY_HALF * 2 + 260),
    new THREE.MeshLambertMaterial({ color: PALETTE.ground }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 40);
  ground.receiveShadow = true;
  scene.add(ground);

  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY_HALF * 2 + 80, WATER_Z - BEACH_Z),
    new THREE.MeshLambertMaterial({ color: PALETTE.sand }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, 0.02, (BEACH_Z + WATER_Z) / 2);
  sand.receiveShadow = true;
  scene.add(sand);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY_HALF * 2 + 160, 220),
    new THREE.MeshLambertMaterial({ color: PALETTE.sea }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.4, WATER_Z + 110);
  scene.add(sea);
  city.sea = sea;

  // --- Roads and sidewalks --------------------------------------------------
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex });
  const walkMat = new THREE.MeshLambertMaterial({ color: PALETTE.sidewalk });
  const roadLen = CITY_HALF * 2 + 24;
  for (const sx of STREETS_X) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), roadMat.clone());
    road.material.map = roadTex.clone();
    road.material.map.repeat.set(1, roadLen / 8);
    road.material.map.needsUpdate = true;
    road.rotation.x = -Math.PI / 2;
    road.position.set(sx, 0.05, 0);
    road.receiveShadow = true;
    scene.add(road);
    for (const off of [-7.5, 7.5]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(3, roadLen), walkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(sx + off, 0.03, 0);
      walk.receiveShadow = true;
      scene.add(walk);
    }
  }
  for (const sz of STREETS_Z) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, ROAD_WIDTH), roadMat.clone());
    road.material.map = roadTex.clone();
    road.material.map.repeat.set(roadLen / 8, 1);
    road.material.map.needsUpdate = true;
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.05, sz);
    road.receiveShadow = true;
    scene.add(road);
    for (const off of [-7.5, 7.5]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 3), walkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(0, 0.03, sz + off);
      walk.receiveShadow = true;
      scene.add(walk);
    }
  }

  // --- Buildings ------------------------------------------------------------
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x4a4a52 });
  const doorMat = new THREE.MeshLambertMaterial({ color: 0x2a2a30 });
  // Landmark blocks: depot (block west of x=-52, z -52..0), garage (east of x=104),
  // marina office (south-east, by the beach).
  const landmarkBlocks = new Set(['-2,-1', '2,-1']);
  for (let ix = 0; ix < STREETS_X.length - 1; ix += 1) {
    for (let iz = 0; iz < STREETS_Z.length - 1; iz += 1) {
      const x0 = STREETS_X[ix] + 8;
      const x1 = STREETS_X[ix + 1] - 8;
      const z0 = STREETS_Z[iz] + 8;
      const z1 = STREETS_Z[iz + 1] - 8;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const distCentre = Math.hypot(cx, cz);
      const key = `${ix - 3},${iz - 3}`;
      if (landmarkBlocks.has(key)) continue;
      if (iz === STREETS_Z.length - 2) continue; // beachfront row stays open
      if (rng.chance(0.14)) {
        // A park: grass and trees, no building.
        const park = new THREE.Mesh(
          new THREE.PlaneGeometry(x1 - x0, z1 - z0),
          new THREE.MeshLambertMaterial({ color: 0x5f9a55 }),
        );
        park.rotation.x = -Math.PI / 2;
        park.position.set(cx, 0.04, cz);
        park.receiveShadow = true;
        scene.add(park);
        for (let t = 0; t < 4; t += 1) {
          makeTree(scene, cx + rng.range(-14, 14), cz + rng.range(-14, 14), rng);
        }
        continue;
      }
      const tall = 8 + Math.max(0, 34 - distCentre * 0.22) + rng.range(0, 10);
      const count = rng.chance(0.45) ? 1 : 2;
      for (let b = 0; b < count; b += 1) {
        const w = count === 1 ? (x1 - x0) * 0.62 : (x1 - x0) * 0.42;
        const d = (z1 - z0) * (count === 1 ? 0.62 : 0.8);
        const bx = count === 1 ? cx : x0 + (b + 0.5) * ((x1 - x0) / 2);
        const bz = cz + (count === 2 ? rng.range(-3, 3) : 0);
        const h = Math.max(7, tall * rng.range(0.55, 1));
        const color = rng.pick(PALETTE.building);
        const tex = windowTex.clone();
        tex.repeat.set(Math.max(1, Math.round(w / 7)), Math.max(1, Math.round(h / 7)));
        tex.needsUpdate = true;
        const mat = new THREE.MeshLambertMaterial({ color, map: tex });
        const mesh = box(w, h, d, mat, bx, h / 2, bz, scene);
        box(w + 0.4, 0.5, d + 0.4, roofMat, bx, h + 0.25, bz, scene);
        box(2.4, 3, 0.3, doorMat, bx, 1.5, bz + d / 2 + 0.05, scene, false);
        city.colliders.push({ minX: bx - w / 2, maxX: bx + w / 2, minZ: bz - d / 2, maxZ: bz + d / 2 });
        city.buildings.push({ x: bx, z: bz, w, d, h });
        void mesh;
      }
    }
  }

  // --- Landmarks ------------------------------------------------------------
  // Harbor Courier depot: a low warehouse west of the depot spot.
  makeLandmark(scene, city, -78, -26, 22, 9, 16, 0xd8a077, 'HARBOR COURIER', 'DEPOT 4', -Math.PI / 2);
  // Solmar Garage: a wide workshop east of the garage spot.
  makeLandmark(scene, city, 130, -26, 24, 8, 18, 0x7fb3a8, 'SOLMAR GARAGE', 'REPAIRS • 24H', Math.PI / 2);
  // Marina office by the beach.
  makeLandmark(scene, city, 104, 196, 14, 7, 12, 0xe8e4da, 'SOLMAR MARINA', 'BOATS • FUEL', 0);

  // --- Palms along the beach ------------------------------------------------
  for (let x = -170; x <= 170; x += 34) {
    if (Math.abs(x - 130) < 20) continue;
    makePalm(scene, x + rng.range(-4, 4), BEACH_Z + rng.range(4, 18));
  }
  // --- Streetlights ---------------------------------------------------------
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x30343a });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0 });
  for (const sx of STREETS_X) {
    for (const sz of STREETS_Z) {
      if ((sx + sz) % 104 !== 0) continue;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6, 6), poleMat);
      pole.position.set(sx + 6.5, 3, sz + 6.5);
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.9), lampMat);
      lamp.position.set(sx + 6.2, 6.1, sz + 6.5);
      scene.add(lamp);
    }
  }

  // --- Marina pier and boats -------------------------------------------------
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8a6a4a });
  box(4, 0.5, 34, woodMat, 130, 0.4, WATER_Z + 16, scene);
  for (const [bx, bz, bc] of [[118, WATER_Z + 26, 0xf0f0f0], [142, WATER_Z + 30, 0xd8a077], [130, WATER_Z + 44, 0x7fb3a8]]) {
    makeBoat(scene, bx, bz, bc);
  }

  // --- Road graph -----------------------------------------------------------
  for (let iz = 0; iz < STREETS_Z.length; iz += 1) {
    for (let ix = 0; ix < STREETS_X.length; ix += 1) {
      const idx = iz * STREETS_X.length + ix;
      const neighbors = [];
      if (ix > 0) neighbors.push(idx - 1);
      if (ix < STREETS_X.length - 1) neighbors.push(idx + 1);
      if (iz > 0) neighbors.push(idx - STREETS_X.length);
      if (iz < STREETS_Z.length - 1) neighbors.push(idx + STREETS_X.length);
      city.nodes.push({ x: STREETS_X[ix], z: STREETS_Z[iz], neighbors });
    }
  }

  // --- Lights ---------------------------------------------------------------
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.4);
  sun.position.set(120, 160, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -220;
  sun.shadow.camera.right = 220;
  sun.shadow.camera.top = 220;
  sun.shadow.camera.bottom = -220;
  sun.shadow.camera.far = 600;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x8a7a5a, 0.9);
  scene.add(hemi);
  city.sun = sun;
  city.hemi = hemi;
  // A low sun disc, only visible at dusk, so a sunset reads as a sunset.
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(26, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd890, fog: false }),
  );
  sunDisc.position.set(40, 28, 330);
  sunDisc.rotation.y = Math.PI;
  sunDisc.visible = false;
  scene.add(sunDisc);
  city.sunDisc = sunDisc;
  scene.background = new THREE.Color(PALETTE.skyDay);
  scene.fog = new THREE.Fog(PALETTE.fogDay, 220, 520);

  return city;
}

function makeLandmark(scene, city, x, z, w, h, d, color, text, sub, facing) {
  const mat = new THREE.MeshLambertMaterial({ color });
  box(w, h, d, mat, x, h / 2, z, scene);
  box(w + 0.4, 0.5, d + 0.4, new THREE.MeshLambertMaterial({ color: 0x4a4a52 }), x, h + 0.25, z, scene);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 2.5),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(text, sub) }),
  );
  sign.position.set(x, h - 1.6, z + d / 2 + 0.15);
  sign.rotation.y = facing === 0 ? 0 : facing;
  if (facing === -Math.PI / 2) sign.position.set(x + w / 2 + 0.15, h - 1.6, z);
  if (facing === Math.PI / 2) sign.position.set(x - w / 2 - 0.15, h - 1.6, z);
  scene.add(sign);
  city.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  city.buildings.push({ x, z, w, d, h });
}

function makeTree(scene, x, z, rng) {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6),
    new THREE.MeshLambertMaterial({ color: 0x6a4a2a }),
  );
  trunk.position.set(x, 1.2, z);
  trunk.castShadow = true;
  scene.add(trunk);
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rng.range(1.6, 2.4), 0),
    new THREE.MeshLambertMaterial({ color: 0x4a8f3f }),
  );
  crown.position.set(x, 3.2, z);
  crown.castShadow = true;
  scene.add(crown);
}

function makePalm(scene, x, z) {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.3, 5.5, 6),
    new THREE.MeshLambertMaterial({ color: PALETTE.palmTrunk }),
  );
  trunk.position.set(x, 2.75, z);
  trunk.rotation.z = 0.12;
  trunk.castShadow = true;
  scene.add(trunk);
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.1, 0),
    new THREE.MeshLambertMaterial({ color: PALETTE.palmLeaf }),
  );
  crown.scale.y = 0.55;
  crown.position.set(x + 0.6, 5.8, z);
  crown.castShadow = true;
  scene.add(crown);
}

function makeBoat(scene, x, z, color) {
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(3, 1.2, 9),
    new THREE.MeshLambertMaterial({ color }),
  );
  hull.position.set(x, 0.4, z);
  hull.castShadow = true;
  scene.add(hull);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2, 1.2, 3),
    new THREE.MeshLambertMaterial({ color: 0x2a3542 }),
  );
  cabin.position.set(x, 1.5, z - 1);
  scene.add(cabin);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 5, 6),
    new THREE.MeshLambertMaterial({ color: 0x30343a }),
  );
  mast.position.set(x, 3.5, z + 1);
  scene.add(mast);
}

// Push a circle (x, z, radius r) out of every building collider and the city
// bounds. Returns the corrected position and whether anything was hit.
export function collideCircle(city, x, z, r) {
  let hit = false;
  for (const b of city.colliders) {
    const cx = Math.max(b.minX, Math.min(x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      hit = true;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        x = cx + (dx / d) * r;
        z = cz + (dz / d) * r;
      } else {
        // Centre inside the box: push out along the smallest penetration.
        const pl = x - (b.minX - r);
        const pr = (b.maxX + r) - x;
        const pt = z - (b.minZ - r);
        const pb = (b.maxZ + r) - z;
        const m = Math.min(pl, pr, pt, pb);
        if (m === pl) x = b.minX - r;
        else if (m === pr) x = b.maxX + r;
        else if (m === pt) z = b.minZ - r;
        else z = b.maxZ + r;
      }
    }
  }
  const B = city.bound;
  if (x < -B) { x = -B; hit = true; }
  if (x > B) { x = B; hit = true; }
  if (z < -B) { z = -B; hit = true; }
  if (z > city.waterZ + 2) { z = city.waterZ + 2; hit = true; }
  return { x, z, hit };
}

export function isOnRoad(x, z) {
  for (const sx of STREETS_X) if (Math.abs(x - sx) <= ROAD_WIDTH / 2) return true;
  for (const sz of STREETS_Z) if (Math.abs(z - sz) <= ROAD_WIDTH / 2) return true;
  return false;
}

// A random point on a road, for spawning traffic and parked cars. alongX is
// true when the road runs east-west (constant z), false when it runs
// north-south (constant x), so a spawned car can face along the road.
export function randomRoadPoint(rng) {
  if (rng.chance(0.5)) {
    return { x: rng.pick(STREETS_X) + rng.range(-2.5, 2.5), z: rng.range(-170, 170), alongX: false };
  }
  return { x: rng.range(-170, 170), z: rng.pick(STREETS_Z) + rng.range(-2.5, 2.5), alongX: true };
}

// A random point on a sidewalk, for pedestrians.
export function randomSidewalkPoint(rng) {
  if (rng.chance(0.5)) {
    return { x: rng.pick(STREETS_X) + rng.pick([-8.5, 8.5]), z: rng.range(-170, 170) };
  }
  return { x: rng.range(-170, 170), z: rng.pick(STREETS_Z) + rng.pick([-8.5, 8.5]) };
}

// Dusk lighting for the waterfront shot: low orange sun, warm sky.
export function setDusk(scene, city, on) {
  if (on) {
    city.sun.color.setHex(0xffb060);
    city.sun.position.set(-140, 40, 180);
    city.sun.intensity = 1.9;
    city.hemi.intensity = 0.65;
    city.sunDisc.visible = true;
    city.sea.material.color.setHex(0x4a8ab0);
    scene.background = new THREE.Color(PALETTE.skyDusk);
    scene.fog.color.setHex(0xe8a06a);
  } else {
    city.sun.color.setHex(0xfff2d8);
    city.sun.position.set(120, 160, 80);
    city.sun.intensity = 2.4;
    city.hemi.intensity = 0.9;
    city.sunDisc.visible = false;
    city.sea.material.color.setHex(PALETTE.sea);
    scene.background = new THREE.Color(PALETTE.skyDay);
    scene.fog.color.setHex(PALETTE.fogDay);
  }
}
