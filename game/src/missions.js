// Missions and the story: five jobs for Vera Solano that pay off Milo's $2,000
// debt. Each mission is a list of steps; a glowing beacon marks the current
// target on the map, the minimap and the HUD.
import * as THREE from 'three';
import { MISSIONS, SPOTS } from './config.js';
import { createCar, removeCar } from './vehicles.js';

export function createMissions(game) {
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xf0b800, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 34, 12, 1, true), beaconMat);
  beacon.position.y = 17;
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.1),
    new THREE.MeshBasicMaterial({ color: 0xffd800 }),
  );
  diamond.position.y = 7;
  const marker = new THREE.Group();
  marker.add(beacon);
  marker.add(diamond);
  marker.visible = false;
  game.scene.add(marker);
  return {
    index: 0,
    step: 0,
    active: false,
    done: false,
    timeLeft: 0,
    marker,
    diamond,
    missionCar: null,
    drops: [],
    completed: [],
  };
}

function setMarker(game, spotName) {
  const m = game.missions;
  if (!spotName) {
    m.marker.visible = false;
    return;
  }
  const spot = SPOTS[spotName];
  m.marker.position.set(spot.x, 0, spot.z);
  m.marker.visible = true;
}

function currentStep(game) {
  const m = game.missions;
  return MISSIONS[m.index].steps[m.step];
}

export function startMission(game, index) {
  const m = game.missions;
  m.index = index;
  m.step = 0;
  m.active = true;
  m.done = false;
  const def = MISSIONS[index];
  m.timeLeft = def.timeLimit || 0;
  if (def.wanted) game.setWanted(def.wanted, 'The job went loud');
  // The Marina Job needs a getaway car waiting at the garage.
  if (def.id === 'marina') {
    m.missionCar = createCar(game, 'sports', SPOTS.garage.x + 4, SPOTS.garage.z, Math.PI / 2, { owner: 'mission', color: 0x1a1a1a });
  } else if (def.id === 'wheels') {
    m.missionCar = game.sportsCar;
  } else {
    m.missionCar = null;
  }
  // Cash drops appear for the Cash Run.
  if (def.id === 'cash') {
    for (const spotName of ['cash1', 'cash2', 'cash3']) {
      const spot = SPOTS[spotName];
      const drop = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.6, 0.9),
        new THREE.MeshBasicMaterial({ color: 0x2aff5a }),
      );
      drop.position.set(spot.x, 0.5, spot.z);
      game.scene.add(drop);
      m.drops.push(drop);
    }
  }
  const step = currentStep(game);
  setMarker(game, step.spot);
  game.hud.showBrief(def.title, def.brief);
  game.hud.setObjective(step.text);
  game.showMessage(def.title);
}

export function updateMissions(game, dt) {
  const m = game.missions;
  if (!m.active || m.done) return;
  const def = MISSIONS[m.index];
  const step = currentStep(game);
  // The beacon bobs and spins.
  m.diamond.rotation.y += dt * 2;
  m.diamond.position.y = 7 + Math.sin(game.time * 2) * 0.6;
  if (def.timeLimit) {
    m.timeLeft -= dt;
    if (m.timeLeft <= 0) {
      failMission(game, 'Out of time.');
      return;
    }
  }
  const p = game.player;
  const px = p.car ? p.car.x : p.x;
  const pz = p.car ? p.car.z : p.z;
  let done = false;
  if (step.kind === 'reach') {
    const spot = SPOTS[step.spot];
    const inCar = m.missionCar ? p.car === m.missionCar : true;
    if (Math.hypot(px - spot.x, pz - spot.z) < step.radius && inCar) done = true;
  } else if (step.kind === 'steal') {
    if (p.car === m.missionCar) done = true;
  } else if (step.kind === 'collect') {
    const spot = SPOTS[step.spot];
    if (Math.hypot(px - spot.x, pz - spot.z) < step.radius) {
      done = true;
      game.audio.coin();
      game.effects.spawnPickup(spot.x, spot.z);
      const drop = m.drops[m.step];
      if (drop) game.scene.remove(drop);
    }
  } else if (step.kind === 'evade') {
    if (game.wanted === 0) done = true;
  }
  if (!done) return;
  game.audio.pickup();
  m.step += 1;
  if (m.step >= def.steps.length) {
    completeMission(game);
    return;
  }
  const next = currentStep(game);
  setMarker(game, next.spot);
  game.hud.setObjective(next.text);
  game.showMessage(next.text);
}

function completeMission(game) {
  const m = game.missions;
  const def = MISSIONS[m.index];
  m.active = false;
  m.done = true;
  m.completed.push(def.id);
  game.player.money += def.reward;
  game.stats.earned += def.reward;
  setMarker(game, null);
  for (const drop of m.drops) game.scene.remove(drop);
  m.drops = [];
  if (m.missionCar && def.id === 'marina') {
    // The getaway car is handed over at the marina.
    removeCar(game, m.missionCar);
    m.missionCar = null;
  }
  game.audio.jingle();
  game.saveGame();
  if (m.index + 1 < MISSIONS.length) {
    game.hud.showComplete(def.title, def.reward, game.player.money, MISSIONS[m.index + 1].title);
    game.pendingMission = m.index + 1;
  } else {
    game.hud.showComplete(def.title, def.reward, game.player.money, null);
    game.pendingMission = -1;
    game.storyDone = true;
  }
  game.mode = 'complete';
}

function failMission(game, reason) {
  const m = game.missions;
  game.audio.sting();
  game.hud.showMessage(`Mission failed — ${reason} Try again.`);
  // Restart the same mission from its first step.
  for (const drop of m.drops) game.scene.remove(drop);
  m.drops = [];
  if (m.missionCar && MISSIONS[m.index].id === 'marina') {
    removeCar(game, m.missionCar);
    m.missionCar = null;
  }
  setMarker(game, null);
  m.active = false;
  m.done = false;
  startMission(game, m.index);
}

export function continueAfterComplete(game) {
  game.mode = 'play';
  game.hud.hideOverlays();
  if (game.pendingMission >= 0) {
    const next = game.pendingMission;
    game.pendingMission = -1;
    startMission(game, next);
  } else if (game.storyDone) {
    game.hud.setObjective('Free roam — the debt is paid. Solmar Bay is yours.');
    setMarker(game, null);
  }
}
