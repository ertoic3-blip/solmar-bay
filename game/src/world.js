// The world: builds the game object (scene, city, player, traffic, police,
// missions, HUD, audio) and steps it all forward. main.js owns the loop and
// the screens; this file owns the rules.
import * as THREE from 'three';
import { createRandom } from './random.js';
import { createInput, ACTION_ENTER, ACTION_PAUSE, ACTION_MUTE, ACTION_CONFIRM } from './input.js';
import { createAudio } from './audio.js';
import { buildCity } from './city.js';
import { createPlayer, updatePlayer, enterCar, exitCar, nearestCar } from './player.js';
import { createCar, updatePlayerCar, updateIdleCar, collideCars, damageCar } from './vehicles.js';
import { spawnTraffic, updateTraffic } from './traffic.js';
import { updatePolice, updateWanted } from './police.js';
import { createMissions, startMission, updateMissions, continueAfterComplete } from './missions.js';
import { updateCombat } from './combat.js';
import { createEffects } from './effects.js';
import { createCameraRig, updateCamera, updateTitleCamera, addShake } from './camera.js';
import { createHud } from './hud.js';
import { saveGame, loadSave } from './save.js';
import { SPOTS, CAR_TYPES, MISSIONS } from './config.js';

export const STEP = 1 / 60;

export function createWorld(seed, renderer, canvas, callbacks) {
  const rng = createRandom(seed);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, canvas.clientWidth / Math.max(1, canvas.clientHeight), 0.1, 900);
  const game = {
    seed,
    rng,
    scene,
    camera,
    renderer,
    city: null,
    player: null,
    cars: [],
    peds: [],
    policeCars: [],
    policeFoot: [],
    missions: null,
    effects: null,
    audio: null,
    input: null,
    hud: null,
    cameraRig: createCameraRig(),
    wanted: 0,
    lastCrimeTime: -999,
    decayTimer: 0,
    hideTimer: 0,
    bustTimer: 0,
    time: 0,
    mode: 'title',
    stats: { carsStolen: 0, earned: 0 },
    shotCooldown: 0,
    punchCooldown: 0,
    pendingMission: -1,
    storyDone: false,
    sportsCar: null,
  };

  game.city = buildCity(scene, rng);
  game.effects = createEffects(scene);
  game.audio = createAudio();
  game.input = createInput(canvas);
  game.player = createPlayer(game);
  spawnTraffic(game);
  game.sportsCar = createCar(game, 'sports', SPOTS.sportsCar.x, SPOTS.sportsCar.z, Math.PI / 2, { owner: 'sports', color: 0xc83828 });
  game.missions = createMissions(game);
  game.hud = createHud(callbacks);

  game.showMessage = (text) => game.hud.showMessage(text);
  game.saveGame = () => saveGame(game);
  game.setWanted = (n, reason) => {
    game.wanted = Math.max(0, Math.min(5, n));
    game.lastCrimeTime = game.time;
    game.decayTimer = 0;
    if (reason) game.showMessage(reason);
    if (n > 0) game.audio.sting();
  };
  game.addWanted = (n, reason) => {
    if (game.wanted >= 5) return;
    game.setWanted(game.wanted + n, reason);
  };
  game.damagePlayer = (amount, source) => {
    if (game.mode !== 'play') return;
    game.player.health -= amount;
    addShake(game, 0.35);
    if (game.player.health <= 0) {
      game.player.health = 0;
      gameOver(game, 'wasted');
    }
    void source;
  };
  game.damageCar = (car, amount) => damageCar(game, car, amount);
  game.gameOver = (kind) => gameOver(game, kind);
  game.respawn = () => respawn(game);
  return game;
}

export function gameOver(game, kind) {
  if (game.mode === 'over') return;
  game.mode = 'over';
  game.audio.stopEngine();
  game.audio.updateSiren(0, false);
  game.hud.showGameOver(kind);
}

export function respawn(game) {
  const p = game.player;
  if (p.car) {
    p.car.isPlayer = false;
    p.car = null;
  }
  p.onFoot = true;
  p.health = 100;
  p.x = SPOTS.playerStart.x;
  p.z = SPOTS.playerStart.z;
  p.heading = 0;
  p.mesh.visible = true;
  p.mesh.position.set(p.x, 0, p.z);
  game.wanted = 0;
  game.bustTimer = 0;
  for (const c of [...game.policeCars]) {
    game.scene.remove(c.group);
    game.cars.splice(game.cars.indexOf(c), 1);
  }
  game.policeCars.length = 0;
  for (const o of [...game.policeFoot]) game.scene.remove(o.mesh);
  game.policeFoot.length = 0;
  game.mode = 'play';
  game.hud.hideOverlays();
  startMission(game, game.missions.index);
}

export function startNewGame(game, useSave) {
  const p = game.player;
  p.money = 0;
  p.health = 100;
  game.stats.earned = 0;
  game.stats.carsStolen = 0;
  game.wanted = 0;
  game.missions.completed = [];
  let missionIndex = 0;
  if (useSave) {
    const save = loadSave();
    if (save) {
      p.money = save.money;
      game.stats.earned = save.earned || 0;
      game.missions.completed = save.completed || [];
      missionIndex = Math.min(save.missionIndex || 0, MISSIONS.length - 1);
    }
  }
  if (p.car) {
    p.car.isPlayer = false;
    p.car = null;
  }
  p.onFoot = true;
  p.x = SPOTS.playerStart.x;
  p.z = SPOTS.playerStart.z;
  p.heading = 0;
  p.mesh.visible = true;
  p.mesh.position.set(p.x, 0, p.z);
  game.cameraRig.yaw = 0;
  game.mode = 'play';
  game.hud.hideOverlays();
  game.audio.ensure();
  game.audio.startMusic();
  startMission(game, missionIndex);
}

export function quitToTitle(game) {
  game.mode = 'title';
  game.audio.stopEngine();
  game.audio.updateSiren(0, false);
  game.audio.stopMusic();
  game.hud.showTitle(loadSave());
}

export function stepWorld(game, dt, actions) {
  game.time += dt;
  if (game.mode !== 'play') return;

  if (actions & ACTION_PAUSE) {
    game.mode = 'pause';
    game.hud.showPause();
    game.saveGame();
    game.audio.stopEngine();
    return;
  }
  if (actions & ACTION_MUTE) {
    game.audio.setMuted(!game.audio.isMuted());
  }
  if (actions & ACTION_ENTER) {
    const p = game.player;
    if (p.onFoot) {
      const car = nearestCar(game);
      if (car) enterCar(game, car);
    } else {
      exitCar(game);
    }
  }

  updatePlayer(game, dt);
  const p = game.player;
  if (p.car) {
    updatePlayerCar(game, p.car, dt, game.input);
    // The player rides in the car: keep the player's position on the car so
    // the police, the wanted-level hide check and the siren all track the
    // car, not the spot where the player got in.
    p.x = p.car.x;
    p.z = p.car.z;
    p.heading = p.car.heading;
    game.audio.setEngine(Math.abs(p.car.speed) / p.car.maxSpeed, game.input.drive().forward > 0 ? 1 : 0);
  } else {
    game.audio.stopEngine();
  }
  // Cars nobody drives roll to a stop.
  for (const car of game.cars) {
    if (car.isPlayer || car.ai) continue;
    updateIdleCar(game, car, dt);
  }
  updateTraffic(game, dt);
  updatePolice(game, dt);
  updateWanted(game, dt);
  updateMissions(game, dt);
  updateCombat(game, dt, actions);
  collideCars(game);
  game.effects.update(dt);
  updateCamera(game, dt);

  // Siren when a cruiser is close.
  let siren = false;
  for (const c of game.policeCars) {
    if (Math.hypot(c.x - p.x, c.z - p.z) < 90) { siren = true; break; }
  }
  game.audio.updateSiren(dt, siren);

  // Contextual hint.
  if (p.onFoot) {
    const car = nearestCar(game);
    game.hud.showHint(car
      ? `E — Get in the ${CAR_TYPES[car.type].name}   •   F — Punch   •   Click — Shoot`
      : 'WASD — Move   •   Shift — Run   •   F — Punch   •   Click — Shoot   •   Drag mouse — Look');
  } else {
    game.hud.showHint('WASD — Drive   •   Space — Handbrake   •   E — Get out   •   P — Pause');
  }
  game.hud.update(game, dt);
}

export function stepTitle(game, dt) {
  game.time += dt;
  updateTitleCamera(game, dt);
  game.effects.update(dt);
  // Traffic keeps moving behind the title screen.
  updateTraffic(game, dt);
  for (const car of game.cars) {
    if (car.isPlayer || car.ai) continue;
    updateIdleCar(game, car, dt);
  }
}
