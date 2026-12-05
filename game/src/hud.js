// The HUD: wanted stars, money, health, speed, the mission objective, a live
// canvas minimap, transient messages, and the title / pause / mission-complete /
// game-over screens. All DOM lives in index.html; this file only drives it.
import { STREETS_X, STREETS_Z, MISSIONS } from './config.js';

const MAP_RANGE = 420; // world units across the minimap, centred on (0, 10)

function el(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error('missing HUD element #' + id);
  return node;
}

export function createHud(callbacks) {
  const root = {
    hud: el('hud'),
    minimap: el('minimap'),
    wanted: el('wanted'),
    money: el('money'),
    objective: el('objective'),
    objectiveText: el('objective-text'),
    timer: el('timer'),
    healthFill: el('health-fill'),
    healthWrap: el('health-wrap'),
    speed: el('speed'),
    message: el('message'),
    brief: el('brief'),
    briefTitle: el('brief-title'),
    briefText: el('brief-text'),
    hint: el('hint'),
    crosshair: el('crosshair'),
    title: el('screen-title'),
    pause: el('screen-pause'),
    over: el('screen-over'),
    complete: el('screen-complete'),
    overTitle: el('over-title'),
    overText: el('over-text'),
    completeTitle: el('complete-title'),
    completeText: el('complete-text'),
    titleSave: el('title-save'),
  };
  const ctx = root.minimap.getContext('2d');
  let messageTimer = 0;
  let briefTimer = 0;

  el('btn-start').addEventListener('click', () => callbacks.onStart(false));
  el('btn-continue').addEventListener('click', () => callbacks.onStart(true));
  el('btn-resume').addEventListener('click', () => callbacks.onResume());
  el('btn-restart').addEventListener('click', () => callbacks.onRestart());
  el('btn-complete').addEventListener('click', () => callbacks.onComplete());
  el('btn-retry').addEventListener('click', () => callbacks.onRetry());
  el('btn-quit').addEventListener('click', () => callbacks.onQuit());

  function showOnly(name) {
    for (const key of ['title', 'pause', 'over', 'complete']) {
      root[key].classList.toggle('hidden', key !== name);
    }
    if (!name) {
      for (const key of ['title', 'pause', 'over', 'complete']) root[key].classList.add('hidden');
    }
  }

  return {
    showTitle(save) {
      showOnly('title');
      root.hud.classList.add('hidden');
      root.titleSave.textContent = save
        ? `Saved game: $${save.money} — ${save.completed.length} job${save.completed.length === 1 ? '' : 's'} done.`
        : 'No saved game yet.';
      el('btn-continue').style.display = save ? '' : 'none';
    },
    showPause() { showOnly('pause'); },
    hideOverlays() {
      showOnly(null);
      root.hud.classList.remove('hidden');
    },
    showComplete(title, reward, money, nextTitle) {
      root.completeTitle.textContent = 'Job complete — ' + title;
      root.completeText.textContent = `Vera pays $${reward}. You now hold $${money}.`
        + (nextTitle ? ` Next: ${nextTitle}.` : ' The debt is paid. Solmar Bay is yours.');
      showOnly('complete');
    },
    showGameOver(kind) {
      root.overTitle.textContent = kind === 'busted' ? 'BUSTED' : 'WASTED';
      root.overText.textContent = kind === 'busted'
        ? 'Solmar PD hauled you in. The jobs wait — but the debt does not.'
        : 'Milo went down. The city keeps moving without him.';
      showOnly('over');
    },
    showBrief(title, text) {
      root.briefTitle.textContent = title;
      root.briefText.textContent = text;
      root.brief.classList.remove('hidden');
      briefTimer = 7;
    },
    showMessage(text) {
      root.message.textContent = text;
      root.message.style.opacity = '1';
      messageTimer = 3.5;
    },
    setObjective(text) {
      root.objectiveText.textContent = text;
    },
    showHint(text) {
      root.hint.textContent = text;
    },
    update(game, dt) {
      if (messageTimer > 0) {
        messageTimer -= dt;
        if (messageTimer <= 0) root.message.style.opacity = '0';
      }
      if (briefTimer > 0) {
        briefTimer -= dt;
        if (briefTimer <= 0) root.brief.classList.add('hidden');
      }
      // Wanted stars.
      let stars = '';
      for (let i = 0; i < 5; i += 1) {
        stars += `<span class="${i < game.wanted ? 'on' : 'off'}">★</span>`;
      }
      root.wanted.innerHTML = stars;
      root.money.textContent = '$' + game.player.money;
      const hp = Math.max(0, Math.round(game.player.health));
      root.healthFill.style.width = hp + '%';
      root.healthFill.style.background = hp > 50 ? '#4caf50' : hp > 25 ? '#ff9800' : '#f44336';
      if (game.player.car) {
        root.speed.textContent = Math.round(Math.abs(game.player.car.speed) * 3.6) + ' km/h';
        root.speed.style.display = '';
      } else {
        root.speed.style.display = 'none';
      }
      root.crosshair.style.display = game.player.onFoot ? '' : 'none';
      const def = MISSIONS[game.missions.index];
      if (game.missions.active && def.timeLimit) {
        const t = Math.max(0, Math.ceil(game.missions.timeLeft));
        root.timer.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
        root.timer.style.display = '';
      } else {
        root.timer.style.display = 'none';
      }
      this.drawMinimap(game);
    },
    drawMinimap(game) {
      const w = root.minimap.width;
      const h = root.minimap.height;
      const s = w / MAP_RANGE;
      const toX = (x) => (x + 200) * s;
      const toY = (z) => (z + 190) * s;
      ctx.fillStyle = '#101820';
      ctx.fillRect(0, 0, w, h);
      // Sea and beach.
      ctx.fillStyle = '#1a5a7a';
      ctx.fillRect(0, toY(208), w, h - toY(208));
      ctx.fillStyle = '#c8b070';
      ctx.fillRect(0, toY(182), w, toY(208) - toY(182));
      // Roads.
      ctx.strokeStyle = '#5a6068';
      ctx.lineWidth = Math.max(2, 12 * s);
      for (const sx of STREETS_X) {
        ctx.beginPath();
        ctx.moveTo(toX(sx), toY(-182));
        ctx.lineTo(toX(sx), toY(182));
        ctx.stroke();
      }
      for (const sz of STREETS_Z) {
        ctx.beginPath();
        ctx.moveTo(toX(-182), toY(sz));
        ctx.lineTo(toX(182), toY(sz));
        ctx.stroke();
      }
      // Buildings.
      ctx.fillStyle = '#3a4550';
      for (const b of game.city.buildings) {
        ctx.fillRect(toX(b.x - b.w / 2), toY(b.z - b.d / 2), Math.max(1, b.w * s), Math.max(1, b.d * s));
      }
      // Mission marker.
      const m = game.missions;
      if (m.marker.visible) {
        const pulse = 5 + Math.sin(game.time * 4) * 2;
        ctx.fillStyle = '#ffd800';
        ctx.beginPath();
        ctx.arc(toX(m.marker.position.x), toY(m.marker.position.z), pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      // Pedestrians.
      ctx.fillStyle = '#8a929a';
      for (const ped of game.peds) {
        ctx.fillRect(toX(ped.x) - 1, toY(ped.z) - 1, 2, 2);
      }
      // Cars.
      for (const car of game.cars) {
        if (car.police) continue;
        ctx.fillStyle = car.isPlayer ? '#ffffff' : '#f0b800';
        ctx.fillRect(toX(car.x) - 2, toY(car.z) - 2, 4, 4);
      }
      // Police.
      const flash = Math.sin(game.time * 8) > 0;
      ctx.fillStyle = flash ? '#ff4040' : '#4080ff';
      for (const car of game.policeCars) {
        ctx.beginPath();
        ctx.arc(toX(car.x), toY(car.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const o of game.policeFoot) {
        ctx.beginPath();
        ctx.arc(toX(o.x), toY(o.z), 2, 0, Math.PI * 2);
        ctx.fill();
      }
      // The player, as a triangle pointing where they face.
      const p = game.player;
      const px = p.car ? p.car.x : p.x;
      const pz = p.car ? p.car.z : p.z;
      const heading = p.car ? p.car.heading : p.heading;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#101820';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const tipX = toX(px + Math.sin(heading) * 8);
      const tipY = toY(pz + Math.cos(heading) * 8);
      const leftX = toX(px + Math.sin(heading + 2.5) * 5);
      const leftY = toY(pz + Math.cos(heading + 2.5) * 5);
      const rightX = toX(px + Math.sin(heading - 2.5) * 5);
      const rightY = toY(pz + Math.cos(heading - 2.5) * 5);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(leftX, leftY);
      ctx.lineTo(rightX, rightY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    },
  };
}
