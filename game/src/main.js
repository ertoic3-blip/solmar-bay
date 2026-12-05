// Boot and the one loop: the world advances in fixed 1/60 s steps (several in a
// slow frame, none in a fast one) and the renderer paints what is there. The game
// moves between title, play, paused, mission-complete and game-over screens.
//
// ?seed=N fixes the city. ?shot=chase|foot|mission|waterfront (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import * as THREE from 'three';
import { STEP, createWorld, stepWorld, stepTitle, startNewGame, quitToTitle } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE } from './input.js';
import { continueAfterComplete } from './missions.js';
import { stageShot } from './shots.js';
import { loadSave } from './save.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261118;

const canvas = document.getElementById('game');
const status = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (game) {
    game.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    game.camera.updateProjectionMatrix();
  }
}
window.addEventListener('resize', resize);

const callbacks = {
  onStart(useSave) {
    startNewGame(game, useSave);
    announce('Playing. Follow the objective at the top left.');
  },
  onResume() {
    game.mode = 'play';
    game.hud.hideOverlays();
    announce('Playing.');
  },
  onRestart() {
    game.respawn();
    announce('Mission restarted.');
  },
  onComplete() {
    continueAfterComplete(game);
  },
  onRetry() {
    game.respawn();
    announce('Back on the streets.');
  },
  onQuit() {
    quitToTitle(game);
    announce('Solmar Bay. Press Start to play.');
  },
};

const game = createWorld(seed, renderer, canvas, callbacks);
// Exposed for debugging and play-testing in the browser console.
window.__game = game;

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  stageShot(name, game);
  game.hud.update(game, 0);
  let painted = 0;
  function paint() {
    renderer.render(game.scene, game.camera);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  game.hud.showTitle(loadSave());

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = game.input.takeActions();
    if (game.mode === 'title') {
      if (actions & ACTION_CONFIRM) {
        startNewGame(game, false);
        announce('Playing. Follow the objective at the top left.');
      }
      stepTitle(game, Math.min(0.05, accumulator));
      accumulator = 0;
    } else if (game.mode === 'pause') {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        game.mode = 'play';
        game.hud.hideOverlays();
        announce('Playing.');
      }
      accumulator = 0;
    } else if (game.mode === 'complete') {
      if (actions & ACTION_CONFIRM) continueAfterComplete(game);
      accumulator = 0;
    } else if (game.mode === 'over') {
      if (actions & ACTION_CONFIRM) {
        game.respawn();
        announce('Back on the streets.');
      }
      accumulator = 0;
    } else {
      let first = actions;
      while (accumulator >= STEP) {
        stepWorld(game, STEP, first);
        first = 0;
        accumulator -= STEP;
      }
    }
    renderer.render(game.scene, game.camera);
  }

  // Leaving the tab pauses a running game rather than letting the city run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === 'play') {
      game.mode = 'pause';
      game.hud.showPause();
      game.saveGame();
      game.audio.stopEngine();
    }
  });

  announce('Solmar Bay. Press Start to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
