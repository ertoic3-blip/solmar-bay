// Save and load: money, mission progress and total earnings, kept in this
// browser's localStorage only.

export const SAVE_KEY = 'solmar-bay-save-v1';

export function saveGame(game) {
  try {
    const data = {
      money: game.player.money,
      missionIndex: game.missions.index,
      completed: game.missions.completed,
      earned: game.stats.earned,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be off (private windows): the game still plays, it just
    // does not remember.
  }
}

export function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (typeof data.money !== 'number' || !Array.isArray(data.completed)) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch { /* ignore */ }
}
